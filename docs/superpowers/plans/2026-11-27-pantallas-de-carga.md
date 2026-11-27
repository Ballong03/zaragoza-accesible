# Pantallas de carga Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla de arranque animada «Ruta por Zaragoza», que solo sale si el servidor tarda, y animaciones propias para el resto de esperas.

**Architecture:**
- **Arranque:** `StartupService` es una máquina de estados con temporizadores que sondea `/api/health`. `StartupScreen` la pinta encima de la app, que queda `inert`.
- **Barra global:** un interceptor cuenta las peticiones en curso para una barra fina global. Las peticiones con animación propia llevan el `HttpContext` `OWN_LOADER` y no cuentan.
- **Esperas pequeñas:** `Spinner` y `SkeletonList` son componentes compartidos.

**Tech Stack:** Angular 22 zoneless (signals), Bootstrap 5.3 con tokens Mudéjar, Vitest con `vi.useFakeTimers`, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-11-27-pantallas-de-carga-design.md`. Maqueta: `docs/superpowers/specs/assets/2026-11-27-pantallas-de-carga-maqueta.html` (opción A y esperas pequeñas).

## Global Constraints

- **Umbrales:**
  - mostrar la pantalla si la sonda no responde en 1000 ms;
  - mínimo 800 ms a la vista;
  - fundido de 400 ms;
  - mensaje cada 4000 ms;
  - botón de salida a los 10000 ms;
  - reintento de sonda tras 5xx cada 3000 ms;
  - caído a los 90000 ms o con status 0;
  - barra global tras 400 ms con peticiones en curso.
- **Textos (literales):**
  - mensajes: «Despertando el servidor…», «Preparando el mapa de Zaragoza…», «Cargando avisos y obras…», «Ya casi está…»;
  - fijo: «La primera visita puede tardar hasta un minuto»;
  - botones: «Ver el mapa mientras tanto», «Reintentar»;
  - error: «No se puede conectar con el servidor.»;
  - anuncios: «Despertando el servidor, puede tardar hasta un minuto», «Listo»;
  - asistente: «El asistente está pensando…» (oculto);
  - esqueleto: «Cargando…» (oculto).
- **Colores:**
  - degradado `#0b5f6e` → `#0a4652`;
  - ruta, punto y barra en `#f2b632`;
  - silueta en blanco translúcido;
  - destino en blanco.
- **Movimiento:** con `prefers-reduced-motion: reduce` no hay punto móvil, fundidos, giro ni brillo. La barra avanza sin transición.
- **`ServerStatusService`, su interceptor y la franja de texto no cambian.**
- **Progreso simulado:** `90 * (1 - exp(-t / 20000))` %, nunca 100 hasta `'ready'`.

## Review Focus

1. **El servidor está despierto:** la pantalla no aparece nunca, ni un fotograma.
   - Prueba en la tarea 1.
2. **La base de datos responde 503 mientras el servidor ya está despierto:** se sigue esperando y se reintenta, sin error.
   - Prueba en la tarea 1.
3. **Teclado:** con la pantalla a la vista, Tab llega a «Ver el mapa mientras tanto» y no a la app de detrás. Al cerrar, la app vuelve a ser usable (sin `inert`).
   - Prueba e2e en la tarea 1.
4. **Doble espera:** al calcular una ruta, no salen a la vez el círculo del botón y la barra global.
   - Prueba en la tarea 2.
5. **«Reducir movimiento»:** nada se anima, pero la pantalla sigue informando.
   - Prueba e2e con `reducedMotion: 'reduce'` en la tarea 1.

---

### Task 1: Pantalla de arranque

**Files:**
- Create:
  - `frontend/src/app/core/startup/startup.service.ts` (+ spec);
  - `frontend/src/app/shared/startup-screen/startup-screen.ts` (+ spec), con la plantilla y el SVG de la opción A de la maqueta;
  - `frontend/e2e/startup.spec.ts`.
- Modify:
  - `frontend/src/app/app.config.ts`: `provideAppInitializer` llama a `inject(StartupService).start()` sin esperar;
  - `frontend/src/app/app.html` y `app.ts`: `<app-startup-screen />` como primer elemento; el resto en un contenedor con `[inert]="startup.visible()"`; región `role="status"` de arranque siempre presente fuera de la pantalla.

**Interfaces:**
- Produces:

```ts
export type StartupState = 'checking' | 'waiting' | 'ready' | 'down';
@Injectable({ providedIn: 'root' }) class StartupService {
  readonly state: Signal<StartupState>;
  readonly visible: Signal<boolean>;         // waiting|down (o ready durante el mínimo/fundido) y !dismissed
  readonly leaving: Signal<boolean>;         // true durante el fundido de 400 ms
  readonly message: Signal<string>;          // mensaje rotativo actual
  readonly progress: Signal<number>;         // 0..100
  readonly canSkip: Signal<boolean>;         // true a partir de 10 s
  readonly announcement: Signal<string>;     // texto de la región role=status
  start(): void; skip(): void; retry(): void;
}
```

- La sonda es `GET ${environment.apiUrl}/health` con `context: new HttpContext().set(OWN_LOADER, true)`.
- Ruling permitido: si la tarea 2 aún no existe, se define `OWN_LOADER` aquí en `core/api/loading.ts` y la tarea 2 lo reutiliza.

- [ ] **Step 1: Pruebas (fallan).**
  - `startup.service.spec.ts`, con `vi.useFakeTimers()` y `HttpTestingController`:
    - `'si /health responde antes de 1 s no se muestra nunca'` (`visible()` falso en todo momento; `state()` 'ready');
    - `'si tarda más de 1 s pasa a waiting, visible y anuncia «Despertando el servidor, puede tardar hasta un minuto»'`;
    - `'los mensajes cambian cada 4 s y se quedan en «Ya casi está…»'`;
    - `'canSkip a los 10 s; skip() oculta al momento y no vuelve a mostrarse aunque luego falle'`;
    - `'un 503 se reintenta a los 3 s sin pasar a down'`;
    - `'status 0 → down con «No se puede conectar con el servidor.»; retry() vuelve a waiting'`;
    - `'90 s sin éxito → down'`;
    - `'al responder tras mostrarse: progress 100, anuncia «Listo», sigue visible hasta cumplir 800 ms y 400 ms de fundido'`;
    - `'progress sube hacia 90 y nunca pasa de 90 antes de ready'`.
  - `startup-screen.spec.ts`:
    - `'pinta mensaje, texto fijo y progressbar con aria-valuenow'`;
    - `'el botón «Ver el mapa mientras tanto» solo aparece con canSkip y llama a skip()'`;
    - `'en down muestra el error y «Reintentar»'`;
    - `'los mensajes rotativos llevan aria-hidden'`.
  - `e2e/startup.spec.ts`, con `page.route('**/api/health')` retrasada:
    - `'con el servidor lento sale la pantalla y se va sola al responder'`;
    - `'Tab llega a «Ver el mapa mientras tanto» y al pulsarlo el mapa es usable'`: se comprueba que el campo Origen está activo y que no hay `[inert]`;
    - `'con el servidor rápido no aparece'`;
    - `'axe sin violaciones serias con la pantalla a la vista'`;
    - `'con reducedMotion reduce el punto no se mueve'`: el `animateMotion` no existe o está pausado y la animación CSS está a `none`.
- [ ] **Step 2: Ver que fallan.** `cd frontend && npx ng test --watch=false --include 'src/app/{core/startup,shared/startup-screen}/**'`
- [ ] **Step 3: Implementar.**
  - El punto usa CSS `offset-path` con `@media (prefers-reduced-motion: reduce) { animation: none }`, o un `animateMotion` que no se renderiza si `matchMedia('(prefers-reduced-motion: reduce)')` es verdadero.
  - Estilos en `frontend/src/styles/_components.scss` (`.za-startup*`).
- [ ] **Step 4:** Ejecutar unitarias completas, lint, e2e completas y `npx ng build`. Todo en verde.
  - Si `app.spec.ts` rompe porque se hace la petición de salud, se le añade `provideHttpClientTesting`.
- [ ] **Step 5: Commit** — `feat: pantalla de arranque «Ruta por Zaragoza» cuando el servidor tarda`

---

### Task 2: Barra fina global

**Files:**
- Create:
  - `frontend/src/app/core/api/loading.ts` (+ spec), si no lo creó la tarea 1;
  - `frontend/src/app/shared/loading-bar/loading-bar.ts`.
- Modify:
  - `app.config.ts`: interceptor añadido a `withInterceptors`;
  - `app.html`: `<app-loading-bar />` dentro de `.za-header` (que ya es `position: relative`);
  - las llamadas con animación propia pasan `context: ownLoader()`:
    - `core/auth/auth.service.ts`: login, register, google;
    - el servicio de rutas que usa `map.page.ts`, en `/routes`;
    - `core/assistant/assistant-api.service.ts`;
    - la creación de avisos;
    - `core/admin/admin-api.service.ts` (todas);
    - la lista de `my-reports`.

**Interfaces:**
- Consumes: `OWN_LOADER` (tarea 1, si ya existe).
- Produces:

```ts
export const OWN_LOADER = new HttpContextToken<boolean>(() => false);
export const ownLoader = () => new HttpContext().set(OWN_LOADER, true);
@Injectable({ providedIn: 'root' }) class LoadingService { readonly active: Signal<boolean>; } // tras 400 ms con >0 en curso
export const loadingInterceptor: HttpInterceptorFn; // solo URLs de environment.apiUrl y sin OWN_LOADER
```

- [ ] **Step 1: Pruebas (fallan)**, en `loading.spec.ts` con temporizadores falsos:
  - `'una petición de 300 ms no enciende la barra'`;
  - `'una de 500 ms la enciende a los 400 ms y la apaga al terminar'`;
  - `'dos peticiones solapadas: se apaga cuando acaban las dos, también si una falla'`;
  - `'las peticiones con OWN_LOADER y las que no son de la API no cuentan'`.
  - En `auth.service.spec` o en el spec del servicio de rutas, la petición capturada lleva `OWN_LOADER`: la doble espera de la Review Focus 4.
  - La barra lleva `aria-hidden="true"` y se desliza con la animación `slide` de la maqueta; con reducir movimiento es una franja fija.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Ejecutar unitarias, lint y e2e. En verde.
- [ ] **Step 5: Commit** — `feat: barra fina de carga global para esperas sin animación propia`

---

### Task 3: Círculo en botones, puntos del asistente y capas

**Files:**
- Create: `frontend/src/app/shared/spinner/spinner.ts` (+ spec). Es un `<span class="za-spin" aria-hidden="true">` de 1em que hereda `currentColor`.
- Modify, con el estado de espera que cada uno ya tiene:
  - `features/map/map.page.html`, `loading()` («Calculando…»);
  - `features/auth/login/login.page.html` y `register/register.page.html`, `loading()`;
  - `shared/google-button/google-button.ts`: estado `loading()` visible junto al botón;
  - `features/reports/new-report/new-report.page.html`, su estado de envío;
  - `features/map/assistant-chat/assistant-chat.html`: `sending()` en el botón, más la burbuja de tres puntos en la conversación con el texto oculto «El asistente está pensando…»;
  - `features/admin/reports/admin-reports.page.html`, con `busy() === r.id` en los botones de esa fila y `editSaving()`;
  - `features/admin/profiles/*` y `features/admin/report-types/*`, `saving()`;
  - `features/admin/dashboard/*`, `syncing()`;
  - `features/map/official-layers/official-layers.html`: el círculo junto a la casilla cuando `loading() === l.slug`.
- Los botones con espera llevan `[attr.aria-busy]="… ? 'true' : null"` y siguen `[disabled]`.

- [ ] **Step 1: Pruebas (fallan)**, en los specs existentes de cada componente:
  - `'mientras calcula, el botón muestra el círculo y aria-busy'` (`map.page.spec`);
  - lo mismo en login, register y new-report;
  - `'mientras piensa, el asistente muestra la burbuja de puntos con «El asistente está pensando…»'`;
  - `'en la cola, solo la fila en curso muestra el círculo'` (`admin-reports`);
  - `'la capa que se carga muestra el círculo junto a su casilla'`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Animaciones `rot` y `hop` de la maqueta en `_components.scss`, apagadas con reducir movimiento.
  - Los textos de los botones no cambian.
- [ ] **Step 4:** Ejecutar unitarias, lint, e2e y build. En verde.
- [ ] **Step 5: Commit** — `feat: animaciones de espera en botones, asistente y capas`

---

### Task 4: Esqueletos en las listas

**Files:**
- Create: `frontend/src/app/shared/skeleton-list/skeleton-list.ts` (+ spec), con `rows = input(3)`.
- Modify: se sustituye `<p class="text-body-secondary">Cargando…</p>` por `<app-skeleton-list />` en:
  - `features/account/my-reports/my-reports.ts`;
  - `features/admin/users/admin-users.page.html`;
  - `features/admin/report-types/admin-report-types.page.html`;
  - `features/admin/profiles/admin-profiles.page.html`;
  - `features/admin/reports/admin-reports.page.html`.
- El contenedor de la lista lleva `aria-busy="true"` mientras carga.

- [ ] **Step 1: Pruebas (fallan)**:
  - `skeleton-list.spec`:
    - `'pinta 3 filas por defecto y n con rows'`;
    - `'lleva un texto oculto «Cargando…» y las filas aria-hidden'`.
  - En `my-reports.spec`, `'mientras carga muestra el esqueleto y no «Cargando…» visible'`.
  - Se ajustan los specs y e2e existentes que buscaban el texto visible «Cargando…».
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar**, con la animación `shine` de la maqueta y sin brillo con reducir movimiento.
- [ ] **Step 4:** Ejecutar unitarias, lint, e2e completas y `npx ng build`. En verde.
- [ ] **Step 5: Commit** — `feat: esqueletos animados en las listas`
