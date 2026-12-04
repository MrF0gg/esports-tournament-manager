ALTER TABLE "team" ADD COLUMN "alliance_status" varchar(20);--> statement-breakpoint
-- teams already in an alliance were never pending
UPDATE "team" SET "alliance_status" = 'accepted' WHERE "alliance_name" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "teams_alliance_status_valid" CHECK ("team"."alliance_status" IN ('pending','accepted'));--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "teams_alliance_status_together" CHECK (("team"."alliance_name" IS NULL) = ("team"."alliance_status" IS NULL));--> statement-breakpoint

-- deleting an alliance clears alliance_name (ON DELETE SET NULL); clear the status with it
CREATE OR REPLACE FUNCTION trg_clear_alliance_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.alliance_name IS NULL THEN
    NEW.alliance_status := NULL;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER team_clear_alliance_status BEFORE UPDATE OF alliance_name ON team
  FOR EACH ROW EXECUTE FUNCTION trg_clear_alliance_status();
--> statement-breakpoint

-- the leading team must be an accepted team of its alliance
CREATE OR REPLACE FUNCTION trg_leading_team_in_alliance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM alliance a JOIN team t ON t.team_name = a.leading_team
              WHERE t.alliance_name IS DISTINCT FROM a.alliance_name OR t.alliance_status IS DISTINCT FROM 'accepted') THEN
    RAISE EXCEPTION 'The leading team of an alliance must belong to that alliance';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint

-- pending requests do not count towards alliance size
CREATE OR REPLACE VIEW rpt_m4_alliance_size_stats AS
SELECT count(*) AS alliances, min(n) AS min_teams, max(n) AS max_teams, round(avg(n), 2) AS avg_teams
FROM (SELECT alliance_name, count(*) AS n FROM team WHERE alliance_status = 'accepted' GROUP BY alliance_name) s;
