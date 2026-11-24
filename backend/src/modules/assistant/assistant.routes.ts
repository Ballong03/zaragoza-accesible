import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { optionalAuth } from '../../middleware/require-auth.js';
import { parseBody } from '../../middleware/validate.js';
import type { AiProvider } from '../ai/ai-provider.js';
import type { OrsClient } from '../routing/ors-client.js';
import { lonLatSchema } from '../routing/routing.schemas.js';
import { runAssistant } from './assistant.service.js';

const askSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, { error: 'Escribe tu pregunta' })
    .max(500, { error: 'La pregunta no puede superar 500 caracteres' }),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(2000) }))
    .max(6, { error: 'Historial demasiado largo' })
    .default([]),
  here: lonLatSchema.optional(),
  profileSlug: z.string().trim().max(60).optional(),
});

export function assistantRoutes(deps: {
  db: Db;
  ors: OrsClient;
  ai: AiProvider;
  jwtSecret: string;
}): Router {
  const router = Router();
  router.post('/', optionalAuth(deps), async (req, res) => {
    const input = parseBody(askSchema, req.body);
    res.json(await runAssistant(deps, { ...input, userId: req.user?.id }));
  });
  return router;
}
