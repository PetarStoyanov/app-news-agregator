import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { User } from '@prisma/client';
import { prisma } from '../../db/prisma';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error';
import type { JwtPayload } from '../../middleware/auth';

const BCRYPT_COST = 12; // ≥ 10 per best-practices skill

/** Safe public view of a user — never exposes passwordHash. */
export interface SafeUser {
  id: string;
  email: string;
  hideUnmatched: boolean;
  createdAt: Date;
}

export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    email: user.email,
    hideUnmatched: user.hideUnmatched,
    createdAt: user.createdAt,
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(userId: string): string {
  const payload: JwtPayload = { sub: userId };
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.jwtSecret, options);
}

export async function register(
  email: string,
  password: string,
): Promise<{ token: string; user: SafeUser }> {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw AppError.conflict('An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email: normalizedEmail, passwordHash },
  });

  return { token: signToken(user.id), user: toSafeUser(user) };
}

export async function login(
  email: string,
  password: string,
): Promise<{ token: string; user: SafeUser }> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  // Same error for unknown email and wrong password — avoid leaking which is wrong.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw AppError.unauthorized('Invalid email or password');
  }

  return { token: signToken(user.id), user: toSafeUser(user) };
}

export async function getUserById(userId: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw AppError.notFound('User not found');
  }
  return toSafeUser(user);
}
