import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Marca las peticiones que ya tienen su propia animación de espera (no cuentan para la barra global). */
export const OWN_LOADER = new HttpContextToken<boolean>(() => false);

export const ownLoader = (): HttpContext => new HttpContext().set(OWN_LOADER, true);
