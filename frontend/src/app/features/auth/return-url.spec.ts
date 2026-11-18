import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('acepta rutas internas', () => expect(safeReturnUrl('/cuenta')).toBe('/cuenta'));
  it('rechaza URLs externas y protocol-relative', () => {
    expect(safeReturnUrl('https://evil.com')).toBe('/');
    expect(safeReturnUrl('//evil.com')).toBe('/');
    expect(safeReturnUrl(null)).toBe('/');
  });
});
