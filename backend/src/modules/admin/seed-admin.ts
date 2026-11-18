import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { registerSchema } from '../auth/auth.schemas.js';
import { hashPassword } from '../auth/password.js';

/** Crea o actualiza (idempotente) la cuenta de administrador. */
export async function seedAdmin(
  db: Db,
  raw: { email: string; password: string; name: string },
): Promise<'created' | 'updated'> {
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((i) => i.message).join('; '));
  }
  const { email, password, name } = parsed.data;
  const passwordHash = await hashPassword(password);

  const existing = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (existing) {
    await db
      .update(users)
      .set({ role: 'admin', blocked: false, passwordHash })
      .where(eq(users.id, existing.id));
    return 'updated';
  }
  await db.insert(users).values({ email, name, passwordHash, role: 'admin' });
  return 'created';
}
