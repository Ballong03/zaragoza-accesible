CREATE TABLE "mobility_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"icon" text NOT NULL,
	"description" text NOT NULL,
	"settings" jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "mobility_profiles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "user_mobility" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_mobility" ADD CONSTRAINT "user_mobility_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_mobility" ADD CONSTRAINT "user_mobility_profile_id_mobility_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."mobility_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO "mobility_profiles" ("slug", "name", "icon", "description", "settings", "sort_order") VALUES
  ('silla-ruedas', 'Silla de ruedas', '♿', 'Sin escalones, bordillos rebajados y poca pendiente.', '{"orsProfile":"wheelchair","maxInclinePct":6,"maxKerbM":0.03}', 1),
  ('carrito', 'Carrito de bebé', '👶', 'Sin escalones y con bordillos bajos.', '{"orsProfile":"wheelchair","maxInclinePct":8,"maxKerbM":0.06}', 2),
  ('persona-mayor', 'Persona mayor', '🧓', 'Sin escalones, poca pendiente y recorridos cortos.', '{"orsProfile":"wheelchair","maxInclinePct":6,"maxKerbM":0.06,"preference":"shortest"}', 3),
  ('muletas-andador', 'Muletas o andador', '🩼', 'Sin escalones, superficies lisas y poca pendiente.', '{"orsProfile":"wheelchair","maxInclinePct":6,"maxKerbM":0.03}', 4),
  ('baja-vision', 'Ceguera o baja visión', '🦯', 'Ruta a pie con instrucciones claras para lector de pantalla.', '{"orsProfile":"foot-walking"}', 5)
ON CONFLICT ("slug") DO NOTHING;
