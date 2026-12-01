import { z } from 'zod';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Introduce un email válido' }));

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: 'El nombre debe tener al menos 2 caracteres' })
    .max(80, { error: 'El nombre no puede superar 80 caracteres' }),
  email,
  password: z
    .string()
    .min(8, { error: 'La contraseña debe tener al menos 8 caracteres' })
    .max(128, { error: 'La contraseña no puede superar 128 caracteres' }),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, { error: 'Introduce tu contraseña' }).max(128),
});

export const googleLoginSchema = z.object({
  credential: z.string().min(1).max(4096),
});

export const evaluatorSchema = z.object({ key: z.string().min(1).max(512) });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
