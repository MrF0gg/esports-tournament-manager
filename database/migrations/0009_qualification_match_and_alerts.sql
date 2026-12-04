-- With a minimum placement of N, places 1..N of the sub tournament all win a qualification prize
CREATE OR REPLACE FUNCTION trg_qualification_complete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM tournament_prerequisites r
              WHERE (SELECT count(*) FROM prizes_in_tournament pt JOIN prize p USING (prize_id)
                      WHERE pt.tournament_id = r.sub_tournament AND p.type = 'Qualification'
                        AND pt.placement <= r.min_placement) <> r.min_placement) THEN
    RAISE EXCEPTION 'Every place up to the minimum placement needs a qualification prize';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER qualification_complete_link AFTER INSERT OR UPDATE ON tournament_prerequisites
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_qualification_complete();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER qualification_complete_prizes AFTER UPDATE OR DELETE ON prizes_in_tournament
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_qualification_complete();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER qualification_complete_type AFTER UPDATE OF type ON prize
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_qualification_complete();
--> statement-breakpoint

-- upcoming matches in which a team does not have enough players, for its leader
CREATE VIEW vw_short_lineups AS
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
 WHERE m.scheduled_time > localtimestamp
 GROUP BY l.username, l.team_name, m.match_id, m.match_name, m.scheduled_time, g.team_size
HAVING count(pm.username) < g.team_size;
