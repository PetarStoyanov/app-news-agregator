import { Prisma, type Topic } from '@prisma/client';
import { prisma } from '../../db/prisma';
import { AppError } from '../../middleware/error';

/** Normalize a keyword for storage & case-insensitive uniqueness: trim + lowercase. */
export function normalizeKeyword(keyword: string): string {
  return keyword.trim().toLowerCase();
}

export async function listTopics(userId: string): Promise<Topic[]> {
  return prisma.topic.findMany({
    where: { userId },
    orderBy: { keyword: 'asc' },
  });
}

export async function createTopic(userId: string, keyword: string): Promise<Topic> {
  const normalized = normalizeKeyword(keyword);
  if (!normalized) {
    throw AppError.badRequest('Keyword cannot be empty');
  }

  try {
    return await prisma.topic.create({
      data: { userId, keyword: normalized },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw AppError.conflict('You already have this keyword');
    }
    throw err;
  }
}

export async function deleteTopic(userId: string, id: string): Promise<void> {
  const result = await prisma.topic.deleteMany({ where: { id, userId } });
  if (result.count === 0) {
    throw AppError.notFound('Topic not found');
  }
}
