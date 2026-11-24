import { expect, type Page } from '@playwright/test';

export const profiles = {
  profiles: [
    { slug: 'silla-ruedas', name: 'Silla de ruedas', icon: '♿', description: 'Sin escalones.', settings: { orsProfile: 'wheelchair', maxInclinePct: 6, maxKerbM: 0.03 } },
    { slug: 'carrito', name: 'Carrito de bebé', icon: '👶', description: 'Bordillos bajos.', settings: { orsProfile: 'wheelchair', maxInclinePct: 8, maxKerbM: 0.06 } },
    { slug: 'baja-vision', name: 'Ceguera o baja visión', icon: '🦯', description: 'Instrucciones claras.', settings: { orsProfile: 'foot-walking' } },
  ],
};

const places: Record<string, { label: string; lon: number; lat: number }[]> = {
  plaza: [
    { label: 'Plaza de España, Zaragoza, España', lon: -0.8834, lat: 41.6517 },
    { label: 'Plaza Aragón, Zaragoza, España', lon: -0.8835, lat: 41.6468 },
  ],
};

export function route(status: 'ok' | 'fallback', profile = 'silla-ruedas') {
  return {
    status,
    profile,
    distanceM: 589,
    durationS: 420,
    geometry: [[-0.8834, 41.6517], [-0.8840, 41.6490], [-0.8835, 41.6468]],
    steps: [
      { instruction: 'Camina hacia el oeste en Plaza de España', name: 'Plaza de España', distanceM: 44, durationS: 30 },
      { instruction: 'Gira a la izquierda en Paseo de la Independencia', name: 'Paseo de la Independencia', distanceM: 545, durationS: 390 },
    ],
    warnings: status === 'fallback' ? [{ kind: 'steps', distanceM: 19, message: 'La ruta incluye escaleras (≈ 19 m).' }] : [],
    unknownSurfacePct: 20,
    nearbyReports: [] as unknown[],
    dataNotice:
      'Ruta calculada con datos de OpenStreetMap y avisos de la comunidad. Algunos tramos pueden no tener información de accesibilidad completa.',
  };
}

/** Simula profiles/geocode/routes y las teselas del mapa: la e2e no depende de ORS ni de OpenStreetMap. */
export async function mockMapApi(page: Page, routeResponse: { status: number; body: unknown } = { status: 200, body: route('ok') }) {
  const calls: { profile: string; overrides?: unknown }[] = [];
  await page.route('https://tile.openstreetmap.org/**', (r) =>
    r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }),
  );
  await page.route('**/api/profiles', (r) => r.fulfill({ json: profiles }));
  await page.route('**/api/geocode?**', (r) => {
    const q = new URL(r.request().url()).searchParams.get('q')?.toLowerCase() ?? '';
    const results = q.includes('españa') ? [places['plaza']![0]] : q.includes('arag') ? [places['plaza']![1]] : [];
    return r.fulfill({ json: { results } });
  });
  await page.route('**/api/routes', async (r) => {
    calls.push(JSON.parse(r.request().postData() ?? '{}'));
    return r.fulfill({ status: routeResponse.status, json: routeResponse.body });
  });
  return calls;
}

export async function choosePlace(page: Page, label: 'Origen' | 'Destino' | 'Lugar', text: string) {
  const id = { Origen: 'origen', Destino: 'destino', Lugar: 'lugar' }[label];
  const input = page.getByRole('combobox', { name: label });
  await input.fill(text);
  // Las sugerencias de ESTE campo (no las de otro que aún se esté cerrando).
  await expect(page.locator(`#${id}-listbox`).getByRole('option').first()).toBeVisible();
  await input.press('ArrowDown');
  await expect(input).toHaveAttribute('aria-activedescendant', `${id}-opt-0`);
  await input.press('Enter');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
}
