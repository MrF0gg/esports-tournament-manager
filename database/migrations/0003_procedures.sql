-- =====================================================================
-- STORED PROCEDURES (the only file that defines procedures)
-- Every procedure checks that the caller is allowed to act; the backend passes
-- the logged-in username as the first argument. A raised exception undoes the call.
--
--   Rosters: sp_leave_team, sp_remove_member, sp_transfer_leadership,
--            sp_request_join_alliance, sp_decide_alliance_request, sp_remove_from_alliance
--   Matches: sp_schedule_match, sp_set_lineup
--   Simple : sp_change_password, sp_create_admin, sp_request_join_team,
--            sp_decide_join_request, sp_decide_registration, sp_file_dispute
--   Complex: sp_create_team, sp_create_alliance, sp_register_tournament,
--            sp_create_tournament, sp_record_match_result, sp_resolve_dispute,
--            sp_ban_user, sp_distribute_prizes
-- =====================================================================

-- the older version only handled teams and named its parameter p_team
DROP PROCEDURE IF EXISTS sp_decide_registration(varchar, int, varchar, boolean);
--> statement-breakpoint

-- Player asks to join a team
CREATE OR REPLACE PROCEDURE sp_request_join_team(p_player varchar, p_team varchar)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM team WHERE team_name = p_team) THEN
    RAISE EXCEPTION 'Team % does not exist', p_team;
  END IF;
  UPDATE member SET team_name = p_team, status = 'pending'
   WHERE username = p_player AND status IS DISTINCT FROM 'accepted';
  IF NOT FOUND THEN
    RAISE EXCEPTION '% cannot request a team (not a member, or already in a team)', p_player;
  END IF;
END $$;
--> statement-breakpoint

-- Leader approves or rejects a join request for their own team
CREATE OR REPLACE PROCEDURE sp_decide_join_request(p_leader varchar, p_player varchar, p_approve boolean)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE member m
     SET status = CASE WHEN p_approve THEN 'accepted' END,
         team_name = CASE WHEN p_approve THEN m.team_name END
    FROM leader l
   WHERE l.username = p_leader AND m.team_name = l.team_name
     AND m.username = p_player AND m.status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending request from % for a team led by %', p_player, p_leader;
  END IF;
END $$;
--> statement-breakpoint

-- Organizer approves or rejects a team or alliance registration
CREATE OR REPLACE PROCEDURE sp_decide_registration(p_organizer varchar, p_tournament int, p_participant varchar, p_approve boolean)
LANGUAGE plpgsql AS $$
DECLARE
  v_status text := CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize tournament %', p_organizer, p_tournament;
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament) THEN
    UPDATE alliances_in_tournament SET status = v_status
     WHERE tournament_id = p_tournament AND alliance_name = p_participant AND status = 'pending';
  ELSE
    UPDATE teams_in_tournament SET status = v_status
     WHERE tournament_id = p_tournament AND team_name = p_participant AND status = 'pending';
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending registration for % in tournament %', p_participant, p_tournament;
  END IF;
END $$;
--> statement-breakpoint

-- Leader disputes the result of a match their team played
CREATE OR REPLACE PROCEDURE sp_file_dispute(p_leader varchar, p_match int, p_description text)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM leader l JOIN teams_in_match tm ON l.team_name IN (tm.team1, tm.team2)
                  WHERE l.username = p_leader AND tm.match_id = p_match AND tm.winner IS NOT NULL) THEN
    RAISE EXCEPTION 'Only a leader of a team in a finished match can dispute it';
  END IF;
  IF coalesce(btrim(p_description), '') = '' THEN
    RAISE EXCEPTION 'A description is required';
  END IF;
  INSERT INTO dispute (leader_name, match_id, description) VALUES (p_leader, p_match, p_description);
END $$;
--> statement-breakpoint

-- A member without a team founds one and becomes its leader (member, team, leader)
CREATE OR REPLACE PROCEDURE sp_create_team(p_player varchar, p_team varchar)
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM member WHERE username = p_player AND status IS DISTINCT FROM 'accepted';
  IF NOT FOUND THEN
    RAISE EXCEPTION '% cannot create a team (not a player, or already in a team)', p_player;
  END IF;
  INSERT INTO team (team_name, founding_date) VALUES (p_team, current_date);
  INSERT INTO leader (username, team_name) VALUES (p_player, p_team);
END $$;
--> statement-breakpoint

-- A team leader founds an alliance with their team (leader, alliance, team)
CREATE OR REPLACE PROCEDURE sp_create_alliance(p_leader varchar, p_alliance varchar)
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar;
BEGIN
  SELECT t.team_name INTO v_team FROM leader l JOIN team t USING (team_name)
   WHERE l.username = p_leader AND t.alliance_status IS DISTINCT FROM 'accepted' FOR UPDATE OF t;
  IF v_team IS NULL THEN
    RAISE EXCEPTION '% must lead a team that is not in an alliance', p_leader;
  END IF;
  INSERT INTO alliance (alliance_name, founding_date, leading_team) VALUES (p_alliance, current_date, v_team);
  UPDATE team SET alliance_name = p_alliance, alliance_status = 'accepted' WHERE team_name = v_team;
END $$;
--> statement-breakpoint

-- Leader registers their team, or the alliance their team leads, depending on the tournament type.
-- The minimum rank is enforced by a trigger.
CREATE OR REPLACE PROCEDURE sp_register_tournament(p_leader varchar, p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar;
  v_alliance varchar;
BEGIN
  SELECT team_name INTO v_team FROM leader WHERE username = p_leader;
  IF v_team IS NULL THEN
    RAISE EXCEPTION '% is not a team leader', p_leader;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND start_date > current_date) THEN
    RAISE EXCEPTION 'Registration is closed or the tournament does not exist';
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament) THEN
    SELECT alliance_name INTO v_alliance FROM alliance WHERE leading_team = v_team;
    IF v_alliance IS NULL THEN
      RAISE EXCEPTION 'Only an alliance leader can register for an alliance tournament';
    END IF;
    INSERT INTO alliances_in_tournament (tournament_id, alliance_name) VALUES (p_tournament, v_alliance);
  ELSE
    INSERT INTO teams_in_tournament (tournament_id, team_name) VALUES (p_tournament, v_team);
  END IF;
END $$;
--> statement-breakpoint

-- Organizer creates a tournament with its type, game(s) and one prize per place (1st, 2nd, 3rd).
-- One game = team tournament, two or more = alliance tournament.
-- p_prizes: [{"type":"Cash","amount":500}, {"type":"Physical","description":"..."}, {"type":"Qualification","description":"..."}]
-- p_main_tournament / p_min_placement: makes this a sub tournament that qualifies into one of the organizer's own.
DROP PROCEDURE IF EXISTS sp_create_tournament(varchar, varchar, date, date, int, varchar, int, int, varchar[], numeric[], int);
--> statement-breakpoint
CREATE OR REPLACE PROCEDURE sp_create_tournament(
  p_organizer varchar, p_name varchar, p_start date, p_end date, p_stages int, p_country varchar,
  p_min_rank int, p_sponsor int, p_games varchar[], p_prizes jsonb,
  p_main_tournament int, p_min_placement int, INOUT p_tournament int DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE
  v_prize int;
  v_item jsonb;
  v_place bigint;
BEGIN
  IF coalesce(cardinality(p_games), 0) = 0 THEN
    RAISE EXCEPTION 'At least one game is required';
  END IF;
  IF jsonb_typeof(p_prizes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_prizes) NOT BETWEEN 1 AND 3 THEN
    RAISE EXCEPTION 'Between one and three prizes are required';
  END IF;
  INSERT INTO tournament (tournament_name, start_date, end_date, number_of_stages, country, minimum_rank, sponsor_id, organizer_name)
  VALUES (p_name, p_start, p_end, p_stages, p_country, p_min_rank, p_sponsor, p_organizer)
  RETURNING tournament_id INTO p_tournament;

  IF cardinality(p_games) = 1 THEN
    INSERT INTO team_tournament (tournament_id, game_name) VALUES (p_tournament, p_games[1]);
  ELSE
    INSERT INTO alliance_tournament (tournament_id, number_of_games) VALUES (p_tournament, cardinality(p_games));
    INSERT INTO games_in_alliance_tournament (tournament_id, game_name) SELECT p_tournament, unnest(p_games);
  END IF;

  IF p_main_tournament IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_main_tournament
                      AND organizer_name = p_organizer AND start_date > p_end) THEN
      RAISE EXCEPTION 'The main tournament must be yours and start after this one ends';
    END IF;
    INSERT INTO tournament_prerequisites (main_tournament, sub_tournament, min_placement)
    VALUES (p_main_tournament, p_tournament, p_min_placement);
  END IF;

  FOR v_item, v_place IN SELECT * FROM jsonb_array_elements(p_prizes) WITH ORDINALITY LOOP
    INSERT INTO prize (type, amount, description)
    VALUES (v_item->>'type', (v_item->>'amount')::numeric,
            coalesce(v_item->>'description', p_name || ' - place ' || v_place))
    RETURNING prize_id INTO v_prize;
    INSERT INTO prizes_in_tournament (tournament_id, prize_id, placement) VALUES (p_tournament, v_prize, v_place);
  END LOOP;
END $$;
--> statement-breakpoint

-- Organizer records a result: winner, then lineup points (+25 win, -15 loss, never below 0)
CREATE OR REPLACE PROCEDURE sp_record_match_result(p_organizer varchar, p_match int, p_winner varchar)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "match" m JOIN tournament t USING (tournament_id)
                  WHERE m.match_id = p_match AND t.organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize match %', p_organizer, p_match;
  END IF;
  UPDATE teams_in_match SET winner = p_winner
   WHERE match_id = p_match AND winner IS NULL AND p_winner IN (team1, team2);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Result already recorded, or % does not play in match %', p_winner, p_match;
  END IF;
  UPDATE player p
     SET points = greatest(p.points + CASE WHEN x.team_name = p_winner THEN 25 ELSE -15 END, 0)
    FROM players_in_match pm
    JOIN (SELECT username, team_name FROM member WHERE status = 'accepted'
          UNION ALL SELECT username, team_name FROM leader) x USING (username)
   WHERE pm.match_id = p_match AND p.username = pm.username;
END $$;
--> statement-breakpoint

-- Organizer keeps the result (reject) or overturns it (uphold), moving the points to the other side
CREATE OR REPLACE PROCEDURE sp_resolve_dispute(p_organizer varchar, p_leader varchar, p_match int, p_uphold boolean)
LANGUAGE plpgsql AS $$
DECLARE
  v_new_winner varchar;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "match" m JOIN tournament t USING (tournament_id)
                  WHERE m.match_id = p_match AND t.organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize match %', p_organizer, p_match;
  END IF;
  UPDATE dispute SET status = CASE WHEN p_uphold THEN 'upheld' ELSE 'rejected' END
   WHERE leader_name = p_leader AND match_id = p_match AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending dispute by % for match %', p_leader, p_match;
  END IF;
  IF NOT p_uphold THEN
    RETURN;
  END IF;

  UPDATE teams_in_match SET winner = CASE WHEN winner = team1 THEN team2 ELSE team1 END
   WHERE match_id = p_match RETURNING winner INTO v_new_winner;
  -- undo the old +25 / -15 and apply the new one: a swing of 40 each way
  UPDATE player p
     SET points = greatest(p.points + CASE WHEN x.team_name = v_new_winner THEN 40 ELSE -40 END, 0)
    FROM players_in_match pm
    JOIN (SELECT username, team_name FROM member WHERE status = 'accepted'
          UNION ALL SELECT username, team_name FROM leader) x USING (username)
   WHERE pm.match_id = p_match AND p.username = pm.username;
  -- the other leader's dispute about the same result is now settled too
  UPDATE dispute SET status = 'rejected' WHERE match_id = p_match AND status = 'pending';
END $$;
--> statement-breakpoint

-- "Sign up, log in, log out, and change password" (all users)
CREATE OR REPLACE PROCEDURE sp_change_password(p_username varchar, p_new_password_hash text)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE users SET password = p_new_password_hash WHERE username = p_username;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User % does not exist', p_username;
  END IF;
END $$;
--> statement-breakpoint

-- Admin: "Create other administrator accounts"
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

-- Admin: "Ban or suspend violating players"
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

-- Organizer: "Publish final standings, and distribute prizes"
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

-- ---------- team and alliance rosters ----------

-- Member leaves their team (or withdraws a pending request); upcoming lineup spots are removed
CREATE OR REPLACE PROCEDURE sp_leave_team(p_player varchar)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE member SET team_name = NULL, status = NULL WHERE username = p_player AND team_name IS NOT NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% has no team to leave (a leader must hand over leadership first)', p_player;
  END IF;
  DELETE FROM players_in_match pm USING teams_in_match tm
   WHERE pm.match_id = tm.match_id AND tm.winner IS NULL AND pm.username = p_player;
END $$;
--> statement-breakpoint

-- Leader removes a member from their team
CREATE OR REPLACE PROCEDURE sp_remove_member(p_leader varchar, p_player varchar)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM member m JOIN leader l USING (team_name)
                  WHERE l.username = p_leader AND m.username = p_player AND m.status = 'accepted') THEN
    RAISE EXCEPTION '% is not a member of a team led by %', p_player, p_leader;
  END IF;
  CALL sp_leave_team(p_player);
END $$;
--> statement-breakpoint

-- Leader hands the team to an accepted member and becomes a member.
-- The team's disputes follow the leader role (ON UPDATE CASCADE).
CREATE OR REPLACE PROCEDURE sp_transfer_leadership(p_leader varchar, p_new_leader varchar)
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar;
BEGIN
  SELECT team_name INTO v_team FROM leader WHERE username = p_leader FOR UPDATE;
  DELETE FROM member WHERE username = p_new_leader AND team_name = v_team AND status = 'accepted';
  IF NOT FOUND THEN
    RAISE EXCEPTION '% is not a member of a team led by %', p_new_leader, p_leader;
  END IF;
  UPDATE leader SET username = p_new_leader WHERE username = p_leader;
  INSERT INTO member (username, team_name, status) VALUES (p_leader, v_team, 'accepted');
END $$;
--> statement-breakpoint

-- Team leader asks for their team to join an alliance
CREATE OR REPLACE PROCEDURE sp_request_join_alliance(p_leader varchar, p_alliance varchar)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM alliance WHERE alliance_name = p_alliance) THEN
    RAISE EXCEPTION 'Alliance % does not exist', p_alliance;
  END IF;
  UPDATE team t SET alliance_name = p_alliance, alliance_status = 'pending'
    FROM leader l
   WHERE l.username = p_leader AND t.team_name = l.team_name AND t.alliance_status IS DISTINCT FROM 'accepted';
  IF NOT FOUND THEN
    RAISE EXCEPTION '% must lead a team that is not already in an alliance', p_leader;
  END IF;
END $$;
--> statement-breakpoint

-- Alliance leader approves or rejects a team's request
CREATE OR REPLACE PROCEDURE sp_decide_alliance_request(p_leader varchar, p_team varchar, p_approve boolean)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE team t
     SET alliance_status = CASE WHEN p_approve THEN 'accepted' END,
         alliance_name = CASE WHEN p_approve THEN t.alliance_name END
    FROM alliance a JOIN leader l ON l.team_name = a.leading_team
   WHERE l.username = p_leader AND t.alliance_name = a.alliance_name
     AND t.team_name = p_team AND t.alliance_status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending request from % for an alliance led by %', p_team, p_leader;
  END IF;
END $$;
--> statement-breakpoint

-- A team leaves (its own leader) or is removed (alliance leader). The founding team cannot go.
CREATE OR REPLACE PROCEDURE sp_remove_from_alliance(p_leader varchar, p_team varchar)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE team t SET alliance_name = NULL, alliance_status = NULL
    FROM alliance a, leader l
   WHERE t.team_name = p_team AND a.alliance_name = t.alliance_name AND t.team_name <> a.leading_team
     AND l.username = p_leader AND l.team_name IN (t.team_name, a.leading_team);
  IF NOT FOUND THEN
    RAISE EXCEPTION '% cannot remove % from an alliance', p_leader, p_team;
  END IF;
END $$;
--> statement-breakpoint

-- ---------- matches ----------

-- Organizer schedules a match between two registered sides (match, teams_in_match).
-- Referee, venue, game and country rules are enforced by triggers.
CREATE OR REPLACE PROCEDURE sp_schedule_match(
  p_organizer varchar, p_tournament int, p_name varchar, p_time timestamp, p_round int,
  p_venue int, p_referee int, p_game varchar, p_team1 varchar, p_team2 varchar, INOUT p_match int DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE
  t tournament%ROWTYPE;
BEGIN
  SELECT * INTO t FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% does not organize tournament %', p_organizer, p_tournament;
  END IF;
  IF p_time::date NOT BETWEEN t.start_date AND t.end_date OR p_round NOT BETWEEN 1 AND t.number_of_stages THEN
    RAISE EXCEPTION 'Match time or round is outside the tournament';
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament) THEN
    -- one team from each of two different approved alliances
    IF (SELECT count(DISTINCT tm.alliance_name) FROM team tm
          JOIN alliances_in_tournament x ON x.alliance_name = tm.alliance_name
         WHERE x.tournament_id = p_tournament AND x.status = 'approved'
           AND tm.alliance_status = 'accepted' AND tm.team_name IN (p_team1, p_team2)) <> 2 THEN
      RAISE EXCEPTION 'The teams must belong to two different approved alliances';
    END IF;
  ELSIF (SELECT count(*) FROM teams_in_tournament
          WHERE tournament_id = p_tournament AND status = 'approved' AND team_name IN (p_team1, p_team2)) <> 2 THEN
    RAISE EXCEPTION 'Both teams must be approved for this tournament';
  END IF;

  INSERT INTO "match" (match_name, scheduled_time, round, tournament_id, venue_id, referee_id, game)
  VALUES (p_name, p_time, p_round, p_tournament, p_venue, p_referee, p_game)
  RETURNING match_id INTO p_match;
  INSERT INTO teams_in_match (match_id, team1, team2) VALUES (p_match, p_team1, p_team2);
END $$;
--> statement-breakpoint

-- Leader sets (or replaces) their team's lineup for an unplayed match
CREATE OR REPLACE PROCEDURE sp_set_lineup(p_leader varchar, p_match int, p_players varchar[])
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar;
  v_size int;
BEGIN
  SELECT l.team_name, g.team_size INTO v_team, v_size
    FROM leader l
    JOIN teams_in_match tm ON l.team_name IN (tm.team1, tm.team2)
    JOIN "match" m ON m.match_id = tm.match_id
    JOIN game g ON g.game_name = m.game
   WHERE l.username = p_leader AND tm.match_id = p_match AND tm.winner IS NULL;
  IF v_team IS NULL THEN
    RAISE EXCEPTION '% has no unplayed match %', p_leader, p_match;
  END IF;
  IF (SELECT count(DISTINCT x) FROM unnest(p_players) x) IS DISTINCT FROM v_size OR cardinality(p_players) <> v_size THEN
    RAISE EXCEPTION 'The lineup needs exactly % different players', v_size;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_players) x
              WHERE x NOT IN (SELECT username FROM member WHERE team_name = v_team AND status = 'accepted'
                              UNION ALL SELECT username FROM leader WHERE team_name = v_team)) THEN
    RAISE EXCEPTION 'Every player must belong to team %', v_team;
  END IF;

  DELETE FROM players_in_match
   WHERE match_id = p_match
     AND username IN (SELECT username FROM member WHERE team_name = v_team
                      UNION ALL SELECT username FROM leader WHERE team_name = v_team);
  INSERT INTO players_in_match (match_id, username) SELECT p_match, unnest(p_players);
END $$;
