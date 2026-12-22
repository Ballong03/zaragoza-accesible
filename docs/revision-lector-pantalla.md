# Revisión manual con lector de pantalla

Guía para la revisión manual que pide el diseño (§9) antes de la entrega. Se tarda unos 30–40 minutos.

Las pruebas automáticas ya comprueban con axe todas las páginas y el recorrido solo con teclado. Lo que no pueden comprobar es **cómo suena**, y eso es lo que se revisa aquí.

Anota cada fallo en la tabla del final: la página, qué hiciste, qué esperabas oír y qué oíste.

## Preparación

Elige una de las dos opciones.

### Opción A · Windows con NVDA (recomendada)

1. Descarga NVDA, que es gratuito, desde nvaccess.org e instálalo.
2. Abre Firefox o Chrome en https://zaragoza-a-paso.vercel.app.
3. Teclas básicas (`NVDA` es la tecla Insert, o Bloq Mayús si lo configuras así):

| Qué hacer | Tecla |
|---|---|
| Leer todo desde el cursor | `NVDA + ↓` |
| Siguiente o anterior elemento enfocable | `Tab` / `Mayús + Tab` |
| Siguiente encabezado | `H` |
| Lista de encabezados, enlaces y campos | `NVDA + F7` |
| Entrar a escribir en un campo | `Intro`; `Esc` para salir |
| Parar la voz | `Ctrl` |

### Opción B · iPhone con VoiceOver

1. Ve a Ajustes → Accesibilidad → VoiceOver y actívalo. Puedes ponerlo en el atajo de triple clic del botón lateral.
2. Abre Safari en https://zaragoza-a-paso.vercel.app.
3. Gestos básicos:

| Qué hacer | Gesto |
|---|---|
| Siguiente o anterior elemento | deslizar un dedo a la derecha o a la izquierda |
| Activar | doble toque |
| Leer todo | deslizar dos dedos hacia abajo |
| Rotor (encabezados, enlaces) | girar dos dedos |

## Lista de comprobación

Marca ✅ o ❌ en cada paso.

### 1. Arranque y cabecera

- [ ] La primera vez, si el servidor tarda, se oye «Despertando el servidor, puede tardar hasta un minuto». Al terminar se oye «Listo».
- [ ] El primer `Tab` dice «Saltar al contenido, enlace». Al pulsarlo, el foco va al contenido.
- [ ] En la cabecera, el enlace de la página actual dice «actual» o «página actual».

### 2. Mapa: buscar una ruta

- [ ] El encabezado principal es «¿A dónde vas?».
- [ ] «Origen» se anuncia como cuadro combinado editable. Al escribir «Plaza de España» se oyen las sugerencias disponibles. Con `↓` se oye cada sugerencia y `Intro` elige una.
- [ ] Con sesión iniciada y algún lugar guardado, al entrar en Origen vacío se oye «Casa — … (lugar guardado)».
- [ ] El botón ⇅ dice «Intercambiar origen y destino».
- [ ] «Me desplazo» se anuncia como grupo de botones de opción, y las flechas cambian de perfil.
- [ ] Al pulsar «Calcular ruta», el panel pasa a «Tu ruta» y el foco va a su encabezado. Se oye «Tu ruta, encabezado nivel 2», y con `↓` se lee el resumen. «Calculando…» solo cambia el texto del botón, y a veces no se anuncia.
- [ ] Los pasos de la ruta se pueden leer uno a uno como lista.
- [ ] Si la ruta tiene que pasar por obras, se oye el aviso de obras como alerta.
- [ ] Si hay escaleras, «Ojo en el camino» dice en qué paso; «Ver en el mapa» anuncia «Mapa centrado en las escaleras del paso N».
- [ ] «Cambiar búsqueda» vuelve al formulario con el foco en Origen.

### 3. Mapa: el asistente («Pregúntame»)

- [ ] El botón flotante se oye «Pregúntame, botón, contraído» (o «emergente»). Al pulsarlo se oye «Asistente de Zaragoza a Paso, diálogo» y el foco está en «Escribe tu pregunta».
- [ ] La presentación y las tres preguntas de ejemplo se pueden recorrer; pulsar una la envía.
- [ ] La conversación se anuncia como lista. Si la recorres mientras espera, se oye «El asistente está pensando…». La respuesta se lee sola al llegar.
- [ ] Los botones de icono dicen «Dictar» (activado/desactivado) y «Enviar».
- [ ] Escape o «Cerrar el asistente» cierran y el foco vuelve a «Pregúntame». Si la respuesta llega con la ventana cerrada, se oye «El asistente ha respondido».
- [ ] «Ver la ruta en el mapa» cierra la ventana y deja el foco en «Tu ruta».

### 4. «Avisos»

- [ ] Las pestañas se anuncian como «De usuarios (N)» y «Del Ayuntamiento (N)», sin espacios raros.
- [ ] Cada «Ver en el mapa» se oye con su contexto, por ejemplo «Ver en el mapa: CARMEN, 10».

### 5. Crear cuenta e iniciar sesión

- [ ] Cada campo dice su nombre. Si envías vacío, se oye el error de cada campo.
- [ ] «Continuar con Google» se anuncia como botón.

### 6. «Mi cuenta»

- [ ] En los datos de la cuenta se oye «Inicias sesión con» seguido de «Google» o «Email y contraseña».
- [ ] En «Mis lugares», al guardar se oye «Lugar guardado.».
- [ ] «Editar» lleva al campo Nombre. Tras borrar, el foco vuelve al título «Mis lugares».
- [ ] El diálogo de borrar dice «¿Borrar «Casa»?». `Esc` lo cierra.

### 7. Avisar de un problema

- [ ] El tipo se elige con botones de opción. El contador de caracteres se anuncia con la descripción.
- [ ] Al enviar se oye el mensaje de confirmación.

### 8. Back-Office (`/admin`, con la cuenta de administrador)

- [ ] El menú lateral dice en qué sección estás.
- [ ] En la cola de avisos, al pulsar «Aceptar» se oye «Aviso aceptado.».
- [ ] Los diálogos de confirmación se pueden cerrar con `Esc`, y el foco vuelve a un sitio con sentido.

## Fallos encontrados

| Página | Qué hice | Qué esperaba oír | Qué oí |
|---|---|---|---|
| | | | |
