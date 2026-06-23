import type { Request, Response } from 'express';
import { z } from 'zod';
import * as sourcesService from './sources.service';

export const createSchema = z.object({
  url: z.string().trim().url('A valid feed URL is required'),
});

export const updateSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.title !== undefined || data.isActive !== undefined, {
    message: 'Provide at least one field to update',
  });

export const idParamSchema = z.object({ id: z.string().min(1) });

export async function list(req: Request, res: Response): Promise<void> {
  const sources = await sourcesService.listSources(req.userId!);
  res.status(200).json(sources);
}

export async function create(req: Request, res: Response): Promise<void> {
  const { url } = req.body as z.infer<typeof createSchema>;
  const source = await sourcesService.createSource(req.userId!, url);
  res.status(201).json(source);
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = req.params as z.infer<typeof idParamSchema>;
  const data = req.body as z.infer<typeof updateSchema>;
  const source = await sourcesService.updateSource(req.userId!, id, data);
  res.status(200).json(source);
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { id } = req.params as z.infer<typeof idParamSchema>;
  await sourcesService.deleteSource(req.userId!, id);
  res.status(204).send();
}
