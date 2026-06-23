import { prisma } from '../../db/prisma';
import { toSafeUser, type SafeUser } from '../auth/auth.service';

export async function updatePreferences(
  userId: string,
  data: { hideUnmatched?: boolean },
): Promise<SafeUser> {
  // where is scoped by id (the authenticated user) — no cross-user access.
  const user = await prisma.user.update({
    where: { id: userId },
    data,
  });
  return toSafeUser(user);
}
