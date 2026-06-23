import { PrismaClient } from '@prisma/client';

// Single PrismaClient instance reused across the app. Multiple clients exhaust
// the connection pool, and tsx watch can re-evaluate modules — so we cache the
// instance on globalThis to guard against re-instantiation in dev/watch.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
