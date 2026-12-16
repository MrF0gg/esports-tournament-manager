ALTER TABLE "player" ADD COLUMN "status" varchar(10) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "player" ADD CONSTRAINT "players_status_valid" CHECK ("player"."status" IN ('active','deleted'));--> statement-breakpoint
-- no leaving or removing a member while the team is busy, except when the player deletes their account
-- (sp_delete_account marks that player for its own transaction only, as a ban drops a player at any time)
CREATE OR REPLACE FUNCTION trg_member_cannot_leave() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.deleting_account', true) = OLD.username THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'accepted' AND (NEW.team_name IS DISTINCT FROM OLD.team_name OR NEW.status IS DISTINCT FROM 'accepted')
     -- a renamed team is not a departure
     AND EXISTS (SELECT 1 FROM team WHERE team_name = OLD.team_name)
     AND (EXISTS (SELECT 1 FROM teams_in_tournament WHERE team_name = OLD.team_name AND status = 'approved'
                     AND tournament_unfinished(tournament_id))
          OR alliance_is_busy((SELECT alliance_name FROM team WHERE team_name = OLD.team_name AND alliance_status = 'accepted'))) THEN
    RAISE EXCEPTION 'Team % is in an unfinished tournament; its members cannot leave yet', OLD.team_name;
  END IF;
  RETURN NEW;
END $$;
