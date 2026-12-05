-- The same rules as before, with names instead of ids in their messages.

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
    RAISE EXCEPTION '% needs its two teams', m.match_name;
  END IF;
  SELECT * INTO t FROM tournament WHERE tournament_id = m.tournament_id;
  IF m.scheduled_time::date NOT BETWEEN t.start_date AND t.end_date THEN
    RAISE EXCEPTION '% is outside the dates of %', m.match_name, t.tournament_name;
  END IF;
  IF m.round > t.number_of_stages THEN
    RAISE EXCEPTION '% has a round beyond the number of stages', m.match_name;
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

-- referee and game rules only; time, venue and country are checked by assert_match_valid
CREATE OR REPLACE FUNCTION trg_match_rules() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM referee WHERE referee_id = NEW.referee_id AND game = NEW.game) THEN
    RAISE EXCEPTION 'Referee % is not specialized in %',
      coalesce((SELECT referee_name FROM referee WHERE referee_id = NEW.referee_id), 'this referee'), NEW.game;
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
    RAISE EXCEPTION '% is not in either team of %', NEW.username, m.match_name;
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
