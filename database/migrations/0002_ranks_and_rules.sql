-- =====================================================================
-- RANK DATA and the design rules that a column or table constraint cannot express
-- =====================================================================

INSERT INTO rank (rank_id, rank_name, required_points) VALUES
  (1, 'Iron', 0),
  (2, 'Bronze', 100),
  (3, 'Silver', 300),
  (4, 'Gold', 600),
  (5, 'Platinum', 1000),
  (6, 'Emerald', 1500),
  (7, 'Diamond', 2100),
  (8, 'Master', 2800),
  (9, 'Grandmaster', 3500),
  (10, 'Challenger', 5000);
--> statement-breakpoint

-- Rank follows points (players, teams, alliances)
CREATE OR REPLACE FUNCTION trg_set_rank() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT rank_id INTO NEW.rank FROM rank
   WHERE required_points <= NEW.points ORDER BY required_points DESC LIMIT 1;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER player_rank BEFORE INSERT OR UPDATE OF points, rank ON player FOR EACH ROW EXECUTE FUNCTION trg_set_rank();
--> statement-breakpoint
CREATE TRIGGER team_rank BEFORE INSERT OR UPDATE OF points, rank ON team FOR EACH ROW EXECUTE FUNCTION trg_set_rank();
--> statement-breakpoint
CREATE TRIGGER alliance_rank BEFORE INSERT OR UPDATE OF points, rank ON alliance FOR EACH ROW EXECUTE FUNCTION trg_set_rank();
--> statement-breakpoint

-- Disjoint specializations: a key may exist in only one sibling table.
-- Arguments: key column, then the sibling tables.
CREATE OR REPLACE FUNCTION trg_disjoint() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sibling text;
  clash boolean;
BEGIN
  FOREACH sibling IN ARRAY TG_ARGV[1:] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE %I = ($1).%I)', sibling, TG_ARGV[0], TG_ARGV[0])
      INTO clash USING NEW;
    IF clash THEN
      RAISE EXCEPTION 'Disjoint specialization: this % is already in table %', TG_ARGV[0], sibling;
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER admin_disjoint BEFORE INSERT ON admin FOR EACH ROW EXECUTE FUNCTION trg_disjoint('username', 'organizer', 'player');
--> statement-breakpoint
CREATE TRIGGER organizer_disjoint BEFORE INSERT ON organizer FOR EACH ROW EXECUTE FUNCTION trg_disjoint('username', 'admin', 'player');
--> statement-breakpoint
CREATE TRIGGER player_disjoint BEFORE INSERT ON player FOR EACH ROW EXECUTE FUNCTION trg_disjoint('username', 'admin', 'organizer');
--> statement-breakpoint
CREATE TRIGGER member_disjoint BEFORE INSERT ON member FOR EACH ROW EXECUTE FUNCTION trg_disjoint('username', 'leader');
--> statement-breakpoint
CREATE TRIGGER leader_disjoint BEFORE INSERT ON leader FOR EACH ROW EXECUTE FUNCTION trg_disjoint('username', 'member');
--> statement-breakpoint
CREATE TRIGGER team_tournament_disjoint BEFORE INSERT ON team_tournament FOR EACH ROW EXECUTE FUNCTION trg_disjoint('tournament_id', 'alliance_tournament');
--> statement-breakpoint
CREATE TRIGGER alliance_tournament_disjoint BEFORE INSERT ON alliance_tournament FOR EACH ROW EXECUTE FUNCTION trg_disjoint('tournament_id', 'team_tournament');
--> statement-breakpoint

-- The founding (leading) team belongs to the alliance it leads. Checked at commit.
CREATE OR REPLACE FUNCTION trg_leading_team_in_alliance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM alliance a JOIN team t ON t.team_name = a.leading_team
              WHERE t.alliance_name IS DISTINCT FROM a.alliance_name) THEN
    RAISE EXCEPTION 'The leading team of an alliance must belong to that alliance';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER alliance_leading_team AFTER INSERT OR UPDATE ON alliance
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_leading_team_in_alliance();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER team_alliance_membership AFTER UPDATE OF alliance_name ON team
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_leading_team_in_alliance();
--> statement-breakpoint

-- Match: referee specialization, tournament game, same country, venue not double-booked.
-- Venues with country 'Online' are exempt from the last two.
CREATE OR REPLACE FUNCTION trg_match_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_venue_country text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM referee WHERE referee_id = NEW.referee_id AND game = NEW.game) THEN
    RAISE EXCEPTION 'Referee % is not specialized in %', NEW.referee_id, NEW.game;
  END IF;
  IF EXISTS (SELECT 1 FROM team_tournament WHERE tournament_id = NEW.tournament_id AND game_name <> NEW.game) THEN
    RAISE EXCEPTION 'Match game differs from the game of the team tournament';
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = NEW.tournament_id)
     AND NOT EXISTS (SELECT 1 FROM games_in_alliance_tournament
                      WHERE tournament_id = NEW.tournament_id AND game_name = NEW.game) THEN
    RAISE EXCEPTION '% is not one of the games of this alliance tournament', NEW.game;
  END IF;

  -- lock the venue so two concurrent bookings cannot both pass the check
  SELECT country INTO v_venue_country FROM venue WHERE venue_id = NEW.venue_id FOR UPDATE;
  IF v_venue_country <> 'Online' THEN
    IF EXISTS (SELECT 1 FROM tournament WHERE tournament_id = NEW.tournament_id AND country <> v_venue_country) THEN
      RAISE EXCEPTION 'All matches of a tournament must be held in its country';
    END IF;
    IF EXISTS (SELECT 1 FROM "match" WHERE venue_id = NEW.venue_id AND scheduled_time = NEW.scheduled_time
                  AND match_id <> NEW.match_id) THEN
      RAISE EXCEPTION 'The venue already hosts a match at this time';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER match_rules BEFORE INSERT OR UPDATE ON "match" FOR EACH ROW EXECUTE FUNCTION trg_match_rules();
--> statement-breakpoint

-- Lineups: the player belongs to one of the two teams, is not banned at match time,
-- and plays only one game within an alliance tournament.
CREATE OR REPLACE FUNCTION trg_lineup_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  m "match"%ROWTYPE;
BEGIN
  SELECT * INTO m FROM "match" WHERE match_id = NEW.match_id;
  IF NOT EXISTS (
    SELECT 1 FROM teams_in_match tm
      JOIN (SELECT username, team_name FROM member WHERE status = 'accepted'
            UNION ALL SELECT username, team_name FROM leader) p ON p.team_name IN (tm.team1, tm.team2)
     WHERE tm.match_id = NEW.match_id AND p.username = NEW.username) THEN
    RAISE EXCEPTION '% is not in either team of match %', NEW.username, NEW.match_id;
  END IF;
  IF EXISTS (SELECT 1 FROM banned_users WHERE username = NEW.username
                AND m.scheduled_time BETWEEN start_date AND end_date) THEN
    RAISE EXCEPTION '% is banned at the time of this match', NEW.username;
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = m.tournament_id)
     AND EXISTS (SELECT 1 FROM players_in_match pm JOIN "match" o USING (match_id)
                  WHERE pm.username = NEW.username AND o.tournament_id = m.tournament_id AND o.game <> m.game) THEN
    RAISE EXCEPTION '% already plays another game in this alliance tournament', NEW.username;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER lineup_rules BEFORE INSERT OR UPDATE ON players_in_match FOR EACH ROW EXECUTE FUNCTION trg_lineup_rules();
--> statement-breakpoint

-- Minimum rank: checked when a team or alliance registers
CREATE OR REPLACE FUNCTION trg_team_min_rank() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'pending' AND
     (SELECT rank FROM team WHERE team_name = NEW.team_name)
     < (SELECT minimum_rank FROM tournament WHERE tournament_id = NEW.tournament_id) THEN
    RAISE EXCEPTION 'Team % is below the minimum rank of this tournament', NEW.team_name;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER team_min_rank BEFORE INSERT ON teams_in_tournament FOR EACH ROW EXECUTE FUNCTION trg_team_min_rank();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION trg_alliance_min_rank() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'pending' AND
     (SELECT rank FROM alliance WHERE alliance_name = NEW.alliance_name)
     < (SELECT minimum_rank FROM tournament WHERE tournament_id = NEW.tournament_id) THEN
    RAISE EXCEPTION 'Alliance % is below the minimum rank of this tournament', NEW.alliance_name;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER alliance_min_rank BEFORE INSERT ON alliances_in_tournament FOR EACH ROW EXECUTE FUNCTION trg_alliance_min_rank();
--> statement-breakpoint

-- A sub tournament and its main tournament are of the same type
CREATE OR REPLACE FUNCTION trg_prereq_same_type() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM team_tournament WHERE tournament_id = NEW.main_tournament)
     <> EXISTS (SELECT 1 FROM team_tournament WHERE tournament_id = NEW.sub_tournament) THEN
    RAISE EXCEPTION 'Main and sub tournament must both be team or both be alliance tournaments';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER prereq_same_type BEFORE INSERT OR UPDATE ON tournament_prerequisites FOR EACH ROW EXECUTE FUNCTION trg_prereq_same_type();
