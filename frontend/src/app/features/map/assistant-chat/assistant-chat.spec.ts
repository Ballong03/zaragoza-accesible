import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AssistantApiService } from '../../../core/assistant/assistant-api.service';
import type { AssistantReply } from '../../../core/assistant/assistant.models';
import type { RouteResult } from '../../../core/routing/routing.models';
import { AssistantChat } from './assistant-chat';

const route: RouteResult = {
  status: 'ok',
  profile: 'carrito',
  distanceM: 1800,
  durationS: 1500,
  geometry: [[-0.87, 41.65], [-0.89, 41.65]],
  steps: [
    { instruction: 'Camina hacia el oeste por Plaza del Pilar', name: 'Plaza del Pilar', distanceM: 250, durationS: 200 },
    { instruction: 'Has llegado a tu destino', name: '', distanceM: 0, durationS: 0 },
  ],
  warnings: [],
  unknownSurfacePct: 0,
  nearbyReports: [],
  dataNotice: 'Ruta calculada…',
};
const routeReply = (explanation: string | null): AssistantReply => ({
  kind: 'route',
  from: { label: 'Plaza del Pilar', lon: -0.87, lat: 41.65 },
  to: { label: 'Aljafería', lon: -0.89, lat: 41.65 },
  profile: 'carrito',
  overrides: {},
  route,
  explanation,
});

function setup(ask: (body: unknown) => Promise<AssistantReply>) {
  const api = { ask: vi.fn(ask) };
  TestBed.configureTestingModule({
    imports: [AssistantChat],
    providers: [{ provide: AssistantApiService, useValue: api }],
  });
  return api;
}
async function settle(f: ReturnType<typeof TestBed.createComponent<AssistantChat>>) {
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
}
async function render(profileSlug = 'silla-ruedas') {
  const f = TestBed.createComponent(AssistantChat);
  f.componentRef.setInput('profileSlug', profileSlug);
  document.body.appendChild(f.nativeElement);
  await settle(f);
  const el = f.nativeElement as HTMLElement;
  const type = (text: string) => {
    const t = el.querySelector<HTMLTextAreaElement>('#pregunta')!;
    t.value = text;
    t.dispatchEvent(new Event('input'));
    f.detectChanges();
  };
  const button = (name: string) =>
    [...el.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === name);
  const send = async () => {
    button('Enviar')!.click();
    await settle(f);
  };
  return { f, el, type, send, button };
}

describe('AssistantChat', () => {
  afterEach(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w['SpeechRecognition'];
    delete w['speechSynthesis'];
    delete w['SpeechSynthesisUtterance'];
  });

  it('enviar añade el mensaje del usuario y la respuesta; la última respuesta está en aria-live', async () => {
    const api = setup(async () => ({ kind: 'question', text: '¿Vas a pie o en silla?' }));
    const { el, type, send } = await render('carrito');
    expect(el.querySelector('label[for="pregunta"]')?.textContent).toContain('Escribe tu pregunta');
    type('Quiero ir al Pilar');
    await send();
    expect(api.ask).toHaveBeenCalledWith({ message: 'Quiero ir al Pilar', history: [], profileSlug: 'carrito' });
    const items = [...el.querySelectorAll('ol[role="list"] > li')].map((li) => li.textContent!.trim());
    // El primero es la presentación del asistente.
    expect(items[0]).toContain('Hola, soy el asistente de Zaragoza a Paso');
    expect(items[1]).toContain('Quiero ir al Pilar');
    expect(items[2]).toContain('¿Vas a pie o en silla?');
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain('¿Vas a pie o en silla?');
    expect(el.querySelector<HTMLTextAreaElement>('#pregunta')!.value).toBe('');
  });

  it('aseos cercanos: lista con distancia, detalles y «Ver en el mapa» que emite el punto', async () => {
    setup(async () => ({
      kind: 'places',
      layer: 'aseos',
      layerName: 'aseos públicos',
      near: { label: 'Mercado Central', lon: -0.88, lat: 41.65 },
      places: [
        { title: 'Casa de los Morlanes', address: 'Plaza San Carlos, 4', lon: -0.879, lat: 41.654, distanceM: 230, details: 'Accesible' },
      ],
    }));
    const { el, f, type, send, button } = await render();
    const shown: unknown[] = [];
    f.componentInstance.showPlace.subscribe((p) => shown.push(p));
    type('¿Aseos cerca del Mercado Central?');
    await send();
    const last = [...el.querySelectorAll('ol[role="list"] > li')].at(-1)!;
    expect(last.textContent).toContain('Estos son los aseos públicos más cercanos a Mercado Central:');
    expect(last.textContent).toContain('Casa de los Morlanes');
    expect(last.textContent).toContain('a 230\u00a0m');
    expect(last.textContent).toContain('Plaza San Carlos, 4');
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain('Casa de los Morlanes, a 230');
    button('Ver en el mapa: Casa de los Morlanes')!.click();
    expect(shown).toEqual([{ lon: -0.879, lat: 41.654, title: 'Casa de los Morlanes' }]);
  });

  it('sin aseos cerca lo dice', async () => {
    setup(async () => ({
      kind: 'places',
      layer: 'aseos',
      layerName: 'aseos públicos',
      near: { label: 'tu ubicación', lon: -0.88, lat: 41.65 },
      places: [],
    }));
    const { el, type, send } = await render();
    type('aseos cerca de mí');
    await send();
    expect(el.textContent).toContain('No hay aseos públicos a menos de 2\u00a0km de tu ubicación');
  });

  it('sin conversación se presenta y ofrece cuatro preguntas de ejemplo que se envían al pulsarlas', async () => {
    const api = setup(async () => ({ kind: 'question', text: '¿Desde dónde sales?' }));
    const { el, f } = await render();
    const ejemplos = [...el.querySelectorAll<HTMLButtonElement>('[aria-label="Preguntas de ejemplo"] button')];
    expect(ejemplos.map((b) => b.textContent!.trim())).toEqual([
      'Del Pilar a la Aljafería con el carrito',
      'A la estación Delicias en silla de ruedas',
      'Al Parque Grande sin escaleras',
      '¿Hay aseos accesibles cerca del Mercado Central?',
    ]);
    ejemplos[2].click();
    await settle(f);
    expect(api.ask).toHaveBeenCalledWith(expect.objectContaining({ message: 'Al Parque Grande sin escaleras', history: [] }));
    expect(el.querySelector('[aria-label="Preguntas de ejemplo"]')).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('#pregunta'));
  });

  it('Enter envía y Mayús + Enter no', async () => {
    const api = setup(async () => ({ kind: 'question', text: 'Vale' }));
    const { el, f, type } = await render();
    type('Hola');
    const ta = el.querySelector<HTMLTextAreaElement>('#pregunta')!;
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
    await settle(f);
    expect(api.ask).not.toHaveBeenCalled();
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle(f);
    expect(api.ask).toHaveBeenCalledTimes(1);
  });

  it('una ruta lleva «Ver la ruta en el mapa», que avisa al mapa', async () => {
    setup(async () => ({ kind: 'route', from: { label: 'A', lon: 0, lat: 0 }, to: { label: 'B', lon: 1, lat: 1 }, profile: 'carrito', explanation: 'Ok', route: { distanceM: 1, durationS: 1, geometry: [], steps: [], warnings: [], nearbyReports: [], status: 'ok' } }) as never);
    const { f, type, send, button } = await render();
    const seen = vi.fn();
    f.componentInstance.viewRoute.subscribe(seen);
    type('ruta');
    await send();
    button('Ver la ruta en el mapa')!.click();
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ profile: 'carrito', from: { label: 'A', lon: 0, lat: 0 } }));
  });

  it('mientras piensa, el asistente muestra la burbuja de puntos con «El asistente está pensando…»', async () => {
    setup(() => new Promise(() => undefined));
    const { f, el, type, button } = await render();
    type('Quiero ir al Pilar');
    button('Enviar')!.click();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    f.detectChanges();
    const dots = el.querySelector('.za-typing');
    expect(dots).not.toBeNull();
    expect(dots!.closest('li')!.textContent).toContain('El asistente está pensando…');
    expect(el.querySelector('button[type="submit"] .za-spin')).not.toBeNull();
  });

  it('el segundo mensaje envía el historial de la conversación', async () => {
    const api = setup(async () => ({ kind: 'question', text: '¿Desde dónde sales?' }));
    const { type, send } = await render();
    type('A la Aljafería');
    await send();
    type('Desde el Pilar');
    await send();
    expect(api.ask.mock.calls[1]![0]).toMatchObject({
      message: 'Desde el Pilar',
      history: [
        { role: 'user', text: 'A la Aljafería' },
        { role: 'assistant', text: '¿Desde dónde sales?' },
      ],
    });
  });

  it('una ruta emite routeReady y muestra la explicación', async () => {
    setup(async () => routeReply('Sal del Pilar hacia el oeste.'));
    const { f, el, type, send } = await render();
    const emitted: unknown[] = [];
    f.componentInstance.routeReady.subscribe((e) => emitted.push(e));
    type('Del Pilar a la Aljafería');
    await send();
    const r = routeReply(null) as Extract<AssistantReply, { kind: 'route' }>;
    expect(emitted).toEqual([{ from: r.from, to: r.to, profile: 'carrito', route }]);
    expect(el.textContent).toContain('Sal del Pilar hacia el oeste.');
    expect(el.textContent).toContain('De Plaza del Pilar a Aljafería');
  });

  it('explanation null → «No he podido redactar la explicación; estos son los pasos»', async () => {
    setup(async () => routeReply(null));
    const { el, type, send } = await render();
    type('Del Pilar a la Aljafería');
    await send();
    expect(el.textContent).toContain('No he podido redactar la explicación; estos son los pasos');
    expect(el.textContent).toContain('Camina hacia el oeste por Plaza del Pilar');
  });

  it('503 → mensaje en role=alert y el texto escrito se conserva', async () => {
    setup(async () => {
      throw new HttpErrorResponse({ status: 503, error: { error: 'El asistente no está disponible ahora. Cierra esta ventana y busca la ruta con el formulario «¿A dónde vas?».' } });
    });
    const { el, type, send } = await render();
    type('Del Pilar a la Aljafería');
    await send();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('El asistente no está disponible ahora.');
    expect(el.querySelector<HTMLTextAreaElement>('#pregunta')!.value).toBe('Del Pilar a la Aljafería');
  });

  it('sin SpeechRecognition no aparece «Dictar»; sin speechSynthesis no aparece «Escuchar»', async () => {
    setup(async () => routeReply('Explicación'));
    const { type, send, button } = await render();
    expect(button('Dictar')).toBeUndefined();
    type('x');
    await send();
    expect(button('Escuchar')).toBeUndefined();
  });

  it('con speechSynthesis, «Escuchar» lee la explicación en es-ES y «Detener» la para', async () => {
    const spoken: { text: string; lang: string }[] = [];
    const synth = { speak: vi.fn((u: { text: string; lang: string }) => spoken.push(u)), cancel: vi.fn() };
    const w = window as unknown as Record<string, unknown>;
    w['speechSynthesis'] = synth;
    w['SpeechSynthesisUtterance'] = class {
      lang = '';
      constructor(public text: string) {}
    };
    setup(async () => routeReply('Sal del Pilar.'));
    const { f, type, send, button } = await render();
    type('x');
    await send();
    button('Escuchar')!.click();
    await settle(f);
    // Lee el título, los avisos (si los hay) y la explicación.
    expect(spoken).toEqual([
      expect.objectContaining({ text: 'De Plaza del Pilar a Aljafería. Sal del Pilar.', lang: 'es-ES' }),
    ]);
    button('Detener')!.click();
    expect(synth.cancel).toHaveBeenCalled();
  });

  /** SpeechRecognition simulado; devuelve las instancias creadas para disparar sus eventos. */
  function fakeRecognition() {
    const created: {
      onresult: ((e: unknown) => void) | null;
      onend: (() => void) | null;
      onerror: ((e: { error: string }) => void) | null;
      lang: string;
      interimResults: boolean;
      start: ReturnType<typeof vi.fn>;
    }[] = [];
    (window as unknown as Record<string, unknown>)['SpeechRecognition'] = class {
      lang = '';
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        created.push(this);
      }
    };
    return created;
  }
  const results = (...parts: [string, boolean][]) => ({
    results: parts.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })),
  });

  it('con SpeechRecognition, «Dictar» tiene aria-pressed, pide resultados parciales y el texto aparece mientras hablas', async () => {
    const created = fakeRecognition();
    setup(async () => ({ kind: 'question', text: '?' }));
    const { f, el, button } = await render();
    const dictar = button('Dictar')!;
    expect(dictar.getAttribute('aria-pressed')).toBe('false');
    dictar.click();
    await settle(f);
    expect(created[0]!.lang).toBe('es-ES');
    // En iPhone (WebKit) sin resultados parciales no llega ningún texto.
    expect(created[0]!.interimResults).toBe(true);
    expect(button('Dictar')!.getAttribute('aria-pressed')).toBe('true');
    created[0]!.onresult!(results(['Del Pilar a', false]));
    await settle(f);
    expect(el.querySelector<HTMLTextAreaElement>('#pregunta')!.value).toBe('Del Pilar a');
    created[0]!.onresult!(results(['Del Pilar a la Aljafería', true]));
    await settle(f);
    expect(el.querySelector<HTMLTextAreaElement>('#pregunta')!.value).toBe('Del Pilar a la Aljafería');
  });

  it('al terminar de hablar se envía la pregunta sola', async () => {
    const created = fakeRecognition();
    const api = setup(async () => ({ kind: 'question', text: '¿Vas en silla?' }));
    const { f, el, button } = await render();
    button('Dictar')!.click();
    await settle(f);
    created[0]!.onresult!(results(['Del Pilar', true], ['a la Aljafería', true]));
    created[0]!.onend!();
    await settle(f);
    expect(api.ask).toHaveBeenCalledWith(expect.objectContaining({ message: 'Del Pilar a la Aljafería' }));
    expect(button('Dictar')!.getAttribute('aria-pressed')).toBe('false');
    expect(el.querySelector('ol[role="list"]')!.textContent).toContain('¿Vas en silla?');
  });

  it('si se cierra la ventana mientras dictas, deja de escuchar y no envía (lo oído se queda escrito)', async () => {
    const created = fakeRecognition();
    const api = setup(async () => ({ kind: 'question', text: '?' }));
    const { f, el, button } = await render();
    button('Dictar')!.click();
    await settle(f);
    created[0]!.onresult!(results(['Al Pilar', true]));
    f.componentInstance.stopDictation();
    created[0]!.onend!();
    await settle(f);
    expect(api.ask).not.toHaveBeenCalled();
    expect(button('Dictar')!.getAttribute('aria-pressed')).toBe('false');
    expect(el.querySelector<HTMLTextAreaElement>('#pregunta')!.value).toBe('Al Pilar');
  });

  it('si el navegador no deja dictar, lo explica', async () => {
    const created = fakeRecognition();
    const api = setup(async () => ({ kind: 'question', text: '?' }));
    const { f, el, button } = await render();
    button('Dictar')!.click();
    await settle(f);
    created[0]!.onerror!({ error: 'not-allowed' });
    created[0]!.onend!();
    await settle(f);
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'El navegador no deja usar el micrófono para dictar. Revisa el permiso o escribe tu pregunta.',
    );
    expect(api.ask).not.toHaveBeenCalled();
    expect(button('Dictar')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('si no oye nada, lo dice y no envía', async () => {
    const created = fakeRecognition();
    const api = setup(async () => ({ kind: 'question', text: '?' }));
    const { f, el, button } = await render();
    button('Dictar')!.click();
    await settle(f);
    created[0]!.onend!();
    await settle(f);
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'No te he oído. Pulsa «Dictar» y habla, o escribe tu pregunta.',
    );
    expect(api.ask).not.toHaveBeenCalled();
  });

  it('«Usar mi ubicación» envía here', async () => {
    const geo = {
      getCurrentPosition: (ok: (p: { coords: { longitude: number; latitude: number } }) => void) =>
        ok({ coords: { longitude: -0.88, latitude: 41.65 } }),
    };
    Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
    const api = setup(async () => ({ kind: 'question', text: '?' }));
    const { f, type, send, button } = await render();
    button('Usar mi ubicación')!.click();
    await settle(f);
    type('Llévame a la Aljafería');
    await send();
    expect(api.ask.mock.calls[0]![0]).toMatchObject({ here: { lon: -0.88, lat: 41.65 } });
  });

  it('campo vacío no envía', async () => {
    const api = setup(async () => ({ kind: 'question', text: '?' }));
    const { type, send } = await render();
    type('   ');
    await send();
    expect(api.ask).not.toHaveBeenCalled();
  });

  it('una ruta alternativa muestra sus avisos sin depender de la IA (y los avisos cercanos)', async () => {
    const reply = routeReply(null) as Extract<AssistantReply, { kind: 'route' }>;
    reply.route = {
      ...route,
      status: 'fallback',
      warnings: [{ kind: 'steps', distanceM: 19, message: 'La ruta incluye escaleras (≈ 19 m).' }],
      nearbyReports: [
        { id: 'n1', lon: 0, lat: 0, description: 'Valla en el Coso', status: 'aceptado', hasPhoto: false, expectedEndDate: null, createdAt: '2026-11-24T10:00:00Z', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true } },
      ],
    };
    setup(async () => ({ ...reply, explanation: 'Todo perfecto, ruta sin obstáculos.' }));
    const { el, type, send } = await render();
    type('x');
    await send();
    const bubble = el.querySelector('ol[role="list"] > li:last-child')!;
    expect(bubble.textContent).toContain('Ruta alternativa: no hay una ruta que cumpla todo tu perfil.');
    expect(bubble.textContent).toContain('La ruta incluye escaleras (≈ 19 m).');
    expect(bubble.textContent).toContain('Obras: Valla en el Coso');
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain('La ruta incluye escaleras');
  });

  it('dos respuestas iguales seguidas se vuelven a anunciar (nodo nuevo en la región aria-live)', async () => {
    setup(async () => ({ kind: 'question', text: '¿A dónde quieres ir?' }));
    const { el, type, send } = await render();
    type('hola');
    await send();
    const first = el.querySelector('[aria-live="polite"] p')!;
    expect(first.textContent).toContain('¿A dónde quieres ir?');
    type('hola otra vez');
    await send();
    const second = el.querySelector('[aria-live="polite"] p')!;
    expect(second.textContent).toContain('¿A dónde quieres ir?');
    expect(second).not.toBe(first);
  });

  it('sin explicación, se anuncia el aviso y los pasos, no solo el título', async () => {
    setup(async () => routeReply(null));
    const { el, type, send } = await render();
    type('x');
    await send();
    const live = el.querySelector('[aria-live="polite"]')!.textContent!;
    expect(live).toContain('No he podido redactar la explicación; estos son los pasos');
    expect(live).toContain('Camina hacia el oeste por Plaza del Pilar');
  });

  it('una ruta con officialWorksOnRoute muestra la alerta y la anuncia', async () => {
    const reply = routeReply('Sal del Pilar.') as Extract<AssistantReply, { kind: 'route' }>;
    reply.route = { ...route, officialWorksOnRoute: [{ title: 'ALFONSO I', address: 'ALFONSO I, 10', tramo: null }] };
    setup(async () => reply);
    const { el, type, send } = await render();
    type('x');
    await send();
    const text = 'No hay una ruta adaptada a tu perfil que evite todas las obras. Vas a tener que pasar por una calle en obras: ALFONSO I, 10.';
    expect(el.querySelector('ol[role="list"] [role="alert"]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(text);
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain(text);
  });
});
