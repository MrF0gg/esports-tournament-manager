ALTER TABLE "tournament" ADD COLUMN "has_prerequisites" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- tournaments that already have qualifiers take participants through them
UPDATE "tournament" SET "has_prerequisites" = true
 WHERE "tournament_id" IN (SELECT "main_tournament" FROM "tournament_prerequisites");
