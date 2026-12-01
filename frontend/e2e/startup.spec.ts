import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Retrasa /api/health; devuelve una función que la deja responder. */
async function slowHealth(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/health', async (route) => {
    await gate;
    await route.fulfill({ json: { status: 'ok', db: 'ok' } });
  });
  return release;
}

const screen = (page: Page) => page.locator('.za-startup');

test('con el servidor lento sale la pantalla y se va sola al responder', async ({ page }) => {
  const release = await slowHealth(page);
  await page.goto('/');
  await expect(screen(page)).toBeVisible();
  await expect(page.getByText('La primera visita puede tardar hasta un minuto')).toBeVisible();
  await expect(page.getByRole('progressbar')).toBeVisible();
  release();
  await expect(screen(page)).toHaveCount(0);
  await expect(page.locator('[inert]')).toHaveCount(0);
});

test('Tab llega a «Ver el mapa mientras tanto» y al pulsarlo el mapa es usable', async ({ page }) => {
  await slowHealth(page);
  await page.goto('/');
  await expect(screen(page)).toBeVisible();
  const skip = page.getByRole('button', { name: 'Ver el mapa mientras tanto' });
  await expect(skip).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(screen(page)).toHaveCount(0);
  await expect(page.locator('#contenido')).toBeFocused();
  await expect(page.locator('[inert]')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Origen' })).toBeEditable();
});

test('con el servidor rápido no aparece', async ({ page }) => {
  let seen = false;
  await page.exposeFunction('__seen', () => (seen = true));
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('.za-startup')) (window as unknown as { __seen: () => void }).__seen();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(seen).toBe(false);
});

test('axe sin violaciones serias con la pantalla a la vista', async ({ page }) => {
  await slowHealth(page);
  await page.goto('/');
  await expect(screen(page)).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test.describe('con reducir movimiento', () => {
  test.use({ reducedMotion: 'reduce' });
  test('el punto no se mueve pero la pantalla informa', async ({ page }) => {
    await slowHealth(page);
    await page.goto('/');
    await expect(screen(page)).toBeVisible();
    await expect(page.locator('.za-startup animateMotion')).toHaveCount(0);
    await expect(page.getByRole('progressbar')).toBeVisible();
  });
});

test('si el servidor no responde se ofrece reintentar', async ({ page }) => {
  let fail = true;
  await page.route('**/api/health', (route) =>
    fail ? route.abort('connectionfailed') : route.fulfill({ json: { status: 'ok' } }),
  );
  await page.goto('/');
  await expect(screen(page).getByText('No se puede conectar con el servidor.', { exact: true })).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(screen(page)).toHaveCount(0);
});

test('en una pantalla baja (móvil en horizontal) los botones se pueden alcanzar', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.route('**/api/health', (route) => route.abort('connectionfailed'));
  await page.goto('/');
  const skip = screen(page).getByRole('button', { name: 'Ver el mapa mientras tanto' });
  await expect(skip).toBeVisible();
  await skip.scrollIntoViewIfNeeded();
  const b = (await skip.boundingBox())!;
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThanOrEqual(360);
});
