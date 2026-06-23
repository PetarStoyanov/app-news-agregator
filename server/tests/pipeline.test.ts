import { describe, it, expect, beforeEach, vi } from 'vitest';
import Parser from 'rss-parser';

// Mock the network-facing fetcher; the ingest tests drive it with parsed
// fixtures. We keep the real FeedFetchError so instanceof checks still hold.
vi.mock('../src/pipeline/fetchFeed', async () => {
  const actual = await vi.importActual<typeof import('../src/pipeline/fetchFeed')>(
    '../src/pipeline/fetchFeed',
  );
  return { ...actual, fetchAndParseFeed: vi.fn() };
});

import { normalizeItem, type RawFeedItem } from '../src/pipeline/normalize';
import { canonicalizeUrl, computeDedupKey } from '../src/pipeline/dedup';
import { ingestSource } from '../src/pipeline/ingest';
import { fetchAndParseFeed, FeedFetchError } from '../src/pipeline/fetchFeed';
import { prisma } from '../src/db/prisma';
import { resetDb } from './setup';
import { SAMPLE_RSS } from './fixtures/sample-rss';
import { SAMPLE_ATOM } from './fixtures/sample-atom';

const mockedFetch = vi.mocked(fetchAndParseFeed);
const parser = new Parser();

async function parse(xml: string): Promise<RawFeedItem[]> {
  const feed = await parser.parseString(xml);
  return feed.items as RawFeedItem[];
}

beforeEach(async () => {
  await resetDb();
  mockedFetch.mockReset();
});

describe('normalize — RSS fixture', () => {
  it('maps title, summary, link, image (enclosure), and publishedAt', async () => {
    const items = await parse(SAMPLE_RSS);
    const first = normalizeItem(items[0]);

    expect(first.title).toBe('AI breakthrough announced');
    expect(first.link).toBe('https://tech.example.com/articles/ai-breakthrough');
    expect(first.summary).toBe('Researchers reveal a new model.');
    expect(first.imageUrl).toBe('https://tech.example.com/img/ai.jpg');
    expect(first.publishedAt).toBeInstanceOf(Date);
    expect(first.publishedAt?.toISOString()).toBe('2026-06-17T09:00:00.000Z');
  });

  it('extracts an inline <img> from content:encoded and strips HTML in summary', async () => {
    const items = await parse(SAMPLE_RSS);
    const second = normalizeItem(items[1]);

    expect(second.title).toBe('Climate summit recap');
    expect(second.imageUrl).toBe('https://tech.example.com/img/climate.png');
    expect(second.summary).toContain('Leaders met to discuss climate policy');
    expect(second.summary).not.toContain('<');
  });
});

describe('normalize — Atom fixture', () => {
  it('maps Atom entries (link href, summary, isoDate)', async () => {
    const items = await parse(SAMPLE_ATOM);
    const first = normalizeItem(items[0]);

    expect(first.title).toBe('Mars mission update');
    expect(first.link).toBe('https://science.example.com/mars-update');
    expect(first.summary).toContain('rover sends back new images');
    expect(first.publishedAt?.toISOString()).toBe('2026-06-18T08:00:00.000Z');
  });
});

describe('dedup — canonicalization and keys', () => {
  it('canonicalizes host case, trailing slash, and tracking params', () => {
    const a = canonicalizeUrl('https://Example.com/path/?utm_source=x&utm_medium=y');
    const b = canonicalizeUrl('https://example.com/path');
    expect(a).toBe(b);
  });

  it('gives equal keys for the same article via a tracked URL', async () => {
    const items = await parse(SAMPLE_RSS);
    const clean = normalizeItem(items[0]);
    const tracked = normalizeItem(items[2]);
    expect(computeDedupKey(clean)).toBe(computeDedupKey(tracked));
  });

  it('falls back to a title hash when there is no link', () => {
    const key = computeDedupKey({ link: null, title: '  Breaking  News  ' });
    const same = computeDedupKey({ link: null, title: 'breaking news' });
    expect(key).toBe(same);
    // Title-key and URL-key namespaces never collide.
    expect(key).not.toBe(computeDedupKey({ link: 'https://x.test/breaking-news', title: '' }));
  });
});

describe('ingest — persistence + dedup against existing articles', () => {
  async function seedUserSource(email: string): Promise<{ userId: string; sourceId: string }> {
    const user = await prisma.user.create({ data: { email, passwordHash: 'x' } });
    const source = await prisma.source.create({
      data: { userId: user.id, url: 'https://tech.example.com/rss', title: 'Tech Daily' },
    });
    return { userId: user.id, sourceId: source.id };
  }

  it('inserts new articles, de-duplicates the tracked duplicate, and clears lastError', async () => {
    const { userId, sourceId } = await seedUserSource('ingest1@example.com');
    const feed = await parser.parseString(SAMPLE_RSS);
    mockedFetch.mockResolvedValueOnce(feed as never);

    const source = await prisma.source.findUniqueOrThrow({ where: { id: sourceId } });
    const result = await ingestSource(source);

    // 3 items in the feed, but two share a dedupKey → 2 unique articles.
    expect(result.fetched).toBe(3);
    expect(result.added).toBe(2);
    expect(result.error).toBeUndefined();

    const count = await prisma.article.count({ where: { userId } });
    expect(count).toBe(2);

    const refreshed = await prisma.source.findUniqueOrThrow({ where: { id: sourceId } });
    expect(refreshed.lastError).toBeNull();
    expect(refreshed.lastFetchedAt).not.toBeNull();
  });

  it('adds nothing on a second ingest (already-present dedup keys)', async () => {
    const { sourceId } = await seedUserSource('ingest2@example.com');
    const feed = await parser.parseString(SAMPLE_RSS);
    mockedFetch.mockResolvedValue(feed as never);
    const source = await prisma.source.findUniqueOrThrow({ where: { id: sourceId } });

    const first = await ingestSource(source);
    expect(first.added).toBe(2);
    const second = await ingestSource(source);
    expect(second.added).toBe(0);
  });

  it('records lastError and does NOT throw on a malformed/unreachable feed', async () => {
    const { sourceId } = await seedUserSource('ingest3@example.com');
    mockedFetch.mockRejectedValueOnce(new FeedFetchError('Feed is not a valid RSS or Atom document'));
    const source = await prisma.source.findUniqueOrThrow({ where: { id: sourceId } });

    const result = await ingestSource(source);
    expect(result.added).toBe(0);
    expect(result.fetched).toBe(0);
    expect(result.error).toContain('valid RSS');

    const refreshed = await prisma.source.findUniqueOrThrow({ where: { id: sourceId } });
    expect(refreshed.lastError).toContain('valid RSS');
  });

  it('handles an empty feed gracefully (0 fetched, 0 added, no error)', async () => {
    const { sourceId } = await seedUserSource('ingest4@example.com');
    mockedFetch.mockResolvedValueOnce({ items: [] } as never);
    const source = await prisma.source.findUniqueOrThrow({ where: { id: sourceId } });

    const result = await ingestSource(source);
    expect(result).toMatchObject({ fetched: 0, added: 0 });
    expect(result.error).toBeUndefined();
  });
});
