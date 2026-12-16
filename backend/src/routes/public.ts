// No login needed: health check, lookup lists for dropdowns, leaderboards and player profiles
import { Router } from "express";
import { pool } from "database";
import { many, one } from "../lib/db.js";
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

// ---------- lookup lists (contact emails stay private) ----------
const lookup = (path: string, source: string, columns: string[], defaultSort: string) =>
  publicRouter.get(path, handle((req, res) => list(req, res, source, columns, defaultSort)));

lookup("/games",
  `SELECT game_name AS "id", game_name AS "name", team_size AS "teamSize", category, publisher FROM game`,
  ["name", "teamSize", "category", "publisher"], "name");
lookup("/venues",
  `SELECT venue_id AS "id", venue_name AS "name", country, city, street FROM venue`,
  ["id", "name", "country", "city"], "name");
lookup("/sponsors",
  `SELECT sponsor_id AS "id", sponsor_name AS "name", industry FROM sponsor`,
  ["id", "name", "industry"], "name");
lookup("/referees",
  `SELECT referee_id AS "id", referee_name AS "name", game AS "game", certification_level AS "certificationLevel" FROM referee`,
  ["id", "name", "game", "certificationLevel"], "name");

publicRouter.get("/ranks", handle(() =>
  many(`SELECT rank_id AS "id", rank_name AS "name", required_points AS "requiredPoints" FROM rank ORDER BY rank_id`)));

// ---------- leaderboards (equal points share a position) ----------
const leaderboard = (path: string, table: string, key: string, where = "") =>
  lookup(path, `
    SELECT x.${key} AS "id", x.${key} AS "name", rank() OVER (ORDER BY x.points DESC)::int AS "position",
           x.points, r.rank_name AS "rankName"
      FROM ${table} x JOIN rank r ON r.rank_id = x.rank ${where}`,
    ["position", "name", "points", "rankName"], "position");

leaderboard("/leaderboards/players", "player", "username", "WHERE x.status = 'active'"); // deleted accounts drop out
leaderboard("/leaderboards/teams", "team", "team_name", "WHERE x.status = 'active'");
leaderboard("/leaderboards/alliances", "alliance", "alliance_name", "WHERE x.status = 'active'");

// public view of a player: no email or ban details
publicRouter.get("/players/:username", handle(async (req) => {
  const { teamName, ...player } = await one(`
    SELECT p.username AS "id", p.username, p.points, r.rank_name AS "rankName", p.status = 'deleted' AS "deleted",
           COALESCE(l.team_name, m.team_name) AS "teamName", l.username IS NOT NULL AS "isTeamLeader",
           player_win_streak(p.username) AS "winStreak",
           streak_multiplier(player_win_streak(p.username) + 1)::float8 AS "nextWinMultiplier"
      FROM player p
      JOIN rank r ON r.rank_id = p.rank
      LEFT JOIN leader l ON l.username = p.username
      LEFT JOIN member m ON m.username = p.username AND m.status = 'accepted'
     WHERE p.username = $1`, [req.params.username], "Player not found");
  return { ...player, team: teamName };
}));
