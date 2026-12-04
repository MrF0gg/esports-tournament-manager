// The organizer's own tournaments and what is waiting on them, plus edits and cancellations
import { Router } from "express";
import { many } from "../lib/db.js";
import { ApiError, handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { date, dateTime, int, optional, parse, str } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { tournamentSelect } from "./tournaments.js";

export const organizerReadRouter = Router();
const organizer = requireAuth("organizer");

organizerReadRouter.get("/organizer/tournaments", organizer, handle((req, res) => list(req, res, `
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

organizerReadRouter.get("/organizer/registrations", organizer, handle((req) => many(`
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

organizerReadRouter.get("/organizer/disputes", organizer, handle((req, res) => list(req, res, `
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

organizerReadRouter.get("/organizer/available-referees", organizer, handle((req) => {
  const q = parse({ game: str(100), time: dateTime }, req.query);
  return many(`
    SELECT r.referee_id AS "id", r.referee_name AS "name", r.certification_level AS "certificationLevel"
      FROM referee r
     WHERE r.game = $2 AND NOT EXISTS (SELECT 1 FROM "match" m WHERE m.referee_id = r.referee_id AND ${overlaps})
     ORDER BY r.certification_level DESC, r.referee_name`, [q.time, q.game]);
}));

// online venues can host any number of matches
organizerReadRouter.get("/organizer/available-venues", organizer, handle((req) => {
  const q = parse({ country: str(60), time: dateTime }, req.query);
  return many(`
    SELECT v.venue_id AS "id", v.venue_name AS "name", v.country, v.city
      FROM venue v
     WHERE v.country = 'Online'
        OR (v.country = $2 AND NOT EXISTS (SELECT 1 FROM "match" m WHERE m.venue_id = v.venue_id AND ${overlaps}))
     ORDER BY v.venue_name`, [q.time, q.country]);
}));

// ---------- edits and cancellations (the procedures check ownership) ----------
const idOf = (raw: string) => parse({ id: int() }, { id: raw }).id;
const call = (procedure: string, args: unknown[]) =>
  many(`CALL ${procedure}(${args.map((_, i) => "$" + (i + 1)).join(", ")})`, args);
const requireChange = (body: object) => {
  if (Object.values(body).every((v) => v === undefined)) throw new ApiError(400, "Nothing to change");
};

organizerReadRouter.put("/organizer/tournaments/:id", organizer, handle(async (req) => {
  const b = parse({
    name: optional(str(150)), startDate: optional(date), endDate: optional(date), country: optional(str(60)),
    minimumRank: optional(int()), sponsorId: optional(int()),
  }, req.body);
  requireChange(b);
  await call("sp_update_tournament", [currentUser(req).username, idOf(req.params.id), b.name ?? null, b.startDate ?? null,
    b.endDate ?? null, b.country ?? null, b.minimumRank ?? null, b.sponsorId ?? null]);
}));

organizerReadRouter.delete("/organizer/tournaments/:id", organizer, handle(async (req) => {
  await call("sp_cancel_tournament", [currentUser(req).username, idOf(req.params.id)]);
}));

organizerReadRouter.put("/organizer/matches/:id", organizer, handle(async (req) => {
  const b = parse({ time: optional(dateTime), venueId: optional(int()), refereeId: optional(int()) }, req.body);
  requireChange(b);
  await call("sp_update_match", [currentUser(req).username, idOf(req.params.id), b.time ?? null, b.venueId ?? null,
    b.refereeId ?? null]);
}));

organizerReadRouter.delete("/organizer/matches/:id", organizer, handle(async (req) => {
  await call("sp_delete_match", [currentUser(req).username, idOf(req.params.id)]);
}));
