import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { choosePlace, mockMapApi, route } from './map-fixtures';

// Modo oscuro: las mismas pantallas, sin fallos serios de accesibilidad (sobre todo de contraste).
test.use({ colorScheme: 'dark' });

async function serious(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

test('sigue al sistema y «Modo oscuro» lo cambia y lo recuerda', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
  const toggle = page.getByRole('button', { name: 'Modo oscuro' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'light');
  await expect(page.getByRole('button', { name: 'Modo oscuro' })).toHaveAttribute('aria-pressed', 'false');
});

test('tema.js se carga también al abrir una ruta anidada (si no, la página destella en claro)', async ({ page }) => {
  const res = page.waitForResponse((r) => r.url().endsWith('/tema.js'));
  await page.goto('/admin/avisos');
  const r = await res;
  expect(new URL(r.url()).pathname).toBe('/tema.js');
  expect(r.headers()['content-type']).toContain('javascript');
});

test('mapa, ruta, asistente, avisos, acceso y privacidad sin violaciones serias en oscuro', async ({ page }) => {
  await mockMapApi(page, { status: 200, body: { ...route('fallback'), stairs: [{ at: [-0.8834, 41.6505], distanceM: 6, stepIndex: 0 }] } });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await serious(page), 'mapa').toEqual([]);
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await page.getByRole('button', { name: 'Calcular ruta' }).click();
  await expect(page.getByRole('heading', { name: 'Tu ruta' })).toBeFocused();
  expect(await serious(page), 'ruta').toEqual([]);
  await page.getByRole('button', { name: 'Pregúntame' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await serious(page), 'asistente').toEqual([]);
  for (const p of ['/avisos?ver=usuarios', '/avisos?ver=ayuntamiento', '/login', '/registro', '/privacidad']) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(500);
    expect(await serious(page), p).toEqual([]);
  }
});

test('Mi cuenta, Avisar y administración sin violaciones serias en oscuro', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(E2E_ADMIN.email);
  await page.getByLabel('Contraseña').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('link', { name: 'Administración' })).toBeVisible();
  for (const p of ['/cuenta', '/avisar', '/admin', '/admin/avisos', '/admin/usuarios', '/admin/tipos', '/admin/perfiles']) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(600);
    expect(await serious(page), p).toEqual([]);
  }
});
