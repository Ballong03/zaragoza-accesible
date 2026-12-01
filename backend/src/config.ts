export type NodeEnv = 'development' | 'test' | 'production';

export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  corsOrigins: string[];
  nodeEnv: NodeEnv;
  orsApiKey: string;
  orsBaseUrl: string;
  photoStorage: 'local' | 'supabase';
  photosDir: string;
  supabaseUrl?: string;
  supabaseServiceRoleKey?: string;
  /** Sin clave la IA queda desactivada y la app funciona entera sin ella. */
  geminiApiKey?: string;
  /** Modelos de Gemini en orden de preferencia: si uno está saturado se prueba el siguiente. */
  geminiModels: string[];
  /** ID de cliente OAuth de Google (público). Sin él no hay acceso con Google. */
  googleClientId?: string;
  /** Enlace de acceso para el evaluador (opcional). */
  evaluatorAccess?: { key: string; until: Date; email: string };
}

const DEFAULT_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];

const MIN_SECRET_LENGTH = 32;

/** Lee y valida la configuración. Lanza un Error con la variable que falla; nunca usa valores inseguros. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('Falta la variable de entorno DATABASE_URL');

  const jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret) throw new Error('Falta la variable de entorno JWT_SECRET');
  if (jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET debe tener al menos ${MIN_SECRET_LENGTH} caracteres`);
  }

  const orsApiKey = env.ORS_API_KEY?.trim();
  if (!orsApiKey) throw new Error('Falta la variable de entorno ORS_API_KEY');
  const orsBaseUrl = (env.ORS_BASE_URL?.trim() || 'https://api.heigit.org').replace(/\/+$/, '');

  const photoStorage = (env.PHOTO_STORAGE?.trim() || 'local') as Config['photoStorage'];
  if (!['local', 'supabase'].includes(photoStorage)) {
    throw new Error('PHOTO_STORAGE debe ser local o supabase');
  }
  const supabaseUrl = env.SUPABASE_URL?.trim() || undefined;
  const supabaseServiceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined;
  if (photoStorage === 'supabase') {
    if (!supabaseUrl) throw new Error('Falta la variable de entorno SUPABASE_URL');
    if (!supabaseServiceRoleKey)
      throw new Error('Falta la variable de entorno SUPABASE_SERVICE_ROLE_KEY');
  }
  const photosDir = env.PHOTOS_DIR?.trim() || './uploads';

  const geminiApiKey = env.GEMINI_API_KEY?.trim() || undefined;
  const geminiModelList = (env.GEMINI_MODEL ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const geminiModels = geminiModelList.length ? geminiModelList : DEFAULT_GEMINI_MODELS;

  const googleClientId = env.GOOGLE_CLIENT_ID?.trim() || undefined;

  const evaluatorKey = env.EVALUATOR_ACCESS_KEY?.trim() || undefined;
  let evaluatorAccess: Config['evaluatorAccess'];
  if (evaluatorKey) {
    if (evaluatorKey.length < 32)
      throw new Error('EVALUATOR_ACCESS_KEY debe tener al menos 32 caracteres');
    const day = env.EVALUATOR_ACCESS_UNTIL?.trim() ?? '';
    // Ida y vuelta: rechaza fechas imposibles como 2027-02-30 (que Date convertiría en marzo).
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      !Number.isNaN(Date.parse(day)) &&
      new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
    if (!valid) {
      throw new Error('EVALUATOR_ACCESS_UNTIL debe ser una fecha AAAA-MM-DD');
    }
    evaluatorAccess = {
      key: evaluatorKey,
      until: endOfDayInMadrid(day),
      email: (env.EVALUATOR_EMAIL?.trim() || 'evaluador@zaragoza-a-paso.invalid').toLowerCase(),
    };
  }

  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0) throw new Error('PORT debe ser un número de puerto');

  const nodeEnv = (env.NODE_ENV ?? 'development') as NodeEnv;
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV debe ser development, test o production');
  }

  const corsOrigins = (env.CORS_ORIGINS ?? 'http://localhost:4200')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    port,
    databaseUrl,
    jwtSecret,
    corsOrigins,
    nodeEnv,
    orsApiKey,
    orsBaseUrl,
    photoStorage,
    photosDir,
    supabaseUrl,
    supabaseServiceRoleKey,
    geminiApiKey,
    geminiModels,
    googleClientId,
    evaluatorAccess,
  };
}

/** Último instante (23:59:59) de un día en la hora de Madrid. */
export function endOfDayInMadrid(day: string): Date {
  const guess = new Date(`${day}T23:59:59Z`);
  const madrid = new Date(guess.toLocaleString('en-US', { timeZone: 'Europe/Madrid' }));
  const utc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() - (madrid.getTime() - utc.getTime()));
}
