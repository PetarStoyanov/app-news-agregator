import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';

// Mock the feed fetcher so refresh runs the real ingest pipeline against
// fixtures / forced failures without touching the network.
vi.mock('../src/pipeline/fetchFeed', async () => {
  const actual = await vi.importActual<typeof import('../src/pipeline/fetchFeed')>(
    '../src/pipeline/fetchFeed',
  );
  return { ...actual, fetchAndParseFeed: vi.fn() };
});

import { app } from '../src/app';
import { prisma } from '../src/db/prisma';
import { resetDb } from './setup';
import { fetchAndParseFeed, FeedFetchError } from '../src/pipeline/fetchFeed';

const mockedFetch = vi.mocked(fetchAndParseFeed);

async function registerUser(email: string): Promise<{ token: string; userId: string }> {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  return { token: res.body.token as string, userId: res.body.user.id as string };
}

beforeEach(async () => {
  await resetDb();
  mockedFetch.mockReset();
});

describe('POST /api/refresh', () => {
  it('ingests active sources and returns aggregate + per-source counts', async () => {
    const { token, userId } = await registerUser('refresh1@example.com');
    await prisma.source.create({
      data: { userId, title: 'Good Feed', url: 'https://good.test/rss' },
    });

    mockedFetch.mockResolvedValue({
      title: 'Good Feed',
      items: [
        { title: 'A', link: 'https://good.test/a' },
        { title: 'B', link: 'https://good.test/b' },
      ],
    } as never);

    const res = await request(app).post('/api/refresh').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.fetched).toBe(2);
    expect(res.body.added).toBe(2);
    expect(res.body.perSource).toHaveLength(1);
    expect(res.body.perSource[0]).toMatchObject({ title: 'Good Feed', fetched: 2, added: 2 });
  });

  it('tolerates a failing feed: other sources still ingest, error reported per source', async () => {
    const { token, userId } = await registerUser('refresh2@example.com');
    const good = await prisma.source.create({
      data: { userId, title: 'Good', url: 'https://good.test/rss' },
    });
    const bad = await prisma.source.create({
      data: { userId, title: 'Bad', url: 'https://bad.test/rss' },
    });

    mockedFetch.mockImplementation(async (url: string) => {
      if (url.includes('bad.test')) throw new FeedFetchError('Feed request timed out');
      return { title: 'Good', items: [{ title: 'A', link: 'https://good.test/a' }] } as never;
    });

    const res = await request(app).post('/api/refresh').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.added).toBe(1);

    const goodResult = res.body.perSource.find((p: { sourceId: string }) => p.sourceId === good.id);
    const badResult = res.body.perSource.find((p: { sourceId: string }) => p.sourceId === bad.id);
    expect(goodResult.added).toBe(1);
    expect(goodResult.error).toBeUndefined();
    expect(badResult.error).toContain('timed out');

    // The bad source's lastError is recorded for the UI.
    const refreshed = await prisma.source.findUniqueOrThrow({ where: { id: bad.id } });
    expect(refreshed.lastError).toContain('timed out');
  });

  it('skips inactive sources', async () => {
    const { token, userId } = await registerUser('refresh3@example.com');
    await prisma.source.create({
      data: { userId, title: 'Inactive', url: 'https://x.test/rss', isActive: false },
    });

    const res = await request(app).post('/api/refresh').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.perSource).toHaveLength(0);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
