import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "database";

export const router = Router();

const reports: Record<string, string> = {
  // managerial
  "m1-user-summary": "rpt_m1_user_summary",
  "m2-player-rating-stats": "rpt_m2_player_rating_stats",
  "m3-team-rating-stats": "rpt_m3_team_rating_stats",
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

router.get("/reports", (_req, res) => res.json(Object.keys(reports)));
router.get("/reports/:name", async (req, res) => {
  const view = reports[req.params.name];
  if (!view) return res.status(404).json({ error: "Unknown report" });
  const { rows } = await pool.query(`SELECT * FROM ${view}`); // view name comes from the whitelist above
  res.json(rows);
});

// Wraps a stored-procedure call and turns database exceptions into 400 responses.
const call = (fn: (body: any) => Promise<unknown>) => async (req: any, res: any) => {
  try {
    res.json((await fn(req.body)) ?? { ok: true });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
};

router.post("/auth/change-password", call(async (b) => {
  await pool.query("CALL sp_change_password($1, $2)", [b.username, await bcrypt.hash(b.newPassword, 10)]);
}));

router.post("/admin/admins", call(async (b) => {
  await pool.query("CALL sp_create_admin($1, $2, $3, $4)",
    [b.creator, b.username, b.email, await bcrypt.hash(b.password, 10)]);
}));

router.post("/organizer/registrations/decision", call(async (b) => {
  await pool.query("CALL sp_decide_registration($1, $2, $3, $4)", [b.organizer, b.tournamentId, b.team, b.approve]);
}));

router.post("/admin/ban", call(async (b) => {
  const r = await pool.query("CALL sp_ban_user($1, $2, $3, $4, NULL::int)", [b.admin, b.username, b.start, b.end]);
  return { removedFromMatches: r.rows[0].p_removed };
}));

router.post("/organizer/distribute-prizes", call(async (b) => {
  await pool.query("CALL sp_distribute_prizes($1, $2)", [b.organizer, b.tournamentId]);
}));
