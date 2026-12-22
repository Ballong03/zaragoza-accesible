import { expect, test } from '@playwright/test';
import { choosePlace, mockMapApi, route } from './map-fixtures';

test('buscar origen y destino con el teclado, elegir perfil y calcular → pasos visibles y foco en "Tu ruta"', async ({ page }) => {
  const calls = await mockMapApi(page);
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Mapa de la ruta' })).toBeVisible();
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await expect(page.getByRole('combobox', { name: 'Origen' })).toHaveValue('Plaza de España, Zaragoza, España');
  await page.getByRole('radio', { name: /Carrito/ }).check();
  await page.getByRole('button', { name: 'Calcular ruta' }).press('Enter');

  const heading = page.getByRole('heading', { name: 'Tu ruta' });
  await expect(heading).toBeFocused();
  await expect(page.getByText('589 m')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Paseo de la Independencia' })).toBeVisible();
  await expect(page.getByText('Un 20 % del recorrido no tiene datos de superficie.')).toBeVisible();
  await expect(page.locator('app-route-result-panel [role="alert"]')).toHaveCount(0);
  // Con origen y destino la ruta se calcula sola; la última petición es la del perfil elegido.
  expect(calls.at(-1)).toMatchObject({ profile: 'carrito', from: { lon: -0.8834, lat: 41.6517 } });
});

test('una ruta fallback muestra la alerta con los problemas', async ({ page }) => {
  await mockMapApi(page, { status: 200, body: route('fallback') });
  await page.goto('/');
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await page.getByRole('button', { name: 'Calcular ruta' }).click();
  const alert = page.locator('app-route-result-panel [role="alert"]');
  await expect(alert).toContainText('No hemos encontrado una ruta que cumpla tu perfil.');
  await expect(alert).toContainText('La ruta incluye escaleras (≈ 19 m).');
});

test('error 503 del servicio de rutas → mensaje y botón rehabilitado', async ({ page }) => {
  await mockMapApi(page, { status: 503, body: { error: 'El servicio de rutas está saturado. Inténtalo en un minuto.' } });
  await page.goto('/');
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await page.getByRole('button', { name: 'Calcular ruta' }).click();
  await expect(page.getByRole('alert')).toContainText('El servicio de rutas está saturado.');
  await expect(page.getByRole('button', { name: 'Calcular ruta' })).toBeEnabled();
});

test('usuario registrado guarda "Carrito de bebé" en Mi cuenta y el mapa lo usa por defecto', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 204 }));
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Marta');
  await page.getByLabel('Email').fill(`e2e-perfil-${Date.now()}@mail.com`);
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/cuenta$/);

  await page.getByRole('radio', { name: /Carrito/ }).check();
  await expect(page.getByLabel('Bordillo máximo que puedes superar (cm)')).toHaveValue('6');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Perfil guardado.' })).toBeVisible();

  await page.getByRole('link', { name: 'Mapa' }).click();
  await expect(page.getByRole('radio', { name: /Carrito/ })).toBeChecked();
});

test('pulsar en el mapa abre un globo: «Ir hasta aquí» rellena el destino y la ruta se calcula sola', async ({ page }) => {
  const calls = await mockMapApi(page);
  await page.goto('/');
  await choosePlace(page, 'Origen', 'Plaza de España');
  const map = page.getByRole('region', { name: 'Mapa de la ruta' });
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width - 200, y: box.height / 2 } });
  const popup = page.locator('.za-point-popup');
  await expect(popup.getByRole('button', { name: 'Salir desde aquí' })).toBeVisible();
  // Sin sesión no se ofrece guardar.
  await expect(popup.getByRole('button', { name: 'Guardar lugar' })).toHaveCount(0);
  await expect(popup.getByRole('button', { name: 'Cerrar' })).toBeVisible();
  await popup.getByRole('button', { name: 'Ir hasta aquí' }).click();
  await expect(popup).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Destino' })).not.toHaveValue('');
  await expect(page.getByRole('heading', { name: 'Tu ruta' })).toBeVisible();
  expect(calls.length).toBe(1);
});
