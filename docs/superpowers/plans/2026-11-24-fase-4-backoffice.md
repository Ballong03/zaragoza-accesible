# Fase 4 — Back-Office completo: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** completar el panel de administración (§7.6) con:
- **gestión de usuarios** (buscar, ver sus avisos, bloquear o desbloquear, cambiar el rol);
- **tipos de aviso** (crear, editar, desactivar, borrar si no tienen avisos);
- **perfiles de movilidad** (crear y editar sus ajustes);
- **edición de avisos** (tipo, descripción y fecha de fin) y filtro por tipo;
- **un panel resumen** con cifras.

Además se salda la deuda técnica que dejó la revisión de la fase 3.

**Arquitectura:** cada recurso de administración tiene su módulo en el back, bajo `/api/admin/*` con `requireAuth` y `requireRole('admin')`, siguiendo el patrón de `admin-reports`. En el front hay una página por recurso dentro de `features/admin/`, con una navegación común `AdminNav`, y los formularios de crear y editar van en un `<dialog>` nativo, como el de confirmar de la fase 3.

**Stack:** el de las fases anteriores; no hay dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-18-zaragoza-accesible-design.md`. Secciones: §6 (perfiles gestionables), §7.6 (Back-Office), §9 (accesibilidad) y §13 fase 4.

## Restricciones globales

- Todo lo de las fases anteriores sigue vigente: TypeScript estricto, textos en español, `{ error, details? }`, WCAG 2.1 AA, secretos solo en variables de entorno, y commits en inglés con formato Conventional Commits.
- **Todas** las rutas nuevas de `/api/admin/*` usan `requireAuth` + `requireRole('admin')`.
- **Ningún administrador puede cambiarse el rol ni bloquearse a sí mismo.** Si lo intenta: 409 *"No puedes cambiar tu propia cuenta."*. Tampoco se puede dejar la aplicación sin ningún administrador activo (no bloqueado): 409 *"Debe quedar al menos un administrador activo."*.
- **Tipos de aviso:**
  - `name`: de 2 a 50 caracteres;
  - `icon`: de 1 a 8 caracteres (un emoji puede ocupar varios), sin `<` ni `>`;
  - `radiusM`: entero de 0 a 100, y **0 si `blocksPath` es `false`**;
  - `slug`: se genera a partir del nombre (minúsculas, sin tildes, guiones) y nunca cambia. Si ya existe, se añade `-2`, `-3`…
  - Si el tipo tiene avisos, **no se borra**: 409 *"Este tipo tiene avisos: desactívalo en lugar de borrarlo."*.
- **Perfiles de movilidad:**
  - `settings.orsProfile` es `wheelchair` o `foot-walking`;
  - `maxInclinePct`: entero de 0 a 15;
  - `maxKerbM`: de 0 a 0.31;
  - `preference`: `recommended` o `shortest`;
  - si algún usuario lo tiene guardado, no se borra: 409 *"Hay usuarios con este perfil: desactívalo en lugar de borrarlo."*;
  - **siempre debe quedar al menos un perfil activo:** 409 *"Debe quedar al menos un perfil activo."*.
- **Edición de un aviso:** solo en estado `pendiente` o `aceptado`; `resuelto` da 409 *"Los avisos resueltos no se pueden editar."*. Los campos editables son `type` (slug activo), `description` (de 10 a 500 caracteres) y `expectedEndDate` (fecha real, hoy o posterior, o `null`).
- **Listados de administración:** paginados con `page` (desde 1) y `pageSize` (por defecto 20, máximo 100), devolviendo `{ items, total, page, pageSize }`.
- **Todo texto que venga de la base de datos y se inserte como HTML** (Leaflet: `divIcon` y `tooltip`) pasa por `escapeHtml`.

## Puntos de revisión

1. **Un administrador se quita el rol o se bloquea a sí mismo**, o se bloquea al último administrador activo → 409 con el mensaje literal, sin cambiar nada. El front deshabilita esos controles en la fila propia. → Tareas 2 y 7.
2. **Un usuario bloqueado con la sesión abierta** → su siguiente petición da 403 (ya era así desde la fase 1). Además, sus avisos pendientes siguen en la cola, sin borrarse. → Tarea 2.
3. **Un tipo con el nombre `<img src=x onerror=alert(1)>`** → se guarda tal cual, pero en el mapa, en las listas y en los tooltips se ve como texto, sin ejecutarse nada. Un `icon` con `<` o `>` da 400. → Tareas 1 y 3.
4. **Desactivar un tipo o un perfil en uso** → los avisos y usuarios que lo tienen siguen funcionando: los avisos se siguen viendo y las rutas se siguen calculando con los ajustes guardados. El tipo o perfil desaparece de los formularios públicos. Desactivar el último perfil activo da 409. → Tareas 3 y 4.
5. **Dos administradores editando a la vez el mismo aviso**, uno lo resuelve y el otro intenta editarlo → 409, y la lista se recarga en el front. → Tareas 5 y 10.

---

## Estructura de ficheros

```
backend/src/
  middleware/error-handler.ts                 # (mod) errores de multer/busboy → 400
  server.ts                                   # (mod) knobs de límite ignorados en production
  modules/common/pagination.ts                # paginationSchema, paged()
  modules/common/slug.ts                      # slugify(name)
  modules/admin/admin.routes.ts               # (mod) /stats ampliado
  modules/admin/users.admin.ts                # /api/admin/users
  modules/reports/report-types.admin.ts       # /api/admin/report-types
  modules/profiles/profiles.admin.ts          # /api/admin/profiles
  modules/reports/admin-reports.*             # (mod) PATCH /:id, ?type=
backend/test/admin-*.test.ts
frontend/src/app/
  core/html.ts                                # escapeHtml (lo usan map-view y otros)
  core/admin/admin-api.service.ts             # usuarios, tipos, perfiles y stats
  features/admin/admin-nav/                   # <nav aria-label="Administración">
  features/admin/dashboard/                   # (mod) tarjetas de cifras
  features/admin/users/
  features/admin/report-types/
  features/admin/profiles/
  features/admin/reports/                     # (mod) editar aviso y filtro por tipo
frontend/e2e/backoffice.spec.ts
```

---

### Task 1: Deuda técnica de la fase 3

**Ficheros:**
- Crear: `frontend/src/app/core/html.ts` con su spec.
- Modificar: `frontend/src/app/features/map/map-view/map-view.ts` (usar `escapeHtml` del core y borrar la copia local), `backend/src/middleware/error-handler.ts`, `backend/src/modules/reports/reports.routes.ts`, `backend/src/modules/reports/admin-reports.routes.ts`, `backend/src/server.ts`, `frontend/src/app/features/reports/new-report/new-report.page.*` y `.env.example`.
- Pruebas: `backend/test/reports-api.test.ts`, `backend/test/admin-reports.test.ts` y `backend/test/photo.test.ts` (ampliar), y `frontend/src/app/core/html.spec.ts`. La prueba de extremo a extremo del HTML en el mapa va en la Tarea 11, cuando ya existe la API de tipos.

**Interfaces:**
- Produce:
  - **`escapeHtml(text: string): string`** en `frontend/src/app/core/html.ts`. Escapa `& < > " '`.
  - **`MapView`** escapa `type.icon`, `type.name` y `description`.
  - **Subida de fotos:** cualquier error de subida (de `multer` o de `busboy`, como "Unexpected end of form" o "Boundary not found") devuelve 400 con el mensaje de foto.
  - **`expectedEndDate`:** debe ser una fecha real del calendario (`2026-02-30` → 400 *"La fecha no existe."*). Se usa un *refine* de zod con `Date.UTC` comparando el día, el mes y el año.
  - **`server.ts`:** `AUTH_RATE_LIMIT` y `REPORT_RATE_LIMIT` se ignoran si `NODE_ENV === 'production'` o si no son enteros mayores que 0. Se documentan en `.env.example` como "solo para pruebas".
  - **`/avisar`:** tras un envío correcto se vacía el `<input type="file">` (con `viewChild` y `value = ''`). El enlace "Ir a Mis avisos" usa `routerLink="/cuenta"` con `fragment="mis-avisos"`.

- [ ] **Paso 1: pruebas que fallan**

```ts
// front core/html.spec.ts
it('escapeHtml escapa & < > " \'', ...)   // '<img src=x onerror="a">' → '&lt;img src=x onerror=&quot;a&quot;&gt;'
// back reports-api
it('un multipart cortado ("Unexpected end of form") → 400, no 500', ...)
  // supertest .set('Content-Type','multipart/form-data; boundary=x').send('--x\r\nContent-Disposition: form-data; name="type"\r\n\r\nobras')
// back photo.test
it('rechaza HEIC con 400', ...)   // sharp no codifica HEIC aquí; usar un buffer con cabecera ftypheic: '\0\0\0\x18ftypheic...'
// back admin-reports
it('aceptar con fecha inexistente 2026-02-30 → 400 "La fecha no existe."', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde (`cd backend && npm test`, `cd frontend && npx ng test --watch=false && npm run e2e -- --trace off`).
- [ ] **Paso 5:** commit `fix: escape map HTML, 400 on broken uploads and impossible dates, guard test-only env knobs`.

---

### Task 2: API de usuarios (`/api/admin/users`)

**Ficheros:**
- Crear: `backend/src/modules/common/pagination.ts` y `backend/src/modules/admin/users.admin.ts`.
- Modificar: `backend/src/app.ts`.
- Pruebas: `backend/test/admin-users.test.ts`.

**Interfaces:**
- Produce:
  - **Paginación:** `paginationSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) })` y `type Paged<T> = { items: T[]; total: number; page: number; pageSize: number }`.
  - **Tipo `AdminUser`:** `{ id, name, email, role, blocked, createdAt, reportsSent, reportsAccepted, rejectedReports }`. `reportsAccepted` cuenta los avisos en estado `aceptado` o `resuelto`.
  - **`GET /api/admin/users?q=&role=&blocked=&page=&pageSize=`** → `Paged<AdminUser>`:
    - orden: `createdAt` del más nuevo al más antiguo;
    - `q` busca con `ILIKE` en el nombre y el email;
    - `role` (`user` o `admin`) y `blocked` (`true` o `false`) son opcionales.
  - **`PATCH /api/admin/users/:id`**, con cuerpo `{ blocked?: boolean; role?: 'user' | 'admin' }` → 200 con `AdminUser`. Reglas de las restricciones globales: no a uno mismo; debe quedar al menos un administrador activo. Si no existe o el id no es un uuid: 404 *"Usuario no encontrado."*. Cuerpo vacío: 400.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('lista usuarios paginados con recuentos de avisos', ...)   // 3 usuarios; uno con 2 avisos (1 aceptado) → reportsSent 2, reportsAccepted 1
it('q filtra por nombre o email sin distinguir mayúsculas', ...)
it('filtros role=admin y blocked=true', ...)
it('bloquear a un usuario → su token recibe 403; desbloquear → 200', ...)
it('sus avisos pendientes siguen en la cola tras bloquearlo', ...)
it('cambiar rol a admin y de vuelta a user', ...)
it('un admin no puede bloquearse ni quitarse el rol a sí mismo → 409', ...)
it('no se puede bloquear ni degradar al último admin activo → 409', ...)  // admin A modifica a admin B cuando B es el único otro... preparar: A y B admins; A bloquea a B → ok; luego B (bloqueado) no cuenta → A es el último
it('un usuario normal → 403; id inexistente → 404; cuerpo vacío → 400', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add admin users endpoints with block and role changes`.

---

### Task 3: API de tipos de aviso (`/api/admin/report-types`)

**Ficheros:**
- Crear: `backend/src/modules/common/slug.ts` y `backend/src/modules/reports/report-types.admin.ts`.
- Modificar: `backend/src/app.ts`.
- Pruebas: `backend/test/admin-report-types.test.ts` y `backend/test/slug.test.ts`.

**Interfaces:**
- Produce:
  - **`slugify(name: string): string`.** `'Árbol caído en la acera'` → `'arbol-caido-en-la-acera'`. Si se queda vacío (por ejemplo, solo emojis), devuelve `'tipo'`.
  - **Tipo `AdminReportType`:** `ReportType & { reportsCount: number }`.
  - **`GET /api/admin/report-types`** → `{ types: AdminReportType[] }`, todos (también los inactivos), por `sortOrder`.
  - **`POST /api/admin/report-types`**, con `{ name, icon, blocksPath, radiusM, active?, sortOrder? }` → 201. El slug es único (con `-2`, `-3`…). Si falta `sortOrder`, se usa el máximo + 1.
  - **`PATCH /api/admin/report-types/:id`**, con los mismos campos, todos opcionales. El slug **no** cambia.
  - **`DELETE /api/admin/report-types/:id`** → 204, o 409 si tiene avisos.
  - **Validaciones:** las de las restricciones globales. `blocksPath: false` fuerza `radiusM = 0`.
  - **Efecto en el resto de la app:** desactivar un tipo lo quita de `GET /api/report-types`, pero los avisos que ya lo tienen siguen apareciendo en `/active` y en la cola.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('slugify quita tildes, espacios y símbolos; vacío → "tipo"', ...)
it('crear un tipo genera slug único y sortOrder al final', ...)   // dos "Árbol caído" → arbol-caido, arbol-caido-2
it('validación: icono con < o >, radio 150, nombre de 1 carácter → 400', ...)
it('blocksPath false fuerza radiusM 0', ...)
it('editar cambia nombre e icono pero no el slug', ...)
it('desactivar lo quita de /api/report-types pero sus avisos siguen en /api/reports/active', ...)
it('borrar sin avisos → 204; con avisos → 409 con el mensaje literal', ...)
it('un usuario normal → 403', ...)
it('un nombre con HTML se guarda tal cual (se escapa al mostrarlo)', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add admin report types endpoints`.

---

### Task 4: API de perfiles de movilidad (`/api/admin/profiles`)

**Ficheros:**
- Crear: `backend/src/modules/profiles/profiles.admin.ts`.
- Modificar: `backend/src/app.ts`.
- Pruebas: `backend/test/admin-profiles.test.ts`.

**Interfaces:**
- Consume: `slugify` (Tarea 3) y el esquema de ajustes (`overridesSchema` de la fase 2, ampliado con `orsProfile` y `preference`).
- Produce:
  - **Tipo `AdminProfile`:** `MobilityProfile & { usersCount: number }`.
  - **`GET /api/admin/profiles`** → `{ profiles: AdminProfile[] }`, todos.
  - **`POST /api/admin/profiles`**, con `{ name, icon, description, settings, active?, sortOrder? }` → 201. La descripción tiene de 0 a 200 caracteres.
  - **`PATCH /api/admin/profiles/:id`**, con los mismos campos opcionales. Desactivar el último perfil activo da 409.
  - **`DELETE /api/admin/profiles/:id`** → 204. Da 409 si algún usuario lo tiene guardado o si es el último activo.
  - **Efecto en el resto de la app:** un perfil desactivado desaparece de `/api/profiles`. Una ruta pedida con su slug sigue dando 400 *"Perfil de movilidad no válido."* (es el comportamiento de la fase 2, que se mantiene). `GET /api/me/mobility` de un usuario que lo tenía guardado sigue devolviendo el slug, y el front cae al primer perfil activo.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('crea un perfil wheelchair con ajustes y aparece en /api/profiles', ...)
it('settings no válidos (orsProfile "bici", maxKerbM 0.5) → 400', ...)
it('editar los ajustes cambia los parámetros que llegan a ORS', ...)   // FakeOrs: maximum_incline nuevo
it('no se puede desactivar ni borrar el último perfil activo → 409', ...)
it('borrar un perfil que tiene un usuario → 409; sin usuarios → 204', ...)
it('un usuario normal → 403', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add admin mobility profiles endpoints`.

---

### Task 5: Panel resumen ampliado y edición de avisos

**Ficheros:**
- Modificar: `backend/src/modules/admin/admin.routes.ts`, `backend/src/modules/reports/admin-reports.service.ts` y `backend/src/modules/reports/admin-reports.routes.ts`.
- Pruebas: `backend/test/admin.test.ts` y `backend/test/admin-reports.test.ts` (ampliar).

**Interfaces:**
- Produce:
  - **`GET /api/admin/stats`** → `{ users: number; blockedUsers: number; reports: { pendiente: number; aceptado: number; resuelto: number; revisar: number } }`. Esto rompe la forma anterior (`{ users }`), así que se actualiza también la prueba de la fase 1.
  - **`GET /api/admin/reports?status=…&type=<slug>`**, con el filtro de tipo opcional.
  - **`PATCH /api/admin/reports/:id`**, con `{ type?: string; description?: string; expectedEndDate?: string | null }` → 200 con `AdminReport`. Reglas de las restricciones globales. Es atómico: `UPDATE … WHERE status IN ('pendiente', 'aceptado')`.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('stats cuenta usuarios, bloqueados y avisos por estado incluido revisar', ...)
it('filtro ?type=obras devuelve solo avisos de obras', ...)
it('editar descripción, tipo y fecha de un aviso aceptado', ...)
it('editar un aviso resuelto → 409; tipo inexistente o inactivo → 400; fecha inexistente → 400', ...)
it('editar no cambia el estado ni el autor', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: extend admin stats and allow editing reports`.

---

### Task 6: Front — servicio de administración, navegación común y panel resumen

**Ficheros:**
- Crear: `frontend/src/app/core/admin/{admin.models.ts, admin-api.service.ts}` con su spec y `frontend/src/app/features/admin/admin-nav/admin-nav.ts` con su spec.
- Modificar: `features/admin/dashboard/*`, `features/admin/reports/admin-reports.page.html` (usar `AdminNav`) y `features/admin/admin.routes.ts` (rutas hijas `usuarios`, `tipos` y `perfiles` con sus títulos).

**Interfaces:**
- Produce:
  - **`AdminApiService`**, con los métodos:
    - `stats()`, `users(params)`, `updateUser(id, patch)`;
    - `reportTypes()`, `createType(body)`, `updateType(id, patch)`, `deleteType(id)`;
    - `profiles()`, `createProfile(body)`, `updateProfile(id, patch)`, `deleteProfile(id)`.
  - **`ReportsApiService`** gana `update(id, patch)`, y `adminList(status, type?)` acepta el tipo.
  - **`AdminNav`:** `<nav aria-label="Administración">` con los enlaces Panel, Avisos, Usuarios, Tipos de aviso y Perfiles, y `aria-current="page"` en el activo (`routerLinkActive`).
  - **Panel:** tarjetas "Avisos pendientes" (con un enlace a la cola), "Aceptados", "Revisar (fecha cumplida)", "Resueltos", "Usuarios registrados" y "Usuarios bloqueados". Cada tarjeta es una `<section>` con un `<h2>` y la cifra en `data-testid="stat-<clave>"`.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('AdminNav marca aria-current en la sección activa', ...)
it('el panel muestra las seis cifras de /api/admin/stats', ...)
it('AdminApiService.updateUser hace PATCH /admin/users/:id con el cuerpo exacto', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde (`npx ng test --watch=false && npx ng lint`).
- [ ] **Paso 5:** commit `feat: add admin navigation, API service and richer dashboard`.

---

### Task 7: Front — página de usuarios (`/admin/usuarios`)

**Ficheros:**
- Crear: `features/admin/users/admin-users.page.ts|html` con su spec.

**Interfaces:**
- Produce:
  - `<h1>Usuarios</h1>` y un buscador (`<label for="buscar-usuario">Buscar por nombre o email</label>`, con espera de 300 ms tras teclear).
  - Filtros: `<select>` "Rol" (Todos, Usuarios, Administradores) y "Estado" (Todos, Activos, Bloqueados).
  - Una **tabla** con `<caption>` y cabeceras `<th scope="col">`. Columnas: Nombre, Email, Rol, Estado, Avisos (enviados / aceptados / rechazados) y Acciones.
  - Acciones: botón "Bloquear" o "Desbloquear" y `<select>` de rol con `aria-label="Rol de <nombre>"`. **En la fila del administrador conectado van deshabilitados**, con el texto *"(tú)"*.
  - Bloquear pide confirmación en un `<dialog>`: *"¿Bloquear a <nombre>? No podrá iniciar sesión ni enviar avisos."*.
  - El resultado se anuncia en `role="status"`; los errores (409), en `role="alert"`.
  - Paginación con "Anterior" y "Siguiente", y el texto *"Página N de M"*.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('lista usuarios en una tabla con caption y cabeceras', ...)
it('buscar espera 300 ms y pide q', ...)
it('Bloquear pide confirmación y llama a updateUser con {blocked:true}', ...)
it('la fila propia tiene los controles deshabilitados y "(tú)"', ...)
it('un 409 se muestra en role=alert', ...)
it('paginación: Siguiente pide page=2; Anterior deshabilitado en la 1', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add admin users page`.

---

### Task 8: Front — tipos de aviso (`/admin/tipos`)

**Ficheros:**
- Crear: `features/admin/report-types/admin-report-types.page.ts|html` con su spec.

**Interfaces:**
- Produce:
  - `<h1>Tipos de aviso</h1>`, un botón "Nuevo tipo" y una tabla con Icono, Nombre, ¿Desvía rutas? (Sí o No), Radio, Estado (Activo o Inactivo), Avisos y Acciones (Editar, Activar o Desactivar, Borrar). "Borrar" está deshabilitado si `reportsCount > 0`, con `title` y texto de ayuda *"Tiene avisos"*.
  - **Formulario** en un `<dialog>` para crear y editar, con los campos:
    - Nombre, Icono (emoji);
    - "¿Desvía las rutas?" (checkbox);
    - Radio en metros (`type=number`, de 0 a 100, deshabilitado si no desvía);
    - Activo.

    Errores de campo con `aria-describedby`. Al guardar, el diálogo se cierra, la tabla se recarga y se anuncia *"Tipo guardado."*.
  - **Borrar** pide confirmación.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('lista los tipos con estado y número de avisos; Borrar deshabilitado si tiene avisos', ...)
it('Nuevo tipo abre el diálogo y crea con los valores', ...)
it('desmarcar "¿Desvía las rutas?" deshabilita el radio y envía radiusM 0', ...)
it('Desactivar llama a updateType con {active:false}', ...)
it('un nombre con HTML se muestra como texto', ...)   // name '<b>x</b>' → textContent contiene '<b>x</b>' y no hay <b>
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add admin report types page`.

---

### Task 9: Front — perfiles de movilidad (`/admin/perfiles`)

**Ficheros:**
- Crear: `features/admin/profiles/admin-profiles.page.ts|html` con su spec.

**Interfaces:**
- Produce:
  - `<h1>Perfiles de movilidad</h1>` y una tabla con Icono, Nombre, Tipo de ruta ("Silla de ruedas" o "A pie"), Pendiente máx., Bordillo máx. (en cm), Usuarios, Estado y Acciones.
  - **Formulario** en un `<dialog>` con los campos:
    - Nombre, Icono, Descripción;
    - "Tipo de ruta" (`<select>`: `wheelchair` o `foot-walking`);
    - si es `wheelchair`: Pendiente máxima (%) y Bordillo máximo (cm), que en el API se convierten a metros;
    - "Preferir rutas cortas" (checkbox → `preference: 'shortest'`);
    - Activo.
  - Mismos patrones de anuncio y error que la Tarea 8.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('lista perfiles con sus ajustes en cm y %', ...)
it('crear un perfil wheelchair convierte 6 cm → 0.06', ...)
it('un perfil "A pie" no envía maxInclinePct ni maxKerbM', ...)
it('un 409 (último perfil activo) se muestra en role=alert', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: add admin mobility profiles page`.

---

### Task 10: Front — editar avisos y filtrar por tipo en `/admin/avisos`

**Ficheros:**
- Modificar: `features/admin/reports/admin-reports.page.*` y su spec.

**Interfaces:**
- Produce:
  - Un `<select>` "Tipo" (Todos y los tipos de `adminApi.reportTypes()`) que recarga la lista con `type`.
  - Un botón "Editar" en las pestañas Pendientes, Aceptados y Revisar, que abre un `<dialog>` con:
    - Tipo (`<select>`, solo tipos activos);
    - Descripción (`textarea`, de 10 a 500 caracteres, con contador);
    - Fecha prevista de fin (`date`, con un botón "Quitar fecha").
  - Al guardar se anuncia *"Aviso actualizado."*. Un 409 se muestra en `role="alert"` y la lista se recarga.

- [ ] **Paso 1: pruebas que fallan**

```ts
it('el filtro de tipo pide adminList(status, "obras")', ...)
it('Editar abre el diálogo con los valores actuales y guarda los cambios', ...)
it('Quitar fecha envía expectedEndDate null', ...)
it('un 409 al editar se muestra en role=alert y recarga', ...)
```

- [ ] **Pasos 2 a 4:** ejecutar en rojo, implementar y ejecutar en verde.
- [ ] **Paso 5:** commit `feat: edit reports and filter by type in the back office`.

---

### Task 11: Pruebas de extremo a extremo, accesibilidad y despliegue

**Ficheros:**
- Crear: `frontend/e2e/backoffice.spec.ts`.
- Modificar: `frontend/e2e/a11y.spec.ts` y `README.md` (sección "Back-Office").

- [ ] **Paso 1: pruebas**

```ts
test('admin bloquea a un usuario → ese usuario no puede iniciar sesión → admin lo desbloquea', ...)
test('admin crea un tipo "Árbol caído" que desvía 15 m → aparece en /avisar', ...)
test('admin desactiva ese tipo → desaparece de /avisar', ...)
test('admin cambia la pendiente máxima de un perfil nuevo y el perfil aparece en el mapa', ...)
test('admin edita la descripción de un aviso pendiente', ...)
test('un tipo llamado "<img src=x onerror=window.__xss=1>" con un aviso aceptado se ve como texto en el mapa y su lista; window.__xss sigue sin definir', ...)
// a11y: axe sin violaciones serias en /admin, /admin/usuarios, /admin/tipos, /admin/perfiles (con un diálogo abierto en tipos)
```

- [ ] **Paso 2:** ejecutar `npm run e2e -- --trace off`, y además `--repeat-each=3 --workers=4`. Resultado esperado: PASA siempre, sin errores de página.
- [ ] **Paso 3:** commit `test: add back office e2e and accessibility checks`.
- [ ] **Paso 4:** fusionar en `main`. **No hacen falta variables nuevas.** Después, comprobar en producción que `/api/admin/stats` responde con la forma nueva para el administrador y que `/admin/usuarios` carga.
