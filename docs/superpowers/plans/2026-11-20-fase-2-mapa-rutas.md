# Fase 2 — Mapa y rutas por perfil: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** en la portada, una persona elige origen y destino en Zaragoza (escribiendo, pulsando en el mapa o con "mi ubicación") y un perfil de movilidad. Obtiene la ruta dibujada en el mapa con distancia y tiempo, la lista de pasos en texto, los avisos si la ruta no cumple su perfil y un aviso de fiabilidad de los datos. Los usuarios registrados guardan su perfil y sus ajustes.

**Arquitectura:**
- El back es un proxy fino y validado sobre OpenRouteService (ORS, en `api.heigit.org`). La clave nunca llega al navegador.
- Los perfiles de movilidad son datos en la base (tabla `mobility_profiles`), sembrados por migración, que se traducen a parámetros de ORS.
- Si ninguna ruta cumple el perfil, el back prueba alternativas cada vez menos exigentes y devuelve la mejor con `status: 'fallback'` y la lista de problemas.
- El front usa Leaflet solo dentro de un componente `MapView`. Todo lo demás (formulario, autocompletado y resultados) es Angular puro y accesible.

**Stack:** el de la fase 1, más Leaflet 1.9 con teselas de OpenStreetMap.

**Spec:** `docs/superpowers/specs/2026-11-18-zaragoza-accesible-design.md`. Secciones: §6 perfiles, §7.1 mapa y rutas, §7.4 fiabilidad, §7.5 perfil de usuario, §8.1 ORS, §8.2 OpenStreetMap, §9 accesibilidad y §13 fase 2.

## Restricciones globales

- Todo lo de la fase 1 sigue vigente: TypeScript estricto, textos y errores en español, `{ error, details? }`, WCAG 2.1 AA, secretos solo en variables de entorno, y commits en inglés con formato Conventional Commits.
- **ORS:**
  - URL base en `ORS_BASE_URL`, por defecto `https://api.heigit.org`. Las rutas usan `/openrouteservice/v2/directions/{perfil}/geojson`; la geocodificación, `/pelias/v1/autocomplete` y `/pelias/v1/reverse`.
  - La clave va en `ORS_API_KEY` y se envía en la cabecera `Authorization: <clave>`. **Todas las llamadas pasan por el back.**
  - Si falta `ORS_API_KEY`, el back no arranca. Para desarrollo local en este entorno, el proxy inyecta la clave; basta con `ORS_API_KEY=proxy-injected`.
- **Zona de Zaragoza:** rectángulo `lon -1.10 a -0.70` y `lat 41.45 a 41.80`. El punto de enfoque de la búsqueda es `(-0.8773, 41.6561)`.
- **Peticiones a ORS:**
  - Cada petición de ruta lleva `instructions: true`, `language: 'es'`, `units: 'm'`, `extra_info: ['waytype', 'steepness', 'surface']` y `radiuses: [100, 100]`.
  - El tiempo máximo de espera de cada llamada es de **10 s**.
- **Límites por IP:** `POST /api/routes` admite 30 peticiones cada 5 minutos; `/api/geocode*`, 60 por minuto. Los límites de ORS son 40 por minuto y 2000 rutas al día.
- **Mapa:** Leaflet con teselas `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, atribución visible "© OpenStreetMap contributors", centro `(41.6561, -0.8773)` y zoom 14. Los marcadores son `L.circleMarker`, sin imágenes.
- **Texto de fiabilidad**, literal de §7.4: *"Ruta calculada con datos de OpenStreetMap y avisos de la comunidad. Algunos tramos pueden no tener información de accesibilidad completa."*
- **El mapa nunca es la única vía:** toda ruta tiene su lista de pasos en un `<ol>`, y todo lo que se hace pulsando en el mapa se puede hacer también escribiendo.

## Puntos de revisión

1. **Un punto fuera de Zaragoza** (por ejemplo, "mi ubicación" desde otra ciudad) → 400 con *"El origen y el destino deben estar dentro de Zaragoza."*. El formulario lo muestra y no envía la petición a ORS. → Tarea 3 (back) y Tarea 7 (front).
2. **ORS saturado (429), caído o lento (más de 10 s)** → 503 *"El servicio de rutas está saturado. Inténtalo en un minuto."* o 502 *"No se ha podido calcular la ruta ahora mismo. Inténtalo de nuevo."*. Nunca un 500, y el botón se rehabilita. → Tareas 2, 3 y 7.
3. **Escribir rápido en el autocompletado:** no se busca con menos de 3 caracteres, se espera 300 ms y una respuesta antigua nunca sustituye a una más nueva. → Tarea 6.
4. **Geolocalización denegada o no disponible** → mensaje *"No se ha podido obtener tu ubicación. Escribe la dirección o márcala en el mapa."*, y el resto del formulario sigue usable. → Tarea 7.
5. **No hay ruta que cumpla el perfil:** se devuelve la menos exigente con `status: 'fallback'`. El front la anuncia en `role="alert"` y **nunca** la presenta como accesible. Si no hay ninguna ruta posible: 404 *"No hay ninguna ruta a pie entre esos puntos."*. → Tareas 3 y 7.

---

## Estructura de ficheros

```
backend/src/
  config.ts                                 # (mod) ORS_API_KEY, ORS_BASE_URL
  db/schema.ts                              # (mod) mobility_profiles, user_mobility
  db/migrations/0002_mobility.sql           # tablas y siembra de los 5 perfiles
  modules/profiles/profiles.routes.ts       # GET /api/profiles
  modules/routing/zaragoza.ts               # ZARAGOZA_BBOX, isInZaragoza()
  modules/routing/ors-client.ts             # createOrsClient(): directions, autocomplete, reverse
  modules/routing/route-params.ts           # buildDirectionsBody(profile, overrides, from, to, level)
  modules/routing/route-analysis.ts         # toRouteResult(orsGeojson, ...) y avisos
  modules/routing/routing.service.ts        # computeRoute() con la cadena de alternativas
  modules/routing/routing.routes.ts         # POST /api/routes, GET /api/geocode, GET /api/geocode/reverse
  modules/me/mobility.routes.ts             # GET/PUT /api/me/mobility
backend/test/
  fixtures/ors-*.json                       # respuestas reales de ORS capturadas (Tarea 2)
  helpers/fake-ors.ts                       # OrsClient falso para las pruebas
  *.test.ts
frontend/src/app/
  core/routing/routing.models.ts            # tipos compartidos del front (copiados del contrato del API)
  core/routing/routing-api.service.ts
  features/map/map.page.ts|html             # sustituye a HomePage en ''
  features/map/place-autocomplete/          # combobox accesible
  features/map/map-view/                    # único sitio que importa Leaflet
  features/map/route-result/                # resumen, avisos, pasos y fiabilidad
  features/account/mobility-settings/       # formulario en "Mi cuenta"
frontend/e2e/map.spec.ts                    # con el API simulado mediante page.route
```

---

### Task 1: Perfiles de movilidad en la base de datos y `GET /api/profiles`

**Ficheros:**
- Modificar: `backend/src/db/schema.ts`, `backend/src/config.ts`, `backend/src/app.ts`, `backend/test/helpers/test-app.ts`, `.env.example`.
- Crear: la migración generada para las tablas, más el SQL de siembra añadido a esa misma migración. Crear también `backend/src/modules/profiles/profiles.routes.ts`.
- Pruebas: `backend/test/profiles.test.ts` y `backend/test/config.test.ts` (ampliar).

**Interfaces:**
- Produce:
  - **Tipos:**
    - `ProfileSettings = { orsProfile: 'wheelchair' | 'foot-walking'; maxInclinePct?: number; maxKerbM?: number; preference?: 'recommended' | 'shortest' }`
    - `MobilityOverrides = { maxInclinePct?: number; maxKerbM?: number }`
  - **Tabla `mobility_profiles`:**

    | Columna | Tipo |
    |---|---|
    | `id` | serial, clave primaria |
    | `slug` | text, único |
    | `name` | text |
    | `icon` | text (emoji) |
    | `description` | text |
    | `settings` | jsonb (`ProfileSettings`) |
    | `active` | boolean, por defecto `true` |
    | `sortOrder` | int |

  - **Tabla `user_mobility`:**

    | Columna | Tipo |
    |---|---|
    | `userId` | uuid, clave primaria y clave foránea a `users`, `ON DELETE CASCADE` |
    | `profileId` | int, clave foránea a `mobility_profiles` |
    | `overrides` | jsonb (`MobilityOverrides`), por defecto `{}` |

  - **Siembra** (de §6). Todos con `active = true`; el orden es el de la tabla:

    | slug | name | icon | settings |
    |---|---|---|---|
    | `silla-ruedas` | Silla de ruedas | ♿ | `{orsProfile:'wheelchair', maxInclinePct:6, maxKerbM:0.03}` |
    | `carrito` | Carrito de bebé | 👶 | `{orsProfile:'wheelchair', maxInclinePct:8, maxKerbM:0.06}` |
    | `persona-mayor` | Persona mayor | 🧓 | `{orsProfile:'wheelchair', maxInclinePct:6, maxKerbM:0.06, preference:'shortest'}` |
    | `muletas-andador` | Muletas o andador | 🩼 | `{orsProfile:'wheelchair', maxInclinePct:6, maxKerbM:0.03}` |
    | `baja-vision` | Ceguera o baja visión | 🦯 | `{orsProfile:'foot-walking'}` |

  - **`GET /api/profiles`** (público) → `{ profiles: PublicProfile[] }`, solo los activos y ordenados por `sortOrder`. El tipo es `PublicProfile = { slug, name, icon, description, settings }`.
  - **`Config`** gana `orsApiKey: string` (obligatorio; si falta, error que nombra `ORS_API_KEY`) y `orsBaseUrl: string`, por defecto `'https://api.heigit.org'`.
  - **`resetDb`** también vacía `user_mobility`, pero **no** `mobility_profiles`, porque son datos sembrados.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('loadConfig falla si falta ORS_API_KEY', ...)                    // toThrow(/ORS_API_KEY/)
it('GET /api/profiles devuelve los 5 perfiles sembrados en orden', ...)
  // slugs === ['silla-ruedas','carrito','persona-mayor','muletas-andador','baja-vision']
  // profiles[0].settings toEqual { orsProfile:'wheelchair', maxInclinePct:6, maxKerbM:0.03 }
it('GET /api/profiles no incluye perfiles inactivos', ...)            // UPDATE active=false WHERE slug='carrito' → 4 perfiles; restaurar al final
```

- [ ] **Paso 2:** ejecutar `cd backend && npm test`. Resultado esperado: FALLA.
- [ ] **Paso 3:** implementar.
  - Esquema y migración con `npm run db:generate -- --name mobility`.
  - Añadir los `INSERT ... ON CONFLICT (slug) DO NOTHING` de la siembra al final del SQL generado.
  - Añadir `ORS_API_KEY=` y `ORS_BASE_URL=https://api.heigit.org` a `.env.example`.
  - En `.env` local, `ORS_API_KEY=proxy-injected`.
- [ ] **Paso 4:** ejecutar `npm test && npm run lint`. Resultado esperado: PASA.
- [ ] **Paso 5:** commit `feat: add mobility profiles table, seed and public endpoint`.

---

### Task 2: Cliente de ORS, parámetros por perfil y análisis de la ruta

**Ficheros:**
- Crear: `backend/src/modules/routing/{zaragoza.ts, ors-client.ts, route-params.ts, route-analysis.ts}`, `backend/test/fixtures/` y `backend/test/helpers/fake-ors.ts`.
- Pruebas: `backend/test/route-params.test.ts`, `backend/test/route-analysis.test.ts` y `backend/test/ors-client.test.ts`.

**Interfaces:**
- Consume: `ProfileSettings` y `MobilityOverrides` (Tarea 1).
- Produce:
  - **Zona de Zaragoza:** `ZARAGOZA_BBOX = { minLon: -1.10, minLat: 41.45, maxLon: -0.70, maxLat: 41.80 }`, `ZARAGOZA_CENTER = { lon: -0.8773, lat: 41.6561 }` e `isInZaragoza(p: LonLat): boolean`, con `LonLat = { lon: number; lat: number }`.
  - **Cliente:** `createOrsClient({ baseUrl, apiKey, fetchFn = fetch, timeoutMs = 10_000 }): OrsClient` con estos métodos:
    - `directions(orsProfile, body): Promise<OrsGeojson>`
    - `autocomplete(text): Promise<Place[]>`
    - `reverse(p: LonLat): Promise<string | null>`

    `Place = { label: string; lon: number; lat: number }`. El autocompletado envía `focus.point`, `boundary.rect` (la zona de Zaragoza), `size=5` y `lang=es`.
  - **`OrsError`**, una clase con `kind: 'no-route' | 'rate-limited' | 'unavailable'`:
    - **`no-route`:** HTTP 404 con `error.code` 2009 o 2010.
    - **`rate-limited`:** HTTP 429.
    - **`unavailable`:** tiempo de espera agotado, error de red, 5xx o cualquier otro fallo.
  - **Niveles de exigencia:** `RouteLevel = 'profile' | 'wheelchair-basic' | 'walking'`.
  - **`buildDirectionsBody(settings, overrides, from, to, level): { orsProfile, body }`.** Siempre incluye los valores comunes de las restricciones globales. Además:
    - **`level 'profile'`:** usa `settings.orsProfile`. Si es `wheelchair`, añade `options.profile_params.restrictions = { maximum_incline, maximum_sloped_kerb }`, combinando campo a campo (`{ ...settings, ...overrides }`: un ajuste del usuario sustituye solo ese valor). Añade `preference` si existe.
    - **`'wheelchair-basic'`:** `wheelchair` sin restricciones.
    - **`'walking'`:** `foot-walking`.
  - **`toRouteResult(geojson, { profileSlug, status, maxInclinePct? }): RouteResult`**:

    ```ts
    type RouteResult = {
      status: 'ok' | 'fallback';
      profile: string;
      distanceM: number; durationS: number;
      geometry: [number, number][];             // [lon, lat]
      steps: { instruction: string; name: string; distanceM: number; durationS: number }[];
      warnings: { kind: 'steps' | 'steep'; message: string; distanceM: number }[];
      unknownSurfacePct: number;                // 0-100, entero
      dataNotice: string;                       // el texto literal de §7.4
    };
    ```

    **Avisos:**
    - **`steps`:** suma de la distancia de los tramos con `extras.waytype` igual a 8 (escaleras). Mensaje: *"La ruta incluye escaleras (≈ N m)."*
    - **`steep`:** solo si `maxInclinePct` está definido. Suma de la distancia de los tramos cuya clase de pendiente tiene un límite inferior mayor que `maxInclinePct`. ORS usa clases de |pendiente| de 1 a 5 con límites inferiores `[1, 4, 7, 10, 16]` %. Mensaje: *"La ruta tiene tramos con más pendiente de la que indicaste (≈ N m)."*
    - **`unknownSurfacePct`:** porcentaje de distancia con `extras.surface` igual a 0.

- [ ] **Paso 1: capturar fixtures reales** con un script de un solo uso (que no se guarda en el repositorio), llamando a ORS a través del proxy. Guardar:
  - `ors-wheelchair-ok.json`: plaza España → plaza Aragón con las restricciones de silla de ruedas, `(-0.8834, 41.6517)` → `(-0.8835, 41.6468)`.
  - `ors-walking-pilar-aljaferia.json`: con `foot-walking`, `(-0.8781, 41.6566)` → `(-0.8968, 41.6563)`.
  - `ors-no-route.json`: la respuesta 404 de silla de ruedas entre Pilar y Aljafería.
  - `pelias-autocomplete-aljafer.json`.
  - `ors-with-steps.json`: una ruta `foot-walking` cuyo `waytype` incluya el valor 8. Buscar un par de puntos con escaleras en Zaragoza; si no se encuentra, editar a mano una copia de `ors-walking-pilar-aljaferia.json` cambiando un tramo a 8, y anotarlo en el ledger.
- [ ] **Paso 2: pruebas que fallan**

```ts
// route-params
it('silla-ruedas → wheelchair con maximum_incline 6 y maximum_sloped_kerb 0.03', ...)
it('los overrides del usuario sustituyen a los del perfil', ...)       // overrides {maxKerbM:0.06} → 0.06
it('persona-mayor añade preference "shortest"', ...)
it('baja-vision → foot-walking sin options', ...)
it('level wheelchair-basic quita las restricciones y level walking usa foot-walking', ...)
it('siempre envía instructions, language es, extra_info y radiuses [100,100]', ...)
// route-analysis (con fixtures)
it('toRouteResult extrae distancia, duración, geometría [lon,lat] y pasos en español', ...)
it('suma los metros de escaleras (waytype 8) en un aviso "steps"', ...)
it('marca "steep" solo los tramos cuya clase supera maxInclinePct', ...)  // maxInclinePct 6 → clases ≥3
it('calcula unknownSurfacePct y pone el dataNotice literal de §7.4', ...)
// ors-client (con fetchFn falso)
it('envía Authorization con la clave y nunca la incluye en la URL', ...)
it('404 con código 2009 → OrsError no-route; 429 → rate-limited; 500 → unavailable', ...)
it('aborta a los 10 s → OrsError unavailable', ...)                     // fetchFn que no resuelve y temporizadores falsos
it('autocomplete envía focus.point, boundary.rect de Zaragoza, size 5 y lang es', ...)
```

- [ ] **Paso 3:** ejecutar `npm test`. Resultado esperado: FALLA.
- [ ] **Paso 4:** implementar los cuatro módulos. Para el tiempo máximo, `AbortSignal.timeout(timeoutMs)`.
- [ ] **Paso 5:** ejecutar `npm test && npm run lint`. Resultado esperado: PASA.
- [ ] **Paso 6:** commit `feat: add ORS client, profile route params and route analysis`.

---

### Task 3: `POST /api/routes` con cadena de alternativas

**Ficheros:**
- Crear: `backend/src/modules/routing/routing.service.ts`, `backend/src/modules/routing/routing.routes.ts`.
- Modificar: `backend/src/app.ts` (`AppDeps` gana `ors?: OrsClient`; si no se pasa, se crea desde la configuración).
- Pruebas: `backend/test/routes-api.test.ts`.

**Interfaces:**
- Consume: todo lo de la Tarea 2 y la tabla de perfiles.
- Produce:
  - **`computeRoute(deps, { from, to, profileSlug, overrides? }): Promise<RouteResult>`.** Prueba los niveles en orden, `profile` → `wheelchair-basic` → `walking`, saltándose los que no aplican: con `baja-vision` solo existe `walking`. Pasa al siguiente nivel **solo** ante `OrsError no-route`. El primer nivel que funciona da `status: 'ok'`; cualquier otro da `'fallback'`, con `maxInclinePct` del perfil para calcular los avisos.
  - **`POST /api/routes`** (público), con el cuerpo `{ from: LonLat, to: LonLat, profile: string, overrides?: MobilityOverrides }`:
    - **200:** `RouteResult`.
    - **400:** zod (`lon` y `lat` numéricos; `maxInclinePct` entero de 0 a 15; `maxKerbM` de 0 a 0.31), perfil inexistente o inactivo (*"Perfil de movilidad no válido."*) o punto fuera de Zaragoza (*"El origen y el destino deben estar dentro de Zaragoza."*).
    - **404:** *"No hay ninguna ruta a pie entre esos puntos."*.
    - **503:** si ORS responde `rate-limited`.
    - **502:** si ORS está `unavailable`.

    Los textos de 503 y 502 son los de los puntos de revisión.
  - **Límite:** 30 peticiones cada 5 minutos por IP en `/api/routes`. `AppDeps` gana `routeRateLimit?`, por defecto 30, y las pruebas lo suben, igual que con `authRateLimit`.

- [ ] **Paso 1: pruebas que fallan**, con un `FakeOrs` que devuelve fixtures o lanza `OrsError` según el perfil o nivel pedido.

```ts
it('silla-ruedas con ruta posible → 200 status ok, steps no vacíos y dataNotice', ...)
it('sin ruta de silla → reintenta wheelchair-basic y luego walking → status fallback con aviso steps', ...)
  // FakeOrs: wheelchair (con y sin restricciones) lanza no-route; foot-walking devuelve ors-with-steps.json
  // la respuesta tiene warnings[0].kind === 'steps'
it('baja-vision llama directamente a foot-walking y responde status ok', ...)
it('si ningún nivel encuentra ruta → 404 con el mensaje literal', ...)
it('un punto fuera de Zaragoza → 400 y no llama a ORS', ...)              // FakeOrs registra las llamadas: 0
it('ORS rate-limited → 503 y ORS unavailable → 502, con los mensajes literales', ...)
it('un error que no es no-route (unavailable) no pasa al siguiente nivel', ...)   // 1 sola llamada
it('perfil inexistente → 400 "Perfil de movilidad no válido."', ...)
it('overrides fuera de rango (maxInclinePct 40) → 400', ...)
it('supera 30 peticiones en 5 minutos → 429', ...)                        // routeRateLimit: 2 → la tercera da 429
```

- [ ] **Paso 2:** ejecutar `npm test`. Resultado esperado: FALLA.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** ejecutar `npm test && npm run lint`. Resultado esperado: PASA.
- [ ] **Paso 5: comprobación real.** Con el back local (`ORS_API_KEY=proxy-injected npm run dev`), hacer `curl -X POST localhost:3000/api/routes` para:
  - plaza España → plaza Aragón con `silla-ruedas`: esperado `status ok`;
  - Pilar → Aljafería con `silla-ruedas`: esperado `status fallback`.

  Copiar el resumen de las dos respuestas al ledger.
- [ ] **Paso 6:** commit `feat: add route endpoint with profile fallback chain`.

---

### Task 4: Geocodificación (`GET /api/geocode` y `/api/geocode/reverse`)

**Ficheros:**
- Modificar: `backend/src/modules/routing/routing.routes.ts`.
- Pruebas: `backend/test/geocode-api.test.ts`.

**Interfaces:**
- Produce:
  - **`GET /api/geocode?q=texto`** → `{ results: Place[] }`. Si `q` tiene menos de 3 caracteres tras quitar espacios, devuelve `{ results: [] }` sin llamar a ORS. Además, se descartan los resultados fuera de la zona de Zaragoza.
  - **`GET /api/geocode/reverse?lon=&lat=`** → `{ label: string | null }`. Devuelve 400 si el punto está fuera de Zaragoza.
  - **Errores de ORS:** se tratan igual que en la Tarea 3 (503 o 502).
  - **Límite:** 60 peticiones por minuto por IP.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('devuelve los lugares del autocompletado con label, lon y lat', ...)    // fixture pelias-autocomplete-aljafer
it('con menos de 3 caracteres responde [] sin llamar a ORS', ...)
it('descarta resultados fuera de Zaragoza', ...)
it('reverse devuelve la etiqueta, o null si ORS no encuentra nada', ...)
it('reverse fuera de Zaragoza → 400', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde, como en las tareas anteriores.
- [ ] **Paso 5:** commit `feat: add geocode and reverse geocode endpoints`.

---

### Task 5: Perfil de movilidad del usuario (`GET/PUT /api/me/mobility`)

**Ficheros:**
- Crear: `backend/src/modules/me/mobility.routes.ts`.
- Modificar: `backend/src/app.ts`.
- Pruebas: `backend/test/mobility-api.test.ts`.

**Interfaces:**
- Consume: `requireAuth` (fase 1) y las tablas de la Tarea 1.
- Produce (con `requireAuth`):
  - **`GET /api/me/mobility`** → `{ profile: string | null, overrides: MobilityOverrides }`. Si el usuario no ha guardado nada, devuelve `profile: null` y `overrides: {}`.
  - **`PUT /api/me/mobility`**, con cuerpo `{ profile: string, overrides: MobilityOverrides }`, hace *upsert* y responde lo guardado. Valida igual que en la Tarea 3; un perfil inactivo da 400.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('sin datos guardados devuelve profile null y overrides {}', ...)
it('PUT guarda y GET devuelve lo guardado; un segundo PUT lo sustituye', ...)
it('sin token → 401', ...)
it('overrides fuera de rango o perfil desconocido → 400', ...)
it('al borrar el usuario se borra su fila de user_mobility', ...)        // ON DELETE CASCADE
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add user mobility settings endpoints`.

---

### Task 6: Servicio de rutas del front y autocompletado accesible

**Ficheros:**
- Crear: `frontend/src/app/core/routing/{routing.models.ts, routing-api.service.ts}` y `frontend/src/app/features/map/place-autocomplete/place-autocomplete.ts|html` con su spec.

**Interfaces:**
- Consume: el API de las Tareas 1, 3, 4 y 5.
- Produce:
  - **`RoutingApiService`**, con los métodos:
    - `profiles(): Promise<PublicProfile[]>`
    - `route(req): Promise<RouteResult>`
    - `geocode(q): Observable<Place[]>`
    - `reverse(p): Promise<string | null>`
    - `getMobility()` y `saveMobility(m)`
  - **`PlaceAutocomplete`:**
    - entradas `label: string` e `inputId: string`;
    - entrada y salida `value: Place | null` (`model()`);
    - sigue el patrón *combobox* de ARIA 1.2: `<input role="combobox" aria-autocomplete="list" aria-expanded aria-controls>`, `<ul role="listbox">` con `<li role="option" id>` y `aria-activedescendant`;
    - teclado: ↓ y ↑ recorren las opciones, Enter elige, Escape cierra;
    - mientras busca, `aria-busy`; si no hay resultados, una opción deshabilitada "Sin resultados";
    - un texto de estado `aria-live="polite"` con *"N sugerencias disponibles"*;
    - búsqueda: `debounceTime(300)`, mínimo 3 caracteres y `switchMap` para descartar respuestas viejas.

- [ ] **Paso 1: pruebas que fallan** (Vitest de Angular, con temporizadores falsos y `HttpTestingController`)

```ts
it('no busca con menos de 3 caracteres y espera 300 ms antes de buscar', ...)
it('una respuesta antigua no sustituye a la más reciente', ...)          // escribir "Alja", luego "Aljaf"; responder la 2.ª antes que la 1.ª → se ven las de "Aljaf"
it('↓ y Enter eligen la opción, emiten value y cierran la lista', ...)
it('Escape cierra la lista sin cambiar value', ...)
it('aria-expanded, aria-activedescendant y el anuncio "N sugerencias disponibles" son correctos', ...)
it('RoutingApiService.route hace POST a /routes con el cuerpo exacto', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde (`npx ng test --watch=false && npx ng lint`).
- [ ] **Paso 5:** commit `feat: add routing API service and accessible place autocomplete`.

---

### Task 7: Página del mapa (formulario, Leaflet, ubicación y resultado)

**Ficheros:**
- Crear: `features/map/map.page.ts|html|scss`, `features/map/map-view/map-view.ts` y `features/map/route-result/route-result.ts|html`, cada uno con su spec, salvo `map-view`, que se prueba en la Tarea 9 de extremo a extremo.
- Modificar: `app.routes.ts` (`''` → `MapPage`; borrar `HomePage`) y `angular.json` (añadir `leaflet/dist/leaflet.css` a `styles`).
- Dependencias: `leaflet@1.9` y `@types/leaflet`.

**Interfaces:**
- Consume: la Tarea 6.
- Produce:
  - **`MapPage`:**
    - `<h1>Rutas accesibles por Zaragoza</h1>`;
    - formulario con `PlaceAutocomplete` "Origen" y "Destino", un `<select>` "Perfil de movilidad" y los botones "Usar mi ubicación como origen", "Elegir origen en el mapa", "Elegir destino en el mapa" y "Calcular ruta";
    - si hay sesión, el perfil inicial y los `overrides` salen de `getMobility()`; si no, el primero de la lista;
    - en escritorio, el formulario va a la izquierda y el mapa a la derecha; en móvil, apilados (Bootstrap `col-lg-4` / `col-lg-8`).
  - **"Elegir … en el mapa":** activa un modo en el que el siguiente clic en el mapa fija el punto. La etiqueta se rellena con `reverse()` o, si este falla, con *"Punto en el mapa"*. Un texto `aria-live` indica *"Pulsa en el mapa para elegir el origen"*.
  - **`MapView`** (el único fichero que importa Leaflet):
    - entradas `route: RouteResult | null`, `from: Place | null`, `to: Place | null`, `pickMode: 'from' | 'to' | null`; salida `picked: LonLat`;
    - pinta la ruta como `L.polyline` de color `#0a58ca` y grosor 6, y ajusta la vista para que se vea entera;
    - el origen y el destino son `circleMarker` con colores distintos;
    - el contenedor lleva `role="region"` y `aria-label="Mapa de la ruta"`.
  - **`RouteResultPanel`** (componente, para no confundirlo con el tipo `RouteResult`):
    - un `<h2 tabindex="-1">Tu ruta</h2>` que recibe el foco al llegar un resultado, con distancia ("1,2 km" o "850 m") y duración ("15 min");
    - si `status === 'fallback'`, un `div role="alert"` (alerta de Bootstrap en amarillo) con *"No hemos encontrado una ruta que cumpla tu perfil. Esta es la alternativa menos exigente; revisa estos problemas:"* y la lista de `warnings`;
    - los pasos en un `<ol>`;
    - el `dataNotice`, más *"Un N % del recorrido no tiene datos de superficie."* cuando N es mayor que 0.
  - **Errores:** los del API se muestran en `role="alert"`. El botón dice "Calculando…" mientras espera y siempre se rehabilita. Antes de llamar al API, si un punto está fuera de la zona de Zaragoza, se muestra el mensaje del punto de revisión 1 y no se envía nada.
  - **Geolocalización:** `navigator.geolocation.getCurrentPosition` con un tiempo máximo de 10 s. Si falla, la denegamos o no existe, se muestra el mensaje del punto de revisión 4.

- [ ] **Paso 1: pruebas que fallan**

```ts
// route-result-panel
it('formatea 850 m / 1234 m como "850 m" / "1,2 km" y la duración en minutos', ...)
it('status fallback muestra role=alert con el texto literal y cada warning', ...)
it('status ok no muestra ninguna alerta', ...)
it('lista los pasos en un <ol> y muestra el dataNotice y el % sin datos de superficie', ...)
// map.page (con RoutingApiService falso; MapView sustituido por un stub)
it('con sesión usa el perfil guardado; sin sesión el primero de la lista', ...)
it('un origen fuera de Zaragoza muestra el error y no llama a route()', ...)
it('geolocalización denegada muestra el mensaje y el formulario sigue usable', ...)
it('error 502 del API se muestra en role=alert y el botón vuelve a "Calcular ruta"', ...)
it('al llegar la ruta el foco pasa al <h2> "Tu ruta"', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5: comprobación manual** con el back local real (ORS a través del proxy) y `ng serve`, mediante un script de Playwright:
  1. ruta plaza España → plaza Aragón con silla de ruedas → se dibuja y aparecen los pasos;
  2. ruta Pilar → Aljafería → alerta de alternativa;
  3. captura de pantalla para revisarla.
- [ ] **Paso 6:** commit `feat: add accessible map page with route search and results`.

---

### Task 8: Perfil de movilidad en "Mi cuenta"

**Ficheros:**
- Crear: `features/account/mobility-settings/mobility-settings.ts|html` con su spec.
- Modificar: `features/account/account.page.ts`, para incluir el componente y quitar el texto "Pronto podrás…" en lo que se refiere al perfil.

**Interfaces:**
- Consume: `profiles()`, `getMobility()` y `saveMobility()`.
- Produce: un formulario `<h2>Mi perfil de movilidad</h2>` con:
  - `<select>` de perfil;
  - si el perfil es de tipo `wheelchair`, dos campos numéricos con `<label>`: "Pendiente máxima (%)" (0 a 15, paso 1) y "Bordillo máximo que puedes superar (cm)" (0 a 31, paso 1). En la interfaz se usan cm; en el API, metros;
  - botón "Guardar";
  - confirmación *"Perfil guardado."* en `role="status"`;
  - errores en `role="alert"`.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('carga el perfil guardado y muestra los ajustes solo para perfiles wheelchair', ...)
it('convierte cm ↔ m (6 cm ↔ 0.06) al cargar y al guardar', ...)
it('Guardar llama a saveMobility y anuncia "Perfil guardado." en role=status', ...)
it('valores fuera de rango muestran el error de campo y no guardan', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: let users save their mobility profile and adjustments`.

---

### Task 9: Pruebas de extremo a extremo, accesibilidad y despliegue de la fase

**Ficheros:**
- Crear: `frontend/e2e/map.spec.ts`.
- Modificar: `frontend/e2e/a11y.spec.ts` (el mapa ya está en `/`), `render.yaml` (`ORS_API_KEY` con `sync: false`), `.github/workflows/ci.yml` (`ORS_API_KEY: test-key` para el back de e2e) y `README.md` (variables de entorno y despliegue).

**Interfaces:**
- Consume: todo lo anterior.
- **E2E sin ORS real:** usa `page.route('**/api/routes', ...)`, `**/api/geocode**` y `**/api/profiles` con fixtures JSON. Así la CI no gasta la cuota ni necesita la clave.

- [ ] **Paso 1: pruebas**

```ts
test('buscar origen y destino con el teclado, elegir perfil y calcular → pasos visibles y foco en "Tu ruta"', ...)
test('una ruta fallback muestra la alerta y nunca el texto de ruta accesible sin avisos', ...)
test('error 503 del servicio de rutas → mensaje y botón rehabilitado', ...)
test('usuario registrado guarda "Carrito de bebé" en Mi cuenta y el mapa lo usa por defecto', ...)
// a11y.spec: ya incluye '/' → ahora con el mapa; añadir axe con un resultado de ruta pintado
```

- [ ] **Paso 2:** ejecutar `npm run e2e -- --trace off`. Resultado esperado: PASA, con axe sin violaciones serias.
- [ ] **Paso 3: comprobación de mutación.** Quitar el `aria-label` de la región del mapa y confirmar que axe o la prueba falla; después restaurarlo.
- [ ] **Paso 4:** commit `test: add e2e and accessibility checks for the map page` y `chore: add ORS_API_KEY to deployment config`.
- [ ] **Paso 5 👤 (Diego):** en Render, en **Environment**, añadir `ORS_API_KEY` con la clave de HeiGIT, y desplegar. Después, en producción: calcular una ruta en el centro con "Silla de ruedas" y comprobar que se dibuja.
