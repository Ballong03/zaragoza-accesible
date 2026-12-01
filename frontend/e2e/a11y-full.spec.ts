import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { choosePlace, mockMapApi, route } from './map-fixtures';

async function serious(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

async function register(page: Page) {
  const email = `a11y-${Date.now()}-${Math.round(Math.random() * 1e6)}@mail.com`;
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Marta');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
}

test('usuario: Mi cuenta (con un lugar), Avisar y Avisos sin violaciones serias', async ({ page }) => {
  await mockMapApi(page);
  await register(page);
  await page.locator('#lugar-nombre').fill('Casa');
  await page.getByRole('combobox', { name: 'Dirección' }).fill('Plaza de España');
  await page.locator('#lugar-direccion-listbox').getByRole('option').first().click();
  await page.getByRole('button', { name: 'Guardar lugar' }).click();
  await expect(page.locator('section[aria-labelledby="mis-lugares"] li')).toHaveCount(1);
  expect(await serious(page)).toEqual([]);

  await page.goto('/avisar');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await serious(page)).toEqual([]);

  for (const ver of ['usuarios', 'ayuntamiento']) {
    await page.goto(`/avisos?ver=${ver}`);
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await serious(page)).toEqual([]);
  }
});

test('administración: panel, avisos, usuarios, tipos y perfiles sin violaciones serias', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(E2E_ADMIN.email);
  await page.getByLabel('Contraseña').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('link', { name: 'Administración' })).toBeVisible();
  for (const p of ['/admin', '/admin/avisos', '/admin/usuarios', '/admin/tipos', '/admin/perfiles']) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(600);
    expect(await serious(page), p).toEqual([]);
  }
});

test('solo con teclado: saltar al contenido, origen, destino, perfil, calcular y leer los pasos', async ({ page }) => {
  await mockMapApi(page, { status: 200, body: route('ok') });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contenido')).toBeFocused();
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  // Desde Destino, con Tab: intercambiar, fichas y el perfil elegido.
  const checked = () => page.locator('input[name="perfil"]:checked').getAttribute('id');
  const antes = await checked();
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => (document.activeElement as HTMLInputElement).name === 'perfil')) break;
  }
  await page.keyboard.press('ArrowRight');
  expect(await checked()).not.toBe(antes);
  // Siguiente Tab: «Calcular ruta».
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Calcular ruta' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Tu ruta' })).toBeFocused();
  await expect(page.locator('ol.za-route-list--steps li').first()).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
