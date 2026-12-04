// Organizer: tournaments, registrations, matches, results, disputes and prizes of their own tournaments
import { Router } from "express";
import { many } from "../lib/db.js";
import { ApiError, handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { callProcedure, procedureRoute } from "../lib/procedure.js";
import { array, bool, date, dateTime, int, oneOf, optional, parse, pathId, str, type Rule } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { tournamentSelect } from "./tournaments.js";

export const organizerRouter = Router();
const organizer = requireAuth("organizer");
const post = (path: string, procedure: string, schema: Parameters<typeof procedureRoute>[4]) =>
  procedureRoute(organizerRouter, path, "organizer", procedure, schema);

post("/organizer/registrations/decision", "sp_decide_registration", { tournamentId: int(), participant: str(100), approve: bool });
post("/organizer/match-results", "sp_record_match_result", { matchId: int(), winner: str(100) });
post("/organizer/disputes/decision", "sp_resolve_dispute", { leader: str(50), matchId: int(), uphold: bool });
post("/organizer/standings", "sp_calculate_standings", { tournamentId: int() });
post("/organizer/distribute-prizes", "sp_distribute_prizes", { tournamentId: int() });

const prize: Rule<unknown> = (v) => {
  if (typeof v !== "object" || v === null) throw new Error("must be a list of prizes");
  const p = parse({
    type: oneOf("Cash", "Physical", "Qualification"),
    amount: optional((a) => {
      if (typeof a !== "number" || !Number.isFinite(a) || a < 0 || a >= 1e10) throw new Error("must be a positive number");
      return a;
    }),
    description: optional(str(500)),
  }, v);
  if ((p.type === "Cash") !== (p.amount !== undefined)) throw new Error("only cash prizes have an amount, and they need one");
  if (p.type !== "Cash" && !p.description) throw new Error("physical and qualification prizes need a description");
  return p;
};

organizerRouter.post("/organizer/tournaments", organizer, handle(async (req) => {
  const b = parse({
    name: str(150), startDate: date, endDate: date, stages: int(1, 10), country: str(60),
    minimumRank: int(), sponsorId: int(), games: array(str(100), 1, 15), prizes: array(prize, 1, 3),
    mainTournamentId: optional(int()), minPlacement: optional(int(1, 3)),
  }, req.body);
  if (b.endDate < b.startDate) throw new ApiError(400, "endDate must not be before startDate");
  if ((b.mainTournamentId === undefined) !== (b.minPlacement === undefined)) {
    throw new ApiError(400, "mainTournamentId and minPlacement go together");
  }
  if (b.games.length > 1 && b.games.length % 2 === 0) {
    throw new ApiError(400, "An alliance tournament needs an odd number of games (3 or more)");
  }
  const out = await callProcedure("sp_create_tournament", [
    currentUser(req).username, b.name, b.startDate, b.endDate, b.stages, b.country, b.minimumRank, b.sponsorId, b.games,
    JSON.stringify(b.prizes), b.mainTournamentId ?? null, b.minPlacement ?? null, null,
  ]);
  return { tournamentId: out.p_tournament };
}));

organizerRouter.post("/organizer/matches", organizer, handle(async (req) => {
  const b = parse({
    tournamentId: int(), name: str(150), time: dateTime, round: int(1, 10), venueId: int(), refereeId: int(),
    game: str(100), team1: str(100), team2: str(100),
  }, req.body);
  if (b.team1 === b.team2) throw new ApiError(400, "team1 and team2 must be different");
  const out = await callProcedure("sp_schedule_match",
    [currentUser(req).username, b.tournamentId, b.name, b.time, b.round, b.venueId, b.refereeId, b.game, b.team1, b.team2, null]);
  return { matchId: out.p_match };
}));

organizerRouter.post("/organizer/brackets", organizer, handle(async (req) => {
  const b = parse({ tournamentId: int(), start: dateTime }, req.body);
  const out = await callProcedure("sp_generate_bracket", [currentUser(req).username, b.tournamentId, b.start, null]);
  return { matchesCreated: out.p_created };
}));

// ---------- reads: own tournaments and what is waiting on them ----------
organizerRouter.get("/organizer/tournaments", organizer, handle((req, res) => list(req, res, `
  SELECT x.*,
         (SELECT count(*) FROM teams_in_tournament r WHERE r.tournament_id = x."id" AND r.status = 'pending')::int
         + (SELECT count(*) FROM alliances_in_tournament r WHERE r.tournament_id = x."id" AND r.status = 'pending')::int
           AS "pendingRegistrations",
         (SELECT count(*) FROM "match" m JOIN teams_in_match tm ON tm.match_id = m.match_id
           WHERE m.tournament_id = x."id" AND tm.winner IS NULL)::int AS "matchesWithoutResult",
         (SELECT count(*) FROM dispute d JOIN "match" m ON m.match_id = d.match_id
           WHERE m.tournament_id = x."id" AND d.status = 'pending')::int AS "pendingDisputes"
    FROM (${tournamentSelect}) AS x WHERE x."organizerName" = $1`,
  ["startDate", "tournamentName", "status", "type", "pendingRegistrations", "matchesWithoutResult", "pendingDisputes"],
  "-startDate", [currentUser(req).username])));

organizerRouter.get("/organizer/registrations", organizer, handle((req) => many(`
  SELECT t.tournament_id AS "tournamentId", t.tournament_name AS "tournamentName", t.start_date AS "startDate",
         x.type, x.participant, x.points, rk.rank_name AS "rankName"
    FROM (SELECT r.tournament_id, 'team' AS type, r.team_name AS participant, te.points, te.rank
            FROM teams_in_tournament r JOIN team te ON te.team_name = r.team_name WHERE r.status = 'pending'
          UNION ALL
          SELECT r.tournament_id, 'alliance', r.alliance_name, al.points, al.rank
            FROM alliances_in_tournament r JOIN alliance al ON al.alliance_name = r.alliance_name
           WHERE r.status = 'pending') x
    JOIN tournament t ON t.tournament_id = x.tournament_id
    JOIN rank rk ON rk.rank_id = x.rank
   WHERE t.organizer_name = $1 ORDER BY t.start_date, t.tournament_id, x.participant`, [currentUser(req).username])));

organizerRouter.get("/organizer/disputes", organizer, handle((req, res) => list(req, res, `
  SELECT d.match_id AS "matchId", m.match_name AS "matchName", t.tournament_name AS "tournamentName",
         d.leader_name AS "leaderName", l.team_name AS "teamName", tm.team1, tm.team2, tm.winner,
         d.date, d.status, d.description
    FROM dispute d
    JOIN "match" m ON m.match_id = d.match_id
    JOIN teams_in_match tm ON tm.match_id = m.match_id
    JOIN tournament t ON t.tournament_id = m.tournament_id
    LEFT JOIN leader l ON l.username = d.leader_name
   WHERE t.organizer_name = $1`,
  ["date", "status", "tournamentName", "matchName", "leaderName"], "-date", [currentUser(req).username])));

// a match lasts one hour: anything starting less than an hour before or after overlaps ($1 is the time)
const overlaps = `m.scheduled_time > $1::timestamp - interval '1 hour' AND m.scheduled_time < $1::timestamp + interval '1 hour'`;

organizerRouter.get("/organizer/available-referees", organizer, handle((req) => {
  const q = parse({ game: str(100), time: dateTime }, req.query);
  return many(`
    SELECT r.referee_id AS "id", r.referee_name AS "name", r.certification_level AS "certificationLevel"
      FROM referee r
     WHERE r.game = $2 AND NOT EXISTS (SELECT 1 FROM "match" m WHERE m.referee_id = r.referee_id AND ${overlaps})
     ORDER BY r.certification_level DESC, r.referee_name`, [q.time, q.game]);
}));

// online venues can host any number of matches
organizerRouter.get("/organizer/available-venues", organizer, handle((req) => {
  const q = parse({ country: str(60), time: dateTime }, req.query);
  return many(`
    SELECT v.venue_id AS "id", v.venue_name AS "name", v.country, v.city
      FROM venue v
     WHERE v.country = 'Online'
        OR (v.country = $2 AND NOT EXISTS (SELECT 1 FROM "match" m WHERE m.venue_id = v.venue_id AND ${overlaps}))
     ORDER BY v.venue_name`, [q.time, q.country]);
}));

// ---------- edits and cancellations (the procedures check ownership) ----------
const requireChange = (body: object) => {
  if (Object.values(body).every((v) => v === undefined)) throw new ApiError(400, "Nothing to change");
};

organizerRouter.put("/organizer/tournaments/:id", organizer, handle(async (req) => {
  const b = parse({
    name: optional(str(150)), startDate: optional(date), endDate: optional(date), country: optional(str(60)),
    minimumRank: optional(int()), sponsorId: optional(int()),
  }, req.body);
  requireChange(b);
  await callProcedure("sp_update_tournament", [currentUser(req).username, pathId(req.params.id), b.name ?? null, b.startDate ?? null,
    b.endDate ?? null, b.country ?? null, b.minimumRank ?? null, b.sponsorId ?? null]);
}));

organizerRouter.delete("/organizer/tournaments/:id", organizer, handle(async (req) => {
  await callProcedure("sp_cancel_tournament", [currentUser(req).username, pathId(req.params.id)]);
}));

organizerRouter.put("/organizer/matches/:id", organizer, handle(async (req) => {
  const b = parse({ time: optional(dateTime), venueId: optional(int()), refereeId: optional(int()) }, req.body);
  requireChange(b);
  await callProcedure("sp_update_match", [currentUser(req).username, pathId(req.params.id), b.time ?? null, b.venueId ?? null,
    b.refereeId ?? null]);
}));

organizerRouter.delete("/organizer/matches/:id", organizer, handle(async (req) => {
  await callProcedure("sp_delete_match", [currentUser(req).username, pathId(req.params.id)]);
}));
