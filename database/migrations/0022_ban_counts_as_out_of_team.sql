-- While a ban runs, the player counts as not in their team: no lineup can take them and they do not count
-- towards a lineup. Ban checks no longer look at match dates, only at whether the ban is running now.
-- is_banned is also defined in 0003_procedures.sql (re-applied after every migration); it is needed here first.
CREATE OR REPLACE FUNCTION is_banned(p_username varchar) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM banned_users WHERE username = p_username
                    AND start_date <= localtimestamp AND end_date > localtimestamp)
$$;
--> statement-breakpoint
-- Lineups: the player belongs to one of the two teams, is not banned now, and in an alliance tournament
-- plays only one game of it. The rename of a deleted account cascading to past lineups skips the rules.
CREATE OR REPLACE FUNCTION trg_lineup_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  m "match"%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.match_id = OLD.match_id
     AND OLD.username = current_setting('app.deleting_account', true) THEN
    RETURN NEW;
  END IF;
  SELECT * INTO m FROM "match" WHERE match_id = NEW.match_id;
  IF NOT EXISTS (
    SELECT 1 FROM teams_in_match tm
      JOIN (SELECT username, team_name FROM member WHERE status = 'accepted'
            UNION ALL SELECT username, team_name FROM leader) p ON p.team_name IN (tm.team1, tm.team2)
     WHERE tm.match_id = NEW.match_id AND p.username = NEW.username) THEN
    RAISE EXCEPTION '% is not in either team of %', NEW.username, m.match_name;
  END IF;
  IF is_banned(NEW.username) THEN
    RAISE EXCEPTION '% is banned and cannot play until the ban ends', NEW.username;
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = m.tournament_id)
     AND EXISTS (SELECT 1 FROM players_in_match pm JOIN "match" o USING (match_id)
                  WHERE pm.username = NEW.username AND o.tournament_id = m.tournament_id AND o.game <> m.game) THEN
    RAISE EXCEPTION '% already plays another game in this alliance tournament', NEW.username;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
-- the leader's alert: players banned now are not counted as assigned
CREATE OR REPLACE VIEW vw_short_lineups AS
SELECT l.username AS leader_name, l.team_name, m.match_id, m.match_name, m.scheduled_time,
       g.team_size AS players_needed,
       count(pm.username) AS players_assigned
  FROM "match" m
  JOIN teams_in_match tm ON tm.match_id = m.match_id AND tm.winner IS NULL
  JOIN game g ON g.game_name = m.game
  JOIN leader l ON l.team_name IN (tm.team1, tm.team2)
  LEFT JOIN players_in_match pm ON pm.match_id = m.match_id
   AND pm.username IN (SELECT username FROM member WHERE team_name = l.team_name AND status = 'accepted'
                       UNION ALL SELECT l.username)
   AND NOT is_banned(pm.username)
 WHERE m.scheduled_time > localtimestamp AND NOT m.completed
 GROUP BY l.username, l.team_name, m.match_id, m.match_name, m.scheduled_time, g.team_size
HAVING count(pm.username) < g.team_size;
