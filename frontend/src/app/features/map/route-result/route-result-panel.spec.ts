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
  it('formatea 850 m / 1234 m como "850 m" / "1,2 km" y la duración en minutos', () => {
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(1234)).toBe('1,2 km');
    expect(formatDuration(20)).toBe('1 min');
    expect(formatDuration(720)).toBe('12 min');
    expect(formatDuration(3900)).toBe('1 h 5 min');
  });
});

describe('RouteResultPanel', () => {
  it('muestra el h2 "Tu ruta" enfocable con distancia y duración', () => {
    const el = render(base);
    const h2 = el.querySelector('h2')!;
    expect(h2.textContent).toContain('Tu ruta');
    expect(h2.getAttribute('tabindex')).toBe('-1');
    expect(el.textContent).toContain('958 m');
    expect(el.textContent).toContain('12 min');
  });

  it('status ok no muestra ninguna alerta', () => {
    expect(render(base).querySelector('[role="alert"]')).toBeNull();
  });

  it('status fallback muestra role=alert con el texto literal y cada warning', () => {
    const el = render({
      ...base,
      status: 'fallback',
      warnings: [
        { kind: 'steps', distanceM: 19, message: 'La ruta incluye escaleras (≈ 19 m).' },
        { kind: 'steep', distanceM: 201, message: 'La ruta tiene tramos con más pendiente de la que indicaste (≈ 201 m).' },
      ],
    });
    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain(
      'No hemos encontrado una ruta que cumpla tu perfil. Esta es la alternativa menos exigente; revisa estos problemas:',
    );
    expect([...alert.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
      'La ruta incluye escaleras (≈ 19 m).',
      'La ruta tiene tramos con más pendiente de la que indicaste (≈ 201 m).',
    ]);
  });

  it('lista los pasos en un <ol> y muestra el dataNotice y el % sin datos de superficie', () => {
    const el = render(base);
    const items = [...el.querySelectorAll('ol li')];
    expect(items).toHaveLength(2);
    expect(items[1]!.textContent).toContain('Gira a la derecha en Calle Coso');
    expect(items[1]!.textContent).toContain('838 m');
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
    expect(el.querySelector('.za-route-duration')?.textContent?.trim()).toBe('12 min');
    expect(el.querySelector('.za-route-distance')?.textContent).toContain('958 m');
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
