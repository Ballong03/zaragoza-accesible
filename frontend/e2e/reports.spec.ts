import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { E2E_ADMIN } from '../playwright.config';
import { choosePlace, mockMapApi, route } from './map-fixtures';

const photo = path.join(__dirname, 'foto-obras.jpg');
const unique = () => `${Date.now()}-${Math.round(Math.random() * 1e5)}`;

async function register(page: Page) {
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Vecina');
  await page.getByLabel('Email').fill(`e2e-aviso-${unique()}@mail.com`);
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
}

async function loginAdmin(page: Page) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.goto('/login');
  await page.getByLabel('Email').fill(E2E_ADMIN.email);
  await page.getByLabel('Contraseña').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('link', { name: 'Administración' })).toBeVisible();
}

async function sendReport(page: Page, description: string, withPhoto = true) {
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Avisar de un problema' }).click();
  await page.getByRole('radio', { name: /Obras/ }).check();
  await choosePlace(page, 'Lugar', 'Plaza de España');
  await page.getByLabel('Descripción').fill(description);
  if (withPhoto) await page.getByLabel('Foto (opcional)').setInputFiles(photo);
  await page.getByRole('button', { name: 'Enviar aviso' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Tu aviso está pendiente de revisión' })).toBeVisible();
}

const pageErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  pageErrors.length = 0;
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /TypeError|leaflet/i.test(m.text())) pageErrors.push(m.text());
  });
  // El buscador, las rutas y las teselas se simulan; los avisos usan el back real.
  await mockMapApi(page, { status: 200, body: route('ok') });
});

test.afterEach(() => {
  // Ningún error de JavaScript (p. ej. de Leaflet al salir de una página con el mapa).
  expect(pageErrors).toEqual([]);
});

test('flujo completo: aviso con foto → admin acepta → aparece en el mapa y en la ruta', async ({ page }) => {
  const description = `Valla de obras e2e ${unique()}`;
  await register(page);
  await sendReport(page, description);

  await page.goto('/cuenta');
  const mine = page.locator('#mis-avisos ~ ul li').filter({ hasText: description });
  await expect(mine).toContainText('Pendiente de revisión');
  await expect(mine.getByRole('img', { name: 'Foto del aviso: Obras' })).toBeVisible();

  await loginAdmin(page);
  await page.goto('/admin/avisos');
  const card = page.locator('li.card').filter({ hasText: description });
  await expect(card.getByRole('img', { name: 'Foto del aviso: Obras' })).toBeVisible();
  await card.getByRole('button', { name: 'Aceptar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Aviso aceptado.' })).toBeVisible();

  // El aviso aceptado sale en la página «Avisos».
  await page.goto('/avisos');
  await expect(page.getByRole('listitem').filter({ hasText: description })).toBeVisible();
  await page.goto('/');

  // La ruta (simulada) devuelve el aviso como cercano.
  const reports = await (await page.request.get('http://localhost:3000/api/reports/active')).json();
  const ours = reports.reports.find((r: { description: string }) => r.description === description);
  await mockMapApi(page, { status: 200, body: { ...route('ok'), nearbyReports: [ours] } });
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await page.getByRole('button', { name: 'Calcular ruta' }).click();
  await expect(page.getByRole('heading', { name: 'Avisos en tu ruta' })).toBeVisible();
  await expect(page.getByText('Hay 1 aviso cerca de tu ruta.')).toBeVisible();
});

test('admin rechaza → el aviso desaparece de "Mis avisos"', async ({ page }) => {
  const description = `Aviso falso e2e ${unique()}`;
  await register(page);
  const email = await page.locator('dd').nth(1).textContent();
  await sendReport(page, description, false);
  await loginAdmin(page);
  await page.goto('/admin/avisos');
  const card = page.locator('li.card').filter({ hasText: description });
  await card.getByRole('button', { name: 'Rechazar' }).click();
  await page.getByRole('button', { name: 'Sí, rechazar y borrar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Aviso rechazado y borrado.' })).toBeVisible();
  await expect(card).toHaveCount(0);

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email!.trim());
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('link', { name: 'Mi cuenta' })).toBeVisible();
  await page.goto('/cuenta');
  await expect(page.getByRole('heading', { name: 'Mis avisos' })).toBeVisible();
  await expect(page.getByText(description)).toHaveCount(0);
});

test('teclado: el diálogo de rechazo recibe el foco y Escape lo cierra sin rechazar', async ({ page }) => {
  const description = `Aviso teclado e2e ${unique()}`;
  await register(page);
  await sendReport(page, description, false);
  await loginAdmin(page);
  await page.goto('/admin/avisos');
  const card = page.locator('li.card').filter({ hasText: description });
  await card.getByRole('button', { name: 'Rechazar' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(card).toBeVisible();
});

test('sin violaciones serias de axe en /avisar, /cuenta con avisos y /admin/avisos', async ({ page }) => {
  const serious = async () =>
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.help}`);
  await register(page);
  await page.goto('/avisar');
  await expect(page.getByRole('heading', { level: 1, name: 'Avisar de un problema' })).toBeVisible();
  expect(await serious()).toEqual([]);
  await sendReport(page, `Aviso axe e2e ${unique()}`);
  await page.goto('/cuenta');
  await expect(page.getByText('Pendiente de revisión').first()).toBeVisible();
  expect(await serious()).toEqual([]);
  await loginAdmin(page);
  await page.goto('/admin/avisos');
  await expect(page.locator('li.card').first()).toBeVisible();
  expect(await serious()).toEqual([]);
});

test('"Ver en el mapa" (?lon=&lat=) marca el punto y la marca sigue tras cargar los avisos', async ({ page }) => {
  await page.goto('/?lon=-0.8781&lat=41.6566');
  await expect(page.getByRole('link', { name: /Ver la lista de avisos \(\d+\)/ })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('app-map-view path.leaflet-interactive')).toHaveCount(1);
});
