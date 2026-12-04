// Smoke test for auth + stored-procedure routes. Run with the API up: node backend/scripts/smoke-test.mjs
// NOTE: mutates data (new users, a ban, prize distribution). Re-run `npm run db:seed` afterwards.
const API = process.env.API_URL ?? "http://localhost:4000";
let failed = 0;

async function req(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name} ${cond ? "" : extra}`);
  if (!cond) failed++;
}
const login = async (u, p) => (await req("POST", "/auth/login", { username: u, password: p })).body.token;

const stamp = Date.now();
const u = `tester_${stamp}`;

// signup
let r = await req("POST", "/auth/signup", { username: u, email: `${u}@example.com`, password: "Passw0rd!1" });
check("signup player -> 201", r.status === 201, JSON.stringify(r));
r = await req("POST", "/auth/signup", { username: u, email: `${u}@example.com`, password: "Passw0rd!1" });
check("duplicate signup -> 409", r.status === 409, JSON.stringify(r));
r = await req("POST", "/auth/signup", { username: "x" + stamp, email: "x@x.com", password: "short" });
check("short password -> 400", r.status === 400);
r = await req("POST", "/auth/signup", { username: "o" + stamp, email: `o${stamp}@x.com`, password: "Passw0rd!1", role: "organizer" });
check("organizer without organizationName -> 400", r.status === 400);
r = await req("POST", "/auth/signup", { username: "o" + stamp, email: `o${stamp}@x.com`, password: "Passw0rd!1", role: "organizer", organizationName: "Test Org" });
check("signup organizer -> 201", r.status === 201, JSON.stringify(r));
r = await req("POST", "/auth/signup", { username: "a" + stamp, email: `a${stamp}@x.com`, password: "Passw0rd!1", role: "admin" });
check("self-signup as admin rejected -> 400", r.status === 400);

// login
r = await req("POST", "/auth/login", { username: u, password: "wrong" });
check("login wrong password -> 401", r.status === 401);
r = await req("POST", "/auth/login", { username: u, password: "Passw0rd!1" });
check("login ok -> 200 with token + role player", r.status === 200 && r.body.token && r.body.role === "player", JSON.stringify(r));
const userToken = r.body.token;

// change password
r = await req("POST", "/auth/change-password", { currentPassword: "Passw0rd!1", newPassword: "NewPassw0rd!2" });
check("change password without token -> 401", r.status === 401);
r = await req("POST", "/auth/change-password", { currentPassword: "bad", newPassword: "NewPassw0rd!2" }, userToken);
check("change password wrong current -> 400", r.status === 400);
r = await req("POST", "/auth/change-password", { currentPassword: "Passw0rd!1", newPassword: "NewPassw0rd!2" }, userToken);
check("change password ok -> 200", r.status === 200, JSON.stringify(r));
check("old password no longer works", (await req("POST", "/auth/login", { username: u, password: "Passw0rd!1" })).status === 401);
check("new password works", (await req("POST", "/auth/login", { username: u, password: "NewPassw0rd!2" })).status === 200);

// role protection
r = await req("POST", "/admin/ban", { username: u, start: "2026-01-01", end: "2027-01-01" }, userToken);
check("player calling admin route -> 403", r.status === 403);
r = await req("GET", "/reports/m1-user-summary");
check("reports without token -> 401", r.status === 401);

// admin
const admin = await login("admin", "Admin123!");
r = await req("GET", "/reports/m1-user-summary", null, admin);
check("admin reads report -> 200", r.status === 200 && r.body.length === 1, JSON.stringify(r));
r = await req("POST", "/admin/admins", { username: `admin_${stamp}`, email: `admin_${stamp}@x.com`, password: "AdminPass!3" }, admin);
check("admin creates admin -> 200", r.status === 200, JSON.stringify(r));
check("new admin can login with role admin", (await req("POST", "/auth/login", { username: `admin_${stamp}`, password: "AdminPass!3" })).body.role === "admin");
r = await req("POST", "/admin/admins", { username: `admin2_${stamp}`, email: `admin2_${stamp}@x.com`, password: "AdminPass!3" }, userToken);
check("player creating admin -> 403", r.status === 403);

// ban
r = await req("POST", "/admin/ban", { username: u, start: "2026-01-01T00:00:00Z", end: "2999-01-01T00:00:00Z" }, admin);
check("admin bans player -> 200 with removal count", r.status === 200 && typeof r.body.removedFromMatches === "number", JSON.stringify(r));
r = await req("POST", "/auth/login", { username: u, password: "NewPassw0rd!2" });
check("banned player login -> 403", r.status === 403, JSON.stringify(r));
r = await req("POST", "/admin/ban", { username: "org_mena", start: "2026-01-01", end: "2027-01-01" }, admin);
check("banning a non-player -> 400", r.status === 400);

// organizer: registration decision (needs a pending registration; the runner sets one up)
const orgMena = await login("org_mena", "Password123!");
const orgEuro = await login("org_euro", "Password123!");
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgEuro);
check("other organizer decides registration -> 400", r.status === 400, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgMena);
check("owner approves pending registration -> 200", r.status === 200, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgMena);
check("deciding again (no longer pending) -> 400", r.status === 400);
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, userToken);
check("player deciding registration -> 401/403", [401, 403].includes(r.status));

// organizer: prizes
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgEuro);
check("other organizer distributes prizes -> 400", r.status === 400);
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgMena);
check("owner distributes prizes -> 200", r.status === 200, JSON.stringify(r));
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgMena);
check("distributing twice -> 400", r.status === 400);

// core flows: team -> join -> alliance -> tournament -> registration
const signIn = async (name) => {
  await req("POST", "/auth/signup", { username: name, email: `${name}@x.com`, password: "Passw0rd!1" });
  return login(name, "Passw0rd!1");
};
const lead = `lead_${stamp}`, mate = `mate_${stamp}`, team = `Team ${stamp}`;
const leadToken = await signIn(lead), mateToken = await signIn(mate);
const ok = async (name, path, body, token) => {
  const x = await req("POST", path, body, token);
  check(name, x.status === 200, JSON.stringify(x));
  return x.body;
};
const bad = async (name, path, body, token) => check(name, (await req("POST", path, body, token)).status === 400);

await ok("create team", "/player/teams", { team }, leadToken);
await bad("leader cannot create a second team", "/player/teams", { team: team + " 2" }, leadToken);
await ok("request to join", "/player/join-requests", { team }, mateToken);
await bad("non-leader cannot decide", "/leader/join-requests/decision", { player: mate, approve: true }, mateToken);
await ok("leader accepts", "/leader/join-requests/decision", { player: mate, approve: true }, leadToken);
await ok("create alliance", "/leader/alliances", { alliance: `Alliance ${stamp}` }, leadToken);
const base = { startDate: "2999-01-01", endDate: "2999-01-03", stages: 1, country: "Egypt", minimumRank: 1, sponsorId: 1, prizes: [{ type: "Cash", amount: 300 }, { type: "Physical", description: "Headsets" }] };
const tt = await ok("create team tournament", "/organizer/tournaments", { ...base, name: "T", games: ["Valorant"] }, orgMena);
const at = await ok("create alliance tournament", "/organizer/tournaments", { ...base, name: "A", games: ["Valorant", "Dota 2"] }, orgMena);
await bad("tournament without prizes", "/organizer/tournaments", { ...base, name: "N", games: ["Valorant"], prizes: [] }, orgMena);
const quali = { type: "Qualification", description: "Spot in T" };
const subT = { ...base, name: "Q", games: ["Valorant"], startDate: "2998-01-01", endDate: "2998-01-02", prizes: [quali] };
await ok("sub tournament with qualification prize", "/organizer/tournaments", { ...subT, mainTournamentId: tt.tournamentId, minPlacement: 1 }, orgMena);
await bad("qualification without a main tournament", "/organizer/tournaments", subT, orgMena);
await bad("qualification below the qualifying place", "/organizer/tournaments",
  { ...subT, prizes: [{ type: "Cash", amount: 1 }, quali], mainTournamentId: tt.tournamentId, minPlacement: 1 }, orgMena);
await ok("qualification for 1st with cash for 2nd", "/organizer/tournaments",
  { ...subT, prizes: [quali, { type: "Cash", amount: 1 }], mainTournamentId: tt.tournamentId, minPlacement: 1 }, orgMena);
await bad("2nd qualifies but 1st does not", "/organizer/tournaments",
  { ...subT, prizes: [{ type: "Cash", amount: 1 }, quali], mainTournamentId: tt.tournamentId, minPlacement: 2 }, orgMena);
await bad("physical prize with an amount", "/organizer/tournaments",
  { ...base, name: "X", games: ["Valorant"], prizes: [{ type: "Physical", amount: 5, description: "x" }] }, orgMena);
await ok("register team", "/leader/registrations", { tournamentId: tt.tournamentId }, leadToken);
await ok("register alliance", "/leader/registrations", { tournamentId: at.tournamentId }, leadToken);
await ok("approve alliance", "/organizer/registrations/decision", { tournamentId: at.tournamentId, participant: `Alliance ${stamp}`, approve: true }, orgMena);
await bad("register for a past tournament", "/leader/registrations", { tournamentId: 1 }, leadToken);

// guards on already-seeded results
const playerToken = await login("Ahmed_Nasr", "Password123!");
await bad("result cannot be recorded twice", "/organizer/match-results", { matchId: 1, winner: "Cairo Phantoms" }, orgMena);
await bad("leader outside the match cannot dispute", "/leader/disputes", { matchId: 1, description: "x" }, leadToken);

// rosters and matches, using two fresh 3-player teams in an online Rocket League tournament
const other = `other_${stamp}`, team2 = `Rivals ${stamp}`, alliance = `Alliance ${stamp}`;
const otherToken = await signIn(other);
await ok("second team", "/player/teams", { team: team2 }, otherToken);
await ok("request alliance", "/leader/alliance-requests", { alliance }, otherToken);
await bad("requester cannot approve itself", "/leader/alliance-requests/decision", { team: team2, approve: true }, otherToken);
await ok("alliance leader approves", "/leader/alliance-requests/decision", { team: team2, approve: true }, leadToken);
await bad("founding team cannot be removed", "/leader/alliance-teams/remove", { team }, leadToken);
await ok("team leaves alliance", "/leader/alliance-teams/remove", { team: team2 }, otherToken);

const sides = [[lead, leadToken, [mate]], [other, otherToken, []]];
for (const [i, side] of sides.entries()) {
  const [captain, token, mates] = side;
  const teamName = i === 0 ? team : team2;
  while (mates.length < 2) {
    const name = `p${i}${mates.length}_${stamp}`;
    const t = await signIn(name);
    await req("POST", "/player/join-requests", { team: teamName }, t);
    await req("POST", "/leader/join-requests/decision", { player: name, approve: true }, token);
    mates.push(name);
  }
  side.push([captain, ...mates]);
}
const rl = await ok("rocket league tournament", "/organizer/tournaments", { ...base, name: "RL", games: ["Rocket League"] }, orgMena);
for (const [i, [, token]] of sides.entries()) {
  await ok("register side " + i, "/leader/registrations", { tournamentId: rl.tournamentId }, token);
  await ok("approve side " + i, "/organizer/registrations/decision",
    { tournamentId: rl.tournamentId, participant: i === 0 ? team : team2, approve: true }, orgMena);
}
// seeded ids: venue 6 is online, referee 6 is a Rocket League referee
const game = { tournamentId: rl.tournamentId, name: "Final", time: "2999-01-02T12:00:00", round: 1, venueId: 6, refereeId: 6, game: "Rocket League", team1: team, team2 };
await bad("schedule with unregistered team", "/organizer/matches", { ...game, team2: "Cairo Phantoms" }, orgMena);
const match = await ok("schedule match", "/organizer/matches", game, orgMena);
await bad("lineup of wrong size", "/leader/lineups", { matchId: match.matchId, players: [lead] }, leadToken);
await bad("lineup with outsider", "/leader/lineups", { matchId: match.matchId, players: [lead, mate, other] }, leadToken);
for (const [i, [, token, , lineup]] of sides.entries()) {
  await ok("set lineup " + i, "/leader/lineups", { matchId: match.matchId, players: lineup }, token);
}
await ok("replace lineup", "/leader/lineups", { matchId: match.matchId, players: sides[0][3] }, leadToken);
await ok("record result", "/organizer/match-results", { matchId: match.matchId, winner: team }, orgMena);
await ok("loser disputes", "/leader/disputes", { matchId: match.matchId, description: "desync" }, otherToken);
await ok("hand over leadership after a dispute", "/leader/transfer", { player: sides[1][3][1] }, otherToken);
await ok("old leader can now leave", "/player/team/leave", {}, otherToken);
await ok("overturn result", "/organizer/disputes/decision", { matchId: match.matchId, leader: sides[1][3][1], uphold: true }, orgMena);
await ok("leader removes a member", "/leader/members/remove", { player: mate }, leadToken);
await bad("leader cannot just leave", "/player/team/leave", {}, leadToken);

console.log(failed ? `\n${failed} FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
