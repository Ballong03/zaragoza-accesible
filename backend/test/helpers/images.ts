import sharp from 'sharp';

/** JPG de prueba con metadatos EXIF. */
export function jpegWithExif(width = 2400, height = 1200): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'Autor', ImageDescription: 'GPS secreto' } })
    .toBuffer();
}

export function gif(): Promise<Buffer> {
  return sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } })
    .gif()
    .toBuffer();
}
