import { randomBytes, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { users, type User } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { GoogleVerifier } from './google-verifier.js';
import { hashPassword, verifyPassword } from './password.js';
import { signToken } from './token.js';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  /** Cómo puede entrar: con email y contraseña, con Google o con los dos. */
  loginMethods: LoginMethod[];
}

export type LoginMethod = 'password' | 'google';

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export const toPublicUser = (u: User): PublicUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  loginMethods: [
    ...(u.passwordHash ? (['password'] as const) : []),
    ...(u.googleSub ? (['google'] as const) : []),
  ],
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVALID_CREDENTIALS = 'Email o contraseña incorrectos';
export const BLOCKED_MESSAGE = 'Tu cuenta está bloqueada';

const RESERVED_EMAIL = 'Ese email no está disponible.';

export async function register(
  db: Db,
  input: RegisterInput,
  secret: string,
  reservedEmail?: string,
): Promise<AuthResult> {
  // El email de la cuenta de evaluación solo lo puede crear el enlace de acceso.
  if (reservedEmail && input.email === reservedEmail) throw new HttpError(409, RESERVED_EMAIL);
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
  // Una cuenta solo de Google no tiene contraseña: mismo error genérico, sin revelar cómo se registró.
  if (!user?.passwordHash || !(await verifyPassword(input.password, user.passwordHash))) {
    throw new HttpError(401, INVALID_CREDENTIALS);
  }
  if (user.blocked) throw new HttpError(403, BLOCKED_MESSAGE);
  return { token: signToken(user.id, secret), user: toPublicUser(user) };
}

const GOOGLE_UNAVAILABLE = 'El acceso con Google no está disponible ahora.';
const GOOGLE_INVALID = 'No se ha podido verificar tu cuenta de Google.';
const GOOGLE_UNVERIFIED = 'Tu cuenta de Google no tiene el email verificado.';
const GOOGLE_OTHER_ACCOUNT = 'Este email ya está unido a otra cuenta de Google.';
const MAX_NAME = 80;

/**
 * Entra con Google: busca por `sub`, después por email (une la cuenta y borra su contraseña)
 * y, si no hay ninguna, la crea. `created` indica si la cuenta es nueva.
 */
export async function loginWithGoogle(
  db: Db,
  google: GoogleVerifier | null,
  credential: string,
  secret: string,
  reservedEmail?: string,
): Promise<AuthResult & { created: boolean }> {
  if (!google) throw new HttpError(503, GOOGLE_UNAVAILABLE);
  let identity;
  try {
    identity = await google.verify(credential);
  } catch {
    throw new HttpError(401, GOOGLE_INVALID);
  }
  if (!identity.emailVerified) throw new HttpError(401, GOOGLE_UNVERIFIED);
  const email = identity.email.trim().toLowerCase();
  if (reservedEmail && email === reservedEmail) throw new HttpError(409, RESERVED_EMAIL);
  const { sub } = identity;

  const findOrMerge = async (): Promise<User | null> => {
    const bySub = await db.query.users.findFirst({ where: eq(users.googleSub, sub) });
    if (bySub) return bySub;
    const byEmail = await db.query.users.findFirst({ where: eq(users.email, email) });
    if (!byEmail) return null;
    if (byEmail.googleSub && byEmail.googleSub !== sub)
      throw new HttpError(409, GOOGLE_OTHER_ACCOUNT);
    // Una cuenta bloqueada no se une (ni pierde su contraseña).
    if (byEmail.blocked) throw new HttpError(403, BLOCKED_MESSAGE);
    // Unir: desde ahora se entra con Google y la contraseña anterior deja de servir.
    const [merged] = await db
      .update(users)
      // Si tenía contraseña, se cierran las sesiones abiertas con ella (quien registró el email).
      .set({
        googleSub: sub,
        passwordHash: null,
        ...(byEmail.passwordHash ? { sessionsValidAfter: new Date() } : {}),
      })
      .where(eq(users.id, byEmail.id))
      .returning();
    return merged!;
  };

  let user = await findOrMerge();
  let created = false;
  if (!user) {
    const name = (identity.name ?? email.split('@')[0]!).slice(0, MAX_NAME);
    try {
      const [row] = await db.insert(users).values({ name, email, googleSub: sub }).returning();
      user = row!;
      created = true;
    } catch (err) {
      // Otra petición la ha creado a la vez: se repite la búsqueda una vez.
      if (!isUniqueViolation(err)) throw err;
      user = await findOrMerge();
      if (!user) throw err;
    }
  }
  if (user!.blocked) throw new HttpError(403, BLOCKED_MESSAGE);
  return { token: signToken(user!.id, secret), user: toPublicUser(user!), created };
}

const EVALUATOR_INVALID = 'Enlace de acceso no válido.';
const EVALUATOR_EXPIRED = 'Este enlace de acceso ha caducado.';

/** Entrada del evaluador con la clave del enlace: crea (o reutiliza) su cuenta de administrador. */
export async function loginAsEvaluator(
  db: Db,
  access: { key: string; until: Date; email: string } | undefined,
  key: string,
  secret: string,
): Promise<AuthResult> {
  if (!access) throw new HttpError(404, 'No encontrado');
  const a = Buffer.from(key);
  const b = Buffer.from(access.key);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(401, EVALUATOR_INVALID);
  if (Date.now() > access.until.getTime()) throw new HttpError(410, EVALUATOR_EXPIRED);

  let user = await db.query.users.findFirst({ where: eq(users.email, access.email) });
  if (!user) {
    // Contraseña aleatoria que nadie conoce: la base de datos exige contraseña o Google.
    const passwordHash = await hashPassword(randomBytes(32).toString('hex'));
    try {
      [user] = await db
        .insert(users)
        .values({ name: 'Evaluación', email: access.email, passwordHash, role: 'admin' })
        .returning();
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      user = await db.query.users.findFirst({ where: eq(users.email, access.email) });
    }
  }
  if (!user) throw new HttpError(500, 'No se ha podido crear la cuenta de evaluación');
  if (user.blocked) throw new HttpError(403, BLOCKED_MESSAGE);
  return { token: signToken(user.id, secret, access.until), user: toPublicUser(user) };
}

/** true si el token (con `iat` en segundos) se emitió antes de que se cerraran las sesiones. */
export function sessionRevoked(user: User, iat: number): boolean {
  return !!user.sessionsValidAfter && iat < Math.floor(user.sessionsValidAfter.getTime() / 1000);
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
