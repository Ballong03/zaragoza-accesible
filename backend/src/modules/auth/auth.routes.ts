import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { parseBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import { login, register } from './auth.service.js';

export function authRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const input = parseBody(registerSchema, req.body);
    res.status(201).json(await register(deps.db, input, deps.jwtSecret));
  });

  router.post('/login', async (req, res) => {
    const input = parseBody(loginSchema, req.body);
    res.json(await login(deps.db, input, deps.jwtSecret));
  });

  router.get('/me', requireAuth(deps), (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
