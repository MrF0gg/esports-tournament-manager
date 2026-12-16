// Public reading of teams: list, roster and history
import { Router } from "express";
import { many, one } from "../lib/db.js";
import { handle } from "../lib/errors.js";
import { list } from "../lib/list.js";

export const teamRouter = Router();

// only accepted members and alliance memberships are shown
const teams = `
  SELECT t.team_name AS "id", t.team_name AS "name", t.founding_date AS "foundingDate", t.points,
         r.rank_name AS "rankName", l.username AS "leader", t.loss_protection AS "lossProtection", t.status,
         CASE WHEN t.alliance_status = 'accepted' THEN t.alliance_name END AS "allianceName",
         (SELECT count(*) FROM member m WHERE m.team_name = t.team_name AND m.status = 'accepted')::int
           + (l.username IS NOT NULL)::int AS "numberOfPlayers"
    FROM team t
    JOIN rank r ON r.rank_id = t.rank
    LEFT JOIN leader l ON l.team_name = t.team_name`;

// disbanded teams leave the list (their own page and history stay)
teamRouter.get("/teams", handle((req, res) => list(req, res, `${teams} WHERE t.status = 'active'`,
  ["name", "foundingDate", "points", "rankName", "leader", "allianceName", "numberOfPlayers", "lossProtection"])));

const find = (name: string) => one(`SELECT * FROM (${teams}) AS t WHERE "name" = $1`, [name], "Team not found");

teamRouter.get("/teams/:name", handle(async (req) => {
  const team = await find(req.params.name);
  const roster = await many(`
    SELECT p.username, p.points, r.rank_name AS "rankName", x.leader AS "isLeader"
      FROM (SELECT username, true AS leader FROM leader WHERE team_name = $1
            UNION ALL
            SELECT username, false FROM member WHERE team_name = $1 AND status = 'accepted') x
      JOIN player p ON p.username = x.username
      JOIN rank r ON r.rank_id = p.rank
     ORDER BY x.leader DESC, p.username`, [team.name]);
  return { ...team, roster };
}));

// tournaments the team registered for or played in, with its match record in each. In alliance tournaments the
// registration, placement and points belong to the alliance: those of the team's alliance are shown ("entry").
// stage: upcoming (not drawn), ongoing (drawn, prizes not given) or finished.
teamRouter.get("/teams/:name/history", handle(async (req) => {
  const team = await find(req.params.name);
  const tournaments = await many(`
    WITH played AS (
      SELECT m.tournament_id, count(tm.winner)::int AS played,
             count(*) FILTER (WHERE tm.winner = $1)::int AS won
        FROM "match" m JOIN teams_in_match tm ON tm.match_id = m.match_id
       WHERE $1 IN (tm.team1, tm.team2)
       GROUP BY m.tournament_id),
    entered AS (
      SELECT tournament_id, $1::varchar AS entry, status, placement, points_change, protection_earned, protection_used
        FROM teams_in_tournament WHERE team_name = $1
      UNION ALL
      SELECT ai.tournament_id, ai.alliance_name, ai.status, ai.placement, ai.points_change, ai.protection_earned, ai.protection_used
        FROM alliances_in_tournament ai JOIN team te ON te.alliance_name = ai.alliance_name
       WHERE te.team_name = $1 AND te.alliance_status = 'accepted')
    SELECT t.tournament_id AS "tournamentId", t.tournament_name AS "tournamentName", t.start_date AS "startDate",
           COALESCE(e.entry, $1) AS "entry", e.status AS "registrationStatus", e.placement, e.points_change AS "pointsChange",
           COALESCE(e.protection_earned, false) AS "protectionEarned", COALESCE(e.protection_used, false) AS "protectionUsed",
           CASE WHEN EXISTS (SELECT 1 FROM prizes_in_tournament pz WHERE pz.tournament_id = t.tournament_id AND pz.status = 'distributed')
                  THEN 'finished'
                WHEN EXISTS (SELECT 1 FROM "match" m WHERE m.tournament_id = t.tournament_id) THEN 'ongoing'
                ELSE 'upcoming' END AS "stage",
           COALESCE(p.played, 0) AS "matchesPlayed", COALESCE(p.won, 0) AS "matchesWon",
           COALESCE(p.played - p.won, 0) AS "matchesLost"
      FROM played p
      FULL JOIN entered e USING (tournament_id)
      JOIN tournament t USING (tournament_id)
     ORDER BY t.start_date DESC, t.tournament_id`, [team.name]);
  const total = (key: string) => tournaments.reduce((sum, t) => sum + t[key], 0);
  return {
    team: team.name,
    matchesPlayed: total("matchesPlayed"), matchesWon: total("matchesWon"), matchesLost: total("matchesLost"),
    tournaments,
  };
}));
