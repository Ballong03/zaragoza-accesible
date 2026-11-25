# Obras del Ayuntamiento como avisos oficiales — Diseño

Fecha: 2026-11-25 · Cambia una decisión de la fase 6 (`2026-11-25-fase-6-datos-abiertos-design.md`): allí las obras oficiales eran solo informativas. Diego lo decidió así en la conversación.

## Por qué

- Diego quiere que en el mapa se vean, para todos los usuarios y sin encender nada, las obras y cortes que publica el Ayuntamiento.
- Quiere también que **las rutas las esquiven, aunque haya que dar más rodeo**.
- Todo ello además de los avisos que crean los propios usuarios.

## Decisiones de Diego

1. Las obras oficiales **salen siempre en el mapa** y en la lista **«Avisos activos»**.
2. Las rutas **las esquivan todas**, aunque se den rodeos. No hace falta el mensaje «obra cerca de tu ruta».
3. **Se respeta primero el perfil.** Si no hay ruta adaptada al perfil sin pasar por una calle en obras, se manda por la calle en obras y **salta un aviso en pantalla** que lo explica.

## Objetivos

- **Avisos oficiales visibles para todos:** las incidencias de «Afecciones importantes», «Cortes de tráfico» y «Afecciones al transporte público» salen en el mapa y en «Avisos activos» como avisos del Ayuntamiento. Se distinguen de los de usuarios.
- **Rutas que las esquivan,** como los avisos aceptados que bloquean el paso.
- **Datos lo más al día posible:** la copia pasa de diaria a **cada hora**.
- **Corregir el fallo de la captura:** en pantallas grandes, el mapa no ocupa todo el alto y deja una franja gris.

## No objetivos

- **Los «Cortes de agua» se quedan fuera** (12 hoy). No afectan a quien va a pie.
- Cambiar las otras dos capas (aparcamiento PMR y aseos): siguen como capas informativas que se encienden a mano.
- Moderar las obras oficiales: no pasan por la cola del Back-Office, porque ya vienen del Ayuntamiento.

## Anti-objetivos

- **Que una ruta se quede sin calcular por esquivar obras.** Se mantiene el último recurso que ya existe: si no hay ruta posible, se calcula sin esquivar y se avisa.
- Que las obras terminadas sigan esquivándose (se filtran por `fin`, como en la fase 6).
- Confundir avisos oficiales con avisos de vecinos: siempre dicen de dónde vienen.

## Enfoques considerados

- **Convertir cada obra oficial en un aviso de la tabla `reports`** (aceptado, tipo «obras», sin autor):
  - reutiliza todo tal cual;
  - pero mezcla datos de dos orígenes, llena la pestaña «Aceptados» del Back-Office con 60 elementos que el admin no debe tocar, y obliga a borrar y recrear avisos en cada copia horaria.
- **Mantenerlas en `official_features` y sumarlas donde se usan los avisos (elegido):**
  - el cálculo de zonas a evitar y la lista pública de avisos activos leen también las obras oficiales;
  - los datos de cada origen siguen separados y la moderación no cambia;
  - se aprovecha el tramo (`line`) que trae el Ayuntamiento.

## Diseño

### Qué obras cuentan

Las filas de `official_features` de la capa `obras` que cumplen:
- son visibles hoy: `fin` nulo o mayor o igual que hoy (`visibleFeatures` de la fase 6);
- su `tipo` no es «Cortes de Agua». La comparación ignora mayúsculas y acentos. Es una lista de exclusión: si el Ayuntamiento añade un tipo nuevo, se esquiva, en línea con «esquivarlas todas».

El filtro va en una función compartida, `activeOfficialWorks(db)` (o una condición SQL reutilizable), que usan la ruta y la lista.

### Rutas: zonas a evitar

`findReportsToAvoid` (`backend/src/modules/routing/avoid.ts`) añade, además de los avisos aceptados que bloquean, las obras oficiales activas dentro del mismo rectángulo de búsqueda (trayecto más 1 km de margen):
- **Con tramo (`line`):** círculos de 25 m (el radio del tipo «obras») cada 25 m a lo largo de la línea. Así se esquiva la calle cortada entera, no solo un punto.
- **Sin tramo:** un círculo de 25 m en su punto.
- **Origen o destino dentro de una obra:** se quitan solo los círculos que contienen el origen o el destino, no la obra entera. Así se sigue esquivando el resto de una calle cortada larga.
- Las zonas se unen a las de los avisos en el mismo `MultiPolygon` de `avoid_polygons`, con un límite de **150 círculos** en total. Los avisos de usuarios se conservan siempre. Si hay que recortar, se recortan los círculos oficiales, empezando por los más lejanos a la línea recta origen–destino. Así la petición a ORS no crece sin control.
- **Orden ante una ruta imposible** (decisión 3 de Diego). Para cada nivel de perfil (perfil → silla básica → a pie):
  1. con avisos de usuarios **y** obras oficiales;
  2. si no hay ruta, con avisos de usuarios pero **sin** obras oficiales.

  Solo se baja al siguiente nivel de perfil si ninguna de las dos da ruta. El último recurso sin esquivar nada se mantiene.
- **Si la ruta final atraviesa obras oficiales que no se han podido esquivar,** el resultado lo dice con un aviso propio:
  - se considera que la atraviesa si alguna de sus zonas de 25 m toca el trazado;
  - el resultado lleva `officialWorksOnRoute: { title, address, tramo }[]`;
  - en pantalla **salta un aviso destacado** (`role="alert"`, arriba del resultado de la ruta, también en la respuesta del asistente) que dice: «No hay una ruta adaptada a tu perfil que evite todas las obras. Vas a tener que pasar por una calle en obras: <calle> (<tramo>)». La lista de avisos cercanos solo recoge avisos de usuarios, así que sin este aviso el usuario no sabría por qué. El mensaje «obra cerca de tu ruta» descartado por Diego era para las rutas normales, que sí las esquivan.

### Avisos activos (lista y mapa)

- `GET /api/reports/active` sigue devolviendo los avisos de usuarios. Las obras oficiales llegan por un endpoint propio, **`GET /api/official-works`**, que devuelve la forma de un aviso público más un campo de origen:

  ```
  { id: 'zgz-<source_id>', source: 'ayuntamiento', lon, lat, description, type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
    title, address, line, expectedEndDate, properties }
  ```

  Así no se rompe a quien ya consume `/active`. Lleva `Cache-Control: public, max-age=600`.
- **Web:**
  - el mapa carga las dos listas;
  - los avisos oficiales se pintan con la misma chincheta de aviso, pero con borde azul Ebro y la etiqueta «Ayuntamiento» en el tooltip y la ficha;
  - el tramo se dibuja como línea discontinua;
  - la ficha muestra tipo, tramo, motivo, fechas y «Fuente: Ayuntamiento de Zaragoza».
- **«Avisos activos en el mapa (N)»** incluye las dos listas. Cada aviso oficial se marca con el texto «Ayuntamiento», no solo con color.
- **El resultado de la ruta** («Avisos en tu ruta» / avisos cercanos) no cambia: sigue con los avisos de usuarios. No se añade el mensaje «obra cerca de tu ruta», por decisión de Diego.

### Panel «Datos del Ayuntamiento»

- Desaparece la casilla «Obras y cortes», porque ahora siempre están a la vista. Quedan «Aparcamiento PMR» y «Aseos públicos».
- El enlace de admin «Crear un aviso con esta obra» se elimina: ya se esquivan solas.
- La tarjeta del Back-Office sigue mostrando las tres capas: la de obras, como «Obras y cortes (avisos oficiales)».

### Copia cada hora

- El workflow `sync-official.yml` pasa a `cron: '23 * * * *'` (cada hora, en el minuto 23).
- Se mantienen `concurrency`, `timeout-minutes` y que solo se ejecute desde `main`.
- Coste: unos 720 minutos de Actions al mes. Entra en la capa gratuita, pero queda anotado en el README.

### Fallo de la franja gris

- **Causa probable:** Leaflet calcula su tamaño al crearse, antes de que el layout de pantalla completa termine de crecer, y no se recalcula.
- **Arreglo:** un `ResizeObserver` sobre el contenedor del mapa que llama a `map.invalidateSize()`, y se desconecta al destruir el componente.
- **Prueba:** e2e a 1920×1080 en la que el mapa ocupa todo el alto disponible, con las teselas pintadas hasta abajo.

## Decisiones de Claude (revisables)

- Endpoint propio `/api/official-works` en vez de mezclarlo en `/api/reports/active`.
- Radio de 25 m y círculos cada 25 m a lo largo del tramo, con un máximo de 150 círculos.
- Chincheta igual con borde azul y la etiqueta «Ayuntamiento».
- Quitar la casilla de obras y el enlace «Crear un aviso con esta obra».
- Copia cada hora en el minuto 23.

## Lo que queda al constructor

- Los nombres internos.
- Cómo muestrear la línea cada 25 m (interpolación lineal en metros).
- El detalle visual del borde y la etiqueta dentro del estilo Mudéjar.
