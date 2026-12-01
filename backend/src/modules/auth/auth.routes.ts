import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { parseBody } from '../../middleware/validate.js';
import { evaluatorSchema, googleLoginSchema, loginSchema, registerSchema } from './auth.schemas.js';
import { login, loginAsEvaluator, loginWithGoogle, register } from './auth.service.js';
import type { GoogleVerifier } from './google-verifier.js';

export function authRoutes(deps: {
  db: Db;
  jwtSecret: string;
  google: GoogleVerifier | null;
  evaluatorAccess?: { key: string; until: Date; email: string };
}): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const input = parseBody(registerSchema, req.body);
    res
      .status(201)
      .json(await register(deps.db, input, deps.jwtSecret, deps.evaluatorAccess?.email));
  });

  router.post('/login', async (req, res) => {
    const input = parseBody(loginSchema, req.body);
    res.json(await login(deps.db, input, deps.jwtSecret));
  });

  router.post('/google', async (req, res) => {
    const { credential } = parseBody(googleLoginSchema, req.body);
    const { created, ...session } = await loginWithGoogle(
      deps.db,
      deps.google,
      credential,
      deps.jwtSecret,
      deps.evaluatorAccess?.email,
    );
    res.status(created ? 201 : 200).json(session);
  });

  router.post('/evaluator', async (req, res) => {
    const { key } = parseBody(evaluatorSchema, req.body);
    res.json(await loginAsEvaluator(deps.db, deps.evaluatorAccess, key, deps.jwtSecret));
  });

  router.get('/me', requireAuth(deps), (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
