CREATE SEQUENCE "public"."deleted_account_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
-- The rename of a deleted account cascades to its past lineups: those rows are not new lineups, so the rules
-- (the player must be in one of the teams, ...) are skipped for them.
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
-- Accounts deleted before this change still carry their old name: rename them now.
DO $$
DECLARE
  v_old varchar;
  v_new varchar;
BEGIN
  FOR v_old IN SELECT username FROM player WHERE status = 'deleted' AND username NOT ILIKE 'deleted\_account\_%' ORDER BY username LOOP
    LOOP
      v_new := 'Deleted_Account_' || nextval('deleted_account_seq');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM users WHERE lower(username) = lower(v_new));
    END LOOP;
    PERFORM set_config('app.deleting_account', v_old, true);
    UPDATE users SET username = v_new, email = 'deleted.' || lower(v_new) || '@deleted.invalid' WHERE username = v_old;
  END LOOP;
  PERFORM set_config('app.deleting_account', '', true);
END $$;
