import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockMapApi } from './map-fixtures';

async function registerAndLogin(page: Page) {
  const email = `lugares-${Date.now()}-${Math.round(Math.random() * 1e6)}@mail.com`;
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Lucía');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
}

test('guardar «Casa» en Mi cuenta y elegirla como origen en el mapa', async ({ page }) => {
  await mockMapApi(page);
  await registerAndLogin(page);
  await expect(page.getByText('Todavía no tienes lugares guardados.', { exact: false })).toBeVisible();
  await page.locator('#lugar-nombre').fill('Casa');
  await page.getByRole('combobox', { name: 'Dirección' }).fill('Plaza de España');
  await page.locator('#lugar-direccion-listbox').getByRole('option').first().click();
  await page.getByRole('button', { name: 'Guardar lugar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Lugar guardado.' })).toBeAttached();
  await expect(page.locator('section[aria-labelledby="mis-lugares"] li').filter({ hasText: 'Casa' })).toBeVisible();

  const a11y = await new AxeBuilder({ page }).include('section[aria-labelledby="mis-lugares"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(a11y.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);

  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Mapa' }).click();
  const origen = page.getByRole('combobox', { name: 'Origen' });
  await origen.focus();
  const opt = page.locator('#origen-listbox').getByRole('option', { name: /Casa — .*\(lugar guardado\)/ });
  await expect(opt).toBeVisible();
  await opt.click();
  await expect(origen).toHaveValue(/^Casa — /);
});
