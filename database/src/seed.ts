import { inArray, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db as root, pool } from "./index.js";
import * as s from "./schema.js";
import { seedAlliances } from "./seed-alliances.js";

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
  { gameName: "Rainbow Six Siege", category: "Tactical Shooter", publisher: "Ubisoft", teamSize: 5 },
  { gameName: "Apex Legends", category: "Battle Royale", publisher: "Electronic Arts", teamSize: 3 },
  { gameName: "Call of Duty: Black Ops 6", category: "First Person Shooter", publisher: "Activision", teamSize: 4 },
  { gameName: "PUBG Mobile", category: "Battle Royale", publisher: "Tencent", teamSize: 4 },
  { gameName: "Fortnite", category: "Battle Royale", publisher: "Epic Games", teamSize: 2 },
  { gameName: "EA Sports FC 25", category: "Sports", publisher: "Electronic Arts", teamSize: 1 },
  { gameName: "Tekken 8", category: "Fighting", publisher: "Bandai Namco", teamSize: 1 },
  { gameName: "Street Fighter 6", category: "Fighting", publisher: "Capcom", teamSize: 1 },
  { gameName: "Mobile Legends", category: "MOBA", publisher: "Moonton", teamSize: 5 },
  { gameName: "Free Fire", category: "Battle Royale", publisher: "Garena", teamSize: 4 },
  { gameName: "StarCraft II", category: "Strategy", publisher: "Blizzard Entertainment", teamSize: 1 },
  { gameName: "Hearthstone", category: "Card Game", publisher: "Blizzard Entertainment", teamSize: 1 },
  { gameName: "Halo Infinite", category: "First Person Shooter", publisher: "Xbox Game Studios", teamSize: 4 },
  { gameName: "Marvel Rivals", category: "Hero Shooter", publisher: "NetEase", teamSize: 6 },
];
const venueRows = [
  { venueName: "Cairo International Convention Center", country: "Egypt", city: "Cairo", street: "Al Nasr Road, Nasr City" },
  { venueName: "Alexandria Sports Arena", country: "Egypt", city: "Alexandria", street: "Corniche El Nil Street" },
  { venueName: "Giza Gaming Hub", country: "Egypt", city: "Giza", street: "26th of July Corridor" },
  { venueName: "Lanxess Arena", country: "Germany", city: "Cologne", street: "Willy-Brandt-Platz 3" },
  { venueName: "Uber Arena", country: "Germany", city: "Berlin", street: "Mercedes-Platz 1" },
  { venueName: "Online Server", country: "Online", city: "Online", street: "Online" },
  { venueName: "Mansoura Youth Center", country: "Egypt", city: "Mansoura", street: "El Gomhoria Street" },
  { venueName: "Tanta Sports Hall", country: "Egypt", city: "Tanta", street: "El Bahr Street" },
  { venueName: "Port Said Arena", country: "Egypt", city: "Port Said", street: "23rd of July Street" },
  { venueName: "Aswan Cultural Palace", country: "Egypt", city: "Aswan", street: "Corniche Street" },
  { venueName: "Smart Village Hall", country: "Egypt", city: "Giza", street: "Cairo-Alexandria Desert Road" },
  { venueName: "New Capital Expo", country: "Egypt", city: "New Cairo", street: "Central Business District" },
  { venueName: "Barclays Arena", country: "Germany", city: "Hamburg", street: "Sylvesterallee 10" },
  { venueName: "Olympiahalle", country: "Germany", city: "Munich", street: "Spiridon-Louis-Ring 21" },
  { venueName: "Festhalle", country: "Germany", city: "Frankfurt", street: "Ludwig-Erhard-Anlage 1" },
  { venueName: "Accor Arena", country: "France", city: "Paris", street: "8 Boulevard de Bercy" },
  { venueName: "Spodek", country: "Poland", city: "Katowice", street: "Aleja Korfantego 35" },
  { venueName: "Royal Arena", country: "Denmark", city: "Copenhagen", street: "Hannemanns Alle 18" },
  { venueName: "Coca-Cola Arena", country: "United Arab Emirates", city: "Dubai", street: "City Walk" },
  { venueName: "Boulevard Hall", country: "Saudi Arabia", city: "Riyadh", street: "Prince Turki Road" },
];
const sponsorRows = [
  { email: "esports@redbull.example.com", sponsorName: "Red Bull", industry: "Beverages" },
  { email: "partners@logitechg.example.com", sponsorName: "Logitech G", industry: "Gaming Peripherals" },
  { email: "b2b@vodafone-eg.example.com", sponsorName: "Vodafone Egypt", industry: "Telecommunications" },
  { email: "sponsorship@razer.example.com", sponsorName: "Razer", industry: "Gaming Hardware" },
  { email: "marketing@hyperx.example.com", sponsorName: "HyperX", industry: "Gaming Headsets" },
  { email: "sponsors@nile-cola.example.com", sponsorName: "Nile Cola", industry: "Beverages" },
  { email: "sponsors@pharos-telecom.example.com", sponsorName: "Pharos Telecom", industry: "Telecommunications" },
  { email: "sponsors@delta-bank.example.com", sponsorName: "Delta Bank", industry: "Banking" },
  { email: "sponsors@pyramid-electronics.example.com", sponsorName: "Pyramid Electronics", industry: "Consumer Electronics" },
  { email: "sponsors@sphinx-energy.example.com", sponsorName: "Sphinx Energy", industry: "Energy Drinks" },
  { email: "sponsors@lotus-airlines.example.com", sponsorName: "Lotus Airlines", industry: "Travel" },
  { email: "sponsors@cairo-cloud.example.com", sponsorName: "Cairo Cloud", industry: "Cloud Hosting" },
  { email: "sponsors@oasis-snacks.example.com", sponsorName: "Oasis Snacks", industry: "Food" },
  { email: "sponsors@falcon-chairs.example.com", sponsorName: "Falcon Chairs", industry: "Gaming Furniture" },
  { email: "sponsors@horus-security.example.com", sponsorName: "Horus Security", industry: "Cybersecurity" },
  { email: "sponsors@papyrus-media.example.com", sponsorName: "Papyrus Media", industry: "Media" },
  { email: "sponsors@karnak-motors.example.com", sponsorName: "Karnak Motors", industry: "Automotive" },
  { email: "sponsors@siwa-water.example.com", sponsorName: "Siwa Water", industry: "Beverages" },
  { email: "sponsors@memphis-pay.example.com", sponsorName: "Memphis Pay", industry: "Payments" },
  { email: "sponsors@alex-apparel.example.com", sponsorName: "Alex Apparel", industry: "Clothing" },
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
  "Jonas Becker", "Mona Lotfy", "Omar Sherif", "Heidi Braun", "Amr Hegazy", "Laura Schmidt",
  "Khaled Mounir", "Rania Adel", "Felix Wagner", "Anna Hoffmann", "Sameh Fawzy", "Dalia Nasser",
  "Paul Richter", "Ingy Hatem", "Wael Gaber", "Sophie Klein", "Maged Helmy", "Julia Wolf",
];
const teamNames = [
  "Cairo Phantoms", "Nile Vipers", "Pyramid Titans", "Delta Dragons",
  "Sphinx Esports", "Red Sea Raiders", "Luxor Legends", "Giza Guardians",
  "Alexandria Sharks", "Aswan Falcons", "Siwa Scorpions", "Sinai Wolves", "Memphis Monarchs", "Karnak Knights",
  "Faiyum Foxes", "Suez Storm", "Tanta Tigers", "Mansoura Mavericks", "Port Said Pirates", "Hurghada Hawks",
];
// handles for the other 12 teams (60 players) and 20 players without a team
const firstNames = ["Adel", "Basma", "Chady", "Doaa", "Emad", "Farida", "Gamal", "Hana"];
const lastNames = ["Aziz", "Barakat", "Darwish", "Ezzat", "Fahmy", "Ghanem", "Habib", "Ismail", "Khattab", "Maher"];
const extraHandles = lastNames.flatMap((l) => firstNames.map((f) => `${f}_${l}`));
// a sixth player for each of the 20 teams, so every team can field the biggest game (6 players)
const sixthHandles = lastNames.flatMap((l) => ["Ibrahim", "Jasmin"].map((f) => `${f}_${l}`));

// 5 players per team (plus a sixth from sixthHandles), first handle of every team is the team leader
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

async function seed(db: Parameters<Parameters<typeof root.transaction>[0]>[0]) {
  const teamHandles = [...handles, ...extraHandles.slice(0, 60)];
  const freeHandles = extraHandles.slice(60);
  const everyone = [...teamHandles, ...freeHandles, ...sixthHandles];
  // the team's players, leader first: five from teamHandles and its sixth player
  const rosterOf = (i: number) => [...teamHandles.slice(i * 5, i * 5 + 5), sixthHandles[i]];

  await db.execute(sql`TRUNCATE users, game, venue, sponsor, prize, referee, team, alliance, tournament RESTART IDENTITY CASCADE`);

  const adminPw = await bcrypt.hash("Password123!", 10);
  const userPw = await bcrypt.hash("Password123!", 10);

  // users
  await db.insert(s.users).values([
    { username: "admin", email: "admin@esports-manager.example.com", password: adminPw },
    { username: "org_mena", email: "mena@arenaevents.example.com", password: userPw },
    { username: "org_euro", email: "euro@eurogaming.example.com", password: userPw },
    ...everyone.map((h) => ({ username: h, email: `${h.toLowerCase()}@example.com`, password: userPw })),
  ]);
  await db.insert(s.admins).values({ username: "admin", appointedDate: "2026-01-01" });
  await db.insert(s.organizers).values([
    { username: "org_mena", organizationName: "Arena Events MENA" },
    { username: "org_euro", organizationName: "EuroGaming League" },
  ]);
  await db.insert(s.players).values(everyone.map((h, i) => ({ username: h, points: 900 + ((i * 37) % 700) })));

  // teams (alliance linked afterwards because Team <-> Alliance reference each other)
  await db.insert(s.teams).values(teamNames.map((t, i) => ({
    teamName: t, foundingDate: `${2022 + (i % 3)}-0${1 + (i % 9)}-15`, points: 1000 + i * 20,
  })));
  await db.insert(s.leaders).values(teamNames.map((t, i) => ({ username: teamHandles[i * 5], teamName: t })));
  await db.insert(s.members).values(
    teamNames.flatMap((t, i) => rosterOf(i).slice(1).map((h) => ({ username: h, teamName: t, status: "accepted" }))),
  );
  const allianceTeams = [teamNames.slice(0, 4), teamNames.slice(4, 8)];
  const allianceNames = ["Nile Federation", "Desert Coalition"];
  await db.insert(s.alliances).values([
    { allianceName: "Nile Federation", foundingDate: "2025-02-01", points: 1200, leadingTeam: teamNames[0] },
    { allianceName: "Desert Coalition", foundingDate: "2025-03-01", points: 1150, leadingTeam: teamNames[4] },
  ]);
  for (let a = 0; a < 2; a++) {
    for (const t of allianceTeams[a]) {
      await db.update(s.teams).set({ allianceName: allianceNames[a], allianceStatus: "accepted" }).where(sql`${s.teams.teamName} = ${t}`);
    }
  }
  const moreAlliances = ["Delta Union", "Red Sea Pact", "Upper Egypt League"];
  for (let a = 0; a < moreAlliances.length; a++) {
    const group = teamNames.slice(8 + a * 4, 12 + a * 4);
    await db.insert(s.alliances).values({ allianceName: moreAlliances[a], foundingDate: `2025-0${4 + a}-01`, points: 1100 + a * 40, leadingTeam: group[0] });
    for (const [i, t] of group.entries()) {
      // the last team of the last alliance is still waiting for approval
      const status = a === 2 && i === 3 ? "pending" : "accepted";
      await db.update(s.teams).set({ allianceName: moreAlliances[a], allianceStatus: status }).where(sql`${s.teams.teamName} = ${t}`);
    }
  }
  // players without a team; the first five have asked to join one
  await db.insert(s.members).values(freeHandles.map((u, i) => ({
    username: u, teamName: i < 5 ? teamNames[8 + i] : null, status: i < 5 ? "pending" : null,
  })));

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
    games: ["Valorant", "League of Legends", "Counter-Strike 2"] };

  const refFor = (game: string, k: number) => {
    const list = referees.filter((r) => r.gameName === game);
    return list[k % list.length].refereeId;
  };
  const venuesIn = (country: string) => venues.filter((v) => v.country === country);

  async function insertMatch(tid: number, name: string, time: Date, round: number, winner: string | null,
    game: string, venueId: number, teamsIn: [string, string], refOffset = 0) {
    const [m] = await db.insert(s.matches).values({
      matchName: name, scheduledTime: time, round, tournamentId: tid, venueId,
      refereeId: refFor(game, time.getUTCHours() + refOffset), gameName: game,
    }).returning();
    await db.insert(s.teamsInMatch).values({ matchId: m.matchId, team1: teamsIn[0], team2: teamsIn[1], winner });
    const size = gameRows.find((g) => g.gameName === game)!.teamSize;
    const lineup = teamsIn.flatMap((t) => {
      const i = teamNames.indexOf(t);
      return rosterOf(i).slice(0, size);
    });
    await db.insert(s.playerMatches).values(lineup.map((u) => ({ matchId: m.matchId, username: u })));
    return m;
  }

  const disputes: { leader: string; matchId: number; text: string; status: string; date: Date }[] = [];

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
      tournamentId: row.tournamentId, prizeId: prizes[p].prizeId, placement: i + 1, status: "pending",
    })));

    const field = teamNames.slice(0, 8);
    await db.insert(s.teamTournamentTeams).values(field.map((tn) => ({ tournamentId: row.tournamentId, teamName: tn, status: "approved" })));
    const vs = venuesIn(t.country);
    let alive = [...field];
    let semiLosers: string[] = [];
    for (let round = 1; alive.length > 1; round++) {
      const next: string[] = [], losers: string[] = [];
      for (let i = 0; i < alive.length; i += 2) {
        const x = alive[i], y = alive[i + 1];
        const win = (i / 2 + ti + round) % 2 === 0 ? x : y, lose = win === x ? y : x;
        const stage = alive.length === 2 ? "Final" : alive.length === 4 ? "Semi-final" : "Quarter-final";
        const m = await insertMatch(row.tournamentId, `${t.name} - ${stage} ${i / 2 + 1}`,
          addDays(start, round - 1, 12 + (i / 2) * 3), round, win, t.game, vs[(i / 2) % vs.length].venueId, [x, y]);
        losers.push(lose);
        next.push(win);
        if (round === 1 && i === 0) {
          disputes.push({ leader: teamHandles[teamNames.indexOf(lose) * 5], matchId: m.matchId,
            text: "Requesting review of the final map result after a reported server desync.", status: "rejected", date: addDays(start, 1) });
        }
      }
      if (alive.length === 2) {
        await insertMatch(row.tournamentId, `${t.name} - Third place`, addDays(start, round - 1, 17), round,
          semiLosers[0], t.game, vs[0].venueId, [semiLosers[0], semiLosers[1]]);
      }
      semiLosers = losers;
      alive = next;
    }
    await db.execute(sql`CALL sp_calculate_standings(${t.org}::varchar, ${row.tournamentId}::int)`);
    await db.update(s.tournamentPrizes).set({ status: "distributed" }).where(sql`${s.tournamentPrizes.tournamentId} = ${row.tournamentId}`);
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
  await db.update(s.tournaments).set({ hasPrerequisites: true }).where(sql`${s.tournaments.tournamentId} = ${all[1].tournamentId}`);
  // Cairo Open's top three all win the qualification (a qualified place requires all higher ones to be too)
  await db.update(s.prizes)
    .set({ type: "Qualification", amount: null, description: "Qualification to the Nile League Championship" })
    .where(inArray(s.prizes.prizeId, [0, 1, 2].map((i) => prizes[i].prizeId)));

  // ----- helpers for 4-team tournaments -----
  const today = d(new Date().toISOString().slice(0, 10));
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  async function newTournament(name: string, start: Date, days: number, country: string, org: string, sponsor: number,
    game: string, cash: number) {
    const [row] = await db.insert(s.tournaments).values({
      tournamentName: name, startDate: iso(start), endDate: iso(addDays(start, days)), numberOfStages: 2, country,
      minimumRank: 2, sponsorId: sponsors[sponsor].sponsorId, organizerName: org,
    }).returning();
    await db.insert(s.teamTournaments).values({ tournamentId: row.tournamentId, gameName: game });
    const made = await db.insert(s.prizes).values([
      { type: "Cash", amount: String(cash), description: `${name} champion` },
      { type: "Cash", amount: String(cash / 2), description: `${name} runner-up` },
      { type: "Physical", amount: null, description: `${name} third place headset set` },
    ]).returning();
    return { id: row.tournamentId, made };
  }
  const addPrizes = (id: number, made: { prizeId: number }[], status: string) =>
    db.insert(s.tournamentPrizes).values(made.map((p, i) => ({ tournamentId: id, prizeId: p.prizeId, placement: i + 1, status })));
  const register = (id: number, list: string[], status: string) =>
    db.insert(s.teamTournamentTeams).values(list.map((teamName) => ({ tournamentId: id, teamName, status })));

  // running now (tournament 5): one semi-final finished, the other played but its result not recorded yet
  {
    const start = addDays(today, -2);
    const { id, made } = await newTournament("Winter Showdown", start, 5, "Egypt", "org_mena", 5, "Valorant", 30000);
    await addPrizes(id, made, "pending");
    await register(id, teamNames.slice(2, 6), "approved");
    const vs = venuesIn("Egypt");
    const semi = await insertMatch(id, "Winter Showdown - Semi-final 1", addDays(start, 0, 12), 1, teamNames[2], "Valorant", vs[0].venueId, [teamNames[2], teamNames[3]]);
    await insertMatch(id, "Winter Showdown - Semi-final 2", addDays(start, 0, 15), 1, null, "Valorant", vs[1].venueId, [teamNames[4], teamNames[5]]);
    disputes.push({ leader: teamHandles[3 * 5], matchId: semi.matchId, status: "pending", date: addDays(start, 1),
      text: "The opposing team paused the game without a technical reason." });
  }

  // finished tournaments
  const finished = ["Alexandria Cup", "Delta Series", "Pharaoh Invitational", "Rhine Open", "Spring Clash", "Summer Skirmish",
    "Nile Night League", "Desert Duel", "Capital Championship", "Hamburg Trophy", "Mediterranean Masters", "Autumn Arena",
    "Red Sea Rumble", "Citadel Cup"];
  for (const [k, name] of finished.entries()) {
    const country = k % 3 === 2 ? "Germany" : "Egypt";
    const org = country === "Germany" ? "org_euro" : "org_mena";
    const game = gameRows[k % 6].gameName;
    const start = addDays(d("2025-01-10"), k * 21);
    const field = [0, 1, 2, 3].map((i) => teamNames[(k * 3 + i) % teamNames.length]);
    const { id, made } = await newTournament(name, start, 1, country, org, 5 + (k % 15), game, 10000 + k * 1000);
    await addPrizes(id, made, "pending");
    await register(id, field, "approved");
    const vs = venuesIn(country);
    const semi1 = await insertMatch(id, `${name} - Semi-final 1`, addDays(start, 0, 12), 1, field[0], game, vs[k % vs.length].venueId, [field[0], field[1]]);
    const semi2 = await insertMatch(id, `${name} - Semi-final 2`, addDays(start, 0, 15), 1, field[2], game, vs[(k + 1) % vs.length].venueId, [field[2], field[3]]);
    await insertMatch(id, `${name} - Third place`, addDays(start, 1, 12), 2, field[1], game, vs[k % vs.length].venueId, [field[1], field[3]]);
    await insertMatch(id, `${name} - Final`, addDays(start, 1, 15), 2, field[k % 2 === 0 ? 0 : 2], game, vs[(k + 1) % vs.length].venueId, [field[0], field[2]]);
    await db.execute(sql`CALL sp_calculate_standings(${org}::varchar, ${id}::int)`);
    await db.update(s.tournamentPrizes).set({ status: "distributed" }).where(sql`${s.tournamentPrizes.tournamentId} = ${id}`);
    const status = "rejected"; // prizes are distributed, so nothing is still pending
    disputes.push({ leader: teamHandles[teamNames.indexOf(field[1]) * 5], matchId: semi1.matchId,
      text: "Opponent reconnected a player after the round had started.", status, date: addDays(start, 1) });
    if (k % 3 === 0) {
      disputes.push({ leader: teamHandles[teamNames.indexOf(field[3]) * 5], matchId: semi2.matchId,
        text: "The scoreboard did not match the replay of the deciding map.", status: "rejected", date: addDays(start, 1) });
    }
  }

  // upcoming: open for registration, with approved and pending teams
  for (const [k, name] of ["New Year Cup", "Cairo Open 2027", "Berlin Winter Masters"].entries()) {
    const country = k === 2 ? "Germany" : "Egypt";
    const org = k === 2 ? "org_euro" : "org_mena";
    const game = gameRows[k].gameName;
    const start = addDays(today, 20 + k * 14);
    const { id, made } = await newTournament(name, start, 2, country, org, 8 + k, game, 40000);
    await addPrizes(id, made, "pending");
    await register(id, teamNames.slice(k * 4, k * 4 + 4), "approved");
    await register(id, teamNames.slice(k * 4 + 4, k * 4 + 7), "pending");
    if (k === 0) {
      const vs = venuesIn(country);
      await insertMatch(id, `${name} - Semi-final 1`, addDays(start, 0, 12), 1, null, game, vs[0].venueId, [teamNames[0], teamNames[1]]);
      await insertMatch(id, `${name} - Semi-final 2`, addDays(start, 0, 15), 1, null, game, vs[1].venueId, [teamNames[2], teamNames[3]]);
    }
  }

  // many more alliances, their teams and players, and alliance tournaments (finished, running, upcoming)
  await seedAlliances(db, { today, password: userPw, existingHandles: everyone, disputes, gameRows });

  // each dispute belongs to the team its leader leads
  const teamOfLeader = new Map((await db.select().from(s.leaders)).map((l) => [l.username, l.teamName]));
  await db.insert(s.disputes).values(disputes.map((x) => ({
    leaderName: x.leader, teamName: teamOfLeader.get(x.leader)!, matchId: x.matchId, description: x.text, status: x.status, date: x.date,
  })));

  // current bans (players without a team)
  for (const [i, username] of freeHandles.slice(-3).entries()) {
    await db.insert(s.bans).values({ username, startDate: addDays(today, -3 - i), endDate: addDays(today, 30 + i), adminName: "admin" });
    await db.update(s.users).set({ banned: true }).where(sql`${s.users.username} = ${username}`);
  }

  // win/loss of every lineup player and the loss protection earned so far (migration 0014)
  await db.execute(sql`CALL sp_backfill_history()`);
}

// one transaction: participation rules are checked when it commits
async function main() {
  await root.transaction(seed);
  console.log("Seed complete.");
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
