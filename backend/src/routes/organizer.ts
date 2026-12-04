import { Router } from "express";
import { pool } from "database";
import { ApiError, handle } from "../lib/errors.js";
import { procedureRoute } from "../lib/procedure.js";
import { array, bool, date, dateTime, int, oneOf, optional, parse, str, type Rule } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";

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
  const r = await pool.query("CALL sp_create_tournament($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NULL::int)", [
    currentUser(req).username, b.name, b.startDate, b.endDate, b.stages, b.country, b.minimumRank, b.sponsorId, b.games,
    JSON.stringify(b.prizes), b.mainTournamentId ?? null, b.minPlacement ?? null,
  ]);
  return { tournamentId: r.rows[0].p_tournament };
}));

organizerRouter.post("/organizer/matches", organizer, handle(async (req) => {
  const b = parse({
    tournamentId: int(), name: str(150), time: dateTime, round: int(1, 10), venueId: int(), refereeId: int(),
    game: str(100), team1: str(100), team2: str(100),
  }, req.body);
  if (b.team1 === b.team2) throw new ApiError(400, "team1 and team2 must be different");
  const r = await pool.query("CALL sp_schedule_match($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULL::int)",
    [currentUser(req).username, b.tournamentId, b.name, b.time, b.round, b.venueId, b.refereeId, b.game, b.team1, b.team2]);
  return { matchId: r.rows[0].p_match };
}));

organizerRouter.post("/organizer/brackets", organizer, handle(async (req) => {
  const b = parse({ tournamentId: int(), start: dateTime }, req.body);
  const r = await pool.query("CALL sp_generate_bracket($1, $2, $3, NULL::int)",
    [currentUser(req).username, b.tournamentId, b.start]);
  return { matchesCreated: r.rows[0].p_created };
}));
