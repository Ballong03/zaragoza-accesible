# Repaso de accesibilidad Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Pasar axe y teclado por toda la app, arreglar lo que salga y los detalles menores apuntados, y escribir la guía de revisión manual.

**Spec:** `docs/superpowers/specs/2026-12-01-repaso-accesibilidad-design.md`

## Global Constraints
- **axe:** sin violaciones `serious` ni `critical` con las etiquetas wcag2a, wcag2aa y wcag21aa.
- **Textos ocultos en «Ver en el mapa»:**
  - `: <tipo> — <descripción recortada a 60>` en los de usuarios;
  - `: <dirección o título>` en los del Ayuntamiento.

## Review Focus
1. Una página con sesión de administrador que no se había pasado por axe (usuarios, tipos, perfiles).
2. Focus trap o foco perdido al cerrar diálogos.
3. El contraste de los bordes nuevos.
4. La lista del buscador cuando falla el buscador de calles y hay lugares guardados.
5. Que los textos ocultos no rompan las pruebas que buscan «Ver en el mapa» por su nombre.

---

### Task 1: Revisión automática completa
- [ ] e2e `a11y-full.spec.ts`: axe por cada página del alcance (admin con `E2E_ADMIN`) y el recorrido de teclado del flujo principal.
- [ ] Ver qué falla y arreglarlo, con prueba unitaria donde aplique.
- [ ] Commit: `test(a11y): revisión axe y de teclado de toda la app`.

### Task 2: Detalles menores
- [ ] Pruebas que fallan:
  - `alerts.page.spec`: «Ver en el mapa» tiene el contexto oculto; la pestaña inactiva no lleva `aria-controls`.
  - `place-autocomplete.spec`:
    - la opción marcada se conserva al llegar las calles;
    - el fallo del buscador sale con lugares guardados.
  - `saved-places.spec`: el foco va a Nombre tras «Editar» y al `h2` tras borrar.
  - `startup-screen` / e2e: tras «Ver el mapa mientras tanto», `document.activeElement` es `#contenido`.
  - e2e: el contraste de los bordes ≥ 3:1, calculado del color computado contra blanco.
- [ ] Implementar.
- [ ] Ejecutar la suite completa, el lint y el build.
- [ ] Commit: `fix(a11y): detalles de accesibilidad pendientes`.

### Task 3: Guía de revisión manual
- [ ] `docs/revision-lector-pantalla.md`.
- [ ] Enlazar la guía desde el README.
- [ ] Commit.
