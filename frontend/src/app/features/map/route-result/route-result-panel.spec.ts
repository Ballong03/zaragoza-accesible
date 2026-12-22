import { TestBed } from '@angular/core/testing';
import type { RouteResult } from '../../../core/routing/routing.models';
import { formatDistance, formatDuration } from './route-format';
import { RouteResultPanel } from './route-result-panel';

const base: RouteResult = {
  status: 'ok',
  profile: 'silla-ruedas',
  distanceM: 958,
  durationS: 720,
  geometry: [],
  steps: [
    { instruction: 'Camina hacia el sur en Plaza de España', name: 'Plaza de España', distanceM: 120, durationS: 90 },
    { instruction: 'Gira a la derecha en Calle Coso', name: 'Calle Coso', distanceM: 838, durationS: 630 },
  ],
  warnings: [],
  unknownSurfacePct: 20,
  nearbyReports: [],
  dataNotice:
    'Ruta calculada con datos de OpenStreetMap y avisos de la comunidad. Algunos tramos pueden no tener información de accesibilidad completa.',
};

function render(result: RouteResult) {
  const f = TestBed.createComponent(RouteResultPanel);
  f.componentRef.setInput('result', result);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('formato', () => {
  it('formatea 850\u00a0m / 1234\u00a0m como "850\u00a0m" / "1,2\u00a0km" y la duración en minutos', () => {
    expect(formatDistance(850)).toBe('850\u00a0m');
    expect(formatDistance(1234)).toBe('1,2\u00a0km');
    expect(formatDuration(20)).toBe('1\u00a0min');
    expect(formatDuration(720)).toBe('12\u00a0min');
    expect(formatDuration(3900)).toBe('1\u00a0h 5\u00a0min');
  });
});

describe('RouteResultPanel', () => {
  it('muestra el h2 "Tu ruta" enfocable con distancia y duración', () => {
    const el = render(base);
    const h2 = el.querySelector('h2')!;
    expect(h2.textContent).toContain('Tu ruta');
    expect(h2.getAttribute('tabindex')).toBe('-1');
    expect(el.textContent).toContain('958\u00a0m');
    expect(el.textContent).toContain('12\u00a0min');
  });

  it('status ok no muestra ninguna alerta', () => {
    expect(render(base).querySelector('[role="alert"]')).toBeNull();
  });

  it('status fallback muestra role=alert con el texto literal y cada warning', () => {
    const el = render({
      ...base,
      status: 'fallback',
      warnings: [
        { kind: 'steps', distanceM: 19, message: 'La ruta incluye escaleras (≈ 19\u00a0m).' },
        { kind: 'steep', distanceM: 201, message: 'La ruta tiene tramos con más pendiente de la que indicaste (≈ 201\u00a0m).' },
      ],
    });
    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain(
      'No hemos encontrado una ruta que cumpla tu perfil. Esta es la alternativa menos exigente; revisa estos problemas:',
    );
    expect([...alert.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
      'La ruta incluye escaleras (≈ 19\u00a0m).',
      'La ruta tiene tramos con más pendiente de la que indicaste (≈ 201\u00a0m).',
    ]);
  });

  it('lista los pasos en un <ol> y muestra el dataNotice y el % sin datos de superficie', () => {
    const el = render(base);
    const items = [...el.querySelectorAll('ol li')];
    expect(items).toHaveLength(2);
    expect(items[1]!.textContent).toContain('Gira a la derecha en Calle Coso');
    expect(items[1]!.textContent).toContain('838\u00a0m');
    expect(el.textContent).toContain(base.dataNotice);
    expect(el.textContent).toContain('Un 20 % del recorrido no tiene datos de superficie.');
    expect(render({ ...base, unknownSurfacePct: 0 }).textContent).not.toContain('datos de superficie');
  });

  it('una alternativa sin avisos no deja una lista vacía', () => {
    const el = render({ ...base, status: 'fallback', warnings: [] });
    expect(el.querySelector('[role="alert"] ul')).toBeNull();
  });

  it('lista "Avisos en tu ruta" cuando nearbyReports no está vacío', () => {
    const el = render({
      ...base,
      nearbyReports: [
        { id: '1', lon: 0, lat: 0, description: 'Semáforo sonoro sin sonido', status: 'aceptado', hasPhoto: false, expectedEndDate: null, createdAt: '2026-11-24T10:00:00Z', type: { slug: 'semaforo-sonoro', name: 'Semáforo sonoro averiado', icon: '🔇', blocksPath: false } },
      ],
    });
    expect(el.textContent).toContain('Hay 1 aviso cerca de tu ruta.');
    expect(el.querySelector('h3#avisos-en-ruta')?.textContent).toContain('Avisos en tu ruta');
    expect(el.textContent).toContain('Semáforo sonoro sin sonido');
    expect(render(base).textContent).not.toContain('Avisos en tu ruta');
  });

  it('muestra la duración destacada en .za-route-duration y la distancia al lado', () => {
    const el = render(base);
    expect(el.querySelector('.za-route-duration')?.textContent?.trim()).toBe('12\u00a0min');
    expect(el.querySelector('.za-route-distance')?.textContent).toContain('958\u00a0m');
  });

  it('el número de avisos cerca va en una .za-pill--ladrillo sin emoticonos', () => {
    const el = render({
      ...base,
      nearbyReports: [
        { id: '1', lon: 0, lat: 0, description: 'Zanja', status: 'aceptado', hasPhoto: false, expectedEndDate: null, createdAt: '2026-11-24T10:00:00Z', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true } },
      ],
    });
    const pill = el.querySelector('.za-pill--ladrillo')!;
    expect(pill.textContent).toContain('Hay 1 aviso cerca de tu ruta.');
    expect(pill.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    // La lista de avisos sí conserva el emoticono del tipo.
    expect(el.querySelector('ul[aria-labelledby="avisos-en-ruta"]')?.textContent).toContain('🚧');
  });

  it('el % sin datos de superficie va en una .za-pill--neutro', () => {
    expect(render(base).querySelector('.za-pill--neutro')?.textContent).toContain('Un 20 % del recorrido no tiene datos de superficie.');
  });

  it('las listas sin viñetas conservan su semántica (role=list) para VoiceOver', () => {
    const el = render({
      ...base,
      nearbyReports: [
        { id: '1', lon: 0, lat: 0, description: 'Zanja', status: 'aceptado', hasPhoto: false, expectedEndDate: null, createdAt: '2026-11-24T10:00:00Z', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true } },
      ],
    });
    expect(el.querySelector('ol')?.getAttribute('role')).toBe('list');
    expect(el.querySelector('ul[aria-labelledby="avisos-en-ruta"]')?.getAttribute('role')).toBe('list');
  });

  it('con officialWorksOnRoute muestra role=alert con el texto exacto', () => {
    const el = render({
      ...base,
      officialWorksOnRoute: [
        { title: 'CALLE ALFONSO I', address: 'ALFONSO I, 10', tramo: 'Entre Coso y Pilar' },
        { title: 'CONDE ARANDA', address: null, tramo: null },
      ],
    });
    const alert = el.querySelector('.za-works-alert[role="alert"]')!;
    expect(alert.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'No hay una ruta adaptada a tu perfil que evite todas las obras. Vas a tener que pasar por una calle en obras: ALFONSO I, 10 (Entre Coso y Pilar); CONDE ARANDA.',
    );
  });

  it('sin obras en la ruta no hay alerta', () => {
    expect(render(base).querySelector('.za-works-alert')).toBeNull();
    expect(render({ ...base, officialWorksOnRoute: [] }).querySelector('.za-works-alert')).toBeNull();
  });
});

describe('RouteResultPanel · vista «Tu ruta»', () => {
  const withStairs: RouteResult = {
    ...base,
    steps: [
      { ...base.steps[0]!, type: 11, at: [-0.88, 41.65] },
      { ...base.steps[1]!, type: 1, at: [-0.881, 41.651] },
      { instruction: 'Llegas a tu destino', name: '-', distanceM: 0, durationS: 0, type: 10, at: [-0.882, 41.652] },
    ],
    stairs: [{ at: [-0.8805, 41.6505], distanceM: 6, stepIndex: 1 }],
  };

  function renderFull(result: RouteResult) {
    const f = TestBed.createComponent(RouteResultPanel);
    f.componentRef.setInput('result', result);
    f.componentRef.setInput('fromLabel', 'Plaza de España');
    f.componentRef.setInput('toLabel', 'Plaza Aragón');
    f.componentRef.setInput('profileName', 'Silla de ruedas');
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it('«← Cambiar búsqueda» avisa al padre', () => {
    const { f, el } = renderFull(base);
    let back = 0;
    f.componentInstance.back.subscribe(() => back++);
    const btn = [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Cambiar búsqueda'))!;
    expect(btn.type).toBe('button');
    btn.click();
    expect(back).toBe(1);
  });

  it('dice de dónde a dónde y que el tiempo es a tu ritmo con el perfil', () => {
    const { el } = renderFull(base);
    const txt = el.textContent!.replace(/\s+/g, ' ');
    expect(txt).toContain('De Plaza de España a Plaza Aragón');
    expect(txt).toContain('a tu ritmo (Silla de ruedas)');
    expect(txt).not.toContain('a pie');
  });

  it('«Ojo en el camino» sitúa las escaleras en su paso y «Ver en el mapa» manda su punto', () => {
    const { f, el } = renderFull(withStairs);
    const seen: [number, number][] = [];
    f.componentInstance.showOnMap.subscribe((p) => seen.push(p));
    expect(el.querySelector('h3#ojo-en-el-camino')?.textContent).toContain('Ojo en el camino');
    const item = el.querySelector('[aria-labelledby="ojo-en-el-camino"] li')!;
    expect(item.textContent!.replace(/\s+/g, ' ')).toContain('Escaleras en el paso 2 (≈ 6 m)');
    const ver = item.querySelector('button')!;
    expect(ver.getAttribute('aria-label')).toBe('Ver en el mapa las escaleras del paso 2');
    ver.click();
    expect(seen).toEqual([[-0.8805, 41.6505]]);
    // El paso 2 lleva la marca de escaleras; el 1 no.
    const steps = el.querySelectorAll('ol.za-route-list--steps > li');
    expect(steps[1]!.textContent).toContain('Escaleras');
    expect(steps[0]!.textContent).not.toContain('Escaleras');
  });

  it('cada paso lleva una flecha (oculta al lector) según la maniobra', () => {
    const { el } = renderFull(withStairs);
    const icons = [...el.querySelectorAll('ol.za-route-list--steps > li svg.za-turn')];
    expect(icons).toHaveLength(3);
    expect(icons.every((i) => i.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(icons.map((i) => i.getAttribute('data-turn'))).toEqual(['depart', 'right', 'arrive']);
  });

  it('sin escaleras no hay «Ojo en el camino»', () => {
    expect(renderFull(base).el.querySelector('#ojo-en-el-camino')).toBeNull();
  });
});
