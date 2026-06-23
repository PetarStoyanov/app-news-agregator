import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { SourcesComponent } from './sources.component';
import { API_BASE_URL } from '../../core/api.config';
import { Source } from '../../shared/models';

const BASE = 'http://localhost:3000/api';

function source(overrides: Partial<Source> = {}): Source {
  return {
    id: 's1',
    userId: 'u1',
    url: 'https://example.com/feed.xml',
    title: 'Example',
    isActive: true,
    lastFetchedAt: null,
    lastError: null,
    createdAt: '2026-06-19T00:00:00.000Z',
    ...overrides,
  };
}

interface SourcesProbe {
  sources: () => Source[];
  addForm: { setValue: (v: { url: string }) => void };
  addSource: () => void;
  addError: () => string | null;
  removeSource: (s: Source) => void;
}

describe('SourcesComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function create() {
    const fixture = TestBed.createComponent(SourcesComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${BASE}/sources`).flush([source()]);
    fixture.detectChanges();
    return fixture;
  }

  it('lists sources loaded from the API', () => {
    const fixture = create();
    const cmp = fixture.componentInstance as unknown as SourcesProbe;
    expect(cmp.sources().length).toBe(1);
  });

  it('adding a source POSTs and prepends it to the list', () => {
    const fixture = create();
    const cmp = fixture.componentInstance as unknown as SourcesProbe;

    cmp.addForm.setValue({ url: 'https://news.example.com/rss' });
    cmp.addSource();

    const req = httpMock.expectOne(`${BASE}/sources`);
    expect(req.request.method).toBe('POST');
    req.flush(source({ id: 's2', url: 'https://news.example.com/rss', title: 'News' }));

    expect(cmp.sources().length).toBe(2);
    expect(cmp.sources()[0].id).toBe('s2');
  });

  it('shows the invalid-feed error message from a 400', () => {
    const fixture = create();
    const cmp = fixture.componentInstance as unknown as SourcesProbe;

    cmp.addForm.setValue({ url: 'https://bad.example.com' });
    cmp.addSource();

    httpMock
      .expectOne(`${BASE}/sources`)
      .flush(
        { error: { message: 'Feed is unreachable or invalid' } },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(cmp.addError()).toBe('Feed is unreachable or invalid');
    expect(cmp.sources().length).toBe(1);
  });

  it('deleting a source DELETEs and removes it from the list', () => {
    const fixture = create();
    const cmp = fixture.componentInstance as unknown as SourcesProbe;

    cmp.removeSource(cmp.sources()[0]);
    const req = httpMock.expectOne(`${BASE}/sources/s1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(cmp.sources().length).toBe(0);
  });
});
