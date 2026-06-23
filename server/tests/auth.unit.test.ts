import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import {
  hashPassword,
  verifyPassword,
  signToken,
} from '../src/modules/auth/auth.service';

describe('auth unit — password hashing', () => {
  it('hashes a password to a non-plaintext bcrypt string and verifies it', async () => {
    const password = 'password123';
    const hash = await hashPassword(password);

    expect(hash).not.toBe(password);
    expect(hash).toMatch(/^\$2[aby]\$/); // bcrypt prefix
    expect(await verifyPassword(password, hash)).toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('correct-horse');
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
  });
});

describe('auth unit — JWT issue/verify', () => {
  it('signs a token whose payload subject is the user id and verifies with HS256', () => {
    const token = signToken('user-123');
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string, {
      algorithms: ['HS256'],
    }) as { sub: string };

    expect(decoded.sub).toBe('user-123');
  });

  it('fails verification with a wrong secret', () => {
    const token = signToken('user-123');
    expect(() => jwt.verify(token, 'a-different-secret')).toThrow();
  });
});
