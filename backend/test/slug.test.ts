import { describe, expect, it } from 'vitest';
import { slugify } from '../src/modules/common/slug.js';

describe('slugify', () => {
  it('quita tildes, espacios y símbolos; vacío → "tipo"', () => {
    expect(slugify('Árbol caído en la acera')).toBe('arbol-caido-en-la-acera');
    expect(slugify('  Ascensor   ¡averiado!  ')).toBe('ascensor-averiado');
    expect(slugify('Señal Ñ')).toBe('senal-n');
    expect(slugify('🚧🚧')).toBe('tipo');
  });
});
