import { expect, test } from '@playwright/test';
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
