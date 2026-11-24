import sharp from 'sharp';
import { HttpError } from '../../middleware/error-handler.js';

export const PHOTO_ERROR = 'La foto debe ser JPG, PNG o WEBP de hasta 5 MB.';
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(['jpeg', 'png', 'webp']);

/**
 * Valida el contenido real de la imagen y la normaliza: orientación correcta, 1600 px como máximo,
 * WebP calidad 80. sharp no copia metadatos (EXIF, GPS) salvo que se pida, así que se eliminan.
 */
export async function processPhoto(input: Buffer): Promise<Buffer> {
  let format: string | undefined;
  try {
    format = (await sharp(input).metadata()).format;
  } catch {
    throw new HttpError(400, PHOTO_ERROR);
  }
  if (!format || !ALLOWED.has(format)) throw new HttpError(400, PHOTO_ERROR);
  return sharp(input)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}
