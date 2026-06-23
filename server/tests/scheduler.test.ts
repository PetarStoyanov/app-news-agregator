import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock the feed fetcher so the cycle runs the real ingest against fixtures /
// forced failures. node-cron timers are never started; we call runFetchCycle().
vi.mock('../src/pipeline/fetchFeed', async () => {
  const actual = await vi.importActual<typeof import('../src/pipeline/fetchFeed')>(
    '../src/pipeline/fetchFeed',
  );
  return { ...actual, fetchAndParseFeed: vi.fn() };
});

import { runFetchCycle } from '../src/scheduler/cron';
import { prisma } from '../src/db/prisma';
import { resetDb } from './setup';
import { fetchAndParseFeed, FeedFetchError } from '../src/pipeline/fetchFeed';

const mockedFetch = vi.mocked(fetchAndParseFeed);

beforeEach(async () => {
  await resetDb();
  mockedFetch.mockReset();
});

describe('runFetchCycle — all active sources across all users', () => {
  it('ingests every active source for every user (mocked feeds)', async () => {
    const u1 = await prisma.user.create({ data: { email: 'cron-a@test.com', passwordHash: 'x' } });
    const u2 = await prisma.user.create({ data: { email: 'cron-b@test.com', passwordHash: 'x' } });
    await prisma.source.create({ data: { userId: u1.id, title: 'A', url: 'https://a.test/rss' } });
    await prisma.source.create({ data: { userId: u2.id, title: 'B', url: 'https://b.test/rss' } });

    mockedFetch.mockResolvedValue({
      items: [{ title: 'x', link: 'https://x.test/x' }],
    } as never);

    const results = await runFetchCycle();
    expect(results).toHaveLength(2);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
    expect(results.every((r) => r.added === 1)).toBe(true);
  });

  it('does not start a cycle for inactive sources', async () => {
    const u = await prisma.user.create({ data: { email: 'cron-c@test.com', passwordHash: 'x' } });
    await prisma.source.create({
      data: { userId: u.id, title: 'Off', url: 'https://off.test/rss', isActive: false },
    });

    const results = await runFetchCycle();
    expect(results).toHaveLength(0);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('one failing feed does not stop the others', async () => {
    const u = await prisma.user.create({ data: { email: 'cron-d@test.com', passwordHash: 'x' } });
    const good = await prisma.source.create({
      data: { userId: u.id, title: 'Good', url: 'https://good.test/rss' },
    });
    const bad = await prisma.source.create({
      data: { userId: u.id, title: 'Bad', url: 'https://bad.test/rss' },
    });

    mockedFetch.mockImplementation(async (url: string) => {
      if (url.includes('bad.test')) throw new FeedFetchError('boom');
      return { items: [{ title: 'ok', link: 'https://good.test/ok' }] } as never;
    });

    const results = await runFetchCycle();
    const goodResult = results.find((r) => r.sourceId === good.id);
    const badResult = results.find((r) => r.sourceId === bad.id);
    expect(goodResult?.added).toBe(1);
    expect(goodResult?.error).toBeUndefined();
    expect(badResult?.error).toBe('boom');
  });
});
