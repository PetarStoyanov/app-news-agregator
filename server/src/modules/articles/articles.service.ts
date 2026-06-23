import { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma';
import { AppError } from '../../middleware/error';
import { rankArticles } from '../../ranking/score';

export interface ArticleDto {
  id: string;
  sourceId: string;
  sourceTitle: string;
  title: string;
  summary: string | null;
  link: string;
  imageUrl: string | null;
  publishedAt: string | null;
  isRead: boolean;
  isSaved: boolean;
  isHidden: boolean;
  createdAt: string;
  relevanceScore: number;
  matchedKeywords: string[];
}

export type FeedStatus = 'read' | 'unread' | 'saved' | 'hidden';

export interface FeedQuery {
  source?: string[];
  topic?: string[];
  from?: Date;
  to?: Date;
  status?: FeedStatus;
  page: number;
  pageSize: number;
}

export interface FeedResult {
  items: ArticleDto[];
  total: number;
  page: number;
  pageSize: number;
}

// Article row joined with its source title — the shape the feed query returns.
type ArticleWithSource = Prisma.ArticleGetPayload<{
  include: { source: { select: { title: true } } };
}>;

function buildWhere(userId: string, query: FeedQuery): Prisma.ArticleWhereInput {
  const where: Prisma.ArticleWhereInput = { userId };

  // Hidden articles are excluded unless explicitly requested via status=hidden.
  if (query.status === 'hidden') {
    where.isHidden = true;
  } else {
    where.isHidden = false;
    if (query.status === 'read') where.isRead = true;
    if (query.status === 'unread') where.isRead = false;
    if (query.status === 'saved') where.isSaved = true;
  }

  if (query.source && query.source.length > 0) where.sourceId = { in: query.source };

  if (query.from || query.to) {
    where.publishedAt = {};
    if (query.from) where.publishedAt.gte = query.from;
    if (query.to) where.publishedAt.lte = query.to;
  }

  return where;
}

function toDto(row: ArticleWithSource, relevanceScore: number, matchedKeywords: string[]): ArticleDto {
  return {
    id: row.id,
    sourceId: row.sourceId,
    sourceTitle: row.source.title,
    title: row.title,
    summary: row.summary,
    link: row.link,
    imageUrl: row.imageUrl,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    isRead: row.isRead,
    isSaved: row.isSaved,
    isHidden: row.isHidden,
    createdAt: row.createdAt.toISOString(),
    relevanceScore,
    matchedKeywords,
  };
}

/**
 * Build the user's feed: DB-filter their articles, score them against their
 * topics, rank by relevance + recency, then paginate. Ranking happens at read
 * time against the full filtered set so ordering reflects current keywords.
 *
 * When `topic` is given we treat it as a relevance filter: only articles that
 * match that keyword are returned (hideUnmatched semantics for that one term).
 * Otherwise the user's `hideUnmatched` preference decides whether score-0
 * articles are dropped.
 */
export async function getFeed(userId: string, query: FeedQuery): Promise<FeedResult> {
  const where = buildWhere(userId, query);

  const [rows, user, topics] = await Promise.all([
    prisma.article.findMany({
      where,
      include: { source: { select: { title: true } } },
      // A stable base order; ranking re-sorts in memory afterwards.
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { hideUnmatched: true } }),
    prisma.topic.findMany({ where: { userId }, select: { keyword: true } }),
  ]);

  const allKeywords = topics.map((t) => t.keyword);
  // If filtering by specific topics, rank against just those keywords and hide
  // non-matches (the feed becomes "articles matching any selected topic");
  // otherwise rank against all keywords with the user's hideUnmatched preference.
  const selectedTopics = query.topic && query.topic.length > 0 ? query.topic : null;
  const scoringKeywords = selectedTopics ?? allKeywords;
  const hideUnmatched = selectedTopics ? true : Boolean(user?.hideUnmatched);

  const ranked = rankArticles(
    rows.map((r) => ({ ...r, publishedAt: r.publishedAt })),
    scoringKeywords,
    { hideUnmatched },
  );

  const total = ranked.length;
  const start = (query.page - 1) * query.pageSize;
  const pageRanked = ranked.slice(start, start + query.pageSize);

  const items = pageRanked.map((r) =>
    toDto(r.article as ArticleWithSource, r.score, r.matchedKeywords),
  );

  return { items, total, page: query.page, pageSize: query.pageSize };
}

export interface UpdateArticleInput {
  isRead?: boolean;
  isSaved?: boolean;
  isHidden?: boolean;
}

/**
 * Update interaction flags on one of the caller's articles. Scoped by userId so
 * a user can never mutate another user's article (zero rows updated → 404). The
 * returned DTO carries no relevance info (not needed for an interaction echo).
 */
export async function updateArticle(
  userId: string,
  id: string,
  data: UpdateArticleInput,
): Promise<ArticleDto> {
  const result = await prisma.article.updateMany({ where: { id, userId }, data });
  if (result.count === 0) {
    throw AppError.notFound('Article not found');
  }

  const row = await prisma.article.findFirstOrThrow({
    where: { id, userId },
    include: { source: { select: { title: true } } },
  });
  return toDto(row, 0, []);
}
