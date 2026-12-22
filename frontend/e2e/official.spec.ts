import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { choosePlace, mockMapApi, route } from './map-fixtures';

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

const works = [
  {
    id: 'zgz-1', source: 'ayuntamiento', lon: -0.8773, lat: 41.6561, title: 'CALLE ALFONSO I', address: 'ALFONSO I, 10',
    description: 'Entre Coso y Pilar · Renovación de aceras',
    line: { type: 'LineString', coordinates: [[-0.8773, 41.6561], [-0.8780, 41.6550]] },
    expectedEndDate: '2027-01-31', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
    properties: { tipo: 'Cortes de Tráfico', tramo: 'Entre Coso y Pilar', motivo: 'Renovación de aceras', inicio: '2026-11-01', fin: '2027-01-31' },
  },
];

async function mockOfficial(page: Page) {
  await page.route('**/api/official-works', (r) => r.fulfill({ json: { works } }));
  // Otros ficheros e2e dejan avisos aceptados en la base de datos: sus chinchetas taparían estos puntos.
  await page.route('**/api/reports/active', (r) => r.fulfill({ json: { reports: [] } }));
  await page.route('**/api/official-layers', (r) => r.fulfill({ json: { layers } }));
  await page.route('**/api/official-layers/*/features', (r) => {
    const slug = new URL(r.request().url()).pathname.split('/').at(-2)!;
    return r.fulfill({ json: { features: features[slug] ?? [] } });
  });
}
async function openControl(page: Page) {
  await page.getByText('Mostrar en el mapa: aseos, plazas PMR y obras', { exact: true }).click();
}
const markers = (page: Page, slug: string) => page.locator(`.za-official-marker--${slug}`);

test('aparcamiento con zoom de ciudad muestra el aviso de acercarse y no pinta marcadores; al acercar aparecen', async ({ page }) => {
  await mockMapApi(page);
  await mockOfficial(page);
  await page.goto('/');
  await openControl(page);
  await page.getByLabel(/Aparcamiento PMR \(3\)/).check();
  await expect(page.getByRole('status').filter({ hasText: 'Acércate para ver las plazas de aparcamiento' })).toBeVisible();
  await expect(markers(page, 'aparcamiento-pmr')).toHaveCount(0);
  // Leaflet ignora un segundo clic de zoom mientras dura la animación del primero.
  const zoomIn = page.getByRole('button', { name: 'Acercar' });
  const map = page.locator('.leaflet-container');
  await zoomIn.click();
  await expect(map).not.toHaveClass(/leaflet-zoom-anim/);
  await page.waitForTimeout(300);
  await zoomIn.click();
  await expect(markers(page, 'aparcamiento-pmr')).toHaveCount(2);
  await expect(page.getByRole('status').filter({ hasText: 'Acércate' })).toHaveCount(0);
});

test('axe sin violaciones serias con las tres capas encendidas', async ({ page }) => {
  await mockMapApi(page);
  await mockOfficial(page);
  await page.goto('/');
  await openControl(page);
  for (const name of [/Aparcamiento PMR/, /Aseos públicos/]) await page.getByLabel(name).check();
  await expect(markers(page, 'aseos')).toHaveCount(1);
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('las obras del Ayuntamiento se ven sin encender nada, con borde oficial, y la ficha dice la fuente', async ({ page }) => {
  await mockMapApi(page);
  await mockOfficial(page);
  await page.goto('/');
  const pin = page.locator('.report-marker--oficial');
  await expect(pin).toHaveCount(1);
  await expect(page.getByLabel(/Obras y cortes/)).toHaveCount(0);
  await pin.click();
  const popup = page.locator('.leaflet-popup-content');
  await expect(popup).toContainText('CALLE ALFONSO I');
  await expect(popup).toContainText('Tramo: Entre Coso y Pilar');
  await expect(popup).toContainText('Fuente: Ayuntamiento de Zaragoza');
  await page.goto('/avisos?ver=ayuntamiento');
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('Ayuntamiento');
  await expect(panel).toContainText('ALFONSO I, 10');
});

test('una ruta que pasa por obras muestra la alerta en pantalla', async ({ page }) => {
  await mockMapApi(page, {
    status: 200,
    body: { ...route('ok'), officialWorksOnRoute: [{ title: 'CALLE ALFONSO I', address: 'ALFONSO I, 10', tramo: 'Entre Coso y Pilar' }] },
  });
  await mockOfficial(page);
  await page.goto('/');
  await choosePlace(page, 'Origen', 'Plaza de España');
  await choosePlace(page, 'Destino', 'Plaza Aragón');
  await page.getByRole('button', { name: 'Calcular ruta' }).click();
  await expect(page.locator('app-route-result-panel').getByRole('alert')).toHaveText(
    'No hay una ruta adaptada a tu perfil que evite todas las obras. Vas a tener que pasar por una calle en obras: ALFONSO I, 10 (Entre Coso y Pilar).',
  );
});
