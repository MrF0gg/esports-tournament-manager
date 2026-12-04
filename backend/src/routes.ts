import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "database";
import { requireAuth, currentUser } from "./auth.js";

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
    [currentUser(req).username, b.tournamentId, b.team, b.approve]);
}));

router.post("/organizer/distribute-prizes", requireAuth("organizer"), call(async (b, req) => {
  await pool.query("CALL sp_distribute_prizes($1, $2)", [currentUser(req).username, b.tournamentId]);
}));
