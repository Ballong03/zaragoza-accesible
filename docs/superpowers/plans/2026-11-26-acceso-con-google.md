# Acceso con Google Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Registrarse y entrar con la cuenta de Google. Las cuentas con el mismo email se unen y se borra su contraseña anterior.

**Architecture:**
- **Back:**
  - `POST /api/auth/google` verifica el ID token con `google-auth-library`, detrás de una interfaz `GoogleVerifier` que se puede sustituir;
  - busca por `google_sub`, luego por email (une y borra la contraseña), y si no encuentra nada crea la cuenta;
  - devuelve la sesión de siempre.
- **Web:**
  - componente `app-google-button` con Google Identity Services;
  - `AuthService.loginWithGoogle`;
  - CSP ampliada.

**Tech Stack:** Express 5 + TS + Drizzle, `google-auth-library` (nueva), Angular 22, Vitest y Playwright.

**Spec:** `docs/superpowers/specs/2026-11-26-acceso-con-google-design.md`.

## Global Constraints

- **Migración:**
  - `users.password_hash` pasa a admitir nulo;
  - `users.google_sub text UNIQUE NULL`;
  - `CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL)`.
- **`GOOGLE_CLIENT_ID`** es opcional. Sin ella:
  - el servidor responde 503 «El acceso con Google no está disponible ahora.»;
  - la web no muestra el botón.
- **Errores (literales):**
  - token inválido → 401 «No se ha podido verificar tu cuenta de Google.»;
  - `email_verified` falso → 401 «Tu cuenta de Google no tiene el email verificado.»;
  - email unido a otro `sub` → 409 «Este email ya está unido a otra cuenta de Google.»;
  - cuenta bloqueada → 403 `BLOCKED_MESSAGE` («Tu cuenta está bloqueada»).
- **Unir:** `UPDATE users SET google_sub = $sub, password_hash = NULL WHERE id = …`. El email no se actualiza al entrar por `sub`.
- **Crear:**
  - nombre = el de Google recortado a 80 caracteres, o la parte del email antes de la @;
  - email normalizado (minúsculas y sin espacios);
  - rol `user`;
  - código 201. Si la cuenta ya existía, 200.
- **Login con contraseña** de una cuenta sin `password_hash` → 401 «Email o contraseña incorrectos».
- **`PublicUser.loginMethods: ('password' | 'google')[]`**, en todas las respuestas que devuelven usuario.
- **Limitador:** `/api/auth/google` va con el mismo `authLimiter`.
- **Web:**
  - `environment.googleClientId` (vacío en desarrollo y tests);
  - script `https://accounts.google.com/gsi/client`, cargado una vez;
  - botón con `text: 'continue_with'`, `locale: 'es'`, `theme: 'outline'`, `size: 'large'`;
  - separador «o» entre el formulario y el botón;
  - en el registro, el texto «Al continuar con Google se crea tu cuenta con tu nombre y tu email de Google»;
  - si el script no carga, `role="alert"` con «No se ha podido cargar el botón de Google.».
- **«Mi cuenta»:** «Inicias sesión con: email y contraseña» o «Inicias sesión con: Google».
- **CSP:** se añade `https://accounts.google.com` a `script-src`, `style-src`, `frame-src` y `connect-src`.
- **Solo se guardan `sub`, email y nombre.** El token no se registra nunca.

## Review Focus

1. **Cuenta con contraseña registrada por otra persona con mi email:** al entrar yo con Google, la contraseña deja de funcionar.
   - Prueba en la tarea 1.
2. **Token de Google emitido para otra app (otra audiencia) o caducado:** 401 sin crear nada.
   - Prueba en la tarea 1, con el verificador falso lanzando el error.
3. **Dos peticiones simultáneas de la misma cuenta nueva:** una sola cuenta creada y las dos responden con sesión.
   - Prueba en la tarea 1.
4. **El usuario cierra el desplegable de Google sin elegir cuenta:** no pasa nada y no hay error.
   - Prueba en la tarea 2.
5. **`returnUrl` tras entrar con Google:** vuelve a la página que pedía login, por ejemplo `/avisar`.
   - Prueba en la tarea 2.

---

### Task 1: Servidor — `POST /api/auth/google`, unión de cuentas y `loginMethods`

**Files:**
- Modify:
  - `backend/src/db/schema.ts`, con migración generada más el `CHECK` añadido;
  - `backend/src/config.ts` (`googleClientId?: string`);
  - `backend/src/modules/auth/auth.service.ts` (`loginWithGoogle`, `toPublicUser` con `loginMethods`, `login` con hash nulo);
  - `auth/password.ts` (`verifyPassword(pw, null)` → false);
  - `auth/auth.routes.ts`;
  - `backend/src/app.ts` (`AppDeps.google?: GoogleVerifier` y el limitador);
  - `backend/test/helpers/test-app.ts`.
- Create:
  - `backend/src/modules/auth/google-verifier.ts`;
  - `backend/test/auth-google.test.ts`;
  - `backend/test/helpers/fake-google.ts`.
- Modify: `README.md`, con la variable `GOOGLE_CLIENT_ID` y la privacidad de Google.

**Interfaces:**
- Produces:

```ts
export interface GoogleIdentity { sub: string; email: string; emailVerified: boolean; name: string | null }
export interface GoogleVerifier { verify(credential: string): Promise<GoogleIdentity> } // lanza si no es válido
export function createGoogleVerifier(clientId: string | undefined): GoogleVerifier | null; // null sin clientId
export async function loginWithGoogle(db: Db, google: GoogleVerifier | null, credential: string, secret: string): Promise<AuthResult & { created: boolean }>;
// test/helpers/fake-google.ts
export function fakeGoogle(map: Record<string, GoogleIdentity | Error>): GoogleVerifier;
```

- `POST /api/auth/google` con el cuerpo `{ credential: string }` (1 a 4096 caracteres; si no, 400) responde `{ token, user }`.

- [ ] **Step 1: Pruebas (fallan)** en `auth-google.test.ts`:
  - `'crea la cuenta con nombre y email de Google, sin contraseña, y responde 201 con sesión'`;
  - `'si no trae nombre usa la parte del email antes de la @; recorta a 80'`;
  - `'con un sub ya conocido entra (200) aunque Google traiga otro email, y no cambia el email guardado'`;
  - `'une con una cuenta de contraseña del mismo email: guarda el sub, borra la contraseña y el login con contraseña ya da 401'`;
  - `'email ya unido a otra cuenta de Google → 409 y no cambia nada'`;
  - `'email no verificado → 401 y no crea nada'`;
  - `'token inválido, de otra app o caducado → 401 y no crea nada'`;
  - `'cuenta bloqueada → 403'`;
  - `'sin GOOGLE_CLIENT_ID → 503'`;
  - `'credential vacío o enorme → 400'`;
  - `'dos peticiones a la vez para la misma cuenta nueva crean una sola cuenta'`;
  - `'GET /api/auth/me y login devuelven loginMethods'`: `['password']`, `['google']`;
  - `'el email de Google se normaliza (mayúsculas y espacios)'`.
  - Además, `createGoogleVerifier(undefined)` devuelve null, y con `clientId` llama a `verifyIdToken` con `audience: clientId`. Esto se prueba con un `OAuth2Client` simulado mediante inyección o `vi.mock`.
- [ ] **Step 2: Ver que fallan.** `cd backend && npx vitest run test/auth-google.test.ts`
- [ ] **Step 3: Implementar.**
  - `npm i google-auth-library`.
  - La carrera de dos peticiones: si el insert choca con la restricción única, se repite la búsqueda por `sub` o email una vez.
- [ ] **Step 4: `npm test` y `npm run lint` en verde.**
- [ ] **Step 5: Commit** — `feat(auth): registro e inicio de sesión con Google`

---

### Task 2: Web — botón «Continuar con Google»

**Files:**
- Modify:
  - `frontend/src/environments/environment.ts` y `environment.development.ts` (`googleClientId`);
  - `core/auth/auth.service.ts` (`loginWithGoogle(credential)`) y `auth.models.ts` (`loginMethods?`);
  - `features/auth/login/*` y `features/auth/register/*` (+ specs);
  - `features/account/account.page.ts` (+ spec);
  - `frontend/vercel.json` (CSP).
- Create:
  - `frontend/src/app/shared/google-button/google-button.ts` (+ spec);
  - `frontend/src/app/core/auth/google-script.ts`, que carga el script una vez y es fácil de simular;
  - `frontend/e2e/google.spec.ts`.

**Interfaces:**
- Consumes: `POST /api/auth/google` (tarea 1).
- Produces:

```ts
// google-script.ts
export function loadGoogleIdentity(): Promise<GoogleAccountsId>;  // resuelve window.google.accounts.id
// GoogleButton (app-google-button)
readonly returnUrl = input<string>('/cuenta');
// AuthService
loginWithGoogle(credential: string): Promise<PublicUser>;
```

- [ ] **Step 1: Pruebas (fallan)**:
  - `google-button.spec.ts`, con `loadGoogleIdentity` simulado:
    - `'sin googleClientId no pinta nada'`;
    - `'inicializa con el client_id y pinta el botón con continue_with, es, outline, large'`;
    - `'al recibir el credential llama a loginWithGoogle y navega al returnUrl'`;
    - `'un error del servidor se muestra en role=alert'`;
    - `'si el script no carga, role=alert «No se ha podido cargar el botón de Google.»'`;
    - `'si el usuario cierra Google sin elegir cuenta no pasa nada'`, sin callback y sin alerta.
  - `login.page.spec.ts` y `register.page.spec.ts`:
    - `'muestra el separador «o» y app-google-button con el returnUrl'`;
    - en el registro también aparece el texto de las Global Constraints.
  - `account.page.spec.ts`: `'muestra «Inicias sesión con: Google» según loginMethods'`.
  - e2e `google.spec.ts`:
    - `addInitScript` define un `window.google.accounts.id` falso;
    - `renderButton` pinta un botón y, al pulsarlo, llama al callback con `{ credential: 'fake' }`;
    - se bloquea el script real con `page.route` y se simula `/api/auth/google`;
    - `'desde /login?returnUrl=/avisar se entra con Google y se llega a /avisar'`;
    - `'axe sin violaciones serias en /login y /registro con el botón'`.
  - Ruling permitido: si `googleClientId` vacío impide la e2e, la configuración de e2e (`environment.development.ts`) usa un id ficticio `e2e.apps.googleusercontent.com`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar**, más la CSP en `vercel.json`.
- [ ] **Step 4:** Ejecutar unitarias, lint, e2e completos y `npx ng build`. Todo en verde.
- [ ] **Step 5: Commit** — `feat(auth): botón «Continuar con Google» en login y registro`
- [ ] **Step 6:** Cuando Diego pase el ID de cliente:
  - ponerlo en `environment.ts` (producción);
  - Diego lo añade en Render como `GOOGLE_CLIENT_ID`;
  - prueba real tras desplegar.
