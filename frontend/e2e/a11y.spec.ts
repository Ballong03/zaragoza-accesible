import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { choosePlace, mockMapApi, route } from './map-fixtures';

for (const ruta of ['/', '/login', '/registro', '/privacidad', '/no-existe']) {
  test(`sin violaciones serias de axe en ${ruta}`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test('sin violaciones serias de axe en el formulario con errores', async ({ page }) => {
  await page.goto('/registro');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText('Introduce tu nombre.')).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});

test('sin violaciones serias de axe en el mapa con una ruta alternativa pintada', async ({ page }) => {
  await mockMapApi(page, { status: 200, body: route('fallback') });
  await page.goto('/');
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await page.getByRole('button', { name: 'Calcular ruta' }).click();
  await expect(page.getByRole('heading', { name: 'Tu ruta' })).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
