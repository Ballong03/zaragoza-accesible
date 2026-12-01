import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';
import { choosePlace, mockMapApi, route } from './map-fixtures';

const API = 'http://localhost:3000/api';
const unique = () => `${Date.now()}${Math.round(Math.random() * 1e4)}`;

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('link', { name: 'Mi cuenta' })).toBeVisible();
}

async function apiAdminToken(page: Page): Promise<string> {
  const res = await page.request.post(`${API}/auth/login`, { data: { email: E2E_ADMIN.email, password: E2E_ADMIN.password } });
  return (await res.json()).token;
}

async function registerViaApi(page: Page, name: string) {
  const email = `e2e-bo-${unique()}@mail.com`;
  const res = await page.request.post(`${API}/auth/register`, { data: { name, email, password: 'contraseña1' } });
  return { email, token: (await res.json()).token as string };
}

const pageErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  pageErrors.length = 0;
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await mockMapApi(page, { status: 200, body: route('ok') });
});
test.afterEach(() => expect(pageErrors).toEqual([]));

test('admin bloquea a un usuario → no puede iniciar sesión → admin lo desbloquea', async ({ page }) => {
  const name = `Bloqueable ${unique()}`;
  const u = await registerViaApi(page, name);
  await login(page, E2E_ADMIN.email, E2E_ADMIN.password);
  await page.goto('/admin/usuarios');
  await page.getByLabel('Buscar por nombre o email').fill(name);
  const row = page.locator('tbody tr').filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Bloquear' }).click();
  await page.getByRole('button', { name: 'Sí, bloquear' }).click();
  await expect(page.getByRole('status').filter({ hasText: `${name} ha sido bloqueado.` })).toBeVisible();

  const blocked = await page.request.post(`${API}/auth/login`, { data: { email: u.email, password: 'contraseña1' } });
  expect(blocked.status()).toBe(403);

  await row.getByRole('button', { name: 'Desbloquear' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'desbloqueado' })).toBeVisible();
  const ok = await page.request.post(`${API}/auth/login`, { data: { email: u.email, password: 'contraseña1' } });
  expect(ok.status()).toBe(200);
});

test('admin crea un tipo que desvía 15 m → aparece en /avisar; al desactivarlo desaparece', async ({ page }) => {
  const typeName = `Árbol caído ${unique()}`;
  await login(page, E2E_ADMIN.email, E2E_ADMIN.password);
  await page.goto('/admin/tipos');
  await page.getByRole('button', { name: 'Nuevo tipo' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre').fill(typeName);
  await dialog.getByLabel('Icono (emoji)').fill('🌳');
  await dialog.getByLabel('¿Desvía las rutas?').check();
  await dialog.getByLabel('Radio a esquivar (metros)').fill('15');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Tipo guardado.' })).toBeVisible();
  const row = page.locator('tbody tr').filter({ hasText: typeName });
  await expect(row).toContainText('15 m');

  await page.goto('/avisar');
  await expect(page.getByRole('radio', { name: new RegExp(typeName) })).toHaveCount(1);

  await page.goto('/admin/tipos');
  await page.locator('tbody tr').filter({ hasText: typeName }).getByRole('button', { name: 'Desactivar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'desactivado' })).toBeVisible();
  await page.goto('/avisar');
  await expect(page.getByRole('radio', { name: new RegExp(typeName) })).toHaveCount(0);

  await page.goto('/admin/tipos');
  await page.locator('tbody tr').filter({ hasText: typeName }).getByRole('button', { name: 'Borrar' }).click();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page.locator('tbody tr').filter({ hasText: typeName })).toHaveCount(0);
});

test('admin crea un perfil con pendiente máxima 4 % y aparece en el mapa', async ({ page }) => {
  const profileName = `Perfil ${unique()}`;
  await login(page, E2E_ADMIN.email, E2E_ADMIN.password);
  await page.goto('/admin/perfiles');
  await page.getByRole('button', { name: 'Nuevo perfil' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre').fill(profileName);
  await dialog.getByLabel('Icono (emoji)').fill('🛴');
  await dialog.getByLabel('Pendiente máxima (%)').fill('4');
  await dialog.getByLabel('Bordillo máximo (cm)').fill('2');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('tbody tr').filter({ hasText: profileName })).toContainText('4 %');

  await page.unroute('**/api/profiles'); // aquí queremos los perfiles reales, no los simulados
  await page.goto('/');
  await expect(page.getByRole('radio', { name: new RegExp(profileName) })).toHaveCount(1);

  await page.goto('/admin/perfiles');
  await page.locator('tbody tr').filter({ hasText: profileName }).getByRole('button', { name: 'Borrar' }).click();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page.locator('tbody tr').filter({ hasText: profileName })).toHaveCount(0);
});

test('admin edita la descripción de un aviso pendiente', async ({ page }) => {
  const u = await registerViaApi(page, 'Vecino');
  const original = `Aviso a editar ${unique()}`;
  const created = await page.request.post(`${API}/reports`, {
    headers: { Authorization: `Bearer ${u.token}` },
    multipart: { type: 'obras', lon: '-0.8781', lat: '41.6566', description: original },
  });
  expect(created.status()).toBe(201);
  await login(page, E2E_ADMIN.email, E2E_ADMIN.password);
  await page.goto('/admin/avisos');
  const card = page.locator('li.card').filter({ hasText: original });
  await card.getByRole('button', { name: 'Editar' }).click();
  const dialog = page.getByRole('dialog');
  const edited = `${original} (corregido)`;
  await dialog.getByLabel('Descripción').fill(edited);
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Aviso actualizado.' })).toBeVisible();
  await expect(page.locator('li.card').filter({ hasText: edited })).toHaveCount(1);
});

test('sin clave de IA, un aviso nuevo muestra «Sin análisis» y «Volver a analizar» da el mensaje de no disponible', async ({ page }) => {
  const u = await registerViaApi(page, 'Vecina');
  const description = `Aviso sin IA ${unique()}`;
  const created = await page.request.post(`${API}/reports`, {
    headers: { Authorization: `Bearer ${u.token}` },
    multipart: { type: 'obras', lon: '-0.8781', lat: '41.6566', description },
  });
  expect(created.status()).toBe(201);
  await login(page, E2E_ADMIN.email, E2E_ADMIN.password);
  await page.goto('/admin/avisos');
  const card = page.locator('li.card').filter({ hasText: description });
  const box = card.getByRole('region', { name: 'Sugerencias de la IA' });
  await expect(box).toContainText('Sin análisis');
  await box.getByRole('button', { name: 'Volver a analizar' }).click();
  await expect(box.getByRole('alert')).toHaveText('La IA no está disponible ahora. Inténtalo más tarde.');
  // La moderación sigue funcionando sin IA.
  await card.getByRole('button', { name: 'Aceptar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Aviso aceptado.' })).toBeVisible();
});

test('un tipo con HTML en el nombre se ve como texto en el mapa y su lista', async ({ page }) => {
  const token = await apiAdminToken(page);
  const auth = { Authorization: `Bearer ${token}` };
  const name = `<img src=x onerror=__xss=1> ${unique().slice(-6)}`;
  const created = await page.request.post(`${API}/admin/report-types`, { headers: auth, data: { name, icon: '🧪', blocksPath: false, radiusM: 0 } });
  expect(created.status()).toBe(201);
  const type = await created.json();
  const u = await registerViaApi(page, 'Vecina');
  const rep = await (
    await page.request.post(`${API}/reports`, {
      headers: { Authorization: `Bearer ${u.token}` },
      multipart: { type: type.slug, lon: '-0.8790', lat: '41.6560', description: 'Aviso con tipo raro' },
    })
  ).json();
  await page.request.post(`${API}/admin/reports/${rep.id}/accept`, { headers: auth, data: {} });

  // La lista de avisos está en la página «Avisos».
  await page.goto('/avisos');
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  await page.goto('/');
  await expect(page.locator('app-map-view .report-marker').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();

  // limpieza: resolver el aviso y desactivar el tipo
  await page.request.post(`${API}/admin/reports/${rep.id}/resolve`, { headers: auth, data: {} });
  await page.request.patch(`${API}/admin/report-types/${type.id}`, { headers: auth, data: { active: false } });
});

test('sin violaciones serias de axe en /admin, /admin/usuarios, /admin/tipos (diálogo abierto) y /admin/perfiles', async ({ page }) => {
  const serious = async () =>
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.help}`);
  await login(page, E2E_ADMIN.email, E2E_ADMIN.password);
  for (const [url, h1] of [
    ['/admin', 'Panel de administración'],
    ['/admin/usuarios', 'Usuarios'],
    ['/admin/perfiles', 'Perfiles de movilidad'],
  ] as const) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible();
    await page.waitForTimeout(300);
    expect(await serious(), url).toEqual([]);
  }
  await page.goto('/admin/tipos');
  await page.getByRole('button', { name: 'Nuevo tipo' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await serious()).toEqual([]);
});
