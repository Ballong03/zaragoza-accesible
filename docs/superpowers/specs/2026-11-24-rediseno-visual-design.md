# Rediseño visual «Mudéjar» — Diseño

Fecha: 2026-11-24 · Antes de la fase 5 · Maquetas aprobadas: `rediseno/mapa-escritorio.png`, `rediseno/mapa-movil.png` y su HTML `rediseno/maqueta.html` (referencia visual, no código a copiar). En la maqueta de móvil, la franja y las etiquetas aún son de la v1: valen las decisiones de este documento (línea lisa oro, etiquetas sin emoticonos).

## Por qué

El diseño UX/UI es uno de los requisitos evaluados en el máster. Hoy la web es Bootstrap casi de serie (azul, gris y blanco), correcta y accesible, pero sin identidad. Diego quiere que se vea moderna y atractiva y me deja proponer el estilo.

## Objetivos

- Que la app tenga una identidad visual propia, ligada a Zaragoza, y se vea moderna en escritorio y en móvil.
- Que el mapa sea la protagonista: ocupa la pantalla y el buscador de rutas flota encima.
- Que todas las pantallas (mapa, login y registro, avisar, mi cuenta y Back-Office) compartan el mismo lenguaje visual.

## No objetivos

- No se cambia la lógica, la API ni la base de datos.
- No se cambia de librería de componentes: se sigue con Bootstrap 5.3.
- No hay modo oscuro.
- No se quitan los emoticonos de los tipos de aviso ni de los perfiles. A Diego le gustan en el mapa y se quedan en toda la app.

## Anti-objetivos: sería un fracaso aunque se vea bonito si…

- Se pierde accesibilidad:
  - contraste de texto por debajo de 4,5:1, o 3:1 en elementos gráficos;
  - foco del teclado poco visible;
  - botones de menos de 44 px;
  - información que solo se distingue por el color;
  - animaciones que no respetan `prefers-reduced-motion`.
- Desaparece alguna función que hoy existe en una pantalla (ver «Inventario» abajo).
- Se añaden decoraciones sin función: la franja de patrón de azulejo y los emoticonos decorativos en las etiquetas de la ruta fueron rechazados.

## Enfoques considerados

1. **Tema propio sobre Bootstrap (elegido).** Se cambian las variables Sass de Bootstrap, se añade una capa de estilos globales y se rehace la maquetación de cada pantalla. Mantiene el código, las pruebas y la accesibilidad actual.
2. **Cambiar a Angular Material u otra librería de componentes.** Obliga a rehacer casi todas las plantillas y las pruebas. Mucho riesgo para lo que aporta.
3. **Cambiar solo los colores y la letra.** Barato, pero no consigue el aspecto moderno que se pide; el mapa seguiría siendo una caja dentro de una columna.

Diego delegó la elección («propón tú un estilo directamente») y aprobó la dirección viendo las maquetas.

## Lo decidido

### Colores (tokens en `:root` y variables Sass de Bootstrap)

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `--za-tinta` | `#1d2433` | texto, cabecera | 15,5:1 sobre blanco |
| `--za-ebro` | `#0b5f6e` | primario: botones principales, enlaces, línea de la ruta, origen | 7,3:1 sobre blanco |
| `--za-ebro-claro` | `#e3f0f2` | fondos suaves de etiquetas y estados seleccionados | — |
| `--za-oro` | `#f2b632` | acción «Avisar de un problema», pestaña activa, línea bajo la cabecera, color del anillo de foco | solo sobre tinta (8,5:1); nunca como texto sobre blanco |
| `--za-ladrillo` | `#9a3d1e` | avisos y obras, destino, `danger` | 6,9:1 sobre blanco |
| `--za-cierzo` | `#f3f5f6` | fondo general de la página | — |
| `--za-borde` | `#7b8794` | bordes de campos de formulario y del grupo de opciones | 3,7:1 sobre blanco, 3,4:1 sobre cierzo |
| `--za-linea` | `#c9d1d6` | solo separadores decorativos (no bordes de campos) | — |
| `--za-texto-suave` | `#46505f` | subtítulos y texto secundario | 8,2:1 sobre blanco |

Asignación en Bootstrap:
- `$primary` = ebro;
- `$danger` = ladrillo;
- `$body-color` = tinta;
- `$body-bg` = cierzo;
- `$success` = `#1f6b3a` (6,5:1);
- `$warning` = oro, solo con texto tinta.

### Tipografía

- **Atkinson Hyperlegible Next**, del Braille Institute, diseñada para baja visión.
- Pesos 400 y 700, autoalojada con `@fontsource/atkinson-hyperlegible-next`. Así la CSP no cambia (`font-src 'self' data:`).
- Tamaño base 17 px y altura de línea 1,5.
- Títulos en 700 con interletrado ligeramente negativo.
- Una sola familia para títulos y texto.

### Forma

- Radios: 12 px en campos y botones, 18 px en paneles y tarjetas, píldora en las etiquetas y en el botón «Avisar».
- Sombra marcada solo en lo que flota sobre el mapa. El resto de tarjetas lleva borde fino y sin sombra, para no caer en el «todo tarjetas con la misma sombra».

### Cabecera (todas las páginas)

- Fondo tinta.
- Logotipo: cuadrado redondeado color ebro con una estrella de ocho puntas en oro (SVG en línea, `aria-hidden`) más el texto «Zaragoza Accesible» en blanco.
- Enlaces blancos. El enlace activo lleva un subrayado inferior de 3 px en oro; `aria-current` se mantiene.
- «Avisar de un problema» es un botón píldora en oro con texto tinta, **visible también sin sesión** (decisión mía): lleva a `/avisar`, cuyo guard ya redirige a login con `returnUrl`.
- Debajo, una **línea lisa de 6 px en oro**, sin patrón.
- En móvil: el menú se pliega en un botón «Menú» con `aria-expanded` y la navegación sigue accesible.

### Mapa (página principal)

- Escritorio, de 992 px en adelante:
  - el mapa ocupa todo el alto disponible bajo la cabecera;
  - el formulario va en un panel flotante a la izquierda: blanco, 380 px de ancho, radio 18 px y sombra;
  - el panel tiene título «¿A dónde vas?» y subtítulo;
  - si el contenido no cabe, el panel tiene scroll propio.
- Móvil, por debajo de 992 px:
  - el mapa arriba con unos 45 vh;
  - debajo, el panel con esquinas superiores redondeadas que «monta» sobre el mapa (margen negativo) y un asa decorativa;
  - no se arrastra: no hay gestos que dificulten el uso con lector de pantalla;
  - el resto fluye en la página.
- Perfil de movilidad: pasa de `<select>` a un **grupo de botones de opción**.
  - Por dentro son `<input type="radio">` con etiqueta, en un `fieldset` con leyenda «Me desplazo».
  - Muestra el icono y el nombre de cada perfil y se ajusta en varias líneas si hay muchos perfiles.
  - La opción elegida se marca con borde ebro, fondo blanco y negrita, no solo con color.
- El `h1` de la página pasa a ser «¿A dónde vas?» (visible, en el panel). El título de la pestaña del navegador no cambia.
- Campos origen y destino con un punto de color delante: ebro para el origen y ladrillo para el destino, a juego con los marcadores del mapa.
- Botón principal «Calcular ruta» en ebro, ancho completo y 52 px de alto.
- Resultado de la ruta:
  - duración en grande;
  - distancia y resumen al lado;
  - avisos evitados y advertencias como etiquetas píldora de texto, sin emoticonos;
  - los pasos se mantienen como lista.
- Marcadores de avisos: la chincheta en forma de gota, en ladrillo con borde blanco, con el **emoticono del tipo** dentro (la maqueta usa un icono blanco en su lugar; lo correcto es el emoticono del tipo, como ahora).
- Ruta: línea ebro de 6 px con un borde blanco de 11 px debajo para que destaque sobre el mapa.
- En escritorio, el control de zoom abajo a la izquierda, fuera del panel.
- La lista «Avisos activos» sigue existiendo, como un `<details>` **abierto por defecto** al final del panel en escritorio (tras el resultado) y bajo el mapa en móvil.

### Resto de pantallas

- **Login y registro:** tarjeta centrada de 440 px como máximo sobre fondo cierzo, con el logotipo arriba.
- **Avisar de un problema:**
  - formulario en tarjeta;
  - el tipo se elige con botones de opción con icono, igual que el perfil;
  - el mapa para marcar el punto lleva el mismo estilo de marcadores.
- **Mi cuenta:**
  - secciones en tarjetas con borde;
  - «Mis avisos» con etiquetas de estado píldora: pendiente en gris, aceptado en ebro, resuelto en verde y revisar en oro con texto tinta.
- **Back-Office:**
  - en escritorio, menú lateral fijo (el componente `admin-nav` en vertical, fondo blanco, enlace activo con barra ebro a la izquierda);
  - en móvil, arriba en horizontal con scroll;
  - el panel muestra las cifras en tarjetas con borde y número grande;
  - tablas con cabecera cierzo, más altura de fila y estados como etiquetas píldora;
  - diálogos con radio 18 px y fondo oscurecido.
- **Página 404 y estados vacíos:** texto claro con una acción («Volver al mapa», «Avisar de un problema»).

### Foco y movimiento

- El foco se mantiene: contorno negro de 3 px más anillo oro de 6 px. Sobre la cabecera tinta, el contorno es blanco para que se vea.
- Única animación: el panel de la ruta y el resultado aparecen con un fundido corto (150 ms). Se anula con `prefers-reduced-motion`.

## Inventario: debe seguir existiendo y funcionando

- Enlace «Saltar al contenido» y aviso de servidor dormido.
- En el mapa:
  - autocompletado de origen y destino;
  - «Usar mi ubicación como origen»;
  - «Elegir origen/destino en el mapa» con `aria-pressed` y aviso `aria-live`;
  - mensajes de error;
  - resultado con pasos y avisos cercanos;
  - lista de avisos activos;
  - «Ver en el mapa» (`?lon=&lat=`).
- Todos los `data-testid`, etiquetas, roles y textos que usan las pruebas, salvo los cambios previstos:
  - perfil como radios en vez de `select`, en el mapa y en Mi cuenta (`mobility-settings`);
  - tipo de aviso como radios en vez de `select` en «Avisar de un problema»;
  - `h1` del mapa «¿A dónde vas?»;
  - «Avisar de un problema» visible sin sesión;
  - menú plegable en móvil.
  Las pruebas afectadas se actualizan en la misma tarea.

## Cómo se comprueba

- Todas las pruebas actuales en verde (unitarias, lint y e2e), con las actualizaciones previstas.
- axe sin violaciones serias en todas las páginas, como ya se comprueba.
- Capturas con Playwright a 1366×800 y 390×844 de: mapa con ruta, login, avisar, mi cuenta, panel admin y usuarios admin. Se revisan y se enseñan a Diego al final.
- El presupuesto del bundle no debe empeorar más allá de lo que añaden las fuentes: unos 60 kB en archivos aparte, no en el bundle inicial.

## Lo que queda a criterio del constructor

- Nombres de clases y archivos de estilos, siempre que los tokens estén en un único sitio (`styles.scss` o parciales importados desde él).
- El SVG exacto del logotipo, dentro de lo descrito.
- Los detalles de espaciado de cada pantalla, siguiendo la escala de Bootstrap.
