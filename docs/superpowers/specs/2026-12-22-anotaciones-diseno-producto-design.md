# Anotaciones del diseñador de producto — diseño

Fecha: 22-12-2026 · Rama de la primera entrega: `feat/retoques-anotaciones`

## Por qué

Un diseñador de producto probó la web y dejó un documento con capturas. Sus notas coinciden en buena parte con la
revisión de usabilidad anterior (ruta visible en el móvil, duplicados del buscador, obras solo de tu ruta). Diego aprobó
unirlas en siete entregas, en este orden. Cada una va en su rama, con revisión, y solo se une a `main` con su permiso.

## Entregas

1. **Retoques rápidos** (esta rama; detalle abajo).
2. **Pulsar en el mapa en cualquier momento**: marcador con «Salir desde aquí», «Ir hasta aquí», «Guardar lugar». Con
   origen, destino y perfil, la ruta se calcula sola. Los botones «Origen/Destino en el mapa» se quedan (teclado).
3. **La ruta, aparte de la búsqueda**: vista «Tu ruta» (resumen, avisos, pasos con flechas de giro, «← Cambiar
   búsqueda»); en el móvil, hoja inferior que deja ver la ruta. Incluye las obras solo de tu ruta, escaleras
   localizadas y tiempo por perfil (prioridad 3 de la revisión anterior).
4. **Asistente flotante**: botón redondo abajo a la derecha que abre una ventana de chat con presentación y tres
   preguntas de ejemplo; desaparece la pestaña «Pregúntame».
5. **Mi cuenta**: «Borrar mi cuenta» (con confirmación) y resumen «Has planificado N rutas, X km».
6. **Modo oscuro** con interruptor en la cabecera.
7. **Orden de lectura y «Saltar al contenido»** sobre el diseño nuevo; luego, el resto de la lista de usabilidad.

Fuera de alcance (irán a la memoria como trabajo futuro): modo acompañante y puntos de interés / rutas recomendadas.
Las confirmaciones de acciones críticas ya existen (borrar lugar, bloquear usuario, cambiar rol, borrar tipos y
perfiles); el diseñador las valoró bien, no se tocan.

## Entrega 1 — Retoques rápidos

| Nota | Cambio |
|---|---|
| «Dictar» se entendería mejor con un micrófono | Icono de micrófono en «Dictar» y de avión de papel en «Enviar» (con su texto: el texto sigue siendo el nombre accesible). |
| Márgenes del buscador y del desplegable | El texto del campo deja de pegarse al borde de foco (relleno horizontal, alineado con la etiqueta). El desplegable ocupa todo el ancho de la tarjeta de trayecto, por encima del botón de intercambiar, para que las direcciones no se partan en tres líneas. |
| Direcciones repetidas (revisión anterior) | El servidor quita de la respuesta «, España», descarta las repetidas (misma etiqueta sin acentos ni mayúsculas) y devuelve como máximo 4. |
| Una ✕ para borrar el texto | Botón «Borrar origen» / «Borrar destino» dentro del campo cuando tiene texto: vacía texto y valor, cierra la lista y devuelve el foco al campo. |
| No se entiende qué hacen «Origen/Destino en el mapa» | El aviso «Pulsa en el mapa para elegir el destino» sale justo debajo de los botones (hoy sale tras «Calcular ruta») con un botón «Cancelar», y el mapa muestra una franja con el mismo texto. |
| Iconos de salida y destino en el mapa | Origen y destino del mapa usan las mismas marcas que el formulario: punto con halo para el origen, chincheta ladrillo para el destino. |

Decisiones mías (Claude): el límite de 4 resultados y quitar «, España» se hace en el servidor para que valga también
para el asistente; la ✕ es un `<button>` real con nombre accesible, no un `input type=search`, para controlar el foco y
que funcione igual en todos los navegadores.

## Entrega 2 — Pulsar en el mapa en cualquier momento

- **Clic en el mapa** (sin el modo «Origen/Destino en el mapa» activo): aparece un marcador provisional y un globo con
  «Salir desde aquí», «Ir hasta aquí» y, con sesión, «Guardar lugar». Cerrar el globo quita el marcador. Los clics en
  chinchetas de avisos o puntos oficiales siguen abriendo su propio globo.
- **Guardar lugar** abre un diálogo nativo (como los demás de la web) con el campo «Nombre» y la dirección del punto;
  al guardar se anuncia «Guardado como «Casa»» y el lugar aparece en las sugerencias de Origen/Destino.
- **Cálculo automático**: en cuanto hay origen, destino y perfil (y no hay ya una ruta para esa combinación ni se ha
  intentado ya), la ruta se calcula sola. No mueve el foco (la persona puede estar rellenando el formulario); se
  anuncia «Ruta calculada.» en una región viva. El botón «Calcular ruta» se queda: vuelve a intentarlo y lleva el foco
  al resultado, como hasta ahora.
- Los botones «Origen/Destino en el mapa» se quedan: son el camino con teclado.

Decisiones mías (Claude): un intento automático por combinación (si falla, no se repite en bucle; el botón sí
reintenta); el globo se construye con elementos DOM y botones reales (Leaflet no renderiza Angular); el diálogo de
guardar vive en la página del mapa, no en el globo, para tener foco atrapado y Escape como en el resto de diálogos.

## Entrega 3 — La ruta, aparte de la búsqueda

Quejas que resuelve: búsqueda e instrucciones mezcladas en un solo panel; pasos sin iconos; en el móvil la ruta se
pierde al bajar a los pasos; el mapa sigue lleno de obras y avisos que no tocan tu ruta; «escaleras ≈ 1 m» sin decir
dónde; el tiempo siempre «a pie» aunque vayas en silla o con andador.

**Panel con dos vistas** dentro de «Buscar ruta»:
- *Búsqueda* (el formulario de siempre). Si ya hay una ruta para lo que está en el formulario, bajo «Calcular ruta»
  aparece «Ver tu ruta · 12 min».
- *Tu ruta*: botón «← Cambiar búsqueda» arriba; título «Tu ruta» con «De … a …»; resumen (tiempo a tu ritmo y
  distancia); alertas (obras, ruta alternativa); «Ojo en el camino» con cada tramo de escaleras («Escaleras en el
  paso 5, ≈ 6 m» + «Ver en el mapa»); avisos de vecinos cerca; pasos con flecha de giro (izquierda, derecha, ligera,
  recto, rotonda, salida, llegada) y la marca «Escaleras» en el paso que las tiene.
- Calcular con el botón lleva a *Tu ruta* con el foco en su título (como hoy). El cálculo automático **no** cambia de
  vista (si estás rellenando el formulario no se te quita de delante): pinta la ruta en el mapa, muestra «Ver tu ruta»
  y lo anuncia. «Cambiar búsqueda» vuelve al formulario con el foco en Origen; «Ver tu ruta» vuelve con el foco en el
  título.

**Mapa con ruta**: solo se pintan las obras del Ayuntamiento y los avisos de vecinos que están en tu ruta; vuelven
todos al quitar la ruta. Cada tramo de escaleras tiene su marca (triángulo dorado). «Ver en el mapa» centra el mapa en
ese tramo.

**Móvil**: en *Tu ruta* el mapa se queda fijo arriba (sticky) mientras bajas por los pasos, así la ruta no se pierde.
Una hoja arrastrable se descartó: es difícil de usar con lector de pantalla y con temblor de manos.

**Tiempo por perfil**: cada perfil tiene `speedKmh` (silla 3,5; carrito 4; persona mayor 3; muletas o andador 2,5;
ceguera o baja visión 3,5) y el Back-Office lo deja cambiar. La duración es distancia ÷ velocidad (sin velocidad, la de
ORS). El resumen dice «a tu ritmo» en vez de «a pie».

**Servidor**: cada paso lleva `type` (maniobra de ORS) y `at` (punto donde empieza); la ruta lleva `stairs`
(`at`, `distanceM`, `stepIndex`) sacado de `extras.waytype.values`; `officialWorksOnRoute` lleva `id`, `lon`, `lat`.

Decisiones mías (Claude): las velocidades son estimaciones prudentes y se explican en la memoria; juntar pasos de menos
de 15 m y tutear las instrucciones van en la entrega 7, con el resto de la lista de usabilidad.

## Entrega 4 — Asistente flotante

Quejas que resuelve: el asistente está mezclado con la búsqueda (pestaña «Pregúntame») y parece un formulario, no un
chat; no se sabe qué es hasta usarlo.

- **Botón flotante** abajo a la derecha del mapa, con icono de bocadillo y el texto «Pregúntame» (el texto ayuda a
  saber qué es; un icono solo no lo explica). Los botones de zoom de Leaflet pasan arriba a la derecha para no
  chocar con él. Desaparecen las pestañas: el panel es solo la búsqueda y la ruta.
- **Ventana de chat**: `<dialog>` nativo con `showModal()` (foco atrapado, Escape cierra, al cerrar el foco vuelve al
  botón). En escritorio, ventana de 400 px abajo a la derecha sin oscurecer el mapa; en el móvil, a pantalla
  completa. Cabecera con avatar, «Asistente de Zaragoza a Paso», una línea «Te busco rutas accesibles por Zaragoza.
  No le cuentes datos personales.» y botón «Cerrar el asistente». La conversación se conserva al cerrar y abrir.
- **Presentación y preguntas de ejemplo**: sin conversación, un primer mensaje del asistente («Hola, soy el asistente
  de Zaragoza a Paso. Dime a dónde quieres ir y cómo te mueves, y te busco una ruta sin obstáculos.») y tres botones
  que envían su pregunta: «Del Pilar a la Aljafería con el carrito», «A la estación Delicias en silla de ruedas»,
  «Al Parque Grande sin escaleras».
- **Caja de texto de chat**: campo «Escribe tu pregunta» con botones de icono «Dictar» (micrófono, `aria-pressed`) y
  «Enviar» (avión de papel), con nombre accesible y 44 px; Enter envía y Mayús+Enter salta de línea. «Usar mi
  ubicación» queda como ficha debajo.
- **Ruta del asistente**: se pinta en el mapa y en el panel, como hasta ahora; el mensaje lleva «Ver la ruta en el
  mapa», que cierra el chat y lleva a «Tu ruta» (en el móvil el chat tapa el mapa).

Decisiones mías (Claude): `showModal()` también en escritorio, por el foco atrapado y Escape gratis; el fondo es
transparente para seguir viendo el mapa. Las preguntas de ejemplo son fijas (no dependen de la IA).

## Entrega 5 — Mi cuenta: resumen y «Borrar mi cuenta»

Decisión de Diego: **no se guardan las rutas** (la política de privacidad lo promete), así que no hay «N rutas, X km».
El resumen usa lo que ya existe.

- **«Lo que has aportado»** (`GET /api/me/stats`): avisos enviados, ya resueltos y lugares guardados en tres cifras,
  una frase («De tus 4 avisos: 2 ya están resueltos, 1 está publicado y 1 espera revisión.»; sin avisos, «sé el
  primero en avisar») y «Tienes cuenta desde el …».
- **«Borrar mi cuenta»** (`DELETE /api/me`, cuerpo `{ deleteReports?: boolean }`): sección al final de «Mi cuenta» con
  botón que abre un `<dialog>` de confirmación como los demás. Se borran cuenta, perfil de movilidad y lugares
  (cascade); los avisos quedan sin dueño (`user_id` a null) o, si marcas «Borrar también mis avisos», se borran con
  sus fotos. Después se cierra la sesión y se va al mapa con el aviso «Tu cuenta se ha borrado…» enfocado.
- La última cuenta de administración no se puede borrar (409, con el motivo en el diálogo).
- La política de privacidad dice ahora que puedes borrarla tú desde «Mi cuenta».

## Entrega 6 — Modo oscuro

- **Interruptor** «Modo oscuro» en la cabecera (`aria-pressed`): en escritorio, un botón redondo con una luna al
  final del menú; en el móvil, dentro de «Menú» con su texto. Sin elección, sigue al sistema
  (`prefers-color-scheme`); lo elegido se guarda en este navegador (`localStorage` `za_tema`).
- **Sin destello**: `public/tema.js` (script propio, permitido por la CSP `script-src 'self'`) pone `data-bs-theme`
  en `<html>` antes de pintar; `ThemeService` lo mantiene después.
- **Colores**: Bootstrap 5.3 con `data-bs-theme="dark"` y la paleta Mudéjar en oscuro como variables CSS
  (`--za-*`), con contrastes AA medidos sobre la superficie (texto 13,4:1, suave 8,8:1, ebro 8,3:1, ladrillo
  7,3:1). Tokens nuevos para fondos: `--za-superficie`, `--za-ebro-fondo` (rellenos con texto blanco),
  `--za-tinta-fondo`, `--za-aviso-fondo`, `--za-ladrillo-claro`, `--za-verde-claro`, `--za-neutro-fondo`.
  La cabecera ya era oscura y no cambia.
- **Mapa**: las teselas de OpenStreetMap se oscurecen con un filtro (invertir y girar el tono); los controles, los
  globos y las etiquetas usan la paleta oscura. La ruta y los marcadores no cambian: su borde blanco los destaca
  igual sobre el mapa oscuro.
- Sin elección guardada, si el sistema cambia de modo con la página abierta, la app cambia también.
- Pruebas: axe sin fallos serios en todas las pantallas en oscuro (`e2e/dark.spec.ts`).

## Entrega 7 — Orden de lectura y lista de usabilidad

- **Orden de lectura**: en el HTML del mapa, el panel (título y formulario) va antes que el mapa; en el móvil el
  mapa se sigue viendo arriba (CSS `order`). «Saltar al contenido» lleva a `<main>`, que ahora empieza por el
  formulario. Las obras ya solo salen las de tu ruta (entrega 3).
- **Indicaciones**: de tú siempre (las plantillas de usted de OpenRouteService se pasan a tuteo en el servidor) y
  los pasos de menos de 15 m se juntan con el siguiente («Gira a la izquierda y enseguida gira a la derecha…»), sin
  juntar la salida ni la llegada; las escaleras se reindexan al paso nuevo.
- **Distancias y tiempos** con espacio de no separación («850 m», «12 min»): no se parten de línea.
- El error «Elige el origen y el destino» se borra en cuanto se escribe en Origen o Destino.
- **Textos del Ayuntamiento en lenguaje normal** al importarlos: mayúsculas a tipo título (las siglas y los
  números romanos se quedan), abreviaturas desarrolladas («C/» → «Calle», «Pza.» → «Plaza»), sin «null», y en las
  obras la dirección sale del título bien escrito más el número («Calle Jerónimo Cáncer, 8» en lugar de
  «CANCER JERONIMO, 8»). Se aplica en la próxima sincronización.
- **Asistente**: la explicación de la IA ya no repite los problemas ni los avisos (se muestran aparte, encima); a la
  IA no le llega texto escrito por vecinos. Sabe buscar **aseos públicos y plazas PMR** cerca de un sitio o de tu
  ubicación (los 3 más cercanos a menos de 2 km, con distancia, dirección, accesibilidad u horario, y «Ver en el
  mapa», que marca el sitio). Si se le pide otra cosa, dice lo que sabe hacer.
- **Acceso**: al llegar desde «Avisar de un problema», una línea explica por qué hace falta cuenta; «Mostrar
  contraseña» (interruptor con `aria-pressed`) en el acceso y el registro; «¿Has olvidado tu contraseña?» explica
  cómo recuperarla (Google o escribir al email de contacto). Diego decidió dejar el restablecimiento por email como
  trabajo futuro: la app no tiene servicio de correo.
- **Una sola acción principal**: «Avisar de un problema» de la cabecera pasa a contorno; la rellena es «Calcular ruta».
- **Avisos**: filtro «Todos / Cerca de mí / En mi ruta» (radios). Elegir «Cerca de mí» no pide la ubicación (con
  las flechas se pasa por esa opción sin querer): se pide con «Usar mi ubicación». Una sola región viva, siempre en
  la página, anuncia el resultado; los números de las pestañas cuentan lo filtrado. «Cerca de mí» deja los de
  menos de 1 km, del más cercano al más lejano, con la distancia; «En mi ruta» usa la última ruta vista en el mapa
  (en memoria); si no hay, invita a calcular una. Sin avisos de vecinos: «Sé el primero en avisar».
- «Datos del Ayuntamiento» del mapa pasa a «Mostrar en el mapa: aseos, plazas PMR y obras».
