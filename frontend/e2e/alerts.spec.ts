import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function mockAlerts(page: Page) {
  await page.route('**/api/reports/active', (r) =>
    r.fulfill({
      json: {
        reports: [
          {
            id: 'r1', lon: -0.8806, lat: 41.6524, description: 'Valla en la acera del Coso', status: 'aceptado',
            hasPhoto: false, expectedEndDate: null, createdAt: '2026-11-24T10:00:00Z',
            type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
          },
        ],
      },
    }),
  );
  await page.route('**/api/official-works', (r) =>
    r.fulfill({
      json: {
        works: [
          {
            id: 'zgz-1', source: 'ayuntamiento', lon: -0.8901, lat: 41.6488, title: 'CALLE DEL CARMEN', address: 'CARMEN, 10',
            description: 'Renovación de aceras', line: null, expectedEndDate: '2027-01-31',
            type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true }, properties: {},
          },
        ],
      },
    }),
  );
}

test('desde la cabecera se llega a Avisos, se cambia de pestaña y «Ver en el mapa» centra el mapa', async ({ page }) => {
  await mockAlerts(page);
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Avisos' }).click();
  await expect(page).toHaveURL(/\/avisos$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Avisos' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'De usuarios (1)' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Valla en la acera del Coso')).toBeVisible();
  await page.getByRole('tab', { name: 'Del Ayuntamiento (1)' }).click();
  await expect(page).toHaveURL(/\/avisos\?ver=ayuntamiento$/);
  await expect(page.getByText('CARMEN, 10')).toBeVisible();
  await page.getByRole('link', { name: 'Ver en el mapa' }).click();
  await expect(page).toHaveURL(/\/\?lon=-0\.8901&lat=41\.6488$/);
  await expect(page.getByRole('heading', { level: 1, name: '¿A dónde vas?' })).toBeVisible();
});

for (const ver of ['usuarios', 'ayuntamiento']) {
  test(`axe sin violaciones serias en /avisos?ver=${ver}`, async ({ page }) => {
    await mockAlerts(page);
    await page.goto(`/avisos?ver=${ver}`);
    await expect(page.getByRole('link', { name: 'Ver en el mapa' })).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test('con el teclado, las flechas cambian de pestaña dos veces seguidas sin perder el foco', async ({ page }) => {
  await mockAlerts(page);
  await page.goto('/avisos');
  const usuarios = page.getByRole('tab', { name: /De usuarios/ });
  const ayto = page.getByRole('tab', { name: /Del Ayuntamiento/ });
  await expect(usuarios).toHaveAccessibleName('De usuarios (1)');
  await usuarios.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/ver=ayuntamiento$/);
  await expect(ayto).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/ver=usuarios$/);
  await expect(usuarios).toBeFocused();
});
