import type { Request, Response } from 'express';
import { z } from 'zod';
import * as authService from './auth.service';

export const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1, 'Password is required'),
});

export async function register(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as z.infer<typeof registerSchema>;
  const result = await authService.register(email, password);
  res.status(201).json(result);
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const result = await authService.login(email, password);
  res.status(200).json(result);
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getUserById(req.userId!);
  res.status(200).json({ user });
}
