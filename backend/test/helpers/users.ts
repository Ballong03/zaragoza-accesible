import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import type { Db } from '../../src/db/client.js';
import { users } from '../../src/db/schema.js';

let n = 0;
/** Registra un usuario (opcionalmente admin) y devuelve su token e id. */
export async function newUser(app: Express, db: Db, role: 'user' | 'admin' = 'user') {
  const email = `u${Date.now()}-${n++}@mail.com`;
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Persona', email, password: 'contraseña1' });
  if (role === 'admin') await db.update(users).set({ role }).where(eq(users.email, email));
  return { token: res.body.token as string, id: res.body.user.id as string, email };
}
