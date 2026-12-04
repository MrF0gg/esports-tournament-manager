import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "database";
import { requireAuth, currentUser, type Role } from "./auth.js";

export const router = Router();

const reports: Record<string, string> = {
  // managerial
  "m1-user-summary": "rpt_m1_user_summary",
  "m2-player-points-stats": "rpt_m2_player_points_stats",
  "m3-team-points-stats": "rpt_m3_team_points_stats",
  "m4-alliance-size-stats": "rpt_m4_alliance_size_stats",
  "m5-prize-pool-stats": "rpt_m5_prize_pool_stats",
  "m6-matches-per-tournament-stats": "rpt_m6_matches_per_tournament_stats",
  "m7-referee-workload-stats": "rpt_m7_referee_workload_stats",
  "m8-dispute-summary": "rpt_m8_dispute_summary",
  // detailed
  "d1-team-standings": "rpt_d1_team_standings",
  "d2-player-performance": "rpt_d2_player_performance",
  "d3-tournament-overview": "rpt_d3_tournament_overview",
};

// Reports are an admin functionality
router.get("/reports", requireAuth("admin"), (_req, res) => res.json(Object.keys(reports)));
router.get("/reports/:name", requireAuth("admin"), async (req, res) => {
  const view = reports[req.params.name];
  if (!view) return res.status(404).json({ error: "Unknown report" });
  const { rows } = await pool.query(`SELECT * FROM ${view}`); // view name comes from the whitelist above
  res.json(rows);
});

// Wraps a stored-procedure call and turns database exceptions into 400 responses.
const call = (fn: (body: any, req: any) => Promise<unknown>) => async (req: any, res: any) => {
  try {
    res.json((await fn(req.body ?? {}, req)) ?? { ok: true });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
};

// Any logged-in user changes their OWN password (current password required)
router.post("/auth/change-password", requireAuth(), call(async (b, req) => {
  const { username } = currentUser(req);
  if (!b.newPassword || String(b.newPassword).length < 8) throw new Error("New password must be at least 8 characters");
  const { rows } = await pool.query("SELECT password FROM users WHERE username = $1", [username]);
  if (!(await bcrypt.compare(String(b.currentPassword ?? ""), rows[0].password))) throw new Error("Current password is incorrect");
  await pool.query("CALL sp_change_password($1, $2)", [username, await bcrypt.hash(b.newPassword, 10)]);
}));

router.post("/admin/admins", requireAuth("admin"), call(async (b, req) => {
  await pool.query("CALL sp_create_admin($1, $2, $3, $4)",
    [currentUser(req).username, b.username, b.email, await bcrypt.hash(b.password, 10)]);
}));

router.post("/admin/ban", requireAuth("admin"), call(async (b, req) => {
  const r = await pool.query("CALL sp_ban_user($1, $2, $3, $4, NULL::int)",
    [currentUser(req).username, b.username, b.start, b.end]);
  return { removedFromMatches: r.rows[0].p_removed };
}));

router.post("/organizer/registrations/decision", requireAuth("organizer"), call(async (b, req) => {
  await pool.query("CALL sp_decide_registration($1, $2, $3, $4)",
    [currentUser(req).username, b.tournamentId, b.participant, b.approve]);
}));

// publishes standings without paying out; distribute-prizes does this itself too
router.post("/organizer/standings", requireAuth("organizer"), call(async (b, req) => {
  await pool.query("CALL sp_calculate_standings($1, $2)", [currentUser(req).username, b.tournamentId]);
}));

router.post("/organizer/distribute-prizes", requireAuth("organizer"), call(async (b, req) => {
  await pool.query("CALL sp_distribute_prizes($1, $2)", [currentUser(req).username, b.tournamentId]);
}));

// Routes whose procedure takes the logged-in username followed by body fields, in order.
// The procedure itself checks ownership (leader of that team, organizer of that tournament).
const procedureRoute = (path: string, role: Role, procedure: string, fields: string[]) =>
  router.post(path, requireAuth(role), call(async (b, req) => {
    const args = [currentUser(req).username, ...fields.map((f) => b[f])];
    await pool.query(`CALL ${procedure}(${args.map((_, i) => "$" + (i + 1)).join(", ")})`, args);
  }));

procedureRoute("/player/join-requests", "player", "sp_request_join_team", ["team"]);
procedureRoute("/player/teams", "player", "sp_create_team", ["team"]);
procedureRoute("/leader/join-requests/decision", "player", "sp_decide_join_request", ["player", "approve"]);
procedureRoute("/leader/alliances", "player", "sp_create_alliance", ["alliance"]);
procedureRoute("/leader/registrations", "player", "sp_register_tournament", ["tournamentId"]);
procedureRoute("/leader/disputes", "player", "sp_file_dispute", ["matchId", "description"]);
procedureRoute("/organizer/match-results", "organizer", "sp_record_match_result", ["matchId", "winner"]);
procedureRoute("/organizer/disputes/decision", "organizer", "sp_resolve_dispute", ["leader", "matchId", "uphold"]);

procedureRoute("/player/team/leave", "player", "sp_leave_team", []);
procedureRoute("/leader/members/remove", "player", "sp_remove_member", ["player"]);
procedureRoute("/leader/transfer", "player", "sp_transfer_leadership", ["player"]);
procedureRoute("/leader/alliance-requests", "player", "sp_request_join_alliance", ["alliance"]);
procedureRoute("/leader/alliance-requests/decision", "player", "sp_decide_alliance_request", ["team", "approve"]);
procedureRoute("/leader/alliance-teams/remove", "player", "sp_remove_from_alliance", ["team"]);
procedureRoute("/leader/lineups", "player", "sp_set_lineup", ["matchId", "players"]);

router.post("/organizer/matches", requireAuth("organizer"), call(async (b, req) => {
  const r = await pool.query("CALL sp_schedule_match($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULL::int)",
    [currentUser(req).username, b.tournamentId, b.name, b.time, b.round, b.venueId, b.refereeId, b.game, b.team1, b.team2]);
  return { matchId: r.rows[0].p_match };
}));

router.post("/organizer/brackets", requireAuth("organizer"), call(async (b, req) => {
  const r = await pool.query("CALL sp_generate_bracket($1, $2, $3, NULL::int)", [currentUser(req).username, b.tournamentId, b.start]);
  return { matchesCreated: r.rows[0].p_created };
}));
procedureRoute("/leader/alliance-matches/team", "player", "sp_choose_alliance_team", ["matchId", "team"]);

// upcoming matches where the leader's team lacks players (for example after a ban)
router.get("/leader/short-lineups", requireAuth("player"), async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM vw_short_lineups WHERE leader_name = $1 ORDER BY scheduled_time",
    [currentUser(req).username]);
  res.json(rows);
});

router.post("/organizer/tournaments", requireAuth("organizer"), call(async (b, req) => {
  const r = await pool.query("CALL sp_create_tournament($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NULL::int)",
    [currentUser(req).username, b.name, b.startDate, b.endDate, b.stages, b.country, b.minimumRank, b.sponsorId, b.games,
      JSON.stringify(b.prizes ?? []), b.mainTournamentId ?? null, b.minPlacement ?? null]);
  return { tournamentId: r.rows[0].p_tournament };
}));
