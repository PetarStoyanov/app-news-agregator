/**
 * Relevance ranking (PROJECT_PLAN.md, Module 6). Computed at read time against
 * the feed result set so it's always fresh w.r.t. the user's current keywords.
 * Pure functions, no I/O.
 */

const TITLE_WEIGHT = 3;
const SUMMARY_WEIGHT = 1;

/** Minimal shape the scorer needs — keeps it decoupled from Prisma's model. */
export interface ScorableArticle {
  title: string;
  summary?: string | null;
  publishedAt?: Date | null;
}

export interface ScoreResult {
  score: number;
  matchedKeywords: string[];
}

/** Escape a string for safe use inside a RegExp. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Count non-overlapping occurrences of `needle` in `haystack`. Single-word
 * keywords are matched on word boundaries so "ai" doesn't match "rain";
 * multi-word phrases are matched as a contiguous (whitespace-flexible) run.
 */
function countOccurrences(haystack: string, needle: string): number {
  const isPhrase = /\s/.test(needle);
  const escaped = isPhrase
    ? escapeRegExp(needle).replace(/\s+/g, '\\s+')
    : `\\b${escapeRegExp(needle)}\\b`;
  const matches = haystack.match(new RegExp(escaped, 'g'));
  return matches ? matches.length : 0;
}

/**
 * Score one article against the user's keywords.
 *  - searchable text = title (×3) + summary (×1), lowercased
 *  - each keyword hit adds its field weight; multi-word phrases get an extra
 *    multiplier (×2) since a phrase match is a stronger relevance signal
 *  - matchedKeywords = the keywords (original casing) with ≥1 hit
 */
export function scoreArticle(article: ScorableArticle, keywords: string[]): ScoreResult {
  const title = (article.title ?? '').toLowerCase();
  const summary = (article.summary ?? '').toLowerCase();

  let score = 0;
  const matchedKeywords: string[] = [];

  for (const original of keywords) {
    const keyword = original.trim().toLowerCase();
    if (keyword === '') continue;

    const titleHits = countOccurrences(title, keyword);
    const summaryHits = countOccurrences(summary, keyword);
    if (titleHits === 0 && summaryHits === 0) continue;

    const phraseMultiplier = /\s/.test(keyword) ? 2 : 1;
    score += (titleHits * TITLE_WEIGHT + summaryHits * SUMMARY_WEIGHT) * phraseMultiplier;
    matchedKeywords.push(original);
  }

  return { score, matchedKeywords };
}

export interface RankedArticle<T extends ScorableArticle> {
  article: T;
  score: number;
  matchedKeywords: string[];
}

export interface RankOptions {
  hideUnmatched?: boolean;
}

/** Recency tiebreaker — newer first; nulls sort last. */
function byRecency(a: ScorableArticle, b: ScorableArticle): number {
  const at = a.publishedAt ? a.publishedAt.getTime() : 0;
  const bt = b.publishedAt ? b.publishedAt.getTime() : 0;
  return bt - at;
}

/**
 * Score and sort articles by `score desc, publishedAt desc`. When
 * `hideUnmatched` is set (or there are no keywords to match and you want only
 * matches), score-0 items are dropped; otherwise they sort last.
 */
export function rankArticles<T extends ScorableArticle>(
  articles: T[],
  keywords: string[],
  options: RankOptions = {},
): RankedArticle<T>[] {
  const ranked = articles.map((article) => {
    const { score, matchedKeywords } = scoreArticle(article, keywords);
    return { article, score, matchedKeywords };
  });

  const filtered = options.hideUnmatched ? ranked.filter((r) => r.score > 0) : ranked;

  filtered.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return byRecency(a.article, b.article);
  });

  return filtered;
}
