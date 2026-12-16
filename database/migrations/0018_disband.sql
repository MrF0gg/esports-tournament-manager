ALTER TABLE "dispute" DROP CONSTRAINT "dispute_leader_name_leader_username_fk";
--> statement-breakpoint
ALTER TABLE "alliance" ALTER COLUMN "leading_team" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "alliance" ADD COLUMN "status" varchar(10) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "dispute" ADD COLUMN "team_name" varchar(100);--> statement-breakpoint
-- existing disputes belong to the team their filer leads now (disputes followed the leader role until now)
UPDATE "dispute" d SET "team_name" = l."team_name" FROM "leader" l WHERE l."username" = d."leader_name";--> statement-breakpoint
ALTER TABLE "dispute" ALTER COLUMN "team_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "team" ADD COLUMN "status" varchar(10) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_leader_name_player_username_fk" FOREIGN KEY ("leader_name") REFERENCES "public"."player"("username") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_team_name_team_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliance" ADD CONSTRAINT "alliances_status_valid" CHECK ("alliance"."status" IN ('active','disbanded'));--> statement-breakpoint
ALTER TABLE "alliance" ADD CONSTRAINT "alliances_leading_team_when_active" CHECK (("alliance"."status" = 'active') = ("alliance"."leading_team" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "teams_status_valid" CHECK ("team"."status" IN ('active','disbanded'));--> statement-breakpoint
-- total participation, checked at commit: a disbanded team has no leader (or players)
CREATE OR REPLACE FUNCTION trg_total_participation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM users u WHERE NOT EXISTS (SELECT 1 FROM admin a WHERE a.username = u.username)
               AND NOT EXISTS (SELECT 1 FROM organizer o WHERE o.username = u.username)
               AND NOT EXISTS (SELECT 1 FROM player p WHERE p.username = u.username)) THEN
    RAISE EXCEPTION 'Every user needs a role';
  END IF;
  IF EXISTS (SELECT 1 FROM player p WHERE NOT EXISTS (SELECT 1 FROM member m WHERE m.username = p.username)
               AND NOT EXISTS (SELECT 1 FROM leader l WHERE l.username = p.username)) THEN
    RAISE EXCEPTION 'Every player is either a member or a leader';
  END IF;
  IF EXISTS (SELECT 1 FROM team t WHERE t.status = 'active'
               AND NOT EXISTS (SELECT 1 FROM leader l WHERE l.team_name = t.team_name)) THEN
    RAISE EXCEPTION 'Every team needs a leader';
  END IF;
  IF EXISTS (SELECT 1 FROM tournament t
              WHERE NOT EXISTS (SELECT 1 FROM team_tournament a WHERE a.tournament_id = t.tournament_id)
                AND NOT EXISTS (SELECT 1 FROM alliance_tournament b WHERE b.tournament_id = t.tournament_id)) THEN
    RAISE EXCEPTION 'Every tournament is either a team or an alliance tournament';
  END IF;
  RETURN NULL;
END $$;
