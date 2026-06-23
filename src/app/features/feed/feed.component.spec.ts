import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { FeedComponent } from './feed.component';
import { API_BASE_URL } from '../../core/api.config';
import { ArticleDto, FeedResponse, Source, Topic } from '../../shared/models';

const BASE = 'http://localhost:3000/api';

function source(): Source {
  return {
    id: 's1',
    userId: 'u1',
    url: 'https://example.com/rss',
    title: 'Tech Daily',
    isActive: true,
    lastFetchedAt: null,
    lastError: null,
    createdAt: '2026-06-18T12:00:00.000Z',
  };
}

function topic(): Topic {
  return { id: 't1', userId: 'u1', keyword: 'ai' };
}

function article(overrides: Partial<ArticleDto> = {}): ArticleDto {
  return {
    id: 'a1',
    sourceId: 's1',
    sourceTitle: 'Tech Daily',
    title: 'Big AI news',
    summary: 'Something about ai happened today.',
    link: 'https://example.com/1',
    imageUrl: null,
    publishedAt: '2026-06-18T12:00:00.000Z',
    isRead: false,
    isSaved: false,
    isHidden: false,
    createdAt: '2026-06-18T12:00:00.000Z',
    relevanceScore: 3,
    matchedKeywords: ['ai'],
    ...overrides,
  };
}

function feedResponse(items: ArticleDto[]): FeedResponse {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

function flushInitial(httpMock: HttpTestingController, items: ArticleDto[]): void {
  // The component loads sources and topics on construction; once both arrive it
  // defaults to "all selected" and issues a single feed request.
  httpMock.expectOne(`${BASE}/sources`).flush([source()]);
  httpMock.expectOne(`${BASE}/topics`).flush([topic()]);
  const feedReq = httpMock.expectOne((r) => r.url === `${BASE}/feed`);
  feedReq.flush(feedResponse(items));
}

describe('FeedComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: BASE },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('renders feed items returned by the API', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.detectChanges();
    flushInitial(httpMock, [article({ id: 'a1' }), article({ id: 'a2' })]);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('app-article-card');
    expect(cards.length).toBe(2);
  });

  it('changing a filter triggers a new feed request with that param', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.detectChanges();
    flushInitial(httpMock, [article()]);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      statusFilter: { set: (v: string) => void };
      onFilterChange: () => void;
    };
    cmp.statusFilter.set('saved');
    cmp.onFilterChange();

    const req = httpMock.expectOne((r) => r.url === `${BASE}/feed` && r.params.get('status') === 'saved');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(feedResponse([]));
  });

  it('an article action calls PATCH and updates state', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.detectChanges();
    flushInitial(httpMock, [article({ id: 'a1', isSaved: false })]);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      onArticleAction: (a: ArticleDto, p: { isSaved?: boolean }) => void;
      articles: () => ArticleDto[];
    };
    cmp.onArticleAction(cmp.articles()[0], { isSaved: true });

    const req = httpMock.expectOne(`${BASE}/articles/a1`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isSaved: true });
    req.flush(article({ id: 'a1', isSaved: true }));

    expect(cmp.articles()[0].isSaved).toBe(true);
  });

  it('hiding an article removes it from the default view', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.detectChanges();
    flushInitial(httpMock, [article({ id: 'a1' }), article({ id: 'a2' })]);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      onArticleAction: (a: ArticleDto, p: { isHidden?: boolean }) => void;
      articles: () => ArticleDto[];
    };
    cmp.onArticleAction(cmp.articles()[0], { isHidden: true });
    // Optimistically removed before the response.
    expect(cmp.articles().length).toBe(1);

    httpMock.expectOne(`${BASE}/articles/a1`).flush(article({ id: 'a1', isHidden: true }));
    expect(cmp.articles().some((a) => a.id === 'a1')).toBe(false);
  });

  it('selecting specific sources sends repeated source params', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.detectChanges();
    flushInitial(httpMock, [article()]);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      onSourcesChange: (v: string[]) => void;
    };
    cmp.onSourcesChange(['s1', 's2']);

    const req = httpMock.expectOne((r) => r.url === `${BASE}/feed`);
    expect(req.request.params.getAll('source')).toEqual(['s1', 's2']);
    req.flush(feedResponse([]));
  });

  it('clearing sources disables querying and shows no articles', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.detectChanges();
    flushInitial(httpMock, [article(), article({ id: 'a2' })]);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      onSourcesChange: (v: string[]) => void;
      canQuery: () => boolean;
      articles: () => ArticleDto[];
    };
    cmp.onSourcesChange([]);

    expect(cmp.canQuery()).toBe(false);
    httpMock.expectNone((r) => r.url === `${BASE}/feed`);
    expect(cmp.articles().length).toBe(0);
  });
});
