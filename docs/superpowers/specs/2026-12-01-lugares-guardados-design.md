# Lugares guardados — Diseño (fase 7, parte 1)

Fecha: 2026-12-01 · Estaba en el diseño principal (§7, «Lugares guardados», como contenido para registrados) y no se había hecho.

## Por qué

- Quien va a menudo a los mismos sitios («Casa», «Centro de salud», «Trabajo») no debería tener que escribir la dirección cada vez.
- Es más importante para quien escribe con dificultad o usa lector de pantalla.

## Decisión de Diego

- **Se guardan y se gestionan solo desde «Mi cuenta»** (opción A).
- En el formulario de ruta **se eligen**, pero no se guardan desde allí.

## Diseño

### Datos

Tabla nueva `saved_places`:

| Columna | Tipo |
|---|---|
| `id` | serial |
| `user_id` | FK `users`, `ON DELETE CASCADE` |
| `name` | text, de 1 a 40 caracteres tras recortar |
| `label` | la dirección, text ≤ 200 |
| `lon`, `lat` | double precision |
| `created_at` | timestamp |

- Nombre único por usuario, sin distinguir mayúsculas: índice único `(user_id, lower(name))`.
- **Máximo 10 lugares por usuario.**

### API

Todas las rutas requieren sesión. Una persona bloqueada recibe 403, como en el resto de la API.

- **`GET /api/me/places`** → `{ places: [{ id, name, label, lon, lat }] }`, ordenados por nombre.
- **`POST /api/me/places`**
  - cuerpo `{ name, place: { lon, lat, label } }`;
  - responde 201 con el lugar.
- **`PATCH /api/me/places/:id`**
  - cuerpo `{ name?, place? }`;
  - responde 200.
- **`DELETE /api/me/places/:id`** → 204.

**Errores:**

| Caso | Respuesta |
|---|---|
| Nombre vacío o de más de 40 caracteres | 400 con el mensaje de validación |
| Punto fuera de Zaragoza | 400 «El lugar debe estar en Zaragoza.» (se usa `isInZaragoza`) |
| Nombre repetido | 409 «Ya tienes un lugar con ese nombre.» |
| Ya tiene 10 lugares | 409 «Solo puedes guardar 10 lugares. Borra alguno para añadir otro.» |
| `id` que no existe o es de otra persona | 404 «Lugar no encontrado.», sin revelar si existe |

### «Mi cuenta» → sección «Mis lugares»

- **Tarjeta** `za-card` con un `h2` «Mis lugares», entre el perfil de movilidad y «Mis avisos».
- **Lista:** nombre en negrita, la dirección debajo y, por cada lugar, los botones «Editar» y «Borrar».
  - «Borrar» pide confirmación con el diálogo de confirmación que ya usa el Back-Office.
- **Añadir:**
  - campo «Nombre» (por ejemplo, «Casa»);
  - el buscador de lugares de siempre, «Dirección»;
  - botón «Guardar lugar», con su círculo de carga.
  - Al guardar, se anuncia «Lugar guardado.» en `role="status"` y se vacía el formulario.
- **Editar:** el mismo formulario, relleno, con «Guardar cambios» y «Cancelar».
- **Vacío:** «Todavía no tienes lugares guardados. Guarda los sitios a los que vas a menudo para elegirlos rápido como origen o destino.»
- **Con 10 lugares:** el formulario de añadir se sustituye por el texto «Has llegado al máximo de 10 lugares.»
- **Mientras carga:** el esqueleto.

### Formulario de ruta (solo con sesión)

- **Al enfocar Origen o Destino con el campo vacío,** se abre la lista con tus lugares bajo el título «Tus lugares».
- **Al escribir,** los lugares cuyo nombre contiene el texto, sin distinguir mayúsculas ni acentos, salen primero en la lista y después van las sugerencias del buscador.
- **Cada lugar guardado** se ve como «Casa — Calle Alfonso I, 10», con un icono SVG de marcador (no emoticono).
- **Al elegirlo,** el campo muestra «Casa — Calle Alfonso I, 10». La ruta usa sus coordenadas.
- **Sin sesión, o si falla la carga de lugares,** todo sigue como ahora.
- La lista sigue siendo el mismo `listbox` accesible, con las mismas flechas y la misma tecla Escape.

## Decisiones de Claude (revisables)

- Máximo 10 lugares y nombre de hasta 40 caracteres.
- Al elegir un lugar, el campo muestra «Nombre — dirección».
- Los lugares salen al enfocar el campo vacío y también al buscar por su nombre.
- La sección va entre el perfil de movilidad y «Mis avisos».

## Lo que queda al constructor

- Los nombres internos.
- El orden exacto de los bloques dentro de la tarjeta.
- El icono del marcador.
