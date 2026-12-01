# Formulario de ruta «Trayecto unido» — Diseño (cambio pequeño)

Fecha: 2026-12-01 · Pedido por Diego: «que quede más atractivo visualmente el formulario».

Maqueta aprobada: https://claude.ai/artifact/9owUEEMerWraRkfVAYDnFG, opción A. Se descartó la B, paso a paso, porque es más alta.

## Qué cambia (solo aspecto; el comportamiento es el mismo)

1. **Tarjeta de trayecto.**
   - Origen y destino van en una sola tarjeta blanca con borde suave, uno encima del otro y separados por una línea fina.
   - **Marcas a la izquierda:**
     - punto azul Ebro con halo junto a «Origen»;
     - chincheta ladrillo junto a «Destino»;
     - entre las dos, una línea de puntos dorada (la ruta).
   - **Etiquetas** pequeñas en negrita gris («Origen», «Destino») encima de cada campo.
   - **Los campos van sin borde propio dentro de la tarjeta.** El foco se marca en la fila de ese campo, con el contorno dorado de siempre.
   - Las sugerencias del buscador siguen apareciendo encima de todo.
2. **Botón «Intercambiar origen y destino»** (⇅), redondo, a la derecha de la tarjeta, a media altura.
   - Cambia origen por destino.
   - Si un campo está vacío, el otro pasa a ocupar su sitio.
   - Tiene `aria-label`.
   - Al pulsarlo se borra la ruta mostrada, igual que al cambiar un campo.
3. **Fichas de acción** bajo la tarjeta, con icono SVG lineal en azul Ebro:
   - «Mi ubicación», que es el botón actual «Usar mi ubicación como origen»;
   - «Origen en el mapa»;
   - «Destino en el mapa».

   Así queda claro a qué campo afecta cada una. Siguen siendo `button` y conservan `data-testid` y `aria-pressed`.
4. **Perfiles en mosaico de dos columnas.**
   - **Cada perfil es una tarjeta** con el emoticono a la izquierda y el nombre.
   - **La elegida** lleva borde azul Ebro de 2 px, fondo Ebro muy claro y una línea dorada abajo.
   - **El último**, si el número es impar, ocupa las dos columnas.
   - **Implementación:** `ChoiceGroup` recibe un `layout: 'segmented' | 'tiles'`.
     - Por defecto es `segmented`, así no cambian los otros sitios donde se usa: tipo de aviso y perfil de «Mi cuenta».
     - El mapa usa `tiles`.
     - Siguen siendo radios nativos, con el mismo teclado y lector de pantalla.
5. **«Calcular ruta»:** botón azul Ebro, más alto (52 px), con esquinas de 14 px y texto de 17 px.

## Restricciones

- Mismo comportamiento y accesibilidad: etiquetas asociadas, objetivos de 44 px o más, foco visible y contraste AA.
- Funciona en el panel flotante de escritorio y en el de móvil.
- El aspecto sigue siendo Mudéjar, sin emoticonos nuevos (los de los perfiles ya existían).

## Decisiones de Claude (revisables)

- Tres fichas en vez de dos, para que «en el mapa» sepa a qué campo se refiere.
- El comportamiento del botón de intercambiar.
- El modo `tiles` es opcional en `ChoiceGroup` para no tocar los otros formularios.
