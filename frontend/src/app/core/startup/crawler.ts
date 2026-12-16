import { InjectionToken } from '@angular/core';

/** Robots de buscadores (Googlebot, la herramienta de inspección de Search Console, Bingbot…). */
const CRAWLER_UA =
  /googlebot|google-inspectiontool|bingbot|duckduckbot|applebot|yandexbot|baiduspider|slurp|bot\/|crawler|spider/i;

export const isCrawler = (userAgent: string): boolean => CRAWLER_UA.test(userAgent);

/**
 * `true` si quien carga la página es un robot de buscador. Los robots no esperan a que despierte
 * el servidor gratuito: para ellos no se muestran la pantalla de arranque ni los avisos de servidor
 * caído, y ven el mapa y el formulario como cualquier visitante con el servidor ya despierto.
 */
export const IS_CRAWLER = new InjectionToken<boolean>('IS_CRAWLER', {
  providedIn: 'root',
  factory: () => typeof navigator !== 'undefined' && isCrawler(navigator.userAgent ?? ''),
});
