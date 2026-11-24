CREATE TYPE "public"."ai_status" AS ENUM('pendiente', 'hecho', 'error');--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "ai_status" "ai_status";--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "ai_analysis" jsonb;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "ai_analyzed_at" timestamp with time zone;