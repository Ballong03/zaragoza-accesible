import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { users, type User } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword, verifyPassword } from './password.js';
import { signToken } from './token.js';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export const toPublicUser = (u: User): PublicUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVALID_CREDENTIALS = 'Email o contraseña incorrectos';
export const BLOCKED_MESSAGE = 'Tu cuenta está bloqueada';

export async function register(db: Db, input: RegisterInput, secret: string): Promise<AuthResult> {
  const passwordHash = await hashPassword(input.password);
  try {
    const [user] = await db
      .insert(users)
      .values({ name: input.name, email: input.email, passwordHash })
      .returning();
    return { token: signToken(user!.id, secret), user: toPublicUser(user!) };
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, 'Ya existe una cuenta con ese email');
    throw err;
  }
}

export async function login(db: Db, input: LoginInput, secret: string): Promise<AuthResult> {
  const user = await db.query.users.findFirst({ where: eq(users.email, input.email) });
  if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
    throw new HttpError(401, INVALID_CREDENTIALS);
  }
  if (user.blocked) throw new HttpError(403, BLOCKED_MESSAGE);
  return { token: signToken(user.id, secret), user: toPublicUser(user) };
}

/** Devuelve el usuario completo (con `blocked`) o null si el id no es válido o no existe. */
export async function findUserById(db: Db, id: string): Promise<User | null> {
  if (!UUID_RE.test(id)) return null;
  return (await db.query.users.findFirst({ where: eq(users.id, id) })) ?? null;
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === '23505' || e?.cause?.code === '23505';
}
