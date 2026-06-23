import { Prisma, type Source } from '@prisma/client';
import { prisma } from '../../db/prisma';
import { AppError } from '../../middleware/error';
import { fetchAndParseFeed, FeedFetchError, hostnameOf } from '../../pipeline/fetchFeed';

export async function listSources(userId: string): Promise<Source[]> {
  return prisma.source.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createSource(userId: string, url: string): Promise<Source> {
  const trimmedUrl = url.trim();

  // Validate the feed is reachable and parseable before persisting.
  let title: string;
  try {
    const feed = await fetchAndParseFeed(trimmedUrl);
    title = (feed.title ?? '').trim() || hostnameOf(trimmedUrl);
  } catch (err) {
    if (err instanceof FeedFetchError) {
      throw AppError.badRequest(err.message, { url: trimmedUrl });
    }
    throw err;
  }

  try {
    return await prisma.source.create({
      data: { userId, url: trimmedUrl, title },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw AppError.conflict('You have already added this feed');
    }
    throw err;
  }
}

export async function updateSource(
  userId: string,
  id: string,
  data: { title?: string; isActive?: boolean },
): Promise<Source> {
  // Scope by userId so one user can never mutate another's source.
  const result = await prisma.source.updateMany({
    where: { id, userId },
    data,
  });
  if (result.count === 0) {
    throw AppError.notFound('Source not found');
  }
  // updateMany doesn't return the row; fetch the (now scoped-safe) record.
  return prisma.source.findFirstOrThrow({ where: { id, userId } });
}

export async function deleteSource(userId: string, id: string): Promise<void> {
  const result = await prisma.source.deleteMany({ where: { id, userId } });
  if (result.count === 0) {
    throw AppError.notFound('Source not found');
  }
}
