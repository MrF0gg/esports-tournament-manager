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
r = await req("POST", "/auth/change-password", { newPassword: "NewPassw0rd!2" }, userToken);
check("change password without current -> 400", r.status === 400 && /currentPassword is required/.test(r.body.error), JSON.stringify(r));
r = await req("POST", "/auth/change-password", { currentPassword: "Passw0rd!1", newPassword: "NewPassw0rd!2" }, userToken);
check("change password ok -> 200 with a new token", r.status === 200 && r.body.token, JSON.stringify(r));
check("old token ends after a password change", (await req("GET", "/me", null, userToken)).status === 401);
check("new token works", (await req("GET", "/me", null, r.body.token)).status === 200);
check("old password no longer works", (await req("POST", "/auth/login", { username: u, password: "Passw0rd!1" })).status === 401);
r = await req("POST", "/auth/login", { username: u, password: "NewPassw0rd!2" });
check("new password works", r.status === 200);
const userToken2 = r.body.token;
r = await req("POST", "/auth/signup", { username: u.toUpperCase(), email: `up_${u}@example.com`, password: "Passw0rd!1" });
check("username differing only in case -> 409", r.status === 409, JSON.stringify(r));
r = await req("POST", "/auth/signup", { username: "e" + stamp, email: `${u}@EXAMPLE.com`, password: "Passw0rd!1" });
check("email differing only in case -> 409", r.status === 409, JSON.stringify(r));
r = await req("POST", "/auth/signup", { username: "pp" + stamp, email: `pp${stamp}@x.com`, password: "Passw0rd!1", organizationName: "Org" });
check("player with organizationName -> 400", r.status === 400, JSON.stringify(r));
r = await fetch(API + "/me", { headers: { Authorization: "bearer " + userToken2 } });
check("bearer scheme is case-insensitive", r.status === 200);
r = await fetch(API + "/me", { headers: { Authorization: userToken2 } });
check("token without Bearer -> 401", r.status === 401);

// role protection
r = await req("POST", "/admin/ban", { username: u, start: "2026-01-01", end: "2027-01-01" }, userToken2);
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
r = await req("POST", "/admin/admins", { username: `admin2_${stamp}`, email: `admin2_${stamp}@x.com`, password: "AdminPass!3" }, userToken2);
check("player creating admin -> 403", r.status === 403);

// ban
r = await req("POST", "/admin/ban", { username: u, start: "2026-01-01T00:00:00Z", end: "2999-01-01T00:00:00Z" }, admin);
check("admin bans player -> 200 with removal count", r.status === 200 && typeof r.body.removedFromMatches === "number", JSON.stringify(r));
r = await req("POST", "/auth/login", { username: u, password: "NewPassw0rd!2" });
check("banned player login -> 403", r.status === 403, JSON.stringify(r));
r = await req("POST", "/admin/ban", { username: "org_mena", start: "2026-01-01", end: "2027-01-01" }, admin);
check("banning a non-player -> 409", r.status === 409, JSON.stringify(r));

// organizer: registration decision (needs a pending registration; the runner sets one up)
const orgMena = await login("org_mena", "Password123!");
const orgEuro = await login("org_euro", "Password123!");
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgEuro);
check("other organizer decides registration -> 403", r.status === 403, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgMena);
check("owner approves pending registration -> 200", r.status === 200, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgMena);
check("deciding again (no longer pending) -> 409", r.status === 409, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, userToken2);
check("player deciding registration -> 401/403", [401, 403].includes(r.status));

// organizer: prizes
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgEuro);
check("other organizer distributes prizes -> 403", r.status === 403, JSON.stringify(r));
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgMena);
check("owner distributes prizes -> 200", r.status === 200, JSON.stringify(r));
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgMena);
check("distributing twice -> 409", r.status === 409, JSON.stringify(r));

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
// rejected requests: 409 for a broken business rule unless another status is given
const bad = async (name, path, body, token, status = 409) => {
  const x = await req("POST", path, body, token);
  check(name, x.status === status, JSON.stringify(x));
};

await ok("create team", "/player/teams", { team }, leadToken);
await bad("leader cannot create a second team", "/player/teams", { team: team + " 2" }, leadToken);
await ok("request to join", "/player/join-requests", { team }, mateToken);
await bad("non-leader cannot decide", "/leader/join-requests/decision", { player: mate, approve: true }, mateToken);
await ok("leader accepts", "/leader/join-requests/decision", { player: mate, approve: true }, leadToken);
await ok("create alliance", "/leader/alliances", { alliance: `Alliance ${stamp}` }, leadToken);
const base = { startDate: "2999-01-01", endDate: "2999-01-03", stages: 1, country: "Egypt", minimumRank: 1, sponsorId: 1, prizes: [{ type: "Cash", amount: 300 }, { type: "Physical", description: "Headsets" }] };
const tt = await ok("create team tournament", "/organizer/tournaments", { ...base, name: "T", games: ["Valorant"] }, orgMena);
const at = await ok("create alliance tournament", "/organizer/tournaments", { ...base, name: "A", games: ["Valorant", "Dota 2", "Counter-Strike 2"] }, orgMena);
await bad("tournament without prizes", "/organizer/tournaments", { ...base, name: "N", games: ["Valorant"], prizes: [] }, orgMena, 400);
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
  { ...base, name: "X", games: ["Valorant"], prizes: [{ type: "Physical", amount: 5, description: "x" }] }, orgMena, 400);
await ok("register team", "/leader/registrations", { tournamentId: tt.tournamentId }, leadToken);
await ok("register alliance", "/leader/registrations", { tournamentId: at.tournamentId }, leadToken);
await ok("approve alliance", "/organizer/registrations/decision", { tournamentId: at.tournamentId, participant: `Alliance ${stamp}`, approve: true }, orgMena);
await bad("register for a past tournament", "/leader/registrations", { tournamentId: 1 }, leadToken);

// guards on already-seeded results
const playerToken = await login("Ahmed_Nasr", "Password123!");
await bad("result cannot be recorded twice", "/organizer/match-results", { matchId: 1, winner: "Cairo Phantoms" }, orgMena);
await bad("leader outside the match cannot dispute", "/leader/disputes", { matchId: 1, description: "x" }, leadToken, 403);

// rosters and matches, using two fresh 3-player teams in an online Rocket League tournament
const other = `other_${stamp}`, team2 = `Rivals ${stamp}`, alliance = `Alliance ${stamp}`;
const otherToken = await signIn(other);
await ok("second team", "/player/teams", { team: team2 }, otherToken);
await ok("request alliance", "/leader/alliance-requests", { alliance }, otherToken);
await bad("requester cannot approve itself", "/leader/alliance-requests/decision", { team: team2, approve: true }, otherToken);
await ok("alliance leader approves", "/leader/alliance-requests/decision", { team: team2, approve: true }, leadToken);
await bad("founding team cannot be removed", "/leader/alliance-teams/remove", { team }, leadToken, 403);
await bad("cannot leave an alliance that is in a tournament", "/leader/alliance-teams/remove", { team: team2 }, otherToken);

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
await bad("result of an unplayed match", "/organizer/match-results", { matchId: match.matchId, winner: team }, orgMena);
await ok("hand over leadership", "/leader/transfer", { player: sides[1][3][1] }, otherToken);
await bad("cannot leave while the team is in a tournament", "/player/team/leave", {}, otherToken);
// seeded match 29 has been played (Sphinx Esports vs Red Sea Raiders) but has no result yet
const loser = await login("Laila_Farouk", "Password123!");
await ok("record result", "/organizer/match-results", { matchId: 29, winner: "Sphinx Esports" }, orgMena);
await ok("loser disputes", "/leader/disputes", { matchId: 29, description: "desync" }, loser);
await ok("overturn result", "/organizer/disputes/decision", { matchId: 29, leader: "Laila_Farouk", uphold: true }, orgMena);
await bad("standings with unplayed matches", "/organizer/standings", { tournamentId: rl.tournamentId }, orgMena);
await bad("standings are final after prizes", "/organizer/standings", { tournamentId: 1 }, orgMena);
// brackets, lineup alerts and admin management
await ok("approve own team", "/organizer/registrations/decision", { tournamentId: tt.tournamentId, participant: team, approve: true }, orgMena);
await ok("second team registers", "/leader/registrations", { tournamentId: tt.tournamentId }, await login(sides[1][3][1], "Passw0rd!1"));
await ok("approve second team", "/organizer/registrations/decision", { tournamentId: tt.tournamentId, participant: team2, approve: true }, orgMena);
await ok("generate bracket", "/organizer/brackets", { tournamentId: tt.tournamentId, start: "2999-01-01T10:00:00" }, orgMena);
await bad("bracket needs two participants", "/organizer/brackets", { tournamentId: at.tournamentId, start: "2999-01-01T20:00:00" }, orgMena);
const short = await req("GET", "/leader/short-lineups", null, leadToken);
check("leader sees short lineups", short.status === 200 && Array.isArray(short.body), JSON.stringify(short));
r = await req("POST", "/admin/venues", { venue_name: "V" + stamp, country: "Egypt", city: "Cairo", street: "S" }, admin);
check("admin adds venue -> 201", r.status === 201, JSON.stringify(r));
const venues = (await req("GET", "/admin/venues", null, admin)).body;
const vid = venues.find((v) => v.venue_name === "V" + stamp).venue_id;
check("admin edits venue", (await req("PUT", "/admin/venues/" + vid, { city: "Giza" }, admin)).body.city === "Giza");
check("admin removes venue", (await req("DELETE", "/admin/venues/" + vid, null, admin)).status === 200);
check("venue in use is kept", (await req("DELETE", "/admin/venues/1", null, admin)).status === 409);
check("player cannot manage venues", (await req("GET", "/admin/venues", null, leadToken)).status === 403);
check("admin lists users", (await req("GET", "/admin/users?_end=500", null, admin)).body.length > 100);
check("admin deletes a new account", (await req("DELETE", "/admin/users/o" + stamp, null, admin)).status === 200);
await bad("cannot remove a member during a tournament", "/leader/members/remove", { player: mate }, leadToken);
const idle = `idle_${stamp}`, idleToken = await signIn(idle), guest = `guest_${stamp}`, guestToken = await signIn(guest);
await ok("team without tournaments", "/player/teams", { team: "Idle " + stamp }, idleToken);
await req("POST", "/player/join-requests", { team: "Idle " + stamp }, guestToken);
await req("POST", "/leader/join-requests/decision", { player: guest, approve: true }, idleToken);
await ok("member of an idle team can leave", "/player/team/leave", {}, guestToken);
await bad("leader cannot just leave", "/player/team/leave", {}, leadToken);

// foundation: errors, validation, lists, sessions
const raw = async (path, options = {}) => {
  const res = await fetch(API + path, options);
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => ({})) };
};
const auth = { headers: { Authorization: `Bearer ${admin}` } };
r = await raw("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{bad" });
check("invalid JSON -> 400", r.status === 400, JSON.stringify(r.body));
check("unknown route -> 404", (await raw("/nope")).status === 404);
r = await req("POST", "/organizer/matches", { tournamentId: "abc" }, orgMena);
check("validation lists the bad fields", r.status === 400 && /tournamentId must/.test(r.body.error) && /team1 is required/.test(r.body.error), JSON.stringify(r));
r = await req("POST", "/admin/admins", { username: `weak_${stamp}`, email: `weak_${stamp}@x.com`, password: "short" }, admin);
check("weak admin password -> 400", r.status === 400);
r = await raw("/tournaments?_start=0&_end=3&_sort=tournamentName&_order=desc");
check("tournaments are paginated and named", r.status === 200 && r.body.length === 3 && Number(r.headers.get("x-total-count")) > 3 &&
  r.body[0].sponsorName && r.body[0].organizerName, JSON.stringify(r.body));
check("dates stay plain dates", /^\d{4}-\d{2}-\d{2}$/.test(r.body[0]?.startDate), r.body[0]?.startDate);
r = await raw("/tournaments?tournamentName_like=" + encodeURIComponent("%"));
check("wildcards are matched literally", r.status === 200 && r.body.length === 0, JSON.stringify(r.body));
check("unknown sort column -> 400", (await raw("/tournaments?_sort=password")).status === 400);
r = await raw("/admin/users?role=admin", auth);
check("users filter by role, no password hashes", r.status === 200 && r.body.length >= 1 && r.body.every((x) => x.role === "admin" && !("password" in x)));
check("missing resource -> 404", (await raw("/admin/venues/999999", auth)).status === 404);
check("non-numeric id -> 400", (await raw("/admin/venues/abc", auth)).status === 400);
check("unknown report -> 404", (await raw("/reports/toString", auth)).status === 404);
r = await raw("/health", { headers: { Origin: "http://evil.example" } });
check("CORS only allows the frontend", r.headers.get("access-control-allow-origin") !== "http://evil.example" && r.headers.get("access-control-allow-origin") !== "*");
// a token issued before a ban or deletion stops working at once
const gone = `gone_${stamp}`, goneToken = await signIn(gone);
await req("POST", "/admin/ban", { username: gone, start: "2026-01-01", end: "2999-01-01" }, admin);
r = await req("POST", "/player/team/leave", {}, goneToken);
check("banned player's token -> 403", r.status === 403 && /banned/.test(r.body.error), JSON.stringify(r));
const temp = `temp_${stamp}`;
await req("POST", "/auth/signup", { username: temp, email: `${temp}@x.com`, password: "Passw0rd!1", role: "organizer", organizationName: "Temp" });
const tempToken = await login(temp, "Passw0rd!1");
await req("DELETE", "/admin/users/" + temp, null, admin);
check("deleted account's token -> 401", (await req("POST", "/organizer/standings", { tournamentId: 1 }, tempToken)).status === 401);
const guesses = [];
for (let i = 0; i < 6; i++) guesses.push((await req("POST", "/auth/login", { username: "guess" + stamp, password: "wrong" })).status);
check("sixth wrong login -> 429", guesses.join() === "401,401,401,401,401,429", guesses.join());

// profile
r = await req("GET", "/me");
check("profile without token -> 401", r.status === 401);
r = await req("GET", "/me", null, leadToken);
check("team and alliance leader profile", r.status === 200 && r.body.role === "player" && r.body.team?.name === team &&
  r.body.isTeamLeader && r.body.isAllianceLeader && r.body.alliance?.name === alliance && r.body.rankName && !("password" in r.body), JSON.stringify(r));
r = await req("GET", "/me", null, mateToken);
check("member profile", r.body.team?.status === "accepted" && !r.body.isTeamLeader && !r.body.isAllianceLeader, JSON.stringify(r));
r = await req("GET", "/me", null, guestToken);
check("player without a team", r.status === 200 && r.body.team === null && r.body.alliance === null, JSON.stringify(r));
r = await req("GET", "/me", null, orgMena);
check("organizer profile", r.body.organizationName && !("points" in r.body), JSON.stringify(r));
r = await req("GET", "/me", null, admin);
check("admin profile", r.body.role === "admin" && r.body.appointedDate, JSON.stringify(r));
r = await req("PUT", "/me", { email: `NEW_${stamp}@X.com` }, guestToken);
check("change own email (stored in lower case)", r.status === 200 && r.body.email === `new_${stamp}@x.com`, JSON.stringify(r));
r = await req("PATCH", "/me", { email: `new_${stamp}@x.com` }, mateToken);
check("email already taken -> 409", r.status === 409, JSON.stringify(r));
check("bad email -> 400", (await req("PUT", "/me", { email: "nope" }, guestToken)).status === 400);
check("nothing to change -> 400", (await req("PUT", "/me", { username: "hack" }, guestToken)).status === 400);
check("player cannot set organization name -> 400", (await req("PUT", "/me", { organizationName: "X" }, guestToken)).status === 400);
const before = (await req("GET", "/me", null, orgEuro)).body.organizationName;
r = await req("PUT", "/me", { organizationName: "Renamed Org" }, orgEuro);
check("organizer renames organization", r.body.organizationName === "Renamed Org", JSON.stringify(r));
await req("PUT", "/me", { organizationName: before }, orgEuro);

// ---------- public reading (no token) ----------
const get = (path) => raw(path);
const noSecrets = (x) => !/"(email|password)"/.test(JSON.stringify(x));
for (const path of ["/games", "/venues", "/sponsors", "/referees", "/ranks", "/teams", "/alliances", "/matches",
  "/leaderboards/players", "/leaderboards/teams", "/leaderboards/alliances"]) {
  r = await get(path);
  check(`GET ${path} lists rows without emails or passwords`, r.status === 200 && r.body.length > 0 && noSecrets(r.body), JSON.stringify(r).slice(0, 200));
}
check("ten ranks", (await get("/ranks")).body.length === 10);
r = await get("/leaderboards/players?_end=5");
check("leaderboard is ordered by position", r.body.length === 5 && r.body[0].position === 1 &&
  r.body.every((x, i, all) => !i || all[i - 1].points >= x.points), JSON.stringify(r.body));

r = await get("/tournaments?status=finished");
check("tournament status filter", r.body.length > 0 && r.body.every((t) => t.status === "finished"));
r = await get("/tournaments/1");
check("tournament details", r.status === 200 && r.body.tournamentName && r.body.prizes.length > 0 && Array.isArray(r.body.qualifiers), JSON.stringify(r.body));
r = await get("/tournaments/" + tt.tournamentId);
check("details list the qualifying sub tournaments", r.body.qualifiers.length === 2, JSON.stringify(r.body));
check("sub tournament names its main one", (await get("/tournaments/" + r.body.qualifiers[0].tournamentId)).body.qualifiesFor.tournamentId === tt.tournamentId);
r = await get("/tournaments/1/participants");
check("participants have names and statuses", r.body.length > 1 && r.body.every((p) => p.name && p.status), JSON.stringify(r.body));
check("alliance tournament participants", (await get(`/tournaments/${at.tournamentId}/participants`)).body[0]?.name === alliance);
r = await get("/tournaments/1/bracket");
check("bracket is grouped by round", r.body.rounds.length > 1 && r.body.rounds.every((g, i) => g.round === i + 1 && g.matches.every((m) => m.round === g.round)), JSON.stringify(r.body).slice(0, 200));
r = await get("/tournaments/1/standings");
check("standings are ordered, with the winner's prize", r.body[0]?.placement === 1 && r.body[0].prize && r.body[0].name, JSON.stringify(r.body));
check("unplayed tournament has empty standings", (await get(`/tournaments/${rl.tournamentId}/standings`)).body.length === 0);
check("unknown tournament -> 404", (await get("/tournaments/999999/bracket")).status === 404);
check("bad tournament id -> 400", (await get("/tournaments/abc")).status === 400);

r = await get("/matches?tournamentId=1&_sort=scheduledTime&_order=desc");
check("matches of one tournament", r.body.length > 0 && r.body.every((m) => m.tournamentId === 1 && m.team1 && m.venueName), JSON.stringify(r.body).slice(0, 200));
r = await get("/matches?team=" + encodeURIComponent("Sphinx Esports") + "&status=played&_end=3");
check("matches by team and status, with total", r.body.length > 0 && Number(r.headers.get("x-total-count")) >= r.body.length &&
  r.body.every((m) => [m.team1, m.team2].includes("Sphinx Esports") && m.status === "played"));
r = await get("/matches?player=" + sides[0][3][0]);
check("matches by player", r.body.length > 0 && r.body.some((m) => m.id === match.matchId), JSON.stringify(r.body));
r = await get("/matches?from=2999-01-01&to=2999-01-02");
check("matches by date range", r.body.length > 0 && r.body.every((m) => m.date >= "2999-01-01" && m.date <= "2999-01-02" && m.status === "upcoming"));
check("bad date filter -> 400", (await get("/matches?from=soon")).status === 400);
r = await get("/matches/" + match.matchId);
check("match details with both lineups", r.body.lineups?.length === 2 && r.body.lineups.every((l) => l.players.length === 3) && r.body.refereeName, JSON.stringify(r.body));
check("unknown match -> 404", (await get("/matches/999999")).status === 404);

r = await get("/teams/" + encodeURIComponent(team));
check("team roster, leader first", r.body.roster?.length === 3 && r.body.roster[0].isLeader && r.body.numberOfPlayers === 3 && r.body.allianceName === alliance, JSON.stringify(r.body));
r = await get("/teams/" + encodeURIComponent("Sphinx Esports") + "/history");
check("team history totals add up", r.body.tournaments.length > 0 && r.body.matchesPlayed >= r.body.matchesWon + r.body.matchesLost && r.body.matchesWon > 0, JSON.stringify(r.body).slice(0, 200));
r = await get("/alliances/" + encodeURIComponent(alliance));
check("alliance with its teams", r.body.teams?.length === 2 && r.body.numberOfTeams === 2 && r.body.leader === lead, JSON.stringify(r.body));
r = await get(`/alliances/${encodeURIComponent(alliance)}/history`);
check("alliance history", r.body.tournaments?.[0]?.tournamentId === at.tournamentId, JSON.stringify(r.body));
r = await get("/players/" + mate);
check("public player profile", r.body.team === team && !r.body.isTeamLeader && r.body.rankName && noSecrets(r.body), JSON.stringify(r.body));
check("admins are not players -> 404", (await get("/players/admin")).status === 404);
check("unknown team -> 404", (await get("/teams/nobody")).status === 404);
check("unknown alliance -> 404", (await get("/alliances/nobody/history")).status === 404);

console.log(failed ? `\n${failed} FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
