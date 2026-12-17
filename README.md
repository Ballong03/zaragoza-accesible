<p align="center"><img src="frontend/public/brand/logo-completo.png" alt="Zaragoza a Paso · Navegación urbana inclusiva" width="320"></p>

# Zaragoza a Paso

**Navegación urbana inclusiva.** Mapa web de Zaragoza con rutas a pie adaptadas a personas con movilidad reducida o dificultades de visión, y avisos de incidencias (obras, ascensores averiados…) que valida un administrador.

**En producción:** https://zaragoza-a-paso.vercel.app · Back-Office: https://zaragoza-a-paso.vercel.app/admin · API: https://zaragoza-accesible-api.onrender.com/api/health

(La dirección antigua, https://zaragoza-accesible.vercel.app, sigue funcionando.)

Práctica final del Máster Full-Stack JS. El proyecto empezó llamándose «Zaragoza Accesible»: por eso el repositorio y la dirección del servidor (Render) conservan ese nombre. Diseño completo en [`docs/superpowers/specs`](docs/superpowers/specs/) y planes de trabajo en [`docs/superpowers/plans`](docs/superpowers/plans/).

| Parte | Tecnología |
|---|---|
| Front (`frontend/`) | Angular, Bootstrap 5.3 |
| Back (`backend/`) | Node 22, Express 5, TypeScript, Drizzle ORM |
| Base de datos | PostgreSQL 16 + PostGIS |
| Pruebas | Vitest, supertest, Playwright, axe |
| Mapa y rutas | Leaflet + OpenStreetMap, OpenRouteService (perfiles `wheelchair` y `foot-walking`) |

## Qué se puede hacer

**Sin cuenta (Front-Office público):**
- **Calcular rutas a pie adaptadas** a cinco perfiles de movilidad: silla de ruedas, carrito de bebé, persona mayor, muletas o andador, y ceguera o baja visión.
  - Las rutas esquivan los avisos que bloquean el paso y las obras del Ayuntamiento.
  - Cada ruta trae también sus pasos en texto.
- **Escribir los lugares o marcarlos en el mapa,** usar la propia ubicación e intercambiar origen y destino.
- **Pedir la ruta en lenguaje natural** al asistente «Pregúntame», escribiendo o dictando, y escuchar la explicación.
- **Ver los avisos** en el mapa y en la página **Avisos**, con dos pestañas: los de los vecinos y los del Ayuntamiento.
- **Encender capas del Ayuntamiento:** aparcamiento para personas con movilidad reducida y aseos públicos.

**Con cuenta** (email y contraseña, o «Continuar con Google»):
- **Guardar el perfil de movilidad** con ajustes finos: pendiente y bordillo máximos, y rutas cortas.
- **Guardar hasta 10 lugares** («Casa», «Centro de salud»…) y elegirlos como origen o destino.
- **Avisar de un problema** con foto y ver el estado de **Mis avisos**.

**Administración (Back-Office `/admin`):** moderar avisos con ayuda de la IA, gestionar usuarios, tipos de aviso y perfiles, y ver un panel resumen.

## Para la evaluación

- **Web:** https://zaragoza-a-paso.vercel.app
- **Back-Office:** https://zaragoza-a-paso.vercel.app/admin
- **Acceso de administrador:** el **enlace de acceso para el evaluador** va en el PDF de entrega (no se publica aquí). Al abrirlo se entra directamente en una cuenta de administrador de evaluación, sin escribir contraseña. Ver [Enlace de acceso para el evaluador](#enlace-de-acceso-para-el-evaluador).
- **Antes de empezar:** el servidor gratuito se duerme tras 15 minutos sin uso. La primera visita puede tardar hasta un minuto, y mientras tanto la web muestra una pantalla de carga. Abrir https://zaragoza-accesible-api.onrender.com/api/health unos minutos antes lo despierta.
- **Accesibilidad:** las pruebas automáticas pasan axe por todas las páginas y recorren el flujo principal solo con teclado. La revisión manual con lector de pantalla sigue [`docs/revision-lector-pantalla.md`](docs/revision-lector-pantalla.md).

## Diseño

Estilo «Mudéjar», inspirado en Zaragoza: el azulejo de las cúpulas del Pilar y el ladrillo mudéjar.

- **Paleta:** tinta `#1d2433`, Ebro `#0b5f6e` (acción principal y ruta), oro `#f2b632` (solo sobre fondo oscuro), ladrillo `#9a3d1e` (avisos) y cierzo `#f3f5f6` (fondo). Todos los textos superan 4,5:1 de contraste.
- **Letra:** [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), del Braille Institute, diseñada para personas con baja visión. Va incluida en la propia web, no se carga de un servicio externo.
- **Mapa a pantalla completa:** el buscador de rutas flota en un panel (en móvil, bajo el mapa). Perfiles y tipos de aviso se eligen con botones de opción (radios nativos).
- **Formulario de ruta «Trayecto unido»:**
  - origen y destino en una tarjeta, unidos por la ruta dorada;
  - un botón para intercambiarlos;
  - perfiles en mosaico.
- **Esperas animadas:**
  - **pantalla de arranque «Ruta por Zaragoza»,** que solo sale si el servidor tarda más de 1 s, con salida a los 10 s;
  - **círculo de carga** en los botones;
  - **puntos** en el asistente;
  - **filas con brillo** en las listas;
  - **una franja en la cabecera** para el resto de esperas.
- **Accesibilidad (WCAG 2.1 AA):**
  - foco del teclado muy visible;
  - objetivos táctiles de 44 px o más;
  - bordes de controles con contraste de 3:1 o más;
  - sin animaciones si el sistema lo pide;
  - el mapa nunca es la única vía: rutas y avisos tienen su versión en texto.

## IA (Gemini)

Dos funciones con Gemini detrás de una interfaz intercambiable (`AiProvider`, en `backend/src/modules/ai/`):

- **Asistente de rutas** (pestaña «Pregúntame» del mapa): se escribe o se dicta lo que se necesita, por ejemplo «del Pilar a la Aljafería con el carrito, sin cuestas».
  1. Gemini interpreta la petición: origen, destino, perfil y preferencias.
  2. Los lugares los busca el geocodificador y la ruta la calcula OpenRouteService, igual que el buscador.
  3. Gemini explica la ruta en lenguaje claro, y la explicación se puede escuchar. Si falta algo, el asistente pregunta.

  **Gemini nunca genera la ruta ni inventa lugares.**
- **Ayuda de moderación**: al crearse un aviso se analiza en segundo plano. En la cola del Back-Office aparecen:
  - un resumen;
  - un tipo sugerido;
  - posibles duplicados a menos de 50 m;
  - señales de sospecha.

  Dos de esas señales se calculan sin IA: muchos avisos seguidos de la misma persona, o una persona con varios rechazados. **La IA nunca acepta ni rechaza.**

**Si Gemini falla, está saturado o no hay clave**, los avisos se crean igual, la moderación funciona sin sugerencias y el buscador normal sigue disponible. Si un modelo está saturado, se prueba el siguiente de `GEMINI_MODEL`.

**Privacidad:**
- A Gemini solo se envía texto: la descripción y el tipo de cada aviso, las descripciones de avisos cercanos y las peticiones al asistente.
- **Nunca** se envían fotos, nombres, emails ni identificadores de usuario.
- La capa gratuita de Gemini puede usar los datos enviados para mejorar los productos de Google. Para una aplicación real habría que pasar a la capa de pago o cambiar de proveedor implementando otro `AiProvider`.

## Acceso con Google

- En «Iniciar sesión» y «Crear cuenta» está el botón «Continuar con Google». El mismo botón crea la cuenta si no existe y, si ya existe, entra en ella.
- El servidor comprueba el token de Google (firma, emisor, caducidad y que sea para nuestra app) con `google-auth-library` y da la misma sesión que el login normal.
- **Si ya hay una cuenta con contraseña con el mismo email, se une y su contraseña se borra:** desde entonces se entra con Google. Solo se une si Google confirma que el email está verificado.
- **Privacidad:** de Google solo se guardan el identificador fijo de la cuenta (`sub`), el email y el nombre. No se guarda la foto ni el token. La política de privacidad completa está en `/privacidad`.

## Lugares guardados

- **En «Mi cuenta» → «Mis lugares»:** se guardan hasta 10 lugares con nombre, sin que se repita el nombre, y solo en Zaragoza. También se editan y se borran ahí.
- **En el formulario de ruta:** al entrar en Origen o Destino aparecen arriba bajo «Tus lugares». Al escribir se buscan por nombre, sin tener en cuenta acentos ni mayúsculas.
- **API:** `GET/POST /api/me/places` y `PATCH/DELETE /api/me/places/:id`, con sesión. Nadie ve ni toca los lugares de otra persona.

## Enlace de acceso para el evaluador

- `https://zaragoza-a-paso.vercel.app/acceso-evaluador#clave=<clave>` entra en una cuenta de administrador «Evaluación» (`evaluador@zaragoza-a-paso.invalid`) y lleva al Back-Office.
- La clave va tras `#`, así que el navegador nunca la envía a ningún servidor. Se borra de la barra de direcciones al entrar.
- **Se activa en Render** con `EVALUATOR_ACCESS_KEY` (generada con el botón *Generate* de Render) y `EVALUATOR_ACCESS_UNTIL` (fecha `AAAA-MM-DD`). El enlace vale hasta las 23:59 de ese día en Madrid, y las sesiones abiertas con él terminan entonces.
- **Ese email está reservado:** no se puede registrar ni usar con Google.
- **Para cortar el acceso al momento,** se bloquea la cuenta «Evaluación» en el Back-Office. Borrar la variable desactiva el enlace, pero no cierra las sesiones ya abiertas.

## Datos abiertos del Ayuntamiento

| Dato | Cómo se usa | Fuente (API del Ayuntamiento de Zaragoza) |
|---|---|---|
| Obras y cortes en la vía pública | **Avisos oficiales:** siempre visibles en el mapa y en la pestaña «Del Ayuntamiento» de la página **Avisos**, y **las rutas los esquivan**. Se excluyen los cortes de agua | `/sede/servicio/via-publica/incidencia.json` |
| Plazas de aparcamiento para personas con movilidad reducida | Capa informativa que se enciende en «Datos del Ayuntamiento» | `/sede/servicio/urbanismo-infraestructuras/equipamiento/aparcamiento-personas-discapacidad.json` |
| Aseos públicos gratuitos | Capa informativa que se enciende en «Datos del Ayuntamiento» | `/sede/servicio/equipamiento/category/1040.json` |

- **Rutas y obras:**
  - se esquivan las zonas de 25 m alrededor de cada obra, a lo largo de su tramo si lo tiene;
  - si con el perfil de la persona no hay ruta sin pasar por una obra, se respeta el perfil y la pantalla avisa de qué calle en obras hay que atravesar;
  - los avisos de los vecinos se esquivan siempre.
- **Copia cada hora:**
  - el workflow `Sincronizar datos del Ayuntamiento` (`.github/workflows/sync-official.yml`, en el minuto 23 de cada hora y solo desde `main`) ejecuta `npm run sync:official`;
  - consume unos 720 minutos de GitHub Actions al mes;
  - el administrador también puede forzarla desde el Panel con «Actualizar ahora».
- **Si el Ayuntamiento falla o devuelve datos vacíos o cortados,** se conservan los últimos datos buenos y queda anotado el error.
- **Las obras terminadas no se muestran ni se esquivan.**
- **Los textos se guardan como texto plano.**
- **El aparcamiento PMR está desactualizado en origen:** el catálogo lo marca como modificado en 2022.

## Back-Office (`/admin`)

Solo para cuentas con rol de administrador:

| Sección | Qué permite |
|---|---|
| **Panel** | Avisos pendientes, aceptados, por revisar y resueltos; usuarios registrados y bloqueados |
| **Avisos** | Cola de moderación (aceptar con fecha de fin opcional, rechazar = borrar), editar tipo, descripción y fecha, filtrar por estado y tipo, marcar como resuelto |
| **Usuarios** | Buscar, ver sus avisos enviados, aceptados y rechazados, bloquear o desbloquear, cambiar el rol. Nadie puede bloquearse ni quitarse el rol a sí mismo, y siempre queda al menos un administrador activo |
| **Tipos de aviso** | Crear, editar, desactivar y borrar (solo si no tienen avisos). Cada tipo indica si desvía las rutas y en qué radio |
| **Perfiles** | Crear y editar los perfiles de movilidad (tipo de ruta, pendiente y bordillo máximos, rutas cortas). Siempre queda al menos uno activo |

## Buscadores (SEO)

Para que Google encuentre la web y el enlace se vea bien al compartirlo:

- **`frontend/src/index.html`:** título, descripción, vista previa para redes (`og:*`) y datos estructurados (`WebApplication`). No cambian nada del funcionamiento.
- **`frontend/public/robots.txt`:** deja leer todo menos `/admin`, `/cuenta` y `/acceso-evaluador`.
- **`frontend/public/sitemap.xml`:** las páginas públicas. **Si creas una página pública nueva, añádela aquí** con una línea `<url><loc>…</loc></url>`.
- **`frontend/public/og.png`:** la imagen de la vista previa (1200×630).
- **Robots de buscadores** (`frontend/src/app/core/startup/crawler.ts`): no esperan a que despierte el servidor gratuito, así que para ellos no salen la pantalla de arranque ni los avisos de servidor caído; ven el mapa y el formulario. A las personas no les cambia nada.
- **Archivo de verificación de Google Search Console** (`frontend/public/google….html`): **no lo borres**; sin él, Search Console deja de reconocer la web.

## Estadísticas de visitas

Vercel Web Analytics cuenta las visitas (sin cookies). El script se carga solo en producción, desde `frontend/src/main.ts`. Los datos se ven en Vercel → proyecto `zaragoza-accesible` → **Analytics** (hay que tenerlo activado con **Enable**).

## Estructura del proyecto

```
backend/                 API Express + TypeScript
  src/db/                esquema Drizzle y migraciones (se aplican solas al arrancar)
  src/modules/
    auth/                registro, login, Google, enlace del evaluador, sesiones (JWT)
    routing/             rutas con OpenRouteService y zonas a esquivar
    reports/             avisos, fotos y moderación
    official/            datos abiertos del Ayuntamiento y su copia cada hora
    ai/ assistant/       Gemini: asistente de rutas y ayuda de moderación
    me/                  perfil de movilidad y lugares guardados
    admin/ profiles/     Back-Office: usuarios, panel, tipos y perfiles
  test/                  pruebas de la API contra PostgreSQL real
frontend/                Angular (sin zone.js, con signals)
  src/app/core/          servicios: auth, rutas, avisos, lugares, carga, arranque…
  src/app/features/      páginas: mapa, avisos, cuenta, avisar, admin, privacidad…
  src/app/shared/        componentes comunes: botones de opción, esqueletos, pantalla de arranque…
  e2e/                   pruebas de extremo a extremo con Playwright y axe
docs/                    diseño, planes y guía de revisión con lector de pantalla
.github/workflows/       CI, copia de datos del Ayuntamiento, mantener viva la base de datos, administrador
```

## Arranque en local

Requisitos: Node 22 y Docker.

1. Copia la configuración de ejemplo y rellena `JWT_SECRET`, con al menos 32 caracteres:

   ```bash
   cp .env.example .env
   ```

2. Arranca PostgreSQL 16 con PostGIS:

   ```bash
   docker compose up -d db
   ```

3. Arranca la API en http://localhost:3000/api:

   ```bash
   cd backend && npm install && npm run dev
   ```

4. Crea la cuenta de administrador, usando `ADMIN_EMAIL` y `ADMIN_PASSWORD` del `.env`:

   ```bash
   cd backend && npm run seed:admin
   ```

5. En otra terminal, arranca la web en http://localhost:4200:

   ```bash
   cd frontend && npm install && npm start
   ```

## Pruebas

```bash
cd backend && npm test                      # API contra la base de datos de pruebas
cd frontend && npx ng test --watch=false    # componentes y servicios
cd frontend && npm run e2e                  # flujos completos y accesibilidad (axe)
```

GitHub Actions ejecuta todo esto en cada push (`.github/workflows/ci.yml`).

Antes de la entrega se hace además una revisión manual con lector de pantalla (NVDA o VoiceOver) siguiendo [`docs/revision-lector-pantalla.md`](docs/revision-lector-pantalla.md).

## Variables de entorno (back)

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL. En Supabase, añade `?sslmode=no-verify` al final de la URL |
| `JWT_SECRET` | Firma de las sesiones (mínimo 32 caracteres). El back no arranca sin ella |
| `CORS_ORIGINS` | URLs del front permitidas, separadas por comas |
| `ORS_API_KEY` | Clave gratuita de OpenRouteService (HeiGIT), para calcular rutas y buscar direcciones. El back no arranca sin ella |
| `GEMINI_API_KEY` | Clave gratuita de Gemini (Google AI Studio) para el asistente y la ayuda de moderación. Opcional: sin ella la IA queda desactivada y el resto funciona |
| `GOOGLE_CLIENT_ID` | ID de cliente OAuth de Google (`….apps.googleusercontent.com`, no es secreto) para «Continuar con Google». Opcional: sin él no hay acceso con Google y el resto funciona. Es el mismo valor que `googleClientId` en `frontend/src/environments/environment.ts` |
| `EVALUATOR_ACCESS_KEY`, `EVALUATOR_ACCESS_UNTIL`, `EVALUATOR_EMAIL` | Opcionales. Enlace de acceso para el evaluador: clave (32 caracteres o más), fecha de fin `AAAA-MM-DD` y email de la cuenta (por defecto `evaluador@zaragoza-a-paso.invalid`) |
| `GEMINI_MODEL` | Modelos de Gemini en orden de preferencia, separados por comas. Por defecto `gemini-3.5-flash-lite,gemini-3.5-flash` |
| `ORS_BASE_URL` | Opcional. Por defecto `https://api.heigit.org` |
| `PHOTO_STORAGE` | Dónde se guardan las fotos de los avisos: `local` (disco, por defecto) o `supabase` (producción) |
| `PHOTOS_DIR` | Carpeta de fotos con `PHOTO_STORAGE=local` (por defecto `./uploads`) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Obligatorias con `PHOTO_STORAGE=supabase`. La clave `service_role` es secreta: solo en Render |
| `PORT` | Puerto (3000 por defecto; Render pone el suyo) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Solo para `npm run seed:admin` |

## Despliegue (todo gratuito)

| Pieza | Servicio | Configuración |
|---|---|---|
| Base de datos | Supabase | Proyecto en la UE, extensión `postgis` activada |
| API | Render (Web Service gratuito) | `render.yaml` (Blueprint) |
| Web | Vercel | Directorio raíz `frontend`, con `frontend/vercel.json` |
| Tareas programadas | GitHub Actions | `sync-official.yml` (cada hora), `keepalive.yml` (diario) y `seed-admin.yml` (manual) |

### 1. Supabase

1. Crea un proyecto en la región de Frankfurt.
2. En **Database → Extensions**, activa `postgis`.
3. En **Connect**, copia la cadena del **Session pooler** y añade `?sslmode=no-verify` al final. La conexión va cifrada; Node no conoce la autoridad de certificación de Supabase, por eso no se verifica el certificado.

### 1b. Supabase Storage (fotos de los avisos)

1. Ve a **Storage → New bucket**, ponle el nombre `report-photos` y déjalo **privado** (sin "Public bucket").
2. En **Project Settings → API**, copia la **Project URL** y la clave **service_role**.

### 2. Render (API)

1. Ve a **New → Blueprint** y elige este repositorio. Render lee `render.yaml`.
2. Rellena `DATABASE_URL` con la cadena de Supabase, `ORS_API_KEY` con tu clave de https://account.heigit.org, y `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` con los datos del paso 1b. Deja `CORS_ORIGINS` provisionalmente con `http://localhost:4200`.
3. Al terminar, `https://<servicio>.onrender.com/api/health` debe responder `{"status":"ok","db":"ok",…}`. Las migraciones se aplican solas al arrancar.

### 3. Secretos de GitHub y cuenta de administrador

1. En **Settings → Secrets and variables → Actions**, crea `SUPABASE_DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` y `ADMIN_NAME`.
2. En **Actions → Crear o actualizar el administrador**, pulsa **Run workflow**.
3. Lanza también **Mantener activa la base de datos**. Después se ejecuta sola cada día.

### 4. Vercel (web)

1. Pon la URL de Render en `frontend/src/environments/environment.ts` (`apiUrl`, terminada en `/api`).
2. En **Add New → Project**, importa el repositorio con **Root Directory** `frontend`.
3. Copia la URL de Vercel en `CORS_ORIGINS` de Render y vuelve a desplegar la API.

- **Parte pública:** `https://<proyecto>.vercel.app`
- **Back-Office:** `https://<proyecto>.vercel.app/admin`

### 5. Google (acceso con Google, opcional)

1. En **Google Cloud Console**, crea un proyecto.
2. En **Google Auth Platform**, configura la marca y la audiencia:
   - **Información de la marca:** nombre de la app, email de soporte, página principal `https://<proyecto>.vercel.app`, política de privacidad `https://<proyecto>.vercel.app/privacidad` y dominio autorizado `<proyecto>.vercel.app`.
   - **Público:** usuarios externos. Pulsa **Publicar app**. Sin logotipo no hace falta verificación.
3. En **Clientes**, crea un **ID de cliente** de tipo *Aplicación web*:
   - orígenes de JavaScript: la URL de Vercel y `http://localhost:4200`;
   - sin URI de redirección.
4. Pon el ID (no es secreto) en `googleClientId` de `frontend/src/environments/environment.ts` y en `GOOGLE_CLIENT_ID` de Render.

### 6. Enlace para el evaluador (opcional)

1. En Render, añade `EVALUATOR_ACCESS_KEY` con el botón **Generate**, y `EVALUATOR_ACCESS_UNTIL` con la fecha de fin.
2. Monta el enlace `https://<proyecto>.vercel.app/acceso-evaluador#clave=<clave>` y entrégalo solo por un canal privado, como el PDF de entrega.

### Actualizar producción cuando cambian las variables del back

Render solo pide las variables `sync: false` al crear el Blueprint. Si una versión nueva necesita una variable nueva (por ejemplo `ORS_API_KEY` en la fase 2):

1. Añádela en **Render → zaragoza-accesible-api → Environment** y guarda.
2. Comprueba que el servicio vuelve a **Live** y que `/api/health` responde.
3. Solo entonces fusiona en `main`. Así Vercel no publica una web que pida datos a un back que aún no los tiene.

### Antes de una demo o evaluación

El plan gratuito de Render "duerme" la API tras 15 minutos sin uso, y el primer acceso tarda hasta un minuto. Mientras tanto, la web muestra la pantalla de arranque animada «Despertando el servidor…», con la opción de ver el mapa a los 10 segundos. Abre `/api/health` unos minutos antes de enseñar la app.
