import { expect, test } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { choosePlace, mockMapApi, profiles, route } from './map-fixtures';

test('tema: letra Atkinson, fondo cierzo y primario ebro', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Atkinson Hyperlegible Next');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(243, 245, 246)');
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bs-primary').trim()),
  ).toBe('#0b5f6e');
  expect(await page.evaluate(() => document.fonts.check('700 17px "Atkinson Hyperlegible Next"'))).toBe(true);
});

test('el foco en la cabecera es blanco y visible', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  const mapa = page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Mapa' });
  for (let i = 0; i < 6 && !(await mapa.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(mapa).toBeFocused();
  expect(await mapa.evaluate((el) => getComputedStyle(el).outlineColor)).toBe('rgb(255, 255, 255)');
  expect(await mapa.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('3px');
});

test.describe('móvil', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('menú: Escape lo cierra y devuelve el foco a "Menú"', async ({ page }) => {
    await mockMapApi(page);
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Menú' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const mapa = page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Mapa' });
    await mapa.focus();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await expect(mapa).toBeHidden();
  });
});

test('las flechas cambian de perfil', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  const silla = page.getByRole('radio', { name: /Silla de ruedas/ });
  await expect(silla).toBeChecked();
  await silla.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: /Carrito/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Carrito/ })).toBeFocused();
});

test('escritorio 1366×800: el panel hace scroll propio con una ruta de 40 pasos', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  const r = route('ok');
  r.steps = Array.from({ length: 40 }, (_, i) => ({ instruction: `Paso ${i + 1}: sigue recto por la calle`, name: 'Calle', distanceM: 15, durationS: 10 }));
  await mockMapApi(page, { status: 200, body: r });
  await page.goto('/');
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await page.getByRole('button', { name: 'Calcular ruta' }).click();
  await expect(page.getByText('Paso 40: sigue recto por la calle')).toBeAttached();
  const panel = page.locator('.za-map-panel');
  expect(await panel.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(801);
  await expect(page.getByRole('region', { name: 'Mapa de la ruta' })).toBeInViewport();
});

test('móvil 390: sin scroll horizontal con 5 perfiles de nombre largo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockMapApi(page);
  const long = Array.from({ length: 5 }, (_, i) => ({
    ...profiles.profiles[0]!,
    slug: `perfil-${i}`,
    name: `Perfil de movilidad muy largo número ${i + 1}`,
  }));
  await page.route('**/api/profiles', (r) => r.fulfill({ json: { profiles: long } }));
  await page.goto('/');
  await expect(page.getByRole('radio')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test.describe('tablas del Back-Office', () => {
  test.beforeEach(async ({ page }) => {
    const res = await page.request.post('http://localhost:3000/api/auth/login', { data: E2E_ADMIN });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('za_token', t), token);
  });

  test('escritorio: las acciones de la tabla de usuarios no quedan cortadas', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 800 });
    await page.goto('/admin/usuarios');
    const first = page.locator('tbody tr').first().getByRole('button', { name: /^(Bloquear|Desbloquear)/ });
    await first.scrollIntoViewIfNeeded();
    const box = (await first.boundingBox())!;
    const wrap = (await page.locator('.za-table-wrap').first().boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(wrap.x + wrap.width + 1);
  });

  test('móvil 390: la tabla se desplaza dentro de su caja y la página no', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/usuarios');
    await page.locator('tbody tr').first().waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe('mapa: foco y marcadores', () => {
  const report = {
    id: 'r1', lon: -0.8834, lat: 41.6517, description: 'Zanja', status: 'aceptado', hasPhoto: false, expectedEndDate: null,
    createdAt: '2026-11-24T10:00:00Z', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
  };

  test('el foco del teclado en el mapa se dibuja hacia dentro (visible aunque el mapa ocupe toda la pantalla)', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 800 });
    await mockMapApi(page);
    await page.goto('/');
    const map = page.locator('.leaflet-container');
    await map.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(map).toBeFocused();
    expect(await map.evaluate((el) => getComputedStyle(el).outlineOffset)).toBe('-3px');
    expect(await map.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset');
  });

  test('la chincheta del aviso apunta al lugar y el emoticono va derecho', async ({ page }) => {
    await mockMapApi(page);
    await page.route('**/api/reports/active', (r) => r.fulfill({ json: { reports: [report] } }));
    await page.goto('/');
    const pin = page.locator('.report-marker .za-pin');
    await expect(pin).toBeVisible();
    // La gota está girada -45°: matrix(cos, sin, ...) con sin negativo.
    const t = await pin.evaluate((el) => getComputedStyle(el).transform);
    const [a, b] = t.replace(/matrix\(|\)/g, '').split(',').map(Number) as [number, number];
    expect(a).toBeCloseTo(Math.SQRT1_2, 2);
    expect(b).toBeCloseTo(-Math.SQRT1_2, 2);
    // El emoticono no queda inclinado: su rectángulo es casi cuadrado y su centro está sobre la gota.
    const emoji = page.locator('.report-marker .za-pin > span');
    const pb = (await pin.boundingBox())!;
    const eb = (await emoji.boundingBox())!;
    expect(Math.abs(eb.x + eb.width / 2 - (pb.x + pb.width / 2))).toBeLessThan(2);
    // La punta (abajo en el centro) coincide con el punto del aviso.
    const marker = (await page.locator('.report-marker').boundingBox())!;
    const tipY = pb.y + pb.height;
    expect(Math.abs(tipY - (marker.y + marker.height))).toBeLessThan(3);
  });
});

test('escritorio 1920×1080: el mapa ocupa todo el alto bajo la cabecera', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await mockMapApi(page);
  await page.goto('/');
  await page.locator('.leaflet-tile-container img').first().waitFor({ state: 'attached' });
  // La ventana crece después de crear el mapa (como al maximizar o en una pantalla grande).
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(400);
  const stage = (await page.locator('.za-map-stage').boundingBox())!;
  const map = (await page.locator('.leaflet-container').boundingBox())!;
  expect(Math.abs(map.height - stage.height)).toBeLessThan(2);
  // Leaflet ha recalculado su tamaño: el tamaño que conoce coincide con el del contenedor.
  const leafletSize = await page.evaluate(() => {
    const el = document.querySelector('.leaflet-container') as HTMLElement & { _leaflet_id?: number };
    const tiles = [...document.querySelectorAll<HTMLImageElement>('.leaflet-tile-container img')];
    const maxBottom = Math.max(...tiles.map((t) => t.getBoundingClientRect().bottom));
    return { maxBottom, bottom: el.getBoundingClientRect().bottom };
  });
  expect(leafletSize.maxBottom).toBeGreaterThanOrEqual(leafletSize.bottom - 1);
});
