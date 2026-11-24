import { z } from 'zod';

export const createReportSchema = z.object({
  type: z.string().trim().min(1, { error: 'Elige el tipo de problema' }),
  lon: z.coerce.number({ error: 'La longitud debe ser un número' }).finite(),
  lat: z.coerce.number({ error: 'La latitud debe ser un número' }).finite(),
  description: z
    .string()
    .trim()
    .min(10, { error: 'Describe el problema con al menos 10 caracteres' })
    .max(500, { error: 'La descripción no puede superar 500 caracteres' }),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;
