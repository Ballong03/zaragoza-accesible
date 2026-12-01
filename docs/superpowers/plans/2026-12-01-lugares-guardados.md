# Lugares guardados Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Las personas con sesión guardan hasta 10 lugares con nombre desde «Mi cuenta» y los eligen como origen o destino en el formulario de ruta.

**Architecture:**
- **Back:** tabla `saved_places` y rutas `/api/me/places`, dentro del módulo `me`, con `requireAuth`.
- **Web:**
  - `SavedPlacesService`, que carga y cachea los lugares y se vacía al cerrar sesión;
  - sección `MySavedPlaces` en «Mi cuenta»;
  - `PlaceAutocomplete` muestra los lugares en su `listbox`.

**Spec:** `docs/superpowers/specs/2026-12-01-lugares-guardados-design.md`

## Global Constraints

- **Límites:** nombre de 1 a 40 caracteres, recortado; `label` ≤ 200; máximo 10 lugares por usuario; nombre único por usuario sin distinguir mayúsculas.
- **Mensajes (literales):**
  - «El lugar debe estar en Zaragoza.»
  - «Ya tienes un lugar con ese nombre.»
  - «Solo puedes guardar 10 lugares. Borra alguno para añadir otro.»
  - «Lugar no encontrado.»
  - «Lugar guardado.»
  - «Todavía no tienes lugares guardados. Guarda los sitios a los que vas a menudo para elegirlos rápido como origen o destino.»
  - «Has llegado al máximo de 10 lugares.»
  - Título de la lista: «Tus lugares».
- **Etiqueta en el campo al elegir un lugar:** `${name} — ${label}`.

## Review Focus

1. **Otra persona** intenta editar o borrar mi lugar por `id`: recibe 404 y no cambia nada.
2. **Dos peticiones simultáneas** con 9 lugares: nunca quedan más de 10. El límite se comprueba en una transacción o con bloqueo.
3. **Cerrar sesión e iniciar otra en la misma pestaña:** no se ven los lugares de la persona anterior.
4. **Búsqueda sin acentos ni mayúsculas:** «centro salud» encuentra «Centro de Salud» por contener «centro»; «medico» encuentra «Médico».
5. **El buscador de calles falla:** los lugares guardados siguen saliendo.

---

### Task 1: Servidor — tabla y API `/api/me/places`

**Files:**
- Modify: `backend/src/db/schema.ts` (+ migración generada).
- Create:
  - `backend/src/modules/me/places.routes.ts`;
  - `backend/test/places-api.test.ts`.
- Modify:
  - `backend/src/app.ts`, para montarlo;
  - `backend/test/helpers/db.ts`: `resetDb` vacía `saved_places` en cascada a través de `users`;
  - `README.md`, con una línea en la tabla de la API si la hay.

- [ ] **Step 1: Pruebas (fallan):**
  - `'sin sesión → 401'`;
  - `'crea, lista ordenado por nombre, edita y borra'`;
  - `'nombre vacío o > 40 → 400; fuera de Zaragoza → 400 con el mensaje'`;
  - `'nombre repetido sin distinguir mayúsculas → 409'`;
  - `'el undécimo → 409 con el mensaje del límite'`;
  - `'9 lugares y dos POST a la vez: quedan 10'`;
  - `'otra persona: GET no los ve; PATCH/DELETE → 404 y no cambia nada'`;
  - `'id no numérico → 404'`;
  - `'al borrar la cuenta se borran sus lugares'`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - El límite se comprueba dentro de una transacción con `SELECT … FOR UPDATE` sobre la fila del usuario, o con un `pg_advisory_xact_lock(user)`.
  - Validación con zod.
- [ ] **Step 4:** Ejecutar `npm test`, lint y `tsc`. En verde.
- [ ] **Step 5: Commit** — `feat(api): lugares guardados`

### Task 2: Web — «Mis lugares» y lugares en el buscador

**Files:**
- Create:
  - `frontend/src/app/core/places/saved-places.service.ts` (+ spec);
  - `frontend/src/app/features/account/saved-places/saved-places.ts` (+ spec);
  - `frontend/e2e/saved-places.spec.ts`.
- Modify:
  - `features/account/account.page.ts`;
  - `features/map/place-autocomplete/place-autocomplete.{ts,html,scss}` (+ spec).

**Interfaces:**

```ts
export interface SavedPlace { id: number; name: string; label: string; lon: number; lat: number }
class SavedPlacesService {
  readonly places: Signal<SavedPlace[]>; // [] sin sesión o si falla
  load(): Promise<void>;
  create(name: string, place: Place): Promise<SavedPlace>;
  update(id: number, patch: { name?: string; place?: Place }): Promise<SavedPlace>;
  remove(id: number): Promise<void>;
}
```

- `places` se vacía cuando `AuthService.user()` pasa a `null` o cambia de id. Se usa `ownLoader()` en las peticiones que tienen animación propia.

- [ ] **Step 1: Pruebas (fallan):**
  - `saved-places.service.spec`:
    - `'carga, crea, edita y borra actualizando places'`;
    - `'al cambiar de usuario o cerrar sesión, places se vacía'`.
  - `saved-places.spec` (la sección):
    - vacío con su texto;
    - añadir (nombre + dirección) anuncia «Lugar guardado.» y vacía el formulario;
    - editar y cancelar;
    - borrar con confirmación;
    - el error 409 se muestra en `role="alert"`;
    - con 10 lugares se muestra «Has llegado al máximo de 10 lugares.»;
    - esqueleto mientras carga.
  - `place-autocomplete.spec`:
    - `'al enfocar vacío con lugares abre «Tus lugares» con ellos'`;
    - `'al escribir, los lugares que coinciden (sin acentos ni mayúsculas) van antes que las calles'`;
    - `'elegir un lugar pone «Casa — dirección» y su posición'`;
    - `'sin lugares o sin sesión, igual que antes'`;
    - `'si el buscador falla, los lugares siguen'`.
  - e2e `saved-places.spec`:
    - con la API real de pruebas, guardar «Casa» en «Mi cuenta»;
    - en el mapa, enfocar Origen, elegir «Casa» y comprobar el texto del campo;
    - axe en «Mi cuenta».
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Las opciones de lugar guardado van en el mismo `listbox`, con un `role="group"` que lleva `aria-label="Tus lugares"` y un título visible.
  - Se mantiene el índice activo único para las flechas.
- [ ] **Step 4:** Ejecutar unitarias, lint, e2e completas y build. En verde.
- [ ] **Step 5: Commit** — `feat: «Mis lugares» y lugares guardados en el buscador`
