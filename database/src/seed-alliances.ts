// Extra alliance data for the seed: 10 more alliances (5 teams each), independent teams and join requests,
// and alliance tournaments that are finished, running now and open for registration.
// Runs inside the seed transaction, after the base data.
import { sql } from "drizzle-orm";
import * as s from "./schema.js";

type Tx = any;
const addDays = (dt: Date, n: number, hours = 0) => new Date(dt.getTime() + n * 86400000 + hours * 3600000);
const iso = (x: Date) => x.toISOString().slice(0, 10);
const d = (v: string) => new Date(v + "T00:00:00Z");

// rank tiers (rank 1 = Iron ... 10 = Challenger), as in 0002_ranks_and_rules.sql
const tiers = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3500, 5000];
const rankOf = (points: number) => tiers.filter((p) => points >= p).length;

// small deterministic random numbers, so every seed run gives the same data
let state = 20261211;
const rand = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);

const newAlliances: { name: string; founded: string; points: number; teams: string[] }[] = [
  { name: "Mediterranean Accord", founded: "2025-04-12", points: 2240,
    teams: ["Rosetta Rangers", "Damietta Dolphins", "Marsa Matruh Mariners", "El Alamein Eagles", "Rashid Ravens"] },
  { name: "Sahara Syndicate", founded: "2025-05-03", points: 1870,
    teams: ["Kharga Cobras", "Dakhla Dunes", "Farafra Phantoms", "Bahariya Bandits", "Sahara Stingers"] },
  { name: "Pharaoh Dynasty", founded: "2025-05-20", points: 3610,
    teams: ["Ramses Raiders", "Thebes Titans", "Abydos Avengers", "Dendera Drakes", "Edfu Emperors"] },
  { name: "Oasis Order", founded: "2025-06-14", points: 1320,
    teams: ["Oasis Owls", "Palm Grove Panthers", "Mirage Marauders", "Desert Rose Rebels", "Dune Drifters"] },
  { name: "Rhine Brotherhood", founded: "2025-06-30", points: 2930,
    teams: ["Cologne Comets", "Bonn Bulldogs", "Mainz Mammoths", "Koblenz Kestrels", "Duisburg Dynamos"] },
  { name: "Bavarian Bloc", founded: "2025-07-18", points: 2480,
    teams: ["Munich Lions", "Augsburg Arrows", "Nuremberg Knights", "Regensburg Rams", "Ingolstadt Iron"] },
  { name: "Northern Lights Union", founded: "2025-08-09", points: 1640,
    teams: ["Hamburg Harbor", "Bremen Buccaneers", "Kiel Krakens", "Luebeck Lynx", "Rostock Rockets"] },
  { name: "Gulf Covenant", founded: "2025-08-27", points: 3120,
    teams: ["Dubai Falcons", "Sharjah Sabres", "Riyadh Rhinos", "Doha Dragons", "Muscat Mariners"] },
  { name: "Atlas Alliance", founded: "2025-09-15", points: 980,
    teams: ["Casablanca Corsairs", "Tunis Thunder", "Algiers Aces", "Marrakesh Mirage", "Rabat Raptors"] },
  { name: "Nubian Legion", founded: "2025-10-02", points: 720,
    teams: ["Nubia Knights", "Kom Ombo Crocs", "Philae Phoenix", "Abu Simbel Archers", "Elephantine Elites"] },
];
// teams outside any alliance; some have asked to join one
const independents: { name: string; requests?: string }[] = [
  { name: "Sinai Spectres" }, { name: "Qena Quakes", requests: "Nubian Legion" },
  { name: "Minya Meteors", requests: "Nile Federation" }, { name: "Sohag Sentinels" },
  { name: "Ismailia Inferno", requests: "Mediterranean Accord" }, { name: "Zagazig Zealots", requests: "Atlas Alliance" },
];

const firsts = ["Ayman", "Bishoy", "Dalia", "Ehab", "Fouad", "Ghada", "Hesham", "Islam", "Jana", "Kamal", "Lobna", "Magdy",
  "Nermeen", "Osama", "Rasha", "Samy", "Tarek", "Uday", "Wafaa", "Yasser", "Zeina", "Lukas", "Mia", "Noah", "Elias",
  "Hannah", "Rashid", "Layla"];
const lasts = ["Abdelaziz", "Badawi", "Shehata", "Soliman", "Zaher", "Ragab", "Hegazi", "Morsi", "Kamel", "Becker",
  "Wagner", "Haddad", "Nasser", "Fawzy", "Saleh"];

const refereeNames = [
  "Ashraf Kamel", "Nevine Saad", "Moritz Keller", "Clara Vogel", "Yehia Badr", "Reem Hamdi", "Tobias Krause", "Salwa Nour",
  "Ibrahim Zaki", "Greta Neumann", "Fares Al-Amri", "Leila Haddad", "Karim Nabil", "Eva Schulz", "Mahmoud Sorour", "Lina Farag",
];

export async function seedAlliances(db: Tx, ctx: {
  today: Date; password: string; existingHandles: string[]; disputes: { leader: string; matchId: number; text: string; status: string; date: Date }[];
  gameRows: { gameName: string; teamSize: number }[];
}) {
  const { today, disputes } = ctx;

  // ---------- players: 6 per team (the biggest game's team size), plus 25 without a team ----------
  const taken = new Set(ctx.existingHandles.map((h) => h.toLowerCase()));
  const handles: string[] = [];
  // firsts x lasts must give more names than this, or the loop never ends
  for (let i = 0; handles.length < 56 * 6 + 25; i++) {
    const a = i % firsts.length, q = Math.floor(i / firsts.length);
    const h = `${firsts[a]}_${lasts[(q + a) % lasts.length]}`;
    if (!taken.has(h.toLowerCase())) { taken.add(h.toLowerCase()); handles.push(h); }
  }
  await db.insert(s.users).values([
    { username: "org_gulf", email: "gulf@gulfesports.example.com", password: ctx.password },
    ...handles.map((h) => ({ username: h, email: `${h.toLowerCase()}@example.com`, password: ctx.password })),
  ]);
  await db.insert(s.organizers).values({ username: "org_gulf", organizationName: "Gulf Esports Federation" });
  await db.insert(s.players).values(handles.map((h) => ({ username: h, points: 250 + Math.floor(rand() * 3000) })));

  // ---------- teams ----------
  const teamNames = [...newAlliances.flatMap((a) => a.teams), ...independents.map((t) => t.name)];
  const roster = new Map<string, string[]>(teamNames.map((t, i) => [t, handles.slice(i * 6, i * 6 + 6)]));
  await db.insert(s.teams).values(teamNames.map((t, i) => ({
    teamName: t, foundingDate: iso(addDays(d("2024-09-01"), i * 9)), points: 400 + Math.floor(rand() * 2600),
  })));
  await db.insert(s.leaders).values(teamNames.map((t) => ({ username: roster.get(t)![0], teamName: t })));
  await db.insert(s.members).values(teamNames.flatMap((t) => roster.get(t)!.slice(1).map((u) => ({ username: u, teamName: t, status: "accepted" }))));
  const free = handles.slice(teamNames.length * 6);
  // the first eight free players have asked to join a team
  await db.insert(s.members).values(free.map((u, i) => ({
    username: u, teamName: i < 8 ? teamNames[i * 7] : null, status: i < 8 ? "pending" : null,
  })));

  // ---------- alliances ----------
  for (const a of newAlliances) {
    await db.insert(s.alliances).values({ allianceName: a.name, foundingDate: a.founded, points: a.points, leadingTeam: a.teams[0] });
    for (const t of a.teams) {
      await db.update(s.teams).set({ allianceName: a.name, allianceStatus: "accepted" }).where(sql`${s.teams.teamName} = ${t}`);
    }
  }
  for (const t of independents.filter((x) => x.requests)) {
    await db.update(s.teams).set({ allianceName: t.requests, allianceStatus: "pending" }).where(sql`${s.teams.teamName} = ${t.name}`);
  }

  // teams of every alliance (old ones too), in a fixed order; team k of an alliance plays game k
  const allianceRows: { name: string; points: number }[] = (await db.execute(sql`SELECT alliance_name AS name, points FROM alliance`)).rows;
  const allianceTeams = async (alliance: string): Promise<string[]> =>
    (await db.execute(sql`SELECT t.team_name AS name FROM team t LEFT JOIN alliance a ON a.leading_team = t.team_name
      WHERE t.alliance_name = ${alliance} AND t.alliance_status = 'accepted' ORDER BY a.leading_team IS NULL, t.team_name`)).rows.map((r: any) => r.name);
  const lineupOf = async (team: string): Promise<string[]> =>
    (await db.execute(sql`SELECT username FROM (SELECT username, 0 AS o FROM leader WHERE team_name = ${team}
      UNION ALL SELECT username, 1 FROM member WHERE team_name = ${team} AND status = 'accepted') x ORDER BY o, username`)).rows.map((r: any) => r.username);
  const points = (a: string) => allianceRows.find((r) => r.name === a)!.points;

  // ---------- referees, venues, sponsors ----------
  const games = ["Valorant", "League of Legends", "Counter-Strike 2", "Dota 2", "Overwatch 2", "Rocket League",
    "Rainbow Six Siege", "PUBG Mobile", "Mobile Legends"];
  await db.insert(s.referees).values(refereeNames.map((n, i) => ({
    refereeName: n, email: `${n.toLowerCase().replace(/[^a-z]+/g, ".")}@referees.example.com`,
    certificationLevel: 2 + (i % 4), gameName: games[i % games.length],
  })));
  const referees: { refereeId: number; gameName: string }[] = await db.select().from(s.referees);
  const venues: { venueId: number; country: string }[] = await db.select().from(s.venues);
  const sponsors: { sponsorId: number }[] = await db.select().from(s.sponsors).orderBy(s.sponsors.sponsorId);

  // ---------- alliance tournaments ----------
  type Def = {
    name: string; start: Date; country: string; org: string; sponsor: number; prize: number;
    games: string[]; stages: number; alliances: string[];
    // finished: every match played; running: round 1 played, the last round drawn; upcoming: registrations only
    state: "finished" | "running" | "upcoming"; pending?: string[];
  };
  const G3a = ["Valorant", "League of Legends", "Counter-Strike 2"];
  const G3b = ["Counter-Strike 2", "Dota 2", "Rocket League"];
  const G3c = ["PUBG Mobile", "Mobile Legends", "Valorant"];
  const G3d = ["Rainbow Six Siege", "Overwatch 2", "Rocket League"];
  const G5 = ["Valorant", "League of Legends", "Counter-Strike 2", "Dota 2", "Overwatch 2"];
  const defs: Def[] = [
    { name: "Alliance Kickoff 2025", start: d("2025-11-03"), country: "Egypt", org: "org_mena", sponsor: 0, prize: 60000, games: G3a, stages: 3, state: "finished",
      alliances: ["Nile Federation", "Pharaoh Dynasty", "Desert Coalition", "Nubian Legion", "Delta Union", "Sahara Syndicate", "Red Sea Pact", "Mediterranean Accord"] },
    { name: "Rhine Alliance Series", start: d("2025-12-08"), country: "Germany", org: "org_euro", sponsor: 1, prize: 45000, games: G3b, stages: 2, state: "finished",
      alliances: ["Rhine Brotherhood", "Atlas Alliance", "Bavarian Bloc", "Northern Lights Union"] },
    { name: "Pharaoh Alliance Cup", start: d("2026-01-19"), country: "Egypt", org: "org_mena", sponsor: 2, prize: 70000, games: G5, stages: 2, state: "finished",
      alliances: ["Pharaoh Dynasty", "Oasis Order", "Mediterranean Accord", "Sahara Syndicate"] },
    { name: "Gulf Alliance Invitational", start: d("2026-02-16"), country: "United Arab Emirates", org: "org_gulf", sponsor: 10, prize: 90000, games: G3c, stages: 2, state: "finished",
      alliances: ["Gulf Covenant", "Upper Egypt League", "Atlas Alliance", "Oasis Order"] },
    { name: "Spring Alliance Showdown", start: d("2026-04-13"), country: "Egypt", org: "org_mena", sponsor: 3, prize: 80000, games: G5, stages: 3, state: "finished",
      alliances: ["Mediterranean Accord", "Nubian Legion", "Rhine Brotherhood", "Sahara Syndicate", "Pharaoh Dynasty", "Bavarian Bloc", "Northern Lights Union", "Oasis Order"] },
    { name: "Nordic-Rhine Alliance Derby", start: d("2026-06-08"), country: "Germany", org: "org_euro", sponsor: 4, prize: 40000, games: G3d, stages: 2, state: "finished",
      alliances: ["Northern Lights Union", "Bavarian Bloc", "Gulf Covenant", "Rhine Brotherhood"] },
    { name: "Summer Alliance Royale", start: d("2026-08-17"), country: "Egypt", org: "org_mena", sponsor: 6, prize: 75000, games: G3a, stages: 3, state: "finished",
      alliances: ["Desert Coalition", "Atlas Alliance", "Red Sea Pact", "Nubian Legion", "Nile Federation", "Gulf Covenant", "Delta Union", "Upper Egypt League"] },
    { name: "Autumn Alliance Masters", start: d("2026-10-12"), country: "Germany", org: "org_euro", sponsor: 7, prize: 65000, games: G5, stages: 2, state: "finished",
      alliances: ["Bavarian Bloc", "Gulf Covenant", "Rhine Brotherhood", "Atlas Alliance"] },
    { name: "Atlas Alliance Classic", start: d("2026-11-09"), country: "Egypt", org: "org_mena", sponsor: 8, prize: 25000, games: G3a, stages: 1, state: "finished",
      alliances: ["Atlas Alliance", "Delta Union"] },
    { name: "December Alliance Clash", start: addDays(today, -1), country: "Egypt", org: "org_mena", sponsor: 9, prize: 55000, games: G3a, stages: 2, state: "running",
      alliances: ["Mediterranean Accord", "Oasis Order", "Pharaoh Dynasty", "Bavarian Bloc"] },
    { name: "New Year Alliance Cup", start: addDays(today, 12), country: "Egypt", org: "org_mena", sponsor: 11, prize: 100000, games: G3a, stages: 3, state: "upcoming",
      alliances: ["Sahara Syndicate", "Gulf Covenant", "Rhine Brotherhood", "Nile Federation", "Desert Coalition"], pending: ["Atlas Alliance", "Red Sea Pact"] },
    { name: "Gulf Alliance Championship 2027", start: addDays(today, 30), country: "United Arab Emirates", org: "org_gulf", sponsor: 12, prize: 150000, games: G5, stages: 2, state: "upcoming",
      alliances: ["Atlas Alliance", "Nubian Legion"], pending: ["Northern Lights Union"] },
    { name: "Berlin Alliance Masters 2027", start: addDays(today, 45), country: "Germany", org: "org_euro", sponsor: 13, prize: 85000, games: G3d, stages: 2, state: "upcoming",
      alliances: ["Rhine Brotherhood"], pending: ["Bavarian Bloc", "Northern Lights Union"] },
  ];

  for (const t of defs) {
    const everyone = [...t.alliances, ...(t.pending ?? [])];
    const minRank = Math.max(2, Math.min(...everyone.map((a) => rankOf(points(a)))) - 1);
    const [row] = await db.insert(s.tournaments).values({
      tournamentName: t.name, startDate: iso(t.start), endDate: iso(addDays(t.start, t.stages)), numberOfStages: t.stages,
      country: t.country, minimumRank: minRank, sponsorId: sponsors[t.sponsor % sponsors.length].sponsorId, organizerName: t.org,
    }).returning();
    const id = row.tournamentId;
    await db.insert(s.allianceTournaments).values({ tournamentId: id, numberOfGames: t.games.length });
    await db.insert(s.allianceTournamentGames).values(t.games.map((g) => ({ tournamentId: id, gameName: g })));
    const prizes = await db.insert(s.prizes).values([
      { type: "Cash", amount: String(t.prize), description: `${t.name} champion` },
      { type: "Cash", amount: String(t.prize / 2), description: `${t.name} runner-up` },
      { type: "Physical", amount: null, description: `${t.name} third place hardware bundle` },
    ]).returning();
    await db.insert(s.tournamentPrizes).values(prizes.map((p: any, i: number) => ({ tournamentId: id, prizeId: p.prizeId, placement: i + 1, status: "pending" })));
    await db.insert(s.allianceTournamentAlliances).values([
      ...t.alliances.map((a) => ({ tournamentId: id, allianceName: a, status: "approved" })),
      ...(t.pending ?? []).map((a) => ({ tournamentId: id, allianceName: a, status: "pending" })),
    ]);
    if (t.state === "upcoming") continue;

    // one match an hour from 09:00 to 22:00, each round starting on a new day: nothing can clash
    const vs = venues.filter((v) => v.country === t.country);
    let day = 0, hour = 9, slot = 0;
    const book = async (round: number, label: string, game: string) => {
      if (hour > 22) { day++; hour = 9; }
      const time = addDays(t.start, day, hour++);
      const refs = referees.filter((r) => r.gameName === game);
      const [m] = await db.insert(s.matches).values({
        matchName: `${t.name} - ${label} - ${game}`, scheduledTime: time, round, tournamentId: id,
        venueId: vs[slot++ % vs.length].venueId, refereeId: refs[slot % refs.length].refereeId, gameName: game,
      }).returning();
      return { m, time };
    };
    const teamsOf = new Map<string, string[]>();
    for (const a of t.alliances) teamsOf.set(a, await allianceTeams(a));

    // a pairing: the stronger alliance usually wins; the winner takes a majority of the games
    const playPairing = async (round: number, label: string, a: string, b: string, played: boolean) => {
      const pa = points(a) / (points(a) + points(b));
      const winner = rand() < 0.25 + pa / 2 ? a : b, loser = winner === a ? b : a;
      const n = t.games.length, need = Math.floor(n / 2) + 1;
      const wins = need + Math.floor(rand() * (n - need + 1));
      const order = t.games.map((_, k) => k).sort(() => rand() - 0.5);
      const winnerGames = new Set(order.slice(0, wins));
      for (const [k, game] of t.games.entries()) {
        const ta = teamsOf.get(a)![k], tb = teamsOf.get(b)![k];
        const win = !played ? null : winnerGames.has(k) ? teamsOf.get(winner)![k] : teamsOf.get(loser)![k];
        const { m, time } = await book(round, label, game);
        await db.insert(s.teamsInMatch).values({ matchId: m.matchId, team1: ta, team2: tb, winner: win });
        const size = ctx.gameRows.find((g) => g.gameName === game)!.teamSize;
        const lineup = [...(await lineupOf(ta)).slice(0, size), ...(await lineupOf(tb)).slice(0, size)];
        await db.insert(s.playerMatches).values(lineup.map((u) => ({ matchId: m.matchId, username: u })));
        // now and then the losing leader disputes a result; finished tournaments rejected them all
        if (played && rand() < 0.08) {
          const lost = win === ta ? tb : ta;
          disputes.push({ leader: (await lineupOf(lost))[0], matchId: m.matchId, date: addDays(time, 0, 2),
            status: t.state === "running" ? "pending" : "rejected",
            text: ["The opposing team used a player who was not in the submitted lineup.",
              "A server crash forced a remake that should not have counted.",
              "The referee ignored a pause request during the deciding round."][Math.floor(rand() * 3)] });
        }
      }
      return { winner, loser };
    };

    let alive = [...t.alliances];
    let semiLosers: string[] = [];
    for (let round = 1; round <= t.stages; round++) {
      if (round > 1) { day++; hour = t.state === "running" ? 16 : 9; }
      else if (t.state === "running") hour = 16;
      const played = t.state === "finished" || round === 1;
      // running tournament: round 2 is drawn for tomorrow (day 2), after round 1 yesterday
      if (t.state === "running" && round === 2) day = 2;
      const next: string[] = [], losers: string[] = [];
      if (round === t.stages && semiLosers.length === 2) {
        await playPairing(round, "Third place", semiLosers[0], semiLosers[1], played);
      }
      for (let i = 0; i < alive.length; i += 2) {
        const label = round === t.stages ? "Final" : round === t.stages - 1 ? `Semi-final ${i / 2 + 1}`
          : round === t.stages - 2 ? `Quarter-final ${i / 2 + 1}` : `Round ${round}`;
        const { winner, loser } = await playPairing(round, label, alive[i], alive[i + 1], played);
        next.push(winner); losers.push(loser);
      }
      semiLosers = losers;
      alive = next;
    }
    // the tournament ends on the day of its last match
    await db.update(s.tournaments).set({ endDate: iso(addDays(t.start, day)) }).where(sql`${s.tournaments.tournamentId} = ${id}`);
    if (t.state === "finished") {
      await db.execute(sql`CALL sp_calculate_standings(${t.org}::varchar, ${id}::int)`);
      await db.update(s.tournamentPrizes).set({ status: "distributed" }).where(sql`${s.tournamentPrizes.tournamentId} = ${id}`);
    }
  }
}
