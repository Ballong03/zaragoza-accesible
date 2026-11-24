import { expect, test } from '@playwright/test';
import { mockMapApi } from './map-fixtures';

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
