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

export interface FeedFilters {
  sources?: string[];
  topics?: string[];
  from?: string;
  to?: string;
  status?: FeedStatus;
  page?: number;
  pageSize?: number;
}

export interface FeedResponse {
  items: ArticleDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface UpdateArticleRequest {
  isRead?: boolean;
  isSaved?: boolean;
  isHidden?: boolean;
}

export interface RefreshSourceResult {
  sourceId: string;
  title: string;
  fetched: number;
  added: number;
  error?: string;
}

export interface RefreshResponse {
  fetched: number;
  added: number;
  perSource: RefreshSourceResult[];
}
