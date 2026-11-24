# Rediseño visual «Mudéjar» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar a toda la web de Zaragoza Accesible la identidad visual «Mudéjar» (tokens, letra, cabecera, mapa a pantalla completa con panel flotante, formularios, cuenta y Back-Office) sin perder funciones ni accesibilidad.

**Architecture:** Tema propio sobre Bootstrap 5.3:
- Variables Sass y tokens CSS en `styles.scss` (más parciales importados desde él).
- Un componente reutilizable `app-choice-group` sustituye a los `<select>` de perfil y tipo.
- Un layout de página completa para el mapa, elegido por `data` de la ruta.
- Un `AdminShell` con menú lateral como ruta padre del Back-Office.
- La lógica y la API no cambian.

**Tech Stack:** Angular 22 (zoneless, signals, Vitest), Bootstrap 5.3 (Sass), Leaflet 1.9, Playwright + @axe-core/playwright, `@fontsource/atkinson-hyperlegible-next` (nueva).

**Spec:** `docs/superpowers/specs/2026-11-24-rediseno-visual-design.md` (maquetas en `docs/superpowers/specs/rediseno/`).

## Global Constraints

- Tokens exactos:
  - `--za-tinta #1d2433`, `--za-ebro #0b5f6e`, `--za-ebro-claro #e3f0f2`, `--za-oro #f2b632`, `--za-ladrillo #9a3d1e`;
  - `--za-cierzo #f3f5f6`, `--za-borde #7b8794`, `--za-linea #c9d1d6`, `--za-texto-suave #46505f`;
  - `$success #1f6b3a`.
- Bootstrap: `$primary` = ebro, `$danger` = ladrillo, `$body-color` = tinta, `$body-bg` = cierzo, `$warning` = oro (solo con texto tinta).
- Oro nunca como color de texto sobre fondo claro.
- Letra Atkinson Hyperlegible Next 400/700 autoalojada. La CSP de `frontend/vercel.json` no se toca.
- Base 17 px, altura de línea 1,5.
- Radios: 12 px en campos y botones, 18 px en paneles y tarjetas, píldora en etiquetas y en el botón «Avisar».
- Sombra solo en lo que flota sobre el mapa.
- Foco:
  - contorno 3 px negro más anillo oro 6 px;
  - dentro de la cabecera, contorno blanco.
- Objetivos táctiles de 44 px o más; botón principal del mapa de 52 px.
- Única animación: fundido de 150 ms del resultado de la ruta, anulado con `prefers-reduced-motion`.
- Emoticonos: los de tipos y perfiles se mantienen en toda la app; las etiquetas del resultado de la ruta van sin emoticonos.
- No se cambia lógica, API, base de datos ni librería de componentes.
- Todo `data-testid` existente se conserva.

## Review Focus

1. **Móvil de 390 px con nombres largos o 4 o más perfiles:**
   - las opciones se reparten en varias líneas;
   - no aparece scroll horizontal en la página.
   - Prueba: e2e de la tarea 4.
2. **Teclado en el grupo de opciones:**
   - las flechas cambian de opción, como en cualquier radio nativo;
   - el foco se ve.
   - Prueba: unitaria de la tarea 3 con radios nativos y e2e de la tarea 4.
3. **Foco en la cabecera oscura:** el enlace enfocado muestra el contorno blanco y el anillo oro.
   - Prueba: e2e de la tarea 2.
4. **Escritorio 1366×800 con una ruta de muchos pasos:**
   - el panel hace scroll propio;
   - la página no crece por debajo del mapa.
   - Prueba: e2e de la tarea 4.
5. **Menú móvil:**
   - se cierra al navegar y al pulsar Escape;
   - el foco vuelve al botón «Menú».
   - Prueba: unitaria de la tarea 2.

---

### Task 1: Tokens, letra y estilos globales

**Files:**
- Modify: `frontend/package.json`: añadir `@fontsource/atkinson-hyperlegible-next@5`.
- Modify: `frontend/src/styles.scss`: variables Sass antes de importar Bootstrap; tokens en `:root`.
- Create: `frontend/src/styles/_tokens.scss`, `frontend/src/styles/_base.scss`, `frontend/src/styles/_components.scss`.
- Test: `frontend/e2e/visual.spec.ts` (nuevo).

**Interfaces:**
- Produces:
  - variables CSS `--za-*` en `:root`;
  - clases globales `.za-card` (borde `--za-linea`, radio 18 px, fondo blanco, sin sombra);
  - `.za-float` (como `.za-card` pero con sombra `0 12px 32px rgba(29,36,51,.22)`);
  - `.za-pill` con variantes `.za-pill--ebro`, `--ladrillo`, `--oro`, `--neutro`, `--verde`. Fondo suave y texto oscuro con contraste ≥ 4,5:1; `--oro` con fondo oro y texto tinta.

- [ ] **Step 1: Escribir la prueba e2e (falla)**

Crear `e2e/visual.spec.ts` con el test `'tema: letra Atkinson, fondo cierzo y primario ebro'`. Hace `page.goto('/')` con las teselas mockeadas como en `map.spec.ts`. Comprueba:

```ts
expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Atkinson Hyperlegible Next');
expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(243, 245, 246)');
expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bs-primary').trim())).toBe('#0b5f6e');
expect(await page.evaluate(() => document.fonts.check('700 17px "Atkinson Hyperlegible Next"'))).toBe(true);
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `cd frontend && npx playwright test e2e/visual.spec.ts --trace off`
Expected: FAIL (fontFamily sin Atkinson).

- [ ] **Step 3: Implementar**

- `npm i @fontsource/atkinson-hyperlegible-next@5`.
- En `styles.scss`, `@use`/`@import` de `@fontsource/atkinson-hyperlegible-next/400.css` y `700.css`.
- Variables Sass:
  - `$font-family-sans-serif: 'Atkinson Hyperlegible Next', system-ui, sans-serif`;
  - `$font-size-base: 1.0625rem`, `$line-height-base: 1.5`;
  - `$border-radius: 12px`, `$border-radius-lg: 18px`;
  - `$input-border-color: #7b8794`;
  - colores de las Global Constraints.
- Títulos en 700 con `letter-spacing: -0.015em`.
- Mantener las reglas actuales de foco, 44 px, skip-link y reduced-motion.

- [ ] **Step 4: Ejecutar visual, unitarias y e2e completos**

Run: `npx playwright test e2e/visual.spec.ts --trace off && npx ng test --watch=false && npm run e2e -- --trace off`
Expected: todo PASS (axe incluido).

- [ ] **Step 5: Commit** — `feat(ui): tokens Mudéjar, letra Atkinson Hyperlegible y estilos base`

---

### Task 2: Cabecera, menú móvil y pie

**Files:**
- Create: `frontend/src/app/shared/logo/logo.ts`: componente `app-logo` con el SVG en línea, `aria-hidden` y `size = input(30)`.
- Modify: `frontend/src/app/app.html`, `frontend/src/app/app.ts`, `frontend/src/app/app.scss`, `frontend/src/app/app.spec.ts`.
- Test: `frontend/e2e/visual.spec.ts` (añadir).

**Interfaces:**
- Produces:
  - `App.menuOpen = signal(false)`;
  - botón `#menu-toggle` («Menú», `aria-expanded`, `aria-controls="nav-principal"`), visible solo por debajo de 992 px;
  - `<nav id="nav-principal" aria-label="Principal">`.

- [ ] **Step 1: Pruebas unitarias (fallan)** en `app.spec.ts`:
  - `'sin sesión muestra "Avisar de un problema" enlazando a /avisar'`: un `a` con ese texto y `href` que termina en `/avisar`.
  - `'el botón Menú alterna aria-expanded'`: clic, `'true'`; clic, `'false'`.
  - `'el menú se cierra al navegar'`: abrir, `router.navigateByUrl('/login')`, `aria-expanded` vale `'false'`.
  - `'Escape cierra el menú y devuelve el foco al botón'`: abrir, `keydown` Escape en el nav, `aria-expanded` vale `'false'` y `document.activeElement` es `#menu-toggle`.
- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `npx ng test --watch=false`
- [ ] **Step 3: Implementar.**
  - Cabecera: fondo tinta.
  - Logotipo: `app-logo`, un cuadrado ebro de radio 7 con una estrella de 8 puntas en oro, como en `rediseno/maqueta.html`.
  - Enlaces blancos; el activo con `box-shadow: inset 0 -3px 0 var(--za-oro)`.
  - «Avisar de un problema» fuera del `@if (auth.user())`, como píldora oro con texto tinta.
  - Línea lisa de 6 px en oro bajo la cabecera.
  - `:focus-visible` dentro de `header` con `outline-color: #fff`.
  - Pie: fondo blanco, borde superior `--za-linea`.
  - El menú se cierra en `NavigationEnd` (en la suscripción que ya existe) y con Escape.
- [ ] **Step 4: e2e** en `visual.spec.ts`: `'el foco en la cabecera es blanco y visible'`.
  - Tab hasta el enlace «Mapa».
  - `getComputedStyle(el).outlineColor` debe ser `'rgb(255, 255, 255)'`.
  - `outlineWidth` debe ser `'3px'`.
- [ ] **Step 5: Ejecutar unitarias y e2e completos.** Las pruebas de `auth.spec.ts` y `reports.spec.ts` que dan por hecho que «Avisar» no aparece sin sesión se ajustan aquí.
- [ ] **Step 6: Commit** — `feat(ui): cabecera Mudéjar, «Avisar» siempre visible y menú móvil`

---

### Task 3: Componente `app-choice-group`

**Files:**
- Create: `frontend/src/app/shared/choice-group/choice-group.ts` (plantilla y estilos en línea o archivos hermanos), `choice-group.spec.ts`.

**Interfaces:**
- Produces:

```ts
export interface ChoiceOption { value: string; label: string; icon?: string }
@Component({ selector: 'app-choice-group' })
export class ChoiceGroup {
  readonly legend = input.required<string>();
  readonly name = input.required<string>();   // name de los radios y prefijo de ids
  readonly options = input.required<ChoiceOption[]>();
  readonly value = model<string>('');
  readonly disabled = input(false);
}
```

- Renderiza:
  - `<fieldset class="za-choice">` con `<legend>`;
  - por opción, `<input type="radio">` nativo, visualmente oculto pero que recibe foco (posición absoluta y `opacity: 0`, sin `display: none`), con la `label` estilizada como botón;
  - `id = name + '-' + value`;
  - icono en `<span aria-hidden="true">` y nombre en texto.
- Estilos:
  - `display:flex; flex-wrap:wrap; gap:4px`, fondo cierzo, radio 12;
  - opción elegida: fondo blanco, `outline: 2px solid var(--za-ebro)`, negrita;
  - foco del radio visible en su label (`:focus-visible + label` con el anillo global).

- [ ] **Step 1: Pruebas (fallan)**:
  - `'pinta un radio por opción dentro de un fieldset con su legend'`;
  - `'marca el radio cuyo value coincide con value()'`;
  - `'al elegir otro radio actualiza value (model)'`: `change` en el radio de `b`, `value()` vale `'b'`;
  - `'los radios comparten name, así el navegador gestiona las flechas'`;
  - `'el icono es aria-hidden y la etiqueta accesible es el nombre'`;
  - `'disabled deshabilita todos los radios'`.
- [ ] **Step 2: Ver que fallan.** Run: `npx ng test --watch=false`
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ver que pasan, más lint.** Run: `npx ng test --watch=false && npx ng lint`
- [ ] **Step 5: Commit** — `feat(ui): grupo de opciones accesible (app-choice-group)`

---

### Task 4: Mapa a pantalla completa con panel flotante

**Files:**
- Modify: `frontend/src/app/app.routes.ts` (ruta `''` con `data: { layout: 'full' }`), `app.ts` / `app.html` (`fullLayout` computed a partir de la ruta activa; `<main>` sin `container py-4` cuando vale `true`).
- Modify: `frontend/src/app/features/map/map.page.html|ts|scss`, `map-view/map-view.ts` (altura y zoom), `map.page.spec.ts`.
- Modify: `frontend/e2e/map.spec.ts`, `frontend/e2e/backoffice.spec.ts` (selector del perfil), `frontend/e2e/visual.spec.ts`.

**Interfaces:**
- Consumes: `ChoiceGroup` (tarea 3) con `name="perfil"` y `legend="Me desplazo"`. Las opciones salen de los perfiles, con `icon` y `name`.
- Produces: estructura `.za-map-stage` > `app-map-view` y `.za-map-panel.za-float`.

- [ ] **Step 1: Actualizar pruebas (fallan)**:
  - `map.page.spec.ts`: `'tiene un único h1 "¿A dónde vas?" y un radio por perfil'`, con `input[name="perfil"]` de longitud 2.
    - Las pruebas de perfil por defecto o guardado comprueban `input[name="perfil"]:checked` en vez de `select#perfil`.
    - La línea 217 cambia el radio con `click()`.
  - `e2e/map.spec.ts`: `selectOption('carrito')` pasa a `page.getByRole('radio', { name: /Carrito/ }).check()`, y `toHaveValue('carrito')` a `toBeChecked()` sobre ese radio.
  - `e2e/backoffice.spec.ts:102`: el nuevo perfil aparece como `getByRole('radio', { name: new RegExp(profileName) })`, con `toHaveCount(1)`.
  - `visual.spec.ts`:
    - `'móvil 390: sin scroll horizontal con 5 perfiles de nombre largo'`: `page.route('**/api/profiles', …)` con 5 perfiles de nombre de 30 o más caracteres; `document.documentElement.scrollWidth <= innerWidth`.
    - `'escritorio 1366×800: el panel hace scroll propio con una ruta de 40 pasos'`: ORS mockeado con 40 pasos, como en `map-fixtures.ts`. El panel cumple `scrollHeight > clientHeight` y el documento `scrollHeight <= 800 + 1`.
    - `'las flechas cambian de perfil'`: foco en el radio elegido, ArrowRight, el siguiente queda `checked`.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Escritorio (992 px o más):
    - `.za-map-stage { position:relative; height: calc(100dvh - <alto cabecera>) }`, con el mapa en `inset:0`;
    - panel `position:absolute; top:20px; left:20px; width:380px; max-height: calc(100% - 40px); overflow-y:auto`.
  - Móvil:
    - mapa de 45 vh;
    - el panel sigue el flujo con `margin-top:-20px`, radio superior 20 y un asa decorativa con `::before`.
  - Contenido del panel:
    - `h1` «¿A dónde vas?» y subtítulo «Rutas que evitan obras, escaleras y ascensores averiados.» en `--za-texto-suave`;
    - punto ebro y ladrillo antes de los campos origen y destino (`::before` en el contenedor);
    - botón «Calcular ruta» `btn-primary w-100` de 52 px;
    - `app-active-reports` dentro de `<details open>` con `<summary>` «Avisos activos (n)», al final del panel en escritorio y bajo el mapa en móvil.
  - Se mantienen los botones de ubicación y elegir en el mapa, el `aria-live`, los errores y el estado de error de avisos.
  - `map-view`: eliminar `height:70vh` y radio; ocupar el contenedor; zoom en `bottomleft`. En escritorio, `fitBounds` con `paddingTopLeft: [420, 40]` para que la ruta no quede bajo el panel; en móvil, `[40, 40]`. Usar `matchMedia('(min-width: 992px)')`.
- [ ] **Step 4: Unitarias, lint y e2e completos en verde.**
- [ ] **Step 5: Commit** — `feat(ui): mapa a pantalla completa con panel flotante y perfil con opciones`

---

### Task 5: Resultado de la ruta, marcadores y línea de ruta

**Files:**
- Modify: `frontend/src/app/features/map/route-result/route-result-panel.html` (+ su spec), `map-view/map-view.ts`, `frontend/src/styles/_components.scss` (marcador).

**Interfaces:**
- Consumes: `.za-pill` (tarea 1).

- [ ] **Step 1: Pruebas (fallan)** en `route-result-panel.spec.ts`:
  - `'muestra la duración destacada en .za-route-duration y la distancia al lado'`;
  - `'el número de avisos cerca va en una .za-pill--ladrillo sin emoticonos'`: el texto de la píldora no cumple `/\p{Extended_Pictographic}/u`;
  - `'la ruta alternativa (fallback) se anuncia con role=alert'`: se conserva.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Duración `.za-route-duration` en 2,125 rem negrita, con la distancia en `--za-texto-suave`.
  - Píldoras: avisos cerca y aviso de datos, sin emoticonos.
  - La lista de avisos en la ruta conserva el emoticono del tipo.
  - Los pasos van en una lista con separadores `--za-linea`, sin `list-group` de cajas.
  - Fundido de 150 ms del `section` al aparecer.
  - Marcador `.report-marker`:
    - chincheta en gota de 34 px (`border-radius:50% 50% 50% 0; transform:rotate(-45deg)`), ladrillo con borde blanco de 3 px y sombra;
    - el emoticono dentro, contrarrotado;
    - `iconAnchor [17, 34]`.
  - Ruta: polilínea blanca de 11 px debajo de la ebro de 6 px.
  - Origen y destino: `circleMarker` ebro y ladrillo con borde blanco, si hoy son marcadores por defecto.
- [ ] **Step 4: Unitarias y e2e en verde.**
- [ ] **Step 5: Commit** — `feat(ui): resultado de ruta y marcadores con el estilo Mudéjar`

---

### Task 6: Avisar un problema y Mi cuenta (opciones, tarjetas y estados)

**Files:**
- Modify: `features/reports/new-report/new-report.page.html|ts` (+ spec), `features/account/mobility-settings/mobility-settings.html|ts` (+ spec), `features/account/account.page.ts`, `features/account/my-reports/my-reports.ts`.
- Modify: `frontend/e2e/reports.spec.ts:30`, `e2e/backoffice.spec.ts:73,79`, `e2e/map.spec.ts:53`.

**Interfaces:**
- Consumes: `ChoiceGroup` y `.za-card` / `.za-pill`.
- Nombres:
  - tipo de aviso: `name="tipo"`, `legend="Tipo de problema"`;
  - perfil en cuenta: `name="perfil-guardado"`, `legend="Perfil"`.

- [ ] **Step 1: Pruebas (fallan)**:
  - `new-report.page.spec.ts`: el helper `set('#tipo', 'otro')` pasa a `click()` en `#tipo-otro`. Nuevo test `'el tipo se elige con radios y conserva el emoticono'`.
  - `mobility-settings.spec.ts`: los cuatro usos de `#perfil-guardado` pasan a `input[name="perfil-guardado"]:checked` o `click()` en `#perfil-guardado-baja-vision`.
    - El formulario reactivo se sincroniza con `[value]="form.value.profile"` y `(valueChange)="form.controls.profile.setValue($event); onProfileChange()"`.
  - `my-reports.spec.ts`: `'cada estado usa su píldora'`: pendiente `--neutro`, aceptado `--ebro`, resuelto `--verde`, revisar `--oro`.
  - En e2e:
    - `selectOption('obras')` pasa a `getByRole('radio', { name: /Obras/ }).check()`;
    - los `option` de backoffice pasan a `getByRole('radio', { name: new RegExp(typeName) })`;
    - en `map.spec.ts:53`, `getByLabel('Perfil', { exact: true }).selectOption` pasa al radio «Carrito».
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Formularios dentro de `.za-card` con padding 24 px y un ancho máximo de 720 px.
  - Las secciones de Mi cuenta en tarjetas separadas.
  - Estados como píldoras.
  - Estado vacío de «Mis avisos»: texto más enlace «Avisar de un problema».
- [ ] **Step 4: Unitarias, lint y e2e en verde.**
- [ ] **Step 5: Commit** — `feat(ui): avisar y mi cuenta con opciones, tarjetas y estados`

---

### Task 7: Login, registro y 404

**Files:**
- Modify: `features/auth/login/login.page.html`, `features/auth/register/register.page.html`, `features/not-found/not-found.page.ts`.

- [ ] **Step 1: Pruebas (fallan)**:
  - `login.page.spec.ts`: `'el formulario va en una .za-card de ancho máximo y con el logotipo aria-hidden'`;
  - igual en register;
  - `not-found`: `'ofrece un enlace "Volver al mapa"'`, si no existe ya.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Tarjeta centrada de 440 px como máximo y el logotipo encima.
  - Logotipo: `app-logo` de la tarea 2, con `size` 48.
- [ ] **Step 4: Unitarias y e2e en verde.**
- [ ] **Step 5: Commit** — `feat(ui): login, registro y 404 con el nuevo estilo`

---

### Task 8: Back-Office con menú lateral

**Files:**
- Create: `features/admin/admin-shell/admin-shell.ts` (+ spec).
- Modify:
  - `features/admin/admin.routes.ts`: una ruta `''` con `component: AdminShell` y las cinco actuales como `children`, con los mismos `path` y `title`;
  - `admin-nav/admin-nav.ts`: modo vertical en escritorio y horizontal con scroll en móvil;
  - quitar `<app-admin-nav>` de las cinco páginas (`dashboard.page.ts` y las cuatro `.page.html`).
- Modify: `dashboard.page.ts` y las tablas de las cuatro páginas (solo clases y estilos).

**Interfaces:**
- Produces: `AdminShell` con `<div class="za-admin">`, que contiene `<app-admin-nav class="za-admin__nav">` y `<div class="za-admin__content"><router-outlet/></div>`.

- [ ] **Step 1: Pruebas (fallan)**:
  - `admin-shell.spec.ts`: `'pinta la navegación de administración una sola vez y el contenido de la ruta hija'`; comprueba `nav[aria-label="Administración"]` con longitud 1.
  - Las specs de páginas admin que buscaban la nav dentro de la página pasan a comprobar que **no** la contienen.
- [ ] **Step 2: Ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Escritorio: rejilla `240px 1fr`. La nav es blanca, con el enlace activo marcado por una barra ebro de 4 px a la izquierda y `aria-current`.
  - Panel: cifras en `.za-card` con el número a 2,5 rem.
  - Tablas:
    - `thead` con fondo cierzo;
    - filas de 52 px de alto como mínimo;
    - estados y «Bloqueado», «Administrador» o «Inactivo» como `.za-pill`.
  - Diálogos: radio 18 px y `::backdrop` `rgba(29,36,51,.5)`.
- [ ] **Step 4: Unitarias, lint y e2e en verde.** `backoffice.spec.ts` y axe de admin incluidos.
- [ ] **Step 5: Commit** — `feat(ui): Back-Office con menú lateral y tablas renovadas`

---

### Task 9: Verificación visual y cierre

**Files:**
- Modify: `README.md`: sección «Diseño» de 3 a 5 líneas con la paleta, la letra y el motivo.

- [ ] **Step 1:** Script temporal en el scratchpad (no se commitea) que hace capturas con Playwright a 1366×800 y 390×844, `deviceScaleFactor` 1, de:
  - mapa con ruta, usando los mocks de `map-fixtures.ts`;
  - login, avisar, mi cuenta, admin panel y admin usuarios.
  
  Revisarlas contra las maquetas y corregir lo que desentone.
- [ ] **Step 2:** Run:
  - `npx ng test --watch=false && npx ng lint && npm run e2e -- --trace off`;
  - `npx playwright test --repeat-each=3 --workers=4 --trace off`;
  - `npx ng build`.
  
  Expected: todo verde. El bundle inicial no crece más de 10 kB respecto a 767 kB, porque las fuentes van en archivos aparte.
- [ ] **Step 3:** Backend sin cambios: `cd backend && npm test` sigue en verde.
- [ ] **Step 4: Commit** — `docs: sección de diseño en el README`
