# Repaso de accesibilidad — Diseño (fase 7, parte 3)

Fecha: 2026-12-01. Alcance aprobado por Diego.

## Por qué
- El diseño principal (§9) promete WCAG 2.1 AA, un recorrido con teclado y una revisión manual con lector de pantalla antes de la entrega.
- Durante las últimas funciones han quedado apuntados detalles menores de accesibilidad.

## Alcance

### 1. Revisión automática completa
- Una e2e pasa axe por todas las páginas, con sesión cuando hace falta:
  - mapa con una ruta calculada;
  - «Avisos», en las dos pestañas;
  - login y registro;
  - «Mi cuenta», con lugares;
  - avisar;
  - Back-Office: panel, avisos, usuarios, tipos y perfiles.
- Otra e2e recorre con teclado el flujo principal: saltar al contenido, Origen, Destino, perfil, «Calcular ruta» y la ruta con sus pasos.
- Se arregla lo que salga.

### 2. Detalles menores pendientes
- **«Avisos»:**
  - cada «Ver en el mapa» lleva contexto oculto con el tipo o la dirección, para que los enlaces se distingan en la lista de enlaces del lector;
  - `aria-controls` solo en la pestaña activa, que es la única con panel.
- **Bordes de controles con contraste ≥ 3:1** (`--za-borde`):
  - tarjeta de trayecto;
  - fichas;
  - botón de intercambiar;
  - perfiles en mosaico.
- **Foco:**
  - al cerrar la pantalla de arranque con «Ver el mapa mientras tanto», el foco va al contenido principal;
  - en «Mis lugares», «Editar» lleva el foco al campo Nombre;
  - tras borrar, el foco va al título de la sección.
- **Buscador con lugares guardados:**
  - la opción marcada con las flechas no se pierde cuando llegan las calles;
  - si el buscador de calles falla, se dice en la lista aunque haya lugares que coincidan.

### 3. Guía para la revisión manual
- Documento `docs/revision-lector-pantalla.md` con los pasos para revisar con:
  - NVDA y Firefox o Chrome, en Windows;
  - VoiceOver en iPhone.
- Incluye una lista de comprobación por página y qué debe oírse en cada paso.
- La revisión la hace Diego, que anota lo que falle.

## Fuera del alcance
- El alto contraste y el tamaño de letra: descartados por Diego.
