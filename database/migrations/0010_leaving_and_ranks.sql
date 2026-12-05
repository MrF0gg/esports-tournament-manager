-- A team is busy while it (or its alliance) is approved in a tournament that is not finished.
-- Finished = its prizes are distributed, or it has no prizes and its end date has passed.
CREATE OR REPLACE FUNCTION tournament_unfinished(p_tournament int) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM prizes_in_tournament WHERE tournament_id = p_tournament AND status <> 'distributed')
      OR (NOT EXISTS (SELECT 1 FROM prizes_in_tournament WHERE tournament_id = p_tournament)
          AND (SELECT end_date FROM tournament WHERE tournament_id = p_tournament) >= current_date)
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION alliance_is_busy(p_alliance varchar) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM alliances_in_tournament
                  WHERE alliance_name = p_alliance AND status = 'approved' AND tournament_unfinished(tournament_id))
$$;
--> statement-breakpoint

-- no leaving or removing a member while the team is busy
CREATE OR REPLACE FUNCTION trg_member_cannot_leave() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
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
--> statement-breakpoint
CREATE TRIGGER member_cannot_leave BEFORE UPDATE OF team_name, status ON member
  FOR EACH ROW EXECUTE FUNCTION trg_member_cannot_leave();
--> statement-breakpoint

-- same for a team leaving its alliance
CREATE OR REPLACE FUNCTION trg_team_cannot_leave_alliance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.alliance_status = 'accepted' AND (NEW.alliance_name IS DISTINCT FROM OLD.alliance_name
       OR NEW.alliance_status IS DISTINCT FROM 'accepted')
     AND EXISTS (SELECT 1 FROM alliance WHERE alliance_name = OLD.alliance_name)
     AND alliance_is_busy(OLD.alliance_name) THEN
    RAISE EXCEPTION 'Alliance % is in an unfinished tournament; its teams cannot leave yet', OLD.alliance_name;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER team_cannot_leave_alliance BEFORE UPDATE OF alliance_name, alliance_status ON team
  FOR EACH ROW EXECUTE FUNCTION trg_team_cannot_leave_alliance();
--> statement-breakpoint

-- changing the rank tiers recalculates everyone's rank
CREATE OR REPLACE FUNCTION trg_recalculate_ranks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE player SET points = points;
  UPDATE team SET points = points;
  UPDATE alliance SET points = points;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER rank_tiers_changed AFTER INSERT OR UPDATE OF required_points ON rank
  FOR EACH STATEMENT EXECUTE FUNCTION trg_recalculate_ranks();
