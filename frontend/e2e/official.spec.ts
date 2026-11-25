import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { mockMapApi } from './map-fixtures';

const layers = [
  { slug: 'obras', name: 'Obras y cortes', count: 1, syncedAt: '2026-11-25T05:23:00Z', sourceUpdatedAt: null, sourceUrl: 'https://www.zaragoza.es/x', lastError: null },
  { slug: 'aparcamiento-pmr', name: 'Aparcamiento PMR', count: 3, syncedAt: '2026-11-25T05:23:00Z', sourceUpdatedAt: null, sourceUrl: 'https://www.zaragoza.es/y', lastError: null },
  { slug: 'aseos', name: 'Aseos públicos', count: 1, syncedAt: '2026-11-25T05:23:00Z', sourceUpdatedAt: null, sourceUrl: 'https://www.zaragoza.es/z', lastError: null },
];
const features: Record<string, unknown[]> = {
  obras: [
    {
      id: 1, lon: -0.8773, lat: 41.6561, title: 'CALLE ALFONSO I', address: 'ALFONSO I, 10',
      properties: { tipo: 'Cortes de Tráfico', tramo: 'Entre Coso y Pilar', motivo: 'Renovación de aceras', inicio: '2026-11-01', fin: '2027-01-31', observaciones: null },
      line: { type: 'LineString', coordinates: [[-0.8773, 41.6561], [-0.8780, 41.6550]] },
    },
  ],
  'aparcamiento-pmr': [
    { id: 2, lon: -0.8775, lat: 41.6559, title: 'Plaza PMR · COSO 1', address: 'COSO 1', properties: { plazas: 1, horario: 'permanente', tipoReserva: 'R14' }, line: null },
    { id: 3, lon: -0.8770, lat: 41.6563, title: 'Plaza PMR · COSO 9', address: 'COSO 9', properties: { plazas: 2, horario: 'permanente', tipoReserva: 'R14' }, line: null },
    // Lejos del centro: con zoom 16 queda fuera de la vista y no debe pintarse (ni ser una parada de Tab).
    { id: 5, lon: -0.9600, lat: 41.6900, title: 'Plaza PMR · LEJOS 1', address: 'LEJOS 1', properties: { plazas: 1, horario: 'permanente', tipoReserva: 'R14' }, line: null },
  ],
  aseos: [
    { id: 4, lon: -0.8760, lat: 41.6565, title: 'Aseo Plaza del Pilar', address: 'Pza. del Pilar, 18', properties: { horario: 'De 9 a 21 h', accesibilidad: 'Adaptado' }, line: null },
  ],
};

async function mockOfficial(page: Page) {
  // Otros ficheros e2e dejan avisos aceptados en la base de datos: sus chinchetas taparían estos puntos.
  await page.route('**/api/reports/active', (r) => r.fulfill({ json: { reports: [] } }));
  await page.route('**/api/official-layers', (r) => r.fulfill({ json: { layers } }));
  await page.route('**/api/official-layers/*/features', (r) => {
    const slug = new URL(r.request().url()).pathname.split('/').at(-2)!;
    return r.fulfill({ json: { features: features[slug] ?? [] } });
  });
}
async function openControl(page: Page) {
  await page.getByText('Datos del Ayuntamiento', { exact: true }).click();
}
const markers = (page: Page, slug: string) => page.locator(`.za-official-marker--${slug}`);

test('encender Obras pinta sus marcadores y el popup muestra tramo, fechas y la fuente', async ({ page }) => {
  await mockMapApi(page);
  await mockOfficial(page);
  await page.goto('/');
  await openControl(page);
  await expect(markers(page, 'obras')).toHaveCount(0);
  await page.getByLabel(/Obras y cortes \(1\)/).check();
  await expect(markers(page, 'obras')).toHaveCount(1);
  await markers(page, 'obras').click();
  const popup = page.locator('.leaflet-popup-content');
  await expect(popup).toContainText('CALLE ALFONSO I');
  await expect(popup).toContainText('Tramo: Entre Coso y Pilar');
  await expect(popup).toContainText('Del 01/11/2026 al 31/01/2027');
  await expect(popup).toContainText('Fuente: Ayuntamiento de Zaragoza');
  await expect(popup.getByRole('link', { name: 'Crear un aviso con esta obra' })).toHaveCount(0);
  // La alternativa en texto.
  await expect(page.locator('details.za-official__list').filter({ hasText: 'Obras y cortes (1)' })).toBeAttached();
});

test('aparcamiento con zoom de ciudad muestra el aviso de acercarse y no pinta marcadores; al acercar aparecen', async ({ page }) => {
  await mockMapApi(page);
  await mockOfficial(page);
  await page.goto('/');
  await openControl(page);
  await page.getByLabel(/Aparcamiento PMR \(3\)/).check();
  await expect(page.getByRole('status').filter({ hasText: 'Acércate para ver las plazas de aparcamiento' })).toBeVisible();
  await expect(markers(page, 'aparcamiento-pmr')).toHaveCount(0);
  // Leaflet ignora un segundo clic de zoom mientras dura la animación del primero.
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  const map = page.locator('.leaflet-container');
  await zoomIn.click();
  await expect(map).not.toHaveClass(/leaflet-zoom-anim/);
  await page.waitForTimeout(300);
  await zoomIn.click();
  await expect(markers(page, 'aparcamiento-pmr')).toHaveCount(2);
  await expect(page.getByRole('status').filter({ hasText: 'Acércate' })).toHaveCount(0);
});

test('el admin ve «Crear un aviso con esta obra» y lleva a /avisar prellenado; un visitante no lo ve', async ({ page }) => {
  await mockMapApi(page);
  await mockOfficial(page);
  const res = await page.request.post('http://localhost:3000/api/auth/login', { data: E2E_ADMIN });
  const { token } = await res.json();
  await page.goto('/login');
  await page.evaluate((t) => localStorage.setItem('za_token', t), token);
  await page.goto('/');
  await openControl(page);
  await page.getByLabel(/Obras y cortes/).check();
  await markers(page, 'obras').click();
  await page.locator('.leaflet-popup-content').getByRole('link', { name: 'Crear un aviso con esta obra' }).click();
  await expect(page).toHaveURL(/\/avisar\?/);
  await expect(page.getByRole('radio', { name: /Obras/ })).toBeChecked();
  await expect(page.getByLabel('Descripción')).toHaveValue(/ALFONSO I, 10\. Entre Coso y Pilar\. Renovación de aceras/);
});

test('axe sin violaciones serias con las tres capas encendidas', async ({ page }) => {
  await mockMapApi(page);
  await mockOfficial(page);
  await page.goto('/');
  await openControl(page);
  for (const name of [/Obras y cortes/, /Aparcamiento PMR/, /Aseos públicos/]) await page.getByLabel(name).check();
  await expect(markers(page, 'aseos')).toHaveCount(1);
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
