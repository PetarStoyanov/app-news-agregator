import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Create a throwaway SQLite database for the test run so tests never touch the
// developer's dev.db. We point DATABASE_URL at it BEFORE anything imports the
// Prisma singleton, then push the schema. Required test env vars are set here so
// config/env validation passes without a real .env.
const tempDir = mkdtempSync(join(tmpdir(), 'news-test-'));
const dbFile = join(tempDir, 'test.db');

process.env.DATABASE_URL = `file:${dbFile}`;
process.env.JWT_SECRET = 'test-secret-do-not-use-in-production';
process.env.JWT_EXPIRES_IN = '1h';
process.env.CORS_ORIGIN = 'http://localhost:4200';
process.env.NODE_ENV = 'test';

// Apply the schema to the fresh database (no migration history needed for tests).
execSync('npx prisma db push --skip-generate --accept-data-loss', {
  stdio: 'ignore',
  env: process.env,
});

export async function resetDb(): Promise<void> {
  const { prisma } = await import('../src/db/prisma');
  // Delete in dependency order; cascades also cover children, but be explicit.
  await prisma.article.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.source.deleteMany();
  await prisma.user.deleteMany();
}

process.on('exit', () => {
  try {
    rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // best-effort cleanup
  }
});
