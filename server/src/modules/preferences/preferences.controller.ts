import type { Request, Response } from 'express';
import { z } from 'zod';
import * as preferencesService from './preferences.service';

export const updateSchema = z
  .object({
    hideUnmatched: z.boolean().optional(),
  })
  .refine((data) => data.hideUnmatched !== undefined, {
    message: 'Provide at least one preference to update',
  });

export async function update(req: Request, res: Response): Promise<void> {
  const data = req.body as z.infer<typeof updateSchema>;
  const user = await preferencesService.updatePreferences(req.userId!, data);
  res.status(200).json({ user });
}
