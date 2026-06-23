import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/api.config';
import {
  ArticleDto,
  FeedFilters,
  FeedResponse,
  RefreshResponse,
  UpdateArticleRequest,
} from '../../shared/models';

/** Typed access to the feed, article interactions, and manual refresh. */
@Service()
export class FeedService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  getFeed(filters: FeedFilters = {}): Observable<FeedResponse> {
    let params = new HttpParams();
    for (const source of filters.sources ?? []) {
      params = params.append('source', source);
    }
    for (const topic of filters.topics ?? []) {
      params = params.append('topic', topic);
    }
    if (filters.from) {
      params = params.set('from', filters.from);
    }
    if (filters.to) {
      params = params.set('to', filters.to);
    }
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.page != null) {
      params = params.set('page', String(filters.page));
    }
    if (filters.pageSize != null) {
      params = params.set('pageSize', String(filters.pageSize));
    }
    return this.http.get<FeedResponse>(`${this.baseUrl}/feed`, { params });
  }

  updateArticle(id: string, patch: UpdateArticleRequest): Observable<ArticleDto> {
    return this.http.patch<ArticleDto>(`${this.baseUrl}/articles/${id}`, patch);
  }

  refresh(): Observable<RefreshResponse> {
    return this.http.post<RefreshResponse>(`${this.baseUrl}/refresh`, {});
  }
}
