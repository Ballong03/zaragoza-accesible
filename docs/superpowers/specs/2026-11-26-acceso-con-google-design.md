# Acceso con Google — Diseño

Fecha: 2026-11-26 · Pedido por Diego. Amplía la gestión de usuarios del diseño principal (§7.5).

## Por qué

Que cualquiera pueda **crear su cuenta con su cuenta de Google**, sin inventar una contraseña, y **entrar después con Google** con esa misma cuenta. Así es más rápido y cómodo, sobre todo para quien escribe con dificultad.

## Decisiones de Diego

1. Botón de Google para registrarse y para iniciar sesión.
2. **Si ya existe una cuenta con email y contraseña con el mismo email, se unen.** La persona entra en su cuenta de siempre, con sus avisos y su perfil.
3. **Al unir, se borra la contraseña que tenía la cuenta.** Desde entonces se entra con Google. La app nunca ha comprobado los emails de las cuentas con contraseña: alguien podría haber registrado el email de otra persona con una contraseña suya, y así se corta esa trampa. Elegido por Diego frente a mantener la contraseña o pedirla antes de unir.

## Objetivos

- **Botón oficial «Continuar con Google»** en «Iniciar sesión» y en «Crear cuenta», bajo el formulario y separado por «o».
  - El mismo botón crea la cuenta si no existe y, si ya existe, entra en ella.
- **Sesión igual que hoy:** el servidor comprueba con Google que el inicio de sesión es auténtico y devuelve la misma sesión (JWT de 7 días). Todo lo demás funciona igual: avisos, perfil, bloqueo y roles.
- **«Mi cuenta» dice cómo se entra:** «Email y contraseña» o «Google». Tras unir, solo queda Google (decisión 3).

## No objetivos

- Otros proveedores (Apple, Facebook…).
- Desvincular la cuenta de Google o poner contraseña a una cuenta creada o unida con Google. Queda como posible mejora: hoy, quien tenía contraseña y une su cuenta entra solo con Google.
- Guardar la foto u otros datos de Google.
- Pedir permisos de Google más allá de identificarse (solo `openid email profile`).

## Anti-objetivos

- **Aceptar un token de Google sin verificarlo,** o emitido para otra aplicación. Se comprueban la firma, la audiencia (nuestro identificador de cliente), el emisor y la caducidad.
- **Unir cuentas con un email que Google no ha verificado** (`email_verified` falso). Sería una puerta para quedarse con cuentas ajenas.
- **Que una cuenta bloqueada entre por Google.**
- **Que la falta de configuración rompa algo:** sin identificador de cliente, el botón no aparece y todo lo demás funciona.
- **Guardar más datos personales de los necesarios.**

## Enfoques considerados

- **Botón de Google Identity Services y verificación del token en nuestro servidor (elegido):**
  - la web muestra el botón oficial de Google, recibe un token firmado (ID token) y lo envía al servidor;
  - el servidor lo verifica con la librería oficial `google-auth-library` y da nuestra sesión de siempre;
  - no necesita secreto de cliente ni páginas de retorno, y encaja con el login que ya existe.
- **Flujo OAuth con redirección en el servidor:** necesita un secreto de cliente y una ruta de vuelta, y la sesión tendría que llegar a la web por la URL. Es más complejo y no aporta nada aquí.
- **Cambiar a un servicio de autenticación externo** (Supabase Auth o Firebase): obligaría a rehacer todo el sistema de usuarios. Es desproporcionado.

## Diseño

### Datos (migración)

- `users.password_hash` pasa a ser **nulo permitido**.
- Columna nueva `users.google_sub` (texto, único, nulo permitido): el identificador fijo de la cuenta de Google. Las cuentas se buscan por él y no por el email, que puede cambiar en Google.
- Restricción: una cuenta tiene `password_hash`, `google_sub` o los dos.

### Servidor

**Configuración:** `GOOGLE_CLIENT_ID` (opcional). En Render y en la web es el mismo valor, que no es secreto.

**Interfaz `GoogleVerifier`**, que se puede sustituir en las pruebas:

```ts
verify(credential: string): Promise<{ sub: string; email: string; emailVerified: boolean; name: string | null }>
```

La implementación real usa `OAuth2Client.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_ID })`.

**`POST /api/auth/google` `{ credential }`.** Usa el mismo limitador que login y registro.

1. Sin `GOOGLE_CLIENT_ID` → 503 «El acceso con Google no está disponible ahora.».
2. Token inválido, caducado o de otra aplicación → 401 «No se ha podido verificar tu cuenta de Google.».
3. `emailVerified` falso → 401 «Tu cuenta de Google no tiene el email verificado.».
4. Se busca primero **por `google_sub`**, luego **por email** (normalizado a minúsculas y sin espacios):
   - si encuentra la cuenta por email, **se une**: se guarda su `google_sub` y se pone `password_hash = NULL` en la misma actualización (decisiones 2 y 3);
   - si la cuenta encontrada por email ya está unida a **otra** cuenta de Google (otro `google_sub`), se responde 409 «Este email ya está unido a otra cuenta de Google.» y no se cambia nada (decisión de Claude);
   - si no hay ninguna, **se crea** con:
     - rol `user`;
     - nombre: el de Google, recortado a 80 caracteres, o la parte del email antes de la @;
     - sin contraseña.
5. Cuenta bloqueada → 403, con el mismo texto que el login con contraseña.
   - Si se entra por `google_sub` y el email de Google ha cambiado, **no se actualiza** el email guardado (decisión de Claude). Evita choques con el email de otra cuenta; el usuario sigue entrando por su `sub`.
6. Respuesta igual que `POST /api/auth/login`: `{ token, user }`. Código 201 si la cuenta se ha creado y 200 si ya existía.

**Login con contraseña de una cuenta creada solo con Google:** responde el mismo 401 genérico de credenciales incorrectas. No se revela cómo se registró nadie.

**`GET /api/auth/me`:** el usuario público añade `loginMethods: ('password' | 'google')[]`.

**Seguridad:**
- Solo se guarda el `sub` de Google y el email. El token nunca se guarda ni aparece en los registros.
- Dos peticiones a la vez para crear la misma cuenta: la restricción única de email y `google_sub` lo impide. Si falla la inserción por duplicado, se repite la búsqueda.

### Web

**Configuración:** `environment.googleClientId`. En desarrollo va vacío y el botón no sale.

**Componente `app-google-button`:**
- carga el script `https://accounts.google.com/gsi/client` solo en las páginas de login y registro, y una sola vez;
- pinta el botón oficial con `google.accounts.id.renderButton`: `text: 'continue_with'`, `locale: 'es'`, `theme: 'outline'`, `size: 'large'` y ancho del formulario;
- al recibir el `credential`, llama a `AuthService.loginWithGoogle(credential)`, que guarda la sesión como el login normal y navega al `returnUrl`;
- muestra en `role="alert"` los errores del servidor y «No se ha podido cargar el botón de Google.» si el script no carga.

**Páginas:**
- en login y registro, debajo del formulario: separador «o» y el botón;
- en el registro, el texto «Al continuar con Google se crea tu cuenta con tu nombre y tu email de Google».

**«Mi cuenta»:** línea «Inicias sesión con: …», según `loginMethods`.

**CSP** (`frontend/vercel.json`): se añade `https://accounts.google.com` a `script-src`, `frame-src`, `connect-src` y `style-src`, como exige Google Identity Services.

### Pasos de Diego (consola de Google)

1. En **Google Cloud Console**, crear un proyecto «Zaragoza a Paso».
2. Configurar la **pantalla de consentimiento OAuth**:
   - tipo **Externo**;
   - nombre «Zaragoza a Paso», con su email de soporte;
   - **publicarla** (en modo «Prueba» solo entrarían los usuarios de prueba). Para `openid email profile`, Google no pide verificación.
3. En **Credenciales**, crear un **ID de cliente de OAuth**:
   - tipo **Aplicación web**;
   - **orígenes de JavaScript autorizados**: `https://zaragoza-a-paso.vercel.app`, `https://zaragoza-accesible.vercel.app` y `http://localhost:4200`.
4. Pasar el **ID de cliente** (`….apps.googleusercontent.com`). No es secreto: puede ir en el chat y en el código.
5. Añadirlo en Render como `GOOGLE_CLIENT_ID`.

### Pruebas

**Servidor**, con un `GoogleVerifier` falso:
- crear cuenta;
- entrar con `sub` existente;
- unir por email: la contraseña se borra y ya no sirve para entrar;
- email ya unido a otra cuenta de Google → 409;
- email no verificado;
- token inválido;
- bloqueada;
- sin configuración;
- login con contraseña de una cuenta solo de Google;
- `loginMethods`.

**Web:**
- el componente con un `google` simulado: pinta el botón y, al recibir un credential, inicia sesión y navega;
- sin `googleClientId` no aparece;
- e2e de login y registro: con un `google` simulado inyectado en la página y el endpoint simulado, se entra y se llega a «Mi cuenta»;
- axe.

**Prueba manual real** con la cuenta de Diego, tras desplegar.

## Decisiones de Claude (revisables)

- Google Identity Services con verificación en el servidor (sin secreto de cliente).
- Mismo botón para registrarse y para entrar.
- Búsqueda por `google_sub` antes que por email.
- No guardar la foto.
- Se exige `email_verified` para unir y para crear.
- Mensajes de error.
- «Mi cuenta» muestra los métodos de acceso.

## Lo que queda al constructor

- Nombres internos y el estilo del separador «o».
- Cómo cargar el script una sola vez.
- Los detalles de tipado de `google.accounts.id`.
