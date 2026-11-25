# Fase 6 — Datos abiertos del Ayuntamiento de Zaragoza — Diseño

Fecha: 2026-11-25 · Desarrolla la §8.3 del diseño principal (`2026-11-18-zaragoza-accesible-design.md`) y la tabla `official_layers` / `official_features` de su §11. Diego aprobó la propuesta en la conversación.

## Por qué

- El enunciado pide consumir al menos una API pública o datos abiertos.
- Para quien se mueve con dificultad, tres datos oficiales son útiles al planear un trayecto:
  - las obras y cortes en la calle;
  - dónde aparcar con tarjeta de movilidad reducida;
  - dónde hay un aseo público.

## Objetivos

1. **Tres capas oficiales en el mapa,** cada una con su interruptor. Todas empiezan apagadas.
   - **Obras y cortes en la vía pública:** unas 73 hoy.
   - **Plazas de aparcamiento para personas con movilidad reducida (PMR):** unas 1236.
   - **Aseos públicos gratuitos:** unos 49.
2. **Cada punto se puede consultar:** muestra sus datos y la fuente con la fecha de los datos.
3. **Cada capa encendida tiene una alternativa en texto:** una lista, para quien no usa el mapa.
4. **Sincronización diaria** desde GitHub Actions a la base de datos, y un botón en el Back-Office para forzarla.

## No objetivos

- Que los datos oficiales cambien las rutas o creen avisos solos (decidido en §8.3).
- Puntos de interés de OpenStreetMap/Overpass (§8.2, opcional y recortable).
- Más capas del Ayuntamiento.
- Editar los datos oficiales.

## Anti-objetivos

- Mostrar datos como actuales cuando no lo son. Cada capa enseña la fecha en que se copió y la fecha de actualización de la fuente, si la hay.
- Que un fallo del Ayuntamiento deje el mapa vacío o roto:
  - si la sincronización falla, se conservan los últimos datos buenos;
  - una respuesta vacía o rara no borra la capa.
- Inyectar HTML del Ayuntamiento. Algunos campos (`description`, `horario`, `accesibilidad`) traen HTML; se guardan y se muestran **como texto plano**, sin etiquetas.
- Saturar el mapa: 1236 iconos de aparcamiento a la vista de toda la ciudad.
- Romper la accesibilidad: interruptores sin nombre, información solo en el mapa o solo por color.

## Fuentes (verificadas el 2026-11-25)

Todas con coordenadas WGS84 pidiendo `srsname=wgs84`. La paginación usa `rows` (máximo 500) y `start`.

| Capa | Endpoint | Campos útiles |
|---|---|---|
| `obras` | `https://www.zaragoza.es/sede/servicio/via-publica/incidencia.json` | `id`, `title`, `calle`, `tramo`, `motivo`, `observaciones`, `tipo.title`, `inicio`, `fin`, `lastUpdated`, `geometry` (Point), `line` (LineString, opcional) |
| `aparcamiento-pmr` | `https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/equipamiento/aparcamiento-personas-discapacidad.json` | `id`, `calle_1`, `num_calle1`, `plazas`, `horario`, `tipo_reserva`, `geometry` (Point) |
| `aseos` | `https://www.zaragoza.es/sede/servicio/equipamiento/category/1040.json` (lista en `equipamiento`) | `id`, `title`, `calle`, `horario` (HTML), `accesibilidad` (HTML), `lastUpdated`, `geometry` (Point), `uri` |

Notas:
- Los aparcamientos PMR figuran en el catálogo con fecha de modificación 2022-04-29. Se dirá en la ficha («Datos del Ayuntamiento, actualizados por la fuente el …») y en el PDF.
- La paginación y el formato se manejan en el código de cada fuente (adaptador).

## Enfoques considerados

- **Leer del Ayuntamiento en cada visita** frente a **copiar a nuestra base de datos a diario.**
  - Elegido: **copia diaria**, como pide §8.3.
  - Es más rápido, no depende de que su servidor responda y respeta su servicio.
- **Dónde se ejecuta la sincronización:** **GitHub Actions** con un script del back, como la tarea diaria que ya mantiene viva la base de datos. La alternativa sería un cron dentro de Render, pero el plan gratuito se duerme.
  - Un endpoint admin `POST /api/admin/official/sync` reutiliza el mismo código para el botón del Back-Office.
- **Cómo enviar 1236 puntos a la web:**
  - **todos de una vez y agrupados en el cliente:** necesita la librería `leaflet.markercluster`;
  - **por recuadro visible:** el servidor filtra por el área del mapa;
  - **todos de una vez y solo visibles con zoom ≥ 16:** sin librerías.

  Elegido: **todo en una petición por capa, con caché HTTP de 1 hora**, y la capa de aparcamientos **solo pintada a partir del zoom 16**. Si se enciende con menos zoom, se avisa «Acércate para ver las plazas». Son pocos kB, sin dependencias nuevas y sin lógica de recuadros.

## Diseño

### Datos (migración)

```
official_layers(
  slug text PK ('obras' | 'aparcamiento-pmr' | 'aseos'),
  name text, source_url text,
  synced_at timestamptz null,          -- última sincronización buena
  source_updated_at timestamptz null,  -- máximo lastUpdated de la fuente, si lo da
  last_error text null, last_error_at timestamptz null
)
official_features(
  id serial PK,
  layer_slug text FK → official_layers,
  source_id text,                      -- id del Ayuntamiento
  location geometry(point),            -- sin SRID, como reports; consultas vía src/db/geo.ts
  line jsonb null,                     -- LineString GeoJSON de las obras, si viene
  title text, address text null,
  properties jsonb,                    -- campos ya limpios (texto plano) por capa
  UNIQUE(layer_slug, source_id)
)
```

Las tres capas se siembran en la migración, con nombre y `source_url`.

### Sincronización

- `syncLayer(db, slug, fetchFn)`:
  1. Descarga todas las páginas.
  2. Normaliza con el adaptador de la capa.
  3. Valida.
  4. En una transacción, borra las filas de la capa e inserta las nuevas.
  5. Fija `synced_at` y `source_updated_at` y limpia `last_error`.
- **Si algo falla, no se toca nada de la capa** y solo se guardan `last_error` y `last_error_at`:
  - error de red;
  - estado HTTP distinto de 200;
  - JSON inválido;
  - **0 elementos válidos**;
  - menos del 50 % de los elementos de la copia anterior. Protege contra una respuesta cortada.
- Un elemento sin coordenadas válidas, o fuera del recuadro de Zaragoza (`isInZaragoza`), se descarta y se cuenta en el resumen.
- **Obras ya terminadas:** las que tienen `fin` anterior a hoy (Europe/Madrid) no se guardan al sincronizar. Además, la lectura pública también las excluye, por si terminan entre una sincronización y otra. La regla del 50 % se compara con lo que se guardó la vez anterior, ya filtrado.
- **Migraciones:** el script llama a `runMigrations` (la misma función que usa el servidor al arrancar) antes de sincronizar. Así, el workflow funciona aunque Render aún no haya desplegado la versión con las tablas nuevas. Las migraciones son idempotentes.
- Limpieza de texto: quitar etiquetas HTML, decodificar entidades (`&oacute;` → «ó») y colapsar espacios. Todo se guarda como texto plano.
- Script `npm run sync:official` (`backend/scripts/sync-official.ts`): sincroniza las tres capas, imprime un resumen por capa y sale con código ≠ 0 solo si fallan todas.
- Workflow `.github/workflows/sync-official.yml`: diario a las 05:23 UTC, con `workflow_dispatch`. Usa el secreto `SUPABASE_DATABASE_URL` que ya existe.
- Endpoint `POST /api/admin/official/sync` (solo admin): sincroniza y devuelve el resumen.

### API pública

- `GET /api/official-layers`: las tres capas con `slug`, `name`, `count`, `syncedAt`, `sourceUpdatedAt` y `sourceUrl`.
- `GET /api/official-layers/:slug/features`: `{ features: [{ id, lon, lat, title, address, properties, line? }] }`. Cabecera `Cache-Control: public, max-age=3600`. Un slug desconocido da 404.

### Web

- **Control «Datos del Ayuntamiento»** en el panel del mapa, como sección plegable bajo el buscador y visible en ambas pestañas. Tiene tres casillas con etiqueta:
  - «🚧 Obras y cortes (73)»;
  - «♿ Aparcamiento PMR (1236)»;
  - «🚻 Aseos públicos (49)».

  Debajo de cada una, en texto pequeño: «Datos del Ayuntamiento de Zaragoza · copiados el 25/11/2026». Encenderla carga la capa una sola vez.
  - Los números salen en vivo de `GET /api/official-layers`.
  - Una capa que nunca se ha sincronizado (`syncedAt` nulo) se muestra con la casilla deshabilitada y el texto «(sin datos todavía)».
- **Mapa:**
  - marcadores circulares pequeños con borde, distintos de las chinchetas de avisos: obras en naranja oscuro con icono, aparcamiento en ebro, aseos en verde;
  - las obras con `line` pintan también el tramo como línea discontinua;
  - el popup muestra título, dirección, los campos de la capa y «Fuente: Ayuntamiento de Zaragoza»;
  - **solo para administradores**, el popup de una obra lleva además el enlace «Crear un aviso con esta obra». Lleva a `/avisar` con lugar, tipo «obras» y descripción (calle, tramo y motivo, recortada a 500) ya rellenos. El admin lo envía y luego lo acepta en la cola como cualquier aviso. Así se cumple la §8.3 («un administrador puede crear un aviso aceptado a partir de ellos») sin lógica nueva en el servidor.
  - El aparcamiento solo se pinta con zoom ≥ 16; con menos zoom, un aviso `role=status` dice «Acércate para ver las plazas de aparcamiento».
- **Alternativa en texto:** cada capa encendida añade un `<details>` «Obras y cortes (73)» con la lista de títulos, direcciones y fechas, igual que «Avisos activos».
  - El aparcamiento lista solo las 50 plazas más cercanas al centro del mapa en ese momento, con el texto «Mostrando las 50 más cercanas al centro del mapa».
- **Back-Office:** en el Panel, una tarjeta «Datos del Ayuntamiento» por capa con número, fecha de copia y último error, más el botón «Actualizar ahora».
- **Accesibilidad:**
  - las casillas son `input type=checkbox` con `label`;
  - los popups se abren también con el teclado (`keyboard: true` en esos marcadores);
  - los colores van siempre con icono y texto;
  - axe sin violaciones serias.

### Campos de la ficha por capa

- **Obras:**
  - tipo (`tipo.title`), calle, tramo y motivo;
  - «Del {inicio} al {fin}»;
  - observaciones, recortadas a 400 caracteres con «…».
- **Aparcamiento PMR:** «{calle_1} {num_calle1}», «{plazas} plaza(s)», horario y tipo de reserva.
- **Aseos:** título, calle, horario (texto plano) y accesibilidad (texto plano, si la hay).

## Decisiones de Claude (revisables)

- Las tres capas apagadas al empezar.
- Aparcamiento visible solo desde zoom 16 y lista de las 50 más cercanas.
- Regla del 50 % para no aceptar una respuesta cortada.
- Caché HTTP de 1 hora.
- Workflow a las 05:23 UTC.
- Colores e iconos de cada capa.
- Obras terminadas: se filtran al sincronizar y al leer.
- El script de sincronización aplica las migraciones antes de empezar.
- Las capas nunca sincronizadas se muestran deshabilitadas con «(sin datos todavía)».
- El aviso a partir de una obra se crea con un formulario prellenado y no con un botón que lo acepte directamente: reutiliza el flujo de moderación existente.
- Las obras oficiales no avisan en el resultado de la ruta. Mezclar «avisos de la comunidad» y «obras oficiales» confundiría; queda como posible mejora.

## Lo que queda al constructor

- Los nombres de archivos y funciones, siguiendo los módulos existentes.
- El detalle visual de los marcadores dentro del estilo Mudéjar.
- Cómo paginar cada fuente, con `rows` 500 y `start`.
