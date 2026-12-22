import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, TRUSTED_PROXY_HOPS } from '../src/app.js';
import { testConfig } from './helpers/test-app.js';

describe('IP del visitante detrás de Vercel y Render', () => {
  it('en producción confía en dos proxies', () => {
    const app = createApp({ config: { ...testConfig(), nodeEnv: 'production' }, db: {} as never });
    expect(app.get('trust proxy')).toBe(TRUSTED_PROXY_HOPS);
    expect(TRUSTED_PROXY_HOPS).toBe(2);
  });

  it('fuera de producción no confía en ningún proxy', () => {
    const app = createApp({ config: testConfig(), db: {} as never });
    expect(app.get('trust proxy')).toBeFalsy();
  });

  it('con dos saltos, req.ip es la IP que pone Vercel y no la del propio Vercel', async () => {
    // Misma regla que el back: X-Forwarded-For llega como «visitante, IP de Vercel» y Render añade el último salto.
    const app = express();
    app.set('trust proxy', TRUSTED_PROXY_HOPS);
    app.get('/ip', (req, res) => res.send(req.ip));
    const res = await request(app).get('/ip').set('X-Forwarded-For', '203.0.113.7, 76.76.21.21');
    expect(res.text).toBe('203.0.113.7');
  });
});
