ALTER TABLE "match" DROP CONSTRAINT "matches_referee_time_unique";--> statement-breakpoint
ALTER TABLE "alliance_tournament" DROP CONSTRAINT "alliance_tournaments_games_pos";--> statement-breakpoint
ALTER TABLE "players_in_match" DROP CONSTRAINT "players_in_match_username_player_username_fk";
--> statement-breakpoint
ALTER TABLE "players_in_match" ADD CONSTRAINT "players_in_match_username_player_username_fk" FOREIGN KEY ("username") REFERENCES "public"."player"("username") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "ata_unique_podium" ON "alliances_in_tournament" USING btree ("tournament_id","placement") WHERE "alliances_in_tournament"."placement" <= 3;--> statement-breakpoint
CREATE UNIQUE INDEX "ttt_unique_podium" ON "teams_in_tournament" USING btree ("tournament_id","placement") WHERE "teams_in_tournament"."placement" <= 3;--> statement-breakpoint
ALTER TABLE "alliance_tournament" ADD CONSTRAINT "alliance_tournaments_games_odd" CHECK ("alliance_tournament"."number_of_games" >= 3 AND "alliance_tournament"."number_of_games" % 2 = 1) NOT VALID; -- older rows are left as they are
--> statement-breakpoint

-- ---------- matches (a match lasts 1 hour) ----------
CREATE OR REPLACE FUNCTION assert_match_valid(p_match int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  m "match"%ROWTYPE;
  tm teams_in_match%ROWTYPE;
  t tournament%ROWTYPE;
  v_country text;
BEGIN
  SELECT * INTO m FROM "match" WHERE match_id = p_match;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO tm FROM teams_in_match WHERE match_id = p_match;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % needs its two teams', p_match;
  END IF;
  SELECT * INTO t FROM tournament WHERE tournament_id = m.tournament_id;
  IF m.scheduled_time::date NOT BETWEEN t.start_date AND t.end_date THEN
    RAISE EXCEPTION 'Match % is outside the tournament dates', p_match;
  END IF;
  IF m.round > t.number_of_stages THEN
    RAISE EXCEPTION 'Match % has a round beyond the number of stages', p_match;
  END IF;

  -- lock what could be double-booked, so concurrent bookings are checked one after the other
  PERFORM 1 FROM referee WHERE referee_id = m.referee_id FOR UPDATE;
  SELECT country INTO v_country FROM venue WHERE venue_id = m.venue_id FOR UPDATE;
  PERFORM 1 FROM team WHERE team_name IN (tm.team1, tm.team2) ORDER BY team_name FOR UPDATE;

  IF EXISTS (SELECT 1 FROM "match" o WHERE o.match_id <> p_match AND o.referee_id = m.referee_id
                AND o.scheduled_time > m.scheduled_time - interval '1 hour'
                AND o.scheduled_time < m.scheduled_time + interval '1 hour') THEN
    RAISE EXCEPTION 'The referee already has a match at this time';
  END IF;
  IF v_country <> 'Online' THEN
    IF v_country <> t.country THEN
      RAISE EXCEPTION 'All matches of a tournament must be held in its country';
    END IF;
    IF EXISTS (SELECT 1 FROM "match" o WHERE o.match_id <> p_match AND o.venue_id = m.venue_id
                  AND o.scheduled_time > m.scheduled_time - interval '1 hour'
                  AND o.scheduled_time < m.scheduled_time + interval '1 hour') THEN
      RAISE EXCEPTION 'The venue already hosts a match at this time';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM "match" o JOIN teams_in_match x USING (match_id)
              WHERE o.match_id <> p_match
                AND (x.team1 IN (tm.team1, tm.team2) OR x.team2 IN (tm.team1, tm.team2))
                AND o.scheduled_time > m.scheduled_time - interval '1 hour'
                AND o.scheduled_time < m.scheduled_time + interval '1 hour') THEN
    RAISE EXCEPTION 'A team already plays a match at this time';
  END IF;
END $$;
--> statement-breakpoint

-- both teams are registered; in alliance tournaments each pairing plays each game once per round
CREATE OR REPLACE FUNCTION assert_match_sides(p_match int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  m "match"%ROWTYPE;
  v_sides text[];
BEGIN
  SELECT * INTO m FROM "match" WHERE match_id = p_match;
  IF NOT FOUND THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = m.tournament_id) THEN
    SELECT array_agg(DISTINCT t.alliance_name::text) INTO v_sides
      FROM teams_in_match tm
      JOIN team t ON t.team_name IN (tm.team1, tm.team2) AND t.alliance_status = 'accepted'
      JOIN alliances_in_tournament x ON x.alliance_name = t.alliance_name
       AND x.tournament_id = m.tournament_id AND x.status = 'approved'
     WHERE tm.match_id = p_match;
    IF coalesce(cardinality(v_sides), 0) <> 2 THEN
      RAISE EXCEPTION 'The teams must belong to two different approved alliances';
    END IF;
    IF EXISTS (SELECT 1 FROM "match" o
                 JOIN teams_in_match x USING (match_id)
                 JOIN team t ON t.team_name IN (x.team1, x.team2)
                WHERE o.match_id <> p_match AND o.tournament_id = m.tournament_id
                  AND o.round = m.round AND o.game = m.game AND t.alliance_name = ANY (v_sides)) THEN
      RAISE EXCEPTION 'This game is already scheduled for these alliances in this round';
    END IF;
  ELSIF (SELECT count(*) FROM teams_in_match tm JOIN teams_in_tournament x
           ON x.team_name IN (tm.team1, tm.team2) AND x.tournament_id = m.tournament_id AND x.status = 'approved'
          WHERE tm.match_id = p_match) <> 2 THEN
    RAISE EXCEPTION 'Both teams must be approved for this tournament';
  END IF;
END $$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION trg_match_complete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM assert_match_valid(coalesce(NEW.match_id, OLD.match_id));
  IF TG_ARGV[0] = 'sides' THEN
    PERFORM assert_match_sides(coalesce(NEW.match_id, OLD.match_id));
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER match_complete AFTER INSERT OR UPDATE ON "match"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_match_complete('time');
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER match_teams_complete AFTER INSERT OR UPDATE OF team1, team2 ON teams_in_match
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_match_complete('sides');
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER match_teams_removed AFTER DELETE ON teams_in_match
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_match_complete('time');
--> statement-breakpoint

-- changing a tournament, referee or venue must not invalidate existing matches
CREATE OR REPLACE FUNCTION trg_match_parent_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "match" m
               JOIN tournament t USING (tournament_id)
               JOIN venue v USING (venue_id)
               JOIN referee r USING (referee_id)
              WHERE (m.scheduled_time::date NOT BETWEEN t.start_date AND t.end_date)
                 OR m.round > t.number_of_stages
                 OR (v.country <> 'Online' AND v.country <> t.country)
                 OR r.game <> m.game) THEN
    RAISE EXCEPTION 'This change would break existing matches';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER tournament_keeps_matches AFTER UPDATE OF start_date, end_date, number_of_stages, country ON tournament
  FOR EACH STATEMENT EXECUTE FUNCTION trg_match_parent_changed();
--> statement-breakpoint
CREATE TRIGGER referee_keeps_matches AFTER UPDATE OF game ON referee
  FOR EACH STATEMENT EXECUTE FUNCTION trg_match_parent_changed();
--> statement-breakpoint
CREATE TRIGGER venue_keeps_matches AFTER UPDATE OF country ON venue
  FOR EACH STATEMENT EXECUTE FUNCTION trg_match_parent_changed();
--> statement-breakpoint

-- ---------- total participation, checked at commit ----------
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
  IF EXISTS (SELECT 1 FROM team t WHERE NOT EXISTS (SELECT 1 FROM leader l WHERE l.team_name = t.team_name)) THEN
    RAISE EXCEPTION 'Every team needs a leader';
  END IF;
  IF EXISTS (SELECT 1 FROM tournament t
              WHERE NOT EXISTS (SELECT 1 FROM team_tournament a WHERE a.tournament_id = t.tournament_id)
                AND NOT EXISTS (SELECT 1 FROM alliance_tournament b WHERE b.tournament_id = t.tournament_id)) THEN
    RAISE EXCEPTION 'Every tournament is either a team or an alliance tournament';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
DO $$
DECLARE
  spec text[];
BEGIN
  FOREACH spec SLICE 1 IN ARRAY ARRAY[
    ['users', 'INSERT'], ['player', 'INSERT'], ['team', 'INSERT'], ['tournament', 'INSERT'],
    ['admin', 'DELETE'], ['organizer', 'DELETE'], ['player', 'DELETE'], ['member', 'DELETE'], ['leader', 'DELETE'],
    ['team_tournament', 'DELETE'], ['alliance_tournament', 'DELETE']]
  LOOP
    EXECUTE format('CREATE CONSTRAINT TRIGGER %I AFTER %s ON %I DEFERRABLE INITIALLY DEFERRED
                    FOR EACH ROW EXECUTE FUNCTION trg_total_participation()',
                   'total_' || spec[1] || '_' || lower(spec[2]), spec[2], spec[1]);
  END LOOP;
END $$;
--> statement-breakpoint

-- ---------- bans of one user cannot overlap ----------
CREATE OR REPLACE FUNCTION trg_ban_overlap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM users WHERE username = NEW.username FOR UPDATE;
  IF EXISTS (SELECT 1 FROM banned_users b WHERE b.username = NEW.username AND b.start_date <> NEW.start_date
                AND b.start_date < NEW.end_date AND NEW.start_date < b.end_date) THEN
    RAISE EXCEPTION '% already has a ban in this period', NEW.username;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER ban_no_overlap BEFORE INSERT OR UPDATE ON banned_users FOR EACH ROW EXECUTE FUNCTION trg_ban_overlap();
--> statement-breakpoint

-- referee and game rules only; time, venue and country are checked by assert_match_valid
CREATE OR REPLACE FUNCTION trg_match_rules() RETURNS trigger LANGUAGE plpgsql AS $$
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

  RETURN NEW;
END $$;
