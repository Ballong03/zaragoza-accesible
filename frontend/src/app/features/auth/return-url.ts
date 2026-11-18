/** Solo permite volver a rutas internas (evita redirecciones abiertas como //evil.com). */
export function safeReturnUrl(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}
