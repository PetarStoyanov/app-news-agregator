import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { CreateSourceRequest, Source, UpdateSourceRequest } from '../shared/models';

/** Typed CRUD for the user's RSS/Atom sources. */
@Service()
export class SourcesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(): Observable<Source[]> {
    return this.http.get<Source[]>(`${this.baseUrl}/sources`);
  }

  create(body: CreateSourceRequest): Observable<Source> {
    return this.http.post<Source>(`${this.baseUrl}/sources`, body);
  }

  update(id: string, body: UpdateSourceRequest): Observable<Source> {
    return this.http.patch<Source>(`${this.baseUrl}/sources/${id}`, body);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/sources/${id}`);
  }
}
