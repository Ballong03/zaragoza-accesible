import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { choosePlace, mockMapApi } from './map-fixtures';

test('con teclado se recorre origen, destino, intercambiar, fichas y perfiles', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Origen' }).focus();
  const order: string[] = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => {
      const a = document.activeElement as HTMLElement;
      return a.getAttribute('aria-label') ?? a.getAttribute('aria-labelledby') ?? a.id ?? a.textContent!.trim();
    }));
  }
  expect(order.slice(0, 2)).toEqual(['destino', 'Intercambiar origen y destino']);
  await expect(page.locator('[data-testid="usar-ubicacion"]')).toBeVisible();
  // Las fichas y el primer perfil llegan después con Tab.
  expect(order.join('|')).toContain('perfil-');
});

test('las sugerencias se ven por encima de la tarjeta', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Origen' }).fill('Plaza');
  const option = page.locator('#origen-listbox').getByRole('option').first();
  await expect(option).toBeVisible();
  // El punto central de la sugerencia no lo tapa otro elemento.
  const box = (await option.boundingBox())!;
  const top = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('[role="option"]') !== null, [
    box.x + box.width / 2,
    box.y + box.height / 2,
  ]);
  expect(top).toBe(true);
});

test('el botón Intercambiar cambia los textos de origen y destino', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  const origen = page.getByRole('combobox', { name: 'Origen' });
  await choosePlace(page, 'Origen', 'Plaza de España');
  const texto = await origen.inputValue();
  expect(texto).not.toBe('');
  await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click();
  await expect(page.getByRole('combobox', { name: 'Destino' })).toHaveValue(texto);
  await expect(origen).toHaveValue('');
});

test('axe sin violaciones serias en el formulario', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  await expect(page.locator('.za-trip')).toBeVisible();
  const r = await new AxeBuilder({ page }).include('.za-map-panel').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('a 375 px no hay scroll horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await mockMapApi(page);
  await page.goto('/');
  await expect(page.locator('.za-trip')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('con teclado, el perfil enfocado se ve (contorno visible en su tarjeta)', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  const first = page.locator('input[name="perfil"]').first();
  await first.focus();
  await page.keyboard.press('ArrowRight');
  const outline = await page.evaluate(() => {
    const input = document.activeElement as HTMLInputElement;
    const label = document.querySelector(`label[for="${input.id}"]`)!;
    return getComputedStyle(label).outlineStyle;
  });
  expect(outline).not.toBe('none');
});

test('«Calcular ruta» con esquinas de 14 px y texto de 17 px', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  const s = await page.locator('.za-btn-ruta').evaluate((b) => {
    const c = getComputedStyle(b);
    return [c.borderTopLeftRadius, c.fontSize, c.minHeight];
  });
  expect(s).toEqual(['14px', '17px', '52px']);
});

test('los bordes de la tarjeta, las fichas, el intercambio y los perfiles contrastan ≥ 3:1 con el blanco', async ({ page }) => {
  await mockMapApi(page);
  await page.goto('/');
  await expect(page.locator('.za-trip')).toBeVisible();
  const ratios = await page.evaluate(() => {
    const lum = (rgb: string) => {
      const [r, g, b] = rgb.match(/\d+/g)!.slice(0, 3).map(Number).map((c) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (sel: string) => {
      const c = getComputedStyle(document.querySelector(sel)!).borderTopColor;
      return Math.round(((1 + 0.05) / (lum(c) + 0.05)) * 100) / 100;
    };
    return Object.fromEntries(
      ['.za-trip', '.za-chip', '.za-trip__swap', '.za-choice--tiles .za-choice__input:not(:checked) + .za-choice__label'].map((s) => [s, ratio(s)]),
    );
  });
  for (const [sel, r] of Object.entries(ratios)) expect(r, sel).toBeGreaterThanOrEqual(3);
});
