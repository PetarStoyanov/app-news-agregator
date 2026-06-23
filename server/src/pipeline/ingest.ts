import { Prisma, type Source } from '@prisma/client';
import { prisma } from '../db/prisma';
import { fetchAndParseFeed, FeedFetchError } from './fetchFeed';
import { normalizeItem, type RawFeedItem } from './normalize';
import { computeDedupKey, existingDedupKeys } from './dedup';

export interface IngestResult {
  sourceId: string;
  title: string;
  fetched: number;
  added: number;
  error?: string;
}

/**
 * Fetch, parse, normalize, dedup and persist one source's items for its owner.
 * Never throws out of a fetch cycle: a FeedFetchError (timeout / unreachable /
 * malformed / empty) is recorded on `Source.lastError` and returned as
 * `result.error`. On success `lastError` is cleared. `lastFetchedAt` is always
 * updated so the user can see the source was attempted.
 */
export async function ingestSource(source: Source): Promise<IngestResult> {
  const base = { sourceId: source.id, title: source.title };

  let items: RawFeedItem[];
  try {
    const feed = await fetchAndParseFeed(source.url);
    items = (feed.items ?? []) as RawFeedItem[];
  } catch (err) {
    const message =
      err instanceof FeedFetchError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Unknown fetch error';
    await prisma.source
      .update({ where: { id: source.id }, data: { lastError: message, lastFetchedAt: new Date() } })
      .catch(() => undefined);
    return { ...base, fetched: 0, added: 0, error: message };
  }

  const fetched = items.length;

  // Normalize, drop items with neither a link nor a title, and de-dupe within
  // this batch by dedupKey before touching the DB.
  const byKey = new Map<string, { dedupKey: string; normalized: ReturnType<typeof normalizeItem> }>();
  for (const item of items) {
    const normalized = normalizeItem(item);
    if (normalized.title === '' && !normalized.link) continue;
    const dedupKey = computeDedupKey(normalized);
    if (!byKey.has(dedupKey)) byKey.set(dedupKey, { dedupKey, normalized });
  }

  const candidates = [...byKey.values()];
  const present = await existingDedupKeys(source.userId, candidates.map((c) => c.dedupKey));
  const fresh = candidates.filter((c) => !present.has(c.dedupKey));

  // Insert fresh rows one at a time. SQLite's createMany doesn't support
  // skipDuplicates, so we rely on the @@unique([userId, dedupKey]) constraint as
  // the final guarantee and skip any P2002 (a duplicate that slipped in between
  // the pre-check and the insert, e.g. a concurrent cycle).
  let added = 0;
  for (const c of fresh) {
    try {
      await prisma.article.create({
        data: {
          userId: source.userId,
          sourceId: source.id,
          title: c.normalized.title || c.normalized.link || 'Untitled',
          summary: c.normalized.summary,
          link: c.normalized.link ?? '',
          imageUrl: c.normalized.imageUrl,
          publishedAt: c.normalized.publishedAt,
          dedupKey: c.dedupKey,
        },
      });
      added++;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue;
      throw err;
    }
  }

  // Backfill images on already-stored articles that lack one but now have a
  // media URL (feeds add images over time, and earlier ingests may predate
  // media:* extraction). Interaction flags and createdAt are left untouched.
  const withImage = candidates.filter((c) => present.has(c.dedupKey) && c.normalized.imageUrl);
  if (withImage.length > 0) {
    const rows = await prisma.article.findMany({
      where: {
        userId: source.userId,
        imageUrl: null,
        dedupKey: { in: withImage.map((c) => c.dedupKey) },
      },
      select: { id: true, dedupKey: true },
    });
    const idByKey = new Map(rows.map((r) => [r.dedupKey, r.id]));
    for (const c of withImage) {
      const id = idByKey.get(c.dedupKey);
      if (id) {
        await prisma.article
          .update({ where: { id }, data: { imageUrl: c.normalized.imageUrl } })
          .catch(() => undefined);
      }
    }
  }

  await prisma.source
    .update({ where: { id: source.id }, data: { lastError: null, lastFetchedAt: new Date() } })
    .catch(() => undefined);

  return { ...base, fetched, added };
}

/** Run an async mapper over items with a bounded number of concurrent workers. */
async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));

  async function run(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  }

  await Promise.all(Array.from({ length: limit }, run));
  return results;
}

export interface IngestUserOptions {
  concurrency?: number;
}

/**
 * Ingest all of a user's active sources with bounded concurrency. Per-source
 * errors are isolated inside ingestSource, so one bad feed never stops the rest.
 */
export async function ingestUserActiveSources(
  userId: string,
  options: IngestUserOptions = {},
): Promise<IngestResult[]> {
  const sources = await prisma.source.findMany({ where: { userId, isActive: true } });
  return mapWithConcurrency(sources, options.concurrency ?? 4, ingestSource);
}

export { mapWithConcurrency };
