import { Router } from "express";
import { pool } from "database";
import { handle } from "../lib/errors.js";
import { list } from "../lib/list.js";

export const publicRouter = Router();

publicRouter.get("/health", handle(async (_req, res) => {
  try {
    await pool.query("SELECT 1");
  } catch (e) {
    console.error("health check", e);
    res.status(503).json({ ok: false });
    return;
  }
  return { ok: true };
}));

const tournaments = `
  SELECT t.tournament_id AS "id", t.tournament_id AS "tournamentId", t.tournament_name AS "tournamentName",
         t.start_date AS "startDate", t.end_date AS "endDate", t.number_of_stages AS "numberOfStages", t.country,
         t.minimum_rank AS "minimumRank", r.rank_name AS "minimumRankName",
         t.sponsor_id AS "sponsorId", s.sponsor_name AS "sponsorName",
         t.organizer_name AS "organizerName", o.organization_name AS "organizationName",
         CASE WHEN tt.tournament_id IS NULL THEN 'alliance' ELSE 'team' END AS "type",
         COALESCE(tt.game_name::text,
           (SELECT string_agg(g.game_name, ', ' ORDER BY g.game_name) FROM games_in_alliance_tournament g
             WHERE g.tournament_id = t.tournament_id)) AS "games"
    FROM tournament t
    JOIN rank r ON r.rank_id = t.minimum_rank
    JOIN sponsor s ON s.sponsor_id = t.sponsor_id
    JOIN organizer o ON o.username = t.organizer_name
    LEFT JOIN team_tournament tt ON tt.tournament_id = t.tournament_id`;

publicRouter.get("/tournaments", handle((req, res) => list(req, res, tournaments,
  ["tournamentId", "tournamentName", "startDate", "endDate", "country", "type", "games", "sponsorName", "organizerName", "minimumRank"])));
