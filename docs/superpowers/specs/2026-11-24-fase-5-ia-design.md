# Fase 5 — IA con Gemini — Diseño

Fecha: 2026-11-24 · Desarrolla las §7.2 y §7.7 del diseño principal (`2026-11-18-zaragoza-accesible-design.md`). Diego aprobó la dirección en la conversación.

## Por qué

- El enunciado del máster exige integrar una API de IA.
- La IA debe ayudar de verdad:
  - a quien busca una ruta, que puede pedirla con sus palabras o con la voz;
  - a quien modera, que recibe una primera lectura de cada aviso.
- Nunca decide por las personas ni inventa datos.

## Objetivos

1. **Ayuda de moderación.** Al crearse un aviso, el servidor lo analiza en segundo plano y guarda:
   - un tipo sugerido;
   - un resumen en una línea;
   - posibles duplicados cercanos;
   - una señal de sospecha con su motivo.

   El administrador lo ve en la cola y puede pedir «Volver a analizar».
2. **Asistente de rutas.** Una pestaña «Pregúntame» en el panel del mapa.
   - El usuario escribe o dicta su petición.
   - Gemini la interpreta y el servidor calcula la ruta con el mismo motor de siempre.
   - Gemini la explica en lenguaje claro y se puede escuchar.
   - Si falta o no se entiende algo, el asistente pregunta.

## No objetivos

- Guardar el historial de conversaciones en el servidor.
- Respuestas en streaming.
- Enviar fotos a Gemini.
- Otros idiomas.
- Que la IA modifique avisos, usuarios o tipos.

## Anti-objetivos (fracaso aunque funcione)

- **Que la IA invente rutas o lugares.** La geometría sale siempre de ORS y los lugares del geocodificador.
- **Que la IA acepte, rechace o edite un aviso.** Solo sugiere.
- **Que un fallo de Gemini rompa algo.** Si Gemini cae, se acaba la cuota o no hay clave:
  - los avisos se crean igual;
  - la moderación funciona sin sugerencias;
  - el buscador normal sigue funcionando.
- **Enviar a Gemini datos personales:** emails, nombres, fotos o el id de usuario.
- **Mostrar texto de la IA como HTML.** Siempre como texto, igual que las descripciones.
- Que el asistente sea inaccesible: chat sin `aria-live`, botones sin nombre o voz obligatoria.

## Restricciones

- **Gemini en la capa gratuita**, sin tarjeta y con límites de peticiones por minuto.
- **Modelo:** de la familia Flash, configurable con `GEMINI_MODEL`. El valor por defecto se fija en la primera tarea, tras comprobar con la clave real qué modelo responde desde España.
- **Clave:** `GEMINI_API_KEY`.
  - Diego la crea en Google AI Studio.
  - En producción va en Render.
  - En desarrollo la inyecta el proxy de esta sesión: `GEMINI_API_KEY=proxy-injected`, cabecera `x-goog-api-key` hacia `generativelanguage.googleapis.com`.
  - Nunca se pega en el chat ni va al repositorio.
- **Sin clave, la IA queda desactivada** y la app funciona entera sin ella. Esto ocurre en los tests y en un despliegue sin configurar.
- **Pruebas:** sin red. Gemini se simula con un proveedor falso; el cliente HTTP de Gemini se prueba con `fetch` simulado.

## Enfoques considerados

- **SDK oficial de Google (`@google/genai`)** frente a **llamadas REST directas con `fetch`**.
  - Elegido: **REST directo**. Son dos o tres llamadas a `generateContent` con `responseSchema`, sin dependencias nuevas.
  - Además se simula igual que ya hacemos con ORS.
- **Análisis de moderación síncrono** (el usuario espera) frente a **en segundo plano**.
  - Elegido: **en segundo plano**, como dice la especificación.
  - El aviso se guarda y responde al momento; el análisis se lanza sin esperar.
  - Si el proceso muere a mitad, queda «Sin análisis» y el administrador puede pedirlo.
- **Asistente con varias llamadas** (interpretar, calcular y explicar) frente a **function calling en bucle**.
  - Elegido: **dos llamadas fijas** (interpretar y explicar) con el cálculo de ruta en medio, hecho por nuestro código.
  - Es predecible, fácil de probar y la IA nunca puede llamar a nada por su cuenta.
- **Dónde va el asistente:** una pantalla nueva frente a **una pestaña en el panel del mapa**.
  - Elegido: **pestaña**, aprobado por Diego.
  - La ruta se pinta en el mismo mapa.

## Diseño

### Proveedor de IA intercambiable (servidor)

Interfaz `AiProvider` en `backend/src/modules/ai/`, con tres operaciones:
- `analyzeReport(input) → ReportAnalysis`;
- `parseRouteRequest(input) → ParsedRequest`;
- `explainRoute(input) → string`.

Implementaciones:
- `GeminiProvider`: REST, salida JSON con `responseSchema`, temperatura baja y timeout de 15 s.
- `DisabledProvider`: cuando no hay clave, lanza `AiUnavailableError`.
- Proveedor falso para las pruebas.

**Lo que devuelve la IA nunca se usa sin validar** con zod en el servidor:
- un tipo sugerido que no existe o está inactivo se descarta;
- un duplicado que no estaba en la lista de candidatos se descarta;
- los textos se recortan a su longitud máxima.

Esto también neutraliza la inyección de instrucciones: la descripción de un aviso es texto de un usuario y podría intentar dar órdenes al modelo. Además:
- El prompt delimita ese texto y dice que es contenido a analizar, no instrucciones.
- Aunque el modelo obedeciera, solo puede devolver campos validados que un humano lee.

Errores de Gemini:
- Un 429 (cuota) o un 5xx se convierten en `AiUnavailableError`.
- Si se agota el tiempo, también.

### Ayuda de moderación

**Datos.** Columnas nuevas en `reports`, con una migración:
- `ai_status`: `pendiente | hecho | error | null`;
- `ai_analysis`: `jsonb`, nulo;
- `ai_analyzed_at`.

Forma de `ai_analysis`:

```json
{ "suggestedType": "acera-cortada" | null, "summary": "…", "duplicates": ["<uuid>"], "suspicious": { "flag": true, "reasons": ["…"] } }
```

**Cuándo se analiza:**
- Al crear un aviso, después de responder al usuario, se lanza `analyzeReportInBackground(id)`.
- Si falla, se marca `error` y no se reintenta solo.
- Endpoint `POST /api/admin/reports/:id/analyze` (solo admin): analiza de forma síncrona y devuelve el aviso actualizado.
  - Si la IA no está disponible, responde 503 con «La IA no está disponible ahora. Inténtalo más tarde.».

**Qué se envía a Gemini** (solo texto):
- la descripción;
- el tipo elegido;
- la lista de tipos activos (slug y nombre);
- los candidatos a duplicado: avisos pendientes o aceptados a menos de 50 m, con id, tipo, descripción y distancia en metros.

**Sospecha sin IA.** Dos reglas se calculan con SQL, no con IA, y se aplican también cuando la IA no está disponible:
- 3 o más avisos del mismo usuario en los últimos 60 minutos → motivo «Muchos avisos de la misma persona en poco tiempo».
- 3 o más avisos rechazados de esa persona (contador `rejected_reports` de §7.3 del diseño principal) → motivo «Esta persona tiene N avisos rechazados».

**Back-Office.** En cada aviso pendiente, el recuadro «Sugerencias de la IA» muestra:
- el resumen;
- «Tipo sugerido: X», solo si es distinto del elegido;
- «Puede ser el mismo problema que:» con cada duplicado resuelto en la propia tarjeta: tipo, descripción, estado (pendiente o aceptado) y distancia en metros. La API de la cola devuelve esos datos junto a los ids. No hay enlace «Ver en el mapa», porque el mapa público no muestra los pendientes. Un duplicado que ya no existe se omite;
- la señal de sospecha con sus motivos, como píldora ladrillo con texto, no solo color.

Estados del recuadro:
- `pendiente`: «Analizando…»;
- `error` o nulo: «Sin análisis» más el botón «Volver a analizar».

El administrador decide con los botones de siempre.

### Asistente de rutas

**Endpoint `POST /api/assistant`** (público, con límite de 10 peticiones cada 5 minutos por IP). Cuerpo:
- `message`: de 1 a 500 caracteres;
- `history`: como mucho 6 turnos `{role: 'user' | 'assistant', text}`;
- `here`: `{lon, lat}` opcional, si el usuario compartió su ubicación;
- `profileSlug`: opcional, el perfil elegido en el panel.

Autenticación opcional: si llega un token válido, se usan los ajustes guardados del usuario como en el buscador (ver paso 3); sin token funciona igual para visitantes.

**Flujo:**
1. **Interpretar.** Gemini recibe el mensaje, el historial y los perfiles activos (slug y nombre) y devuelve una de dos cosas:
   - `{kind:'route', origin, destination, profile|null, preferences:[]}`. `origin` y `destination` son textos del usuario, o `"mi ubicación"`. `preferences` solo admite `evitar_pendientes` y `evitar_bordillos`.
   - `{kind:'question', text}` cuando falta el destino o no se entiende.
2. **Resolver lugares** con el geocodificador actual, limitado a Zaragoza:
   - «mi ubicación» usa `here`; sin `here`, se pregunta «¿Desde dónde sales? Escribe una dirección o pulsa "Usar mi ubicación".»;
   - sin resultados, se pregunta «No encuentro "X" en Zaragoza. ¿Puedes darme otra referencia?»;
   - con resultados se toma el primero, y la respuesta dice claramente qué lugar se ha entendido (decisión de Claude, más abajo).
3. **Perfil:**
   - el que diga la IA, si es un slug activo;
   - si no, `profileSlug`;
   - si no, el primero activo.

   Base de los límites: los ajustes guardados del usuario si tiene sesión y el perfil coincide con el suyo; si no, los del perfil.

   Preferencias, solo con perfiles de silla de ruedas, aplicadas sobre esa base:
   - `evitar_pendientes` → `maxInclinePct = min(actual, 4)`;
   - `evitar_bordillos` → `maxKerbM = min(actual, 0.02)`.
4. **Calcular** con `computeRoute`, exactamente como el buscador.
5. **Explicar.** Gemini recibe:
   - las instrucciones reales de ORS;
   - distancia y duración;
   - los avisos cercanos (tipo y descripción);
   - si la ruta es la alternativa (`status: 'fallback'`), sus `warnings` (escaleras, pendientes, bordillos sin garantía), para que la explicación los cuente;
   - el nombre del perfil.

   Devuelve de 3 a 6 frases en español sencillo. No puede añadir calles ni datos que no estén en la entrada; el prompt lo exige y la respuesta no lleva geometría.

**Respuesta:**
- `{kind:'question', text}`;
- o `{kind:'route', from: Place, to: Place, profile, overrides, route: RouteResult, explanation}`, donde `overrides` son los límites aplicados.

Si la explicación falla, la ruta se devuelve igual con `explanation` nulo, y la web muestra «No he podido redactar la explicación; estos son los pasos».

Errores:
- La IA no está disponible en el paso 1 → 503 «El asistente no está disponible ahora. Usa la pestaña "Buscar ruta".».
- Error de ORS → el mismo mensaje que da el buscador.

### Web

- **Pestañas en el panel del mapa:** «Buscar ruta» | «Pregúntame». Siguen el patrón ARIA de pestañas (`tablist`, `tab`, `tabpanel`, flechas para cambiar).
- **Pestaña «Pregúntame»:**
  - historial de mensajes en una lista, con la última respuesta anunciada en `aria-live="polite"`;
  - campo de texto con etiqueta y botón «Enviar»;
  - botón «Dictar», solo si el navegador tiene `SpeechRecognition` (si no, no aparece), con `aria-pressed` mientras escucha;
  - botón «Usar mi ubicación», que envía `here`;
  - cada respuesta de ruta lleva un botón «Escuchar» (`speechSynthesis`, voz `es-ES`) y otro «Detener».
- **Cuando llega una ruta**, el panel pone origen, destino y perfil en el buscador y pinta la ruta en el mapa con el mismo resultado. Así, «Buscar ruta» muestra lo mismo y se puede ajustar a mano. Si el usuario vuelve a calcular desde «Buscar ruta», se usan sus ajustes normales y no las preferencias dichas al asistente; es aceptable y no se avisa.
- **Ejemplo de ayuda** bajo el campo: «Por ejemplo: "Del Pilar a la Aljafería con el carrito, sin cuestas"».
- **Back-Office:** el recuadro de sugerencias en la tarjeta de cada aviso pendiente, con el mismo estilo Mudéjar.

### Privacidad (README y PDF)

- A Gemini solo se envía texto de avisos y de peticiones, nunca datos personales ni fotos.
- La capa gratuita puede usar esos datos para mejorar los productos de Google. Para una app real habría que pasar a la capa de pago u otro proveedor detrás de `AiProvider`.

## Decisiones de Claude (revisables)

- REST directo y no el SDK.
- Con varios resultados del geocodificador se toma el primero y se dice cuál. No se pregunta cuál de ellos: menos pasos para el usuario, y si no es el lugar, puede corregirlo en «Buscar ruta».
- Límites:
  - 10 peticiones cada 5 minutos por IP en el asistente;
  - historial de 6 turnos;
  - mensaje de 500 caracteres;
  - duplicados a 50 m;
  - sospecha con 3 avisos por hora.
- Solo dos preferencias, `evitar_pendientes` y `evitar_bordillos`, con valores fijos de 4 % y 2 cm.
- Sin reintento automático del análisis en segundo plano; el administrador puede pedirlo.

## Lo que queda al constructor

- La redacción exacta de los prompts, dentro de las reglas de arriba.
- Los nombres internos de archivos y funciones, siguiendo los módulos existentes.
- El esquema JSON exacto de `responseSchema`.
