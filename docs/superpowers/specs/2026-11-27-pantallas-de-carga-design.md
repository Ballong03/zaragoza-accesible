# Pantallas de carga animadas — Diseño

Fecha: 2026-11-27 · Pedido por Diego. Maquetas aprobadas: https://claude.ai/artifact/9DvhWFhT1CHA4vanRizgLA (opción A).

La fuente de la maqueta está en `docs/superpowers/specs/assets/2026-11-27-pantallas-de-carga-maqueta.html`, con el SVG de la silueta y la ruta de la opción A y las esperas pequeñas. El logotipo aparece en la maqueta como `__LOGO__`.

## Por qué

- El servidor gratuito de Render se duerme. En la primera visita tarda hasta un minuto en responder.
- Hoy solo sale una franja azul de texto y la app puede parecer colgada.
- Diego quiere:
  - una **pantalla de carga moderna y atractiva** para ese arranque;
  - que **cada espera de la app tenga su propia animación**, para que nadie piense que la app se ha quedado parada.

## Decisiones de Diego

1. **Pantalla completa solo si el servidor tarda** (opción B frente a tapar siempre la app). Si el servidor responde enseguida, no se ve. Si tarda:
   - sale la animación, con mensajes que cambian y una barra de progreso;
   - a los 10 segundos ofrece «Ver el mapa mientras tanto».
2. **Estilo «A · Ruta por Zaragoza»**:
   - fondo azul Ebro en degradado (`#0b5f6e` → `#0a4652`);
   - silueta del Pilar en blanco translúcido;
   - una ruta dorada discontinua (`#f2b632`) que recorre un punto dorado hasta un punto blanco de destino;
   - barra de progreso dorada.

## Objetivos

- **Pantalla de arranque A**, en el primer arranque, cuando el servidor tarda.
- **Animaciones de espera propias** en las demás esperas, con los colores de la app. Ver «Esperas pequeñas».
- **Accesible:**
  - se anuncia a lectores de pantalla;
  - con «reducir movimiento» se paran las animaciones y quedan el texto y la barra;
  - no roba el foco;
  - se puede salir de ella.

## No objetivos

- Que el servidor arranque más rápido (sería pagar Render o un ping externo; el keepalive de Actions ya existe).
- Pantalla de carga al navegar entre páginas: son instantáneas, porque la web viene de Vercel.

## Anti-objetivos

- **Un parpadeo:** que la pantalla aparezca y desaparezca en un instante cuando el servidor está despierto.
- **Quedarse atrapado:** una pantalla que no se puede cerrar si el servidor no responde.
- **Animaciones que molesten:** a quien tiene «reducir movimiento», o con avisos al lector de pantalla cada pocos segundos.
- **Ocultar el aviso de error** si el servidor está caído.

## Enfoques considerados

- **Tapar siempre la app hasta que responda el servidor:** descartado por Diego (decisión 1). Molesta cuando no hay espera y bloquea el mapa.
- **Solo si tarda, con salida a los 10 s (elegido).**
- **Solo la franja de texto de hoy:** es lo que Diego quiere mejorar.

## Diseño

### Pantalla de arranque

**Cuándo sale:**
- Al arrancar la app, se pide `GET /api/health`.
- Si no responde en **1 s**, se muestra la pantalla.
- Si responde antes, no se muestra nunca.
- Solo ocurre en el primer arranque de la pestaña (al recargar la página vuelve a comprobarse).
- Sale en cualquier ruta de entrada (`/`, `/login`, `/admin`…).

**Cuándo se va:**
- **Cuando `/api/health` responde con éxito.** La barra llega al 100 % y la pantalla se desvanece en unos 400 ms.
- Si ya se había mostrado, se mantiene al menos **800 ms** en total para que no parpadee.

**Mientras espera:**
- **Mensajes que cambian cada 4 s,** con un fundido suave:
  1. «Despertando el servidor…»
  2. «Preparando el mapa de Zaragoza…»
  3. «Cargando avisos y obras…»
  4. «Ya casi está…» (se queda en este).
- **Debajo, fijo:** «La primera visita puede tardar hasta un minuto».
- **Barra de progreso simulada,** porque no se conoce el tiempo real:
  - avanza con curva suave hacia el 90 % en unos 60 s y nunca llega sola al 100 %;
  - lleva `role="progressbar"` con `aria-valuetext` «Cargando».
- **Botón «Ver el mapa mientras tanto»,** que aparece a los **10 s**:
  - cierra la pantalla y deja la app usable;
  - se mantiene la franja de texto que ya existe, «Despertando el servidor…».

**Si el servidor no responde:**
- Ocurre con un error de red o tras **90 s** sin respuesta.
- La animación se para y la pantalla muestra «No se puede conectar con el servidor.».
- Dos botones:
  - «Reintentar», que vuelve a pedir `/api/health` y reinicia la espera;
  - «Ver el mapa mientras tanto».
- No se esconde el error.

**Accesibilidad:**
- **Región `role="status"` con `aria-live="polite"`** que anuncia solo:
  - al aparecer: «Despertando el servidor, puede tardar hasta un minuto»;
  - al fallar: el mensaje de error;
  - al terminar: «Listo».

  Los mensajes rotativos son visuales y no se anuncian (`aria-hidden`).
- **La app de detrás** lleva `inert` mientras la pantalla está a la vista. El foco no se mueve solo; el botón es alcanzable con Tab.
- **Con `prefers-reduced-motion: reduce`:**
  - no se mueve el punto ni hay fundidos;
  - la ruta queda dibujada quieta;
  - la barra sigue avanzando, sin transición.
- **Contraste:** el texto blanco sobre el azul Ebro cumple AA.

**Animación:** la silueta y la ruta son un SVG en línea. El punto dorado recorre la ruta con `animateMotion` o CSS `offset-path`, en un ciclo de 3,6 s.

### Esperas pequeñas

Llevan los mismos colores de la app. Todas respetan «reducir movimiento».

- **Botones que esperan al servidor:**
  - «Calcular ruta», «Entrar», «Crear cuenta», «Enviar aviso», «Enviar» del asistente y las acciones del Back-Office (aceptar o rechazar avisos, guardar);
  - un círculo pequeño gira junto al texto que ya tienen («Calculando…», «Entrando…»…);
  - el botón queda desactivado y con `aria-busy`.
- **Asistente:** mientras «piensa», aparece en la conversación una burbuja con **tres puntos que saltan**, con el texto oculto «El asistente está pensando…» para lectores de pantalla.
- **Listas («Mis avisos» y las cuatro listas del Back-Office):** **filas de esqueleto con brillo** en lugar de «Cargando…».
  - Llevan un texto oculto «Cargando…» y la lista `aria-busy="true"`.
  - Hay tantas filas como suele tener la lista: 3.
- **Barra fina global:**
  - una franja dorada de 3 px pegada bajo la cabecera, que se desliza;
  - sale mientras haya **cualquier petición a la API en curso desde hace más de 400 ms**;
  - cubre los avisos y obras del mapa, las capas del Ayuntamiento y cualquier otra espera sin animación propia;
  - es decorativa (`aria-hidden`).
- **Capas del Ayuntamiento:** al encender una capa, junto a su casilla sale el círculo pequeño, además del `aria-busy` que ya tiene.

## Decisiones de Claude (revisables)

- Comprobar con `/api/health` (ya existe y toca la base de datos), con 1 s de margen antes de mostrar.
- Mínimo de 800 ms a la vista, fundido de 400 ms, mensajes cada 4 s, 90 s para darlo por caído.
- Barra de progreso simulada hasta el 90 %.
- Las esperas pequeñas, tal como se ven en las maquetas. Diego no las comentó: se dan por buenas.
- Barra fina global para las peticiones de más de 400 ms.
- `inert` en la app de detrás.

## Detalles técnicos (decisiones de Claude tras la revisión)

### Estado
Un servicio de arranque nuevo (`StartupService`) tiene su propio estado:

```
'checking' (sin mostrar) → 'waiting' (pantalla a la vista) → 'ready'
                                                          → 'down'
```

- Más un indicador `dismissed`: la persona ha pulsado «Ver el mapa mientras tanto».
- `ServerStatusService` y su interceptor **no cambian**, y la franja de texto sigue funcionando como hoy, sin depender de la pantalla.

### Petición de salud
- Es una llamada normal de `HttpClient` a `GET {apiUrl}/health`.
- Pasa por los interceptores: si tarda más de 3 s, la franja pasa a «Despertando…» como hoy; con la pantalla a la vista, la franja queda detrás.
- **Éxito:** cualquier respuesta 2xx. `/api/health` responde `{status:'ok', db:'ok', postgis}` con 200, o 503 si la base de datos falla.
- **Una respuesta 5xx no es éxito.** Se reintenta sola cada 3 s hasta los 90 s: en un arranque en frío, la base de datos puede tardar un poco más que el servidor.
- Error de red (status 0) o 90 s sin éxito → `'down'`.
- La sonda **no cuenta** para la barra fina global, porque ya tiene su propia pantalla.

### Tras «Ver el mapa mientras tanto»
- La pantalla se cierra y no vuelve a aparecer en esa visita.
- La sonda sigue en segundo plano solo para actualizar el estado, sin mostrar nada.
- Si el servidor no responde, lo avisa la franja de texto de siempre, que ya maneja «no se puede conectar».
- «Reintentar» solo existe dentro de la pantalla (estado `'down'`) y vuelve a `'waiting'`.

### Anuncios
- La región `role="status"` vive **fuera** de la pantalla, siempre en el DOM. Así los anuncios no se pierden cuando la pantalla aparece o desaparece.
- Anuncia:
  - «Despertando el servidor, puede tardar hasta un minuto» al pasar a `'waiting'`;
  - el error al pasar a `'down'`;
  - «Listo» solo si se llega a `'ready'` con la pantalla a la vista.

### Pantalla y foco
- Es el primer elemento del `body` de la app, antes del enlace «Saltar al contenido», con `position: fixed` y a pantalla completa.
- `inert` va en todo lo demás de la app: franja, cabecera, `main` y pie.
- El foco no se mueve. El primer Tab llega a los botones de la pantalla («Ver el mapa mientras tanto» desde los 10 s; «Reintentar» si está caído).
- Hasta los 10 s no hay nada que enfocar; es aceptable porque no hay nada que hacer.
- El mínimo de 800 ms y el fundido solo aplican cuando la pantalla se va con `'ready'`. Al pulsar «Ver el mapa mientras tanto» se cierra al momento.

### Barra fina global
- Un contador de peticiones a la API en curso, en un interceptor nuevo. La barra sale cuando el contador lleva más de 400 ms por encima de 0.
- Se excluyen:
  - la sonda de salud;
  - las peticiones marcadas con un `HttpContext` `OWN_LOADER`, que se usa en las que ya tienen animación propia: botones con círculo, asistente y listas con esqueleto.
- Así no se duplica una espera.

### Posición de la barra
- `position: absolute` en el borde inferior de la cabecera (`.za-header` pasa a `position: relative`). Se superpone 3 px sin mover el contenido.
- En el mapa de pantalla completa funciona igual.

### Botones
- Los de login, registro, ruta, asistente y aviso nuevo ya tienen una señal de espera y su texto. Se añade el círculo **al lado** del texto.
- Las acciones del Back-Office que no tienen estado de espera por fila lo reciben: la fila o el botón pulsado se desactiva con su círculo hasta que responde.

### Sin SSR
- La app no usa SSR ni prerender.
- Las pruebas unitarias usan temporizadores falsos (`vi.useFakeTimers`) para los umbrales de 1 s, 800 ms, 4 s, 10 s y 90 s.
- Hay una e2e que simula un `/api/health` lento con `page.route`, más axe.

## Lo que queda al constructor

- Nombres de componentes y servicios.
- La curva exacta de la barra.
- Cómo se dibuja la silueta, con fidelidad a la maqueta A.
- Qué listas exactas del Back-Office tienen su esqueleto (todas las que hoy dicen «Cargando…»).
