-- =====================================================================
-- STORED PROCEDURES (selected from the user functionalities in the ER report)
--   Simple : sp_change_password, sp_create_admin, sp_decide_registration
--   Complex: sp_ban_user, sp_distribute_prizes
-- REPORTS (views)
--   Managerial (8): rpt_m1 .. rpt_m8      Detailed (3): rpt_d1 .. rpt_d3
-- =====================================================================

-- SIMPLE 1 -- "Sign up, log in, log out, and change password" (all users)
CREATE OR REPLACE PROCEDURE sp_change_password(p_username varchar, p_new_password_hash text)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE users SET password = p_new_password_hash WHERE username = p_username;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User % does not exist', p_username;
  END IF;
END $$;
--> statement-breakpoint

-- SIMPLE 2 -- Admin: "Create other administrator accounts"
CREATE OR REPLACE PROCEDURE sp_create_admin(p_creator varchar, p_username varchar, p_email varchar, p_password_hash text)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin WHERE username = p_creator) THEN
    RAISE EXCEPTION '% is not an administrator', p_creator;
  END IF;
  INSERT INTO users (username, email, password) VALUES (p_username, p_email, p_password_hash);
  INSERT INTO admin (username) VALUES (p_username);
END $$;
--> statement-breakpoint

-- SIMPLE 3 -- Organizer: "Approve or reject incoming team registrations in tournaments"
CREATE OR REPLACE PROCEDURE sp_decide_registration(p_organizer varchar, p_tournament int, p_team varchar, p_approve boolean)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize tournament %', p_organizer, p_tournament;
  END IF;
  UPDATE teams_in_tournament
     SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END
   WHERE tournament_id = p_tournament AND team_name = p_team AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending registration for team % in tournament %', p_team, p_tournament;
  END IF;
END $$;
--> statement-breakpoint

-- COMPLEX 1 -- Admin: "Ban or suspend violating players"
-- Touches: admin, users, banned_users, players_in_match, match, teams_in_match.
-- Banned player is removed from every upcoming, unfinished match; returns how many
-- lineup spots were removed so the team leader can be prompted to replace them.
CREATE OR REPLACE PROCEDURE sp_ban_user(
  p_admin varchar, p_username varchar, p_start timestamp, p_end timestamp, INOUT p_removed int DEFAULT 0)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin WHERE username = p_admin) THEN
    RAISE EXCEPTION '% is not an administrator', p_admin;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM player WHERE username = p_username) THEN
    RAISE EXCEPTION '% is not a player', p_username;
  END IF;
  INSERT INTO banned_users (username, start_date, end_date, admin_name)
  VALUES (p_username, p_start, p_end, p_admin);
  UPDATE users SET banned = TRUE WHERE username = p_username;

  DELETE FROM players_in_match pm
   USING "match" m
   WHERE pm.match_id = m.match_id
     AND pm.username = p_username
     AND m.scheduled_time > p_start
     AND NOT EXISTS (SELECT 1 FROM teams_in_match tm WHERE tm.match_id = m.match_id AND tm.winner IS NOT NULL);
  GET DIAGNOSTICS p_removed = ROW_COUNT;
END $$;
--> statement-breakpoint

-- COMPLEX 2 -- Organizer: "Publish final standings, and distribute prizes"
-- Touches: tournament, alliance_tournament, teams_in_tournament / alliances_in_tournament,
-- team / alliance (points by placement), prizes_in_tournament, tournament_prerequisites.
CREATE OR REPLACE PROCEDURE sp_distribute_prizes(p_organizer varchar, p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE
  v_is_alliance boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize tournament %', p_organizer, p_tournament;
  END IF;
  IF EXISTS (SELECT 1 FROM prizes_in_tournament WHERE tournament_id = p_tournament AND status = 'distributed') THEN
    RAISE EXCEPTION 'Prizes of tournament % were already distributed', p_tournament;
  END IF;

  v_is_alliance := EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament);

  IF v_is_alliance THEN
    IF EXISTS (SELECT 1 FROM alliances_in_tournament
                WHERE tournament_id = p_tournament AND status = 'approved' AND placement IS NULL) THEN
      RAISE EXCEPTION 'Final standings are not complete';
    END IF;
    UPDATE alliance a
       SET points = a.points + CASE x.placement WHEN 1 THEN 50 WHEN 2 THEN 30 WHEN 3 THEN 15 ELSE 0 END
      FROM alliances_in_tournament x
     WHERE x.tournament_id = p_tournament AND x.status = 'approved' AND a.alliance_name = x.alliance_name;
  ELSE
    IF EXISTS (SELECT 1 FROM teams_in_tournament
                WHERE tournament_id = p_tournament AND status = 'approved' AND placement IS NULL) THEN
      RAISE EXCEPTION 'Final standings are not complete';
    END IF;
    UPDATE team t
       SET points = t.points + CASE x.placement WHEN 1 THEN 50 WHEN 2 THEN 30 WHEN 3 THEN 15 ELSE 0 END
      FROM teams_in_tournament x
     WHERE x.tournament_id = p_tournament AND x.status = 'approved' AND t.team_name = x.team_name;
  END IF;

  UPDATE prizes_in_tournament SET status = 'distributed' WHERE tournament_id = p_tournament;

  -- qualified participants are placed in the main tournament automatically
  IF v_is_alliance THEN
    INSERT INTO alliances_in_tournament (tournament_id, alliance_name, status)
    SELECT r.main_tournament, x.alliance_name, 'approved'
      FROM tournament_prerequisites r
      JOIN alliances_in_tournament x ON x.tournament_id = r.sub_tournament
     WHERE r.sub_tournament = p_tournament AND x.status = 'approved' AND x.placement <= r.min_placement
    ON CONFLICT (tournament_id, alliance_name) DO UPDATE SET status = 'approved';
  ELSE
    INSERT INTO teams_in_tournament (tournament_id, team_name, status)
    SELECT r.main_tournament, x.team_name, 'approved'
      FROM tournament_prerequisites r
      JOIN teams_in_tournament x ON x.tournament_id = r.sub_tournament
     WHERE r.sub_tournament = p_tournament AND x.status = 'approved' AND x.placement <= r.min_placement
    ON CONFLICT (tournament_id, team_name) DO UPDATE SET status = 'approved';
  END IF;
END $$;
--> statement-breakpoint

-- =====================  MANAGERIAL REPORTS (numeric: count / min / max / avg)  =====================

-- M1 Admin: overall account statistics
CREATE OR REPLACE VIEW rpt_m1_user_summary AS
SELECT (SELECT count(*) FROM users) AS total_users,
       (SELECT count(*) FROM admin) AS admins,
       (SELECT count(*) FROM organizer) AS organizers,
       (SELECT count(*) FROM player) AS players,
       (SELECT count(*) FROM users WHERE banned) AS currently_banned,
       (SELECT count(*) FROM banned_users) AS total_bans;
--> statement-breakpoint

-- M2 Player points statistics
CREATE OR REPLACE VIEW rpt_m2_player_points_stats AS
SELECT count(*) AS players, min(points) AS min_points, max(points) AS max_points,
       round(avg(points), 2) AS avg_points
FROM player;
--> statement-breakpoint

-- M3 Team points statistics
CREATE OR REPLACE VIEW rpt_m3_team_points_stats AS
SELECT count(*) AS teams, min(points) AS min_points, max(points) AS max_points,
       round(avg(points), 2) AS avg_points
FROM team;
--> statement-breakpoint

-- M4 Alliance size statistics (teams per alliance)
CREATE OR REPLACE VIEW rpt_m4_alliance_size_stats AS
SELECT count(*) AS alliances, min(n) AS min_teams, max(n) AS max_teams, round(avg(n), 2) AS avg_teams
FROM (SELECT alliance_name, count(*) AS n FROM team WHERE alliance_name IS NOT NULL GROUP BY alliance_name) s;
--> statement-breakpoint

-- M5 Prize pool statistics (total prize money per tournament)
CREATE OR REPLACE VIEW rpt_m5_prize_pool_stats AS
SELECT count(*) AS tournaments_with_prizes, min(pool) AS min_pool, max(pool) AS max_pool,
       round(avg(pool), 2) AS avg_pool, sum(pool) AS total_prize_money
FROM (SELECT tp.tournament_id, sum(p.amount) AS pool
        FROM prizes_in_tournament tp JOIN prize p USING (prize_id)
       GROUP BY tp.tournament_id) s;
--> statement-breakpoint

-- M6 Matches per tournament statistics
CREATE OR REPLACE VIEW rpt_m6_matches_per_tournament_stats AS
SELECT count(*) AS tournaments, sum(n) AS total_matches, min(n) AS min_matches,
       max(n) AS max_matches, round(avg(n), 2) AS avg_matches
FROM (SELECT t.tournament_id, count(m.match_id) AS n
        FROM tournament t LEFT JOIN "match" m USING (tournament_id)
       GROUP BY t.tournament_id) s;
--> statement-breakpoint

-- M7 Referee workload statistics
CREATE OR REPLACE VIEW rpt_m7_referee_workload_stats AS
SELECT count(*) AS referees, min(n) AS min_matches, max(n) AS max_matches,
       round(avg(n), 2) AS avg_matches, round(avg(cert), 2) AS avg_certification_level
FROM (SELECT r.referee_id, r.certification_level AS cert, count(m.match_id) AS n
        FROM referee r LEFT JOIN "match" m USING (referee_id)
       GROUP BY r.referee_id, r.certification_level) s;
--> statement-breakpoint

-- M8 Dispute summary
CREATE OR REPLACE VIEW rpt_m8_dispute_summary AS
SELECT count(*) AS total_disputes,
       count(*) FILTER (WHERE status = 'pending') AS pending,
       count(*) FILTER (WHERE status = 'upheld') AS upheld,
       count(*) FILTER (WHERE status = 'rejected') AS rejected,
       count(DISTINCT match_id) AS matches_disputed,
       (SELECT count(*) FROM "match") AS total_matches
FROM dispute;
--> statement-breakpoint

-- =====================  DETAILED REPORTS (table form, group by, sorting)  =====================

-- D1 Team: standings per tournament with matches played / won
CREATE OR REPLACE VIEW rpt_d1_team_standings AS
SELECT t.tournament_name, tt.placement, tt.team_name, tt.status,
       count(DISTINCT tm.match_id) AS matches_played,
       count(DISTINCT tm.match_id) FILTER (WHERE tm.winner = tt.team_name) AS matches_won
  FROM teams_in_tournament tt
  JOIN tournament t USING (tournament_id)
  LEFT JOIN "match" m ON m.tournament_id = tt.tournament_id
  LEFT JOIN teams_in_match tm ON tm.match_id = m.match_id AND tt.team_name IN (tm.team1, tm.team2)
 GROUP BY t.tournament_id, t.tournament_name, tt.placement, tt.team_name, tt.status
 ORDER BY t.tournament_id, tt.placement;
--> statement-breakpoint

-- D2 Player: personal performance (matches played, won, win rate)
CREATE OR REPLACE VIEW rpt_d2_player_performance AS
SELECT p.username,
       COALESCE(mem.team_name, ld.team_name) AS team_name,
       p.points,
       rk.rank_name,
       count(pm.match_id) AS matches_played,
       count(pm.match_id) FILTER (WHERE tm.winner = COALESCE(mem.team_name, ld.team_name)) AS matches_won,
       round(100.0 * count(pm.match_id) FILTER (WHERE tm.winner = COALESCE(mem.team_name, ld.team_name))
             / NULLIF(count(pm.match_id), 0), 1) AS win_rate_pct
  FROM player p
  JOIN rank rk ON rk.rank_id = p.rank
  LEFT JOIN member mem ON mem.username = p.username
  LEFT JOIN leader ld ON ld.username = p.username
  LEFT JOIN players_in_match pm ON pm.username = p.username
  LEFT JOIN teams_in_match tm ON tm.match_id = pm.match_id
 GROUP BY p.username, p.points, rk.rank_name, mem.team_name, ld.team_name
 ORDER BY matches_won DESC, p.points DESC;
--> statement-breakpoint

-- D3 Tournament overview: organizer, sponsor, participants, matches and prize pool
CREATE OR REPLACE VIEW rpt_d3_tournament_overview AS
SELECT t.tournament_id, t.tournament_name, t.country,
       CASE WHEN EXISTS (SELECT 1 FROM alliance_tournament a WHERE a.tournament_id = t.tournament_id)
            THEN 'Alliance' ELSE 'Team' END AS tournament_type,
       t.organizer_name, s.sponsor_name,
       (SELECT count(*) FROM "match" m WHERE m.tournament_id = t.tournament_id) AS number_of_matches,
       (SELECT count(*) FROM teams_in_tournament x WHERE x.tournament_id = t.tournament_id)
       + (SELECT count(*) FROM alliances_in_tournament y WHERE y.tournament_id = t.tournament_id) AS participants,
       COALESCE((SELECT sum(p.amount) FROM prizes_in_tournament tp JOIN prize p USING (prize_id)
                  WHERE tp.tournament_id = t.tournament_id), 0) AS prize_pool
  FROM tournament t JOIN sponsor s USING (sponsor_id)
 ORDER BY prize_pool DESC, t.tournament_id;
