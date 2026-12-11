// Public reading of matches: schedule, results and one match with its lineups
import { Router } from "express";
import { many, one } from "../lib/db.js";
import { handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { date, optional, parse, pathId, str } from "../lib/validate.js";

export const matchRouter = Router();

// status: played (has a winner), upcoming (not started), awaiting result (time passed, or marked completed)
export const matchSelect = `
  SELECT m.match_id AS "id", m.match_name AS "matchName", m.scheduled_time AS "scheduledTime",
         m.scheduled_time::date AS "date", m.round,
         m.tournament_id AS "tournamentId", t.tournament_name AS "tournamentName", m.game,
         tm.team1, tm.team2, tm.winner, m.completed,
         CASE WHEN tm.winner IS NOT NULL THEN 'played'
              WHEN m.scheduled_time > now() AND NOT m.completed THEN 'upcoming' ELSE 'awaiting result' END AS "status",
         m.venue_id AS "venueId", v.venue_name AS "venueName",
         m.referee_id AS "refereeId", rf.referee_name AS "refereeName"
    FROM "match" m
    JOIN teams_in_match tm ON tm.match_id = m.match_id
    JOIN tournament t ON t.tournament_id = m.tournament_id
    JOIN venue v ON v.venue_id = m.venue_id
    JOIN referee rf ON rf.referee_id = m.referee_id`;

// besides the column filters: team, player (in the lineup), from and to (dates, inclusive)
matchRouter.get("/matches", handle((req, res) => {
  const f = parse({ team: optional(str(100)), player: optional(str(50)), from: optional(date), to: optional(date) }, req.query);
  const args: unknown[] = [];
  const where: string[] = [];
  const add = (value: unknown, condition: (placeholder: string) => string) => {
    if (value !== undefined) where.push(condition(`$${args.push(value)}`));
  };
  add(f.team, (p) => `${p} IN ("team1", "team2")`);
  add(f.player, (p) => `EXISTS (SELECT 1 FROM players_in_match pm WHERE pm.match_id = x."id" AND pm.username = ${p})`);
  add(f.from, (p) => `"date" >= ${p}::date`);
  add(f.to, (p) => `"date" <= ${p}::date`);
  const source = `SELECT * FROM (${matchSelect}) AS x${where.length ? ` WHERE ${where.join(" AND ")}` : ""}`;
  return list(req, res, source,
    ["scheduledTime", "date", "id", "matchName", "round", "tournamentId", "tournamentName", "game", "status", "winner", "venueName"],
    "scheduledTime", args);
}));

matchRouter.get("/matches/:id", handle(async (req) => {
  const id = pathId(req.params.id);
  const match = await one(`SELECT * FROM (${matchSelect}) AS m WHERE "id" = $1`, [id], "Match not found");
  // a lineup player belongs to the team they are in now; former players are listed with no team
  const players = await many(`
    SELECT pm.username, COALESCE(l.team_name, m.team_name) AS team
      FROM players_in_match pm
      LEFT JOIN leader l ON l.username = pm.username
      LEFT JOIN member m ON m.username = pm.username AND m.status = 'accepted'
     WHERE pm.match_id = $1 ORDER BY pm.username`, [id]);
  const of = (team: string) => players.filter((p) => p.team === team).map((p) => p.username);
  const { team_size: playersNeeded } = await one(`SELECT g.team_size FROM "match" m JOIN game g ON g.game_name = m.game WHERE m.match_id = $1`, [id], "Match not found");
  return {
    ...match,
    playersNeeded,
    lineups: [match.team1, match.team2].map((team) => ({ team, players: of(team) })),
    formerPlayers: players.filter((p) => p.team !== match.team1 && p.team !== match.team2).map((p) => p.username),
  };
}));
