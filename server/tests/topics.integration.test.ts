import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { resetDb } from './setup';

async function registerUser(email: string): Promise<string> {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  return res.body.token as string;
}

beforeEach(async () => {
  await resetDb();
});

describe('topics — create / list / delete + normalization', () => {
  it('creates a topic, normalizing the keyword to trimmed lowercase', async () => {
    const token = await registerUser('t1@example.com');
    const res = await request(app)
      .post('/api/topics')
      .set('Authorization', `Bearer ${token}`)
      .send({ keyword: '  Climate  ' });

    expect(res.status).toBe(201);
    expect(res.body.keyword).toBe('climate');
  });

  it('lists topics for the caller', async () => {
    const token = await registerUser('t2@example.com');
    await request(app).post('/api/topics').set('Authorization', `Bearer ${token}`).send({ keyword: 'ai' });
    await request(app)
      .post('/api/topics')
      .set('Authorization', `Bearer ${token}`)
      .send({ keyword: 'space' });

    const list = await request(app).get('/api/topics').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.map((t: { keyword: string }) => t.keyword).sort()).toEqual(['ai', 'space']);
  });

  it('rejects a duplicate keyword (case-insensitive) with 409', async () => {
    const token = await registerUser('t3@example.com');
    await request(app).post('/api/topics').set('Authorization', `Bearer ${token}`).send({ keyword: 'AI' });

    const dup = await request(app)
      .post('/api/topics')
      .set('Authorization', `Bearer ${token}`)
      .send({ keyword: 'ai' });
    expect(dup.status).toBe(409);
  });

  it('deletes the caller’s topic', async () => {
    const token = await registerUser('t4@example.com');
    const created = await request(app)
      .post('/api/topics')
      .set('Authorization', `Bearer ${token}`)
      .send({ keyword: 'tech' });

    const del = await request(app)
      .delete(`/api/topics/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);

    const list = await request(app).get('/api/topics').set('Authorization', `Bearer ${token}`);
    expect(list.body).toHaveLength(0);
  });
});

describe('topics — per-user isolation', () => {
  it('does not allow user B to see or delete user A’s topic', async () => {
    const tokenA = await registerUser('ta@example.com');
    const tokenB = await registerUser('tb@example.com');

    const created = await request(app)
      .post('/api/topics')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ keyword: 'private' });
    const id = created.body.id as string;

    const listB = await request(app).get('/api/topics').set('Authorization', `Bearer ${tokenB}`);
    expect(listB.body).toHaveLength(0);

    const delB = await request(app)
      .delete(`/api/topics/${id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(delB.status).toBe(404);
  });
});

describe('preferences — hideUnmatched', () => {
  it('updates hideUnmatched and returns the safe user', async () => {
    const token = await registerUser('pref@example.com');
    const res = await request(app)
      .patch('/api/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ hideUnmatched: true });

    expect(res.status).toBe(200);
    expect(res.body.user.hideUnmatched).toBe(true);
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });
});
