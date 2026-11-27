import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Google simulado: el botón llama al callback con un credential ficticio. */
async function fakeGoogle(page: Page) {
  await page.route('https://accounts.google.com/**', (r) => r.abort());
  await page.addInitScript(() => {
    let cb: ((r: { credential: string }) => void) | undefined;
    window.__zaGoogleClientId = 'e2e.apps.googleusercontent.com';
    window.google = {
      accounts: {
        id: {
          initialize: (cfg) => {
            cb = cfg.callback;
          },
          renderButton: (el) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = 'Continuar con Google';
            b.onclick = () => cb?.({ credential: 'fake' });
            el.appendChild(b);
          },
        },
      },
    };
  });
}

const ANA = {
  id: 'u1',
  name: 'Ana García',
  email: 'ana@gmail.com',
  role: 'user',
  loginMethods: ['google'],
};

/** Simula POST /api/auth/google. `session` permite devolver una sesión real del backend de pruebas. */
async function mockGoogleApi(
  page: Page,
  o: { status?: number; session?: { token: string; user: object } } = {},
) {
  const status = o.status ?? 201;
  let body: unknown = null;
  await page.route('**/api/auth/google', async (r) => {
    body = r.request().postDataJSON();
    await r.fulfill(
      status < 300
        ? { status, json: o.session ?? { token: 'tok-e2e', user: ANA } }
        : { status, json: { error: 'Este email ya está unido a otra cuenta de Google.' } },
    );
  });
  return () => body;
}

test('desde /login?volver=/avisar se entra con Google y se llega a /avisar', async ({ page }) => {
  await fakeGoogle(page);
  const sent = await mockGoogleApi(page);
  await page.goto('/login?volver=%2Favisar');
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await expect(page).toHaveURL(/\/avisar$/);
  expect(sent()).toEqual({ credential: 'fake' });
});

test('desde /registro se crea la cuenta con Google y «Mi cuenta» dice que se entra con Google', async ({
  page,
  request,
}) => {
  // «Mi cuenta» pide datos al servidor: hace falta un token real del backend de pruebas.
  const email = `e2e-google-${Date.now()}@mail.com`;
  const reg = await request.post('http://localhost:3000/api/auth/register', {
    data: { name: 'Ana García', email, password: 'contraseña1' },
  });
  const { token, user } = (await reg.json()) as { token: string; user: object };
  await fakeGoogle(page);
  await mockGoogleApi(page, { session: { token, user: { ...user, loginMethods: ['google'] } } });
  await page.goto('/registro');
  await expect(page.getByText('Al continuar con Google se crea tu cuenta')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByText('Inicias sesión con')).toBeVisible();
  await expect(page.locator('dd', { hasText: /^\s*Google\s*$/ })).toBeVisible();
});

test('un error del servidor se muestra en un aviso', async ({ page }) => {
  await fakeGoogle(page);
  await mockGoogleApi(page, { status: 409 });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Este email ya está unido a otra cuenta de Google.',
  );
  await expect(page).toHaveURL(/\/login$/);
});

test('si Google no carga, se avisa y el formulario sigue funcionando', async ({ page }) => {
  await page.route('https://accounts.google.com/**', (r) => r.abort());
  await page.addInitScript(() => {
    window.__zaGoogleClientId = 'e2e.apps.googleusercontent.com';
  });
  await page.goto('/login');
  await expect(page.getByRole('alert')).toHaveText('No se ha podido cargar el botón de Google.');
  await expect(page.getByLabel('Email')).toBeEditable();
});

for (const ruta of ['/login', '/registro']) {
  test(`axe sin violaciones serias en ${ruta} con el botón de Google`, async ({ page }) => {
    await fakeGoogle(page);
    await page.goto(ruta);
    await expect(page.getByRole('button', { name: 'Continuar con Google' })).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
