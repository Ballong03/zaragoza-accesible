import { expect, test } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';

const nuevoEmail = () => `e2e-${Date.now()}-${Math.round(Math.random() * 1e6)}@mail.com`;

test('registro → mi cuenta → cerrar sesión', async ({ page }) => {
  const email = nuevoEmail();
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Lucía');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();

  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
});

test('un email ya registrado muestra el aviso del servidor', async ({ page }) => {
  const email = nuevoEmail();
  for (let i = 0; i < 2; i++) {
    await page.goto('/registro');
    await page.getByLabel('Nombre').fill('Lucía');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña').fill('contraseña1');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    if (i === 0) {
      await expect(page).toHaveURL(/\/cuenta$/);
      await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    }
  }
  await expect(page.getByRole('alert')).toHaveText('Ya existe una cuenta con ese email');
});

test('un usuario normal que visita /admin vuelve a la portada', async ({ page }) => {
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Pablo');
  await page.getByLabel('Email').fill(nuevoEmail());
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/cuenta$/);

  await page.goto('/admin');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Administración' })).toHaveCount(0);
});

test('el administrador ve el panel con el número de usuarios', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login\?volver=%2Fadmin$/);
  await page.getByLabel('Email').fill(E2E_ADMIN.email);
  await page.getByLabel('Contraseña').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Panel de administración' })).toBeVisible();
  await expect(page.getByTestId('stat-users')).toHaveText(/^\d+$/);
});

test('la app se puede recorrer con teclado: Tab llega primero a "Saltar al contenido"', async ({
  page,
}) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#contenido')).toBeFocused();
});

for (const ruta of ['/login', '/registro']) {
  test(`"Saltar al contenido" no recarga ni cambia de página en ${ruta}`, async ({ page }) => {
    await page.goto(ruta);
    const h1 = await page.getByRole('heading', { level: 1 }).textContent();
    await page.getByLabel('Email').fill('texto@escrito.es');
    await page.getByRole('link', { name: 'Saltar al contenido' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#contenido')).toBeFocused();
    expect(new URL(page.url()).pathname).toBe(ruta);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1!);
    await expect(page.getByLabel('Email')).toHaveValue('texto@escrito.es');
  });
}


test('«Mi cuenta» resume lo aportado y «Borrar mi cuenta» pide confirmar, borra y no deja volver a entrar', async ({ page }) => {
  const email = nuevoEmail();
  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Pilar');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByRole('region', { name: 'Lo que has aportado' })).toContainText('anímate a avisar');

  const abrir = page.getByRole('button', { name: 'Borrar mi cuenta' });
  await abrir.click();
  const dialog = page.getByRole('dialog', { name: '¿Borrar tu cuenta?' });
  await expect(dialog).toBeVisible();
  // Escape cancela y el foco vuelve al botón.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(abrir).toBeFocused();

  await abrir.click();
  await dialog.getByRole('button', { name: 'Sí, borrar mi cuenta' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('Tu cuenta se ha borrado. Gracias por usar Zaragoza a Paso.')).toBeFocused();
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill('contraseña1');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
});

test('«Avisar de un problema» sin sesión explica por qué hace falta cuenta; la contraseña se puede ver', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Avisar de un problema' }).first().click();
  await expect(page).toHaveURL(/\/login\?volver=%2Favisar/);
  await expect(page.getByText('Para avisar de un problema necesitas una cuenta')).toBeVisible();
  const pw = page.getByLabel('Contraseña', { exact: true });
  await pw.fill('secreta123');
  await expect(pw).toHaveAttribute('type', 'password');
  const ver = page.getByRole('button', { name: 'Mostrar contraseña' });
  await ver.click();
  await expect(ver).toHaveAttribute('aria-pressed', 'true');
  await expect(pw).toHaveAttribute('type', 'text');
  await page.getByText('¿Has olvidado tu contraseña?').click();
  await expect(page.getByRole('link', { name: /@/ })).toBeVisible();
});
