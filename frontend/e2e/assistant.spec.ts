import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockMapApi, route } from './map-fixtures';

const pilar = { label: 'Plaza del Pilar, Zaragoza, España', lon: -0.8834, lat: 41.6517 };
const aljaferia = { label: 'Palacio de la Aljafería, Zaragoza, España', lon: -0.8835, lat: 41.6468 };

/** Simula /api/assistant con una cola de respuestas; guarda los cuerpos enviados. */
async function mockAssistant(page: Page, replies: unknown[]) {
  const bodies: Record<string, unknown>[] = [];
  await page.route('**/api/assistant', async (r) => {
    bodies.push(JSON.parse(r.request().postData() ?? '{}'));
    await r.fulfill({ json: replies.shift() });
  });
  return bodies;
}

/** Abre el asistente con el teclado desde el botón flotante «Pregúntame»: el foco queda en la pregunta. */
async function openAssistant(page: Page) {
  await page.goto('/');
  const fab = page.getByRole('button', { name: 'Pregúntame' });
  await fab.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Asistente de Zaragoza a Paso' })).toBeVisible();
  await expect(page.getByLabel('Escribe tu pregunta')).toBeFocused();
}

test('preguntar con el teclado muestra la explicación y pinta la ruta; la ruta queda con origen y destino', async ({ page }) => {
  await mockMapApi(page);
  const bodies = await mockAssistant(page, [
    {
      kind: 'route',
      from: pilar,
      to: aljaferia,
      profile: 'carrito',
      overrides: {},
      route: route('ok', 'carrito'),
      explanation: 'Sal de la Plaza del Pilar hacia el sur y sigue por el Paseo de la Independencia.',
    },
  ]);
  await openAssistant(page);
  await page.keyboard.type('Del Pilar a la Aljafería con el carrito');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('list', { name: 'Conversación con el asistente' })).toContainText(
    'Sal de la Plaza del Pilar hacia el sur',
  );
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Sal de la Plaza del Pilar' })).toHaveCount(1);
  await expect(page.locator('.leaflet-overlay-pane path')).not.toHaveCount(0);
  expect(bodies[0]).toMatchObject({ message: 'Del Pilar a la Aljafería con el carrito', history: [] });

  // «Ver la ruta en el mapa» cierra el chat y lleva a «Tu ruta»; «Cambiar búsqueda», al formulario con su origen, destino y perfil.
  await page.getByRole('button', { name: 'Ver la ruta en el mapa' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Tu ruta' })).toBeFocused();
  await page.getByRole('button', { name: 'Cambiar búsqueda' }).click();
  await expect(page.getByRole('combobox', { name: 'Origen' })).toHaveValue(pilar.label);
  await expect(page.getByRole('combobox', { name: 'Destino' })).toHaveValue(aljaferia.label);
  await expect(page.getByRole('radio', { name: /Carrito/ })).toBeChecked();
});

test('el asistente pregunta y se puede responder', async ({ page }) => {
  await mockMapApi(page);
  const bodies = await mockAssistant(page, [
    { kind: 'question', text: '¿Desde dónde sales? Escribe una dirección o pulsa "Usar mi ubicación".' },
    { kind: 'question', text: '¿Vas en silla de ruedas, con carrito o a pie?' },
  ]);
  await openAssistant(page);
  await page.getByLabel('Escribe tu pregunta').fill('Quiero ir a la Aljafería');
  await page.getByRole('button', { name: 'Enviar' }).click();
  const chat = page.getByRole('list', { name: 'Conversación con el asistente' });
  await expect(chat).toContainText('¿Desde dónde sales?');
  await expect(page.getByLabel('Escribe tu pregunta')).toHaveValue('');
  await page.getByLabel('Escribe tu pregunta').fill('Desde el Pilar');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(chat).toContainText('¿Vas en silla de ruedas, con carrito o a pie?');
  expect(bodies[1]).toMatchObject({
    message: 'Desde el Pilar',
    history: [
      { role: 'user', text: 'Quiero ir a la Aljafería' },
      { role: 'assistant', text: '¿Desde dónde sales? Escribe una dirección o pulsa "Usar mi ubicación".' },
    ],
  });
});

test('axe sin violaciones serias en la ventana del asistente con una conversación', async ({ page }) => {
  await mockMapApi(page);
  await mockAssistant(page, [
    {
      kind: 'route',
      from: pilar,
      to: aljaferia,
      profile: 'silla-ruedas',
      overrides: {},
      route: route('ok'),
      explanation: null,
    },
  ]);
  await openAssistant(page);
  await page.getByLabel('Escribe tu pregunta').fill('Del Pilar a la Aljafería');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByRole('list', { name: 'Conversación con el asistente' })).toContainText(
    'No he podido redactar la explicación; estos son los pasos',
  );
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('la ventana del asistente se presenta, ofrece preguntas de ejemplo y Escape la cierra devolviendo el foco', async ({ page }) => {
  await mockMapApi(page);
  const bodies = await mockAssistant(page, [{ kind: 'question', text: '¿Desde dónde sales?' }]);
  await openAssistant(page);
  const dialog = page.getByRole('dialog', { name: 'Asistente de Zaragoza a Paso' });
  await expect(dialog).toContainText('Hola, soy el asistente de Zaragoza a Paso');
  await dialog.getByRole('button', { name: 'Al Parque Grande sin escaleras' }).click();
  await expect(dialog).toContainText('¿Desde dónde sales?');
  expect(bodies[0]).toMatchObject({ message: 'Al Parque Grande sin escaleras' });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Pregúntame' })).toBeFocused();
  // La conversación sigue ahí al volver.
  await page.keyboard.press('Enter');
  await expect(dialog).toContainText('¿Desde dónde sales?');
});
