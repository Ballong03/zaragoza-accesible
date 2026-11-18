import type { z } from 'zod';
import { HttpError } from './error-handler.js';

export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const details: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? '_');
      (details[key] ??= []).push(issue.message);
    }
    throw new HttpError(400, 'Datos no válidos', details);
  }
  return result.data;
}
