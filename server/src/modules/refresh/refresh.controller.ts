import type { Request, Response } from 'express';
import * as refreshService from './refresh.service';

export async function refresh(req: Request, res: Response): Promise<void> {
  const result = await refreshService.refreshUser(req.userId!);
  res.status(200).json(result);
}
