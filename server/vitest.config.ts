import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    // Provisions an isolated temp SQLite DB and sets test env vars before any
    // test module (and the Prisma singleton) is imported.
    setupFiles: ['./tests/setup.ts'],
    // Run sequentially to avoid SQLite file contention in integration tests.
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
});
