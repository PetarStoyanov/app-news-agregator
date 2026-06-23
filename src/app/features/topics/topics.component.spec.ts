import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TopicsComponent } from './topics.component';
import { AuthService } from '../../core/auth.service';
import { API_BASE_URL } from '../../core/api.config';
import { Topic, User } from '../../shared/models';

const BASE = 'http://localhost:3000/api';

const currentUser: User = {
  id: 'u1',
  email: 'a@b.com',
  hideUnmatched: false,
  createdAt: '2026-06-19T00:00:00.000Z',
};

function topic(overrides: Partial<Topic> = {}): Topic {
  return { id: 't1', userId: 'u1', keyword: 'ai', ...overrides };
}

interface TopicsProbe {
  topics: () => Topic[];
  addForm: { setValue: (v: { keyword: string }) => void };
  addTopic: () => void;
  removeTopic: (t: Topic) => void;
  hideUnmatched: () => boolean;
  onHideUnmatchedChange: (v: boolean) => void;
}

describe('TopicsComponent', () => {
  let httpMock: HttpTestingController;
  let authStub: {
    currentUser: ReturnType<typeof signal<User | null>>;
    setCurrentUser: (u: User) => void;
  };

  beforeEach(() => {
    const userSignal = signal<User | null>(currentUser);
    authStub = {
      currentUser: userSignal,
      setCurrentUser: (u: User) => userSignal.set(u),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
        { provide: AuthService, useValue: authStub as unknown as AuthService },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function create() {
    const fixture = TestBed.createComponent(TopicsComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${BASE}/topics`).flush([topic()]);
    fixture.detectChanges();
    return fixture;
  }

  it('lists topics from the API', () => {
    const cmp = create().componentInstance as unknown as TopicsProbe;
    expect(cmp.topics().length).toBe(1);
  });

  it('adding a keyword POSTs and appends the chip', () => {
    const cmp = create().componentInstance as unknown as TopicsProbe;
    cmp.addForm.setValue({ keyword: 'climate' });
    cmp.addTopic();

    const req = httpMock.expectOne(`${BASE}/topics`);
    expect(req.request.method).toBe('POST');
    req.flush(topic({ id: 't2', keyword: 'climate' }));

    expect(cmp.topics().map((t) => t.keyword)).toContain('climate');
  });

  it('removing a keyword DELETEs and drops the chip', () => {
    const cmp = create().componentInstance as unknown as TopicsProbe;
    cmp.removeTopic(cmp.topics()[0]);

    const req = httpMock.expectOne(`${BASE}/topics/t1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(cmp.topics().length).toBe(0);
  });

  it('toggling hideUnmatched PATCHes preferences and updates the user', () => {
    const cmp = create().componentInstance as unknown as TopicsProbe;
    expect(cmp.hideUnmatched()).toBe(false);

    cmp.onHideUnmatchedChange(true);
    const req = httpMock.expectOne(`${BASE}/preferences`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ hideUnmatched: true });
    req.flush({ user: { ...currentUser, hideUnmatched: true } });

    expect(cmp.hideUnmatched()).toBe(true);
  });
});
