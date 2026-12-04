// Statistical reports (admin)
import { Router } from "express";
import { pool } from "database";
import { ApiError, handle } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";

export const reportsRouter = Router();

const reports: Record<string, string> = {
  // simple (managerial)
  "m1-user-summary": "rpt_m1_user_summary",
  "m2-player-points-stats": "rpt_m2_player_points_stats",
  "m3-team-points-stats": "rpt_m3_team_points_stats",
  "m4-alliance-size-stats": "rpt_m4_alliance_size_stats",
  "m5-prize-pool-stats": "rpt_m5_prize_pool_stats",
  "m6-matches-per-tournament-stats": "rpt_m6_matches_per_tournament_stats",
  "m7-referee-workload-stats": "rpt_m7_referee_workload_stats",
  "m8-dispute-summary": "rpt_m8_dispute_summary",
  // complex (detailed)
  "d1-team-standings": "rpt_d1_team_standings",
  "d2-player-performance": "rpt_d2_player_performance",
  "d3-tournament-overview": "rpt_d3_tournament_overview",
};

reportsRouter.get("/reports", requireAuth("admin"), (_req, res) => res.json(Object.keys(reports)));

reportsRouter.get("/reports/:name", requireAuth("admin"), handle(async (req) => {
  if (!Object.hasOwn(reports, req.params.name)) throw new ApiError(404, "Unknown report");
  const { rows } = await pool.query(`SELECT * FROM ${reports[req.params.name]}`); // name comes from the list above
  return rows;
}));
