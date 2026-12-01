# Página Avisos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Página pública `/avisos`, con dos pestañas (avisos de usuarios y del Ayuntamiento) y enlace en la cabecera. La lista larga sale del panel del mapa.

**Architecture:** Un componente de página nuevo carga `ReportsApiService.active()` y `OfficialWorksService.works()` por separado y las pinta en pestañas ARIA. La pestaña activa sale del query param `ver`. El mapa sustituye `ActiveReportsList` por un enlace.

**Tech Stack:** Angular 22 zoneless (signals, router), Vitest y Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-12-01-pagina-avisos-design.md`

## Global Constraints

- **Ruta:** `/avisos`, título «Avisos · Zaragoza a Paso», sin guard.
  - `?ver=usuarios` (por defecto) o `?ver=ayuntamiento`; cualquier otro valor se trata como `usuarios`.
- **Cabecera:** «Avisos» va justo después de «Mapa», con `routerLinkActive` y `ariaCurrentWhenActive="page"`.
- **Textos (literales):**
  - h1: «Avisos»;
  - intro: «Avisos activos en Zaragoza: los que envían los vecinos, ya revisados, y las obras y cortes que publica el Ayuntamiento.»;
  - pestañas: «De usuarios (N)» y «Del Ayuntamiento (N)»;
  - enlace: «Ver en el mapa»;
  - etiqueta: «Ayuntamiento»;
  - fecha: «Fin previsto: dd/mm/aaaa»;
  - vacíos: «No hay avisos de usuarios activos.» y «No hay avisos del Ayuntamiento activos.»;
  - errores: «No se han podido cargar los avisos.» y «No se han podido cargar los avisos del Ayuntamiento.»;
  - en el mapa: «Ver la lista de avisos (N)».
- **«Ver en el mapa»** lleva a `/?lon=<lon>&lat=<lat>`. Es el enlace que ya entiende `MapPage`.
- **Sin cambios en el servidor.**

## Review Focus

1. **Una fuente falla y la otra no:** la pestaña buena se ve con sus datos; la mala muestra su error.
   - Prueba en la tarea 1.
2. **Pestaña enlazada `?ver=ayuntamiento`:** abre directamente esa pestaña; un valor raro abre «De usuarios».
   - Prueba en la tarea 1.
3. **Teclado:** las flechas cambian de pestaña, mueven el foco y actualizan `?ver=` sin recargar.
   - Prueba en la tarea 1.
4. **Mientras cargan:** el contador de la pestaña no dice «(0)» engañoso, sino solo el nombre sin número.
   - Prueba en la tarea 1.
5. **El mapa sin la lista:** sigue mostrando las chinchetas y el enlace con el total de avisos.
   - Prueba en la tarea 2.

---

### Task 1: Página `/avisos` y enlace en la cabecera

**Files:**
- Create:
  - `frontend/src/app/features/alerts/alerts.page.ts` (+ `alerts.page.spec.ts`);
  - `frontend/e2e/alerts.spec.ts`.
- Modify:
  - `frontend/src/app/app.routes.ts`;
  - `frontend/src/app/app.html`, con el enlace;
  - `frontend/src/app/app.spec.ts`, si comprueba los enlaces del menú.

**Interfaces:**
- Consumes:
  - `ReportsApiService.active(): Promise<PublicReport[]>`;
  - `OfficialWorksService.works(): Promise<OfficialWork[]>`;
  - `SkeletonList`;
  - el formato de fecha que ya usa `ActiveReportsList`, que se reutiliza o mueve a `core`.
- Produces: `AlertsPage` (selector `app-alerts-page`).

- [ ] **Step 1: Pruebas (fallan)**, en `alerts.page.spec.ts`, con los servicios simulados:
  - `'tiene h1 «Avisos», la intro y dos pestañas con sus totales'`;
  - `'De usuarios: tipo, descripción, fin previsto y «Ver en el mapa» a /?lon=&lat='`;
  - `'Del Ayuntamiento: etiqueta, dirección, descripción y «Ver en el mapa»'`;
  - `'?ver=ayuntamiento abre esa pestaña; un valor desconocido abre De usuarios'`;
  - `'las flechas cambian de pestaña, mueven el foco y actualizan ?ver='`;
  - `'si falla una fuente, su pestaña muestra el error y la otra sus avisos'`;
  - `'vacías muestran «No hay avisos …»'`;
  - `'mientras carga muestra el esqueleto y la pestaña sin número'`.
  - En `app.spec.ts`: `'la cabecera tiene el enlace «Avisos» después de «Mapa»'`.
  - En `e2e/alerts.spec.ts`: `'desde la cabecera se llega a Avisos, se cambia de pestaña y «Ver en el mapa» centra el mapa'` (con la API simulada), más axe en `/avisos`.
- [ ] **Step 2: Ver que fallan.** `cd frontend && npx ng test --watch=false --include 'src/app/features/alerts/*.spec.ts'`
- [ ] **Step 3: Implementar.**
  - Pestañas con `role="tablist"`, `tab` y `tabpanel`, `aria-selected`, `aria-controls` y `tabindex` itinerante, como en `map.page`.
  - La pestaña se cambia con `router.navigate([], { queryParams: { ver }, replaceUrl: true })`.
- [ ] **Step 4:** Ejecutar unitarias, lint, e2e completas y build. En verde.
- [ ] **Step 5: Commit** — `feat: página Avisos con pestañas de usuarios y del Ayuntamiento`

---

### Task 2: Quitar la lista del mapa

**Files:**
- Modify:
  - `frontend/src/app/features/map/map.page.html` y `.ts`;
  - `frontend/src/app/features/map/map.page.spec.ts`;
  - las e2e que buscaban «Avisos activos en el mapa».
- Delete: `frontend/src/app/features/map/active-reports/` (componente y spec).

- [ ] **Step 1: Pruebas (fallan)**, en `map.page.spec.ts`:
  - `'el panel ya no tiene la lista y enlaza «Ver la lista de avisos (N)» a /avisos con N = usuarios + Ayuntamiento'`;
  - se adapta la prueba existente `'carga los avisos activos, se los pasa a MapView y los lista'`: ya no lista, sí pasa los avisos a MapView.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Si `reportsError()`, se mantiene el aviso «No se han podido cargar los avisos.» y el enlace sale sin número.
  - Se borra el componente `active-reports`.
- [ ] **Step 4:** Ejecutar unitarias, lint, e2e completas y build. En verde.
- [ ] **Step 5: Commit** — `feat: el mapa enlaza a la página Avisos en vez de listar los avisos`
