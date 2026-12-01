# Formulario de ruta «Trayecto unido» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** El formulario de ruta del mapa con el aspecto «Trayecto unido» (opción A), sin cambiar su comportamiento.

**Architecture:**
- Plantilla y estilos de `map.page`, con estilos globales `.za-trip*` en `_components.scss`.
- Un `swap()` nuevo en `MapPage`.
- Un modo `tiles` en `ChoiceGroup`.

**Spec:** `docs/superpowers/specs/2026-12-01-formulario-ruta-design.md`

## Global Constraints

- **Textos de las fichas (literales):** «Mi ubicación», «Origen en el mapa», «Destino en el mapa».
- **Intercambio:** `aria-label` del botón «Intercambiar origen y destino».
- **Se mantienen:**
  - los `data-testid` `usar-ubicacion`, `elegir-origen` y `elegir-destino`;
  - `aria-pressed`;
  - las etiquetas «Origen» y «Destino» de `app-place-autocomplete`.
- **`ChoiceGroup.layout`:** `input<'segmented' | 'tiles'>('segmented')`.

## Review Focus

1. **Intercambiar con un campo vacío:** el campo con valor pasa al otro y el vacío queda vacío; se borra la ruta mostrada.
2. **Sugerencias del buscador dentro de la tarjeta:** no se cortan; la tarjeta no lleva `overflow: hidden`.
3. **Foco con teclado en cada campo de la tarjeta:** el contorno es visible.
4. **Mosaico con 5 perfiles:** el quinto ocupa las dos columnas; con 4, ninguno.
5. **En móvil (375 px):** las tres fichas caben envolviendo, sin desbordar.

---

### Task 1: Trayecto unido, intercambio, fichas y mosaico de perfiles

**Files:**
- Modify:
  - `frontend/src/app/features/map/map.page.html`, `.ts` y `.scss`;
  - `frontend/src/app/shared/choice-group/choice-group.ts`;
  - `frontend/src/styles/_components.scss`;
  - las e2e que usan los textos antiguos de los botones.
- Test:
  - `map.page.spec.ts`;
  - `choice-group.spec.ts`;
  - una e2e nueva, `e2e/route-form.spec.ts`.

- [ ] **Step 1: Pruebas (fallan)**:
  - `map.page.spec`:
    - `'el botón Intercambiar cambia origen por destino y borra la ruta mostrada'`;
    - `'intercambiar con el destino vacío deja el origen vacío y pasa el valor al destino'`;
    - `'las fichas dicen «Mi ubicación», «Origen en el mapa» y «Destino en el mapa»'`, con sus `data-testid`;
    - `'origen y destino están en la tarjeta .za-trip con sus marcas'`;
    - `'el perfil usa el mosaico (layout tiles)'`.
  - `choice-group.spec`:
    - `'layout tiles añade la clase de mosaico y el último impar ocupa dos columnas'`;
    - `'por defecto sigue segmented'`.
  - e2e `route-form.spec`:
    - `'con teclado se recorre origen, intercambiar, destino, fichas y perfiles'`;
    - `'las sugerencias se ven por encima de la tarjeta'`;
    - axe en `/`;
    - `'a 375 px no hay scroll horizontal'`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Iconos SVG en línea: diana para ubicación y plano plegado para el mapa.
  - El estilo de los campos dentro de la tarjeta se hace con `.za-trip .form-control` en `_components.scss`.
- [ ] **Step 4:** Ejecutar unitarias, lint, e2e completas y build. Capturas a 1280 y 375 px para revisarlo a ojo.
- [ ] **Step 5: Commit** — `feat: formulario de ruta «Trayecto unido»`
