# Retoques rápidos (anotaciones) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Entrega 1 del diseño: iconos en el asistente, márgenes y ✕ del buscador, sin direcciones repetidas, aviso
de «pulsa en el mapa» visible y marcas de origen/destino iguales en mapa y formulario.

**Architecture:** Un cambio en el servidor (`geocodeRoutes`) y cambios de plantilla/estilo en el front.

**Tech Stack:** Express 5 + vitest/supertest; Angular 22 zoneless + Vitest; Leaflet.

**Spec:** docs/superpowers/specs/2026-12-22-anotaciones-diseno-producto-design.md

## Global Constraints

- Textos en español y tuteando. Botones con texto visible o `aria-label`; iconos con `aria-hidden="true"`.
- Objetivos táctiles de al menos 44×44 px. Sin cambios de contraste respecto a los tokens actuales.

## Review Focus

- Pulsar la ✕ con la lista abierta: se cierra la lista y el foco vuelve al campo (no se pierde en el `<body>`).
- La ✕ no debe enviar el formulario (type="button") ni aparecer con el campo vacío.
- Dos resultados con la misma etiqueta pero distinto acento o mayúsculas cuentan como repetidos.
- Cancelar el modo «elegir en el mapa» con el botón nuevo deja `pickMode` a null y quita la franja del mapa.
- La caché del geocodificador guarda ya la lista limpia (no hay que limpiar en cada acierto).

---

### Task 1: Geocodificador sin repetidos

**Files:** Modify `backend/src/modules/routing/routing.routes.ts`; Test `backend/test/geocode-api.test.ts` (o el
test existente de `/api/geocode`).

- [ ] Test: con ORS devolviendo 6 lugares (dos «Calle de Ramiro I de Aragón, Zaragoza, España» que difieren en
  mayúsculas/acentos), la respuesta tiene ≤ 4, sin repetidos, y sus etiquetas no acaban en «, España».
- [ ] Implementar `cleanPlaces(places: Place[]): Place[]` (exportada) y aplicarla antes de cachear.
- [ ] Tests, lint y commit.

### Task 2: Buscador — márgenes, desplegable y ✕

**Files:** `frontend/src/app/features/map/place-autocomplete/*`, `frontend/src/styles/_components.scss`.

- [ ] Test (spec del componente): con texto aparece un botón «Borrar Origen»; al pulsarlo el texto queda vacío, el
  valor es null, la lista se cierra y el foco está en el input. Sin texto, el botón no existe.
- [ ] Implementar `clear()` y el botón; estilos: relleno horizontal del input en `.za-trip`, desplegable a todo el
  ancho de la tarjeta.
- [ ] Tests y commit.

### Task 3: Aviso de «pulsa en el mapa», marcas del mapa e iconos del asistente

**Files:** `map.page.html`, `map.page.ts`, `map-view/map-view.ts`, `assistant-chat/assistant-chat.html`, specs.

- [ ] Test (map.page.spec): al pulsar «Destino en el mapa» aparece, justo tras las fichas, el aviso con un botón
  «Cancelar» que pone `pickMode` a null.
- [ ] Mover el aviso, añadir «Cancelar» y la franja sobre el mapa (`map-view`, cuando `pickMode` no es null).
- [ ] Marcas de origen/destino como `divIcon` con las mismas formas que el formulario.
- [ ] Iconos de micrófono y enviar en el asistente.
- [ ] Tests, lint, build y commit.
