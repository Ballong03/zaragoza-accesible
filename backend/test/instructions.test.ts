import { describe, expect, it } from 'vitest';
import { mergeShortSteps, tuteo } from '../src/modules/routing/instructions.js';

describe('tuteo', () => {
  it('pasa a tú las plantillas de ORS', () => {
    expect(tuteo('Gire a la izquierda a Calle de San Diego')).toBe(
      'Gira a la izquierda a Calle de San Diego',
    );
    expect(tuteo('Gire ligeramente a la derecha')).toBe('Gira ligeramente a la derecha');
    expect(tuteo('Continúe recto en Paseo de Sagasta')).toBe('Sigue recto en Paseo de Sagasta');
    expect(tuteo('Llegar a su destino, a la izquierda')).toBe(
      'Llegas a tu destino, a la izquierda',
    );
    expect(tuteo('Llegar a Calle de San Ignacio de Loyola, a la izquierda')).toBe(
      'Llegas a Calle de San Ignacio de Loyola, a la izquierda',
    );
    expect(tuteo('Entre en la rotonda y tome la 2ª salida')).toBe(
      'Entra en la rotonda y toma la 2ª salida',
    );
    expect(tuteo('Mantenga a la izquierda')).toBe('Mantente a la izquierda');
    expect(tuteo('Continúe a Calle Alfonso I')).toBe('Sigue por Calle Alfonso I');
    // Lo que ya va de tú no cambia.
    expect(tuteo('Camina hacia el oeste en Paseo de Echegaray y Caballero')).toBe(
      'Camina hacia el oeste en Paseo de Echegaray y Caballero',
    );
  });
});

const st = (instruction: string, distanceM: number, type = 0) => ({
  instruction,
  distanceM,
  durationS: distanceM,
  type,
});

describe('mergeShortSteps', () => {
  it('junta un paso de menos de 15 m con el siguiente sin perder el giro y reindexa', () => {
    const { steps, indexOf } = mergeShortSteps([
      st('Camina hacia el oeste', 14, 11),
      st('Gira a la izquierda', 12, 0),
      st('Gira a la derecha a Paseo X', 178, 1),
      st('Llegas a tu destino', 0, 10),
    ]);
    expect(steps.map((s) => [s.instruction, s.distanceM, s.type])).toEqual([
      ['Camina hacia el oeste', 14, 11],
      ['Gira a la izquierda y enseguida gira a la derecha a Paseo X', 190, 0],
      ['Llegas a tu destino', 0, 10],
    ]);
    expect(indexOf).toEqual([0, 1, 1, 2]);
  });

  it('si el corto era «recto», el paso juntado lleva la flecha del giro que sigue', () => {
    const { steps } = mergeShortSteps([
      st('Camina hacia el norte', 40, 11),
      st('Sigue recto', 5, 6),
      st('Gira a la derecha', 100, 1),
      st('Llegas a tu destino', 0, 10),
    ]);
    expect(steps[1]).toMatchObject({
      instruction: 'Sigue recto y enseguida gira a la derecha',
      type: 1,
    });
  });

  it('varios cortos seguidos se encadenan; el último corto antes de la llegada no se junta con ella', () => {
    const { steps } = mergeShortSteps([
      st('A', 5),
      st('B', 5),
      st('C', 30),
      st('D', 3),
      st('Llegas a tu destino', 0, 10),
    ]);
    expect(steps.map((s) => s.instruction)).toEqual([
      'A y enseguida b y enseguida c',
      'D',
      'Llegas a tu destino',
    ]);
  });
});
