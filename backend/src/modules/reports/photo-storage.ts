import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Config } from '../../config.js';

export interface PhotoStorage {
  /** Guarda la foto (ya procesada, WebP) y devuelve su ruta interna `reports/<uuid>.webp`. */
  save(data: Buffer): Promise<string>;
  read(photoPath: string): Promise<Buffer | null>;
  remove(photoPath: string): Promise<void>;
}

const newPath = () => `reports/${randomUUID()}.webp`;
const VALID_PATH = /^reports\/[0-9a-f-]{36}\.webp$/;

/** Disco local: desarrollo y pruebas. */
export class LocalPhotoStorage implements PhotoStorage {
  constructor(private readonly dir: string) {}

  private file(photoPath: string): string | null {
    return VALID_PATH.test(photoPath) ? path.join(this.dir, photoPath) : null;
  }

  async save(data: Buffer): Promise<string> {
    const p = newPath();
    await mkdir(path.join(this.dir, 'reports'), { recursive: true });
    await writeFile(this.file(p)!, data);
    return p;
  }

  async read(photoPath: string): Promise<Buffer | null> {
    const f = this.file(photoPath);
    if (!f) return null;
    return readFile(f).catch(() => null);
  }

  async remove(photoPath: string): Promise<void> {
    const f = this.file(photoPath);
    if (f) await rm(f, { force: true });
  }
}

/** Supabase Storage (bucket privado) mediante su API REST: producción. */
export class SupabasePhotoStorage implements PhotoStorage {
  private readonly base: string;
  private readonly headers: Record<string, string>;
  private readonly fetchFn: typeof fetch;
  private readonly bucket: string;

  constructor(opts: {
    url: string;
    serviceRoleKey: string;
    bucket?: string;
    fetchFn?: typeof fetch;
  }) {
    this.bucket = opts.bucket ?? 'report-photos';
    this.base = `${opts.url.replace(/\/+$/, '')}/storage/v1/object/${this.bucket}`;
    this.headers = { Authorization: `Bearer ${opts.serviceRoleKey}`, apikey: opts.serviceRoleKey };
    this.fetchFn = opts.fetchFn ?? fetch;
  }

  async save(data: Buffer): Promise<string> {
    const p = newPath();
    const res = await this.fetchFn(`${this.base}/${p}`, {
      method: 'POST',
      headers: { ...this.headers, 'Content-Type': 'image/webp' },
      body: new Uint8Array(data),
    });
    if (!res.ok) throw new Error(`Supabase Storage respondió ${res.status} al guardar`);
    return p;
  }

  async read(photoPath: string): Promise<Buffer | null> {
    if (!VALID_PATH.test(photoPath)) return null;
    const res = await this.fetchFn(`${this.base}/${photoPath}`, { headers: this.headers });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 404) return null;
    // Supabase devuelve 400 con statusCode "404" para objetos que no existen.
    const body = (await res.json().catch(() => null)) as { statusCode?: string } | null;
    if (res.status === 400 && body?.statusCode === '404') return null;
    throw new Error(`Supabase Storage respondió ${res.status} al leer`);
  }

  async remove(photoPath: string): Promise<void> {
    const res = await this.fetchFn(this.base, {
      method: 'DELETE',
      headers: { ...this.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [photoPath] }),
    });
    if (!res.ok) throw new Error(`Supabase Storage respondió ${res.status} al borrar`);
  }
}

export function createPhotoStorage(config: Config): PhotoStorage {
  if (config.photoStorage === 'supabase') {
    return new SupabasePhotoStorage({
      url: config.supabaseUrl!,
      serviceRoleKey: config.supabaseServiceRoleKey!,
    });
  }
  return new LocalPhotoStorage(config.photosDir);
}
