import { expect, test } from '@playwright/test';
import { E2E_EVALUATOR_KEY } from '../playwright.config';

test('el enlace de acceso lleva al Back-Office sin escribir contraseña y no deja la clave en la dirección', async ({ page }) => {
  await page.goto(`/acceso-evaluador#clave=${E2E_EVALUATOR_KEY}`);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('link', { name: 'Administración' })).toBeVisible();
  expect(page.url()).not.toContain(E2E_EVALUATOR_KEY);
});

test('una clave incorrecta dice que el enlace no es válido', async ({ page }) => {
  await page.goto('/acceso-evaluador#clave=' + 'x'.repeat(40));
  await expect(page.getByRole('alert')).toHaveText('Enlace de acceso no válido.');
  await expect(page.getByRole('link', { name: 'Iniciar sesión' }).last()).toBeVisible();
});
