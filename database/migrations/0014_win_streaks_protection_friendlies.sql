CREATE TABLE "friendly_match" (
	"friendly_id" serial PRIMARY KEY NOT NULL,
	"host_team" varchar(100) NOT NULL,
	"guest_team" varchar(100) NOT NULL,
	"game" varchar(100) NOT NULL,
	"scheduled_time" timestamp NOT NULL,
	"venue_id" integer,
	"status" varchar(20) DEFAULT 'invited' NOT NULL,
	"winner" varchar(100),
	"result_status" varchar(20),
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "friendly_distinct" CHECK ("friendly_match"."host_team" <> "friendly_match"."guest_team"),
	CONSTRAINT "friendly_status_valid" CHECK ("friendly_match"."status" IN ('invited','accepted','declined','cancelled')),
	CONSTRAINT "friendly_result_status_valid" CHECK ("friendly_match"."result_status" IS NULL OR "friendly_match"."result_status" IN ('proposed','confirmed')),
	CONSTRAINT "friendly_winner_valid" CHECK ("friendly_match"."winner" IS NULL OR "friendly_match"."winner" IN ("friendly_match"."host_team", "friendly_match"."guest_team")),
	CONSTRAINT "friendly_result_together" CHECK (("friendly_match"."winner" IS NULL) = ("friendly_match"."result_status" IS NULL)),
	CONSTRAINT "friendly_result_when_accepted" CHECK ("friendly_match"."winner" IS NULL OR "friendly_match"."status" = 'accepted')
);
--> statement-breakpoint
ALTER TABLE "alliances_in_tournament" ADD COLUMN "points_change" integer;--> statement-breakpoint
ALTER TABLE "alliances_in_tournament" ADD COLUMN "protection_earned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "alliances_in_tournament" ADD COLUMN "protection_used" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "alliance" ADD COLUMN "loss_protection" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "players_in_match" ADD COLUMN "won" boolean;--> statement-breakpoint
ALTER TABLE "players_in_match" ADD COLUMN "points_change" integer;--> statement-breakpoint
ALTER TABLE "teams_in_tournament" ADD COLUMN "points_change" integer;--> statement-breakpoint
ALTER TABLE "teams_in_tournament" ADD COLUMN "protection_earned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "teams_in_tournament" ADD COLUMN "protection_used" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "team" ADD COLUMN "loss_protection" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "friendly_match" ADD CONSTRAINT "friendly_match_host_team_team_team_name_fk" FOREIGN KEY ("host_team") REFERENCES "public"."team"("team_name") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "friendly_match" ADD CONSTRAINT "friendly_match_guest_team_team_team_name_fk" FOREIGN KEY ("guest_team") REFERENCES "public"."team"("team_name") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "friendly_match" ADD CONSTRAINT "friendly_match_game_game_game_name_fk" FOREIGN KEY ("game") REFERENCES "public"."game"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "friendly_match" ADD CONSTRAINT "friendly_match_venue_id_venue_venue_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venue"("venue_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "friendly_match" ADD CONSTRAINT "friendly_match_winner_team_team_name_fk" FOREIGN KEY ("winner") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliance" ADD CONSTRAINT "alliances_loss_protection_nonneg" CHECK ("alliance"."loss_protection" >= 0);--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "teams_loss_protection_nonneg" CHECK ("team"."loss_protection" >= 0);--> statement-breakpoint
-- Fills in what earlier results did not record, so win streaks and loss protection start from the real
-- history. Points already given are left as they are. Re-runnable: only empty values are filled.
--   * players_in_match.won / points_change: the player's current team won or lost (+25 / -15 then).
--   * loss protection: tournaments are replayed in order; a top-4 finish with 8+ places earns one, and a
--     losing placement afterwards uses one up (the points were already taken, so only the count changes).
CREATE OR REPLACE PROCEDURE sp_backfill_history()
LANGUAGE plpgsql AS $$
DECLARE
  r record;
BEGIN
  UPDATE players_in_match pm
     SET won = (x.team_name = tm.winner),
         points_change = CASE WHEN x.team_name = tm.winner THEN 25 ELSE -15 END
    FROM teams_in_match tm,
         (SELECT username, team_name FROM member WHERE status = 'accepted'
          UNION ALL SELECT username, team_name FROM leader) x
   WHERE tm.match_id = pm.match_id AND tm.winner IS NOT NULL AND pm.won IS NULL
     AND x.username = pm.username AND x.team_name IN (tm.team1, tm.team2);

  UPDATE team SET loss_protection = 0;
  UPDATE alliance SET loss_protection = 0;
  FOR r IN
    SELECT 'team' AS kind, x.team_name AS side, x.placement, t.number_of_stages, t.end_date, t.tournament_id
      FROM teams_in_tournament x JOIN tournament t USING (tournament_id)
     WHERE x.status = 'approved' AND x.placement IS NOT NULL
       AND EXISTS (SELECT 1 FROM prizes_in_tournament p WHERE p.tournament_id = t.tournament_id AND p.status = 'distributed')
    UNION ALL
    SELECT 'alliance', x.alliance_name, x.placement, t.number_of_stages, t.end_date, t.tournament_id
      FROM alliances_in_tournament x JOIN tournament t USING (tournament_id)
     WHERE x.status = 'approved' AND x.placement IS NOT NULL
       AND EXISTS (SELECT 1 FROM prizes_in_tournament p WHERE p.tournament_id = t.tournament_id AND p.status = 'distributed')
     ORDER BY end_date, tournament_id
  LOOP
    IF r.kind = 'team' THEN
      IF r.placement > 4 THEN
        UPDATE team SET loss_protection = loss_protection - 1 WHERE team_name = r.side AND loss_protection > 0;
      ELSIF r.number_of_stages >= 3 THEN
        UPDATE team SET loss_protection = loss_protection + 1 WHERE team_name = r.side;
        UPDATE teams_in_tournament SET protection_earned = true WHERE tournament_id = r.tournament_id AND team_name = r.side;
      END IF;
    ELSE
      IF r.placement > 4 THEN
        UPDATE alliance SET loss_protection = loss_protection - 1 WHERE alliance_name = r.side AND loss_protection > 0;
      ELSIF r.number_of_stages >= 3 THEN
        UPDATE alliance SET loss_protection = loss_protection + 1 WHERE alliance_name = r.side;
        UPDATE alliances_in_tournament SET protection_earned = true WHERE tournament_id = r.tournament_id AND alliance_name = r.side;
      END IF;
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
CALL sp_backfill_history();
