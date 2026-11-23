import { expect, test } from '@playwright/test';
import { choosePlace, mockMapApi, route } from './map-fixtures';

test('buscar origen y destino con el teclado, elegir perfil y calcular → pasos visibles y foco en "Tu ruta"', async ({ page }) => {
  const calls = await mockMapApi(page);
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Mapa de la ruta' })).toBeVisible();
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await expect(page.getByRole('combobox', { name: 'Origen' })).toHaveValue('Plaza de España, Zaragoza, España');
  await page.getByLabel('Perfil de movilidad').selectOption('carrito');
  await page.getByRole('button', { name: 'Calcular ruta' }).press('Enter');

  const heading = page.getByRole('heading', { name: 'Tu ruta' });
  await expect(heading).toBeFocused();
  await expect(page.getByText('589 m')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Paseo de la Independencia' })).toBeVisible();
  await expect(page.getByText('Un 20 % del recorrido no tiene datos de superficie.')).toBeVisible();
  await expect(page.locator('app-route-result-panel [role="alert"]')).toHaveCount(0);
  expect(calls[0]).toMatchObject({ profile: 'carrito', from: { lon: -0.8834, lat: 41.6517 } });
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

  await page.getByLabel('Perfil', { exact: true }).selectOption('carrito');
  await expect(page.getByLabel('Bordillo máximo que puedes superar (cm)')).toHaveValue('6');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Perfil guardado.' })).toBeVisible();

  await page.getByRole('link', { name: 'Mapa' }).click();
  await expect(page.getByLabel('Perfil de movilidad')).toHaveValue('carrito');
});
