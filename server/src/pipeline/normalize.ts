import type Parser from 'rss-parser';

/** A normalized article, source-agnostic and ready for dedup + persistence. */
export interface NormalizedItem {
  title: string;
  summary: string | null;
  link: string | null;
  imageUrl: string | null;
  publishedAt: Date | null;
}

/** rss-parser item plus the loosely-typed extras it surfaces for media/images. */
export type RawFeedItem = Parser.Item & Record<string, unknown>;

const MAX_SUMMARY_LENGTH = 500;

/** Collapse whitespace and trim; returns '' for nullish input. */
function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
}

/** Strip HTML tags (best-effort) so summaries are plain readable text. */
function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, ' ');
}

/** Truncate to a max length on a word boundary, appending an ellipsis. */
function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const slice = value.slice(0, max);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.trim()}…`;
}

/**
 * Derive a plain-text summary from the richest available field. rss-parser
 * exposes `contentSnippet` (already text), `content`/`summary` (often HTML), so
 * we prefer the snippet, fall back to stripped HTML, then truncate.
 */
function normalizeSummary(item: RawFeedItem): string | null {
  const snippet = cleanText(item.contentSnippet);
  if (snippet) return truncate(snippet, MAX_SUMMARY_LENGTH);

  const html =
    cleanText(item.content) ||
    cleanText((item as Record<string, unknown>)['content:encoded']) ||
    cleanText(item.summary);
  if (!html) return null;

  const text = cleanText(stripHtml(html));
  return text ? truncate(text, MAX_SUMMARY_LENGTH) : null;
}

/** Parse isoDate / pubDate into a Date, or null when absent/invalid. */
function normalizePublishedAt(item: RawFeedItem): Date | null {
  const raw = item.isoDate ?? item.pubDate;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Pick the best image URL out of a media element that may be a single object or
 * an array of sizes (e.g. several `media:thumbnail`s). Reads the `url` from the
 * element's XML attributes (`$`) or the object itself, skips non-image media,
 * and prefers the largest declared width.
 */
function bestMediaUrl(value: unknown): string | null {
  const entries = Array.isArray(value) ? value : value != null ? [value] : [];
  let best: { url: string; width: number } | null = null;
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const attrs = ((obj.$ as Record<string, unknown> | undefined) ?? obj) as Record<string, unknown>;
    const url = typeof attrs.url === 'string' ? attrs.url.trim() : '';
    if (url === '') continue;
    const medium = typeof attrs.medium === 'string' ? attrs.medium : '';
    const type = typeof attrs.type === 'string' ? attrs.type : '';
    if (medium !== '' && medium !== 'image') continue;
    if (type !== '' && !type.startsWith('image')) continue;
    const width = Number.parseInt(String(attrs.width ?? '0'), 10) || 0;
    if (!best || width > best.width) best = { url, width };
  }
  return best ? best.url : null;
}

/**
 * Find a representative image: enclosure (image type), then media:content /
 * media:thumbnail, then the first <img> in the content HTML.
 */
function normalizeImageUrl(item: RawFeedItem): string | null {
  const enclosure = item.enclosure;
  if (enclosure && typeof enclosure === 'object') {
    const enc = enclosure as { url?: string; type?: string };
    if (typeof enc.url === 'string' && enc.url.trim() !== '') {
      if (!enc.type || enc.type.startsWith('image')) return enc.url.trim();
    }
  }

  const record = item as Record<string, unknown>;
  const fromMedia = bestMediaUrl(record['media:content']) ?? bestMediaUrl(record['media:thumbnail']);
  if (fromMedia) return fromMedia;

  // Fall back to the first <img> in the item's HTML. Check the richer
  // `content:encoded` (where many feeds, e.g. NPR, put the featured image)
  // before the plain `content`, which is often just a text snippet.
  const htmlSources = [record['content:encoded'], item.content, item.summary, record['description']];
  for (const source of htmlSources) {
    if (typeof source !== 'string') continue;
    const match = source.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match) return match[1].trim();
  }
  return null;
}

/**
 * Map a parsed rss-parser item to normalized fields. Pure and total: missing
 * fields become null rather than throwing. `title` falls back to '' so callers
 * can decide how to handle title-less items (dedup uses the link instead).
 */
export function normalizeItem(item: RawFeedItem): NormalizedItem {
  const link = cleanText(item.link);
  return {
    title: cleanText(item.title),
    summary: normalizeSummary(item),
    link: link === '' ? null : link,
    imageUrl: normalizeImageUrl(item),
    publishedAt: normalizePublishedAt(item),
  };
}
