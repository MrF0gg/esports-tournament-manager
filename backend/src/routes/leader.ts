// Team leader and alliance leader. Tokens say "player": the procedures check leadership.
import { Router } from "express";
import { pool } from "database";
import { handle } from "../lib/errors.js";
import { procedureRoute } from "../lib/procedure.js";
import { array, bool, int, str } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";

export const leaderRouter = Router();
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
post("/leader/alliance-matches/team", "sp_choose_alliance_team", { matchId: int(), team: str(100) });

// upcoming matches where the leader's team lacks players (for example after a ban)
leaderRouter.get("/leader/short-lineups", requireAuth("player"), handle(async (req) => {
  const { rows } = await pool.query(
    `SELECT leader_name, team_name, match_id, match_name, scheduled_time, players_needed, players_assigned::int
       FROM vw_short_lineups WHERE leader_name = $1 ORDER BY scheduled_time`,
    [currentUser(req).username]);
  return rows;
}));
