-- =====================================================================
-- STORED PROCEDURES (the only file that defines procedures)
-- Every procedure checks that the caller is allowed to act; the backend passes
-- the logged-in username as the first argument. A raised exception undoes the call.
--
--   Rosters: sp_leave_team, sp_remove_member, sp_transfer_leadership,
--            sp_request_join_alliance, sp_decide_alliance_request, sp_remove_from_alliance,
--            sp_transfer_alliance_lead
--   Matches: sp_set_lineup, sp_auto_lineup, sp_calculate_standings,
--            sp_choose_alliance_team,
--            sp_build_round, sp_start_if_full, sp_advance_bracket, sp_close_registrations,
--            sp_complete_round, sp_start_tournament, sp_correct_result, sp_flip_result
--   Simple : sp_change_password, sp_create_admin, sp_request_join_team,
--            sp_decide_join_request, sp_invite_player, sp_cancel_invite, sp_respond_invite,
--            sp_decide_registration, sp_file_dispute
--   Complex: sp_create_team, sp_create_alliance, sp_register_tournament,
--            sp_create_tournament, sp_record_match_result, sp_resolve_dispute,
--            sp_ban_user, sp_delete_account, sp_distribute_prizes
--   Changes: sp_withdraw_registration, sp_update_tournament, sp_cancel_tournament,
--            sp_update_match, sp_lift_ban
--   Points : sp_apply_match_points (win streak multiplier), loss protection in sp_distribute_prizes,
--            dispute limit in sp_file_dispute (disputes_left)
--   Friendlies: sp_host_friendly, sp_respond_friendly, sp_cancel_friendly, sp_start_friendly,
--            sp_record_friendly_result, sp_confirm_friendly_result
-- =====================================================================

-- the older version only handled teams and named its parameter p_team
DROP PROCEDURE IF EXISTS sp_decide_registration(varchar, int, varchar, boolean);
--> statement-breakpoint
-- matches are now drawn automatically, so these no longer exist or changed their parameters
DROP PROCEDURE IF EXISTS sp_generate_bracket(varchar, int, timestamp, int);
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_schedule_match(varchar, int, varchar, timestamp, int, int, int, varchar, varchar, varchar, int);
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_delete_match(varchar, int);
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_update_match(varchar, int, timestamp, int, int);
--> statement-breakpoint

-- Is the player under a ban right now? While a ban runs the player counts as not in their team: they cannot
-- be put in a lineup, do not count towards a lineup or the team's size, and are never picked automatically.
-- (Also defined in migration 0022, which needs it before this file is re-applied.)
CREATE OR REPLACE FUNCTION is_banned(p_username varchar) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM banned_users WHERE username = p_username
                    AND start_date <= localtimestamp AND end_date > localtimestamp)
$$;
--> statement-breakpoint

-- names for error messages: users see names, never ids
CREATE OR REPLACE FUNCTION tournament_label(p_tournament int) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT tournament_name::text FROM tournament WHERE tournament_id = p_tournament), 'this tournament')
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION match_label(p_match int) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT match_name::text FROM "match" WHERE match_id = p_match), 'this match')
$$;
--> statement-breakpoint

-- The name of another unfinished tournament, with overlapping dates, that this side is already in
-- (registered or approved; p_approved_only for approved only), or NULL. A side is a team
-- (p_alliance NULL) or an alliance, which brings along its accepted teams. A team also brings its alliance.
CREATE OR REPLACE FUNCTION schedule_clash(p_tournament int, p_team varchar, p_alliance varchar, p_approved_only boolean)
RETURNS text LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN (
  WITH me AS (SELECT start_date, end_date FROM tournament WHERE tournament_id = p_tournament),
  teams AS (
    SELECT team_name FROM team WHERE p_alliance IS NOT NULL AND alliance_name = p_alliance AND alliance_status = 'accepted'
    UNION SELECT p_team WHERE p_team IS NOT NULL),
  alliances AS (
    SELECT p_alliance AS alliance_name WHERE p_alliance IS NOT NULL
    UNION SELECT alliance_name FROM team WHERE team_name = p_team AND alliance_status = 'accepted')
  SELECT o.tournament_name::text
    FROM tournament o, me
   WHERE o.tournament_id <> p_tournament
     AND o.start_date <= me.end_date AND me.start_date <= o.end_date
     AND NOT EXISTS (SELECT 1 FROM prizes_in_tournament pt WHERE pt.tournament_id = o.tournament_id AND pt.status = 'distributed')
     AND (EXISTS (SELECT 1 FROM teams_in_tournament x WHERE x.tournament_id = o.tournament_id
                     AND x.team_name IN (SELECT team_name FROM teams)
                     AND x.status IN ('approved', CASE WHEN p_approved_only THEN 'approved' ELSE 'pending' END))
          OR EXISTS (SELECT 1 FROM alliances_in_tournament x WHERE x.tournament_id = o.tournament_id
                     AND x.alliance_name IN (SELECT alliance_name FROM alliances)
                     AND x.status IN ('approved', CASE WHEN p_approved_only THEN 'approved' ELSE 'pending' END)))
   ORDER BY o.start_date LIMIT 1);
END $$;
--> statement-breakpoint

-- Player asks to join a team
CREATE OR REPLACE PROCEDURE sp_request_join_team(p_player varchar, p_team varchar)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM team WHERE team_name = p_team) THEN
    RAISE EXCEPTION 'Team % does not exist', p_team;
  END IF;
  IF EXISTS (SELECT 1 FROM team WHERE team_name = p_team AND status = 'disbanded') THEN
    RAISE EXCEPTION 'Team % was disbanded', p_team;
  END IF;
  -- one request at a time: the player cancels it before asking another team
  IF EXISTS (SELECT 1 FROM member WHERE username = p_player AND status = 'pending') THEN
    RAISE EXCEPTION 'You already asked to join %; cancel that request first',
      (SELECT team_name FROM member WHERE username = p_player);
  END IF;
  UPDATE member SET team_name = p_team, status = 'pending'
   WHERE username = p_player AND status IS NULL;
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
  -- the player is in a team now: every invite they had is gone
  IF p_approve THEN
    DELETE FROM invite WHERE username = p_player;
  END IF;
END $$;
--> statement-breakpoint

-- ---------- invites (Team Invites Player) ----------

-- Team leader invites a player who is not in a team (a player with a pending join request elsewhere counts as
-- not in a team). One invite per team and player.
CREATE OR REPLACE PROCEDURE sp_invite_player(p_leader varchar, p_player varchar)
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar := (SELECT l.team_name FROM leader l JOIN team t USING (team_name)
                      WHERE l.username = p_leader AND t.status = 'active');
BEGIN
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'Only a team leader can invite players';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM player WHERE username = p_player AND status = 'active') THEN
    RAISE EXCEPTION '% is not an active player', p_player;
  END IF;
  IF EXISTS (SELECT 1 FROM leader WHERE username = p_player)
     OR EXISTS (SELECT 1 FROM member WHERE username = p_player AND status = 'accepted') THEN
    RAISE EXCEPTION '% is already in a team', p_player;
  END IF;
  IF EXISTS (SELECT 1 FROM invite WHERE team_name = v_team AND username = p_player) THEN
    RAISE EXCEPTION '% was already invited to %', p_player, v_team;
  END IF;
  INSERT INTO invite (team_name, username) VALUES (v_team, p_player);
END $$;
--> statement-breakpoint

-- Team leader withdraws an invite their team sent
CREATE OR REPLACE PROCEDURE sp_cancel_invite(p_leader varchar, p_player varchar)
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM invite i USING leader l
   WHERE l.username = p_leader AND i.team_name = l.team_name AND i.username = p_player;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Your team has not invited %', p_player;
  END IF;
END $$;
--> statement-breakpoint

-- Player accepts or declines an invite. Accepting joins the team (a pending join request elsewhere is replaced)
-- and deletes every invite the player had; declining deletes that invite.
CREATE OR REPLACE PROCEDURE sp_respond_invite(p_player varchar, p_team varchar, p_accept boolean)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM invite WHERE team_name = p_team AND username = p_player) THEN
    RAISE EXCEPTION 'No invite from % for %', p_team, p_player;
  END IF;
  IF NOT p_accept THEN
    DELETE FROM invite WHERE team_name = p_team AND username = p_player;
    RETURN;
  END IF;
  UPDATE member SET team_name = p_team, status = 'accepted'
   WHERE username = p_player AND status IS DISTINCT FROM 'accepted';
  IF NOT FOUND THEN
    RAISE EXCEPTION '% is already in a team', p_player;
  END IF;
  DELETE FROM invite WHERE username = p_player;
END $$;
--> statement-breakpoint

-- Organizer approves or rejects a team or alliance registration
CREATE OR REPLACE PROCEDURE sp_decide_registration(p_organizer varchar, p_tournament int, p_participant varchar, p_approve boolean)
LANGUAGE plpgsql AS $$
DECLARE
  v_status text := CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  IF p_approve AND (EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND start_date <= current_date)
                    OR EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament)) THEN
    RAISE EXCEPTION 'The tournament has started; registrations are closed';
  END IF;
  -- dates may have been edited since the registration: the side may not be approved in two overlapping tournaments
  IF p_approve THEN
    DECLARE
      v_alliance_t boolean := EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament);
      v_clash text;
    BEGIN
      v_clash := schedule_clash(p_tournament, CASE WHEN v_alliance_t THEN NULL ELSE p_participant END,
                                CASE WHEN v_alliance_t THEN p_participant END, true);
      IF v_clash IS NOT NULL THEN
        RAISE EXCEPTION '% is already approved in %, whose dates overlap', p_participant, v_clash;
      END IF;
      -- players may have left since the registration
      v_clash := side_cannot_field(p_tournament, p_participant);
      IF v_clash IS NOT NULL THEN
        RAISE EXCEPTION '%', v_clash;
      END IF;
    END;
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament) THEN
    UPDATE alliances_in_tournament SET status = v_status
     WHERE tournament_id = p_tournament AND alliance_name = p_participant AND status = 'pending';
  ELSE
    UPDATE teams_in_tournament SET status = v_status
     WHERE tournament_id = p_tournament AND team_name = p_participant AND status = 'pending';
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending registration for % in %', p_participant, tournament_label(p_tournament);
  END IF;
  IF p_approve THEN
    CALL sp_start_if_full(p_tournament);
  END IF;
END $$;
--> statement-breakpoint

-- Disputes a team can still file in a tournament: 1, used by any dispute it filed there, even an upheld one.
-- Each dispute records its team, so the count stays with the team when its leader changes.
-- (plpgsql, so that on a new database it can be created before migration 0018 adds dispute.team_name)
CREATE OR REPLACE FUNCTION disputes_left(p_team varchar, p_tournament int) RETURNS int
LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN (SELECT greatest(1 - count(*), 0)::int
            FROM dispute d JOIN "match" m USING (match_id)
           WHERE d.team_name = p_team AND m.tournament_id = p_tournament);
END $$;
--> statement-breakpoint

-- Leader disputes the result of a match their team lost: one dispute per team per tournament, whatever
-- the organizer decides.
CREATE OR REPLACE PROCEDURE sp_file_dispute(p_leader varchar, p_match int, p_description text)
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar := (SELECT team_name FROM leader WHERE username = p_leader);
  v_tournament int := (SELECT tournament_id FROM "match" WHERE match_id = p_match);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM leader l JOIN teams_in_match tm ON l.team_name IN (tm.team1, tm.team2)
                  WHERE l.username = p_leader AND tm.match_id = p_match AND tm.winner IS NOT NULL) THEN
    RAISE EXCEPTION 'Only a leader of a team in a finished match can dispute it';
  END IF;
  IF EXISTS (SELECT 1 FROM teams_in_match WHERE match_id = p_match AND winner = v_team) THEN
    RAISE EXCEPTION '% won %; only the losing team can dispute the result', v_team, match_label(p_match);
  END IF;
  IF EXISTS (SELECT 1 FROM "match" m JOIN prizes_in_tournament pt USING (tournament_id)
              WHERE m.match_id = p_match AND pt.status = 'distributed') THEN
    RAISE EXCEPTION 'Prizes were already distributed; results are final';
  END IF;
  -- a result can only be overturned while the rounds drawn from it are unplayed
  IF EXISTS (SELECT 1 FROM "match" m
               JOIN "match" later ON later.tournament_id = m.tournament_id AND later.round > m.round
               JOIN teams_in_match x ON x.match_id = later.match_id
              WHERE m.match_id = p_match AND x.winner IS NOT NULL) THEN
    RAISE EXCEPTION 'A later round has already been played; this result can no longer be disputed';
  END IF;
  IF coalesce(btrim(p_description), '') = '' THEN
    RAISE EXCEPTION 'A description is required';
  END IF;
  IF EXISTS (SELECT 1 FROM dispute WHERE team_name = v_team AND match_id = p_match) THEN
    RAISE EXCEPTION '% has already disputed %', v_team, match_label(p_match);
  END IF;
  IF disputes_left(v_team, v_tournament) = 0 THEN
    RAISE EXCEPTION '% has already used its dispute in %', v_team, tournament_label(v_tournament);
  END IF;
  INSERT INTO dispute (leader_name, team_name, match_id, description) VALUES (p_leader, v_team, p_match, p_description);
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
  DELETE FROM invite WHERE username = p_player;  -- they lead a team now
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
  v_clash text;
BEGIN
  SELECT team_name INTO v_team FROM leader WHERE username = p_leader;
  IF v_team IS NULL THEN
    RAISE EXCEPTION '% is not a team leader', p_leader;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND start_date > current_date) THEN
    RAISE EXCEPTION 'Registration is closed or the tournament does not exist';
  END IF;
  IF EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND has_prerequisites) THEN
    RAISE EXCEPTION 'Participants enter this tournament only through its qualifiers';
  END IF;
  IF EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament) THEN
    RAISE EXCEPTION '% has already started; registration is closed', tournament_label(p_tournament);
  END IF;
  -- every place (2 ^ stages) is already approved
  IF (SELECT power(2, number_of_stages) FROM tournament WHERE tournament_id = p_tournament)
     <= (SELECT count(*) FROM teams_in_tournament WHERE tournament_id = p_tournament AND status = 'approved')
      + (SELECT count(*) FROM alliances_in_tournament WHERE tournament_id = p_tournament AND status = 'approved') THEN
    RAISE EXCEPTION 'The tournament is full';
  END IF;
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament) THEN
    SELECT alliance_name INTO v_alliance FROM alliance WHERE leading_team = v_team;
    IF v_alliance IS NULL THEN
      RAISE EXCEPTION 'Only an alliance leader can register for an alliance tournament';
    END IF;
    v_clash := schedule_clash(p_tournament, NULL, v_alliance, false);
    IF v_clash IS NOT NULL THEN
      RAISE EXCEPTION '% (or one of its teams) is already in %, whose dates overlap', v_alliance, v_clash;
    END IF;
    v_clash := side_cannot_field(p_tournament, v_alliance);
    IF v_clash IS NOT NULL THEN
      RAISE EXCEPTION '%', v_clash;
    END IF;
    INSERT INTO alliances_in_tournament (tournament_id, alliance_name) VALUES (p_tournament, v_alliance);
  ELSE
    v_clash := schedule_clash(p_tournament, v_team, NULL, false);
    IF v_clash IS NOT NULL THEN
      RAISE EXCEPTION '% (or its alliance) is already in %, whose dates overlap', v_team, v_clash;
    END IF;
    v_clash := side_cannot_field(p_tournament, v_team);
    IF v_clash IS NOT NULL THEN
      RAISE EXCEPTION '%', v_clash;
    END IF;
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
DROP PROCEDURE IF EXISTS sp_create_tournament(varchar, varchar, date, date, int, varchar, int, int, varchar[], jsonb, int, int, int);
--> statement-breakpoint
-- p_has_prerequisites: participants enter only through qualifiers, so nobody registers directly.
CREATE OR REPLACE PROCEDURE sp_create_tournament(
  p_organizer varchar, p_name varchar, p_start date, p_end date, p_stages int, p_country varchar,
  p_min_rank int, p_sponsor int, p_games varchar[], p_prizes jsonb,
  p_main_tournament int, p_min_placement int, p_has_prerequisites boolean, INOUT p_tournament int DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE
  v_prize int;
  v_item jsonb;
  v_place bigint;
  m tournament%ROWTYPE;
  v_taken int;
BEGIN
  IF p_main_tournament IS NOT NULL THEN
    SELECT * INTO m FROM tournament WHERE tournament_id = p_main_tournament AND organizer_name = p_organizer FOR UPDATE;
    IF m.tournament_id IS NULL OR m.start_date <= p_end THEN
      RAISE EXCEPTION 'The main tournament must be yours and start after this one ends';
    END IF;
    IF NOT m.has_prerequisites THEN
      RAISE EXCEPTION '% does not take qualifiers', m.tournament_name;
    END IF;
    IF EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_main_tournament) THEN
      RAISE EXCEPTION '% has already been drawn', m.tournament_name;
    END IF;
    -- the places qualifiers send may not exceed the places of the main tournament
    SELECT coalesce(sum(min_placement), 0) INTO v_taken FROM tournament_prerequisites WHERE main_tournament = p_main_tournament;
    IF v_taken + p_min_placement > power(2, m.number_of_stages) THEN
      RAISE EXCEPTION '% has % places and qualifiers already fill %; at most % can qualify from this one',
        m.tournament_name, power(2, m.number_of_stages)::int, v_taken, greatest(power(2, m.number_of_stages)::int - v_taken, 0);
    END IF;
    IF p_min_placement > power(2, p_stages) THEN
      RAISE EXCEPTION 'This tournament has only % places, so at most % can qualify', power(2, p_stages)::int, power(2, p_stages)::int;
    END IF;
  END IF;
  -- registration closes on the start date, so a tournament starting today or earlier could never fill
  IF p_start <= current_date OR p_end < p_start THEN
    RAISE EXCEPTION 'The tournament must start after today and end on or after its start';
  END IF;
  IF coalesce(cardinality(p_games), 0) = 0 THEN
    RAISE EXCEPTION 'At least one game is required';
  END IF;
  IF jsonb_typeof(p_prizes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_prizes) NOT BETWEEN 1 AND 3 THEN
    RAISE EXCEPTION 'Between one and three prizes are required';
  END IF;
  INSERT INTO tournament (tournament_name, start_date, end_date, number_of_stages, country, minimum_rank, sponsor_id,
                          organizer_name, has_prerequisites)
  VALUES (p_name, p_start, p_end, p_stages, p_country, p_min_rank, p_sponsor, p_organizer, coalesce(p_has_prerequisites, false))
  RETURNING tournament_id INTO p_tournament;

  IF cardinality(p_games) = 1 THEN
    INSERT INTO team_tournament (tournament_id, game_name) VALUES (p_tournament, p_games[1]);
  ELSE
    INSERT INTO alliance_tournament (tournament_id, number_of_games) VALUES (p_tournament, cardinality(p_games));
    INSERT INTO games_in_alliance_tournament (tournament_id, game_name) SELECT p_tournament, unnest(p_games);
  END IF;

  IF p_main_tournament IS NOT NULL THEN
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

-- Organizer replaces the prizes (1st, 2nd, 3rd place; same format as sp_create_tournament) before the
-- tournament starts. A qualifier keeps its qualification prizes: the triggers check them at commit.
CREATE OR REPLACE PROCEDURE sp_update_prizes(p_organizer varchar, p_tournament int, p_prizes jsonb)
LANGUAGE plpgsql AS $$
DECLARE
  t tournament%ROWTYPE;
  v_old int[];
  v_prize int;
  v_item jsonb;
  v_place bigint;
BEGIN
  SELECT * INTO t FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer FOR UPDATE;
  IF t.tournament_id IS NULL THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  IF t.start_date <= current_date OR EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament) THEN
    RAISE EXCEPTION 'The prizes of % can only change before it starts', t.tournament_name;
  END IF;
  IF jsonb_typeof(p_prizes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_prizes) NOT BETWEEN 1 AND 3 THEN
    RAISE EXCEPTION 'Between one and three prizes are required';
  END IF;
  IF jsonb_array_length(p_prizes) > power(2, t.number_of_stages) THEN
    RAISE EXCEPTION '% has only % places', t.tournament_name, power(2, t.number_of_stages)::int;
  END IF;
  SELECT array_agg(prize_id) INTO v_old FROM prizes_in_tournament WHERE tournament_id = p_tournament;
  DELETE FROM prizes_in_tournament WHERE tournament_id = p_tournament;
  DELETE FROM prize WHERE prize_id = ANY (v_old);
  FOR v_item, v_place IN SELECT * FROM jsonb_array_elements(p_prizes) WITH ORDINALITY LOOP
    INSERT INTO prize (type, amount, description)
    VALUES (v_item->>'type', (v_item->>'amount')::numeric,
            coalesce(v_item->>'description', t.tournament_name || ' - place ' || v_place))
    RETURNING prize_id INTO v_prize;
    INSERT INTO prizes_in_tournament (tournament_id, prize_id, placement) VALUES (p_tournament, v_prize, v_place);
  END LOOP;
END $$;
--> statement-breakpoint

-- Placements calculated from the knockout results. A side is a team, or an alliance in alliance tournaments.
-- Final (last round): winner 1st, loser 2nd. Third-place match (last round, between semi-final losers): 3rd, 4th.
-- A side knocked out in an earlier round r gets place 2^(stages - r) + 1 (shared, e.g. 5th).
CREATE OR REPLACE PROCEDURE sp_calculate_standings(p_organizer varchar, p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE
  v_stages int;
  v_games int;
  v_alliance boolean;
  v_side record;
  v_place int;
BEGIN
  SELECT number_of_stages INTO v_stages FROM tournament
   WHERE tournament_id = p_tournament AND organizer_name = p_organizer FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  IF EXISTS (SELECT 1 FROM prizes_in_tournament WHERE tournament_id = p_tournament AND status = 'distributed') THEN
    RAISE EXCEPTION 'Prizes were already distributed; the standings are final';
  END IF;
  SELECT number_of_games INTO v_games FROM alliance_tournament WHERE tournament_id = p_tournament;
  v_alliance := FOUND;
  v_games := coalesce(v_games, 1);
  IF NOT EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament)
     OR EXISTS (SELECT 1 FROM "match" m JOIN teams_in_match tm USING (match_id)
                 WHERE m.tournament_id = p_tournament AND tm.winner IS NULL) THEN
    RAISE EXCEPTION 'Every match of the tournament needs a result first';
  END IF;

  -- one row per side per round: did it win that pairing?
  DROP TABLE IF EXISTS tmp_results;
  CREATE TEMP TABLE tmp_results ON COMMIT DROP AS
  WITH sides AS (
    SELECT m.round, m.match_id,
           CASE WHEN v_alliance THEN a.alliance_name ELSE a.team_name END AS side,
           CASE WHEN v_alliance THEN b.alliance_name ELSE b.team_name END AS opponent,
           (tm.winner = a.team_name)::int AS won
      FROM "match" m
      JOIN teams_in_match tm USING (match_id)
      JOIN team a ON a.team_name IN (tm.team1, tm.team2)
      JOIN team b ON b.team_name IN (tm.team1, tm.team2) AND b.team_name <> a.team_name
     WHERE m.tournament_id = p_tournament)
  SELECT round, side, opponent, sum(won) > v_games / 2 AS won, sum(1 - won) > v_games / 2 AS lost
    FROM sides GROUP BY round, side, opponent;

  IF EXISTS (SELECT 1 FROM tmp_results WHERE NOT won AND NOT lost) THEN
    RAISE EXCEPTION 'A pairing is not decided yet: more games must be played';
  END IF;
  IF (SELECT count(*) FROM tmp_results r WHERE round = v_stages AND won
        AND NOT EXISTS (SELECT 1 FROM tmp_results e WHERE e.side = r.side AND e.round < v_stages AND e.lost)) <> 1 THEN
    RAISE EXCEPTION 'The final (round %) has not been played', v_stages;
  END IF;
  IF (SELECT count(*) FROM tmp_results WHERE round = v_stages - 1 AND lost) = 2
     AND NOT EXISTS (SELECT 1 FROM tmp_results r WHERE r.round = v_stages
                       AND EXISTS (SELECT 1 FROM tmp_results e WHERE e.side = r.side AND e.round = v_stages - 1 AND e.lost)) THEN
    RAISE EXCEPTION 'Play the third-place match between the semi-final losers first';
  END IF;

  IF v_alliance THEN
    UPDATE alliances_in_tournament SET placement = NULL WHERE tournament_id = p_tournament;
  ELSE
    UPDATE teams_in_tournament SET placement = NULL WHERE tournament_id = p_tournament;
  END IF;

  FOR v_side IN
    SELECT side,
           bool_or(round = v_stages) AS in_last,
           bool_or(round = v_stages AND won) AS won_last,
           bool_or(round < v_stages AND lost) AS lost_before,
           bool_or(round = v_stages - 1 AND lost) AS lost_semi,
           max(round) FILTER (WHERE lost) AS out_round
      FROM tmp_results GROUP BY side
  LOOP
    v_place := CASE
      WHEN v_side.in_last AND NOT v_side.lost_before THEN CASE WHEN v_side.won_last THEN 1 ELSE 2 END
      WHEN v_side.in_last THEN CASE WHEN v_side.won_last THEN 3 ELSE 4 END
      WHEN v_side.lost_semi THEN 3  -- only one semi-final loser (a bye in the other semi-final)
      ELSE power(2, v_stages - v_side.out_round)::int + 1
    END;
    IF v_alliance THEN
      UPDATE alliances_in_tournament SET placement = v_place
       WHERE tournament_id = p_tournament AND alliance_name = v_side.side AND status = 'approved';
    ELSE
      UPDATE teams_in_tournament SET placement = v_place
       WHERE tournament_id = p_tournament AND team_name = v_side.side AND status = 'approved';
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint

-- ---------- player points per match ----------
-- Wins in a row a player had before p_match (results ordered by match time), stopping at the first loss.
CREATE OR REPLACE FUNCTION win_streak_before(p_username varchar, p_match int) RETURNS int
LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_time timestamp := (SELECT scheduled_time FROM "match" WHERE match_id = p_match);
  v_won boolean;
  v_streak int := 0;
BEGIN
  FOR v_won IN
    SELECT pm.won FROM players_in_match pm JOIN "match" m USING (match_id)
     WHERE pm.username = p_username AND pm.won IS NOT NULL AND pm.match_id <> p_match
       AND (m.scheduled_time, m.match_id) < (v_time, p_match)
     ORDER BY m.scheduled_time DESC, m.match_id DESC
  LOOP
    EXIT WHEN NOT v_won;
    v_streak := v_streak + 1;
  END LOOP;
  RETURN v_streak;
END $$;
--> statement-breakpoint

-- The player's current win streak (wins in a row up to their latest result).
CREATE OR REPLACE FUNCTION player_win_streak(p_username varchar) RETURNS int
LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_won boolean;
  v_streak int := 0;
BEGIN
  FOR v_won IN
    SELECT pm.won FROM players_in_match pm JOIN "match" m USING (match_id)
     WHERE pm.username = p_username AND pm.won IS NOT NULL
     ORDER BY m.scheduled_time DESC, m.match_id DESC
  LOOP
    EXIT WHEN NOT v_won;
    v_streak := v_streak + 1;
  END LOOP;
  RETURN v_streak;
END $$;
--> statement-breakpoint

-- Multiplier on the win points of the p_wins-th win in a row: x1 for the first two, x1.1 for the third,
-- 0.1 more for each further win, at most x1.5 (from the seventh). A loss starts the count again.
CREATE OR REPLACE FUNCTION streak_multiplier(p_wins int) RETURNS numeric
LANGUAGE sql IMMUTABLE AS $$
  SELECT least(1 + 0.1 * greatest(p_wins - 2, 0), 1.5)
$$;
--> statement-breakpoint

-- Gives the lineup of a match with a result its points: 25 for a win (times the win streak multiplier),
-- -15 for a loss, never below 0. Stores the outcome and the points actually given on players_in_match, so
-- a changed result can take back exactly that amount. Players no longer in either team are left out.
CREATE OR REPLACE PROCEDURE sp_apply_match_points(p_match int)
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  v_old int;
  v_new int;
BEGIN
  FOR r IN
    SELECT pm.username, (x.team_name = tm.winner) AS won
      FROM players_in_match pm
      JOIN teams_in_match tm USING (match_id)
      JOIN (SELECT username, team_name FROM member WHERE status = 'accepted'
            UNION ALL SELECT username, team_name FROM leader) x
        ON x.username = pm.username AND x.team_name IN (tm.team1, tm.team2)
     WHERE pm.match_id = p_match AND tm.winner IS NOT NULL
  LOOP
    SELECT points INTO v_old FROM player WHERE username = r.username FOR UPDATE;
    v_new := greatest(v_old + CASE WHEN r.won
                                   THEN round(25 * streak_multiplier(win_streak_before(r.username, p_match) + 1))::int
                                   ELSE -15 END, 0);
    UPDATE player SET points = v_new WHERE username = r.username;
    UPDATE players_in_match SET won = r.won, points_change = v_new - v_old
     WHERE match_id = p_match AND username = r.username;
  END LOOP;
END $$;
--> statement-breakpoint

-- Organizer records a result: winner, then lineup points (sp_apply_match_points).
-- Short lineups (after a ban, or a player leaving) are first topped up from the team's free players. A team
-- that still cannot field a full lineup forfeits: only the other team can be recorded as the winner. When
-- neither team can field one, no result can be recorded.
CREATE OR REPLACE PROCEDURE sp_record_match_result(p_organizer varchar, p_match int, p_winner varchar)
LANGUAGE plpgsql AS $$
DECLARE
  tm teams_in_match%ROWTYPE;
  v_size int;
  v_short1 boolean;
  v_short2 boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "match" m JOIN tournament t USING (tournament_id)
                  WHERE m.match_id = p_match AND t.organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, match_label(p_match);
  END IF;
  IF EXISTS (SELECT 1 FROM "match" WHERE match_id = p_match AND scheduled_time > localtimestamp AND NOT completed) THEN
    RAISE EXCEPTION '% has not been played yet', match_label(p_match);
  END IF;
  SELECT * INTO tm FROM teams_in_match WHERE match_id = p_match;
  IF tm.winner IS NULL THEN
    CALL sp_auto_lineup(p_match, tm.team1);
    CALL sp_auto_lineup(p_match, tm.team2);
  END IF;
  v_size := (SELECT g.team_size FROM "match" m JOIN game g ON g.game_name = m.game WHERE m.match_id = p_match);
  v_short1 := lineup_count(p_match, tm.team1) < v_size;
  v_short2 := lineup_count(p_match, tm.team2) < v_size;
  IF v_short1 AND v_short2 THEN
    RAISE EXCEPTION 'Neither % nor % has enough players free to field a full lineup for %',
      tm.team1, tm.team2, match_label(p_match);
  END IF;
  IF (v_short1 AND p_winner = tm.team1) OR (v_short2 AND p_winner = tm.team2) THEN
    RAISE EXCEPTION '% cannot field a full lineup and forfeits %: record % as the winner', p_winner,
      match_label(p_match), CASE WHEN p_winner = tm.team1 THEN tm.team2 ELSE tm.team1 END;
  END IF;
  -- a pending dispute on an earlier round could still change who plays here
  IF EXISTS (SELECT 1 FROM "match" m
               JOIN "match" earlier ON earlier.tournament_id = m.tournament_id AND earlier.round < m.round
               JOIN dispute d ON d.match_id = earlier.match_id AND d.status = 'pending'
              WHERE m.match_id = p_match) THEN
    RAISE EXCEPTION 'Decide the pending disputes of earlier rounds first';
  END IF;
  UPDATE teams_in_match SET winner = p_winner
   WHERE match_id = p_match AND winner IS NULL AND p_winner IN (team1, team2);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The result is already recorded, or % does not play in %', p_winner, match_label(p_match);
  END IF;
  CALL sp_apply_match_points(p_match);
  DECLARE v_next int;
  BEGIN
    SELECT tournament_id INTO v_next FROM "match" WHERE match_id = p_match;
    CALL sp_advance_bracket(v_next);
  END;
END $$;
--> statement-breakpoint

-- Organizer keeps the result (reject) or overturns it (uphold), moving the points to the other side
CREATE OR REPLACE PROCEDURE sp_resolve_dispute(p_organizer varchar, p_leader varchar, p_match int, p_uphold boolean)
LANGUAGE plpgsql AS $$
DECLARE
  v_tournament int := (SELECT tournament_id FROM "match" WHERE match_id = p_match);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "match" m JOIN tournament t USING (tournament_id)
                  WHERE m.match_id = p_match AND t.organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, match_label(p_match);
  END IF;
  UPDATE dispute SET status = CASE WHEN p_uphold THEN 'upheld' ELSE 'rejected' END
   WHERE leader_name = p_leader AND match_id = p_match AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending dispute by % about %', p_leader, match_label(p_match);
  END IF;
  IF NOT p_uphold THEN
    -- the last dispute decided lets the next round be drawn
    CALL sp_advance_bracket(v_tournament);
    RETURN;
  END IF;
  -- the other leader's dispute about the same result is settled too (first, so the next round can be drawn)
  UPDATE dispute SET status = 'rejected' WHERE match_id = p_match AND status = 'pending';
  CALL sp_flip_result(p_match);
END $$;
--> statement-breakpoint

-- Organizer fixes a result recorded with the wrong winner. Allowed while no later round has a result
-- and the prizes are not distributed; a pending dispute about the match is decided instead.
CREATE OR REPLACE PROCEDURE sp_correct_result(p_organizer varchar, p_match int, p_winner varchar)
LANGUAGE plpgsql AS $$
DECLARE tm teams_in_match%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "match" m JOIN tournament t USING (tournament_id)
                  WHERE m.match_id = p_match AND t.organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, match_label(p_match);
  END IF;
  SELECT * INTO tm FROM teams_in_match WHERE match_id = p_match;
  IF tm.winner IS NULL THEN
    RAISE EXCEPTION '% has no result to correct', match_label(p_match);
  END IF;
  IF p_winner NOT IN (tm.team1, tm.team2) THEN
    RAISE EXCEPTION '% does not play in %', p_winner, match_label(p_match);
  END IF;
  IF p_winner = tm.winner THEN
    RAISE EXCEPTION '% is already the winner of %', p_winner, match_label(p_match);
  END IF;
  IF EXISTS (SELECT 1 FROM dispute WHERE match_id = p_match AND status = 'pending') THEN
    RAISE EXCEPTION '% has a pending dispute; uphold or reject it instead', match_label(p_match);
  END IF;
  CALL sp_flip_result(p_match);
END $$;
--> statement-breakpoint

-- Swaps the winner of a played match: takes back the points it gave, gives the new ones, and redraws the rounds
-- drawn from it. Used when a dispute is upheld or a result is corrected; never by a user directly.
CREATE OR REPLACE PROCEDURE sp_flip_result(p_match int)
LANGUAGE plpgsql AS $$
DECLARE
  v_new_winner varchar;
  v_tournament int;
BEGIN
  SELECT tournament_id INTO v_tournament FROM "match" WHERE match_id = p_match;
  PERFORM 1 FROM tournament WHERE tournament_id = v_tournament FOR UPDATE;
  IF EXISTS (SELECT 1 FROM prizes_in_tournament WHERE tournament_id = v_tournament AND status = 'distributed') THEN
    RAISE EXCEPTION 'Prizes were already distributed; the result cannot be changed';
  END IF;
  -- later rounds were drawn from this result: redraw them, unless one was already played
  IF EXISTS (SELECT 1 FROM "match" m
               JOIN "match" later ON later.tournament_id = m.tournament_id AND later.round > m.round
               JOIN teams_in_match x ON x.match_id = later.match_id
              WHERE m.match_id = p_match AND x.winner IS NOT NULL) THEN
    RAISE EXCEPTION 'A later round has already been played';
  END IF;
  DELETE FROM "match" later USING "match" m
   WHERE m.match_id = p_match AND later.tournament_id = m.tournament_id AND later.round > m.round;

  UPDATE teams_in_match SET winner = CASE WHEN winner = team1 THEN team2 ELSE team1 END
   WHERE match_id = p_match RETURNING winner INTO v_new_winner;
  -- take back exactly what the old result gave, then give the points of the new one
  UPDATE player p SET points = greatest(p.points - pm.points_change, 0)
    FROM players_in_match pm
   WHERE pm.match_id = p_match AND pm.points_change IS NOT NULL AND p.username = pm.username;
  UPDATE players_in_match SET won = NULL, points_change = NULL WHERE match_id = p_match;
  CALL sp_apply_match_points(p_match);
  CALL sp_advance_bracket(v_tournament);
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

-- Admin: "Ban or suspend violating players" (players only: organizers and admins cannot be banned)
-- Touches: admin, users, player, banned_users, leader, member, players_in_match, match, teams_in_match,
-- players_in_friendly, friendly_match.
-- 1. A team leader hands the team over first: to p_new_leader, or else to the active member with the most
--    points who is not banned during this ban. The new leader keeps the team when the ban ends or is lifted,
--    and leads the alliance too when the team is its leading team. With no one able to take over, the
--    banned player stays leader.
-- 2. While the ban runs the player counts as not in their team (is_banned): no lineup can take them, and
--    they do not count towards lineups or the team's size. A ban that starts now takes them out of the lineup
--    of every tournament match and friendly that has no result yet, whatever its date, and each of those
--    lineups is topped up from the team's free players (sp_auto_lineup, sp_auto_friendly_lineup). Their
--    leader can pick them again once the ban is over.
-- Returns the new leader (NULL if none), the lineup places removed, and how many of those lineups are still
-- short because the team has no free player left (its leader completes them, or the team forfeits the match).
DROP PROCEDURE IF EXISTS sp_ban_user(varchar, varchar, timestamp, timestamp, int);
--> statement-breakpoint
CREATE OR REPLACE PROCEDURE sp_ban_user(
  p_admin varchar, p_username varchar, p_start timestamp, p_end timestamp,
  INOUT p_new_leader varchar DEFAULT NULL, INOUT p_removed int DEFAULT 0, INOUT p_short int DEFAULT 0)
LANGUAGE plpgsql AS $$
DECLARE
  v_led varchar := (SELECT team_name FROM leader WHERE username = p_username);
  v_team varchar;
  v_ids int[];
  v_teams varchar[];
  i int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin WHERE username = p_admin) THEN
    RAISE EXCEPTION '% is not an administrator', p_admin;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM player WHERE username = p_username) THEN
    RAISE EXCEPTION '% is not a player', p_username;
  END IF;
  IF EXISTS (SELECT 1 FROM player WHERE username = p_username AND status = 'deleted') THEN
    RAISE EXCEPTION '% deleted their account', p_username;
  END IF;
  IF p_new_leader IS NOT NULL AND v_led IS NULL THEN
    RAISE EXCEPTION '% does not lead a team, so there is no leadership to hand over', p_username;
  END IF;
  p_removed := 0;   -- callers pass NULL for the counts
  p_short := 0;
  INSERT INTO banned_users (username, start_date, end_date, admin_name)
  VALUES (p_username, p_start, p_end, p_admin);
  UPDATE users SET banned = banned OR (p_start <= localtimestamp AND p_end > localtimestamp)
   WHERE username = p_username;

  -- 1. leadership
  IF v_led IS NOT NULL THEN
    IF p_new_leader IS NULL THEN
      SELECT m.username INTO p_new_leader
        FROM member m JOIN player p USING (username)
       WHERE m.team_name = v_led AND m.status = 'accepted' AND p.status = 'active'
         AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.username = m.username
                           AND b.end_date > least(p_start, localtimestamp) AND b.start_date < p_end)
       ORDER BY p.points DESC, m.username
       LIMIT 1;
    ELSIF NOT EXISTS (SELECT 1 FROM member m JOIN player p USING (username)
                       WHERE m.username = p_new_leader AND m.team_name = v_led AND m.status = 'accepted'
                         AND p.status = 'active') THEN
      RAISE EXCEPTION '% is not a member of %', p_new_leader, v_led;
    ELSIF EXISTS (SELECT 1 FROM banned_users b WHERE b.username = p_new_leader
                    AND b.end_date > least(p_start, localtimestamp) AND b.start_date < p_end) THEN
      RAISE EXCEPTION '% is banned during this ban too and cannot lead %', p_new_leader, v_led;
    END IF;
    IF p_new_leader IS NOT NULL THEN
      CALL sp_transfer_leadership(p_username, p_new_leader);
    END IF;
  END IF;
  v_team := coalesce(v_led, (SELECT team_name FROM member WHERE username = p_username AND status = 'accepted'));

  -- a ban that starts later takes effect then: from its start the player counts as out of the team
  -- (is_banned), and their lineup places are refilled whenever a lineup is topped up or checked
  IF p_start > localtimestamp THEN
    RETURN;
  END IF;

  -- 2. tournament lineups: every match without a result, whatever its date (rounds completed early included)
  WITH gone AS (
    DELETE FROM players_in_match pm
     USING teams_in_match tm
     WHERE pm.match_id = tm.match_id
       AND pm.username = p_username
       AND tm.winner IS NULL
    RETURNING pm.match_id)
  SELECT array_agg(match_id) INTO v_ids FROM gone;
  p_removed := coalesce(cardinality(v_ids), 0);
  IF v_team IS NOT NULL THEN
    FOR i IN 1 .. p_removed LOOP
      CALL sp_auto_lineup(v_ids[i], v_team);
      IF lineup_count(v_ids[i], v_team) < (SELECT g.team_size FROM "match" m JOIN game g ON g.game_name = m.game
                                             WHERE m.match_id = v_ids[i]) THEN
        p_short := p_short + 1;
      END IF;
    END LOOP;
  END IF;

  -- friendly lineups: every friendly without a result, started early or not
  WITH gone AS (
    DELETE FROM players_in_friendly pf
     USING friendly_match f
     WHERE pf.friendly_id = f.friendly_id
       AND pf.username = p_username
       AND f.status IN ('invited', 'accepted') AND f.result_status IS NULL
    RETURNING pf.friendly_id, pf.team_name)
  SELECT array_agg(friendly_id), array_agg(team_name) INTO v_ids, v_teams FROM gone;
  FOR i IN 1 .. coalesce(cardinality(v_ids), 0) LOOP
    p_removed := p_removed + 1;
    CALL sp_auto_friendly_lineup(v_ids[i], v_teams[i]);
    IF friendly_lineup_count(v_ids[i], v_teams[i]) < (SELECT g.team_size FROM friendly_match f
                                                        JOIN game g ON g.game_name = f.game
                                                       WHERE f.friendly_id = v_ids[i]) THEN
      p_short := p_short + 1;
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint

-- Player: "Delete my account"
-- Touches: player, users, member, players_in_match, match, teams_in_match.
-- Runs what a ban runs, for good: the player leaves every match not played yet (allowed at any time,
-- even mid-tournament). They also leave their team or drop their join request. The account is kept with
-- status 'deleted' and renamed Deleted_Account_<n>, so past results keep a row for it while its username and
-- email are free for a new account; it can no longer log in.
-- The team's lineups in those matches are topped up from its free players (sp_auto_lineup).
-- Returns how many lineup spots were removed.
CREATE OR REPLACE PROCEDURE sp_delete_account(p_username varchar, INOUT p_removed int DEFAULT 0)
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar;
  v_matches int[];
  v_match int;
  v_new varchar;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM player WHERE username = p_username AND status = 'active') THEN
    RAISE EXCEPTION '% is not an active player', p_username;
  END IF;
  IF EXISTS (SELECT 1 FROM leader WHERE username = p_username) THEN
    RAISE EXCEPTION 'You lead a team: make another player its leader before deleting your account';
  END IF;
  SELECT team_name INTO v_team FROM member WHERE username = p_username AND status = 'accepted';

  -- matches not played yet (a match lasts one hour); matches already played keep the player's result
  WITH gone AS (
    DELETE FROM players_in_match pm
     USING "match" m
     WHERE pm.match_id = m.match_id
       AND pm.username = p_username
       AND m.scheduled_time > localtimestamp - interval '1 hour'   -- a match lasts one hour
       AND NOT m.completed
       AND NOT EXISTS (SELECT 1 FROM teams_in_match tm WHERE tm.match_id = m.match_id AND tm.winner IS NOT NULL)
    RETURNING pm.match_id)
  SELECT array_agg(match_id) INTO v_matches FROM gone;
  p_removed := coalesce(cardinality(v_matches), 0);

  -- leave the team (or drop a pending request); only this account may skip the "team is busy" rule
  PERFORM set_config('app.deleting_account', p_username, true);
  UPDATE member SET team_name = NULL, status = NULL WHERE username = p_username AND team_name IS NOT NULL;
  PERFORM set_config('app.deleting_account', '', true);

  IF v_team IS NOT NULL THEN
    FOREACH v_match IN ARRAY coalesce(v_matches, '{}') LOOP
      CALL sp_auto_lineup(v_match, v_team);
    END LOOP;
  END IF;

  DELETE FROM invite WHERE username = p_username;
  UPDATE player SET status = 'deleted' WHERE username = p_username;
  -- free the username and email for a new sign-up. The new name reaches every table (past lineups, disputes,
  -- bans) through ON UPDATE CASCADE; the flag lets the lineup rules accept the rename of a player no longer in a team.
  LOOP
    v_new := 'Deleted_Account_' || nextval('deleted_account_seq');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM users WHERE lower(username) = lower(v_new));
  END LOOP;
  PERFORM set_config('app.deleting_account', p_username, true);
  UPDATE users SET username = v_new, email = 'deleted.' || lower(v_new) || '@deleted.invalid' WHERE username = p_username;
  PERFORM set_config('app.deleting_account', '', true);
END $$;
--> statement-breakpoint

-- Points a placement gives a team or alliance when the prizes are distributed.
CREATE OR REPLACE FUNCTION placement_points(p_placement int) RETURNS int
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_placement = 1 THEN 50 WHEN p_placement = 2 THEN 30 WHEN p_placement = 3 THEN 15
              WHEN p_placement = 4 THEN 0 WHEN p_placement <= 8 THEN -15 WHEN p_placement <= 16 THEN -30 ELSE -50 END
$$;
--> statement-breakpoint

-- Organizer: "Publish final standings, and distribute prizes"
-- Touches: tournament, alliance_tournament, teams_in_tournament / alliances_in_tournament,
-- team / alliance (points by placement), prizes_in_tournament, tournament_prerequisites.
-- Loss protection: a top-4 finish in a tournament with 8 or more places (3+ rounds) earns one. A placement
-- that would cost points uses one up instead (only when it really stops a loss, so not at 0 points).
CREATE OR REPLACE PROCEDURE sp_distribute_prizes(p_organizer varchar, p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE
  v_is_alliance boolean;
  v_stages int := (SELECT number_of_stages FROM tournament WHERE tournament_id = p_tournament);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer) THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  IF EXISTS (SELECT 1 FROM prizes_in_tournament WHERE tournament_id = p_tournament AND status = 'distributed') THEN
    RAISE EXCEPTION 'The prizes of % were already distributed', tournament_label(p_tournament);
  END IF;

  IF EXISTS (SELECT 1 FROM dispute d JOIN "match" m USING (match_id)
              WHERE m.tournament_id = p_tournament AND d.status = 'pending') THEN
    RAISE EXCEPTION 'Resolve every pending dispute before distributing prizes';
  END IF;
  CALL sp_calculate_standings(p_organizer, p_tournament);

  v_is_alliance := EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament);

  IF v_is_alliance THEN
    IF EXISTS (SELECT 1 FROM alliances_in_tournament
                WHERE tournament_id = p_tournament AND status = 'approved' AND placement IS NULL) THEN
      RAISE EXCEPTION 'Final standings are not complete';
    END IF;
    -- what each alliance gets is worked out from its points and protection before anything changes
    UPDATE alliances_in_tournament x
       SET protection_used = (placement_points(x.placement) < 0 AND a.points > 0 AND a.loss_protection > 0),
           protection_earned = (x.placement <= 4 AND v_stages >= 3),
           points_change = CASE WHEN placement_points(x.placement) < 0 AND a.points > 0 AND a.loss_protection > 0 THEN 0
                                ELSE greatest(a.points + placement_points(x.placement), 0) - a.points END
      FROM alliance a
     WHERE x.tournament_id = p_tournament AND x.status = 'approved' AND a.alliance_name = x.alliance_name;
    UPDATE alliance a
       SET points = a.points + x.points_change,
           loss_protection = a.loss_protection - x.protection_used::int + x.protection_earned::int
      FROM alliances_in_tournament x
     WHERE x.tournament_id = p_tournament AND x.status = 'approved' AND a.alliance_name = x.alliance_name;
  ELSE
    IF EXISTS (SELECT 1 FROM teams_in_tournament
                WHERE tournament_id = p_tournament AND status = 'approved' AND placement IS NULL) THEN
      RAISE EXCEPTION 'Final standings are not complete';
    END IF;
    UPDATE teams_in_tournament x
       SET protection_used = (placement_points(x.placement) < 0 AND t.points > 0 AND t.loss_protection > 0),
           protection_earned = (x.placement <= 4 AND v_stages >= 3),
           points_change = CASE WHEN placement_points(x.placement) < 0 AND t.points > 0 AND t.loss_protection > 0 THEN 0
                                ELSE greatest(t.points + placement_points(x.placement), 0) - t.points END
      FROM team t
     WHERE x.tournament_id = p_tournament AND x.status = 'approved' AND t.team_name = x.team_name;
    UPDATE team t
       SET points = t.points + x.points_change,
           loss_protection = t.loss_protection - x.protection_used::int + x.protection_earned::int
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
  PERFORM 1 FROM tournament_prerequisites WHERE sub_tournament = p_tournament;
  IF FOUND THEN
    DECLARE v_next int;
  BEGIN
    SELECT main_tournament INTO v_next FROM tournament_prerequisites WHERE sub_tournament = p_tournament;
    CALL sp_start_if_full(v_next);
  END;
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
  IF EXISTS (SELECT 1 FROM alliance WHERE alliance_name = p_alliance AND status = 'disbanded') THEN
    RAISE EXCEPTION 'Alliance % was disbanded', p_alliance;
  END IF;
  -- one request at a time: the team cancels it before asking another alliance
  IF EXISTS (SELECT 1 FROM leader l JOIN team t USING (team_name)
              WHERE l.username = p_leader AND t.alliance_status = 'pending') THEN
    RAISE EXCEPTION 'Your team already asked to join %; cancel that request first',
      (SELECT t.alliance_name FROM leader l JOIN team t USING (team_name) WHERE l.username = p_leader);
  END IF;
  UPDATE team t SET alliance_name = p_alliance, alliance_status = 'pending'
    FROM leader l
   WHERE l.username = p_leader AND t.team_name = l.team_name AND t.alliance_status IS NULL;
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

-- A team leaves (its own leader) or is removed (alliance leader). The leading team cannot go
-- until the lead is handed to another team.
CREATE OR REPLACE PROCEDURE sp_remove_from_alliance(p_leader varchar, p_team varchar)
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM alliance a JOIN leader l ON l.team_name = a.leading_team
              WHERE a.leading_team = p_team AND l.username = p_leader) THEN
    RAISE EXCEPTION 'The leading team cannot leave; hand the alliance lead to another team first';
  END IF;
  UPDATE team t SET alliance_name = NULL, alliance_status = NULL
    FROM alliance a, leader l
   WHERE t.team_name = p_team AND a.alliance_name = t.alliance_name AND t.team_name <> a.leading_team
     AND l.username = p_leader AND l.team_name IN (t.team_name, a.leading_team);
  IF NOT FOUND THEN
    RAISE EXCEPTION '% cannot remove % from an alliance', p_leader, p_team;
  END IF;
END $$;
--> statement-breakpoint

-- The alliance leader hands the lead to another accepted team; that team's leader takes over.
CREATE OR REPLACE PROCEDURE sp_transfer_alliance_lead(p_leader varchar, p_team varchar)
LANGUAGE plpgsql AS $$
DECLARE v_alliance varchar;
BEGIN
  SELECT a.alliance_name INTO v_alliance FROM alliance a JOIN leader l ON l.team_name = a.leading_team
   WHERE l.username = p_leader FOR UPDATE OF a;
  IF v_alliance IS NULL THEN
    RAISE EXCEPTION 'Only an alliance leader can hand over the lead';
  END IF;
  -- lock the new team's row so it cannot leave while the lead is moving to it
  PERFORM 1 FROM team t JOIN alliance a ON a.alliance_name = t.alliance_name
    WHERE t.team_name = p_team AND a.alliance_name = v_alliance
      AND t.alliance_status = 'accepted' AND t.team_name <> a.leading_team
      FOR UPDATE OF t;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% is not another team of %', p_team, v_alliance;
  END IF;
  UPDATE alliance SET leading_team = p_team WHERE alliance_name = v_alliance;
END $$;
--> statement-breakpoint

-- ---------- disbanding ----------

-- Team leader disbands their team. Allowed once the team (and its alliance) is in no unfinished tournament,
-- the same rule as for a member leaving; a team leading an alliance hands the lead over (or disbands the
-- alliance) first. Pending registrations are withdrawn and friendlies not played yet are cancelled. Every
-- player leaves (the leader becomes a player without a team), join requests are dropped and the team leaves
-- its alliance (or drops its request). The team stays, with status 'disbanded', so its history is kept.
CREATE OR REPLACE PROCEDURE sp_disband_team(p_leader varchar)
LANGUAGE plpgsql AS $$
DECLARE
  t team%ROWTYPE;
BEGIN
  SELECT team.* INTO t FROM leader l JOIN team USING (team_name) WHERE l.username = p_leader FOR UPDATE OF team;
  IF t.team_name IS NULL THEN
    RAISE EXCEPTION 'Only a team leader can disband their team';
  END IF;
  IF EXISTS (SELECT 1 FROM alliance WHERE leading_team = t.team_name) THEN
    RAISE EXCEPTION '% leads %: hand the alliance lead to another team or disband the alliance first',
      t.team_name, (SELECT alliance_name FROM alliance WHERE leading_team = t.team_name);
  END IF;
  IF EXISTS (SELECT 1 FROM teams_in_tournament WHERE team_name = t.team_name AND status = 'approved'
                AND tournament_unfinished(tournament_id))
     OR (t.alliance_status = 'accepted' AND alliance_is_busy(t.alliance_name)) THEN
    RAISE EXCEPTION '% is in an unfinished tournament; it can be disbanded once that is over', t.team_name;
  END IF;

  DELETE FROM teams_in_tournament WHERE team_name = t.team_name AND status = 'pending' AND tournament_unfinished(tournament_id);
  UPDATE friendly_match SET status = 'cancelled', started = FALSE
   WHERE t.team_name IN (host_team, guest_team) AND winner IS NULL AND status IN ('invited', 'accepted');

  UPDATE member SET team_name = NULL, status = NULL WHERE team_name = t.team_name;
  DELETE FROM invite WHERE team_name = t.team_name;
  DELETE FROM leader WHERE username = p_leader;
  INSERT INTO member (username) VALUES (p_leader);
  UPDATE team SET status = 'disbanded', alliance_name = NULL, alliance_status = NULL WHERE team_name = t.team_name;
END $$;
--> statement-breakpoint

-- Alliance leader (the leader of its leading team) disbands the alliance, once it is in no unfinished
-- tournament. Pending registrations are withdrawn, every team leaves (pending requests are dropped) and the
-- alliance stays, with status 'disbanded' and no leading team, so its history is kept.
CREATE OR REPLACE PROCEDURE sp_disband_alliance(p_leader varchar)
LANGUAGE plpgsql AS $$
DECLARE
  v_alliance varchar;
BEGIN
  SELECT a.alliance_name INTO v_alliance FROM alliance a JOIN leader l ON l.team_name = a.leading_team
   WHERE l.username = p_leader FOR UPDATE OF a;
  IF v_alliance IS NULL THEN
    RAISE EXCEPTION 'Only an alliance leader can disband their alliance';
  END IF;
  IF alliance_is_busy(v_alliance) THEN
    RAISE EXCEPTION '% is in an unfinished tournament; it can be disbanded once that is over', v_alliance;
  END IF;

  DELETE FROM alliances_in_tournament WHERE alliance_name = v_alliance AND status = 'pending' AND tournament_unfinished(tournament_id);
  UPDATE team SET alliance_name = NULL, alliance_status = NULL WHERE alliance_name = v_alliance;
  UPDATE alliance SET status = 'disbanded', leading_team = NULL WHERE alliance_name = v_alliance;
END $$;
--> statement-breakpoint

-- ---------- matches ----------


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
    RAISE EXCEPTION '% does not lead a team in %, or it has already been played', p_leader, match_label(p_match);
  END IF;
  IF EXISTS (SELECT 1 FROM "match" WHERE match_id = p_match AND completed) THEN
    RAISE EXCEPTION '% is completed; its lineup can no longer change', match_label(p_match);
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
--> statement-breakpoint

-- How many players of a team are in the lineup of a match (a player banned now does not count).
CREATE OR REPLACE FUNCTION lineup_count(p_match int, p_team varchar) RETURNS int
LANGUAGE sql STABLE AS $$
  SELECT count(*)::int FROM players_in_match
   WHERE match_id = p_match
     AND username IN (SELECT username FROM member WHERE team_name = p_team AND status = 'accepted'
                      UNION ALL SELECT username FROM leader WHERE team_name = p_team)
     AND NOT is_banned(username)
$$;
--> statement-breakpoint

-- A team's lineup for a match, picked for it: the players it fielded in this game in its previous
-- round of the tournament, topped up with its highest-ranked players (most points first); all of them able
-- to play: not banned now (is_banned) and, in an alliance tournament, not already in another game of it.
-- Players already in the lineup stay, except those banned now, who give up their places; only the missing
-- places are filled. With
-- fewer players available than the game needs, the lineup stays short. The leader can change it with sp_set_lineup.
CREATE OR REPLACE PROCEDURE sp_auto_lineup(p_match int, p_team varchar)
LANGUAGE plpgsql AS $$
DECLARE
  m "match"%ROWTYPE;
  v_size int;
  v_have int;
BEGIN
  SELECT * INTO m FROM "match" WHERE match_id = p_match;
  SELECT team_size INTO v_size FROM game WHERE game_name = m.game;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM teams_in_match WHERE match_id = p_match AND winner IS NOT NULL) THEN
    RETURN;
  END IF;
  DELETE FROM players_in_match
   WHERE match_id = p_match AND is_banned(username)
     AND username IN (SELECT username FROM member WHERE team_name = p_team AND status = 'accepted'
                      UNION ALL SELECT username FROM leader WHERE team_name = p_team);
  v_have := lineup_count(p_match, p_team);
  IF v_have >= v_size THEN
    RETURN;
  END IF;
  INSERT INTO players_in_match (match_id, username)
  SELECT p_match, x.username
    FROM (SELECT username FROM member WHERE team_name = p_team AND status = 'accepted'
          UNION ALL SELECT username FROM leader WHERE team_name = p_team) x
    JOIN player p USING (username)
   WHERE NOT EXISTS (SELECT 1 FROM players_in_match pm WHERE pm.match_id = p_match AND pm.username = x.username)
     AND NOT is_banned(x.username)
     AND NOT EXISTS (SELECT 1 FROM players_in_match pm JOIN "match" o USING (match_id)
                      WHERE pm.username = x.username AND o.tournament_id = m.tournament_id AND o.game <> m.game
                        AND EXISTS (SELECT 1 FROM alliance_tournament a WHERE a.tournament_id = m.tournament_id))
   -- the players the team fielded in this game last time come first (its leader's pick, if they changed
   -- it), then the best of the rest
   ORDER BY EXISTS (SELECT 1 FROM players_in_match lp WHERE lp.username = x.username AND lp.match_id = (
              SELECT o.match_id FROM "match" o JOIN teams_in_match tm ON tm.match_id = o.match_id
               WHERE o.tournament_id = m.tournament_id AND o.game = m.game AND o.round < m.round
                 AND p_team IN (tm.team1, tm.team2)
               ORDER BY o.round DESC, o.scheduled_time DESC LIMIT 1)) DESC,
            p.points DESC, x.username
   LIMIT v_size - v_have;
END $$;
--> statement-breakpoint

-- Players a team can field: its leader and accepted members, leaving out those banned now.
CREATE OR REPLACE FUNCTION team_player_count(p_team varchar) RETURNS int LANGUAGE sql STABLE AS $$
  SELECT count(*)::int
    FROM (SELECT username FROM leader WHERE team_name = p_team
          UNION ALL SELECT username FROM member WHERE team_name = p_team AND status = 'accepted') x
   WHERE NOT is_banned(x.username)
$$;
--> statement-breakpoint

DROP FUNCTION IF EXISTS alliance_team_for_game(int, varchar, varchar, int, int);
--> statement-breakpoint
-- The team an alliance sends to one game of a new round. Only a team with at least as many players as the
-- game needs, and not in p_exclude (teams already given another game of this pairing), can go:
--   * from round 2 on, the team it sent to that game in its latest earlier round (its leader's pick, if
--     they changed it), as long as it is still in the alliance and free in this round;
--   * otherwise its best team (most points) that has not played another game of this tournament.
CREATE OR REPLACE FUNCTION alliance_team_for_game(p_tournament int, p_alliance varchar, p_game varchar, p_round int, p_exclude varchar[])
RETURNS varchar LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_team varchar;
  v_size int := (SELECT team_size FROM game WHERE game_name = p_game);
BEGIN
  IF p_round > 1 THEN
    SELECT te.team_name INTO v_team
      FROM "match" o JOIN teams_in_match x USING (match_id)
      JOIN team te ON te.team_name IN (x.team1, x.team2)
     WHERE o.tournament_id = p_tournament AND o.round < p_round AND o.game = p_game
       AND te.alliance_name = p_alliance AND te.alliance_status = 'accepted'
       AND team_player_count(te.team_name) >= v_size AND te.team_name <> ALL (coalesce(p_exclude, '{}'))
       AND NOT EXISTS (SELECT 1 FROM "match" c JOIN teams_in_match y USING (match_id)
                        WHERE c.tournament_id = p_tournament AND c.round = p_round AND te.team_name IN (y.team1, y.team2))
     ORDER BY o.round DESC, o.match_id DESC LIMIT 1;
    IF v_team IS NOT NULL THEN RETURN v_team; END IF;
  END IF;
  SELECT te.team_name INTO v_team FROM team te
   WHERE te.alliance_name = p_alliance AND te.alliance_status = 'accepted'
     AND team_player_count(te.team_name) >= v_size AND te.team_name <> ALL (coalesce(p_exclude, '{}'))
     AND NOT EXISTS (SELECT 1 FROM "match" o JOIN teams_in_match x USING (match_id)
                      WHERE o.tournament_id = p_tournament AND te.team_name IN (x.team1, x.team2)
                        AND (o.round = p_round OR o.game <> p_game))
   ORDER BY te.points DESC, te.team_name LIMIT 1;
  RETURN v_team;
END $$;
--> statement-breakpoint

-- The teams an alliance sends to the games of one pairing, in the order of p_games (NULL where it has no
-- team that can play). The games needing the most players choose first, so a big team is not used up on a
-- small game while a bigger one still needs it.
CREATE OR REPLACE FUNCTION alliance_teams_for_games(p_tournament int, p_alliance varchar, p_games text[], p_round int)
RETURNS text[] LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_result text[] := array_fill(NULL::text, ARRAY[cardinality(p_games)]);
  v_g int;
BEGIN
  FOR v_g IN SELECT u.n FROM unnest(p_games) WITH ORDINALITY u(game, n) JOIN game gm ON gm.game_name = u.game
              ORDER BY gm.team_size DESC, u.n LOOP
    v_result[v_g] := alliance_team_for_game(p_tournament, p_alliance, p_games[v_g], p_round,
                                            array_remove(v_result, NULL)::varchar[]);
  END LOOP;
  RETURN v_result;
END $$;
--> statement-breakpoint

-- Why a team (team tournament) or alliance (alliance tournament) could not play every game of a
-- tournament, or NULL if it can: a team needs as many players as the game; an alliance needs a different
-- team with enough players for each game.
CREATE OR REPLACE FUNCTION side_cannot_field(p_tournament int, p_side varchar) RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_games text[];
  v_teams text[];
  v_g int;
  v_size int;
  v_game text;
BEGIN
  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament) THEN
    SELECT array_agg(game_name::text ORDER BY game_name) INTO v_games FROM games_in_alliance_tournament WHERE tournament_id = p_tournament;
    v_teams := alliance_teams_for_games(p_tournament, p_side, v_games, 1);
    FOR v_g IN 1 .. cardinality(v_games) LOOP
      IF v_teams[v_g] IS NULL THEN
        SELECT team_size INTO v_size FROM game WHERE game_name = v_games[v_g];
        RETURN format('%s has no team left with the %s players %s needs (each game is played by a different team)',
                      p_side, v_size, v_games[v_g]);
      END IF;
    END LOOP;
  ELSE
    SELECT g.game_name, g.team_size INTO v_game, v_size
      FROM team_tournament tt JOIN game g ON g.game_name = tt.game_name WHERE tt.tournament_id = p_tournament;
    IF team_player_count(p_side) < v_size THEN
      RETURN format('%s has %s players; %s needs %s', p_side, team_player_count(p_side), v_game, v_size);
    END IF;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint

-- ---------- brackets ----------

-- Standard seeding order for a bracket of p_size slots: size 8 gives 1,8,4,5,2,7,3,6
CREATE OR REPLACE FUNCTION bracket_seed_order(p_size int) RETURNS int[] LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v int[] := ARRAY[1];
  n int[];
  s int;
BEGIN
  WHILE cardinality(v) < p_size LOOP
    n := '{}';
    FOREACH s IN ARRAY v LOOP
      n := n || s || (2 * cardinality(v) + 1 - s);
    END LOOP;
    v := n;
  END LOOP;
  RETURN v;
END $$;
--> statement-breakpoint

-- Draws the next round by seeding (points). Called by the procedures below, never by a user:
-- on the start date (or "start now"), and when the last result of a round is recorded.
CREATE OR REPLACE PROCEDURE sp_build_round(p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE
  t tournament%ROWTYPE;
  v_alliance boolean;
  v_sides text[];
  v_games text[];
  v_size int := 2;
  v_stages int := 1;
  v_round int;
  v_order int[];
  v_pairs text[] := '{}';   -- flat list: side a, side b, side a, side b ...
  v_third text[] := '{}';
  v_prev text[];
  v_losers text[];
  v_byes text[];
  v_slots text[] := '{}';
  v_time timestamp;
  v_late boolean;
  v_label text;
  v_day date; v_try int;
  v_a text; v_b text; v_ta text; v_tb text; v_venue int; v_ref int; v_match int;
  v_teams_a text[]; v_teams_b text[];
  i int; g int; m int := 0; b int := 0;
BEGIN
  SELECT * INTO t FROM tournament WHERE tournament_id = p_tournament FOR UPDATE;
  v_alliance := EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament);
  IF v_alliance THEN
    SELECT array_agg(a.alliance_name::text ORDER BY a.points DESC, a.alliance_name) INTO v_sides
      FROM alliances_in_tournament x JOIN alliance a USING (alliance_name)
     WHERE x.tournament_id = p_tournament AND x.status = 'approved';
    SELECT array_agg(game_name::text ORDER BY game_name) INTO v_games FROM games_in_alliance_tournament WHERE tournament_id = p_tournament;
  ELSE
    SELECT array_agg(te.team_name::text ORDER BY te.points DESC, te.team_name) INTO v_sides
      FROM teams_in_tournament x JOIN team te USING (team_name)
     WHERE x.tournament_id = p_tournament AND x.status = 'approved';
    SELECT ARRAY[game_name::text] INTO v_games FROM team_tournament WHERE tournament_id = p_tournament;
  END IF;
  IF coalesce(cardinality(v_sides), 0) < 2 THEN
    RAISE EXCEPTION 'At least two approved participants are needed';
  END IF;
  WHILE v_size < cardinality(v_sides) LOOP
    v_size := v_size * 2;
    v_stages := v_stages + 1;
  END LOOP;
  v_order := bracket_seed_order(v_size);
  SELECT coalesce(max(round), 0) + 1 INTO v_round FROM "match" WHERE tournament_id = p_tournament;

  IF v_round = 1 THEN
    UPDATE tournament SET number_of_stages = v_stages WHERE tournament_id = p_tournament;
    i := 1;
    WHILE i < v_size LOOP
      IF v_order[i] <= cardinality(v_sides) AND v_order[i + 1] <= cardinality(v_sides) THEN
        v_pairs := v_pairs || v_sides[v_order[i]] || v_sides[v_order[i + 1]];
      END IF;
      i := i + 2;
    END LOOP;
  ELSE
    IF v_round > v_stages THEN
      RAISE EXCEPTION 'The bracket is complete';
    END IF;
    IF EXISTS (SELECT 1 FROM "match" mt JOIN teams_in_match tm USING (match_id)
                WHERE mt.tournament_id = p_tournament AND tm.winner IS NULL) THEN
      RAISE EXCEPTION 'Record every result of the previous round first';
    END IF;
    -- winners and losers of the previous round, in the order its matches were created
    WITH sides AS (
      SELECT mt.match_id,
             CASE WHEN v_alliance THEN a.alliance_name ELSE a.team_name END::text AS side,
             CASE WHEN v_alliance THEN o.alliance_name ELSE o.team_name END::text AS opponent,
             (tm.winner = a.team_name)::int AS won
        FROM "match" mt
        JOIN teams_in_match tm USING (match_id)
        JOIN team a ON a.team_name IN (tm.team1, tm.team2)
        JOIN team o ON o.team_name IN (tm.team1, tm.team2) AND o.team_name <> a.team_name
       WHERE mt.tournament_id = p_tournament AND mt.round = v_round - 1),
    pairing AS (
      SELECT least(side, opponent) AS x, greatest(side, opponent) AS y, min(match_id) AS first_match,
             sum(won) FILTER (WHERE side < opponent) AS x_wins, sum(won) FILTER (WHERE side > opponent) AS y_wins
        FROM sides GROUP BY 1, 2)
    SELECT array_agg(CASE WHEN x_wins > y_wins THEN x ELSE y END ORDER BY first_match),
           array_agg(CASE WHEN x_wins > y_wins THEN y ELSE x END ORDER BY first_match)
      INTO v_prev, v_losers FROM pairing;

    IF v_round = 2 THEN
      -- put the teams that had a bye back into their slots
      SELECT array_agg(s ORDER BY n) INTO v_byes FROM unnest(v_sides) WITH ORDINALITY u(s, n)
       WHERE NOT (s = ANY (v_prev) OR s = ANY (v_losers));
      i := 1;
      WHILE i < v_size LOOP
        IF v_order[i] <= cardinality(v_sides) AND v_order[i + 1] <= cardinality(v_sides) THEN
          m := m + 1;
          v_slots := v_slots || v_prev[m];
        ELSE
          -- the n-th best seed with a bye is the n-th best of the teams that did not play
          b := least(v_order[i], v_order[i + 1]);
          v_slots := v_slots || v_byes[b];
        END IF;
        i := i + 2;
      END LOOP;
    ELSE
      v_slots := v_prev;
    END IF;
    v_pairs := v_slots;
    IF v_round = v_stages AND cardinality(v_losers) = 2 THEN
      v_third := v_losers;
    END IF;
  END IF;

  v_pairs := v_third || v_pairs;   -- the third-place match is played before the final
  -- round 1 on the start date, the final on the end date, the rest evenly between; 12:00 UTC
  v_day := t.start_date + CASE WHEN v_stages = 1 THEN 0
             ELSE round((v_round - 1)::numeric * (t.end_date - t.start_date) / (v_stages - 1))::int END;
  v_time := greatest(v_day + time '12:00',
             (SELECT max(scheduled_time) + interval '1 hour' FROM "match" WHERE tournament_id = p_tournament));
  -- drawn late (the previous round's results came in after this round's day, or round 1 is drawn after
  -- its start): a match born in the past could never get lineups, so neither could its result. Such a
  -- round is played from 12:00 UTC the next day instead. The tournament ends later if a round runs past
  -- its end date (late, or a last semi-final in the evening of the end date pushing the final past midnight).
  v_late := v_time <= localtimestamp;
  IF v_late THEN
    v_time := current_date + 1 + time '12:00';
  END IF;
  i := 1;
  WHILE i < cardinality(v_pairs) LOOP
    v_a := v_pairs[i];
    v_b := v_pairs[i + 1];
    -- the last three rounds are named by stage instead of number; semi- and quarter-finals are numbered
    -- within their round (the third-place match, listed first, is not counted)
    v_label := CASE WHEN i = 1 AND cardinality(v_third) > 0 THEN 'Third place'
                    WHEN v_round = v_stages THEN 'Final'
                    WHEN v_round = v_stages - 1 THEN 'Semi-final ' || ((i + 1) / 2)
                    WHEN v_round = v_stages - 2 THEN 'Quarter-final ' || ((i + 1) / 2)
                    ELSE 'Round ' || v_round END;
    IF v_alliance THEN
      -- each alliance sends the team it sent to a game last time (its leader may have chosen it), otherwise
      -- its best free team; only teams with enough players for the game
      v_teams_a := alliance_teams_for_games(p_tournament, v_a, v_games, v_round);
      v_teams_b := alliance_teams_for_games(p_tournament, v_b, v_games, v_round);
    END IF;
    FOR g IN 1 .. cardinality(v_games) LOOP
      IF v_alliance THEN
        v_ta := v_teams_a[g];
        v_tb := v_teams_b[g];
        IF v_ta IS NULL OR v_tb IS NULL THEN
          RAISE EXCEPTION '% has no team left with the % players % needs (each game is played by a different team)',
            CASE WHEN v_ta IS NULL THEN v_a ELSE v_b END, (SELECT team_size FROM game WHERE game_name = v_games[g]), v_games[g];
        END IF;
      ELSE
        v_ta := v_a;
        v_tb := v_b;
      END IF;

      -- the first hour from v_time where both teams, a venue and a referee are free
      FOR v_try IN 1 .. 12 LOOP
        SELECT venue_id INTO v_venue FROM venue v
         WHERE v.country IN (t.country, 'Online')
           AND (v.country = 'Online' OR NOT EXISTS (SELECT 1 FROM "match" o WHERE o.venue_id = v.venue_id
                  AND o.scheduled_time > v_time - interval '1 hour' AND o.scheduled_time < v_time + interval '1 hour'))
         ORDER BY (v.country = 'Online'), v.venue_id LIMIT 1;
        SELECT referee_id INTO v_ref FROM referee r
         WHERE r.game = v_games[g]
           AND NOT EXISTS (SELECT 1 FROM "match" o WHERE o.referee_id = r.referee_id
                  AND o.scheduled_time > v_time - interval '1 hour' AND o.scheduled_time < v_time + interval '1 hour')
         ORDER BY r.certification_level DESC, r.referee_id LIMIT 1;
        EXIT WHEN v_venue IS NOT NULL AND v_ref IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM "match" o JOIN teams_in_match x USING (match_id)
           WHERE (x.team1 IN (v_ta, v_tb) OR x.team2 IN (v_ta, v_tb))
             AND o.scheduled_time > v_time - interval '1 hour' AND o.scheduled_time < v_time + interval '1 hour')
          AND NOT EXISTS (SELECT 1 FROM friendly_match f
           WHERE f.status = 'accepted' AND (f.host_team IN (v_ta, v_tb) OR f.guest_team IN (v_ta, v_tb))
             AND f.scheduled_time > v_time - interval '1 hour' AND f.scheduled_time < v_time + interval '1 hour');
        v_time := v_time + interval '1 hour';
      END LOOP;
      IF v_venue IS NULL OR v_ref IS NULL THEN
        RAISE EXCEPTION 'No free venue or % referee on %', v_games[g], v_time::date;
      END IF;
      IF v_time::date > t.end_date THEN
        UPDATE tournament SET end_date = v_time::date WHERE tournament_id = p_tournament;
        t.end_date := v_time::date;
      END IF;

      INSERT INTO "match" (match_name, scheduled_time, round, tournament_id, venue_id, referee_id, game)
      VALUES (left(t.tournament_name, 90) || ' - ' || v_label || ' - ' || left(v_games[g], 40),
              v_time, v_round, p_tournament, v_venue, v_ref, v_games[g])
      RETURNING match_id INTO v_match;
      INSERT INTO teams_in_match (match_id, team1, team2) VALUES (v_match, v_ta, v_tb);
      -- each team starts with its best available players; its leader can change them
      CALL sp_auto_lineup(v_match, v_ta);
      CALL sp_auto_lineup(v_match, v_tb);
      v_time := v_time + interval '1 hour';
    END LOOP;
    i := i + 2;
  END LOOP;
END $$;
--> statement-breakpoint

-- A tournament holds 2 ^ number_of_stages participants; once they are all approved, draw round 1 if its
-- start date has come. A full tournament that starts later waits: the hourly job draws it on its start date,
-- or its organizer draws it earlier with "start now" (sp_start_tournament).
CREATE OR REPLACE PROCEDURE sp_start_if_full(p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE v_places int; v_approved int;
BEGIN
  SELECT power(2, number_of_stages)::int INTO v_places FROM tournament WHERE tournament_id = p_tournament FOR UPDATE;
  SELECT (SELECT count(*) FROM teams_in_tournament WHERE tournament_id = p_tournament AND status = 'approved')
       + (SELECT count(*) FROM alliances_in_tournament WHERE tournament_id = p_tournament AND status = 'approved')
    INTO v_approved;
  IF v_approved > v_places THEN
    RAISE EXCEPTION 'The tournament is full (% places)', v_places;
  END IF;
  -- draw round 1 once; registrations still waiting can no longer get a place. A tournament fed by
  -- qualifiers also starts once every qualifier has handed out its places, even if some stay empty.
  IF NOT EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament)
     AND EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND start_date <= current_date)
     AND (v_approved = v_places
          OR (v_approved >= 2
              AND EXISTS (SELECT 1 FROM tournament WHERE tournament_id = p_tournament AND has_prerequisites)
              AND EXISTS (SELECT 1 FROM tournament_prerequisites WHERE main_tournament = p_tournament)
              AND NOT EXISTS (SELECT 1 FROM tournament_prerequisites r JOIN prizes_in_tournament pt ON pt.tournament_id = r.sub_tournament
                               WHERE r.main_tournament = p_tournament AND pt.status <> 'distributed'))) THEN
    CALL sp_build_round(p_tournament);
    UPDATE teams_in_tournament SET status = 'rejected' WHERE tournament_id = p_tournament AND status = 'pending';
    UPDATE alliances_in_tournament SET status = 'rejected' WHERE tournament_id = p_tournament AND status = 'pending';
  END IF;
END $$;
--> statement-breakpoint

-- Rejects registrations still waiting when their tournament has started. The API runs it at start-up
-- and every hour; it returns how many it rejected.
DROP PROCEDURE IF EXISTS sp_close_registrations(int);
--> statement-breakpoint
-- Run by the API at start-up and every hour, for tournaments whose start date has arrived:
--   * registrations still waiting are rejected (p_rejected)
--   * a tournament that is not full but has two or more participants is drawn now; the best seeds get
--     byes into round 2 (p_drawn). One fed by qualifiers waits until they have all distributed their prizes.
--   * one with fewer than two participants is left for its organizer to cancel (see /organizer/tournaments)
CREATE OR REPLACE PROCEDURE sp_close_registrations(INOUT p_rejected int DEFAULT NULL, INOUT p_drawn int DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE v_alliances int; v_t int;
BEGIN
  UPDATE teams_in_tournament x SET status = 'rejected' FROM tournament t
   WHERE t.tournament_id = x.tournament_id AND x.status = 'pending' AND t.start_date <= current_date;
  GET DIAGNOSTICS p_rejected = ROW_COUNT;
  UPDATE alliances_in_tournament x SET status = 'rejected' FROM tournament t
   WHERE t.tournament_id = x.tournament_id AND x.status = 'pending' AND t.start_date <= current_date;
  GET DIAGNOSTICS v_alliances = ROW_COUNT;
  p_rejected := p_rejected + v_alliances;

  p_drawn := 0;
  FOR v_t IN SELECT t.tournament_id FROM tournament t
              WHERE t.start_date <= current_date
                AND NOT EXISTS (SELECT 1 FROM "match" m WHERE m.tournament_id = t.tournament_id)
                -- fed by qualifiers: wait until they have all handed out their places (as "start now" does);
                -- the last one to distribute its prizes draws it
                AND NOT EXISTS (SELECT 1 FROM tournament_prerequisites r
                                  JOIN prizes_in_tournament pt ON pt.tournament_id = r.sub_tournament
                                 WHERE r.main_tournament = t.tournament_id AND pt.status <> 'distributed')
                AND (SELECT count(*) FROM teams_in_tournament x WHERE x.tournament_id = t.tournament_id AND x.status = 'approved')
                  + (SELECT count(*) FROM alliances_in_tournament x WHERE x.tournament_id = t.tournament_id AND x.status = 'approved') >= 2
              ORDER BY t.start_date, t.tournament_id LOOP
    BEGIN
      CALL sp_build_round(v_t);
      p_drawn := p_drawn + 1;
    EXCEPTION WHEN raise_exception THEN
      -- for example no free venue or referee: leave it to the organizer and go on with the others
      RAISE WARNING 'Could not draw %: %', tournament_label(v_t), SQLERRM;
    END;
  END LOOP;
END $$;
--> statement-breakpoint

-- Organizer starts a tournament before it is full, and before its start date if they like: it is drawn
-- with the approved participants (at least two); the best seeds skip round 1 (byes). Registrations still
-- waiting are rejected. A tournament fed by qualifiers waits until they have all distributed their prizes.
CREATE OR REPLACE PROCEDURE sp_start_tournament(p_organizer varchar, p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE v_approved int;
BEGIN
  PERFORM 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  IF EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament) THEN
    RAISE EXCEPTION '% has already been drawn', tournament_label(p_tournament);
  END IF;
  IF EXISTS (SELECT 1 FROM tournament_prerequisites r JOIN prizes_in_tournament pt ON pt.tournament_id = r.sub_tournament
              WHERE r.main_tournament = p_tournament AND pt.status <> 'distributed') THEN
    RAISE EXCEPTION 'The qualifiers of % have not all distributed their prizes yet', tournament_label(p_tournament);
  END IF;
  SELECT (SELECT count(*) FROM teams_in_tournament WHERE tournament_id = p_tournament AND status = 'approved')
       + (SELECT count(*) FROM alliances_in_tournament WHERE tournament_id = p_tournament AND status = 'approved')
    INTO v_approved;
  IF v_approved < 2 THEN
    RAISE EXCEPTION 'At least two approved participants are needed to start %', tournament_label(p_tournament);
  END IF;
  CALL sp_build_round(p_tournament);
  UPDATE teams_in_tournament SET status = 'rejected' WHERE tournament_id = p_tournament AND status = 'pending';
  UPDATE alliances_in_tournament SET status = 'rejected' WHERE tournament_id = p_tournament AND status = 'pending';
END $$;
--> statement-breakpoint

-- Draws the following round once every match of the latest one has a result and no dispute in the
-- tournament is waiting for the organizer (deciding the last one draws it).
CREATE OR REPLACE PROCEDURE sp_advance_bracket(p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE v_round int; v_stages int;
BEGIN
  SELECT number_of_stages INTO v_stages FROM tournament WHERE tournament_id = p_tournament FOR UPDATE;
  SELECT max(round) INTO v_round FROM "match" WHERE tournament_id = p_tournament;
  IF v_round < v_stages AND NOT EXISTS (SELECT 1 FROM "match" m JOIN teams_in_match tm USING (match_id)
       WHERE m.tournament_id = p_tournament AND m.round = v_round AND tm.winner IS NULL)
     AND NOT EXISTS (SELECT 1 FROM dispute d JOIN "match" m USING (match_id)
                      WHERE m.tournament_id = p_tournament AND d.status = 'pending') THEN
    CALL sp_build_round(p_tournament);
  END IF;
END $$;
--> statement-breakpoint

-- Organizer marks every match of the current round that has no result yet as completed, so the
-- results can be recorded at once instead of waiting for the scheduled times. Short lineups are topped up
-- first; a match where neither team can field a full lineup stops it (a single short team forfeits later).
CREATE OR REPLACE PROCEDURE sp_complete_round(p_organizer varchar, p_tournament int, INOUT p_completed int DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE v_round int; v_short text; r record;
BEGIN
  PERFORM 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  SELECT max(round) INTO v_round FROM "match" WHERE tournament_id = p_tournament;
  IF v_round IS NULL THEN
    RAISE EXCEPTION 'No matches have been drawn yet';
  END IF;
  IF EXISTS (SELECT 1 FROM dispute d JOIN "match" m USING (match_id)
              WHERE m.tournament_id = p_tournament AND d.status = 'pending') THEN
    RAISE EXCEPTION 'Decide the pending disputes of % first', tournament_label(p_tournament);
  END IF;
  -- short lineups are topped up; a team still short forfeits when its result is recorded
  FOR r IN SELECT tm.* FROM "match" m JOIN teams_in_match tm USING (match_id)
            WHERE m.tournament_id = p_tournament AND m.round = v_round AND tm.winner IS NULL LOOP
    CALL sp_auto_lineup(r.match_id, r.team1);
    CALL sp_auto_lineup(r.match_id, r.team2);
  END LOOP;
  SELECT string_agg(m.match_name, ', ' ORDER BY m.match_name) INTO v_short
    FROM "match" m JOIN teams_in_match tm USING (match_id) JOIN game g ON g.game_name = m.game
   WHERE m.tournament_id = p_tournament AND m.round = v_round AND tm.winner IS NULL
     AND lineup_count(m.match_id, tm.team1) < g.team_size AND lineup_count(m.match_id, tm.team2) < g.team_size;
  IF v_short IS NOT NULL THEN
    RAISE EXCEPTION 'Neither team has enough players free to field a full lineup in: %', v_short;
  END IF;
  UPDATE "match" m SET completed = TRUE
    FROM teams_in_match tm
   WHERE tm.match_id = m.match_id AND m.tournament_id = p_tournament AND m.round = v_round
     AND tm.winner IS NULL AND NOT m.completed AND m.scheduled_time > localtimestamp;
  GET DIAGNOSTICS p_completed = ROW_COUNT;
  IF p_completed = 0 THEN
    RAISE EXCEPTION 'Every match of round % is already played or waiting for its result', v_round;
  END IF;
END $$;
--> statement-breakpoint



-- Alliance leader picks which of their teams plays a game. If that team already has another game
-- of the same pairing, the two games swap teams.
CREATE OR REPLACE PROCEDURE sp_choose_alliance_team(p_leader varchar, p_match int, p_team varchar)
LANGUAGE plpgsql AS $$
DECLARE
  v_alliance varchar;
  v_old varchar;
  m "match"%ROWTYPE;
  v_other int;
BEGIN
  SELECT a.alliance_name INTO v_alliance FROM alliance a JOIN leader l ON l.team_name = a.leading_team
   WHERE l.username = p_leader;
  SELECT * INTO m FROM "match" WHERE match_id = p_match;
  SELECT te.team_name INTO v_old FROM teams_in_match tm JOIN team te ON te.team_name IN (tm.team1, tm.team2)
   WHERE tm.match_id = p_match AND te.alliance_name = v_alliance AND tm.winner IS NULL;
  IF v_old IS NULL OR m.scheduled_time <= localtimestamp OR m.completed
     OR NOT EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = m.tournament_id) THEN
    RAISE EXCEPTION '% is not an upcoming match of the alliance led by %', match_label(p_match), p_leader;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM team WHERE team_name = p_team AND alliance_name = v_alliance AND alliance_status = 'accepted') THEN
    RAISE EXCEPTION '% is not a team of %', p_team, v_alliance;
  END IF;
  IF p_team = v_old THEN
    RETURN;
  END IF;

  IF team_player_count(p_team) < (SELECT team_size FROM game WHERE game_name = m.game) THEN
    RAISE EXCEPTION '% has % players; % needs %', p_team, team_player_count(p_team), m.game,
      (SELECT team_size FROM game WHERE game_name = m.game);
  END IF;
  SELECT o.match_id INTO v_other FROM "match" o JOIN teams_in_match x USING (match_id)
   WHERE o.tournament_id = m.tournament_id AND o.round = m.round AND p_team IN (x.team1, x.team2);
  IF v_other IS NOT NULL AND team_player_count(v_old) <
       (SELECT g.team_size FROM "match" o JOIN game g ON g.game_name = o.game WHERE o.match_id = v_other) THEN
    RAISE EXCEPTION '% would take over the game of %, but has too few players for it', v_old, p_team;
  END IF;
  IF v_other IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM "match" o JOIN teams_in_match x USING (match_id)
                WHERE o.match_id = v_other AND (x.winner IS NOT NULL OR o.scheduled_time <= localtimestamp OR o.completed)) THEN
      RAISE EXCEPTION '% has already played its game in this round', p_team;
    END IF;
    UPDATE teams_in_match SET team1 = CASE WHEN team1 = p_team THEN v_old ELSE team1 END,
                              team2 = CASE WHEN team2 = p_team THEN v_old ELSE team2 END
     WHERE match_id = v_other;
  END IF;
  UPDATE teams_in_match SET team1 = CASE WHEN team1 = v_old THEN p_team ELSE team1 END,
                            team2 = CASE WHEN team2 = v_old THEN p_team ELSE team2 END
   WHERE match_id = p_match;
  -- lineups of teams that moved no longer apply: the teams now playing start with their best players again
  DELETE FROM players_in_match pm
   WHERE pm.match_id IN (p_match, v_other)
     AND pm.username IN (SELECT username FROM member WHERE team_name IN (v_old, p_team)
                         UNION ALL SELECT username FROM leader WHERE team_name IN (v_old, p_team));
  CALL sp_auto_lineup(p_match, p_team);
  IF v_other IS NOT NULL THEN
    CALL sp_auto_lineup(v_other, v_old);
  END IF;
END $$;
--> statement-breakpoint

-- Leader withdraws a registration of their team (or of the alliance they lead) before the tournament starts
CREATE OR REPLACE PROCEDURE sp_withdraw_registration(p_leader varchar, p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE
  v_team varchar;
  v_alliance varchar;
  v_start date;
  v_status varchar;
BEGIN
  SELECT team_name INTO v_team FROM leader WHERE username = p_leader;
  IF v_team IS NULL THEN
    RAISE EXCEPTION '% is not a team leader', p_leader;
  END IF;
  SELECT start_date INTO v_start FROM tournament WHERE tournament_id = p_tournament FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This tournament does not exist';
  END IF;
  IF v_start <= current_date THEN
    RAISE EXCEPTION 'The tournament has already started';
  END IF;

  IF EXISTS (SELECT 1 FROM alliance_tournament WHERE tournament_id = p_tournament) THEN
    SELECT alliance_name INTO v_alliance FROM alliance WHERE leading_team = v_team;
    IF v_alliance IS NULL THEN
      RAISE EXCEPTION 'Only an alliance leader can withdraw from an alliance tournament';
    END IF;
    SELECT status INTO v_status FROM alliances_in_tournament
     WHERE tournament_id = p_tournament AND alliance_name = v_alliance;
    IF EXISTS (SELECT 1 FROM "match" m JOIN teams_in_match tm USING (match_id)
                 JOIN team t ON t.team_name IN (tm.team1, tm.team2)
                WHERE m.tournament_id = p_tournament AND t.alliance_name = v_alliance) THEN
      RAISE EXCEPTION 'Matches are already scheduled for this alliance';
    END IF;
  ELSE
    SELECT status INTO v_status FROM teams_in_tournament
     WHERE tournament_id = p_tournament AND team_name = v_team;
    IF EXISTS (SELECT 1 FROM "match" m JOIN teams_in_match tm USING (match_id)
                WHERE m.tournament_id = p_tournament AND v_team IN (tm.team1, tm.team2)) THEN
      RAISE EXCEPTION 'Matches are already scheduled for this team';
    END IF;
  END IF;

  IF v_status IS NULL OR v_status = 'rejected' THEN
    RAISE EXCEPTION 'There is no registration to withdraw';
  END IF;
  IF v_alliance IS NULL THEN
    DELETE FROM teams_in_tournament WHERE tournament_id = p_tournament AND team_name = v_team;
  ELSE
    DELETE FROM alliances_in_tournament WHERE tournament_id = p_tournament AND alliance_name = v_alliance;
  END IF;
END $$;
--> statement-breakpoint

-- Organizer edits a tournament that has not started; NULL keeps the current value
CREATE OR REPLACE PROCEDURE sp_update_tournament(
  p_organizer varchar, p_tournament int, p_name varchar, p_start date, p_end date,
  p_country varchar, p_min_rank int, p_sponsor int)
LANGUAGE plpgsql AS $$
DECLARE
  t tournament%ROWTYPE;
  v_start date;
  v_end date;
BEGIN
  SELECT * INTO t FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  IF t.start_date <= current_date THEN
    RAISE EXCEPTION 'The tournament has already started';
  END IF;
  v_start := coalesce(p_start, t.start_date);
  v_end := coalesce(p_end, t.end_date);
  IF v_start <= current_date OR v_end < v_start THEN
    RAISE EXCEPTION 'The tournament must start after today and end on or after its start';
  END IF;
  IF (v_start <> t.start_date OR v_end <> t.end_date)
     AND EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament) THEN
    RAISE EXCEPTION 'The dates cannot change once matches are scheduled';
  END IF;
  IF p_country IS NOT NULL AND p_country <> t.country
     AND EXISTS (SELECT 1 FROM "match" WHERE tournament_id = p_tournament) THEN
    RAISE EXCEPTION 'The country cannot change once matches are scheduled';
  END IF;
  IF EXISTS (SELECT 1 FROM tournament_prerequisites r JOIN tournament s ON s.tournament_id = r.sub_tournament
              WHERE r.main_tournament = p_tournament AND s.end_date >= v_start)
     OR EXISTS (SELECT 1 FROM tournament_prerequisites r JOIN tournament m ON m.tournament_id = r.main_tournament
              WHERE r.sub_tournament = p_tournament AND m.start_date <= v_end) THEN
    RAISE EXCEPTION 'A qualifying tournament must end before its main tournament starts';
  END IF;
  IF p_min_rank > t.minimum_rank AND EXISTS (
       SELECT 1 FROM teams_in_tournament x JOIN team te USING (team_name)
        WHERE x.tournament_id = p_tournament AND x.status <> 'rejected' AND te.rank < p_min_rank
       UNION ALL
       SELECT 1 FROM alliances_in_tournament x JOIN alliance al USING (alliance_name)
        WHERE x.tournament_id = p_tournament AND x.status <> 'rejected' AND al.rank < p_min_rank) THEN
    RAISE EXCEPTION 'A registered participant is below this minimum rank';
  END IF;

  UPDATE tournament
     SET tournament_name = coalesce(p_name, tournament_name), start_date = v_start, end_date = v_end,
         country = coalesce(p_country, country), minimum_rank = coalesce(p_min_rank, minimum_rank),
         sponsor_id = coalesce(p_sponsor, sponsor_id)
   WHERE tournament_id = p_tournament;
END $$;
--> statement-breakpoint

-- Organizer cancels a tournament with no results; registrations, matches and prizes go with it
CREATE OR REPLACE PROCEDURE sp_cancel_tournament(p_organizer varchar, p_tournament int)
LANGUAGE plpgsql AS $$
DECLARE
  v_prizes int[];
BEGIN
  PERFORM 1 FROM tournament WHERE tournament_id = p_tournament AND organizer_name = p_organizer FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, tournament_label(p_tournament);
  END IF;
  IF EXISTS (SELECT 1 FROM "match" m JOIN teams_in_match tm USING (match_id)
              WHERE m.tournament_id = p_tournament AND tm.winner IS NOT NULL)
     OR EXISTS (SELECT 1 FROM prizes_in_tournament WHERE tournament_id = p_tournament AND status = 'distributed') THEN
    RAISE EXCEPTION 'A tournament with results cannot be cancelled';
  END IF;
  IF EXISTS (SELECT 1 FROM tournament_prerequisites WHERE main_tournament = p_tournament) THEN
    RAISE EXCEPTION 'Cancel the tournaments that qualify into this one first';
  END IF;
  SELECT array_agg(prize_id) INTO v_prizes FROM prizes_in_tournament WHERE tournament_id = p_tournament;
  DELETE FROM tournament WHERE tournament_id = p_tournament;
  DELETE FROM prize WHERE prize_id = ANY (v_prizes);
END $$;
--> statement-breakpoint

-- Organizer moves an unplayed match or changes its referee; the match rules are re-checked by triggers
CREATE OR REPLACE PROCEDURE sp_update_match(p_organizer varchar, p_match int, p_venue int, p_referee int)
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "match" m JOIN tournament t USING (tournament_id)
   WHERE m.match_id = p_match AND t.organizer_name = p_organizer FOR UPDATE OF m;
  IF NOT FOUND THEN
    RAISE EXCEPTION '% does not organize %', p_organizer, match_label(p_match);
  END IF;
  IF EXISTS (SELECT 1 FROM teams_in_match WHERE match_id = p_match AND winner IS NOT NULL) THEN
    RAISE EXCEPTION 'A match with a result cannot be changed';
  END IF;
  IF EXISTS (SELECT 1 FROM "match" WHERE match_id = p_match AND completed) THEN
    RAISE EXCEPTION 'A completed match cannot be changed';
  END IF;
  UPDATE "match"
     SET venue_id = coalesce(p_venue, venue_id),
         referee_id = coalesce(p_referee, referee_id)
   WHERE match_id = p_match;
END $$;
--> statement-breakpoint


-- Admin lifts a ban: a running ban ends now, a future one is removed
CREATE OR REPLACE PROCEDURE sp_lift_ban(p_admin varchar, p_username varchar, p_start timestamp)
LANGUAGE plpgsql AS $$
DECLARE
  b banned_users%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin WHERE username = p_admin) THEN
    RAISE EXCEPTION '% is not an administrator', p_admin;
  END IF;
  -- the application works with milliseconds
  SELECT * INTO b FROM banned_users
   WHERE username = p_username AND date_trunc('milliseconds', start_date) = p_start FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The ban does not exist';
  END IF;
  IF b.end_date <= localtimestamp THEN
    RAISE EXCEPTION 'This ban has already ended';
  END IF;
  IF b.start_date >= localtimestamp THEN
    DELETE FROM banned_users WHERE username = p_username AND start_date = b.start_date;
  ELSE
    UPDATE banned_users SET end_date = localtimestamp WHERE username = p_username AND start_date = b.start_date;
  END IF;
  UPDATE users SET banned = EXISTS (SELECT 1 FROM banned_users x WHERE x.username = p_username
    AND x.start_date <= localtimestamp AND x.end_date > localtimestamp) WHERE username = p_username;
END $$;
--> statement-breakpoint

-- ---------- friendly matches ----------
-- A leader of a Master-or-higher team hosts a friendly against any other team. Always played online: no
-- tournament, venue, referee or points. The host may start it before its time (like Complete round for
-- organizers); once it has started, or its time has come, the host records the winner and the invited team
-- confirms it. (The versions that took a venue are dropped.)
DROP FUNCTION IF EXISTS friendly_problem(varchar, varchar, varchar, timestamp, int, int);
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_host_friendly(varchar, varchar, varchar, timestamp, int, int);
--> statement-breakpoint

-- Whether a team has another match or friendly within an hour of p_time. A team's own invitations count;
-- invitations it received count only once accepted.
-- (plpgsql, so this file can be created before the friendly_match table exists: migration 0014)
CREATE OR REPLACE FUNCTION team_busy_at(p_team varchar, p_time timestamp, p_except_friendly int) RETURNS boolean
LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM "match" o JOIN teams_in_match x USING (match_id)
                  WHERE p_team IN (x.team1, x.team2)
                    AND o.scheduled_time > p_time - interval '1 hour' AND o.scheduled_time < p_time + interval '1 hour')
      OR EXISTS (SELECT 1 FROM friendly_match f
                  WHERE f.friendly_id IS DISTINCT FROM p_except_friendly AND p_team IN (f.host_team, f.guest_team)
                    AND (f.status = 'accepted' OR (f.status = 'invited' AND f.host_team = p_team))
                    AND f.scheduled_time > p_time - interval '1 hour' AND f.scheduled_time < p_time + interval '1 hour');
END $$;
--> statement-breakpoint

-- Why a friendly cannot take place as planned, or NULL: both teams need enough players for the game and a
-- free hour.
CREATE OR REPLACE FUNCTION friendly_problem(p_host varchar, p_guest varchar, p_game varchar, p_time timestamp,
                                            p_except_friendly int) RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE
  v_size int := (SELECT team_size FROM game WHERE game_name = p_game);
  v_team varchar;
BEGIN
  IF v_size IS NULL THEN
    RETURN format('There is no game called %s', p_game);
  END IF;
  FOREACH v_team IN ARRAY ARRAY[p_host, p_guest] LOOP
    IF team_player_count(v_team) < v_size THEN
      RETURN format('%s has %s players; %s needs %s', v_team, team_player_count(v_team), p_game, v_size);
    END IF;
    IF team_busy_at(v_team, p_time, p_except_friendly) THEN
      RETURN format('%s already plays within an hour of that time', v_team);
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
--> statement-breakpoint

-- ---------- friendly lineups ----------
-- Players of a team's friendly lineup who can play: still in the team and not banned now.
CREATE OR REPLACE FUNCTION friendly_lineup_count(p_friendly int, p_team varchar) RETURNS int
LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN (SELECT count(*) FROM players_in_friendly pf JOIN friendly_match f USING (friendly_id)
           WHERE pf.friendly_id = p_friendly AND pf.team_name = p_team
             AND pf.username IN (SELECT username FROM member WHERE team_name = p_team AND status = 'accepted'
                                 UNION ALL SELECT username FROM leader WHERE team_name = p_team)
             AND NOT is_banned(pf.username))::int;
END $$;
--> statement-breakpoint

-- Why a friendly cannot be played yet because of its lineups, or NULL: both need the game's number of players.
CREATE OR REPLACE FUNCTION friendly_lineup_problem(p_friendly int) RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE
  f record;
  v_size int;
  v_team varchar;
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly;
  v_size := (SELECT team_size FROM game WHERE game_name = f.game);
  FOREACH v_team IN ARRAY ARRAY[f.host_team, f.guest_team] LOOP
    IF friendly_lineup_count(p_friendly, v_team) < v_size THEN
      RETURN format('The lineup of %s has %s of the %s players %s needs', v_team,
                    friendly_lineup_count(p_friendly, v_team), v_size, f.game);
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
--> statement-breakpoint

-- A team's lineup for a friendly, picked for it: its best players (most points first) who are not banned now.
-- Players already in its lineup stay, except those banned now; only missing places are filled.
CREATE OR REPLACE PROCEDURE sp_auto_friendly_lineup(p_friendly int, p_team varchar)
LANGUAGE plpgsql AS $$
DECLARE
  f record;
  v_size int;
  v_have int;
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly;
  v_size := (SELECT team_size FROM game WHERE game_name = f.game);
  -- players who left the team or are banned now give up their places
  DELETE FROM players_in_friendly pf
   WHERE pf.friendly_id = p_friendly AND pf.team_name = p_team
     AND (pf.username NOT IN (SELECT username FROM member WHERE team_name = p_team AND status = 'accepted'
                              UNION ALL SELECT username FROM leader WHERE team_name = p_team)
          OR is_banned(pf.username));
  v_have := (SELECT count(*) FROM players_in_friendly WHERE friendly_id = p_friendly AND team_name = p_team);
  IF v_have >= v_size THEN
    RETURN;
  END IF;
  INSERT INTO players_in_friendly (friendly_id, username, team_name)
  SELECT p_friendly, x.username, p_team
    FROM (SELECT username FROM member WHERE team_name = p_team AND status = 'accepted'
          UNION ALL SELECT username FROM leader WHERE team_name = p_team) x
    JOIN player p USING (username)
   WHERE NOT EXISTS (SELECT 1 FROM players_in_friendly pf WHERE pf.friendly_id = p_friendly AND pf.username = x.username)
     AND NOT is_banned(x.username)
   ORDER BY p.points DESC, x.username
   LIMIT v_size - v_have;
END $$;
--> statement-breakpoint

-- A leader sets (or replaces) their team's lineup for a friendly, until its result is recorded. The host can
-- do it from the invitation on; the invited team once it has accepted.
CREATE OR REPLACE PROCEDURE sp_set_friendly_lineup(p_leader varchar, p_friendly int, p_players varchar[])
LANGUAGE plpgsql AS $$
DECLARE
  f record;  -- a friendly_match row
  v_team varchar;
  v_size int;
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly FOR UPDATE;
  SELECT team_name INTO v_team FROM leader
   WHERE username = p_leader AND team_name IN (f.host_team, f.guest_team);
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'Only the leaders of the two teams set the lineups of this friendly';
  END IF;
  IF f.status NOT IN ('invited', 'accepted') OR f.result_status IS NOT NULL THEN
    RAISE EXCEPTION 'The lineup of a friendly can change only until its result is recorded';
  END IF;
  IF f.status = 'invited' AND v_team = f.guest_team THEN
    RAISE EXCEPTION 'Accept the invitation first';
  END IF;
  v_size := (SELECT team_size FROM game WHERE game_name = f.game);
  IF (SELECT count(DISTINCT x) FROM unnest(p_players) x) IS DISTINCT FROM v_size OR cardinality(p_players) <> v_size THEN
    RAISE EXCEPTION 'The lineup needs exactly % different players', v_size;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_players) x
              WHERE x NOT IN (SELECT username FROM member WHERE team_name = v_team AND status = 'accepted'
                              UNION ALL SELECT username FROM leader WHERE team_name = v_team)) THEN
    RAISE EXCEPTION 'Every player must belong to team %', v_team;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_players) x WHERE is_banned(x)) THEN
    RAISE EXCEPTION '% is banned and cannot play until the ban ends',
      (SELECT x FROM unnest(p_players) x WHERE is_banned(x) LIMIT 1);
  END IF;
  DELETE FROM players_in_friendly WHERE friendly_id = p_friendly AND team_name = v_team;
  INSERT INTO players_in_friendly (friendly_id, username, team_name) SELECT p_friendly, unnest(p_players), v_team;
END $$;
--> statement-breakpoint

-- Leader of a Master-or-higher team invites another team (any rank) to a friendly.
CREATE OR REPLACE PROCEDURE sp_host_friendly(p_leader varchar, p_guest varchar, p_game varchar, p_time timestamp,
                                             INOUT p_friendly int DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE
  v_host varchar;
  v_problem text;
BEGIN
  SELECT team_name INTO v_host FROM leader WHERE username = p_leader;
  IF v_host IS NULL THEN
    RAISE EXCEPTION 'Only a team leader can host a friendly';
  END IF;
  PERFORM 1 FROM team WHERE team_name IN (v_host, p_guest) ORDER BY team_name FOR UPDATE;
  IF (SELECT rank FROM team WHERE team_name = v_host) < (SELECT rank_id FROM rank WHERE rank_name = 'Master') THEN
    RAISE EXCEPTION 'Only Master or higher teams can host friendlies; % is %', v_host,
      (SELECT r.rank_name FROM team t JOIN rank r ON r.rank_id = t.rank WHERE t.team_name = v_host);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM team WHERE team_name = p_guest) THEN
    RAISE EXCEPTION 'There is no team called %', p_guest;
  END IF;
  IF EXISTS (SELECT 1 FROM team WHERE team_name = p_guest AND status = 'disbanded') THEN
    RAISE EXCEPTION 'Team % was disbanded', p_guest;
  END IF;
  IF p_guest = v_host THEN
    RAISE EXCEPTION 'A team cannot play a friendly against itself';
  END IF;
  IF p_time <= localtimestamp THEN
    RAISE EXCEPTION 'A friendly must be in the future';
  END IF;
  v_problem := friendly_problem(v_host, p_guest, p_game, p_time, NULL);
  IF v_problem IS NOT NULL THEN
    RAISE EXCEPTION '%', v_problem;
  END IF;
  INSERT INTO friendly_match (host_team, guest_team, game, scheduled_time)
  VALUES (v_host, p_guest, p_game, p_time) RETURNING friendly_id INTO p_friendly;
  CALL sp_auto_friendly_lineup(p_friendly, v_host);  -- the leader can change it
END $$;
--> statement-breakpoint

-- The invited team's leader accepts or declines.
CREATE OR REPLACE PROCEDURE sp_respond_friendly(p_leader varchar, p_friendly int, p_accept boolean)
LANGUAGE plpgsql AS $$
DECLARE
  f record;  -- a friendly_match row (record: the table is created after this file, in migration 0014)
  v_problem text;
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM leader WHERE username = p_leader AND team_name = f.guest_team) THEN
    RAISE EXCEPTION 'Only the leader of the invited team can answer this invitation';
  END IF;
  IF f.status <> 'invited' THEN
    RAISE EXCEPTION 'This invitation was already answered or cancelled';
  END IF;
  IF f.scheduled_time <= localtimestamp THEN
    RAISE EXCEPTION 'The time of this friendly has passed';
  END IF;
  IF p_accept THEN
    PERFORM 1 FROM team WHERE team_name IN (f.host_team, f.guest_team) ORDER BY team_name FOR UPDATE;
    v_problem := friendly_problem(f.host_team, f.guest_team, f.game, f.scheduled_time, f.friendly_id);
    IF v_problem IS NOT NULL THEN
      RAISE EXCEPTION '%', v_problem;
    END IF;
  END IF;
  UPDATE friendly_match SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END WHERE friendly_id = p_friendly;
  IF p_accept THEN
    CALL sp_auto_friendly_lineup(p_friendly, f.guest_team);  -- the leader can change it
  END IF;
END $$;
--> statement-breakpoint

-- Either leader calls off a friendly before it starts (the host also while it is only an invitation).
CREATE OR REPLACE PROCEDURE sp_cancel_friendly(p_leader varchar, p_friendly int)
LANGUAGE plpgsql AS $$
DECLARE
  f record;  -- a friendly_match row (record: the table is created after this file, in migration 0014)
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM leader WHERE username = p_leader AND team_name IN (f.host_team, f.guest_team)) THEN
    RAISE EXCEPTION 'Only the leaders of the two teams can cancel this friendly';
  END IF;
  IF f.status = 'invited' AND NOT EXISTS (SELECT 1 FROM leader WHERE username = p_leader AND team_name = f.host_team) THEN
    RAISE EXCEPTION 'Decline the invitation instead';
  END IF;
  IF f.status NOT IN ('invited', 'accepted') OR f.started OR f.scheduled_time <= localtimestamp THEN
    RAISE EXCEPTION 'Only a friendly that has not started can be cancelled';
  END IF;
  UPDATE friendly_match SET status = 'cancelled' WHERE friendly_id = p_friendly;
END $$;
--> statement-breakpoint

-- The host's leader starts an accepted friendly before its time, so its result can be recorded now.
CREATE OR REPLACE PROCEDURE sp_start_friendly(p_leader varchar, p_friendly int)
LANGUAGE plpgsql AS $$
DECLARE
  f record;  -- a friendly_match row (record: the table is created after this file, in migration 0014)
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM leader WHERE username = p_leader AND team_name = f.host_team) THEN
    RAISE EXCEPTION 'Only the leader of the host team can start the friendly';
  END IF;
  IF f.status <> 'accepted' THEN
    RAISE EXCEPTION 'Only an accepted friendly can be started';
  END IF;
  IF f.started OR f.scheduled_time <= localtimestamp THEN
    RAISE EXCEPTION 'The friendly has already started';
  END IF;
  IF friendly_lineup_problem(p_friendly) IS NOT NULL THEN
    RAISE EXCEPTION '%', friendly_lineup_problem(p_friendly);
  END IF;
  UPDATE friendly_match SET started = TRUE WHERE friendly_id = p_friendly;
END $$;
--> statement-breakpoint

-- The host's leader records the winner once the friendly has started; the invited team confirms it.
CREATE OR REPLACE PROCEDURE sp_record_friendly_result(p_leader varchar, p_friendly int, p_winner varchar)
LANGUAGE plpgsql AS $$
DECLARE
  f record;  -- a friendly_match row (record: the table is created after this file, in migration 0014)
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM leader WHERE username = p_leader AND team_name = f.host_team) THEN
    RAISE EXCEPTION 'Only the leader of the host team records the result';
  END IF;
  IF f.status <> 'accepted' THEN
    RAISE EXCEPTION 'Only an accepted friendly has a result';
  END IF;
  IF NOT f.started AND f.scheduled_time > localtimestamp THEN
    RAISE EXCEPTION 'The friendly has not started yet';
  END IF;
  IF f.result_status IS NOT NULL THEN
    RAISE EXCEPTION 'The result is already recorded';
  END IF;
  IF p_winner NOT IN (f.host_team, f.guest_team) THEN
    RAISE EXCEPTION '% does not play in this friendly', p_winner;
  END IF;
  IF friendly_lineup_problem(p_friendly) IS NOT NULL THEN
    RAISE EXCEPTION '%: complete it before recording the result', friendly_lineup_problem(p_friendly);
  END IF;
  UPDATE friendly_match SET winner = p_winner, result_status = 'proposed' WHERE friendly_id = p_friendly;
END $$;
--> statement-breakpoint

-- The invited team's leader confirms the result, or rejects it so the host records it again.
CREATE OR REPLACE PROCEDURE sp_confirm_friendly_result(p_leader varchar, p_friendly int, p_confirm boolean)
LANGUAGE plpgsql AS $$
DECLARE
  f record;  -- a friendly_match row (record: the table is created after this file, in migration 0014)
BEGIN
  SELECT * INTO f FROM friendly_match WHERE friendly_id = p_friendly FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM leader WHERE username = p_leader AND team_name = f.guest_team) THEN
    RAISE EXCEPTION 'Only the leader of the invited team confirms the result';
  END IF;
  IF f.result_status IS DISTINCT FROM 'proposed' THEN
    RAISE EXCEPTION 'There is no result waiting for confirmation';
  END IF;
  IF p_confirm THEN
    UPDATE friendly_match SET result_status = 'confirmed' WHERE friendly_id = p_friendly;
  ELSE
    UPDATE friendly_match SET winner = NULL, result_status = NULL WHERE friendly_id = p_friendly;
  END IF;
END $$;
--> statement-breakpoint

-- ---------- history backfill (replaces the first version from migration 0014) ----------
-- Fills in what results recorded before these rules did not store, so history, win streaks and loss
-- protection start from the real record. Player and team points are left as they are. Re-runnable.
--   * players_in_match.won / points_change: the player's current team won or lost (+25 / -15).
--   * finished tournaments are replayed in order: a top-4 finish with 8+ places earns a protection, and a
--     placement that costs points uses one up (points_change 0). Rows already settled by
--     sp_distribute_prizes keep their values and only move the count.
CREATE OR REPLACE PROCEDURE sp_backfill_history()
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  v_prot int;
  v_used boolean;
  v_earned boolean;
BEGIN
  UPDATE players_in_match pm
     SET won = (x.team_name = tm.winner),
         points_change = CASE WHEN x.team_name = tm.winner THEN 25 ELSE -15 END
    FROM teams_in_match tm,
         (SELECT username, team_name FROM member WHERE status = 'accepted'
          UNION ALL SELECT username, team_name FROM leader) x
   WHERE tm.match_id = pm.match_id AND tm.winner IS NOT NULL AND pm.won IS NULL
     AND x.username = pm.username AND x.team_name IN (tm.team1, tm.team2);

  UPDATE team SET loss_protection = 0;
  UPDATE alliance SET loss_protection = 0;
  FOR r IN
    SELECT 'team' AS kind, x.team_name AS side, x.placement, x.points_change, x.protection_used, x.protection_earned,
           t.number_of_stages, t.end_date, t.tournament_id
      FROM teams_in_tournament x JOIN tournament t USING (tournament_id)
     WHERE x.status = 'approved' AND x.placement IS NOT NULL
       AND EXISTS (SELECT 1 FROM prizes_in_tournament p WHERE p.tournament_id = t.tournament_id AND p.status = 'distributed')
    UNION ALL
    SELECT 'alliance', x.alliance_name, x.placement, x.points_change, x.protection_used, x.protection_earned,
           t.number_of_stages, t.end_date, t.tournament_id
      FROM alliances_in_tournament x JOIN tournament t USING (tournament_id)
     WHERE x.status = 'approved' AND x.placement IS NOT NULL
       AND EXISTS (SELECT 1 FROM prizes_in_tournament p WHERE p.tournament_id = t.tournament_id AND p.status = 'distributed')
     ORDER BY end_date, tournament_id
  LOOP
    IF r.kind = 'team' THEN
      SELECT loss_protection INTO v_prot FROM team WHERE team_name = r.side;
    ELSE
      SELECT loss_protection INTO v_prot FROM alliance WHERE alliance_name = r.side;
    END IF;
    IF r.points_change IS NOT NULL THEN
      v_used := r.protection_used;
      v_earned := r.protection_earned;
    ELSE
      v_used := placement_points(r.placement) < 0 AND v_prot > 0;
      v_earned := r.placement <= 4 AND r.number_of_stages >= 3;
      IF r.kind = 'team' THEN
        UPDATE teams_in_tournament
           SET protection_used = v_used, protection_earned = v_earned,
               points_change = CASE WHEN v_used THEN 0 ELSE placement_points(r.placement) END
         WHERE tournament_id = r.tournament_id AND team_name = r.side;
      ELSE
        UPDATE alliances_in_tournament
           SET protection_used = v_used, protection_earned = v_earned,
               points_change = CASE WHEN v_used THEN 0 ELSE placement_points(r.placement) END
         WHERE tournament_id = r.tournament_id AND alliance_name = r.side;
      END IF;
    END IF;
    IF r.kind = 'team' THEN
      UPDATE team SET loss_protection = v_prot - v_used::int + v_earned::int WHERE team_name = r.side;
    ELSE
      UPDATE alliance SET loss_protection = v_prot - v_used::int + v_earned::int WHERE alliance_name = r.side;
    END IF;
  END LOOP;
END $$;
