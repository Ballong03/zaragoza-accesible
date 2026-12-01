# Enlace de acceso para el evaluador — Diseño (cambio pequeño)

Fecha: 2026-12-01. Pedido por Diego: «crear esa cuenta para el corregidor y darle acceso desde una URL». Opción A aprobada.

## Qué hace

- El enlace `https://zaragoza-a-paso.vercel.app/acceso-evaluador#clave=<clave>` inicia sesión con una cuenta de administrador para el evaluador y lleva a `/admin`.
- La clave solo se guarda en Render, en `EVALUATOR_ACCESS_KEY`.

## Servidor

### Variables

| Variable | Valor |
|---|---|
| `EVALUATOR_ACCESS_KEY` | Opcional, de 32 caracteres o más. Sin ella, la función no existe y responde 404. |
| `EVALUATOR_ACCESS_UNTIL` | Fecha `AAAA-MM-DD`, obligatoria si hay clave. El enlace vale hasta el final de ese día, hora de Madrid. |
| `EVALUATOR_EMAIL` | Por defecto `evaluador@zaragoza-a-paso.invalid`: un dominio reservado que nadie puede tener, así que tampoco se puede usar con Google. |

### `POST /api/auth/evaluator { key }`

- Usa el mismo limitador que login y registro.
- La clave se compara en tiempo constante.

| Caso | Respuesta |
|---|---|
| Sin configurar | 404 |
| Clave incorrecta | 401 «Enlace de acceso no válido.» |
| Caducado | 410 «Este enlace de acceso ha caducado.» |
| Correcto | `{ token, user }` |

Cuando la clave es correcta:
- **Si la cuenta no existe, se crea:**
  - nombre «Evaluación», rol `admin`;
  - una contraseña aleatoria que nadie conoce, porque la base de datos exige contraseña o Google.
- **Si existe y está bloqueada:** 403, como en el login normal.
- **Si un administrador le quitó el rol:** se respeta y entra como usuario normal. El enlace no restaura el rol.
- **La sesión** caduca a los 7 días o en la fecha límite, lo que llegue antes.

## Web

- **Ruta** `/acceso-evaluador`, con el título «Acceso para la evaluación».
- **Al abrirla:**
  - quita la clave de la barra de direcciones (`replaceUrl`);
  - llama al servidor;
  - si va bien, va a `/admin`.
- **Mientras espera:** «Entrando…», con el círculo de carga.
- **Si falla:** el mensaje en `role="alert"` y un enlace a «Iniciar sesión».

## Seguridad (tras la revisión)

- El email de la cuenta de evaluación queda **reservado**: el registro y «Continuar con Google» responden 409 «Ese email no está disponible.». Solo el enlace crea esa cuenta.
- La clave va **tras `#`**: el navegador no la envía a ningún servidor, así que no aparece en los registros de Vercel ni en el Referer.
- Una fecha imposible en `EVALUATOR_ACCESS_UNTIL` (por ejemplo, 2027-02-30) impide arrancar, para no alargar el acceso por error.
- Borrar `EVALUATOR_ACCESS_KEY` desactiva el enlace, pero no cierra las sesiones ya abiertas, que duran hasta su caducidad. Para cortar el acceso al momento hay que **bloquear la cuenta** en el Back-Office.
- La clave se genera con el botón «Generate» de Render o con `openssl rand -base64 32`.

## Seguridad (diseño inicial)

- El enlace equivale a una contraseña de administrador. Va **solo en el PDF de entrega**, nunca en el README ni en el repositorio.
- Se desactiva borrando `EVALUATOR_ACCESS_KEY` en Render o cuando pasa la fecha.
- La clave no aparece en la URL de la API, porque va en el cuerpo del POST. Sí aparece en la URL de la web al abrir el enlace, que se limpia enseguida.

## Decisiones de Claude

- Los nombres de las variables y el email por defecto.
- La sesión limitada a la fecha.
- Si le quitan el rol, se respeta.
- 404 cuando la función no está configurada.
