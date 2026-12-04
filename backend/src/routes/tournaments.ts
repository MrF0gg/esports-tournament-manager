// Public reading of tournaments: list, details, participants, bracket and standings
import { Router } from "express";
import { many, one } from "../lib/db.js";
import { handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { pathId } from "../lib/validate.js";
import { matchSelect } from "./matches.js";

export const tournamentRouter = Router();

export const tournamentSelect = `
  SELECT t.tournament_id AS "id", t.tournament_id AS "tournamentId", t.tournament_name AS "tournamentName",
         t.start_date AS "startDate", t.end_date AS "endDate", t.number_of_stages AS "numberOfStages", t.country,
         -- completed once its prizes are distributed; ongoing from the start date or the first played match
         CASE WHEN EXISTS (SELECT 1 FROM prizes_in_tournament pt WHERE pt.tournament_id = t.tournament_id AND pt.status = 'distributed')
                THEN 'completed'
              WHEN t.start_date > current_date AND NOT EXISTS (
                     SELECT 1 FROM "match" m JOIN teams_in_match tm ON tm.match_id = m.match_id
                      WHERE m.tournament_id = t.tournament_id AND (tm.winner IS NOT NULL OR m.completed))
                THEN 'upcoming'
              ELSE 'ongoing' END AS "status",
         t.minimum_rank AS "minimumRank", r.rank_name AS "minimumRankName",
         t.sponsor_id AS "sponsorId", s.sponsor_name AS "sponsorName",
         t.organizer_name AS "organizerName", o.organization_name AS "organizationName",
         CASE WHEN tt.tournament_id IS NULL THEN 'alliance' ELSE 'team' END AS "type",
         power(2, t.number_of_stages)::int AS "places", t.has_prerequisites AS "hasPrerequisites",
         (SELECT coalesce(sum(p.min_placement), 0)::int FROM tournament_prerequisites p
           WHERE p.main_tournament = t.tournament_id) AS "qualifierPlaces",
         COALESCE(tt.game_name::text,
           (SELECT string_agg(g.game_name, ', ' ORDER BY g.game_name) FROM games_in_alliance_tournament g
             WHERE g.tournament_id = t.tournament_id)) AS "games"
    FROM tournament t
    JOIN rank r ON r.rank_id = t.minimum_rank
    JOIN sponsor s ON s.sponsor_id = t.sponsor_id
    JOIN organizer o ON o.username = t.organizer_name
    LEFT JOIN team_tournament tt ON tt.tournament_id = t.tournament_id`;

tournamentRouter.get("/tournaments", handle((req, res) => list(req, res, tournamentSelect,
  ["tournamentId", "tournamentName", "startDate", "endDate", "status", "country", "type", "games",
    "sponsorName", "organizerName", "minimumRank", "hasPrerequisites"])));

/** The tournament named by :id, or 404. */
const find = (raw: string) =>
  one(`SELECT * FROM (${tournamentSelect}) AS t WHERE "id" = $1`, [pathId(raw)], "Tournament not found");

const prizes = (id: number) => many(`
  SELECT tp.placement, p.type, p.amount::float8 AS "amount", p.description, tp.status
    FROM prizes_in_tournament tp JOIN prize p USING (prize_id)
   WHERE tp.tournament_id = $1 ORDER BY tp.placement`, [id]);

// registered teams or alliances (a tournament only ever has one kind)
const participants = (id: number) => many(`
  SELECT x.name AS "name", x.status, x.placement, x.points, r.rank_name AS "rankName"
    FROM (SELECT tt.team_name AS name, tt.status, tt.placement, te.points, te.rank
            FROM teams_in_tournament tt JOIN team te USING (team_name) WHERE tt.tournament_id = $1
          UNION ALL
          SELECT aa.alliance_name, aa.status, aa.placement, al.points, al.rank
            FROM alliances_in_tournament aa JOIN alliance al USING (alliance_name) WHERE aa.tournament_id = $1) x
    JOIN rank r ON r.rank_id = x.rank
   ORDER BY x.placement NULLS LAST, x.name`, [id]);

tournamentRouter.get("/tournaments/:id", handle(async (req) => {
  const t = await find(req.params.id);
  const [prizeList, qualifiers, qualifiesFor] = await Promise.all([
    prizes(t.id),
    // sub tournaments whose top places enter this one
    many(`SELECT p.sub_tournament AS "tournamentId", s.tournament_name AS "tournamentName", p.min_placement AS "minPlacement"
            FROM tournament_prerequisites p JOIN tournament s ON s.tournament_id = p.sub_tournament
           WHERE p.main_tournament = $1 ORDER BY s.start_date`, [t.id]),
    // the main tournament this one leads into
    many(`SELECT p.main_tournament AS "tournamentId", m.tournament_name AS "tournamentName", p.min_placement AS "minPlacement"
            FROM tournament_prerequisites p JOIN tournament m ON m.tournament_id = p.main_tournament
           WHERE p.sub_tournament = $1`, [t.id]),
  ]);
  return { ...t, prizes: prizeList, qualifiers, qualifiesFor: qualifiesFor[0] ?? null };
}));

tournamentRouter.get("/tournaments/:id/participants", handle(async (req) =>
  participants((await find(req.params.id)).id)));

// all matches grouped by round
tournamentRouter.get("/tournaments/:id/bracket", handle(async (req) => {
  const t = await find(req.params.id);
  const matches = await many(`SELECT * FROM (${matchSelect}) AS m WHERE "tournamentId" = $1
    ORDER BY "round", "scheduledTime", "id"`, [t.id]);
  const rounds: { round: number; matches: unknown[] }[] = [];
  for (const match of matches) {
    if (rounds.at(-1)?.round !== match.round) rounds.push({ round: match.round, matches: [] });
    rounds.at(-1)!.matches.push(match);
  }
  return { tournamentId: t.id, numberOfStages: t.numberOfStages, rounds };
}));

// placed participants with the prize of their place; empty until standings are calculated
tournamentRouter.get("/tournaments/:id/standings", handle(async (req) => {
  const t = await find(req.params.id);
  const [sides, prizeList] = await Promise.all([participants(t.id), prizes(t.id)]);
  return sides.filter((s) => s.placement !== null).map((s) => ({
    placement: s.placement,
    name: s.name,
    prize: prizeList.find((p) => p.placement === s.placement) ?? null,
  }));
}));
