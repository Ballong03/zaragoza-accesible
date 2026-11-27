import { expect, test } from '@playwright/test';

test('mientras los avisos tardan, se ve la barra de carga bajo la cabecera y luego se va', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/reports/active', async (route) => {
    await gate;
    await route.fulfill({ json: { reports: [] } });
  });
  await page.goto('/');
  const bar = page.locator('header .za-loading-bar');
  await expect(bar).toBeVisible();
  release();
  await expect(bar).toHaveCount(0);
});
