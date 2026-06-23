import { createHash } from 'node:crypto';
import { prisma } from '../db/prisma';
import type { NormalizedItem } from './normalize';

/**
 * Canonicalize a URL for stable dedup:
 *  - lowercase the host (case-insensitive per the URL spec)
 *  - drop the fragment
 *  - strip common tracking params (utm_*, fbclid, gclid, ...)
 *  - remove a trailing slash on the path
 * Falls back to the raw trimmed string if it isn't a parseable URL.
 */
export function canonicalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return trimmed.toLowerCase();
  }

  url.hostname = url.hostname.toLowerCase();
  url.hash = '';

  const TRACKING_PREFIXES = ['utm_'];
  const TRACKING_EXACT = new Set(['fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref', 'ref_src']);
  for (const key of [...url.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (TRACKING_PREFIXES.some((p) => lower.startsWith(p)) || TRACKING_EXACT.has(lower)) {
      url.searchParams.delete(key);
    }
  }

  // Normalize path: strip a single trailing slash (but keep root '/').
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }

  return url.toString().toLowerCase();
}

function sha1(value: string): string {
  return createHash('sha1').update(value).digest('hex');
}

/**
 * Compute a stable dedup key for a normalized item: sha1 of the canonicalized
 * link, or — when no link is present — sha1 of the normalized (lowercased,
 * whitespace-collapsed) title prefixed so a title-key never collides with a
 * URL-key. Pure.
 */
export function computeDedupKey(item: Pick<NormalizedItem, 'link' | 'title'>): string {
  if (item.link && item.link.trim() !== '') {
    return sha1(`url:${canonicalizeUrl(item.link)}`);
  }
  const title = item.title.replace(/\s+/g, ' ').trim().toLowerCase();
  return sha1(`title:${title}`);
}

/**
 * Given candidate dedup keys, return the subset already present for this user.
 * Used to pre-filter before insert (the @@unique([userId, dedupKey]) constraint
 * is the final guarantee).
 */
export async function existingDedupKeys(userId: string, keys: string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const rows = await prisma.article.findMany({
    where: { userId, dedupKey: { in: keys } },
    select: { dedupKey: true },
  });
  return new Set(rows.map((r) => r.dedupKey));
}
