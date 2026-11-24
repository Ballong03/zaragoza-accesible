import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PHOTO_ERROR, processPhoto } from '../src/modules/reports/photo.js';
import { gif, jpegWithExif } from './helpers/images.js';

describe('processPhoto', () => {
  it('convierte un JPG con EXIF en WebP de 1600 px sin metadatos', async () => {
    const input = await jpegWithExif();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await processPhoto(input);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1600);
    expect(meta.exif).toBeUndefined();
  });

  it('no agranda fotos pequeñas', async () => {
    const out = await processPhoto(await jpegWithExif(300, 200));
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([300, 200]);
  });

  it('rechaza un PDF o texto con 400 y el mensaje literal', async () => {
    const err = await processPhoto(Buffer.from('%PDF-1.4 hola')).catch((e) => e);
    expect(err.status).toBe(400);
    expect(err.message).toBe('La foto debe ser JPG, PNG o WEBP de hasta 5 MB.');
    expect(PHOTO_ERROR).toBe(err.message);
  });

  it('rechaza un GIF (formato no permitido)', async () => {
    expect((await processPhoto(await gif()).catch((e) => e)).status).toBe(400);
  });

  it('rechaza HEIC (fotos de iPhone) con 400', async () => {
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from('ftypheic'),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from('mif1heic'),
      Buffer.alloc(64),
    ]);
    expect((await processPhoto(heic).catch((e) => e)).status).toBe(400);
  });
});
