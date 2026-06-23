import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';

// Mock the feed pipeline so tests never hit the network. We re-export the real
// FeedFetchError/hostnameOf so the service's instanceof checks still work.
vi.mock('../src/pipeline/fetchFeed', async () => {
  const actual = await vi.importActual<typeof import('../src/pipeline/fetchFeed')>(
    '../src/pipeline/fetchFeed',
  );
  return {
    ...actual,
    fetchAndParseFeed: vi.fn(),
  };
});

import { app } from '../src/app';
import { resetDb } from './setup';
import { fetchAndParseFeed, FeedFetchError } from '../src/pipeline/fetchFeed';

const mockedFetch = vi.mocked(fetchAndParseFeed);

async function registerUser(email: string): Promise<string> {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  return res.body.token as string;
}

beforeEach(async () => {
  await resetDb();
  mockedFetch.mockReset();
});

describe('sources — create with feed validation (mocked)', () => {
  it('creates a source and captures the parsed feed title', async () => {
    mockedFetch.mockResolvedValueOnce({ title: 'Example Feed', items: [] } as never);
    const token = await registerUser('s1@example.com');

    const res = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://example.com/feed.xml' });

    expect(res.status).toBe(201);
    expect(res.body.title).toBe('Example Feed');
    expect(res.body.url).toBe('https://example.com/feed.xml');
    expect(res.body.isActive).toBe(true);
  });

  it('falls back to hostname when the feed has no title', async () => {
    mockedFetch.mockResolvedValueOnce({ items: [] } as never);
    const token = await registerUser('s2@example.com');

    const res = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://news.example.org/rss' });

    expect(res.status).toBe(201);
    expect(res.body.title).toBe('news.example.org');
  });

  it('rejects an unreachable/unparseable feed with 400', async () => {
    mockedFetch.mockRejectedValueOnce(new FeedFetchError('Feed is not a valid RSS or Atom document'));
    const token = await registerUser('s3@example.com');

    const res = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://example.com/not-a-feed' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('valid RSS');
  });

  it('rejects a duplicate feed (same user + url) with 409', async () => {
    mockedFetch.mockResolvedValue({ title: 'Dup', items: [] } as never);
    const token = await registerUser('s4@example.com');
    const payload = { url: 'https://example.com/dup.xml' };

    const first = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(second.status).toBe(409);
  });

  it('rejects an invalid URL with 400 before fetching', async () => {
    const token = await registerUser('s5@example.com');
    const res = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'not-a-url' });

    expect(res.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});

describe('sources — CRUD + per-user isolation', () => {
  it('lists, updates, and deletes the caller’s own sources', async () => {
    mockedFetch.mockResolvedValue({ title: 'Mine', items: [] } as never);
    const token = await registerUser('owner@example.com');

    const created = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://example.com/mine.xml' });
    const id = created.body.id as string;

    const list = await request(app).get('/api/sources').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);

    const patched = await request(app)
      .patch(`/api/sources/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false, title: 'Renamed' });
    expect(patched.status).toBe(200);
    expect(patched.body.isActive).toBe(false);
    expect(patched.body.title).toBe('Renamed');

    const del = await request(app)
      .delete(`/api/sources/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);
  });

  it('does not allow user B to read, update, or delete user A’s source', async () => {
    mockedFetch.mockResolvedValue({ title: 'A feed', items: [] } as never);
    const tokenA = await registerUser('a@example.com');
    const tokenB = await registerUser('b@example.com');

    const created = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ url: 'https://example.com/a.xml' });
    const id = created.body.id as string;

    // B's list is empty.
    const listB = await request(app).get('/api/sources').set('Authorization', `Bearer ${tokenB}`);
    expect(listB.body).toHaveLength(0);

    // B cannot patch A's source.
    const patchB = await request(app)
      .patch(`/api/sources/${id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ isActive: false });
    expect(patchB.status).toBe(404);

    // B cannot delete A's source.
    const delB = await request(app)
      .delete(`/api/sources/${id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(delB.status).toBe(404);

    // A's source is untouched.
    const listA = await request(app).get('/api/sources').set('Authorization', `Bearer ${tokenA}`);
    expect(listA.body).toHaveLength(1);
    expect(listA.body[0].isActive).toBe(true);
  });
});
