-- =====================================================================
-- REPORTS (views). Managerial (8): rpt_m1 .. rpt_m8   Detailed (3): rpt_d1 .. rpt_d3
-- Stored procedures are in 0003_procedures.sql
-- =====================================================================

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
