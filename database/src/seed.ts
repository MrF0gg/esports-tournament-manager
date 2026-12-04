import { inArray, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, pool } from "./index.js";
import * as s from "./schema.js";

const d = (iso: string) => new Date(iso + "T00:00:00Z");
const addDays = (dt: Date, n: number, hours = 0) => new Date(dt.getTime() + n * 86400000 + hours * 3600000);

// ---------- static data ----------
const gameRows = [
  { gameName: "Valorant", category: "Tactical Shooter", publisher: "Riot Games", teamSize: 5 },
  { gameName: "League of Legends", category: "MOBA", publisher: "Riot Games", teamSize: 5 },
  { gameName: "Counter-Strike 2", category: "Tactical Shooter", publisher: "Valve", teamSize: 5 },
  { gameName: "Dota 2", category: "MOBA", publisher: "Valve", teamSize: 5 },
  { gameName: "Overwatch 2", category: "Hero Shooter", publisher: "Blizzard Entertainment", teamSize: 5 },
  { gameName: "Rocket League", category: "Sports", publisher: "Psyonix", teamSize: 3 },
];
const venueRows = [
  { venueName: "Cairo International Convention Center", country: "Egypt", city: "Cairo", street: "Al Nasr Road, Nasr City" },
  { venueName: "Alexandria Sports Arena", country: "Egypt", city: "Alexandria", street: "Corniche El Nil Street" },
  { venueName: "Giza Gaming Hub", country: "Egypt", city: "Giza", street: "26th of July Corridor" },
  { venueName: "Lanxess Arena", country: "Germany", city: "Cologne", street: "Willy-Brandt-Platz 3" },
  { venueName: "Uber Arena", country: "Germany", city: "Berlin", street: "Mercedes-Platz 1" },
  { venueName: "Online Server", country: "Online", city: "Online", street: "Online" },
];
const sponsorRows = [
  { email: "esports@redbull.example.com", sponsorName: "Red Bull", industry: "Beverages" },
  { email: "partners@logitechg.example.com", sponsorName: "Logitech G", industry: "Gaming Peripherals" },
  { email: "b2b@vodafone-eg.example.com", sponsorName: "Vodafone Egypt", industry: "Telecommunications" },
  { email: "sponsorship@razer.example.com", sponsorName: "Razer", industry: "Gaming Hardware" },
  { email: "marketing@hyperx.example.com", sponsorName: "HyperX", industry: "Gaming Headsets" },
];
const prizeRows = [
  { type: "Cash", amount: "50000.00", description: "First place cash prize" },
  { type: "Cash", amount: "25000.00", description: "Second place cash prize" },
  { type: "Cash", amount: "10000.00", description: "Third place cash prize" },
  { type: "Cash", amount: "100000.00", description: "Grand champion cash prize" },
  { type: "Cash", amount: "40000.00", description: "Runner-up cash prize" },
  { type: "Physical", amount: null, description: "Third place gaming gear bundle" },
  { type: "Cash", amount: "75000.00", description: "Berlin Masters champion cash prize" },
  { type: "Cash", amount: "35000.00", description: "Berlin Masters runner-up cash prize" },
  { type: "Physical", amount: null, description: "Berlin Masters third place hardware bundle" },
  { type: "Cash", amount: "80000.00", description: "Alliance Clash champion cash prize" },
  { type: "Cash", amount: "30000.00", description: "Alliance Clash runner-up cash prize" },
  { type: "Physical", amount: null, description: "Alliance Clash third place hardware bundle" },
];
const refereeNames = [
  "Hassan El-Sayed", "Nadia Farid", "Markus Weber", "Lena Fischer", "Tamer Ghoneim", "Sara Mostafa",
  "Jonas Becker", "Mona Lotfy", "Omar Sherif", "Heidi Braun", "Amr Diab Jr.", "Laura Schmidt",
];
const teamNames = [
  "Cairo Phantoms", "Nile Vipers", "Pyramid Titans", "Delta Dragons",
  "Sphinx Esports", "Red Sea Raiders", "Luxor Legends", "Giza Guardians",
];
// 5 players per team, first handle of every team is the team leader
const handles = [
  "Ahmed_Nasr", "Omar_Khalil", "Youssef_Adel", "Karim_Salah", "Mostafa_Hany",
  "Mahmoud_Tarek", "Hassan_Fouad", "Ali_Mansour", "Ziad_Hamdy", "Sherif_Gamal",
  "Khaled_Ibrahim", "Tamer_Said", "Mina_Samir", "Peter_Nabil", "Kareem_Wael",
  "Amr_Sabry", "Hossam_Reda", "Bassem_Fathy", "Walid_Ashraf", "Nader_Lotfy",
  "Fatma_Eid", "Mariam_Ayman", "Nour_Hesham", "Salma_Magdy", "Dina_Osama",
  "Laila_Farouk", "Heba_Zaki", "Rana_Mahfouz", "Yara_Shawky", "Mona_Raafat",
  "Hady_Anwar", "Marwan_Essam", "Seif_Medhat", "Adham_Yehia", "Fady_Girgis",
  "Kirollos_Sameh", "Eissa_Hozayen", "Tarek_Lamei", "Hazem_Abbas", "Ramy_Wahba",
];

async function main() {
  await db.execute(sql`TRUNCATE users, game, venue, sponsor, prize, referee, team, alliance, tournament RESTART IDENTITY CASCADE`);

  const adminPw = await bcrypt.hash("Admin123!", 10);
  const userPw = await bcrypt.hash("Password123!", 10);

  // users
  await db.insert(s.users).values([
    { username: "admin", email: "admin@esports-manager.example.com", password: adminPw },
    { username: "org_mena", email: "mena@arenaevents.example.com", password: userPw },
    { username: "org_euro", email: "euro@eurogaming.example.com", password: userPw },
    ...handles.map((h) => ({ username: h, email: `${h.toLowerCase()}@example.com`, password: userPw })),
  ]);
  await db.insert(s.admins).values({ username: "admin", appointedDate: "2026-01-01" });
  await db.insert(s.organizers).values([
    { username: "org_mena", organizationName: "Arena Events MENA" },
    { username: "org_euro", organizationName: "EuroGaming League" },
  ]);
  await db.insert(s.players).values(handles.map((h, i) => ({ username: h, points: 900 + ((i * 37) % 700) })));

  // teams (alliance linked afterwards because Team <-> Alliance reference each other)
  await db.insert(s.teams).values(teamNames.map((t, i) => ({
    teamName: t, foundingDate: `${2022 + (i % 3)}-0${1 + (i % 9)}-15`, points: 1000 + i * 45,
  })));
  await db.insert(s.leaders).values(teamNames.map((t, i) => ({ username: handles[i * 5], teamName: t })));
  await db.insert(s.members).values(
    teamNames.flatMap((t, i) => handles.slice(i * 5 + 1, i * 5 + 5).map((h) => ({ username: h, teamName: t, status: "accepted" }))),
  );
  // one transaction: "the leading team belongs to its alliance" is checked at commit
  const allianceTeams = [teamNames.slice(0, 4), teamNames.slice(4)];
  const allianceNames = ["Nile Federation", "Desert Coalition"];
  await db.transaction(async (tx) => {
  await tx.insert(s.alliances).values([
    { allianceName: "Nile Federation", foundingDate: "2025-02-01", points: 1200, leadingTeam: teamNames[0] },
    { allianceName: "Desert Coalition", foundingDate: "2025-03-01", points: 1150, leadingTeam: teamNames[4] },
  ]);
  for (let a = 0; a < 2; a++) {
    for (const t of allianceTeams[a]) {
      await tx.update(s.teams).set({ allianceName: allianceNames[a], allianceStatus: "accepted" }).where(sql`${s.teams.teamName} = ${t}`);
    }
  }
  });

  await db.insert(s.games).values(gameRows);
  const venues = await db.insert(s.venues).values(venueRows).returning();
  const sponsors = await db.insert(s.sponsors).values(sponsorRows).returning();
  const prizes = await db.insert(s.prizes).values(prizeRows).returning();
  const referees = await db.insert(s.referees).values(
    refereeNames.map((n, i) => ({
      refereeName: n, email: `${n.toLowerCase().replace(/[^a-z]+/g, ".")}@referees.example.com`,
      certificationLevel: 1 + (i % 5), gameName: gameRows[i % gameRows.length].gameName,
    })),
  ).returning();

  // one historical ban
  await db.insert(s.bans).values({
    username: "Walid_Ashraf", startDate: new Date("2026-02-01T10:00:00Z"), endDate: new Date("2026-02-15T10:00:00Z"), adminName: "admin",
  });

  // tournaments
  const tDefs = [
    { name: "Cairo Open 2026", start: "2026-03-10", game: "Valorant", country: "Egypt", sponsor: 0, org: "org_mena", minRank: 1, prizes: [0, 1, 2] },
    { name: "Nile League Championship", start: "2026-05-05", game: "League of Legends", country: "Egypt", sponsor: 2, org: "org_mena", minRank: 4, prizes: [3, 4, 5] },
    { name: "Berlin Masters", start: "2026-07-14", game: "Counter-Strike 2", country: "Germany", sponsor: 1, org: "org_euro", minRank: 5, prizes: [6, 7, 8] },
  ];
  const allianceT = { name: "MENA Alliance Clash", start: "2026-09-20", country: "Egypt", sponsor: 3, org: "org_mena", minRank: 5, prizes: [9, 10, 11],
    games: ["Valorant", "League of Legends", "Counter-Strike 2", "Dota 2"] };

  const refFor = (game: string, k: number) => {
    const list = referees.filter((r) => r.gameName === game);
    return list[k % list.length].refereeId;
  };
  const venuesIn = (country: string) => venues.filter((v) => v.country === country);

  async function insertMatch(tid: number, name: string, time: Date, round: number, winner: string,
    game: string, venueId: number, teamsIn: [string, string]) {
    const [m] = await db.insert(s.matches).values({
      matchName: name, scheduledTime: time, round, tournamentId: tid, venueId,
      refereeId: refFor(game, time.getUTCHours()), gameName: game,
    }).returning();
    await db.insert(s.teamsInMatch).values({ matchId: m.matchId, team1: teamsIn[0], team2: teamsIn[1], winner });
    const size = gameRows.find((g) => g.gameName === game)!.teamSize;
    const lineup = teamsIn.flatMap((t) => {
      const i = teamNames.indexOf(t);
      return handles.slice(i * 5, i * 5 + size);
    });
    await db.insert(s.playerMatches).values(lineup.map((u) => ({ matchId: m.matchId, username: u })));
    return m;
  }

  const disputes: { leader: string; matchId: number; text: string }[] = [];

  // ----- team tournaments (8-team knockout: 4 + 2 + 1 matches) -----
  for (let ti = 0; ti < tDefs.length; ti++) {
    const t = tDefs[ti];
    const start = d(t.start);
    const [row] = await db.insert(s.tournaments).values({
      tournamentName: t.name, startDate: t.start, endDate: addDays(start, 2).toISOString().slice(0, 10),
      numberOfStages: 3, country: t.country, minimumRank: t.minRank,
      sponsorId: sponsors[t.sponsor].sponsorId, organizerName: t.org,
    }).returning();
    await db.insert(s.teamTournaments).values({ tournamentId: row.tournamentId, gameName: t.game });
    await db.insert(s.tournamentPrizes).values(t.prizes.map((p, i) => ({
      tournamentId: row.tournamentId, prizeId: prizes[p].prizeId, placement: i + 1, status: "distributed",
    })));

    const vs = venuesIn(t.country);
    let alive = [...teamNames];
    const placementOf: Record<string, number> = {};
    let round = 1;
    const losersByRound: Record<number, string[]> = {};
    while (alive.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < alive.length; i += 2) {
        const a = alive[i], b = alive[i + 1];
        const aWins = (i / 2 + ti + round) % 2 === 0;
        const win = aWins ? a : b, lose = aWins ? b : a;
        const loserScore = (i / 2 + round) % 2;
        const stage = alive.length === 2 ? "Final" : alive.length === 4 ? "Semi-final" : "Quarter-final";
        const m = await insertMatch(row.tournamentId, `${t.name} - ${stage} ${i / 2 + 1}`,
          addDays(start, round - 1, 12 + (i / 2) * 3), round, win, t.game,
          vs[(i / 2) % vs.length].venueId, [a, b]);
        (losersByRound[round] ??= []).push(lose);
        next.push(win);
        if (round === 1 && i === 0) {
          disputes.push({ leader: handles[teamNames.indexOf(lose) * 5], matchId: m.matchId,
            text: "Requesting review of the final map result after a reported server desync." });
        }
      }
      alive = next; round++;
    }
    placementOf[alive[0]] = 1;
    placementOf[losersByRound[3][0]] = 2;
    losersByRound[2].forEach((x, i) => (placementOf[x] = 3 + i));
    losersByRound[1].forEach((x, i) => (placementOf[x] = 5 + i));
    await db.insert(s.teamTournamentTeams).values(teamNames.map((tn) => ({
      tournamentId: row.tournamentId, teamName: tn, placement: placementOf[tn], status: "approved",
    })));
  }

  // ----- alliance tournament (2 alliances, 4 matches, one game each) -----
  {
    const t = allianceT;
    const start = d(t.start);
    const [row] = await db.insert(s.tournaments).values({
      tournamentName: t.name, startDate: t.start, endDate: t.start, numberOfStages: 1, country: t.country,
      minimumRank: t.minRank, sponsorId: sponsors[t.sponsor].sponsorId, organizerName: t.org,
    }).returning();
    await db.insert(s.allianceTournaments).values({ tournamentId: row.tournamentId, numberOfGames: t.games.length });
    await db.insert(s.allianceTournamentGames).values(t.games.map((g) => ({ tournamentId: row.tournamentId, gameName: g })));
    await db.insert(s.tournamentPrizes).values(t.prizes.map((p, i) => ({
      tournamentId: row.tournamentId, prizeId: prizes[p].prizeId, placement: i + 1, status: "pending",
    })));
    await db.insert(s.allianceTournamentAlliances).values([
      { tournamentId: row.tournamentId, allianceName: allianceNames[0], placement: 1, status: "approved" },
      { tournamentId: row.tournamentId, allianceName: allianceNames[1], placement: 2, status: "approved" },
    ]);
    const vs = venuesIn(t.country);
    for (let k = 0; k < t.games.length; k++) {
      const a = allianceTeams[0][k], b = allianceTeams[1][k];
      const win = k === 2 ? b : a;
      await insertMatch(row.tournamentId, `${t.name} - ${t.games[k]}`, addDays(start, 0, 10 + k * 3), 1,
        win, t.games[k], vs[k % vs.length].venueId, [a, b]);
    }
  }

  // Cairo Open (sub) qualifies its top 3 into the Nile League Championship (main)
  const all = await db.select().from(s.tournaments).orderBy(s.tournaments.tournamentId);
  await db.insert(s.tournamentPrerequisites).values({
    subTournament: all[0].tournamentId, mainTournament: all[1].tournamentId, minPlacement: 3,
  });
  // Cairo Open's top three all win the qualification (a qualified place requires all higher ones to be too)
  await db.update(s.prizes)
    .set({ type: "Qualification", amount: null, description: "Qualification to the Nile League Championship" })
    .where(inArray(s.prizes.prizeId, [0, 1, 2].map((i) => prizes[i].prizeId)));

  for (const dp of disputes) {
    await db.insert(s.disputes).values({
      leaderName: dp.leader, matchId: dp.matchId, description: dp.text, status: "rejected",
      date: new Date("2026-03-11T09:00:00Z"),
    });
  }

  console.log("Seed complete.");
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
