# Fase 3 — Avisos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** los usuarios registrados avisan de incidencias (obras, ascensor averiado…) con un punto en el mapa, una descripción y una foto opcional. El administrador las acepta o las rechaza desde `/admin`. Los avisos aceptados se ven en el mapa (también en forma de lista) y **las rutas los esquivan**. Los avisos que no se han podido esquivar aparecen en el resultado de la ruta.

**Arquitectura:**
- Una tabla `reports` con un punto PostGIS (`geometry(Point, 4326)`) y una tabla `report_types` sembrada.
- Las fotos se procesan con `sharp`: se reorientan, se redimensionan y se pasan a WebP, lo que elimina el EXIF. Se guardan tras una interfaz `PhotoStorage`: disco local en desarrollo y pruebas, y Supabase Storage (bucket privado) en producción. El navegador nunca recibe rutas internas; las pide a `GET /api/reports/:id/photo`, que comprueba los permisos.
- El cálculo de rutas añade `options.avoid_polygons` (círculos alrededor de los avisos aceptados que bloquean el paso) y devuelve `nearbyReports`, buscados con PostGIS a menos de 30 m del trazado.

**Stack:** el de las fases 1 y 2, más `multer` (subida de ficheros, en memoria) y `sharp`.

**Spec:** `docs/superpowers/specs/2026-11-18-zaragoza-accesible-design.md`. Secciones: §7.1 (avisos en rutas), §7.3 (avisos y ciclo de vida), §7.6 (cola de moderación y avisos aceptados), §9 (accesibilidad), §10 (fotos e imágenes) y §13 fase 3. La gestión de tipos de aviso y de usuarios, y el panel resumen, son de la fase 4.

## Restricciones globales

- Todo lo de las fases 1 y 2 sigue vigente: TypeScript estricto, textos en español, `{ error, details? }`, WCAG 2.1 AA, secretos solo en variables de entorno, y commits en inglés con formato Conventional Commits.
- **Ciclo de vida de un aviso** (§7.3):
  - Estados: `pendiente` → `aceptado` → `resuelto`.
  - **Rechazar = borrar el aviso y su foto**, y sumar 1 a `users.rejected_reports`. No se guarda nada más.
  - Solo un aviso `pendiente` se puede aceptar o rechazar; si no, 409 *"Este aviso ya no está pendiente."*. Solo un aviso `aceptado` se puede resolver; si no, 409 *"Solo se pueden resolver avisos aceptados."*.
- **Fotos:**
  - Formatos JPG, PNG o WEBP, de **hasta 5 MB**. Si no se cumple, 400 *"La foto debe ser JPG, PNG o WEBP de hasta 5 MB."*.
  - Se guardan en WebP, con 1600 px como máximo en el lado mayor, calidad 80 y **sin metadatos**.
  - Nombre aleatorio: `reports/<uuid>.webp`.
  - **Quién puede verlas:** las de avisos `aceptado` o `resuelto`, cualquiera; las de avisos `pendiente`, solo su autor o un administrador. A los demás se responde **404** (no 403), para no revelar que el aviso existe.
- **Descripción:** de 10 a 500 caracteres tras quitar espacios.
- **Ubicación:** dentro de la zona de Zaragoza (`isInZaragoza`). Si no, 400 *"El aviso debe estar dentro de Zaragoza."*.
- **Límite:** `POST /api/reports` admite 10 peticiones cada 15 minutos por IP.
- **Zonas a evitar:**
  - Se crea un círculo de 16 vértices con el `radiusM` del tipo, solo para avisos `aceptado` de tipos con `blocksPath`.
  - Se envían únicamente los que caen dentro del rectángulo origen–destino ampliado 1 km.
  - **Se excluyen los círculos que contienen el origen o el destino.**
- **"Fecha prevista de fin" cumplida:** el aviso **no** se resuelve solo; aparece en el filtro "Revisar" del Back-Office (§7.3).
- **Configuración nueva del back:**
  - `PHOTO_STORAGE` = `local` (por defecto) o `supabase`;
  - `PHOTOS_DIR` (por defecto `./uploads`);
  - con `supabase`, son obligatorias `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`; el bucket es `report-photos`.

## Puntos de revisión

1. **Foto no válida:** demasiado grande, un PDF con extensión `.jpg` o un HEIC de iPhone → 400 con el mensaje literal, sin guardar nada. Se comprueba el contenido real con `sharp`, no solo el tipo MIME. → Tarea 3.
2. **Aviso aceptado justo en el origen o el destino** (la persona está junto a las obras) → la ruta se calcula igualmente, excluyendo ese círculo; nunca da 502 ni "sin ruta". → Tarea 5.
3. **Dos acciones sobre el mismo aviso** (doble clic o dos administradores: aceptar y luego rechazar) → la segunda recibe 409 y no borra un aviso ya aceptado. → Tarea 4.
4. **Rechazo con fallo al borrar la foto** del almacenamiento → el aviso se borra igualmente, el contador sube, se registra el error y la respuesta es 204. Nunca 500, ni un aviso medio borrado. → Tarea 4.
5. **Foto de un aviso pendiente pedida por otra persona** (anónima o registrada) → 404. Si la pide su autor o un administrador → 200, con `Cache-Control: private`. → Tarea 3.

---

## Estructura de ficheros

```
backend/src/
  config.ts                                  # (mod) PHOTO_STORAGE, PHOTOS_DIR, SUPABASE_*
  db/schema.ts                               # (mod) reportTypes, reports, reportStatus
  db/migrations/0003_reports.sql             # tablas, índice GiST y siembra de tipos
  modules/reports/report-types.routes.ts     # GET /api/report-types
  modules/reports/photo-storage.ts           # PhotoStorage, LocalPhotoStorage, SupabasePhotoStorage
  modules/reports/photo.ts                   # processPhoto(buffer) con sharp
  modules/reports/reports.schemas.ts
  modules/reports/reports.service.ts         # createReport, listMine, listActive, getPhoto, moderar…
  modules/reports/reports.routes.ts          # /api/reports/*
  modules/reports/admin-reports.routes.ts    # /api/admin/reports/*
  modules/routing/avoid.ts                   # circlePolygon, buildAvoidPolygons
  modules/routing/routing.service.ts         # (mod) avoid_polygons + nearbyReports
backend/test/
  fixtures/photo.jpg                         # foto pequeña con EXIF (generada con sharp en la prueba)
  reports-*.test.ts, avoid.test.ts
frontend/src/app/
  core/reports/{reports.models.ts, reports-api.service.ts}
  features/map/map-view/                     # (mod) capa de avisos activos
  features/map/active-reports/               # lista accesible "Avisos activos"
  features/map/route-result/                 # (mod) "Avisos en tu ruta"
  features/reports/new-report/               # /avisar
  features/account/my-reports/               # "Mis avisos" en /cuenta
  features/admin/reports/                    # cola de moderación y avisos aceptados
frontend/e2e/reports.spec.ts
```

---

### Task 1: Tablas de avisos, siembra de tipos y `GET /api/report-types`

**Ficheros:**
- Modificar: `backend/src/db/schema.ts`, `backend/test/helpers/db.ts` (`resetDb` vacía también `reports`) y `backend/src/app.ts`.
- Crear: la migración (generada con `npm run db:generate -- --name reports`, más la siembra y el índice añadidos a mano al final) y `backend/src/modules/reports/report-types.routes.ts`.
- Pruebas: `backend/test/report-types.test.ts`.

**Interfaces:**
- Produce:
  - **Tabla `report_types`:**

    | Columna | Tipo |
    |---|---|
    | `id` | serial, clave primaria |
    | `slug` | text, único |
    | `name` | text |
    | `icon` | text (emoji) |
    | `blocksPath` | boolean |
    | `radiusM` | int |
    | `active` | boolean, por defecto `true` |
    | `sortOrder` | int |

  - **Enum `report_status`:** `('pendiente', 'aceptado', 'resuelto')`.
  - **Tabla `reports`:**

    | Columna | Tipo |
    |---|---|
    | `id` | uuid, clave primaria |
    | `userId` | uuid, clave foránea a `users`, **`ON DELETE SET NULL`** |
    | `typeId` | int, clave foránea a `report_types` |
    | `location` | `geometry(Point, 4326)` (`geometry` de drizzle, `mode: 'xy'`) |
    | `description` | text |
    | `photoPath` | text, puede ser nulo |
    | `status` | `report_status`, por defecto `'pendiente'` |
    | `expectedEndDate` | date, puede ser nulo |
    | `acceptedBy` | uuid, puede ser nulo |
    | `acceptedAt` | timestamptz, puede ser nulo |
    | `resolvedAt` | timestamptz, puede ser nulo |
    | `createdAt` | timestamptz, por defecto `now()` |

    Índice `CREATE INDEX reports_location_gix ON reports USING GIST (location)` e índice sobre `status`.
  - **Siembra** (decisión de Claude), en este orden:

    | slug | name | icon | blocksPath | radiusM |
    |---|---|---|---|---|
    | `obras` | Obras | 🚧 | sí | 25 |
    | `ascensor-averiado` | Ascensor averiado | 🛗 | sí | 15 |
    | `acera-cortada` | Acera cortada u obstáculo | ⛔ | sí | 20 |
    | `rampa-danada` | Rampa dañada | ♿ | sí | 10 |
    | `bordillo-sin-rebajar` | Bordillo sin rebajar | ⚠️ | sí | 10 |
    | `semaforo-sonoro` | Semáforo sonoro averiado | 🔇 | no | 0 |
    | `otro` | Otro problema | ℹ️ | no | 0 |

  - **`GET /api/report-types`** (público) → `{ types: PublicReportType[] }`, solo los activos y en orden. El tipo es `PublicReportType = { slug, name, icon, blocksPath }`.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('GET /api/report-types devuelve los 7 tipos sembrados en orden', ...)   // slugs exactos de la tabla; obras.blocksPath true; otro.blocksPath false
it('no incluye tipos inactivos', ...)
it('al borrar un usuario sus avisos quedan con userId null', ...)          // insertar aviso a mano, borrar usuario, comprobar
it('la columna location guarda lon/lat y ST_DWithin funciona en metros', ...)  // dos avisos a ~20 m y ~200 m; ST_DWithin(::geography, 50) → solo el primero
```

- [ ] **Paso 2:** ejecutar `cd backend && npm test`. Resultado esperado: FALLA.
- [ ] **Paso 3:** implementar el esquema, la migración con la siembra (`ON CONFLICT (slug) DO NOTHING`) y la ruta.
- [ ] **Paso 4:** ejecutar `npm test && npm run lint`. Resultado esperado: PASA.
- [ ] **Paso 5:** commit `feat: add report types and reports tables with PostGIS location`.

---

### Task 2: Procesado y almacenamiento de fotos

**Ficheros:**
- Crear: `backend/src/modules/reports/photo.ts` y `backend/src/modules/reports/photo-storage.ts`.
- Modificar: `backend/src/config.ts`, `.env.example` y `.gitignore` (`backend/uploads/`).
- Dependencias: `sharp` y `multer` con `@types/multer`.
- Pruebas: `backend/test/photo.test.ts`, `backend/test/photo-storage.test.ts` y `backend/test/config.test.ts` (ampliar).

**Interfaces:**
- Produce:
  - **`processPhoto(input: Buffer): Promise<Buffer>`.** Usa `sharp(input).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 })`. Si `sharp` no reconoce el formato o este no es `jpeg`, `png` o `webp`, lanza `HttpError(400, mensaje de foto)`.
  - **`interface PhotoStorage`**, con los métodos:
    - `save(data: Buffer): Promise<string>`, que devuelve la ruta `reports/<uuid>.webp`;
    - `read(path: string): Promise<Buffer | null>`;
    - `remove(path: string): Promise<void>`.
  - **`LocalPhotoStorage(dir: string)`**, que guarda en disco y crea la carpeta si no existe.
  - **`SupabasePhotoStorage({ url, serviceRoleKey, bucket = 'report-photos', fetchFn = fetch })`**, que usa la API REST de Storage:
    - guardar: `POST {url}/storage/v1/object/{bucket}/{path}` con `Content-Type: image/webp`;
    - leer: `GET {url}/storage/v1/object/{bucket}/{path}`, y un 404 devuelve `null`;
    - borrar: `DELETE {url}/storage/v1/object/{bucket}` con `{ prefixes: [path] }`.

    Las cabeceras son `Authorization: Bearer <key>` y `apikey: <key>`. Cualquier fallo que no sea 2xx (ni 404 en `read`) lanza `Error`.
  - **`createPhotoStorage(config): PhotoStorage`.**
  - **`Config`** gana `photoStorage: 'local' | 'supabase'`, `photosDir: string`, `supabaseUrl?` y `supabaseServiceRoleKey?`. Con `PHOTO_STORAGE=supabase` y alguna de las dos variables vacía, se lanza un error que nombra la que falta.
  - **`AppDeps`** gana `photos?: PhotoStorage`. Por defecto `createPhotoStorage(config)`; las pruebas pasan un `LocalPhotoStorage` en una carpeta temporal.

- [ ] **Paso 1: pruebas que fallan**

```ts
// photo
it('convierte un JPG con EXIF (GPS) en WebP sin metadatos', ...)       // generar con sharp un JPG 2400x1200 .withMetadata({ exif: { IFD0: { Copyright: 'x' } } })
  // resultado: sharp(out).metadata() → format 'webp', width 1600, exif undefined
it('no agranda fotos pequeñas', ...)                                     // 300x200 → 300x200
it('rechaza un PDF o texto con 400 y el mensaje literal', ...)
it('rechaza un GIF (formato no permitido)', ...)
// storage
it('LocalPhotoStorage guarda, lee y borra; read de algo inexistente → null', ...)
it('SupabasePhotoStorage envía las URLs y cabeceras correctas', ...)    // fetchFn falso que registra las llamadas
it('SupabasePhotoStorage.read devuelve null con 404 y lanza con 500', ...)
// config
it('PHOTO_STORAGE=supabase sin SUPABASE_SERVICE_ROLE_KEY → error que la nombra', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde (`npm test && npm run lint`).
- [ ] **Paso 5:** commit `feat: add photo processing and pluggable photo storage`.

---

### Task 3: API de avisos para usuarios

**Ficheros:**
- Crear: `backend/src/modules/reports/{reports.schemas.ts, reports.service.ts, reports.routes.ts}`.
- Modificar: `backend/src/app.ts`.
- Pruebas: `backend/test/reports-api.test.ts`.

**Interfaces:**
- Consume: `requireAuth`, `isInZaragoza`, `processPhoto` y `PhotoStorage`.
- Produce:
  - **Tipo `PublicReport`:**

    ```ts
    type PublicReport = {
      id: string; type: PublicReportType; lon: number; lat: number;
      description: string; status: 'pendiente' | 'aceptado' | 'resuelto';
      hasPhoto: boolean; expectedEndDate: string | null; createdAt: string;
    };
    ```

  - **`POST /api/reports`** (`requireAuth`, `multipart/form-data`). Campos: `type` (slug), `lon`, `lat`, `description` y `photo` (opcional, `multer.memoryStorage()` con `limits.fileSize` de 5 MB). Si el fichero supera el tamaño, 400 con el mensaje de foto.
    - Éxito: 201 con `PublicReport` en estado `pendiente`.
    - Errores: 400 (validación; tipo inexistente o inactivo, *"Tipo de aviso no válido."*; fuera de Zaragoza); 401 y 403 (sesión o bloqueo); 429 (límite).
    - La foto se procesa **antes** de insertar. Si la inserción falla, se borra la foto guardada.
  - **`GET /api/reports/mine`** (`requireAuth`) → `{ reports: PublicReport[] }` con los del usuario, del más nuevo al más antiguo. Los rechazados no aparecen, porque se borraron.
  - **`GET /api/reports/active`** (público) → `{ reports: PublicReport[] }` solo con los `aceptado`. Nunca incluye datos del autor.
  - **`GET /api/reports/:id/photo`** → los bytes WebP, con `Content-Type: image/webp` y `Cache-Control: private, max-age=300`, según las reglas de visibilidad de las restricciones globales. Si el aviso no existe, no tiene foto o no hay permiso: 404 *"Foto no encontrada."*. El token es opcional: se usa un `optionalAuth` que, sin cabecera, no falla.

- [ ] **Paso 1: pruebas que fallan** (con `LocalPhotoStorage` en una carpeta temporal y un JPG generado con `sharp`)

```ts
it('crea un aviso pendiente con foto y lo devuelve sin datos del autor', ...)   // 201; status 'pendiente'; hasPhoto true; sin userId en la respuesta
it('crea un aviso sin foto', ...)
it('rechaza una foto de 6 MB o un PDF renombrado a .jpg con 400 y no guarda nada', ...)   // tabla reports vacía y carpeta de fotos vacía
it('rechaza ubicación fuera de Zaragoza, tipo desconocido y descripción < 10 caracteres con 400', ...)
it('sin sesión → 401; usuario bloqueado → 403', ...)
it('GET /mine devuelve solo los avisos del usuario, del más nuevo al más antiguo', ...)
it('GET /active devuelve solo los aceptados', ...)                    // pasar uno a 'aceptado' con UPDATE directo
it('foto de aviso pendiente: autor 200, admin 200, otro usuario 404, anónimo 404', ...)
it('foto de aviso aceptado: anónimo 200 con Content-Type image/webp y Cache-Control private', ...)
it('más de 10 avisos en 15 minutos → 429', ...)                       // AppDeps.reportRateLimit: 2 en la prueba
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add report creation, my reports, active reports and protected photos`.

---

### Task 4: Moderación de avisos (Back-Office)

**Ficheros:**
- Crear: `backend/src/modules/reports/admin-reports.routes.ts`.
- Modificar: `backend/src/modules/reports/reports.service.ts` y `backend/src/app.ts`.
- Pruebas: `backend/test/admin-reports.test.ts`.

**Interfaces:**
- Consume: `requireAuth`, `requireRole('admin')` y `PhotoStorage`.
- Produce, bajo `/api/admin/reports` (solo administradores):
  - **Tipo `AdminReport`:** `PublicReport & { author: { id: string; name: string; email: string; rejectedReports: number } | null; acceptedAt: string | null; resolvedAt: string | null }`.
  - **`GET /?status=pendiente|aceptado|resuelto|revisar`** → `{ reports: AdminReport[] }`:
    - `pendiente`: del más antiguo al más nuevo (la cola por orden de llegada);
    - el resto: del más nuevo al más antiguo;
    - `revisar`: los `aceptado` con `expectedEndDate < hoy` (fecha en Europe/Madrid).
  - **`POST /:id/accept`**, con cuerpo `{ expectedEndDate?: 'YYYY-MM-DD' }`; la fecha debe ser hoy o posterior. Pone `status = 'aceptado'`, `acceptedBy` y `acceptedAt`. Responde 200 con `AdminReport`.
  - **`POST /:id/reject`** → 204. En una transacción: `DELETE` del aviso y `rejected_reports + 1` al autor, si existe. Después, `photos.remove()` en un `try/catch` que solo registra el error.
  - **`POST /:id/resolve`** → 200. Pone `status = 'resuelto'` y `resolvedAt`.
  - **`DELETE /:id`** → 204. Borra en cualquier estado, junto con la foto, **sin** sumar al contador.
  - **Errores:** 404 *"Aviso no encontrado."*; 409 con los textos de las restricciones globales. Las transiciones son atómicas: `UPDATE … WHERE id = $1 AND status = 'pendiente' RETURNING *`; si no devuelve filas, se distingue entre 404 y 409.
  - `GET /:id/photo` reutiliza la ruta pública de la Tarea 3, que ya permite al administrador.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('la cola pendiente se ordena del más antiguo al más nuevo e incluye autor y rejectedReports', ...)
it('aceptar con fecha de fin pasa a aceptado y aparece en /api/reports/active', ...)
it('aceptar con fecha pasada → 400', ...)
it('rechazar borra el aviso y su foto y suma 1 a rejected_reports del autor', ...)
it('rechazar un aviso ya aceptado → 409 y el aviso sigue existiendo', ...)
it('aceptar dos veces → la segunda 409', ...)
it('si borrar la foto falla, el rechazo responde 204 y el aviso no existe', ...)  // PhotoStorage cuyo remove lanza
it('resolver solo avisos aceptados; resuelto desaparece de /active', ...)
it('filtro revisar devuelve aceptados con fecha de fin anterior a hoy', ...)
it('DELETE borra en cualquier estado sin tocar rejected_reports', ...)
it('un usuario normal recibe 403 en todas las rutas', ...)
it('id que no es uuid o inexistente → 404', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add report moderation endpoints for admins`.

---

### Task 5: Las rutas esquivan los avisos aceptados y muestran los cercanos

**Ficheros:**
- Crear: `backend/src/modules/routing/avoid.ts`.
- Modificar: `backend/src/modules/routing/{route-params.ts, routing.service.ts, route-analysis.ts}`.
- Pruebas: `backend/test/avoid.test.ts` y `backend/test/routes-api.test.ts` (ampliar).

**Interfaces:**
- Consume: la tabla `reports` y `buildDirectionsBody` (fase 2).
- Produce:
  - **`circlePolygon(center: LonLat, radiusM: number, vertices = 16): [number, number][]`**, un anillo cerrado. Se aproxima a metros con `111320 · cos(lat)` para la longitud y `110540` para la latitud.
  - **`buildAvoidPolygons(db, from, to): Promise<GeoJSON.MultiPolygon | null>`.** Toma los avisos `aceptado` de tipos con `blocksPath` dentro del rectángulo origen–destino ampliado 1 km. Excluye los avisos cuyo círculo contiene `from` o `to` (con `ST_DWithin(location::geography, punto::geography, radiusM)`). Si no queda ninguno, devuelve `null`.
  - **`buildDirectionsBody(…, avoid?: MultiPolygon | null)`:** cuando `avoid` existe, añade `options.avoid_polygons = avoid` en **todos** los niveles de la cadena de alternativas, conservando las `restrictions` cuando las haya.
  - **`RouteResult`** gana `nearbyReports: PublicReport[]`: los avisos `aceptado` (de cualquier tipo) a menos de 30 m del trazado, con `ST_DWithin(location::geography, ST_GeomFromGeoJSON(<línea>)::geography, 30)`. Va vacío si no hay ninguno.

- [ ] **Paso 1: pruebas que fallan**

```ts
// avoid
it('circlePolygon devuelve 17 puntos (anillo cerrado) a ~radiusM del centro', ...)
it('buildAvoidPolygons incluye solo aceptados de tipos que bloquean, dentro del rectángulo ampliado', ...)
  // aceptado obras (sí), pendiente obras (no), aceptado semaforo-sonoro (no), aceptado obras en Utebo a 10 km (no)
it('excluye el círculo que contiene el origen', ...)                    // obras aceptadas a 5 m del origen → null
// routes-api (FakeOrs registra el body)
it('con un aviso aceptado de obras, ORS recibe avoid_polygons junto a las restricciones', ...)
it('las alternativas (wheelchair-basic y walking) también llevan avoid_polygons', ...)
it('sin avisos aceptados no se envía avoid_polygons', ...)
it('nearbyReports incluye un aviso aceptado a 10 m del trazado y no uno a 200 m', ...)  // usar la geometría de ors-wheelchair-ok.json
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5: comprobación real.** Con el back local y ORS real (`NODE_USE_ENV_PROXY=1`):
  1. crear y aceptar unas obras en `(-0.8838, 41.6495)`;
  2. pedir la ruta plaza España → plaza Aragón con silla de ruedas;
  3. comprobar que la distancia pasa de unos 958 m a unos 1.160 m y que el trazado queda a más de 25 m de las obras;
  4. anotar el resultado en el ledger.
- [ ] **Paso 6:** commit `feat: avoid accepted blocking reports in routes and list nearby ones`.

---

### Task 6: Avisos en el mapa (front): capa, lista accesible y "Avisos en tu ruta"

**Ficheros:**
- Crear: `frontend/src/app/core/reports/{reports.models.ts, reports-api.service.ts}` y `frontend/src/app/features/map/active-reports/active-reports.ts|html`, cada uno con su spec.
- Modificar: `features/map/map-view/map-view.ts` (entrada `reports`), `features/map/map.page.*`, `features/map/route-result/route-result-panel.*` y `core/routing/routing.models.ts` (`nearbyReports`).

**Interfaces:**
- Consume: las Tareas 3 y 5.
- Produce:
  - **`ReportsApiService`**, con los métodos:
    - `types()`, `active()`, `mine()`;
    - `create(form: FormData)`;
    - `photoUrl(id): string`, que devuelve `${apiUrl}/reports/${id}/photo`;
    - `adminList(status)`, `accept(id, expectedEndDate?)`, `reject(id)`, `resolve(id)`, `remove(id)`;
    - `photoBlobUrl(id)`, que pide la foto con `HttpClient` (`responseType: 'blob'`) para que el interceptor añada el token, y devuelve `URL.createObjectURL`. Se usa para fotos que requieren sesión.
  - **`MapView`** gana la entrada `reports: PublicReport[]`. Cada aviso se pinta como `L.marker` con un `L.divIcon` del emoji del tipo, con fondo blanco, borde y 32×32 px, y un tooltip con nombre y descripción.
  - **`ActiveReportsList`:** un `<details>` con `<summary>Avisos activos en el mapa (N)</summary>` y una lista con tipo, descripción y fecha prevista de fin. Es la alternativa en texto a la capa del mapa (§9).
  - **"Avisos en tu ruta":** en `RouteResultPanel`, si `nearbyReports.length > 0`, un `<h3>Avisos en tu ruta</h3>` con la lista. Si los hay, el resumen dice además *"Hay N avisos cerca de tu ruta."*.
  - **`MapPage`** carga `active()` al iniciar. Si falla, no bloquea el mapa: muestra un aviso discreto, *"No se han podido cargar los avisos."*.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('ActiveReportsList muestra "Avisos activos en el mapa (2)" y cada aviso con su tipo y descripción', ...)
it('ActiveReportsList sin avisos dice "No hay avisos activos."', ...)
it('RouteResultPanel lista "Avisos en tu ruta" cuando nearbyReports no está vacío', ...)
it('MapPage carga los avisos activos y se los pasa a MapView', ...)       // stub de MapView con input reports
it('si active() falla, el mapa sigue usable y avisa "No se han podido cargar los avisos."', ...)
it('ReportsApiService.create envía FormData a POST /reports', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde (`npx ng test --watch=false && npx ng lint`).
- [ ] **Paso 5:** commit `feat: show active reports on the map and near the route`.

---

### Task 7: Página "Avisar de un problema" (`/avisar`)

**Ficheros:**
- Crear: `frontend/src/app/features/reports/new-report/new-report.page.ts|html` con su spec.
- Modificar: `app.routes.ts` (`'avisar'`, con `authGuard`; título "Avisar de un problema · Zaragoza Accesible") y `app.html` (enlace "Avisar de un problema" en la navegación cuando hay sesión).

**Interfaces:**
- Consume: `ReportsApiService`, `PlaceAutocomplete` y `MapView` (fase 2).
- Produce:
  - Una página con `<h1>Avisar de un problema</h1>` y un formulario con:
    1. `<select>` **"Tipo de problema"** (de `types()`);
    2. **"Lugar"**: un `PlaceAutocomplete` (`inputId` `lugar`), más los botones "Usar mi ubicación" y "Marcar en el mapa", y un `MapView` en modo elegir punto. El punto elegido se ve como marcador de destino;
    3. `<textarea>` **"Descripción"**, de 10 a 500 caracteres, con contador *"N/500"* asociado mediante `aria-describedby`;
    4. `<input type="file" accept="image/jpeg,image/png,image/webp">` **"Foto (opcional)"**, con el texto de ayuda *"JPG, PNG o WEBP, hasta 5 MB. Se eliminan los datos de ubicación de la foto."*. Si el fichero no cumple, se valida en el cliente y se muestra el error en el campo.
  - Tras enviar, aparece en `role="status"` el texto *"¡Gracias! Tu aviso está pendiente de revisión. Lo verás en «Mis avisos»."*, con un enlace a `/cuenta#mis-avisos`, y el formulario se vacía.
  - Errores del API en `role="alert"`. El botón dice "Enviando…" mientras espera y siempre se rehabilita.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('cada campo tiene label; el contador está enlazado con aria-describedby', ...)
it('sin lugar o con descripción corta muestra errores de campo y no envía', ...)
it('una foto de 6 MB o de tipo GIF muestra el error y no envía', ...)
it('envía FormData con type, lon, lat, description y photo', ...)
it('tras enviar muestra el mensaje en role=status y vacía el formulario', ...)
it('un 400 del API se muestra en role=alert y el botón se rehabilita', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add accessible report submission page`.

---

### Task 8: "Mis avisos" en "Mi cuenta"

**Ficheros:**
- Crear: `frontend/src/app/features/account/my-reports/my-reports.ts|html` con su spec.
- Modificar: `features/account/account.page.ts`.

**Interfaces:**
- Produce: `<h2 id="mis-avisos">Mis avisos</h2>` con una lista del más nuevo al más antiguo. Cada elemento muestra:
  - el tipo y la fecha;
  - una insignia de estado, en texto y no solo por color: "Pendiente de revisión", "Aceptado" o "Resuelto";
  - la descripción;
  - la miniatura, si tiene foto (con `photoBlobUrl`, porque la foto pendiente requiere sesión, y `alt` = *"Foto del aviso: <tipo>"*).

  Sin avisos: *"Todavía no has enviado ningún aviso."*, con un enlace a `/avisar`.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('lista los avisos con su estado en texto', ...)
it('sin avisos muestra el texto y el enlace a /avisar', ...)
it('las fotos usan photoBlobUrl y tienen alt descriptivo', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: show my reports in the account page`.

---

### Task 9: Moderación en el Back-Office (`/admin/avisos`)

**Ficheros:**
- Crear: `frontend/src/app/features/admin/reports/admin-reports.page.ts|html` con su spec.
- Modificar: `features/admin/admin.routes.ts` (hija `avisos`, con título "Avisos · Administración") y `features/admin/dashboard/` (enlace "Moderar avisos" y una navegación del área de administración `<nav aria-label="Administración">` con "Panel" y "Avisos").

**Interfaces:**
- Consume: los métodos de administración de `ReportsApiService`.
- Produce:
  - `<h1>Avisos</h1>` y pestañas accesibles (botones con `aria-pressed`): "Pendientes (N)", "Aceptados", "Revisar (fecha cumplida)" y "Resueltos".
  - Cada aviso se muestra en una tarjeta con: tipo, fecha, descripción, autor (nombre, email y *"N avisos rechazados antes"*), foto (con `photoBlobUrl`), coordenadas y un enlace *"Ver en el mapa"* a `/?lon=…&lat=…`.
  - **Pendientes:** un campo opcional "Fecha prevista de fin" (`type="date"`), y los botones "Aceptar" y "Rechazar". **Rechazar pide confirmación** con un diálogo `<dialog>` nativo, con el foco dentro y Escape para cancelar: *"¿Rechazar y borrar este aviso? Esta acción no se puede deshacer."*.
  - **Aceptados y Revisar:** los botones "Marcar como resuelto" y "Eliminar", este también con confirmación.
  - Tras cada acción, el aviso desaparece de la lista y se anuncia el resultado en `role="status"`: *"Aviso aceptado."*, *"Aviso rechazado y borrado."*, etc. Un 409 se muestra en `role="alert"` y la lista se recarga.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('muestra la cola pendiente con autor y avisos rechazados antes', ...)
it('Aceptar envía la fecha elegida y anuncia "Aviso aceptado."', ...)
it('Rechazar pide confirmación; Cancelar no llama al API; Confirmar sí', ...)
it('un 409 se muestra en role=alert y recarga la lista', ...)
it('la pestaña Revisar pide status=revisar', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add report moderation pages to the back office`.

---

### Task 10: Pruebas de extremo a extremo, accesibilidad y despliegue de la fase

**Ficheros:**
- Crear: `frontend/e2e/reports.spec.ts`.
- Modificar: `frontend/e2e/a11y.spec.ts`, `frontend/playwright.config.ts` (back de e2e con `PHOTO_STORAGE=local` y `PHOTOS_DIR` en una carpeta temporal), `render.yaml` (`PHOTO_STORAGE=supabase`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` con `sync: false`) y `README.md` (Supabase Storage y variables nuevas).

- [ ] **Paso 1: pruebas**

```ts
test('flujo completo: usuario avisa con foto → admin acepta → el aviso aparece en el mapa y en la ruta', ...)
  // registra un usuario; /avisar con lugar elegido por autocompletado (simulado) y una foto JPG pequeña;
  // "Mis avisos" muestra "Pendiente de revisión"; login admin → /admin/avisos → Aceptar;
  // en "/" la lista "Avisos activos en el mapa (1)"; /api/routes simulado con nearbyReports → "Avisos en tu ruta"
test('admin rechaza → el aviso desaparece de "Mis avisos"', ...)
test('teclado: el diálogo de rechazo atrapa el foco y Escape lo cierra', ...)
// a11y: axe en /avisar, /cuenta (con avisos) y /admin/avisos (con un pendiente)
```

- [ ] **Paso 2:** ejecutar `npm run e2e -- --trace off` y además `--repeat-each=4 --workers=4` (aprendido en la fase 2). Resultado esperado: PASA siempre.
- [ ] **Paso 3:** commit `test: add e2e and accessibility checks for reports` y `chore: configure Supabase photo storage for production`.
- [ ] **Paso 4 👤 (Diego), antes de fusionar:**
  1. En Supabase, en **Storage → New bucket**, crear `report-photos` como **privado**.
  2. En **Project Settings → API**, copiar la URL del proyecto y la clave **service_role**. Es secreta: no la pegues en el chat.
  3. En Render, en **Environment**, añadir `PHOTO_STORAGE=supabase`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`, y desplegar.
  4. Comprobar `/api/health`.
- [ ] **Paso 5:** fusionar en `main`. Después, comprobar en producción que se puede crear un aviso con foto y que el administrador lo ve.
