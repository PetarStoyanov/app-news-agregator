import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { CreateTopicRequest, MeResponse, Topic } from '../shared/models';

/** Typed CRUD for interest keywords, plus the hideUnmatched preference. */
@Service()
export class TopicsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(): Observable<Topic[]> {
    return this.http.get<Topic[]>(`${this.baseUrl}/topics`);
  }

  create(body: CreateTopicRequest): Observable<Topic> {
    return this.http.post<Topic>(`${this.baseUrl}/topics`, body);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/topics/${id}`);
  }

  updatePreferences(hideUnmatched: boolean): Observable<MeResponse> {
    return this.http.patch<MeResponse>(`${this.baseUrl}/preferences`, { hideUnmatched });
  }
}
