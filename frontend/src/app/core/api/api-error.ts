import { HttpErrorResponse } from '@angular/common/http';

/** Convierte un error HTTP en un mensaje para la persona usuaria. */
export function apiErrorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return 'No se puede conectar con el servidor. Inténtalo de nuevo en unos minutos.';
    }
    const msg = (err.error as { error?: unknown } | null)?.error;
    if (typeof msg === 'string') return msg;
  }
  return 'Ha ocurrido un error inesperado. Inténtalo de nuevo.';
}
