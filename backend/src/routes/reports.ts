// Statistical reports (admin)
import { Router } from "express";
import { many } from "../lib/db.js";
import { ApiError, handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { requireAuth } from "../middleware/auth.js";

export const reportsRouter = Router();
const admin = requireAuth("admin");

// Simple (managerial) reports are one summary row of aggregates.
// Complex (detailed) reports have columns: they take filters (?column=value or ?column_like=text), sorting and paging.
const reports: Record<string, { title: string; view: string; columns?: string[]; sort?: string }> = {
  "m1-user-summary": { title: "User accounts", view: "rpt_m1_user_summary" },
  "m2-player-points-stats": { title: "Player points", view: "rpt_m2_player_points_stats" },
  "m3-team-points-stats": { title: "Team points", view: "rpt_m3_team_points_stats" },
  "m4-alliance-size-stats": { title: "Alliance sizes", view: "rpt_m4_alliance_size_stats" },
  "m5-prize-pool-stats": { title: "Prize pool", view: "rpt_m5_prize_pool_stats" },
  "m6-matches-per-tournament-stats": { title: "Matches per tournament", view: "rpt_m6_matches_per_tournament_stats" },
  "m7-referee-workload-stats": { title: "Referee workload", view: "rpt_m7_referee_workload_stats" },
  "m8-dispute-summary": { title: "Disputes", view: "rpt_m8_dispute_summary" },
  "d1-team-standings": {
    title: "Team standings per tournament", view: "rpt_d1_team_standings", sort: "tournament_name,placement",
    columns: ["tournament_name", "placement", "team_name", "matches_played", "matches_won"],
  },
  "d2-player-performance": {
    title: "Player performance", view: "rpt_d2_player_performance", sort: "-matches_won,-points",
    columns: ["username", "team_name", "points", "rank_name", "matches_played", "matches_won", "win_rate_pct"],
  },
  "d3-tournament-overview": {
    title: "Activity per organizer and sponsor", view: "rpt_d3_tournament_overview", sort: "-cash_prize_pool",
    columns: ["organizer_name", "sponsor_name", "tournaments", "matches", "cash_prize_pool", "non_cash_prizes"],
  },
};

reportsRouter.get("/reports", admin, (_req, res) => res.json(Object.entries(reports).map(
  ([name, r]) => ({ id: name, name, title: r.title, type: r.columns ? "complex" : "simple" }))));

reportsRouter.get("/reports/:name", admin, handle((req, res) => {
  if (!Object.hasOwn(reports, req.params.name)) throw new ApiError(404, "Unknown report");
  const { view, columns, sort } = reports[req.params.name]; // view names come from the list above
  return columns ? list(req, res, `SELECT * FROM ${view}`, columns, sort) : many(`SELECT * FROM ${view}`);
}));
