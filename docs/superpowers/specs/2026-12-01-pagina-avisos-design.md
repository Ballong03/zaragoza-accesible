# Página «Avisos» — Diseño (cambio pequeño)

Fecha: 2026-12-01 · Pedido por Diego.

## Por qué

- La lista «Avisos activos en el mapa» está debajo del buscador de rutas y mezcla avisos de usuarios con los del Ayuntamiento.
- Hoy son 54, casi todos del Ayuntamiento, así que el panel del mapa queda larguísimo.
- Diego quiere sacarla del mapa a un apartado propio, **«Avisos»** en la cabecera, separado en **avisos de usuarios** y **avisos del Ayuntamiento**.

## Decisiones de Diego

1. La lista sale del panel del mapa.
2. Nuevo enlace **«Avisos»** en la cabecera, que lleva a una **página con dos pestañas** (opción A). Se descartó el menú desplegable con dos páginas (opción B).

## Diseño

### Ruta
- `/avisos`, con título «Avisos · Zaragoza a Paso».
- Es pública: no hace falta sesión.
- Cada pestaña se puede enlazar con `?ver=usuarios` (por defecto) o `?ver=ayuntamiento`.

### Cabecera
- Enlace «Avisos» justo después de «Mapa», con `routerLinkActive` y `aria-current="page"` como el resto.

### Página
- **Título:** `h1` «Avisos».
- **Texto breve:** «Avisos activos en Zaragoza: los que envían los vecinos, ya revisados, y las obras y cortes que publica el Ayuntamiento.»
- **Pestañas** con el patrón ARIA que ya usa el mapa (flechas izquierda y derecha, Inicio y Fin):
  - «De usuarios (N)»;
  - «Del Ayuntamiento (N)».
- **Cada aviso de usuario** es una tarjeta con:
  - emoticono y nombre del tipo;
  - la descripción;
  - «Fin previsto: dd/mm/aaaa» si lo tiene;
  - el enlace **«Ver en el mapa»** a `/?lon=…&lat=…`, el que ya existe para centrar el mapa en un punto.
- **Cada aviso del Ayuntamiento** es una tarjeta con:
  - la etiqueta «Ayuntamiento»;
  - 🚧 y la dirección;
  - la descripción (tramo y motivo);
  - el fin previsto;
  - el enlace «Ver en el mapa».
- **Mientras carga:** esqueleto (`app-skeleton-list`).
- **Si falla:**
  - «No se han podido cargar los avisos.», en la pestaña de usuarios;
  - «No se han podido cargar los avisos del Ayuntamiento.», en la otra.

  Cada pestaña carga y falla por separado.
- **Vacía:**
  - «No hay avisos de usuarios activos.»
  - «No hay avisos del Ayuntamiento activos.»

### Mapa
- Se quita `<app-active-reports>` del panel. Las **chinchetas siguen en el mapa**.
- En su lugar queda un enlace discreto: **«Ver la lista de avisos (N)»** a `/avisos`, para que la alternativa en texto al mapa siga a un clic.
- El componente `ActiveReportsList` se elimina; su contenido pasa a la página.

### Datos
- Los mismos endpoints de hoy: `GET /api/reports/active` y `GET /api/official-works`.
- No hay cambios en el servidor.

## Decisiones de Claude (revisables)

- Pestañas enlazables con `?ver=`, y «De usuarios» abierta por defecto.
- El enlace «Ver en el mapa» en cada aviso.
- El enlace «Ver la lista de avisos (N)» en el panel del mapa.
- Los textos de los estados vacíos y de error.

## Lo que queda al constructor

- Los nombres internos.
- El estilo de las tarjetas, dentro del estilo Mudéjar (`za-card`, `za-pill`).
