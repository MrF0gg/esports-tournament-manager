-- =====================================================================
-- REPORTS (the only file that defines report views)
--   Simple (managerial, m1-m8) : plain aggregate functions, one summary row, no GROUP BY
--   Complex (detailed, d1-d3)  : table form with GROUP BY, HAVING and sorting
-- =====================================================================
DROP VIEW IF EXISTS rpt_m1_user_summary, rpt_m2_player_points_stats, rpt_m3_team_points_stats,
  rpt_m4_alliance_size_stats, rpt_m5_prize_pool_stats, rpt_m6_matches_per_tournament_stats,
  rpt_m7_referee_workload_stats, rpt_m8_dispute_summary,
  rpt_d1_team_standings, rpt_d2_player_performance, rpt_d3_tournament_overview;
--> statement-breakpoint

-- ============================  SIMPLE  ============================

-- M1 accounts
CREATE VIEW rpt_m1_user_summary AS
SELECT count(*) AS total_users,
       count(a.username) AS admins,
       count(o.username) AS organizers,
       count(p.username) AS players,
       count(*) FILTER (WHERE EXISTS (SELECT 1 FROM banned_users b WHERE b.username = u.username
                                        AND now() BETWEEN b.start_date AND b.end_date)) AS currently_banned
  FROM users u
  LEFT JOIN admin a USING (username)
  LEFT JOIN organizer o USING (username)
  LEFT JOIN player p USING (username);
--> statement-breakpoint

-- M2 player points
CREATE VIEW rpt_m2_player_points_stats AS
SELECT count(*) AS players, min(points) AS min_points, max(points) AS max_points, round(avg(points), 2) AS avg_points
  FROM player;
--> statement-breakpoint

-- M3 team points
CREATE VIEW rpt_m3_team_points_stats AS
SELECT count(*) AS teams, min(points) AS min_points, max(points) AS max_points, round(avg(points), 2) AS avg_points
  FROM team;
--> statement-breakpoint

-- M4 alliance membership (pending requests do not count)
CREATE VIEW rpt_m4_alliance_size_stats AS
SELECT count(DISTINCT alliance_name) AS alliances,
       count(*) AS teams_in_alliances,
       round(count(*)::numeric / NULLIF(count(DISTINCT alliance_name), 0), 2) AS avg_teams
  FROM team
 WHERE alliance_status = 'accepted';
--> statement-breakpoint

-- M5 prizes by type; the money figures cover cash prizes (other types have no amount)
CREATE VIEW rpt_m5_prize_pool_stats AS
SELECT count(DISTINCT tp.tournament_id) AS tournaments_with_prizes,
       count(*) FILTER (WHERE p.type = 'Cash') AS cash_prizes,
       count(*) FILTER (WHERE p.type = 'Physical') AS physical_prizes,
       count(*) FILTER (WHERE p.type = 'Qualification') AS qualification_prizes,
       min(p.amount) AS min_prize, max(p.amount) AS max_prize,
       round(avg(p.amount), 2) AS avg_prize, sum(p.amount) AS total_prize_money
  FROM prizes_in_tournament tp
  JOIN prize p USING (prize_id);
--> statement-breakpoint

-- M6 matches
CREATE VIEW rpt_m6_matches_per_tournament_stats AS
SELECT count(DISTINCT t.tournament_id) AS tournaments,
       count(m.match_id) AS total_matches,
       round(count(m.match_id)::numeric / NULLIF(count(DISTINCT t.tournament_id), 0), 2) AS avg_matches,
       min(m.scheduled_time) AS first_match, max(m.scheduled_time) AS last_match
  FROM tournament t
  LEFT JOIN "match" m USING (tournament_id);
--> statement-breakpoint

-- M7 referees
CREATE VIEW rpt_m7_referee_workload_stats AS
SELECT count(DISTINCT r.referee_id) AS referees,
       count(m.match_id) AS refereed_matches,
       round(count(m.match_id)::numeric / NULLIF(count(DISTINCT r.referee_id), 0), 2) AS avg_matches,
       min(r.certification_level) AS min_certification, max(r.certification_level) AS max_certification
  FROM referee r
  LEFT JOIN "match" m USING (referee_id);
--> statement-breakpoint

-- M8 disputes
CREATE VIEW rpt_m8_dispute_summary AS
SELECT count(*) AS total_disputes,
       count(*) FILTER (WHERE status = 'pending') AS pending,
       count(*) FILTER (WHERE status = 'upheld') AS upheld,
       count(*) FILTER (WHERE status = 'rejected') AS rejected,
       count(DISTINCT match_id) AS matches_disputed
  FROM dispute;
--> statement-breakpoint

-- ============================  COMPLEX  ===========================

-- D1 standings per tournament, for teams that have played in it
CREATE VIEW rpt_d1_team_standings AS
SELECT t.tournament_name, tt.placement, tt.team_name,
       count(tm.match_id) AS matches_played,
       count(tm.match_id) FILTER (WHERE tm.winner = tt.team_name) AS matches_won
  FROM teams_in_tournament tt
  JOIN tournament t USING (tournament_id)
  JOIN "match" m USING (tournament_id)
  JOIN teams_in_match tm ON tm.match_id = m.match_id AND tt.team_name IN (tm.team1, tm.team2)
 GROUP BY t.tournament_id, t.tournament_name, tt.placement, tt.team_name
HAVING count(tm.winner) > 0
 ORDER BY t.tournament_id, tt.placement;
--> statement-breakpoint

-- D2 performance of players with at least one finished match
CREATE VIEW rpt_d2_player_performance AS
SELECT p.username,
       COALESCE(mem.team_name, ld.team_name) AS team_name,
       p.points, rk.rank_name,
       count(tm.winner) AS matches_played,
       count(*) FILTER (WHERE tm.winner = COALESCE(mem.team_name, ld.team_name)) AS matches_won,
       round(100.0 * count(*) FILTER (WHERE tm.winner = COALESCE(mem.team_name, ld.team_name))
             / NULLIF(count(tm.winner), 0), 1) AS win_rate_pct
  FROM player p
  JOIN rank rk ON rk.rank_id = p.rank
  LEFT JOIN member mem ON mem.username = p.username AND mem.status = 'accepted'
  LEFT JOIN leader ld ON ld.username = p.username
  JOIN players_in_match pm ON pm.username = p.username
  JOIN teams_in_match tm ON tm.match_id = pm.match_id
 GROUP BY p.username, p.points, rk.rank_name, mem.team_name, ld.team_name
HAVING count(tm.winner) > 0
 ORDER BY matches_won DESC, p.points DESC;
--> statement-breakpoint

-- D3 activity per organizer and sponsor: only pairs that offered prizes
CREATE VIEW rpt_d3_tournament_overview AS
SELECT t.organizer_name, s.sponsor_name,
       count(*) AS tournaments,
       COALESCE(sum(m.matches), 0) AS matches,
       COALESCE(sum(pz.pool), 0) AS cash_prize_pool,
       sum(pz.other) AS non_cash_prizes
  FROM tournament t
  JOIN sponsor s USING (sponsor_id)
  -- pre-aggregated per tournament so that joining both does not multiply rows
  LEFT JOIN (SELECT tournament_id, count(*) AS matches FROM "match" GROUP BY tournament_id) m USING (tournament_id)
  LEFT JOIN (SELECT tp.tournament_id, sum(p.amount) AS pool, count(*) FILTER (WHERE p.type <> 'Cash') AS other
               FROM prizes_in_tournament tp JOIN prize p USING (prize_id)
              GROUP BY tp.tournament_id) pz USING (tournament_id)
 GROUP BY t.organizer_name, s.sponsor_id, s.sponsor_name
HAVING count(pz.tournament_id) > 0
 ORDER BY cash_prize_pool DESC;
