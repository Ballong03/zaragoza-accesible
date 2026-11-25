# Obras del Ayuntamiento como avisos oficiales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Las obras y cortes del Ayuntamiento (menos los cortes de agua) se ven siempre en el mapa y en «Avisos activos», las rutas las esquivan respetando antes el perfil, y si no se puede salta un aviso en pantalla. Además: copia cada hora y arreglo de la franja gris del mapa.

**Architecture:**
- **Back:**
  - nuevo `routing/official-avoid.ts`, que calcula las zonas de 25 m de las obras oficiales activas;
  - `computeRoute` reordenado: por nivel, con obras y luego sin obras;
  - campo `officialWorksOnRoute` en el resultado;
  - endpoint `GET /api/official-works`.
- **Web:**
  - el mapa y la lista de avisos activos leen también las obras oficiales;
  - sale del panel la casilla de obras;
  - aviso `role=alert` en el resultado de la ruta y en el asistente;
  - `ResizeObserver` en `MapView`.

**Tech Stack:** Express 5 + TS + Drizzle/PostGIS, Angular 22 + Leaflet, Vitest, Playwright y GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-25-obras-oficiales-design.md`.

## Global Constraints

- **Obras activas:** las filas de `official_features` con `layer_slug = 'obras'`, visibles hoy (`visibleFeatures('obras')`) y cuyo `properties.tipo`, sin acentos ni mayúsculas, no es `cortes de agua`. Es una lista de exclusión.
- **Zonas:**
  - radio de 25 m;
  - con `line`, un círculo cada 25 m a lo largo de la línea, incluidos sus extremos;
  - sin `line`, un círculo en el punto.
- **Origen y destino:** se quitan solo los círculos que los contienen.
- **Límite de 150 círculos en total.** Los avisos de usuarios se conservan siempre. Se recortan los círculos oficiales más lejanos a la recta origen–destino.
- **Orden de ruta, por nivel (perfil → silla básica → a pie):**
  1. avisos de usuarios + obras;
  2. si no hay ruta, solo avisos de usuarios.

  Después viene el último recurso de siempre, sin esquivar nada.
- **`RouteResult.officialWorksOnRoute: { title: string; address: string | null; tramo: string | null }[]`:**
  - va vacío si se esquivaron las obras;
  - si no, lleva las obras activas con alguna zona a 25 m o menos del trazado.
- **Texto del aviso (exacto):** «No hay una ruta adaptada a tu perfil que evite todas las obras. Vas a tener que pasar por una calle en obras: », seguido de los elementos «{address o title} ({tramo})» unidos por «; », y un punto final.
- **`GET /api/official-works`:**
  - `{ works: OfficialWork[] }`, con `Cache-Control: public, max-age=600`;
  - forma: `{ id: 'zgz-<source_id>', source: 'ayuntamiento', lon, lat, title, address, description, line, expectedEndDate, type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true }, properties }`;
  - `description` = tramo y motivo unidos por « · », o el título si no hay;
  - `expectedEndDate` = `properties.fin`.
- **Web:**
  - chincheta de aviso con la clase `report-marker report-marker--oficial` (borde azul Ebro `#0b5f6e`);
  - tooltip «Ayuntamiento · {title}»;
  - la ficha lleva «Fuente: Ayuntamiento de Zaragoza»;
  - en «Avisos activos», cada oficial lleva el texto «Ayuntamiento».
- **Se eliminan:**
  - la casilla «Obras y cortes» del panel «Datos del Ayuntamiento»;
  - el enlace admin «Crear un aviso con esta obra»;
  - el prellenado de `/avisar` se queda, porque es inofensivo.
- **Back-Office:** la tarjeta sigue mostrando las tres capas; la de obras con el nombre «Obras y cortes (avisos oficiales)».
- **Workflow:** `cron: '23 * * * *'`, con `if main`, `concurrency` y `timeout` intactos.

## Review Focus

1. **Origen en una calle cortada larga:** la ruta se calcula y se siguen esquivando los demás tramos de esa obra.
   - Prueba en la tarea 1.
2. **Muchas obras largas (más de 150 círculos) y un aviso de vecino:** el aviso del vecino siempre se esquiva.
   - Prueba en la tarea 1.
3. **«CORTES DE AGUA» o «Cortes de agua» escrito de otra forma:** no se esquiva ni se muestra.
   - Prueba en la tarea 1.
4. **Silla de ruedas, con la única ruta sin escaleras por una calle en obras:**
   - ruta con `status 'ok'`, sin bajar a «a pie»;
   - `officialWorksOnRoute` con la obra;
   - aviso `role=alert` visible.
   - Pruebas en las tareas 2 y 4.
5. **Sin datos oficiales (nunca sincronizado o capa vacía):** rutas y mapa funcionan igual que antes.
   - Prueba en la tarea 2.

---

### Task 1: Zonas de las obras oficiales

**Files:**
- Create: `backend/src/modules/routing/official-avoid.ts` y `backend/test/official-avoid.test.ts`.
- Modify:
  - `backend/src/modules/official/visibility.ts`: añadir `activeWorks(): SQL`, la condición capa obras + visible + no agua;
  - `routing/avoid.ts`: exportar `MARGIN_M` y el cálculo de recuadro si hace falta, sin cambiar su comportamiento.

**Interfaces:**
- Produces:

```ts
export interface OfficialWorkZone { workId: number; lon: number; lat: number; radiusM: 25 }
export async function findOfficialWorkZones(db: Db, from: LonLat, to: LonLat): Promise<OfficialWorkZone[]>;
export function sampleLine(coords: [number, number][], stepM: number): LonLat[];   // incluye extremos
export function capZones(user: AvoidedReport[], official: OfficialWorkZone[], from: LonLat, to: LonLat, max = 150): OfficialWorkZone[];
export const WORK_RADIUS_M = 25;
```

- [ ] **Step 1: Pruebas (fallan)**, con la BD de test e inserciones directas en `official_features`:
  - `'una obra sin tramo da un círculo en su punto'`;
  - `'una obra con tramo de 100 m da un círculo cada 25 m incluidos los extremos'` (5 círculos; `sampleLine` también probado aparte);
  - `'ignora obras terminadas, de otras capas y los cortes de agua aunque cambien mayúsculas o acentos'` («CORTES DE AGUA», «Cortes de Agua» y «cortes de agua» → 0 zonas);
  - `'solo cuenta obras dentro del recuadro del trayecto con 1 km de margen'`;
  - `'quita solo los círculos que contienen el origen o el destino'`: una obra larga con el origen en un extremo conserva el resto de círculos;
  - `'capZones conserva siempre los avisos de usuarios y recorta los oficiales más lejanos a la recta'`, con 10 de usuarios + 200 oficiales → 140 oficiales, los más cercanos.
- [ ] **Step 2: Ver que fallan.** `cd backend && npx vitest run test/official-avoid.test.ts`
- [ ] **Step 3: Implementar.** Para la distancia a la recta y el muestreo basta la proyección local en metros (`mPerDegLon`, `M_PER_DEG_LAT` de `avoid.ts`).
- [ ] **Step 4: Verde,** más `npm test` y `npm run lint`.
- [ ] **Step 5: Commit** — `feat(obras): zonas a esquivar de las obras del Ayuntamiento`

---

### Task 2: Rutas que esquivan las obras respetando el perfil

**Files:**
- Modify:
  - `backend/src/modules/routing/routing.service.ts`;
  - `routing/route-analysis.ts`: `RouteResult.officialWorksOnRoute`, que `toRouteResult` inicializa a `[]`;
  - `routing/avoid.ts`: `toMultiPolygon` acepta también zonas oficiales;
  - `backend/test/helpers/fake-ors.ts`: opción `failWhen?: (body) => boolean`;
  - `backend/test/routes-api.test.ts`.

**Interfaces:**
- Consumes: `findOfficialWorkZones` y `capZones` (tarea 1).
- Produces: `RouteResult.officialWorksOnRoute` (Global Constraints) y `officialWorksNearRoute(db, line): Promise<{title,address,tramo}[]>`, en el mismo fichero o en `official-avoid.ts`.

- [ ] **Step 1: Pruebas (fallan)** en `routes-api.test.ts`:
  - `'esquiva las obras oficiales: los círculos van en avoid_polygons junto a los de avisos'`;
  - `'si con obras no hay ruta, prueba el MISMO perfil sin obras antes de bajar de nivel'`:
    - con `failWhen` = «hay algún círculo oficial»;
    - la segunda llamada a ORS es `wheelchair` con restricciones y solo los círculos de usuarios;
    - `status 'ok'` y `officialWorksOnRoute` con la obra (`title`, `address`, `tramo`).
  - `'esquivando las obras no lista ninguna en officialWorksOnRoute'`;
  - `'sin datos oficiales todo funciona como antes y officialWorksOnRoute es []'`;
  - `'el último recurso sin esquivar también rellena officialWorksOnRoute'`.
  - Las pruebas existentes de fallback siguen en verde.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**

```
for level of levels:
  for withOfficial of (official.length ? [true, false] : [false]):
    avoid = toMultiPolygon(user, withOfficial ? capped : [])
    try ORS → result; if !withOfficial && official.length: result.officialWorksOnRoute = await officialWorksNearRoute(db, result.geometry)
    catch no-route → continue
último recurso (sin avoid) igual que hoy + officialWorksOnRoute
```

  `status` y los avisos de límites siguen dependiendo solo del nivel.
- [ ] **Step 4: `npm test` en verde.**
- [ ] **Step 5: Commit** — `feat(obras): las rutas esquivan las obras del Ayuntamiento respetando antes el perfil`

---

### Task 3: Endpoint de obras oficiales y copia cada hora

**Files:**
- Modify:
  - `backend/src/modules/official/official.routes.ts`: `officialWorksRoutes({ db })`, montado en `/api/official-works` desde `app.ts`;
  - `.github/workflows/sync-official.yml`;
  - `backend/test/sync-workflow.test.ts`;
  - `README.md`: sección de datos abiertos, con obras como avisos oficiales, copia cada hora y unos 720 min/mes de Actions;
  - el nombre de la capa en la migración nueva, `UPDATE official_layers SET name = 'Obras y cortes (avisos oficiales)' WHERE slug = 'obras'`. Si se prefiere no tocar BD, se hace en la tarjeta (ver la tarea 4).
- Test: `backend/test/official-api.test.ts`.

- [ ] **Step 1: Pruebas (fallan)**:
  - `'GET /api/official-works devuelve las obras activas con forma de aviso, sin cortes de agua ni terminadas, con Cache-Control public, max-age=600'`;
  - `'description junta tramo y motivo con « · » y expectedEndDate es properties.fin'`;
  - `sync-workflow.test.ts`: `'se ejecuta cada hora'` (`cron: '23 * * * *'`), y las de main/concurrency siguen en verde.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: `npm test` y lint en verde.**
- [ ] **Step 5: Commit** — `feat(obras): endpoint de obras oficiales y copia cada hora`

---

### Task 4: Web — obras en el mapa y en «Avisos activos», aviso en la ruta y franja gris

**Files:**
- Create: `frontend/src/app/core/official/official-works.service.ts` (+ spec), con `works(): Promise<OfficialWork[]>`.
- Modify:
  - `core/routing/routing.models.ts`: `RouteResult.officialWorksOnRoute`;
  - `core/official/official.models.ts`: `OfficialWork`;
  - `features/map/map.page.ts|html` (+ spec): carga las obras y se las pasa al mapa y a la lista;
  - `map-view/map-view.ts`: input `officialWorks`, chinchetas `--oficial`, línea del tramo, `ResizeObserver` → `invalidateSize`, y quitar la lógica del enlace admin;
  - `active-reports/active-reports.ts` (+ spec): input `officialWorks` y etiqueta «Ayuntamiento»;
  - `official-layers/*`: quitar `obras` del panel, filtrando por slug;
  - `route-result/route-result-panel.html` (+ spec): alerta;
  - `assistant-chat/*` (+ spec): la misma alerta en la burbuja de ruta;
  - `features/admin/dashboard/dashboard.page.ts`: nombre de la capa de obras, si no se hizo por migración;
  - `frontend/e2e/official.spec.ts` y `e2e/visual.spec.ts`.

- [ ] **Step 1: Pruebas (fallan)**:
  - `active-reports.spec.ts`: `'lista también las obras del Ayuntamiento con la etiqueta «Ayuntamiento» y cuenta el total'`.
  - `official-layers.spec.ts`: `'el panel ya no ofrece la capa de obras'`; la prueba de tres casillas pasa a dos.
  - `route-result-panel.spec.ts`: `'con officialWorksOnRoute muestra role=alert con el texto exacto'`. Por ejemplo, «… calle en obras: ALFONSO I, 10 (Entre Coso y Pilar); CONDE ARANDA.».
  - `'sin obras en la ruta no hay alerta'`.
  - `assistant-chat.spec.ts`: `'una ruta con officialWorksOnRoute muestra la alerta y la anuncia'`.
  - `map.page.spec.ts`: `'carga las obras oficiales y se las pasa al mapa y a la lista'`.
  - e2e `official.spec.ts`:
    - `'las obras del Ayuntamiento se ven sin encender nada, con borde oficial, y la ficha dice la fuente'`;
    - `'una ruta que pasa por obras muestra la alerta en pantalla'`, con `/api/routes` simulado devolviendo `officialWorksOnRoute`;
    - se eliminan las pruebas del enlace admin y de encender obras;
    - axe con todo visible.
  - e2e `visual.spec.ts`: `'escritorio 1920×1080: el mapa ocupa todo el alto bajo la cabecera'`, con el alto del contenedor Leaflet igual al de su escenario y sin franja.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Ejecutar:
  - unitarias, lint y e2e completos;
  - `npx playwright test e2e/official.spec.ts e2e/visual.spec.ts --repeat-each=3 --workers=4 --trace off`;
  - `cd backend && npm test`.
- [ ] **Step 5: Commit** — `feat(obras): obras oficiales visibles para todos, aviso en la ruta y mapa a pantalla completa`
