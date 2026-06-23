import type { Request, Response } from 'express';
import { z } from 'zod';
import * as topicsService from './topics.service';

export const createSchema = z.object({
  keyword: z.string().trim().min(1, 'Keyword is required').max(100),
});

export const idParamSchema = z.object({ id: z.string().min(1) });

export async function list(req: Request, res: Response): Promise<void> {
  const topics = await topicsService.listTopics(req.userId!);
  res.status(200).json(topics);
}

export async function create(req: Request, res: Response): Promise<void> {
  const { keyword } = req.body as z.infer<typeof createSchema>;
  const topic = await topicsService.createTopic(req.userId!, keyword);
  res.status(201).json(topic);
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { id } = req.params as z.infer<typeof idParamSchema>;
  await topicsService.deleteTopic(req.userId!, id);
  res.status(204).send();
}
