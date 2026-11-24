CREATE TYPE "public"."report_status" AS ENUM('pendiente', 'aceptado', 'resuelto');--> statement-breakpoint
CREATE TABLE "report_types" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"icon" text NOT NULL,
	"blocks_path" boolean DEFAULT false NOT NULL,
	"radius_m" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "report_types_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"type_id" integer NOT NULL,
	"location" geometry(point) NOT NULL,
	"description" text NOT NULL,
	"photo_path" text,
	"status" "report_status" DEFAULT 'pendiente' NOT NULL,
	"expected_end_date" date,
	"accepted_by" uuid,
	"accepted_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_type_id_report_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."report_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reports_location_gix" ON "reports" USING gist ("location");--> statement-breakpoint
CREATE INDEX "reports_status_idx" ON "reports" USING btree ("status");--> statement-breakpoint
INSERT INTO "report_types" ("slug", "name", "icon", "blocks_path", "radius_m", "sort_order") VALUES
  ('obras', 'Obras', '🚧', true, 25, 1),
  ('ascensor-averiado', 'Ascensor averiado', '🛗', true, 15, 2),
  ('acera-cortada', 'Acera cortada u obstáculo', '⛔', true, 20, 3),
  ('rampa-danada', 'Rampa dañada', '♿', true, 10, 4),
  ('bordillo-sin-rebajar', 'Bordillo sin rebajar', '⚠️', true, 10, 5),
  ('semaforo-sonoro', 'Semáforo sonoro averiado', '🔇', false, 0, 6),
  ('otro', 'Otro problema', 'ℹ️', false, 0, 7)
ON CONFLICT ("slug") DO NOTHING;
