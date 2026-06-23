import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { prisma } from '../src/db/prisma';
import { resetDb } from './setup';

async function registerUser(email: string): Promise<{ token: string; userId: string }> {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  return { token: res.body.token as string, userId: res.body.user.id as string };
}

async function makeSource(userId: string, title: string, url: string): Promise<string> {
  const s = await prisma.source.create({ data: { userId, title, url } });
  return s.id;
}

interface SeedArticle {
  sourceId: string;
  title: string;
  summary?: string;
  link: string;
  dedupKey: string;
  publishedAt?: Date;
  isRead?: boolean;
  isSaved?: boolean;
  isHidden?: boolean;
}

async function seedArticle(userId: string, a: SeedArticle): Promise<string> {
  const row = await prisma.article.create({
    data: {
      userId,
      sourceId: a.sourceId,
      title: a.title,
      summary: a.summary ?? null,
      link: a.link,
      dedupKey: a.dedupKey,
      publishedAt: a.publishedAt ?? null,
      isRead: a.isRead ?? false,
      isSaved: a.isSaved ?? false,
      isHidden: a.isHidden ?? false,
    },
  });
  return row.id;
}

beforeEach(async () => {
  await resetDb();
});

describe('GET /api/feed — ranking, filtering, pagination', () => {
  it('returns ArticleDto items with sourceTitle, relevanceScore, matchedKeywords; ranked', async () => {
    const { token, userId } = await registerUser('feed1@example.com');
    await prisma.topic.createMany({
      data: [
        { userId, keyword: 'ai' },
        { userId, keyword: 'climate' },
      ],
    });
    const src = await makeSource(userId, 'Tech Daily', 'https://tech.test/rss');

    await seedArticle(userId, {
      sourceId: src,
      title: 'No keywords here',
      link: 'https://tech.test/a',
      dedupKey: 'k1',
      publishedAt: new Date('2026-06-18T00:00:00Z'),
    });
    await seedArticle(userId, {
      sourceId: src,
      title: 'AI and climate news',
      summary: 'ai again',
      link: 'https://tech.test/b',
      dedupKey: 'k2',
      publishedAt: new Date('2026-06-10T00:00:00Z'),
    });

    const res = await request(app).get('/api/feed').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(20);

    const [first, second] = res.body.items;
    expect(first.title).toBe('AI and climate news');
    expect(first.sourceTitle).toBe('Tech Daily');
    expect(first.relevanceScore).toBeGreaterThan(0);
    expect(first.matchedKeywords).toEqual(expect.arrayContaining(['ai', 'climate']));
    expect(second.relevanceScore).toBe(0);
  });

  it('filters by source id', async () => {
    const { token, userId } = await registerUser('feed2@example.com');
    const src1 = await makeSource(userId, 'S1', 'https://s1.test/rss');
    const src2 = await makeSource(userId, 'S2', 'https://s2.test/rss');
    await seedArticle(userId, { sourceId: src1, title: 'one', link: 'l1', dedupKey: 'd1' });
    await seedArticle(userId, { sourceId: src2, title: 'two', link: 'l2', dedupKey: 'd2' });

    const res = await request(app)
      .get(`/api/feed?source=${src1}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].sourceId).toBe(src1);
  });

  it('filters by date range (from/to on publishedAt)', async () => {
    const { token, userId } = await registerUser('feed3@example.com');
    const src = await makeSource(userId, 'S', 'https://s.test/rss');
    await seedArticle(userId, {
      sourceId: src,
      title: 'old',
      link: 'l1',
      dedupKey: 'd1',
      publishedAt: new Date('2026-01-01T00:00:00Z'),
    });
    await seedArticle(userId, {
      sourceId: src,
      title: 'new',
      link: 'l2',
      dedupKey: 'd2',
      publishedAt: new Date('2026-06-15T00:00:00Z'),
    });

    const res = await request(app)
      .get('/api/feed?from=2026-06-01')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].title).toBe('new');
  });

  it('filters by status (saved) and excludes hidden by default', async () => {
    const { token, userId } = await registerUser('feed4@example.com');
    const src = await makeSource(userId, 'S', 'https://s.test/rss');
    await seedArticle(userId, { sourceId: src, title: 'saved', link: 'l1', dedupKey: 'd1', isSaved: true });
    await seedArticle(userId, { sourceId: src, title: 'plain', link: 'l2', dedupKey: 'd2' });
    await seedArticle(userId, { sourceId: src, title: 'hidden', link: 'l3', dedupKey: 'd3', isHidden: true });

    const def = await request(app).get('/api/feed').set('Authorization', `Bearer ${token}`);
    expect(def.body.total).toBe(2); // hidden excluded

    const saved = await request(app)
      .get('/api/feed?status=saved')
      .set('Authorization', `Bearer ${token}`);
    expect(saved.body.total).toBe(1);
    expect(saved.body.items[0].title).toBe('saved');

    const hidden = await request(app)
      .get('/api/feed?status=hidden')
      .set('Authorization', `Bearer ${token}`);
    expect(hidden.body.total).toBe(1);
    expect(hidden.body.items[0].title).toBe('hidden');
  });

  it('paginates', async () => {
    const { token, userId } = await registerUser('feed5@example.com');
    const src = await makeSource(userId, 'S', 'https://s.test/rss');
    for (let i = 0; i < 5; i++) {
      await seedArticle(userId, {
        sourceId: src,
        title: `item ${i}`,
        link: `l${i}`,
        dedupKey: `d${i}`,
        publishedAt: new Date(`2026-06-${10 + i}T00:00:00Z`),
      });
    }

    const page1 = await request(app)
      .get('/api/feed?page=1&pageSize=2')
      .set('Authorization', `Bearer ${token}`);
    expect(page1.body.total).toBe(5);
    expect(page1.body.items).toHaveLength(2);

    const page3 = await request(app)
      .get('/api/feed?page=3&pageSize=2')
      .set('Authorization', `Bearer ${token}`);
    expect(page3.body.items).toHaveLength(1);
  });
});

describe('PATCH /api/articles/:id — interactions + isolation', () => {
  it('updates read/save/hide flags on the caller’s article', async () => {
    const { token, userId } = await registerUser('patch1@example.com');
    const src = await makeSource(userId, 'S', 'https://s.test/rss');
    const id = await seedArticle(userId, { sourceId: src, title: 't', link: 'l', dedupKey: 'd1' });

    const res = await request(app)
      .patch(`/api/articles/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isRead: true, isSaved: true });
    expect(res.status).toBe(200);
    expect(res.body.isRead).toBe(true);
    expect(res.body.isSaved).toBe(true);

    const row = await prisma.article.findUniqueOrThrow({ where: { id } });
    expect(row.isRead).toBe(true);
  });

  it('returns 404 when patching another user’s article (isolation)', async () => {
    const a = await registerUser('owner-a@example.com');
    const b = await registerUser('owner-b@example.com');
    const src = await makeSource(a.userId, 'S', 'https://s.test/rss');
    const id = await seedArticle(a.userId, { sourceId: src, title: 't', link: 'l', dedupKey: 'd1' });

    const res = await request(app)
      .patch(`/api/articles/${id}`)
      .set('Authorization', `Bearer ${b.token}`)
      .send({ isRead: true });
    expect(res.status).toBe(404);

    const row = await prisma.article.findUniqueOrThrow({ where: { id } });
    expect(row.isRead).toBe(false); // untouched
  });

  it('rejects an empty interaction body with 400', async () => {
    const { token, userId } = await registerUser('patch3@example.com');
    const src = await makeSource(userId, 'S', 'https://s.test/rss');
    const id = await seedArticle(userId, { sourceId: src, title: 't', link: 'l', dedupKey: 'd1' });

    const res = await request(app)
      .patch(`/api/articles/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(400);
  });
});
