// Team leader and alliance leader. Tokens say "player": the procedures check leadership for changes,
// and ledTeam / ledAlliance check it for reads.
import { Router } from "express";
import { many } from "../lib/db.js";
import { ApiError, handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { callProcedure, procedureRoute } from "../lib/procedure.js";
import { array, bool, int, pathId, str } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { matchSelect } from "./matches.js";
import { tournamentSelect } from "./tournaments.js";

export const leaderRouter = Router();
const leader = requireAuth("player");
const post = (path: string, procedure: string, schema: Parameters<typeof procedureRoute>[4]) =>
  procedureRoute(leaderRouter, path, "player", procedure, schema);

post("/leader/join-requests/decision", "sp_decide_join_request", { player: str(50), approve: bool });
post("/leader/members/remove", "sp_remove_member", { player: str(50) });
post("/leader/transfer", "sp_transfer_leadership", { player: str(50) });
post("/leader/registrations", "sp_register_tournament", { tournamentId: int() });
post("/leader/lineups", "sp_set_lineup", { matchId: int(), players: array(str(50), 1, 20) });
post("/leader/disputes", "sp_file_dispute", { matchId: int(), description: str(2000) });
post("/leader/alliances", "sp_create_alliance", { alliance: str(100) });
post("/leader/alliance-requests", "sp_request_join_alliance", { alliance: str(100) });
post("/leader/alliance-requests/decision", "sp_decide_alliance_request", { team: str(100), approve: bool });
post("/leader/alliance-teams/remove", "sp_remove_from_alliance", { team: str(100) });
post("/leader/alliance-lead", "sp_transfer_alliance_lead", { team: str(100) });
post("/leader/alliance-matches/team", "sp_choose_alliance_team", { matchId: int(), team: str(100) });
// the team or alliance stays on record with status 'disbanded'; its players / teams are released
post("/leader/team/disband", "sp_disband_team", {});
// invites: the team asks a player without a team to join it
post("/leader/invites", "sp_invite_player", { player: str(50) });
post("/leader/invites/cancel", "sp_cancel_invite", { player: str(50) });
post("/leader/alliance/disband", "sp_disband_alliance", {});

// upcoming matches where the leader's team lacks players (for example after a ban)
leaderRouter.get("/leader/short-lineups", leader, handle((req) => many(`
  SELECT team_name AS "teamName", match_id AS "matchId", match_name AS "matchName", scheduled_time AS "scheduledTime",
         players_needed AS "playersNeeded", players_assigned::int AS "playersAssigned"
    FROM vw_short_lineups WHERE leader_name = $1 ORDER BY scheduled_time`, [currentUser(req).username])));

// the leader's team for picking lineups: a player banned now counts as out of the team until the ban ends
leaderRouter.get("/leader/roster", leader, handle(async (req) => many(`
  SELECT x.username, p.points, x.leader AS "isLeader", is_banned(x.username) AS "banned",
         (SELECT max(b.end_date) FROM banned_users b WHERE b.username = x.username
             AND b.start_date <= localtimestamp AND b.end_date > localtimestamp) AS "bannedUntil"
    FROM (SELECT username, true AS leader FROM leader WHERE team_name = $1
          UNION ALL SELECT username, false FROM member WHERE team_name = $1 AND status = 'accepted') x
    JOIN player p ON p.username = x.username
   ORDER BY is_banned(x.username), x.leader DESC, p.points DESC, x.username`, [await ledTeam(currentUser(req).username)])));

// ---------- reads and withdrawal ----------
/** The team the caller leads, or 403. */
async function ledTeam(username: string): Promise<string> {
  const [row] = await many("SELECT team_name FROM leader WHERE username = $1", [username]);
  if (!row) throw new ApiError(403, "You do not lead a team");
  return row.team_name;
}

/** The alliance the caller leads, or 403. */
async function ledAlliance(username: string): Promise<string> {
  const [row] = await many(
    "SELECT a.alliance_name FROM alliance a JOIN leader l ON l.team_name = a.leading_team WHERE l.username = $1", [username]);
  if (!row) throw new ApiError(403, "You do not lead an alliance");
  return row.alliance_name;
}

leaderRouter.get("/leader/join-requests", leader, handle(async (req) => many(`
  SELECT m.username, p.points, r.rank_name AS "rankName"
    FROM member m JOIN player p ON p.username = m.username JOIN rank r ON r.rank_id = p.rank
   WHERE m.team_name = $1 AND m.status = 'pending' ORDER BY m.username`,
  [await ledTeam(currentUser(req).username)])));

// registrations of the team, and of the alliance it belongs to
leaderRouter.get("/leader/registrations", leader, handle(async (req) => many(`
  SELECT t.tournament_id AS "tournamentId", t.tournament_name AS "tournamentName", t.start_date AS "startDate",
         x.type, x.name, x.status, x.placement,
         EXISTS (SELECT 1 FROM "match" m WHERE m.tournament_id = t.tournament_id) AS "drawn",
         disputes_left($1, t.tournament_id) AS "disputesLeft"
    FROM (SELECT tournament_id, 'team' AS type, team_name AS name, status, placement
            FROM teams_in_tournament WHERE team_name = $1
          UNION ALL
          SELECT aa.tournament_id, 'alliance', aa.alliance_name, aa.status, aa.placement
            FROM alliances_in_tournament aa JOIN team te ON te.alliance_name = aa.alliance_name
           WHERE te.team_name = $1 AND te.alliance_status = 'accepted') x
    JOIN tournament t ON t.tournament_id = x.tournament_id
   ORDER BY t.start_date DESC, t.tournament_id`,
  [await ledTeam(currentUser(req).username)])));

// upcoming tournaments, each with whether the leader can register now and, if not, why
// (the same checks as sp_register_tournament and the minimum-rank triggers)
leaderRouter.get("/leader/open-tournaments", leader, handle(async (req) => many(`
  WITH me AS (
    SELECT te.team_name, te.rank AS team_rank, al.alliance_name AS led_alliance, al.rank AS alliance_rank
      FROM team te LEFT JOIN alliance al ON al.leading_team = te.team_name
     WHERE te.team_name = $1)
  SELECT t.*, r.reason, r.reason IS NULL AS "canRegister"
    FROM (${tournamentSelect}) AS t CROSS JOIN me
    CROSS JOIN LATERAL (SELECT CASE
        WHEN EXISTS (SELECT 1 FROM teams_in_tournament x WHERE x.tournament_id = t."id" AND x.team_name = me.team_name)
          OR EXISTS (SELECT 1 FROM alliances_in_tournament x WHERE x.tournament_id = t."id" AND x.alliance_name = me.led_alliance)
          THEN 'Already registered'
        WHEN t."hasPrerequisites" THEN 'Qualifiers only'
        WHEN EXISTS (SELECT 1 FROM "match" m WHERE m.tournament_id = t."id") THEN 'Already started'
        WHEN t."places" <=
             (SELECT count(*) FROM teams_in_tournament x WHERE x.tournament_id = t."id" AND x.status = 'approved')
           + (SELECT count(*) FROM alliances_in_tournament x WHERE x.tournament_id = t."id" AND x.status = 'approved') THEN 'Full'
        WHEN t."type" = 'alliance' AND me.led_alliance IS NULL THEN 'Alliance leaders only'
        WHEN CASE WHEN t."type" = 'alliance' THEN me.alliance_rank ELSE me.team_rank END < t."minimumRank" THEN 'Rank too low'
        WHEN schedule_clash(t."id",
               CASE WHEN t."type" = 'team' THEN me.team_name END::varchar,
               CASE WHEN t."type" = 'alliance' THEN me.led_alliance END::varchar, false) IS NOT NULL THEN 'Dates clash'
        WHEN side_cannot_field(t."id", CASE WHEN t."type" = 'alliance' THEN me.led_alliance ELSE me.team_name END::varchar)
             IS NOT NULL THEN 'Not enough players'
      END AS reason) r
   WHERE t."startDate" > current_date
   ORDER BY t."startDate", t."id"`,
  [await ledTeam(currentUser(req).username)])));

leaderRouter.delete("/leader/registrations/:tournamentId", leader, handle(async (req) => {
  await callProcedure("sp_withdraw_registration", [currentUser(req).username, pathId(req.params.tournamentId)]);
}));

leaderRouter.get("/leader/disputes", leader, handle((req) => many(`
  SELECT d.match_id AS "matchId", m.match_name AS "matchName", t.tournament_name AS "tournamentName",
         d.date, d.status, d.description
    FROM dispute d JOIN "match" m ON m.match_id = d.match_id JOIN tournament t ON t.tournament_id = m.tournament_id
   WHERE d.team_name = (SELECT team_name FROM leader WHERE username = $1) ORDER BY d.date DESC`, [currentUser(req).username])));

// the team's matches with its own lineup
leaderRouter.get("/leader/matches", leader, handle(async (req, res) => list(req, res, `
  SELECT x.*, g.team_size AS "playersNeeded",
         ARRAY(SELECT pm.username::text FROM players_in_match pm
                WHERE pm.match_id = x."id" AND pm.username IN (
                  SELECT username FROM leader WHERE team_name = $1
                  UNION ALL SELECT username FROM member WHERE team_name = $1 AND status = 'accepted')
                  AND NOT is_banned(pm.username)
                ORDER BY 1) AS "lineup",
         disputes_left($1, x."tournamentId") AS "disputesLeft",
         -- a lost result can be disputed until a later round is played or the prizes are distributed, and
         -- only while the team has not used its one dispute in the tournament (upheld or not)
         (x.winner IS NOT NULL AND x.winner <> $1 AND disputes_left($1, x."tournamentId") > 0
          AND NOT EXISTS (SELECT 1 FROM "match" later JOIN teams_in_match lt ON lt.match_id = later.match_id
                           WHERE later.tournament_id = x."tournamentId" AND later.round > x.round AND lt.winner IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM prizes_in_tournament pt
                           WHERE pt.tournament_id = x."tournamentId" AND pt.status = 'distributed')) AS "canDispute"
    FROM (${matchSelect}) AS x JOIN game g ON g.game_name = x.game
   WHERE $1 IN (x.team1, x.team2)`,
  ["scheduledTime", "status", "tournamentName", "game"], "scheduledTime", [await ledTeam(currentUser(req).username)])));

leaderRouter.get("/leader/alliance-requests", leader, handle(async (req) => many(`
  SELECT t.team_name AS "name", t.points, r.rank_name AS "rankName", l.username AS "leader"
    FROM team t JOIN rank r ON r.rank_id = t.rank LEFT JOIN leader l ON l.team_name = t.team_name
   WHERE t.alliance_name = $1 AND t.alliance_status = 'pending' ORDER BY t.team_name`,
  [await ledAlliance(currentUser(req).username)])));

// upcoming alliance-tournament matches: which of our teams plays, and which could play instead
leaderRouter.get("/leader/alliance-matches", leader, handle(async (req) => many(`
  SELECT x.*, ours.team_name AS "ourTeam",
         ARRAY(SELECT c.team_name::text FROM team c
                WHERE c.alliance_name = $1 AND c.alliance_status = 'accepted' AND c.team_name <> ours.team_name
                  AND NOT EXISTS (SELECT 1 FROM "match" o JOIN teams_in_match om ON om.match_id = o.match_id
                                   WHERE o.tournament_id = x."tournamentId" AND o.round = x.round
                                     AND c.team_name IN (om.team1, om.team2)
                                     AND (om.winner IS NOT NULL OR o.scheduled_time <= now() OR o.completed))
                ORDER BY 1) AS "otherTeams"
    FROM (${matchSelect}) AS x
    JOIN alliance_tournament at ON at.tournament_id = x."tournamentId"
    JOIN team ours ON ours.team_name IN (x.team1, x.team2) AND ours.alliance_name = $1 AND ours.alliance_status = 'accepted'
   WHERE x."status" = 'upcoming'
   ORDER BY x."scheduledTime", x."id"`,
  [await ledAlliance(currentUser(req).username)])));

// invites the team has sent and not had answered yet
leaderRouter.get("/leader/invites", leader, handle(async (req) => many(`
  SELECT i.username, p.points, r.rank_name AS "rankName", i.created_at AS "invitedAt"
    FROM invite i JOIN player p USING (username) JOIN rank r ON r.rank_id = p.rank
   WHERE i.team_name = $1 ORDER BY i.created_at DESC`, [await ledTeam(currentUser(req).username)])));

// players the team can invite: active, not in a team, not invited by this team yet
leaderRouter.get("/leader/invitable-players", leader, handle(async (req) => many(`
  SELECT p.username, p.points, r.rank_name AS "rankName"
    FROM player p JOIN rank r ON r.rank_id = p.rank JOIN member m USING (username)
   WHERE p.status = 'active' AND m.status IS DISTINCT FROM 'accepted'
     AND NOT EXISTS (SELECT 1 FROM invite i WHERE i.username = p.username AND i.team_name = $1)
   ORDER BY p.points DESC, p.username`, [await ledTeam(currentUser(req).username)])));
