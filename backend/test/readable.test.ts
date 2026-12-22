import { describe, expect, it } from 'vitest';
import { readable, streetAndNumber, worksAddress } from '../src/modules/official/readable.js';

describe('textos del Ayuntamiento en lenguaje normal', () => {
  it('mayúsculas a tipo título, con partículas en minúscula y siglas sin vocales intactas', () => {
    expect(readable('CALLE JERÓNIMO CÁNCER')).toBe('Calle Jerónimo Cáncer');
    expect(readable('PASEO DE LA RIBERA')).toBe('Paseo de la Ribera');
    expect(readable('ESTACIONAMIENTO CDM SIGLO XXI (AVENIDA JOSÉ ATARES)')).toBe(
      'Estacionamiento CDM Siglo XXI (Avenida José Atares)',
    );
    expect(readable('Bar La Flor de la Sierra')).toBe('Bar La Flor de la Sierra');
  });

  it('desarrolla abreviaturas', () => {
    expect(readable('C/ Santiago, 25')).toBe('Calle Santiago, 25');
    expect(readable('Pza. del Pilar , 18')).toBe('Plaza del Pilar, 18');
    expect(readable('Avda. Puerta Sancho, 30')).toBe('Avenida Puerta Sancho, 30');
    expect(readable('Pº Fernando El Católico, 5')).toBe('Paseo Fernando El Católico, 5');
    expect(readable('AV. DE VALENCIA')).toBe('Avenida de Valencia');
    expect(readable('DR. BLANCO CORDERO')).toBe('Doctor Blanco Cordero');
    expect(readable('C/Ciudadano Kane, 7')).toBe('Calle Ciudadano Kane, 7');
  });

  it('plazas PMR: calle y número, sin «null»', () => {
    expect(streetAndNumber('ALBERTO CASAÑAL SHAKERY', '17')).toBe('Alberto Casañal Shakery, 17');
    expect(streetAndNumber('ALHAMA DE ARAGÓN', 'null')).toBe('Alhama de Aragón');
    expect(streetAndNumber('CAMINO DE LAS TORRES', 's/n')).toBe('Camino de las Torres, s/n');
  });

  it('obras: el título bien escrito con el número de la calle (que viene del revés)', () => {
    expect(worksAddress('CALLE JERÓNIMO CÁNCER', 'CANCER JERONIMO, 8')).toBe(
      'Calle Jerónimo Cáncer, 8',
    );
    expect(worksAddress('AV. DE VALENCIA', 'VALENCIA AVENIDA DE, 9')).toBe(
      'Avenida de Valencia, 9',
    );
    expect(worksAddress('CALLE ALBARDÍN', 'EMPRESARIUM PG.IND., 0')).toBe('Calle Albardín');
    expect(worksAddress('CALLE MAYOR, 12', 'MAYOR, 12')).toBe('Calle Mayor, 12');
    expect(worksAddress('CALLE MAYOR', 'MAYOR, 12 AL 20')).toBe('Calle Mayor, 12 al 20');
    expect(readable('ALHAMA NULL')).toBe('Alhama');
  });
});
