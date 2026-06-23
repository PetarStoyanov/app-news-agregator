import type { Request, Response } from 'express';
import { z } from 'zod';
import * as articlesService from './articles.service';

const dateString = z
  .string()
  .datetime({ offset: true })
  .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected an ISO date'))
  .transform((value) => new Date(value));

// A repeatable query param (`?source=a&source=b`) arrives as a string or an
// array of strings; normalize either to a cleaned string[] (or undefined).
const stringArray = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    const cleaned = (Array.isArray(value) ? value : [value])
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return cleaned.length > 0 ? cleaned : undefined;
  });

export const feedQuerySchema = z.object({
  source: stringArray,
  topic: stringArray,
  from: dateString.optional(),
  to: dateString.optional(),
  status: z.enum(['read', 'unread', 'saved', 'hidden']).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const updateSchema = z
  .object({
    isRead: z.boolean().optional(),
    isSaved: z.boolean().optional(),
    isHidden: z.boolean().optional(),
  })
  .refine(
    (data) => data.isRead !== undefined || data.isSaved !== undefined || data.isHidden !== undefined,
    { message: 'Provide at least one field to update' },
  );

export const idParamSchema = z.object({ id: z.string().min(1) });

export async function getFeed(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as z.infer<typeof feedQuerySchema>;
  const result = await articlesService.getFeed(req.userId!, query);
  res.status(200).json(result);
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = req.params as z.infer<typeof idParamSchema>;
  const data = req.body as z.infer<typeof updateSchema>;
  const article = await articlesService.updateArticle(req.userId!, id, data);
  res.status(200).json(article);
}
