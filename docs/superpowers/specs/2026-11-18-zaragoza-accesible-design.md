# Zaragoza Accesible — Documento de diseño

- **Fecha:** 2026-11-18
- **Estado:** borrador para aprobación
- **Nombre:** "Zaragoza Accesible" (provisional)

Las decisiones marcadas como **(decisión de Claude)** no las pidió el autor del proyecto: son propuestas razonadas que puede corregir.

---

## 1. Qué es y por qué

Una aplicación web, tipo mapa, de la ciudad de Zaragoza que calcula **rutas a pie adaptadas a las condiciones de cada persona**: silla de ruedas, carrito de bebé, persona mayor que no puede subir escalones, muletas o andador, ceguera o baja visión.

La ruta evita escalones y pendientes fuertes y prefiere rampas, bordillos rebajados y ascensores accesibles. Los usuarios registrados pueden **avisar de incidencias** (obras, un ascensor averiado, una acera cortada). El aviso llega a un **administrador** que lo verifica:
- **Si es real**, lo acepta: el aviso aparece en el mapa para todos y las rutas lo esquivan.
- **Si es falso**, lo rechaza y se elimina directamente.

**Por qué ahora:** es la **práctica final del Máster Full-Stack JS**, con entrega única el **14 de febrero de 2027**. El objetivo inmediato es aprobarla con una demo convincente. A medio plazo, al acabar el máster, podría convertirse en una aplicación real, así que no se toman atajos que obliguen a rehacerla.

**Qué es éxito:**
1. Cumple de forma clara y demostrable **cada requisito** del enunciado (ver §3).
2. La demo funciona en producción: se pide una ruta con un perfil, se manda un aviso, el administrador lo acepta y **la siguiente ruta lo esquiva**.
3. El autor entiende el código y puede defenderlo.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
- Rutas a pie en Zaragoza según el perfil de movilidad del usuario.
- Avisos de la comunidad con moderación del administrador, que afectan a las rutas.
- Front-Office público, zona de usuario registrado y Back-Office de administración.
- Dos funciones de IA: un asistente de rutas en lenguaje natural y una ayuda para moderar avisos.
- Una interfaz que sea accesible en sí misma (WCAG 2.1 AA como objetivo).

**No-objetivos (fuera de esta versión)**
- App móvil nativa. Es una web adaptable al móvil.
- Navegación GPS en tiempo real, paso a paso, siguiendo la posición del usuario. Sí se puede usar "mi ubicación" como origen.
- Rutas combinadas con transporte público (bus o tranvía).
- Otras ciudades distintas de Zaragoza.
- Varios idiomas: solo español.
- Editar OpenStreetMap desde la app.

**Anti-objetivos (sería un fracaso aunque funcionase)**
- **Una app de accesibilidad que no es accesible:** que no se pueda usar con teclado o lector de pantalla, o que tenga mal contraste.
- **Que la IA invente rutas o datos.** La IA solo interpreta peticiones y redacta textos; las rutas las calcula siempre el motor de rutas.
- **Que la IA decida la moderación.** Solo sugiere; aceptar o rechazar es siempre decisión humana.
- **Datos inventados en el mapa.** Todo lo que se muestra viene de fuentes reales (OpenStreetMap, OpenRouteService, Ayuntamiento) o de avisos reales de usuarios.
- **Prometer accesibilidad total.** Los datos de los mapas son incompletos; la app lo dice claramente (ver §7.4).

## 3. Restricciones

- **Plazo:** entrega única el 14/02/2027, sin revisiones parciales. Desde el 18/11/2026 hay unas 12 semanas, con pausa del 28/12/2026 al 03/01/2027.
- **Coste cero:** sin servidor del máster y sin presupuesto. Todo en capas gratuitas (ver §10).
- **Dedicación del autor:** unas 8 h/semana (2 h por tarde, de lunes a jueves), en total unas 90–100 h. Claude escribe la mayor parte del código; el autor revisa, prueba, decide y debe entenderlo.
- **Requisitos del enunciado** (la lista de comprobación de la entrega). El texto original completo está en el documento Word "Requisitos de la aplicación web", que el autor aportó y se leyó entero. Esta tabla lo cubre punto por punto:

| Requisito del enunciado | Cómo lo cubre la app |
|---|---|
| Front-Office público | Mapa, rutas por perfil y avisos validados, sin cuenta |
| Back-Office privado | Panel `/admin`: moderación, usuarios y catálogos |
| Consumir al menos una API pública o datos abiertos | OpenRouteService, OpenStreetMap y datos abiertos del Ayuntamiento de Zaragoza |
| Integrar una API de IA | Gemini: asistente de rutas y ayuda de moderación |
| Registro e inicio de sesión | Email y contraseña |
| Contenido exclusivo para registrados | Perfil de movilidad detallado, lugares guardados, enviar avisos e historial de avisos |
| Administración de usuarios | Listar, bloquear o desbloquear, cambiar el rol |
| Crear, modificar y eliminar contenidos | Avisos (moderar, resolver, eliminar), tipos de aviso y perfiles de movilidad |
| Gestionar categorías o etiquetas | Tipos de aviso y perfiles de movilidad, editables |
| Datos en base de datos | PostgreSQL con PostGIS |
| Cuidar el diseño | Bootstrap, interfaz accesible y prototipo puntual en Figma (opcional) |
| Despliegue | Coolify, Render o similar (ver §10) |
| Entrega | URL pública, URL de `/admin`, repositorio de GitHub con README de despliegue y PDF de 3–4 páginas |

- **Figma:** la cuenta del autor es del plan Starter con asiento View, así que el uso de Figma desde Claude está muy limitado. Se diseña en código; Figma solo, como mucho, para un prototipo final de pantallas clave.
- **Coste:** todo debe poder usarse gratis durante el desarrollo y la demo, con capas gratuitas de Gemini, OpenRouteService y el hosting.

## 4. Enfoques considerados

| Opción | Front | CSS | Back | Base de datos | Valoración |
|---|---|---|---|---|---|
| **A (elegida)** | Angular | Bootstrap | Node + Express | PostgreSQL + PostGIS | Es lo que más domina el autor (grado de DAM). Angular encaja con formularios, roles y panel de administración. Bootstrap trae componentes bastante accesibles de serie. |
| B | React | Tailwind | Node + Express | PostgreSQL + PostGIS | Más ejemplos de mapas en React y diseño más libre, pero la accesibilidad hay que construirla a mano. Es lo que menos domina el autor, y la defensa costaría más. |
| C | Angular | Tailwind | Node + NestJS | PostgreSQL + PostGIS | NestJS se parece a Angular, pero es más que aprender con poco tiempo, y Tailwind no aporta accesibilidad de serie. |

**Elegida: A.** El autor la eligió porque es lo que mejor conoce y podrá defenderla. Todo en **TypeScript**, front y back.

**Base de datos:** PostgreSQL con **PostGIS**, que permite consultas geográficas como "avisos cerca de esta ruta", "avisos duplicados a menos de X metros" o "¿está este punto dentro de Zaragoza?".

**Motor de rutas:** se usa **OpenRouteService** (ORS), que tiene un perfil `wheelchair` con restricciones configurables y permite indicar **zonas a evitar** (`avoid_polygons`). Se descartó montar un motor de rutas propio (OSRM o GraphHopper autoalojados) porque cuesta demasiado para el plazo y la API de ORS cubre la necesidad.

**IA:** **Gemini** (Google), elegido por el autor por tener capa gratuita sin tarjeta y aparecer en el enunciado. Se descartaron Claude y OpenAI porque son de pago desde el primer uso. Va detrás de una interfaz intercambiable (`AiProvider`) para poder cambiar de proveedor en el futuro.

## 5. Usuarios y roles

| Rol | Puede |
|---|---|
| **Visitante** (sin cuenta) | Ver el mapa con los avisos aceptados. Pedir rutas eligiendo un perfil predefinido. Usar el asistente de IA. Consultar los puntos de interés de accesibilidad. |
| **Usuario registrado** | Todo lo anterior, más: guardar su perfil de movilidad con ajustes finos, guardar lugares frecuentes, **enviar avisos** y ver el estado de sus avisos. |
| **Administrador** | Todo lo anterior, más el Back-Office: moderar avisos, resolverlos, gestionar usuarios y gestionar tipos de aviso y perfiles. |

Solo los registrados pueden enviar avisos, para identificar a quien avisa y frenar el spam.

## 6. Perfiles de movilidad

Cada perfil es un **conjunto de ajustes** que se traduce a parámetros de ORS. Los perfiles son contenido gestionable desde el Back-Office (nombre, icono, descripción y ajustes). Los valores iniciales son una **decisión de Claude** que se afinará probando rutas reales en Zaragoza:

| Perfil | Perfil ORS | Escalones | Bordillo máx. | Pendiente máx. | Otros |
|---|---|---|---|---|---|
| Silla de ruedas | `wheelchair` | Nunca | 0.03 m | 6 % | Superficie lisa o pavimentada; anchura mínima de paso |
| Carrito de bebé | `wheelchair` | Nunca | 0.06 m | 8 % | Superficie pavimentada |
| Persona mayor | `wheelchair` | Nunca | 0.06 m | 6 % | Prefiere rutas cortas |
| Muletas o andador | `wheelchair` | Nunca | 0.03 m | 6 % | Superficie lisa |
| Ceguera o baja visión | `foot-walking` | Se permiten | — | — | El valor está en la **interfaz y las instrucciones** (§9), no en el trazado |

- El usuario registrado puede ajustar los valores de su perfil (por ejemplo, "supero bordillos de hasta 6 cm"), dentro de los límites que acepta ORS.
- **Ceguera o baja visión:** los datos de pavimento táctil y semáforos sonoros en OpenStreetMap son escasos, así que **no se promete una ruta optimizada**. Se ofrece una interfaz totalmente usable con lector de pantalla, instrucciones claras habladas y escritas, y avisos de incidencias relevantes en el texto. Si el constructor ve que ORS permite favorecer algo útil (por ejemplo, evitar vías con más tráfico), puede añadirlo.

## 7. Funcionalidades

### 7.1 Mapa y rutas (Front-Office, público)

- Un mapa de Zaragoza centrado en la ciudad, con los **avisos aceptados** (icono según el tipo) y una capa opcional de **datos oficiales del Ayuntamiento** (§8.3).
- El usuario puede **buscar una ruta** de tres formas:
  - escribiendo direcciones o lugares (geocodificación con ORS, limitada a Zaragoza);
  - pulsando en el mapa;
  - usando "mi ubicación" (geolocalización del navegador).
- El usuario elige el perfil. Si está registrado, se usa por defecto el suyo guardado.
- **Resultado de la ruta:**
  - el trazado en el mapa;
  - la distancia y el tiempo estimado;
  - una **lista de pasos en texto** con todas las instrucciones, que es la alternativa accesible al mapa;
  - los avisos cercanos a la ruta que no se han podido esquivar;
  - un aviso de fiabilidad de los datos (§7.4).
- **Avisos aceptados en las rutas:** cada aviso aceptado de un tipo que bloquea el paso genera un **polígono a evitar**, un círculo de radio configurable según el tipo (por ejemplo, 20 m). Ese polígono se envía a ORS en `avoid_polygons`.
- **Si no hay ruta posible** que cumpla el perfil, se dice claramente y se explica por qué. Si es útil, se ofrece la ruta menos restrictiva marcando sus problemas (por ejemplo, "esta ruta tiene 3 escalones en..."), sin presentarla como accesible. **(Decisión de Claude.)**

### 7.2 Asistente de rutas con IA

- Un panel de chat accesible. Se puede **escribir** o **dictar** con el micrófono (Web Speech API del navegador).
- Ejemplo: *"Quiero ir del Pilar a la Aljafería con el carrito, sin cuestas"*. Gemini extrae, con salida estructurada o *function calling*:

  ```json
  { "origen": "…", "destino": "…", "perfil": "carrito", "preferencias": ["evitar pendientes"] }
  ```

- **Flujo:**
  1. El back geocodifica el origen y el destino con ORS.
  2. Calcula la ruta con ORS, igual que en §7.1.
  3. Pide a Gemini que **explique la ruta** en lenguaje claro a partir de las instrucciones reales de ORS y de los avisos cercanos.
- **Si la IA no entiende algo** (un origen ambiguo, por ejemplo), pregunta en vez de inventar.
- **Lectura en voz alta:** la explicación se puede escuchar con la síntesis de voz del navegador.
- **Gemini nunca genera la geometría de la ruta.**

### 7.3 Avisos (usuario registrado)

- **Enviar un aviso:**
  - tipo de aviso (lista gestionable);
  - punto en el mapa, con "mi ubicación" o pulsando en el mapa; debe estar dentro del término municipal de Zaragoza;
  - descripción;
  - **foto opcional**: solo imagen y hasta 5 MB; se eliminan los metadatos EXIF por privacidad **(decisión de Claude)**.
- **"Mis avisos":** lista de los avisos propios con su estado (pendiente, aceptado o resuelto).
- **Ciclo de vida de un aviso:**

  ```
  pendiente ──aceptar──▶ aceptado ──resolver──▶ resuelto
      │
      └──rechazar──▶ (se elimina de la base de datos)
  ```

  - Solo los avisos **aceptados** se ven en el mapa público y afectan a las rutas.
  - Los **resueltos** dejan de mostrarse y de afectar, pero se conservan en el historial.
  - Al aceptar, el administrador puede indicar una **fecha prevista de fin**, útil para obras. Al llegar esa fecha, el aviso **no** se resuelve solo: aparece en el Back-Office como "revisar, fecha cumplida". **(Decisión de Claude:** así se evita quitar un aviso que sigue siendo real.)
  - El **rechazo elimina el aviso** (y su foto), como pidió el autor. El usuario deja de verlo en "Mis avisos" y no recibe notificación. **(Decisión de Claude:** es lo más simple y respeta "se eliminará directamente". Mostrar "rechazado" exigiría conservarlo.)
  - Al rechazar, solo se suma 1 a un **contador `avisos_rechazados` del usuario**. No se guarda nada del contenido. **(Decisión de Claude:** así funcionan las estadísticas del Back-Office (§7.6) y la señal de "usuario que avisa en falso a menudo" (§7.7) sin conservar el aviso.)

### 7.4 Fiabilidad de los datos

- Cada resultado de ruta incluye un texto breve y visible, por ejemplo: *"Ruta calculada con datos de OpenStreetMap y avisos de la comunidad. Algunos tramos pueden no tener información de accesibilidad completa."*
- Si es viable, la app indica los tramos con datos dudosos. Por ejemplo, si ORS devuelve en `extra_info` información de superficie o pendiente desconocidas, se marcan. **Lo decide el constructor según lo que devuelva ORS.**

### 7.5 Zona de usuario registrado

- Registro (nombre, email, contraseña), inicio de sesión y cierre de sesión.
- **Perfil de movilidad:** elegir un perfil base y ajustar sus valores.
- **Lugares guardados** (por ejemplo, "Casa", "Centro de salud"), seleccionables como origen o destino.
- **Mis avisos** (§7.3).

### 7.6 Back-Office (`/admin`, solo administradores)

- **Cola de moderación:** los avisos pendientes en lista y en mapa. Para cada uno se muestran los datos, la foto y las **sugerencias de la IA** (§7.7), con los botones **Aceptar** (con fecha prevista de fin opcional) y **Rechazar**.
- **Avisos aceptados:** listar y filtrar por tipo, fecha o "fecha de fin cumplida"; editarlos, marcarlos como resueltos o eliminarlos.
- **Usuarios:** listar y buscar, ver cuántos avisos ha enviado cada uno y cuántos se aceptaron, bloquear o desbloquear (un bloqueado no puede iniciar sesión ni enviar avisos) y cambiar el rol.
- **Tipos de aviso:** crear, editar y eliminar. Cada uno tiene nombre, icono, si **bloquea el paso** (genera un polígono a evitar) y el radio del polígono. Un tipo con avisos asociados no se puede eliminar, solo desactivar.
- **Perfiles de movilidad:** crear y editar sus ajustes (§6).
- **Panel resumen:** número de avisos pendientes, aceptados y resueltos, y usuarios registrados. Es sencillo, para que el Back-Office no sea solo tablas.

### 7.7 Ayuda de moderación con IA

Al crearse un aviso, el back lanza un análisis en segundo plano (sin bloquear al usuario) y guarda en el aviso:
- **Tipo sugerido**, si parece que el usuario eligió mal.
- **Resumen** en una línea.
- **Posibles duplicados:** PostGIS busca avisos pendientes o aceptados a menos de unos 50 m, y Gemini compara los textos y dice cuáles parecen el mismo problema.
- **Señal de sospecha** con su motivo, por ejemplo: texto sin sentido u ofensivo, descripción que no encaja con el tipo, o muchos avisos del mismo usuario en poco tiempo.

Si Gemini falla o no está disponible, el aviso se crea igualmente y la moderación funciona sin sugerencias. **La IA nunca acepta ni rechaza.**

**Privacidad con Gemini (decisión de Claude):**
- A Gemini solo se envía **texto**: la descripción del aviso, el tipo, la distancia a avisos cercanos y las peticiones del asistente. **Nunca fotos, emails ni datos personales del usuario.**
- La capa gratuita de Gemini puede usar los datos enviados para mejorar sus productos. Es aceptable para la práctica, pero queda anotado en el README y en el PDF como algo a cambiar (capa de pago u otro proveedor detrás de `AiProvider`) si la app pasa a ser real.
- Lo primero que se comprueba en la fase de IA es que la clave gratuita funciona desde España.

## 8. Fuentes de datos externas

### 8.1 OpenRouteService (API pública)
- **Rutas:** perfiles `wheelchair` y `foot-walking`, con `options.profile_params.restrictions` y `options.avoid_polygons`.
- **Geocodificación:** limitada al área de Zaragoza.
- Requiere una clave gratuita. La capa gratuita tiene límites diarios y por minuto, suficientes para desarrollo y demo. El back debe gestionar con un mensaje claro el error de "límite superado".
- **Todas las llamadas pasan por el back**; la clave nunca llega al navegador.

### 8.2 OpenStreetMap
- **Datos base:** ORS ya usa OpenStreetMap internamente para calcular rutas.
- **Mapa base:** teselas de OpenStreetMap o de un proveedor compatible, **respetando su política de uso** y mostrando la atribución obligatoria. **El proveedor de teselas lo elige el constructor.**
- **Puntos de interés de accesibilidad** (opcional): por ejemplo, ascensores y aseos accesibles, consultados mediante la API Overpass y cacheados en la base de datos. *Nota:* en la sesión de diseño, la API Overpass cortó la conexión desde el servidor de desarrollo en la nube. Si sigue fallando, esta capa puede omitirse o cargarse desde un fichero exportado; no es imprescindible.

### 8.3 Datos abiertos del Ayuntamiento de Zaragoza
- Se muestra **al menos una capa informativa oficial** que sea útil para este público, como plazas de aparcamiento para personas con movilidad reducida, obras o afecciones en la vía pública, o aseos públicos.
- **Qué conjuntos existen y su formato no se ha verificado todavía.** El constructor debe revisar el catálogo y elegir los mejores. Mínimo uno.
- Los datos se **sincronizan y cachean** en la base de datos con un script que se ejecuta a diario desde GitHub Actions (ver §10), para no depender del servicio del Ayuntamiento en cada carga.
- **Decisión de Claude:** los datos oficiales son solo informativos; no se convierten automáticamente en avisos que afecten a las rutas. Un administrador puede crear un aviso aceptado a partir de ellos si lo considera necesario.

## 9. Accesibilidad de la propia app

Objetivo: **WCAG 2.1 nivel AA**.
- Todo se puede usar **con teclado**: orden de foco lógico, foco visible y enlace "saltar al contenido".
- Compatible con **lector de pantalla**: etiquetas en los formularios, `aria-live` para resultados de ruta y mensajes, y textos alternativos en los iconos.
- El **mapa nunca es la única vía**: toda ruta tiene su lista de pasos en texto, y los avisos tienen vista de lista.
- **Contraste** AA como mínimo. Se respeta `prefers-reduced-motion`. El modo de alto contraste y el tamaño de letra ajustable (propuesta de Claude) **se descartaron en la fase 7 por decisión de Diego**: el navegador y el sistema ya permiten ampliar la letra, y la interfaz cumple AA.
- **Objetivos táctiles** grandes (44×44 px), pensando en temblores o poca destreza.
- **Lenguaje claro** en los textos de la interfaz.
- **Verificación:** comprobaciones automáticas con axe en las pruebas, y una revisión manual con teclado y lector de pantalla antes de la entrega.

## 10. Arquitectura

```
┌───────────────────────────┐        ┌────────────────────────────┐
│ Angular + Bootstrap       │  HTTPS │ Node + Express (TypeScript)│
│  - Front-Office público   │ ─────▶ │  - API REST /api/...       │
│  - Zona de usuario        │  JSON  │  - Auth (JWT)              │
│  - /admin (lazy, guard)   │        │  - Servicios: rutas, IA,   │
│  - Leaflet/MapLibre       │        │    avisos, datos abiertos  │
└───────────────────────────┘        └──────┬──────────┬──────────┘
                                            │          │
                                ┌───────────▼──┐   ┌───▼─────────────────────┐
                                │ PostgreSQL + │   │ APIs externas:          │
                                │ PostGIS      │   │ ORS, Gemini, Overpass,  │
                                └──────────────┘   │ Ayto. Zaragoza          │
                                                   └─────────────────────────┘
```

- **Un solo repositorio de GitHub** con `frontend/` (Angular) y `backend/` (Express) **(decisión de Claude)**, más un `docker-compose` para desarrollo local con PostgreSQL y PostGIS.
- **Una sola app Angular:** el Back-Office es un módulo cargado bajo demanda en `/admin`, protegido por un *guard* de rol en el front y por autorización en el back. Así se cumple "URL de la parte privada" con `https://<dominio>/admin` **(decisión de Claude)**.
- **Autenticación:**
  - contraseñas con bcrypt;
  - sesión con JWT; dónde se guarda el token (cookie httpOnly o memoria) lo decide el constructor, priorizando la seguridad;
  - cada petición se autoriza en el back según el rol; el *guard* del front es solo comodidad.
- **Mapa en el front:** Leaflet o MapLibre, **a elección del constructor**. Hay que cuidar su accesibilidad con controles con etiqueta y alternativas en texto.
- **Acceso a datos:** un ORM o *query builder* con buen soporte de PostGIS, o SQL directo con `pg`. **Lo elige el constructor**, con la condición de que las consultas geográficas queden claras y sean fáciles de defender.
- **Imágenes de avisos:**
  - se guardan en Supabase Storage (ver despliegue);
  - se sirven con nombres no adivinables;
  - las fotos de los avisos pendientes solo las ven el autor del aviso y los administradores **(decisión de Claude)**.
- **Secretos:** las claves de ORS, Gemini y JWT y la URL de la base de datos van en variables de entorno, documentadas en un `.env.example`.
- **Despliegue: todo en capas gratuitas.** El máster no proporciona servidor y el autor no puede pagar uno. **(Decisión de Claude.)**

  | Pieza | Servicio | Notas |
  |---|---|---|
  | Front (Angular) | **Vercel** o Netlify | Estático. Redirige todas las rutas a `index.html` para que funcionen `/admin` y el resto de rutas del front |
  | Back (Express) | **Render** (Web Service gratuito) | Se duerme tras un rato sin uso y el primer acceso tarda en despertar. Se mitiga despertándolo antes de la demo o evaluación, se avisa en el README y el front muestra "despertando el servidor…" si la primera petición tarda |
  | Base de datos | **Supabase** (Postgres con PostGIS) | No caduca. En el plan gratuito se pausa tras días sin actividad; la tarea diaria de GitHub Actions lo evita |
  | Fotos de avisos | **Supabase Storage** | Sustituye al "volumen persistente", que Render gratuito no tiene. Bucket privado; las fotos de avisos pendientes se sirven con URLs firmadas y temporales |
  | Tarea diaria (datos del Ayuntamiento) | **GitHub Actions** programado | Ejecuta el script de sincronización contra la base de datos. No depende de que el back esté despierto |
  | Análisis de IA en segundo plano | Dentro del propio back (asíncrono) | Si el proceso se duerme a mitad, el aviso queda sin sugerencias y el Back-Office permite pedir "reanalizar" |

  - **Alternativa descartada:** una máquina virtual gratuita de Oracle Cloud con Coolify. No se duerme, pero exige tarjeta para verificar la cuenta y administrar el servidor, demasiado para unas 8 h/semana.
  - Las condiciones de las capas gratuitas cambian: se verifican en la fase 1 al hacer el primer despliegue y, si alguna ya no sirve, se cambia por otra equivalente.
  - El README explica cómo desplegar.

### 10.1 Modelo de datos (orientativo)

| Tabla | Campos clave |
|---|---|
| `users` | id, nombre, email (único), hash de contraseña, rol (`user`/`admin`), bloqueado, avisos_rechazados, fecha de creación |
| `mobility_profiles` | id, nombre, icono, descripción, perfil ORS, ajustes (JSON: escalones, bordillo, pendiente, superficie…), activo |
| `user_settings` | user_id, mobility_profile_id, ajustes personalizados (JSON) |
| `saved_places` | id, user_id, nombre, ubicación (`geography(Point)`) |
| `report_types` | id, nombre, icono, bloquea_paso, radio_m, activo |
| `reports` | id, user_id, report_type_id, ubicación (`geography(Point)`), descripción, foto, estado (`pendiente`/`aceptado`/`resuelto`), fecha_prevista_fin, aceptado_por, fechas, **ia_tipo_sugerido, ia_resumen, ia_duplicados (ids), ia_sospecha, ia_motivo** |
| `official_layers` / `official_features` | Datos oficiales y puntos de interés cacheados: origen, tipo, geometría, propiedades, fecha de sincronización |

El esquema final lo decide el constructor.

## 11. Pruebas y calidad

- **Back:** pruebas unitarias o de integración de lo crítico:
  - traducción de perfil a parámetros de ORS;
  - generación de polígonos a evitar;
  - ciclo de vida de los avisos y permisos por rol;
  - autenticación.

  Las llamadas a ORS y Gemini se simulan en las pruebas.
- **Front:** pruebas de los servicios y *guards* principales.
- **De extremo a extremo** con Playwright, para los flujos de la demo: pedir una ruta, registrarse, enviar un aviso, aceptarlo como administrador y comprobar que la ruta lo esquiva. Incluyen comprobaciones de accesibilidad con axe.
- **Calidad:** ESLint, Prettier y TypeScript estricto.

## 12. Entregables (enunciado)

1. URL pública desplegada.
2. URL del Back-Office (`/admin`) con una cuenta de administrador para el evaluador.
3. Repositorio de GitHub con un README completo: qué es, cómo ejecutarlo en local, variables de entorno y cómo desplegar.
4. PDF de 3–4 páginas: idea y público, APIs y datos usados, tecnologías, problemas encontrados y valoración y mejoras futuras. Este documento es la base de varios apartados.

## 13. Prioridades y orden de construcción

Con unas 90–100 h (sesiones de 2 h de lunes a jueves), el orden asegura que **siempre haya algo entregable**. Calendario orientativo:

| # | Fase | Fechas |
|---|---|---|
| 1 | **Base:** proyecto, base de datos, autenticación y **despliegue inicial** en Vercel, Render y Supabase. Se despliega pronto para no descubrir problemas al final | 18 nov – 4 dic |
| 2 | **Mapa y rutas por perfil** con ORS, con la lista de pasos en texto | 7 – 18 dic |
| 3 | **Avisos:** enviar, moderar en el Back-Office, mostrar en el mapa y esquivar en las rutas. **Es el núcleo de la demo** | 21 dic – 15 ene (pausa del 28 dic al 3 ene) |
| 4 | **Back-Office completo:** usuarios, tipos de aviso, perfiles y panel resumen | 18 – 22 ene |
| 5 | **IA:** ayuda de moderación y asistente de rutas | 25 ene – 5 feb |
| 6 | **Datos abiertos del Ayuntamiento** (capa informativa) | 25 ene – 5 feb, junto con la IA si hay tiempo |
| 7 | **Pulido:** accesibilidad, voz, alto contraste, pruebas e2e, README y PDF. **Margen** | 8 – 12 feb |

**Si falta tiempo, se recorta en este orden:** puntos de interés de Overpass, dictado por voz, modo alto contraste, panel resumen. **Nunca** se recortan la accesibilidad básica ni ningún requisito del enunciado.

## 14. Lo que queda a criterio del constructor

- La librería de mapa (Leaflet o MapLibre) y el proveedor de teselas, respetando su política de uso.
- El ORM o *query builder* con PostGIS.
- Dónde se guarda el JWT.
- El modelo concreto de Gemini (uno de la familia "Flash" por coste y velocidad) y el diseño de los *prompts*.
- Qué conjuntos de datos abiertos del Ayuntamiento usar (mínimo uno).
- Los valores finos de cada perfil, tras probar rutas reales en Zaragoza.
- La estructura interna de carpetas y módulos.
