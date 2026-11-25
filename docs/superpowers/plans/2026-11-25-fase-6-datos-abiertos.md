# Fase 6 — Datos abiertos del Ayuntamiento Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tres capas informativas del Ayuntamiento de Zaragoza:
- obras y cortes;
- aparcamiento para personas con movilidad reducida (PMR);
- aseos públicos.

Se copian a diario a nuestra base de datos y se muestran en el mapa con interruptores, fichas y alternativa en texto, más un botón de actualización en el Back-Office.

**Architecture:**
- Un módulo `backend/src/modules/official/` con:
  - un adaptador por fuente, que descarga, pagina y normaliza los datos;
  - `syncLayer`, que hace una sustitución atómica con salvaguardas;
  - rutas públicas y de admin.
- Un script, `scripts/sync-official.ts`, y un workflow diario.
- En la web:
  - el servicio `OfficialLayersService`;
  - el control `app-official-layers` en el panel del mapa;
  - las capas Leaflet en `MapView`;
  - una tarjeta en el panel admin.

**Tech Stack:** Express 5 + TypeScript + Drizzle + PostGIS, Angular 22 + Leaflet 1.9, Vitest, Playwright y GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-25-fase-6-datos-abiertos-design.md` (padre: `2026-11-18-zaragoza-accesible-design.md` §8.3 y §11).

## Global Constraints

- **Slugs:** `obras`, `aparcamiento-pmr` y `aseos`. Nombres: «Obras y cortes», «Aparcamiento PMR» y «Aseos públicos».
- **Fuentes:** las URL exactas de la tabla del spec, siempre con `srsname=wgs84` y paginación `rows=500&start=N`. Los aseos van en una sola petición: la lista está en `equipamiento`.
- **Texto plano siempre:**
  - se quitan las etiquetas HTML;
  - se decodifican las entidades (`&oacute;` → `ó`, `&nbsp;` → espacio, `&amp;`, `&lt;`, `&gt;`, `&quot;` y las numéricas);
  - se colapsan los espacios.

  Nunca `innerHTML` en la web.
- **La sincronización no toca la capa si:**
  - hay error de red;
  - el estado HTTP no es 200;
  - el JSON es inválido;
  - quedan 0 elementos válidos;
  - quedan menos del 50 % de los guardados la vez anterior.

  En esos casos solo escribe `last_error` y `last_error_at`.
- **Se descartan:**
  - los elementos sin coordenadas o fuera de Zaragoza (`isInZaragoza`);
  - las obras con `fin` anterior a hoy en Europe/Madrid. También se excluyen al leer.
- **Lectura pública:** `GET /api/official-layers` y `GET /api/official-layers/:slug/features` (404 «Capa no encontrada.»), con `Cache-Control: public, max-age=3600`.
- **Admin:** `POST /api/admin/official/sync`.
- **Script:** `npm run sync:official`. Aplica las migraciones antes y sale con código ≠ 0 solo si fallan las tres capas.
- **Workflow:** `.github/workflows/sync-official.yml`, cron `23 5 * * *` y `workflow_dispatch`, con el secreto `SUPABASE_DATABASE_URL`.
- **Web:**
  - las tres capas apagadas al empezar;
  - aparcamiento solo pintado con zoom ≥ 16; si no, se muestra `role=status` con «Acércate para ver las plazas de aparcamiento»;
  - una capa con `syncedAt` nulo va deshabilitada, con «(sin datos todavía)»;
  - texto bajo cada casilla: «Datos del Ayuntamiento de Zaragoza · copiados el DD/MM/AAAA»;
  - popups con «Fuente: Ayuntamiento de Zaragoza»;
  - solo admin: en las obras, «Crear un aviso con esta obra», que lleva a `/avisar?lon=…&lat=…&tipo=obras&descripcion=…` con la descripción recortada a 500.
- **Marcadores oficiales:** círculos de 26 px con borde blanco, con icono y nombre.
  - Obras: 🚧, fondo `#8a4b08`.
  - Aparcamiento: ♿, fondo ebro.
  - Aseos: 🚻, fondo verde `#1f6b3a`.
  - Tramo de obra: línea discontinua `#8a4b08`.
- **Alternativa en texto:** `<details>` por capa encendida. En el aparcamiento, solo las 50 más cercanas al centro del mapa, con la nota «Mostrando las 50 más cercanas al centro del mapa».
- **Pruebas sin red externa:** `fetchFn` simulado en el back y `page.route` en e2e.

## Review Focus

1. **El Ayuntamiento responde 200 con `result: []` o con la mitad de datos:** la capa conserva los datos anteriores y el Back-Office muestra el error.
   - Prueba en la tarea 2.
2. **Un campo con HTML y entidades** (`<p>Lunes&nbsp;a&nbsp;viernes</p><script>…`): se guarda «Lunes a viernes» y en la web no se crea ningún elemento.
   - Pruebas en las tareas 1 y 5.
3. **Una obra que termina entre dos sincronizaciones:** desaparece del mapa al día siguiente aunque la sincronización falle.
   - Prueba en la tarea 3.
4. **Encender el aparcamiento con la ciudad entera a la vista:** no se pintan 1236 marcadores, se ve el aviso y, al acercarse, aparecen.
   - Prueba en la tarea 5.
5. **Workflow contra una base de datos sin la migración aplicada:** el script crea las tablas y sincroniza.
   - Prueba en la tarea 4, con la BD de test vaciada de las tablas oficiales.

---

### Task 1: Tablas, limpieza de texto y adaptadores de las tres fuentes

**Files:**
- Modify: `backend/src/db/schema.ts`: `officialLayers` y `officialFeatures`. Generar la migración y sembrar las tres capas en la misma migración, con un `INSERT … ON CONFLICT DO NOTHING` añadido al SQL generado.
- Create:
  - `backend/src/modules/official/plain-text.ts`;
  - `backend/src/modules/official/sources.ts`;
  - `backend/test/official-sources.test.ts`;
  - `backend/test/fixtures/zgz-obras.json`, `zgz-pmr.json` y `zgz-aseos.json`, recortes reales de 3 a 5 elementos cada uno, con un caso inválido incluido.

**Interfaces:**
- Produces:

```ts
export function plainText(html: string | null | undefined): string;   // '' si viene vacío
export type LayerSlug = 'obras' | 'aparcamiento-pmr' | 'aseos';
export interface NormalizedFeature { sourceId: string; lon: number; lat: number; title: string; address: string | null;
  properties: Record<string, string | number | null>; line: { type: 'LineString'; coordinates: [number, number][] } | null; sourceUpdatedAt: string | null }
export interface Source { slug: LayerSlug; name: string; url: string; fetchAll(fetchFn: typeof fetch): Promise<NormalizedFeature[]> } // lanza SourceError
export class SourceError extends Error {}
export const SOURCES: Record<LayerSlug, Source>;
export function todayInMadrid(): string;   // reutilizar el de admin-reports.service si existe, sin duplicar
```

- `properties` por capa, con las claves exactas:
  - obras: `tipo`, `tramo`, `motivo`, `inicio`, `fin` (AAAA-MM-DD) y `observaciones`, recortadas a 400 con «…»;
  - aparcamiento: `plazas`, `horario` y `tipoReserva`;
  - aseos: `horario` y `accesibilidad`.
- `title`:
  - obras: `title`;
  - aparcamiento: «Plaza PMR · {calle_1} {num_calle1}»;
  - aseos: `title`.
- `address`: `calle`, «{calle_1} {num_calle1}» o `calle`, según la capa.

- [ ] **Step 1: Pruebas (fallan)** en `official-sources.test.ts`:
  - `'plainText quita etiquetas, decodifica entidades y colapsa espacios'`: `<p>Lunes&nbsp;a&nbsp;viernes</p><script>x</script> &amp; festivos&#33;` → `Lunes a viernes x & festivos!`.
  - `'obras: normaliza campos, guarda el tramo como line y descarta las terminadas y las que no tienen coordenadas'`.
  - `'aparcamiento: pagina con rows=500&start hasta totalCount'`: con un `fetchFn` simulado de `totalCount` 1236 se hacen 3 peticiones con `start` 0, 500 y 1000.
  - `'aseos: lee la lista equipamiento y limpia horario y accesibilidad'`.
  - `'todas las URLs piden srsname=wgs84'`.
  - `'descarta puntos fuera de Zaragoza'`.
  - `'HTTP 500, JSON inválido o red caída → SourceError'`.
- [ ] **Step 2: Ver que fallan.** `cd backend && npx vitest run test/official-sources.test.ts`
- [ ] **Step 3: Implementar** con `npm run db:generate` para la migración.
- [ ] **Step 4: Verde,** más `npm test` y `npm run lint`.
- [ ] **Step 5: Commit** — `feat(datos): tablas y adaptadores de los datos abiertos del Ayuntamiento`

---

### Task 2: `syncLayer` con salvaguardas

**Files:**
- Create: `backend/src/modules/official/sync.ts` y `backend/test/official-sync.test.ts`.

**Interfaces:**
- Consumes: `SOURCES`, `Source.fetchAll` y `NormalizedFeature` (tarea 1).
- Produces:

```ts
export interface SyncResult { slug: LayerSlug; ok: boolean; count: number; discarded: number; error?: string }
export async function syncLayer(db: Db, source: Source, fetchFn?: typeof fetch): Promise<SyncResult>;
export async function syncAll(db: Db, fetchFn?: typeof fetch): Promise<SyncResult[]>;
```

- Una sincronización buena hace, en una transacción, `DELETE` + `INSERT` de la capa, y fija `synced_at = now()`, `source_updated_at` (el máximo de `sourceUpdatedAt`, o nulo) y `last_error = null`.
- Los errores se guardan en español:
  - «La fuente no respondió (HTTP 500).»;
  - «La fuente devolvió datos no válidos.»;
  - «La fuente no devolvió ningún elemento válido.»;
  - «La fuente devolvió N elementos y la copia anterior tenía M; se conserva la anterior.».

- [ ] **Step 1: Pruebas (fallan)**, con la BD de test y un `Source` falso:
  - `'una sincronización buena sustituye los elementos y fija synced_at'`;
  - `'0 elementos válidos → conserva los anteriores y guarda last_error'`;
  - `'menos del 50 % de la copia anterior → conserva y explica'`;
  - `'SourceError → conserva y guarda el mensaje'`;
  - `'una sincronización buena tras un error limpia last_error'`;
  - `'syncAll sigue con las demás capas si una falla'`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: `npm test` en verde.**
- [ ] **Step 5: Commit** — `feat(datos): sincronización de capas oficiales con salvaguardas`

---

### Task 3: API pública y endpoint de admin

**Files:**
- Create:
  - `backend/src/modules/official/official.routes.ts`, con `officialLayersRoutes({ db })` y `adminOfficialRoutes({ db, jwtSecret, fetchFn? })`;
  - `backend/test/official-api.test.ts`.
- Modify: `backend/src/app.ts`:
  - `/api/official-layers`;
  - `/api/admin/official`;
  - `AppDeps.officialFetch?: typeof fetch`, que se pasa a `syncAll` y por defecto es `fetch`.

**Interfaces:**
- Produces:
  - `GET /api/official-layers` → `{ layers: { slug, name, count, syncedAt, sourceUpdatedAt, sourceUrl, lastError }[] }`, en el orden obras, aparcamiento-pmr, aseos.
  - `GET /api/official-layers/:slug/features` → `{ features: { id, lon, lat, title, address, properties, line }[] }`.
  - `POST /api/admin/official/sync` → `{ results: SyncResult[] }`.

- [ ] **Step 1: Pruebas (fallan)**:
  - `'lista las tres capas con count y fechas; sin sincronizar, syncedAt null y count 0'`;
  - `'features devuelve los puntos de la capa con cabecera Cache-Control public, max-age=3600'`;
  - `'una obra cuyo fin ya pasó no se devuelve aunque siga en la tabla'`;
  - `'slug desconocido → 404 «Capa no encontrada.»'`;
  - `'POST /api/admin/official/sync: admin 200 con results; usuario 403; sin sesión 401'`, con `officialFetch` simulado.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: `npm test` en verde.**
- [ ] **Step 5: Commit** — `feat(datos): API de capas oficiales y actualización desde el Back-Office`

---

### Task 4: Script diario y workflow

**Files:**
- Create:
  - `backend/scripts/sync-official.ts`, con la lógica en `src/modules/official/run-sync.ts` para poder probarla: `runSync(db, fetchFn, log)`, que devuelve el código de salida;
  - `backend/test/official-run-sync.test.ts`;
  - `.github/workflows/sync-official.yml`.
- Modify:
  - `backend/package.json`: `"sync:official": "tsx --env-file-if-exists=../.env scripts/sync-official.ts"`;
  - `README.md`: la sección de datos abiertos con las fuentes y su fecha, y el workflow.

- [ ] **Step 1: Pruebas (fallan)**:
  - `'runSync aplica las migraciones y sincroniza aunque falten las tablas oficiales'`. Antes se ejecuta `DROP TABLE official_features, official_layers` y se borra su fila de `drizzle.__drizzle_migrations`. Ruling permitido si drizzle no deja repetir una migración concreta: probarlo con una BD temporal creada en la prueba.
  - `'devuelve 0 si alguna capa va bien y 1 si fallan todas'`.
  - `'imprime una línea por capa con su resultado'`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.** El workflow sigue el patrón de `keepalive.yml` (checkout, setup-node 22, `npm ci` en backend, `npm run sync:official` con `DATABASE_URL: ${{ secrets.SUPABASE_DATABASE_URL }}`).
- [ ] **Step 4: Prueba real,** si la red de la sesión llega a `www.zaragoza.es`: `DATABASE_URL=postgres://za:za@localhost:5432/zaragoza npm run sync:official`. Debe dar las tres capas con números parecidos a 73, 1236 y 49.
- [ ] **Step 5: `npm test` y lint en verde.**
- [ ] **Step 6: Commit** — `feat(datos): sincronización diaria con GitHub Actions`

---

### Task 5: Capas en el mapa (web)

**Files:**
- Create:
  - `frontend/src/app/core/official/official.models.ts` y `official-layers.service.ts` (+ spec), que cachea por slug durante la sesión;
  - `frontend/src/app/features/map/official-layers/official-layers.ts|html|spec.ts`, el control con las casillas y las listas.
- Modify:
  - `map-view.ts`: `officialFeatures = input<Record<string, OfficialFeature[]>>({})`, una capa Leaflet por slug y la regla del zoom 16;
  - `map.page.html|ts`: el control bajo las pestañas y fuera de ellas, para que se vea en ambas;
  - `new-report.page.ts`: leer los query params `lon`, `lat`, `tipo` y `descripcion` para prellenar.

**Interfaces:**
- Produces:

```ts
export interface OfficialLayer { slug: 'obras' | 'aparcamiento-pmr' | 'aseos'; name: string; count: number; syncedAt: string | null; sourceUpdatedAt: string | null; sourceUrl: string; lastError: string | null }
export interface OfficialFeature { id: number; lon: number; lat: number; title: string; address: string | null; properties: Record<string, string | number | null>; line: { type: 'LineString'; coordinates: [number, number][] } | null }
// OfficialLayersComponent (app-official-layers)
readonly center = input<{ lon: number; lat: number } | null>(null);   // para las 50 más cercanas
readonly changed = output<Record<string, OfficialFeature[]>>();          // capas encendidas → MapView
// MapView
readonly officialFeatures = input<Record<string, OfficialFeature[]>>({});
readonly centerChanged = output<{ lon: number; lat: number; zoom: number }>();
```

- [ ] **Step 1: Pruebas (fallan)**:
  - `official-layers.spec.ts`:
    - `'muestra las tres casillas apagadas con nombre, número y fecha de copia'`;
    - `'capa sin sincronizar → casilla deshabilitada con «(sin datos todavía)»'`;
    - `'encender carga la capa una vez y emite changed; apagar la quita'`;
    - `'la lista de aparcamiento muestra las 50 más cercanas al centro y la nota'`;
    - `'los textos con HTML se muestran como texto'`.
  - `map.page.spec.ts`: `'el control de Datos del Ayuntamiento se ve en ambas pestañas'`.
  - `new-report.page.spec.ts`: `'con ?lon&lat&tipo&descripcion prellena lugar, tipo y descripción'`.
  - e2e `frontend/e2e/official.spec.ts`, con `page.route` de `/api/official-layers` y `/features`:
    - `'encender Obras pinta sus marcadores y el popup muestra tramo, fechas y la fuente'`;
    - `'aparcamiento con zoom de ciudad muestra el aviso de acercarse y no pinta marcadores; al acercar aparecen'`;
    - `'el admin ve «Crear un aviso con esta obra» y lleva a /avisar prellenado; un visitante no lo ve'`;
    - `'axe sin violaciones serias con las tres capas encendidas'`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Los popups se construyen con `escapeHtml` de `core/html.ts`.
  - Los marcadores llevan `keyboard: true` y `alt`/título con el nombre de la capa y el título del punto.
- [ ] **Step 4: Unitarias, lint y e2e en verde.**
- [ ] **Step 5: Commit** — `feat(datos): capas del Ayuntamiento en el mapa con fichas y listas`

---

### Task 6: Tarjeta en el panel admin

**Files:**
- Modify:
  - `frontend/src/app/core/admin/admin-api.service.ts`: `syncOfficial(): Promise<{ results: SyncResult[] }>`;
  - `features/admin/dashboard/dashboard.page.ts` (+ spec).

- [ ] **Step 1: Pruebas (fallan)** en `dashboard.page.spec.ts`:
  - `'muestra una tarjeta «Datos del Ayuntamiento» con número, fecha de copia y último error de cada capa'`;
  - `'«Actualizar ahora» llama a syncOfficial, refresca las capas y anuncia el resultado en role=status'`;
  - `'si una capa falla, su error se muestra en la tarjeta'`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Ejecutar:
  - unitarias, lint y e2e completos;
  - `npx playwright test e2e/official.spec.ts --repeat-each=3 --workers=4 --trace off`;
  - `cd backend && npm test && npm run lint`.

  Todo en verde.
- [ ] **Step 5: Commit** — `feat(datos): estado y actualización de los datos del Ayuntamiento en el Back-Office`
