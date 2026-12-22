-- Ritmo medio de cada perfil (km/h): el tiempo de la ruta pasa a ser distancia ÷ velocidad.
-- Solo se rellena si el perfil aún no tiene velocidad (no pisa lo que haya cambiado un administrador).
UPDATE "mobility_profiles" SET "settings" = "settings" || jsonb_build_object('speedKmh', v.speed)
FROM (VALUES
  ('silla-ruedas', 3.5),
  ('carrito', 4.0),
  ('persona-mayor', 3.0),
  ('muletas-andador', 2.5),
  ('baja-vision', 3.5)
) AS v(slug, speed)
WHERE "mobility_profiles"."slug" = v.slug AND NOT ("mobility_profiles"."settings" ? 'speedKmh');
