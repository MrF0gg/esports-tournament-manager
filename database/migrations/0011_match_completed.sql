ALTER TABLE "match" ADD COLUMN "completed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- a match the organizer marked as completed no longer needs players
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
 WHERE m.scheduled_time > localtimestamp AND NOT m.completed
 GROUP BY l.username, l.team_name, m.match_id, m.match_name, m.scheduled_time, g.team_size
HAVING count(pm.username) < g.team_size;
