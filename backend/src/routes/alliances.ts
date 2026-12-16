// Public reading of alliances: list, teams and history
import { Router } from "express";
import { many, one } from "../lib/db.js";
import { handle } from "../lib/errors.js";
import { list } from "../lib/list.js";

export const allianceRouter = Router();

const alliances = `
  SELECT a.alliance_name AS "id", a.alliance_name AS "name", a.founding_date AS "foundingDate", a.points,
         r.rank_name AS "rankName", a.leading_team AS "leadingTeam", l.username AS "leader",
         a.loss_protection AS "lossProtection", a.status,
         (SELECT count(*) FROM team t WHERE t.alliance_name = a.alliance_name AND t.alliance_status = 'accepted')::int
           AS "numberOfTeams"
    FROM alliance a
    JOIN rank r ON r.rank_id = a.rank
    LEFT JOIN leader l ON l.team_name = a.leading_team`;

// disbanded alliances leave the list (their own page and history stay)
allianceRouter.get("/alliances", handle((req, res) => list(req, res, `${alliances} WHERE a.status = 'active'`,
  ["name", "foundingDate", "points", "rankName", "leadingTeam", "leader", "numberOfTeams", "lossProtection"])));

const find = (name: string) => one(`SELECT * FROM (${alliances}) AS a WHERE "name" = $1`, [name], "Alliance not found");

allianceRouter.get("/alliances/:name", handle(async (req) => {
  const alliance = await find(req.params.name);
  const teams = await many(`
    SELECT t.team_name AS "name", t.points, r.rank_name AS "rankName"
      FROM team t JOIN rank r ON r.rank_id = t.rank
     WHERE t.alliance_name = $1 AND t.alliance_status = 'accepted'
     ORDER BY t.points DESC, t.team_name`, [alliance.name]);
  return { ...alliance, teams };
}));

// alliance tournaments the alliance registered for, with the games its teams won and lost in each
allianceRouter.get("/alliances/:name/history", handle(async (req) => {
  const alliance = await find(req.params.name);
  const tournaments = await many(`
    WITH played AS (
      SELECT m.tournament_id, count(tm.winner)::int AS played,
             count(*) FILTER (WHERE tm.winner IN (SELECT team_name FROM team
                                                   WHERE alliance_name = $1 AND alliance_status = 'accepted'))::int AS won
        FROM "match" m JOIN teams_in_match tm ON tm.match_id = m.match_id
        JOIN alliances_in_tournament ai ON ai.tournament_id = m.tournament_id AND ai.alliance_name = $1
       WHERE EXISTS (SELECT 1 FROM team te WHERE te.alliance_name = $1 AND te.alliance_status = 'accepted'
                        AND te.team_name IN (tm.team1, tm.team2))
       GROUP BY m.tournament_id)
    SELECT t.tournament_id AS "tournamentId", t.tournament_name AS "tournamentName", t.start_date AS "startDate",
           aa.status AS "registrationStatus", aa.placement, aa.points_change AS "pointsChange",
           aa.protection_earned AS "protectionEarned", aa.protection_used AS "protectionUsed",
           CASE WHEN EXISTS (SELECT 1 FROM prizes_in_tournament pz WHERE pz.tournament_id = t.tournament_id AND pz.status = 'distributed')
                  THEN 'finished'
                WHEN EXISTS (SELECT 1 FROM "match" m WHERE m.tournament_id = t.tournament_id) THEN 'ongoing'
                ELSE 'upcoming' END AS "stage",
           COALESCE(p.played, 0) AS "matchesPlayed", COALESCE(p.won, 0) AS "matchesWon",
           COALESCE(p.played - p.won, 0) AS "matchesLost"
      FROM alliances_in_tournament aa JOIN tournament t USING (tournament_id)
      LEFT JOIN played p USING (tournament_id)
     WHERE aa.alliance_name = $1
     ORDER BY t.start_date DESC, t.tournament_id`, [alliance.name]);
  const total = (key: string) => tournaments.reduce((sum, t) => sum + t[key], 0);
  return {
    alliance: alliance.name,
    matchesPlayed: total("matchesPlayed"), matchesWon: total("matchesWon"), matchesLost: total("matchesLost"),
    tournaments,
  };
}));
