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
         -- completed once its prizes are distributed; ongoing from the start date or once its bracket is
         -- drawn (it is full, or the organizer pressed "start now"): registration is over from then on
         CASE WHEN EXISTS (SELECT 1 FROM prizes_in_tournament pt WHERE pt.tournament_id = t.tournament_id AND pt.status = 'distributed')
                THEN 'completed'
              WHEN t.start_date > current_date
                   AND NOT EXISTS (SELECT 1 FROM "match" m WHERE m.tournament_id = t.tournament_id)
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

// The whole bracket, round by round: every pairing of every round, also those not drawn yet (their sides
// are TBD until the pairings before them are decided) and byes. In an alliance tournament a pairing is two
// alliances playing one match per game; each side also names its alliance. `rounds[].matches` lists the
// matches drawn so far.
type Pairing = {
  label: string; bye: boolean; thirdPlace: boolean;
  sides: [string | null, string | null];   // team (team tournament) or alliance; null = TBD
  alliances: [string | null, string | null]; // the alliance of each side's team (alliance tournaments: the side)
  score: [number, number] | null; winner: string | null; loser: string | null;
  matches: any[];
};

/** seed numbers in bracket order, as bracket_seed_order() in the database: 1 v 8, 4 v 5, 2 v 7, 3 v 6 ... */
const seedOrder = (size: number) => {
  let v = [1];
  while (v.length < size) v = v.flatMap((s) => [s, 2 * v.length + 1 - s]);
  return v;
};

tournamentRouter.get("/tournaments/:id/bracket", handle(async (req) => {
  const t = await find(req.params.id);
  const alliance = t.type === "alliance";
  const [matches, sides, games] = await Promise.all([
    many(`SELECT x.*, a1.alliance_name AS "team1Alliance", a2.alliance_name AS "team2Alliance"
            FROM (${matchSelect}) AS x
            LEFT JOIN team a1 ON a1.team_name = x.team1 AND a1.alliance_status = 'accepted'
            LEFT JOIN team a2 ON a2.team_name = x.team2 AND a2.alliance_status = 'accepted'
           WHERE x."tournamentId" = $1 ORDER BY x."round", x."id"`, [t.id]),
    // approved participants, best seed first (the order the draw uses)
    many(`SELECT x.team_name AS name, te.points, CASE WHEN te.alliance_status = 'accepted' THEN te.alliance_name END AS alliance
            FROM teams_in_tournament x JOIN team te USING (team_name) WHERE x.tournament_id = $1 AND x.status = 'approved'
          UNION ALL
          SELECT x.alliance_name, al.points, x.alliance_name
            FROM alliances_in_tournament x JOIN alliance al USING (alliance_name) WHERE x.tournament_id = $1 AND x.status = 'approved'
           ORDER BY points DESC, name`, [t.id]),
    alliance
      ? many(`SELECT game_name AS game FROM games_in_alliance_tournament WHERE tournament_id = $1 ORDER BY game_name`, [t.id])
      : Promise.resolve([{ game: t.games }]),
  ]);
  const gameCount = games.length;
  const allianceOf = new Map<string, string | null>(sides.map((x: any) => [x.name, x.alliance]));
  const sideAlliance = (side: string | null) => (side ? allianceOf.get(side) ?? (alliance ? side : null) : null);

  // drawn pairings per round, in the order they were drawn (= bracket order)
  const drawn = new Map<number, Pairing[]>();
  for (const m of matches) {
    const a = alliance ? m.team1Alliance : m.team1, b = alliance ? m.team2Alliance : m.team2;
    const list = drawn.get(m.round) ?? [];
    drawn.set(m.round, list);
    let p = list.find((x) => x.sides.includes(a) && x.sides.includes(b));
    if (!p) {
      p = { label: "", bye: false, thirdPlace: /third place/i.test(m.matchName), sides: [a, b],
        alliances: [alliance ? a : m.team1Alliance, alliance ? b : m.team2Alliance], score: [0, 0], winner: null, loser: null, matches: [] };
      list.push(p);
    }
    p.matches.push(m);
    if (m.winner) p.score![m.winner === (p.sides[0] === a ? m.team1 : m.team2) ? 0 : 1]++;
  }
  for (const p of [...drawn.values()].flat()) {
    const need = Math.floor(gameCount / 2) + 1;
    if (p.score![0] >= need) { p.winner = p.sides[0]; p.loser = p.sides[1]; }
    else if (p.score![1] >= need) { p.winner = p.sides[1]; p.loser = p.sides[0]; }
  }

  // a pairing not drawn yet: its sides as far as they are known, one TBD match per game
  const planned = (sides2: [string | null, string | null]): Pairing => ({
    label: "", bye: false, thirdPlace: false, sides: sides2, alliances: [sideAlliance(sides2[0]), sideAlliance(sides2[1])],
    score: null, winner: null, loser: null,
    matches: games.map((g: any) => ({
      id: null, game: g.game, scheduledTime: null, winner: null, status: "tbd",
      // in an alliance tournament the alliance picks its team for each game once the pairing is drawn
      team1: alliance ? null : sides2[0], team2: alliance ? null : sides2[1],
      team1Alliance: sideAlliance(sides2[0]), team2Alliance: sideAlliance(sides2[1]),
    })),
  });
  const advances = (p: Pairing) => (p.bye ? p.sides[0] : p.winner);

  const stages = t.numberOfStages, size = 2 ** stages, order = seedOrder(size);
  const isDrawn = matches.length > 0;
  const n = sides.length;
  const playedRound1 = new Set((drawn.get(1) ?? []).flatMap((p) => p.sides));
  const byes = sides.map((x: any) => x.name).filter((x: string) => !playedRound1.has(x));
  const rounds: { round: number; name: string; pairings: Pairing[]; matches: any[] }[] = [];
  let previous: Pairing[] = [];
  for (let r = 1; r <= stages; r++) {
    const real = (drawn.get(r) ?? []).filter((p) => !p.thirdPlace);
    const pairings: Pairing[] = [];
    if (r === 1) {
      let k = 0;
      for (let i = 0; i < size; i += 2) {
        if (!isDrawn) pairings.push(planned([null, null]));
        else if (order[i] <= n && order[i + 1] <= n) pairings.push(real[k++] ?? planned([null, null]));
        else {
          // a bye: the seed without an opponent goes straight to round 2. Once round 2 is drawn its slot tells
          // who it was; before that, the n-th best seed with a bye is the n-th best participant that did not play
          const slot = i / 2, next = (drawn.get(2) ?? []).filter((p) => !p.thirdPlace)[Math.floor(slot / 2)];
          const side = next ? next.sides[slot % 2] : byes[Math.min(order[i], order[i + 1]) - 1] ?? null;
          pairings.push({ ...planned([side, null]), bye: true, matches: [] });
        }
      }
    } else {
      for (let k = 0; k < size / 2 ** r; k++) {
        pairings.push(real[k] ?? planned([advances(previous[2 * k]) ?? null, advances(previous[2 * k + 1]) ?? null]));
      }
    }
    pairings.forEach((p, k) => {
      p.label = r === stages ? "Final" : r === stages - 1 ? `Semi-final ${k + 1}` : r === stages - 2 ? `Quarter-final ${k + 1}` : `Match ${k + 1}`;
    });
    // the third-place match needs two semi-finals that were really played; it is shown below the final
    // (although it is played before it)
    if (r === stages && stages >= 2 && previous.length === 2 && previous.every((p) => !p.bye)) {
      const third = (drawn.get(r) ?? []).find((p) => p.thirdPlace) ?? planned([previous[0].loser, previous[1].loser]);
      pairings.push({ ...third, label: "Third place", thirdPlace: true });
    }
    rounds.push({
      round: r,
      name: r === stages ? "Final" : r === stages - 1 ? "Semi-finals" : r === stages - 2 ? "Quarter-finals" : `Round ${r}`,
      pairings, matches: matches.filter((m: any) => m.round === r),
    });
    previous = pairings.filter((p) => !p.thirdPlace);
  }
  return { tournamentId: t.id, numberOfStages: stages, type: t.type, drawn: isDrawn, games: games.map((g: any) => g.game), rounds };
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
