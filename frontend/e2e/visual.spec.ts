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
