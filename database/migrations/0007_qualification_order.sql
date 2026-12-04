-- earlier data may have cash or physical prizes above a qualification place: those become qualifications too
UPDATE prize p SET type = 'Qualification', amount = NULL, description = q.description
  FROM prizes_in_tournament pt
  JOIN LATERAL (SELECT lp.description FROM prizes_in_tournament l JOIN prize lp USING (prize_id)
                 WHERE l.tournament_id = pt.tournament_id AND l.placement > pt.placement AND lp.type = 'Qualification'
                 LIMIT 1) q ON TRUE
 WHERE p.prize_id = pt.prize_id AND p.type <> 'Qualification';
--> statement-breakpoint

-- Qualification prizes: covered by a prerequisite link, and every better place is a qualification too
CREATE OR REPLACE FUNCTION trg_qualification_prize() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM prizes_in_tournament pt JOIN prize p USING (prize_id)
              WHERE p.type = 'Qualification'
                AND NOT EXISTS (SELECT 1 FROM tournament_prerequisites r
                                 WHERE r.sub_tournament = pt.tournament_id AND r.min_placement >= pt.placement)) THEN
    RAISE EXCEPTION 'A qualification prize needs a main tournament that this placement qualifies for';
  END IF;
  IF EXISTS (SELECT 1 FROM prizes_in_tournament pt JOIN prize p USING (prize_id)
              WHERE p.type = 'Qualification'
                AND (SELECT count(*) FROM prizes_in_tournament b JOIN prize bp USING (prize_id)
                      WHERE b.tournament_id = pt.tournament_id AND b.placement < pt.placement
                        AND bp.type = 'Qualification') <> pt.placement - 1) THEN
    RAISE EXCEPTION 'If a place wins a qualification, every higher place must win a qualification too';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
DROP TRIGGER qualification_prize_assigned ON prizes_in_tournament;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER qualification_prize_assigned AFTER INSERT OR UPDATE OR DELETE ON prizes_in_tournament
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_qualification_prize();
