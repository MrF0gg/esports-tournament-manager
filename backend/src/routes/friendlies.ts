// Friendly matches: a leader of a Master-or-higher team invites any other team. Always online; no tournament
// and no points. The host may start it early; then the host records the winner and the invited team confirms
// it. The procedures check who may do what.
import { Router } from "express";
import { many, one } from "../lib/db.js";
import { ApiError, handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { callProcedure, procedureRoute } from "../lib/procedure.js";
import { array, bool, dateTime, int, parse, str } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";

export const friendlyRouter = Router();
const leader = requireAuth("player");

// state: what the friendly is waiting for, in one word or two
export const friendlySelect = `
  SELECT f.friendly_id AS "id", f.host_team AS "hostTeam", f.guest_team AS "guestTeam",
         f.host_team || ' vs ' || f.guest_team AS "teams", f.game, f.scheduled_time AS "scheduledTime",
         f.status, f.started, f.winner, f.result_status AS "resultStatus",
         CASE WHEN f.status IN ('declined', 'cancelled') THEN f.status
              WHEN f.status = 'invited' THEN CASE WHEN f.scheduled_time <= localtimestamp THEN 'expired' ELSE 'invited' END
              WHEN f.result_status = 'confirmed' THEN 'played'
              WHEN f.result_status = 'proposed' THEN 'awaiting confirmation'
              WHEN f.started OR f.scheduled_time <= localtimestamp THEN 'awaiting result'
              ELSE 'upcoming' END AS "state"
    FROM friendly_match f`;

// public list; teams_like=<team> finds a team's friendlies
friendlyRouter.get("/friendlies", handle((req, res) => list(req, res, friendlySelect,
  ["id", "hostTeam", "guestTeam", "teams", "game", "scheduledTime", "state"], "-scheduledTime")));

async function ledTeam(username: string) {
  const [row] = await many(`
    SELECT l.team_name AS "team", t.rank >= (SELECT rank_id FROM rank WHERE rank_name = 'Master') AS "canHost",
           r.rank_name AS "rankName"
      FROM leader l JOIN team t ON t.team_name = l.team_name JOIN rank r ON r.rank_id = t.rank
     WHERE l.username = $1`, [username]);
  if (!row) throw new ApiError(403, "Only team leaders manage friendlies");
  return row as { team: string; canHost: boolean; rankName: string };
}

// the leader's team's friendlies, with what the leader can do on each
friendlyRouter.get("/leader/friendlies", leader, handle(async (req) => {
  const me = await ledTeam(currentUser(req).username);
  const friendlies = await many(`
    SELECT x.*, CASE WHEN x."hostTeam" = $1 THEN 'host' ELSE 'guest' END AS "role",
           CASE WHEN x."hostTeam" = $1 THEN x."guestTeam" ELSE x."hostTeam" END AS "opponent",
           (x.state = 'invited' AND x."guestTeam" = $1) AS "canRespond",
           (x.state = 'upcoming' AND x."hostTeam" = $1) AS "canStart",
           (x.state IN ('invited', 'upcoming') AND (x."hostTeam" = $1 OR x.state = 'upcoming')) AS "canCancel",
           (x.state = 'awaiting result' AND x."hostTeam" = $1) AS "canRecord",
           (x.state = 'awaiting confirmation' AND x."guestTeam" = $1) AS "canConfirm",
           -- lineups: ours can change until the result is recorded (the invited team's once it accepted)
           (x.state IN ('upcoming', 'awaiting result') OR (x.state = 'invited' AND x."hostTeam" = $1)) AS "canEditLineup",
           (SELECT team_size FROM game WHERE game_name = x.game) AS "playersNeeded",
           friendly_lineup_count(x.id, $1) AS "playersReady",
           coalesce((SELECT array_agg(username ORDER BY username) FROM players_in_friendly
                      WHERE friendly_id = x.id AND team_name = $1 AND NOT is_banned(username)), '{}') AS "lineup",
           coalesce((SELECT array_agg(username ORDER BY username) FROM players_in_friendly
                      WHERE friendly_id = x.id AND team_name <> $1), '{}') AS "opponentLineup"
      FROM (${friendlySelect}) AS x
     WHERE $1 IN (x."hostTeam", x."guestTeam")
     ORDER BY x."scheduledTime" DESC, x.id DESC`, [me.team]);
  return { ...me, friendlies };
}));

friendlyRouter.post("/leader/friendlies", leader, handle(async (req) => {
  const b = parse({ guest: str(100), game: str(100), time: dateTime }, req.body);
  const out = await callProcedure("sp_host_friendly", [currentUser(req).username, b.guest, b.game, b.time, null]);
  return one(`SELECT * FROM (${friendlySelect}) AS x WHERE x.id = $1`, [out.p_friendly], "Friendly not found");
}));

const post = (path: string, procedure: string, schema: Parameters<typeof procedureRoute>[4]) =>
  procedureRoute(friendlyRouter, path, "player", procedure, schema);
post("/leader/friendlies/respond", "sp_respond_friendly", { friendlyId: int(), accept: bool });
post("/leader/friendlies/cancel", "sp_cancel_friendly", { friendlyId: int() });
post("/leader/friendlies/start", "sp_start_friendly", { friendlyId: int() });
post("/leader/friendlies/result", "sp_record_friendly_result", { friendlyId: int(), winner: str(100) });
post("/leader/friendlies/confirm", "sp_confirm_friendly_result", { friendlyId: int(), confirm: bool });
post("/leader/friendlies/lineup", "sp_set_friendly_lineup", { friendlyId: int(), players: array(str(50), 1, 20) });
