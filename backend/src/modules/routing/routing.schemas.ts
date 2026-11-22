import { z } from 'zod';

export const lonLatSchema = z.object({
  lon: z.number({ error: 'La longitud debe ser un número' }).finite(),
  lat: z.number({ error: 'La latitud debe ser un número' }).finite(),
});

export const overridesSchema = z
  .object({
    maxInclinePct: z
      .number()
      .int({ error: 'La pendiente máxima debe ser un número entero' })
      .min(0, { error: 'La pendiente máxima no puede ser negativa' })
      .max(15, { error: 'La pendiente máxima no puede superar el 15 %' })
      .optional(),
    maxKerbM: z
      .number()
      .min(0, { error: 'El bordillo máximo no puede ser negativo' })
      .max(0.31, { error: 'El bordillo máximo no puede superar 31 cm' })
      .optional(),
  })
  .strict();

export const routeRequestSchema = z.object({
  from: lonLatSchema,
  to: lonLatSchema,
  profile: z.string().trim().min(1, { error: 'Elige un perfil de movilidad' }),
  overrides: overridesSchema.optional(),
});
