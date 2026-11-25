CREATE TABLE "official_features" (
	"id" serial PRIMARY KEY NOT NULL,
	"layer_slug" text NOT NULL,
	"source_id" text NOT NULL,
	"location" geometry(point) NOT NULL,
	"line" jsonb,
	"title" text NOT NULL,
	"address" text,
	"properties" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "official_layers" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"source_url" text NOT NULL,
	"synced_at" timestamp with time zone,
	"source_updated_at" timestamp with time zone,
	"last_error" text,
	"last_error_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "official_features" ADD CONSTRAINT "official_features_layer_slug_official_layers_slug_fk" FOREIGN KEY ("layer_slug") REFERENCES "public"."official_layers"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "official_features_layer_source_uq" ON "official_features" USING btree ("layer_slug","source_id");--> statement-breakpoint
CREATE INDEX "official_features_layer_idx" ON "official_features" USING btree ("layer_slug");--> statement-breakpoint
INSERT INTO "official_layers" ("slug", "name", "source_url") VALUES
  ('obras', 'Obras y cortes', 'https://www.zaragoza.es/sede/servicio/via-publica/incidencia.json'),
  ('aparcamiento-pmr', 'Aparcamiento PMR', 'https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/equipamiento/aparcamiento-personas-discapacidad.json'),
  ('aseos', 'Aseos públicos', 'https://www.zaragoza.es/sede/servicio/equipamiento/category/1040.json')
ON CONFLICT ("slug") DO NOTHING;
