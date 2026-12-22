import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';
export const THEME_KEY = 'za_tema';

function saved(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'dark' || t === 'light' ? t : null;
  } catch {
    return null;
  }
}

function system(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Modo claro u oscuro. Empieza con lo que elegiste (guardado en este navegador) o, si no, con lo que pide el sistema.
 * `public/tema.js` hace lo mismo antes de pintar, para que no destelle.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  readonly theme = signal<Theme>(saved() ?? system());

  constructor() {
    effect(() => this.doc.documentElement.setAttribute('data-bs-theme', this.theme()));
    // Mientras no elijas, sigue al sistema también si cambia con la página abierta.
    if (typeof matchMedia === 'function') {
      matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
        if (!saved()) this.theme.set(e.matches ? 'dark' : 'light');
      });
    }
  }

  toggle(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* almacenamiento no disponible: vale para esta visita */
    }
  }
}
