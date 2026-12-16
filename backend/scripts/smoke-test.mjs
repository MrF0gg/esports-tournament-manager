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
const admin = await login("admin", "Password123!");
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

// organizer: registration decision. The runner leaves a pending registration in started tournament 1;
// the API rejects such registrations when it starts.
const orgMena = await login("org_mena", "Password123!");
const orgEuro = await login("org_euro", "Password123!");
r = await req("GET", "/tournaments/1/participants");
check("pending registration of a started tournament was rejected",
  r.body.find((x) => x.name === "Cairo Phantoms")?.status === "rejected", JSON.stringify(r.body));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgEuro);
check("other organizer decides registration -> 403", r.status === 403, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: true }, orgMena);
check("approving after the start -> 409", r.status === 409 && /started/.test(r.body.error), JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, participant: "Cairo Phantoms", approve: false }, orgMena);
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
await bad("only one join request at a time", "/player/join-requests", { team: "Cairo Phantoms" }, mateToken);
check("the first request stays", (await req("GET", "/player/team", null, mateToken)).body.team?.name === team);
await bad("non-leader cannot decide", "/leader/join-requests/decision", { player: mate, approve: true }, mateToken);
await ok("leader accepts", "/leader/join-requests/decision", { player: mate, approve: true }, leadToken);
await ok("create alliance", "/leader/alliances", { alliance: `Alliance ${stamp}` }, leadToken);
const base = { startDate: "2999-01-01", endDate: "2999-01-03", stages: 1, country: "Egypt", minimumRank: 1, sponsorId: 1, prizes: [{ type: "Cash", amount: 300 }, { type: "Physical", description: "Headsets" }] };
const tt = await ok("create team tournament", "/organizer/tournaments", { ...base, name: "T", startDate: "2999-04-10", endDate: "2999-04-12", games: ["Fortnite"] }, orgMena);
const at = await ok("create alliance tournament", "/organizer/tournaments", { ...base, startDate: "2999-03-01", endDate: "2999-03-03", name: "A", games: ["Tekken 8", "Street Fighter 6", "Hearthstone"] }, orgMena);
await bad("tournament without prizes", "/organizer/tournaments", { ...base, name: "N", games: ["Fortnite"], prizes: [] }, orgMena, 400);
// a main tournament with 4 places that teams enter only through qualifiers
const mt = await ok("qualifiers-only tournament", "/organizer/tournaments",
  { ...base, name: "M", games: ["Fortnite"], startDate: "2999-02-01", endDate: "2999-02-02", stages: 2, hasPrerequisites: true }, orgMena);
const quali = { type: "Qualification", description: "Spot in M" };
const subT = { ...base, name: "Q", games: ["Fortnite"], startDate: "2998-01-01", endDate: "2998-01-02", prizes: [quali] };
await ok("sub tournament with qualification prize", "/organizer/tournaments", { ...subT, mainTournamentId: mt.tournamentId, minPlacement: 1 }, orgMena);
await bad("qualification without a main tournament", "/organizer/tournaments", subT, orgMena);
await bad("a tournament open to registration takes no qualifiers", "/organizer/tournaments",
  { ...subT, mainTournamentId: tt.tournamentId, minPlacement: 1 }, orgMena);
await bad("qualification below the qualifying place", "/organizer/tournaments",
  { ...subT, prizes: [{ type: "Cash", amount: 1 }, quali], mainTournamentId: mt.tournamentId, minPlacement: 1 }, orgMena);
await ok("qualification for 1st with cash for 2nd", "/organizer/tournaments",
  { ...subT, prizes: [quali, { type: "Cash", amount: 1 }], mainTournamentId: mt.tournamentId, minPlacement: 1 }, orgMena);
await bad("2nd qualifies but 1st does not", "/organizer/tournaments",
  { ...subT, prizes: [{ type: "Cash", amount: 1 }, quali], mainTournamentId: mt.tournamentId, minPlacement: 2 }, orgMena);
// 2 of the 4 places are taken by qualifiers: 3 more would not fit, 2 do
r = await req("POST", "/organizer/tournaments", { ...subT, stages: 2, prizes: [quali, quali, quali], mainTournamentId: mt.tournamentId, minPlacement: 3 }, orgMena);
check("qualifiers cannot send more teams than the places left", r.status === 409 && /at most 2/.test(r.body.error), JSON.stringify(r));
await ok("qualifier filling the last places", "/organizer/tournaments",
  { ...subT, prizes: [quali, quali], mainTournamentId: mt.tournamentId, minPlacement: 2 }, orgMena);
await bad("no places left for another qualifier", "/organizer/tournaments", { ...subT, mainTournamentId: mt.tournamentId, minPlacement: 1 }, orgMena);
r = await req("GET", `/tournaments/${mt.tournamentId}`);
check("main tournament shows its qualifier places", r.body.hasPrerequisites === true && r.body.places === 4 && r.body.qualifierPlaces === 4, JSON.stringify(r.body).slice(0, 400));
await bad("no direct registration for a qualifiers-only tournament", "/leader/registrations", { tournamentId: mt.tournamentId }, leadToken);
r = await req("GET", "/tournaments?status=upcoming&hasPrerequisites=false&_end=500");
check("registration list leaves out qualifiers-only tournaments", r.body.every((t) => !t.hasPrerequisites) && !r.body.some((t) => t.id === mt.tournamentId));
await bad("physical prize with an amount", "/organizer/tournaments",
  { ...base, name: "X", games: ["Fortnite"], prizes: [{ type: "Physical", amount: 5, description: "x" }] }, orgMena, 400);
await ok("register team", "/leader/registrations", { tournamentId: tt.tournamentId }, leadToken);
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
await bad("only one alliance request at a time", "/leader/alliance-requests", { alliance: "Desert Coalition" }, otherToken);
await bad("requester cannot approve itself", "/leader/alliance-requests/decision", { team: team2, approve: true }, otherToken);
await ok("alliance leader approves", "/leader/alliance-requests/decision", { team: team2, approve: true }, leadToken);
// an alliance needs a different team for each game, so it registers once it has three teams
const third = `third_${stamp}`, thirdToken = await signIn(third);
await ok("third team", "/player/teams", { team: "Third " + stamp }, thirdToken);
await ok("third team asks to join the alliance", "/leader/alliance-requests", { alliance }, thirdToken);
await ok("alliance leader approves the third team", "/leader/alliance-requests/decision", { team: "Third " + stamp, approve: true }, leadToken);
await ok("register alliance", "/leader/registrations", { tournamentId: at.tournamentId }, leadToken);
await ok("approve alliance", "/organizer/registrations/decision", { tournamentId: at.tournamentId, participant: `Alliance ${stamp}`, approve: true }, orgMena);
await bad("leading team cannot leave", "/leader/alliance-teams/remove", { team }, leadToken);
await bad("only the alliance leader hands over the lead", "/leader/alliance-lead", { team: team2 }, otherToken, 403);
await bad("lead cannot go to the current leading team", "/leader/alliance-lead", { team }, leadToken);
await bad("lead cannot go to an outside team", "/leader/alliance-lead", { team: "nobody" }, leadToken);
await ok("hand over the alliance lead", "/leader/alliance-lead", { team: team2 }, leadToken);
await bad("old leader lost the alliance lead", "/leader/alliance-lead", { team: team2 }, leadToken, 403);
await bad("new leading team cannot leave", "/leader/alliance-teams/remove", { team: team2 }, otherToken);
await ok("lead handed back", "/leader/alliance-lead", { team }, otherToken);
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
const waiting = await login("Ahmed_Nasr", "Password123!");
for (const [i, [, token]] of sides.entries()) {
  await ok("register side " + i, "/leader/registrations", { tournamentId: rl.tournamentId }, token);
  // a third team asks while a place is still free
  if (i === 0) await ok("third team registers", "/leader/registrations", { tournamentId: rl.tournamentId }, waiting);
  await ok("approve side " + i, "/organizer/registrations/decision",
    { tournamentId: rl.tournamentId, participant: i === 0 ? team : team2, approve: true }, orgMena);
}
// a full tournament is not drawn before its start date: it waits for the start date or "start now"
check("filling the last place before the start date does not draw",
  (await req("GET", `/matches?tournamentId=${rl.tournamentId}`)).body.length === 0 &&
  (await req("GET", `/tournaments/${rl.tournamentId}`)).body.status === "upcoming");
await ok("organizer starts the full tournament now", "/organizer/start-tournament", { tournamentId: rl.tournamentId }, orgMena);
r = await req("GET", `/tournaments/${rl.tournamentId}/participants`);
check("the draw rejects the registration still waiting",
  r.body.length === 3 && r.body.filter((x) => x.status === "rejected").length === 1, JSON.stringify(r.body));
const drawn = (await req("GET", `/matches?tournamentId=${rl.tournamentId}`)).body;
check("starting the full tournament draws the match", drawn.length === 1 && drawn[0].round === 1 && drawn[0].scheduledTime.startsWith("2999-01-01") &&
  drawn[0].venueName && drawn[0].refereeName, JSON.stringify(drawn));
const match = { matchId: drawn[0]?.id };
await bad("a full tournament takes no more registrations", "/leader/registrations", { tournamentId: rl.tournamentId }, await login("Laila_Farouk", "Password123!"));
await bad("lineup of wrong size", "/leader/lineups", { matchId: match.matchId, players: [lead] }, leadToken);
await bad("lineup with outsider", "/leader/lineups", { matchId: match.matchId, players: [lead, mate, other] }, leadToken);
for (const [i, [, token, , lineup]] of sides.entries()) {
  await ok("set lineup " + i, "/leader/lineups", { matchId: match.matchId, players: lineup }, token);
}
r = await req("POST", "/admin/ban", { username: sides[0][3][1], start: "2998-01-01T00:00:00Z", end: "2998-02-01T00:00:00Z" }, admin);
check("a ban that ends before the match keeps the lineup", r.status === 200 && r.body.removedFromMatches === 0, JSON.stringify(r));
r = await req("POST", "/admin/ban", { username: sides[0][3][1], start: "2999-01-01T11:30:00Z", end: "2999-01-01T13:00:00Z" }, admin);
check("a ban during the match removes the player", r.status === 200 && r.body.removedFromMatches === 1, JSON.stringify(r));
for (const start of ["2998-01-01T00:00:00Z", "2999-01-01T11:30:00Z"]) await req("DELETE", `/admin/bans/${sides[0][3][1]}/${encodeURIComponent(start)}`, null, admin);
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
check("full team tournament waits for its start date", (await req("GET", `/matches?tournamentId=${tt.tournamentId}`)).body.length === 0);
await ok("start the full team tournament now", "/organizer/start-tournament", { tournamentId: tt.tournamentId }, orgMena);
r = await req("GET", `/matches?tournamentId=${tt.tournamentId}`);
check("full team tournament has its match", r.body.length === 1, JSON.stringify(r));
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
check("admin cannot delete accounts", (await req("DELETE", "/admin/users/o" + stamp, null, admin)).status === 404);
check("admin cannot change a user's email", (await req("PUT", "/admin/users/o" + stamp, { email: `x${stamp}@x.com` }, admin)).status === 403);
check("admin cannot change their own email", (await req("PUT", "/me", { email: `a${stamp}@x.com` }, admin)).status === 403);
check("admin cannot rename themselves", (await req("PUT", "/me", { username: `a${stamp}` }, admin)).status === 403);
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
r = await req("POST", "/organizer/match-results", { matchId: "abc" }, orgMena);
check("validation lists the bad fields", r.status === 400 && /matchId must/.test(r.body.error) && /winner is required/.test(r.body.error), JSON.stringify(r));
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
check("admin resets a password", (await req("PUT", "/admin/users/" + temp, { password: "Passw0rd!2" }, admin)).status === 200);
check("token from before a password reset -> 401", (await req("POST", "/organizer/standings", { tournamentId: 1 }, tempToken)).status === 401);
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
check("nothing to change -> 400", (await req("PUT", "/me", { username: guest }, guestToken)).status === 400);
// username changes: a new token comes back, the old one stops working; renaming back restores the account
check("username taken (in any letter case) -> 409", (await req("PUT", "/me", { username: idle.toUpperCase() }, guestToken)).status === 409);
check("bad username -> 400", (await req("PUT", "/me", { username: "a b" }, guestToken)).status === 400);
r = await req("PUT", "/me", { username: `${guest}_r` }, guestToken);
check("change own username, with a new token", r.status === 200 && r.body.username === `${guest}_r` && !!r.body.token, JSON.stringify(r));
check("the old token no longer works after a rename", (await req("GET", "/me", null, guestToken)).status === 401);
r = await req("PUT", "/me", { username: guest }, r.body.token);
check("rename back", r.status === 200 && r.body.username === guest, JSON.stringify(r));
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

r = await get("/tournaments?status=completed");
check("tournament status filter", r.body.length > 0 && r.body.every((t) => t.status === "completed"));
r = await get("/tournaments/1");
check("tournament details", r.status === 200 && r.body.tournamentName && r.body.prizes.length > 0 && Array.isArray(r.body.qualifiers), JSON.stringify(r.body));
r = await get("/tournaments/" + mt.tournamentId);
check("details list the qualifying sub tournaments", r.body.qualifiers.length === 3, JSON.stringify(r.body));
check("sub tournament names its main one", (await get("/tournaments/" + r.body.qualifiers[0].tournamentId)).body.qualifiesFor.tournamentId === mt.tournamentId);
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
check("alliance with its teams", r.body.teams?.length === 3 && r.body.numberOfTeams === 3 && r.body.leader === lead, JSON.stringify(r.body));
r = await get(`/alliances/${encodeURIComponent(alliance)}/history`);
check("alliance history", r.body.tournaments?.[0]?.tournamentId === at.tournamentId, JSON.stringify(r.body));
r = await get("/players/" + mate);
check("public player profile", r.body.team === team && !r.body.isTeamLeader && r.body.rankName && noSecrets(r.body), JSON.stringify(r.body));
check("admins are not players -> 404", (await get("/players/admin")).status === 404);
check("unknown team -> 404", (await get("/teams/nobody")).status === 404);
check("unknown alliance -> 404", (await get("/alliances/nobody/history")).status === 404);

// ---------- player ----------
const status = async (name, method, path, token, expected, body) => {
  const x = await req(method, path, body, token);
  check(name, x.status === expected, JSON.stringify(x).slice(0, 300));
  return x.body;
};
const enc = encodeURIComponent;
let body = await status("member sees own team", "GET", "/player/team", mateToken, 200);
check("own team is accepted", body.team?.name === team && body.team.status === "accepted" && body.team.leader === lead, JSON.stringify(body));
body = await status("player without a team", "GET", "/player/team", guestToken, 200);
check("team is null", body.team === null, JSON.stringify(body));
body = await status("own matches", "GET", "/player/matches", leadToken, 200);
check("own matches include the lineup flag", body.some((m) => m.id === match.matchId && m.inLineup), JSON.stringify(body).slice(0, 200));
body = await status("stats of a seeded player", "GET", "/player/stats", await login("Ahmed_Nasr", "Password123!"), 200);
check("stats have matches", body.matchesPlayed > 0 && body.rankName, JSON.stringify(body));
body = await status("stats before any finished match", "GET", "/player/stats", guestToken, 200);
check("zero stats", body.matchesPlayed === 0 && body.winRatePct === 0, JSON.stringify(body));
await status("admin is not a player", "GET", "/player/team", admin, 403);

// ---------- team leader ----------
const rookie = `rookie_${stamp}`, rookieToken = await signIn(rookie);
await req("POST", "/player/join-requests", { team: "Idle " + stamp }, rookieToken);
body = await status("leader sees join requests", "GET", "/leader/join-requests", idleToken, 200);
check("request listed", body.length === 1 && body[0].username === rookie, JSON.stringify(body));
check("other leader does not see it", (await req("GET", "/leader/join-requests", null, leadToken)).body.every((x) => x.username !== rookie));
await status("member has no join requests", "GET", "/leader/join-requests", mateToken, 403);
body = await status("leader registrations", "GET", "/leader/registrations", leadToken, 200);
check("team and alliance registrations", body.some((x) => x.type === "team" && x.tournamentId === tt.tournamentId) &&
  body.some((x) => x.type === "alliance" && x.tournamentId === at.tournamentId), JSON.stringify(body).slice(0, 300));
check("registrations say whether matches are drawn", body.find((x) => x.tournamentId === tt.tournamentId)?.drawn === true, JSON.stringify(body).slice(0, 300));
const later = { ...base, name: "Later " + stamp, startDate: "2998-06-01", endDate: "2998-06-03", games: ["Tekken 8"] };
const nt = (await req("POST", "/organizer/tournaments", later, orgMena)).body;
await status("register idle team", "POST", "/leader/registrations", idleToken, 200, { tournamentId: nt.tournamentId });
await status("withdraw registration", "DELETE", `/leader/registrations/${nt.tournamentId}`, idleToken, 200);
await status("withdraw twice", "DELETE", `/leader/registrations/${nt.tournamentId}`, idleToken, 409);
await status("withdraw after matches are scheduled", "DELETE", `/leader/registrations/${tt.tournamentId}`, leadToken, 409);
await status("withdraw from a started tournament", "DELETE", "/leader/registrations/1", loser, 409);
await status("withdraw from unknown tournament", "DELETE", "/leader/registrations/999999", idleToken, 404);
await status("member cannot withdraw", "DELETE", `/leader/registrations/${nt.tournamentId}`, mateToken, 403);
body = await status("leader disputes", "GET", "/leader/disputes", loser, 200);
check("dispute with outcome", body.some((d) => d.matchId === 29 && d.status === "upheld"), JSON.stringify(body));
body = await status("leader matches", "GET", "/leader/matches", leadToken, 200);
check("lineup and size", body.some((m) => m.id === match.matchId && m.playersNeeded === 3 && m.lineup.length === 3), JSON.stringify(body).slice(0, 300));

// ---------- alliance leader ----------
await status("team asks to join the alliance", "POST", "/leader/alliance-requests", idleToken, 200, { alliance });
body = await status("alliance requests", "GET", "/leader/alliance-requests", leadToken, 200);
check("waiting team listed", body.some((t) => t.name === "Idle " + stamp), JSON.stringify(body));
await status("not an alliance leader", "GET", "/leader/alliance-requests", idleToken, 403);
await req("POST", "/leader/alliance-requests/decision", { team: "Idle " + stamp, approve: true }, leadToken);
const nile = await login("Ahmed_Nasr", "Password123!");
await status("second alliance registers", "POST", "/leader/registrations", nile, 200, { tournamentId: at.tournamentId });
await status("approve second alliance", "POST", "/organizer/registrations/decision", orgMena, 200,
  { tournamentId: at.tournamentId, participant: "Nile Federation", approve: true });
await status("start the full alliance tournament now", "POST", "/organizer/start-tournament", orgMena, 200, { tournamentId: at.tournamentId });
body = await status("alliance matches", "GET", "/leader/alliance-matches", leadToken, 200);
check("our team and alternatives", body.length === 3 && body.every((m) => m.ourTeam && Array.isArray(m.otherTeams)), JSON.stringify(body).slice(0, 300));
const swap = body.find((m) => m.otherTeams.length);
await status("swap the playing team", "POST", "/leader/alliance-matches/team", leadToken, 200, { matchId: swap.id, team: swap.otherTeams[0] });
check("swap is visible", (await req("GET", "/leader/alliance-matches", null, leadToken)).body.find((m) => m.id === swap.id).ourTeam === swap.otherTeams[0]);

// ---------- organizer ----------
body = await status("organizer tournaments", "GET", "/organizer/tournaments?_end=100", orgMena, 200);
check("only own, with counts", body.every((t) => t.organizerName === "org_mena") &&
  body.find((t) => t.id === tt.tournamentId)?.matchesWithoutResult > 0, JSON.stringify(body).slice(0, 300));
await req("POST", "/leader/registrations", { tournamentId: nt.tournamentId }, idleToken);
body = await status("pending registrations", "GET", "/organizer/registrations", orgMena, 200);
check("new registration listed", body.some((x) => x.tournamentId === nt.tournamentId && x.participant === "Idle " + stamp), JSON.stringify(body).slice(0, 300));
check("other organizer does not see it", (await req("GET", "/organizer/registrations", null, orgEuro)).body.every((x) => x.tournamentId !== nt.tournamentId));
body = await status("organizer disputes", "GET", "/organizer/disputes?status=upheld", orgMena, 200);
check("resolved dispute listed", body.some((d) => d.matchId === 29), JSON.stringify(body).slice(0, 300));
await status("player cannot read organizer data", "GET", "/organizer/disputes", leadToken, 403);

await status("edit own tournament", "PUT", `/organizer/tournaments/${nt.tournamentId}`, orgMena, 200, { name: "Renamed " + stamp, endDate: "2998-06-04" });
check("edit applied", (await req("GET", `/tournaments/${nt.tournamentId}`)).body.endDate === "2998-06-04");
await status("edit someone else's", "PUT", `/organizer/tournaments/${nt.tournamentId}`, orgEuro, 403, { name: "x" });
await status("edit a started tournament", "PUT", "/organizer/tournaments/1", orgMena, 409, { name: "x" });
await status("edit nothing", "PUT", `/organizer/tournaments/${nt.tournamentId}`, orgMena, 400, {});
await status("end before start", "PUT", `/organizer/tournaments/${nt.tournamentId}`, orgMena, 409, { endDate: "2998-05-01" });
await status("cancel someone else's", "DELETE", `/organizer/tournaments/${nt.tournamentId}`, orgEuro, 403);
await status("cancel tournament with registrations", "DELETE", `/organizer/tournaments/${nt.tournamentId}`, orgMena, 200);
await status("cancelled tournament is gone", "GET", `/tournaments/${nt.tournamentId}`, null, 404);
await status("cancel a finished tournament", "DELETE", "/organizer/tournaments/1", orgMena, 409);
await status("cancel a main tournament with qualifiers", "DELETE", `/organizer/tournaments/${mt.tournamentId}`, orgMena, 409);

const atMatches = (await req("GET", `/matches?tournamentId=${at.tournamentId}`)).body;
check("alliance matches drawn, one per game", atMatches.length === 3, JSON.stringify(atMatches));
await status("change onto a taken referee or wrong game", "PUT", `/organizer/matches/${atMatches[1].id}`, orgMena, 409, { refereeId: 6 });
await status("change the venue", "PUT", `/organizer/matches/${match.matchId}`, orgMena, 200, { venueId: 6 });
await status("the time cannot be chosen", "PUT", `/organizer/matches/${match.matchId}`, orgMena, 400, { time: "2999-01-02T15:00:00Z" });
await status("change someone else's match", "PUT", `/organizer/matches/${match.matchId}`, orgEuro, 403, { venueId: 6 });
await status("change a finished match", "PUT", "/organizer/matches/1", orgMena, 409, { venueId: 6 });
await status("dates are fixed once drawn", "PUT", `/organizer/tournaments/${at.tournamentId}`, orgMena, 409, { endDate: "2999-01-05" });

// ---------- admin: referees and bans ----------
body = await status("add referee", "POST", "/admin/referees", admin, 201,
  { referee_name: "Ref " + stamp, email: `ref${stamp}@x.com`, certification_level: 3, game: "Valorant" });
await status("edit referee", "PATCH", `/admin/referees/${body.id}`, admin, 200, { certification_level: 5 });
await status("bad certification level", "PATCH", `/admin/referees/${body.id}`, admin, 400, { certification_level: 9 });
await status("remove referee", "DELETE", `/admin/referees/${body.id}`, admin, 200);
await status("referee with matches is kept", "DELETE", "/admin/referees/1", admin, 409);
await status("organizer cannot manage referees", "GET", "/admin/referees", orgMena, 403);
body = await status("ban list", "GET", `/admin/bans?username=${gone}`, admin, 200);
check("active ban listed", body.length === 1 && body[0].state === "active" && body[0].adminName === "admin", JSON.stringify(body));
const banPath = `/admin/bans/${gone}/${enc(body[0].startDate)}`;
await status("player cannot lift bans", "DELETE", banPath, leadToken, 403);
await status("lift ban", "DELETE", banPath, admin, 200);
await status("lifted player logs in", "POST", "/auth/login", null, 200, { username: gone, password: "Passw0rd!1" });
await status("lift twice", "DELETE", banPath, admin, 409);
await status("unknown ban", "DELETE", `/admin/bans/${gone}/2001-01-01T00:00:00Z`, admin, 404);
await status("admin twin in other case", "POST", "/admin/admins", admin, 409,
  { username: "ADMIN", email: `twin${stamp}@x.com`, password: "AdminPass!3" });

// ---------- reports ----------
body = await status("report list", "GET", "/reports", admin, 200);
check("8 simple and 3 complex with titles", body.filter((x) => x.type === "simple").length === 8 &&
  body.filter((x) => x.type === "complex").length === 3 && body.every((x) => x.title), JSON.stringify(body).slice(0, 300));
for (const x of body) await status("report " + x.name, "GET", "/reports/" + x.name, admin, 200);
body = (await req("GET", "/reports/d2-player-performance", null, admin)).body;
check("d2 keeps most wins first", body.every((x, i) => !i || Number(body[i - 1].matches_won) >= Number(x.matches_won)));
body = await status("d1 filter", "GET", `/reports/d1-team-standings?team_name=${enc("Nile Vipers")}`, admin, 200);
check("only that team", body.length > 0 && body.every((x) => x.team_name === "Nile Vipers"));
await status("report bad sort", "GET", "/reports/d3-tournament-overview?_sort=password", admin, 400);
await status("organizer cannot read reports", "GET", "/reports", orgMena, 403);

// a whole 4-team tournament played at once with "complete current round"
const crew = new Map([[team, [leadToken, sides[0][3]]], [team2, [await login(sides[1][3][1], "Passw0rd!1"), sides[1][3]]]]);
for (const n of [2, 3]) {
  const captain = `c${n}_${stamp}`, name = `Crew${n} ${stamp}`, token = await signIn(captain);
  await req("POST", "/player/teams", { team: name }, token);
  const players = [captain];
  for (const k of [0, 1]) {
    const p = `c${n}${k}_${stamp}`, t = await signIn(p);
    await req("POST", "/player/join-requests", { team: name }, t);
    await req("POST", "/leader/join-requests/decision", { player: p, approve: true }, token);
    players.push(p);
  }
  crew.set(name, [token, players]);
}
const full = await ok("4-team tournament", "/organizer/tournaments",
  { ...base, name: "Full " + stamp, startDate: "2999-05-01", endDate: "2999-05-02", stages: 2, games: ["Rocket League"] }, orgMena);
for (const [name, [token]] of crew) {
  await req("POST", "/leader/registrations", { tournamentId: full.tournamentId }, token);
  await req("POST", "/organizer/registrations/decision", { tournamentId: full.tournamentId, participant: name, approve: true }, orgMena);
}
await ok("start the 4-team tournament now", "/organizer/start-tournament", { tournamentId: full.tournamentId }, orgMena);
const roundOf = async (n) => (await req("GET", `/matches?tournamentId=${full.tournamentId}&round=${n}`)).body;
const lineups = async (matches) => {
  for (const m of matches) for (const side of [m.team1, m.team2]) {
    const [token, players] = crew.get(side);
    await req("POST", "/leader/lineups", { matchId: m.id, players }, token);
  }
};
const complete = { tournamentId: full.tournamentId };
let round = await roundOf(1);
check("round 1 has 2 upcoming matches", round.length === 2 && round.every((m) => m.status === "upcoming"), JSON.stringify(round));
// the draw gives every team its highest-ranked players as a lineup; leaders may change them afterwards
const fullLineups = async (matches) => (await Promise.all(matches.map((m) => get("/matches/" + m.id))))
  .every((x) => x.body.lineups?.length === 2 && x.body.lineups.every((l) => l.players.length > 0));
check("round 1 is drawn with lineups already picked", await fullLineups(round));
await bad("complete someone else's round", "/organizer/complete-round", complete, orgEuro, 403);
await bad("a player cannot complete a round", "/organizer/complete-round", complete, leadToken, 403);
const tStatus = async () => (await req("GET", `/tournaments/${full.tournamentId}`)).body.status;
check("drawn but unplayed tournament is ongoing (registration is over)", (await tStatus()) === "ongoing");
await lineups(round);
r = await req("POST", "/organizer/complete-round", complete, orgMena);
check("complete round 1", r.status === 200 && r.body.matchesCompleted === 2, JSON.stringify(r));
await bad("complete the same round twice", "/organizer/complete-round", complete, orgMena);
round = await roundOf(1);
check("completed matches await their result", round.every((m) => m.status === "awaiting result" && m.completed), JSON.stringify(round));
await bad("lineup of a completed match is fixed", "/leader/lineups", { matchId: round[0].id, players: crew.get(round[0].team1)[1] }, crew.get(round[0].team1)[0]);
await status("venue of a completed match is fixed", "PUT", `/organizer/matches/${round[0].id}`, orgMena, 409, { venueId: 6 });
for (const m of round) await ok("record round 1 result", "/organizer/match-results", { matchId: m.id, winner: m.team1 }, orgMena);
check("a tournament with results is ongoing", (await tStatus()) === "ongoing");
const round1 = round;
const loserOf = (m) => crew.get(m.team2)[0];   // team1 won both round 1 matches
const meName = async (token) => (await req("GET", "/me", null, token)).body.username;
// a round 1 loser disputes before round 2 is played: allowed, and round 2 results wait for the decision
r = await req("GET", "/leader/matches?status=played", null, loserOf(round1[0]));
check("the loser can dispute while the next round is unplayed", r.body.find((m) => m.id === round1[0].id)?.canDispute === true, JSON.stringify(r.body).slice(0, 300));
await ok("dispute before the next round is played", "/leader/disputes", { matchId: round1[0].id, description: "lag" }, loserOf(round1[0]));
round = await roundOf(2);
check("final and third-place match drawn", round.length === 2 && round.every((m) => m.status === "upcoming"), JSON.stringify(round));
await lineups(round);
r = await req("POST", "/organizer/complete-round", complete, orgMena);
check("round 2 cannot be completed while a dispute is pending", r.status === 409 && /pending disputes/.test(r.body.error), JSON.stringify(r));
await bad("the winner of a match cannot dispute it", "/leader/disputes", { matchId: round1[1].id, description: "x" }, crew.get(round1[1].team1)[0]);
await ok("reject the dispute", "/organizer/disputes/decision",
  { leader: await meName(loserOf(round1[0])), matchId: round1[0].id, uphold: false }, orgMena);
await bad("one dispute per team per tournament, even after the decision", "/leader/disputes", { matchId: round1[0].id, description: "again" }, loserOf(round1[0]));
r = await req("POST", "/organizer/complete-round", complete, orgMena);
check("complete round 2", r.status === 200 && r.body.matchesCompleted === 2, JSON.stringify(r));
for (const m of round) await ok("record round 2 result", "/organizer/match-results", { matchId: m.id, winner: m.team2 }, orgMena);
// round 2 is played: round 1 results can no longer be disputed
await bad("no dispute once a later round is played", "/leader/disputes", { matchId: round1[1].id, description: "late" }, loserOf(round1[1]));
r = await req("GET", "/leader/matches?status=played", null, loserOf(round1[1]));
check("the dispute form leaves that match out", r.body.find((m) => m.id === round1[1].id)?.canDispute === false, JSON.stringify(r.body).slice(0, 300));
await ok("dispute about the final is still allowed", "/leader/disputes", { matchId: round[1].id, description: "desync" }, crew.get(round[1].team1)[0]);
await bad("prizes wait for pending disputes", "/organizer/distribute-prizes", complete, orgMena);
await ok("reject the final's dispute", "/organizer/disputes/decision",
  { leader: await meName(crew.get(round[1].team1)[0]), matchId: round[1].id, uphold: false }, orgMena);
check("not completed before the prizes", (await tStatus()) === "ongoing");
await ok("standings of the finished tournament", "/organizer/standings", complete, orgMena);
await ok("prizes of the finished tournament", "/organizer/distribute-prizes", complete, orgMena);
check("completed once the prizes are distributed", (await tStatus()) === "completed");
await bad("no dispute after the prizes", "/leader/disputes", { matchId: round[0].id, description: "x" }, crew.get(round[0].team1)[0]);
body = (await req("GET", `/tournaments/${full.tournamentId}/standings`)).body;
check("all 4 teams placed", body.map((x) => x.placement).sort().join() === "1,2,3,4", JSON.stringify(body));
await bad("nothing left to complete", "/organizer/complete-round", complete, orgMena);

// a qualifiers-only tournament can start once its qualifiers are done, even with places left empty
const grand = await ok("qualifiers-only main", "/organizer/tournaments",
  { ...base, name: "Grand " + stamp, startDate: "2999-08-01", endDate: "2999-08-02", stages: 2, games: ["Rocket League"], hasPrerequisites: true }, orgMena);
const qual = await ok("its qualifier, top 2 go through", "/organizer/tournaments",
  { ...base, name: "Qual " + stamp, startDate: "2999-07-01", endDate: "2999-07-01", stages: 1, games: ["Rocket League"],
    prizes: [{ type: "Qualification", description: "Spot in Grand" }, { type: "Qualification", description: "Spot in Grand" }],
    mainTournamentId: grand.tournamentId, minPlacement: 2 }, orgMena);
const qualTeams = [`Crew2 ${stamp}`, `Crew3 ${stamp}`];
for (const name of qualTeams) {
  await ok("register for the qualifier", "/leader/registrations", { tournamentId: qual.tournamentId }, crew.get(name)[0]);
  await ok("approve for the qualifier", "/organizer/registrations/decision", { tournamentId: qual.tournamentId, participant: name, approve: true }, orgMena);
}
await ok("start the full qualifier now", "/organizer/start-tournament", { tournamentId: qual.tournamentId }, orgMena);
const [qm] = (await req("GET", `/matches?tournamentId=${qual.tournamentId}`)).body;
await lineups([qm]);
await ok("complete the qualifier round", "/organizer/complete-round", { tournamentId: qual.tournamentId }, orgMena);
await ok("qualifier result", "/organizer/match-results", { matchId: qm.id, winner: qm.team1 }, orgMena);
check("main waits for its qualifiers", (await req("GET", `/matches?tournamentId=${grand.tournamentId}`)).body.length === 0);
await ok("qualifier standings", "/organizer/standings", { tournamentId: qual.tournamentId }, orgMena);
await ok("qualifier prizes", "/organizer/distribute-prizes", { tournamentId: qual.tournamentId }, orgMena);
r = await req("GET", `/tournaments/${grand.tournamentId}/participants`);
check("both qualified teams entered the main", r.body.length === 2 && r.body.every((x) => x.status === "approved" && qualTeams.includes(x.name)), JSON.stringify(r.body));
// its start date is still ahead: it waits for that date or for "start now"
check("main not drawn before its start date", (await req("GET", `/matches?tournamentId=${grand.tournamentId}`)).body.length === 0);
await ok("organizer starts the main now", "/organizer/start-tournament", { tournamentId: grand.tournamentId }, orgMena);
r = await req("GET", `/matches?tournamentId=${grand.tournamentId}`);
check("main drawn with its qualified teams", r.body.length === 1 && qualTeams.includes(r.body[0].team1), JSON.stringify(r.body));

// the same for an alliance tournament: 4 alliances of 3 one-player teams, one match per game and pairing
const solo = new Map();   // team -> [leader token, [leader]]
const allianceNames = [];
for (const a of [0, 1, 2, 3]) {
  const allianceName = `Pact${a} ${stamp}`;
  allianceNames.push(allianceName);
  for (const k of [0, 1, 2]) {
    const captain = `s${a}${k}_${stamp}`, name = `Solo${a}${k} ${stamp}`, token = await signIn(captain);
    await req("POST", "/player/teams", { team: name }, token);
    solo.set(name, [token, [captain]]);
    if (k === 0) await req("POST", "/leader/alliances", { alliance: allianceName }, token);
    else {
      await req("POST", "/leader/alliance-requests", { alliance: allianceName }, token);
      await req("POST", "/leader/alliance-requests/decision", { team: name, approve: true }, solo.get(`Solo${a}0 ${stamp}`)[0]);
    }
  }
}
const duel = await ok("4-alliance tournament", "/organizer/tournaments",
  { ...base, name: "Duel " + stamp, startDate: "2999-06-01", endDate: "2999-06-02", stages: 2,
    games: ["EA Sports FC 25", "Tekken 8", "Street Fighter 6"] }, orgMena);
for (const [a, name] of allianceNames.entries()) {
  await ok("register alliance " + a, "/leader/registrations", { tournamentId: duel.tournamentId }, solo.get(`Solo${a}0 ${stamp}`)[0]);
  await ok("approve alliance " + a, "/organizer/registrations/decision", { tournamentId: duel.tournamentId, participant: name, approve: true }, orgMena);
}
await ok("start the 4-alliance tournament now", "/organizer/start-tournament", { tournamentId: duel.tournamentId }, orgMena);
const duelRound = async (n) => (await req("GET", `/matches?tournamentId=${duel.tournamentId}&round=${n}&_sort=id`)).body;
const soloLineups = async (matches) => {
  for (const m of matches) for (const side of [m.team1, m.team2]) {
    const [token, players] = solo.get(side);
    await ok("alliance lineup", "/leader/lineups", { matchId: m.id, players }, token);
  }
};
const duelComplete = { tournamentId: duel.tournamentId };
round = await duelRound(1);
check("alliance round 1: 2 pairings x 3 games", round.length === 6 && new Set(round.map((m) => m.game)).size === 3, JSON.stringify(round));
check("alliance round 1 is drawn with lineups already picked", await fullLineups(round));
// an alliance leader can still swap teams before the round is completed
const swappable = (await req("GET", "/leader/alliance-matches", null, solo.get(`Solo00 ${stamp}`)[0])).body;
check("alliance leader can swap before completion", swappable.some((m) => m.tournamentId === duel.tournamentId && m.otherTeams.length === 2), JSON.stringify(swappable).slice(0, 300));
await soloLineups(round);
r = await req("POST", "/organizer/complete-round", duelComplete, orgMena);
check("complete alliance round 1", r.status === 200 && r.body.matchesCompleted === 6, JSON.stringify(r));
check("completed alliance matches cannot be swapped",
  !(await req("GET", "/leader/alliance-matches", null, solo.get(`Solo00 ${stamp}`)[0])).body.some((m) => m.tournamentId === duel.tournamentId));
await bad("swap in a completed match", "/leader/alliance-matches/team",
  { matchId: round.find((m) => m.team1.startsWith("Solo0") || m.team2.startsWith("Solo0")).id, team: `Solo02 ${stamp}` }, solo.get(`Solo00 ${stamp}`)[0]);
// team1 wins two games of each pairing, team2 the third: the majority decides who goes through
for (const [i, m] of round.entries()) {
  await ok("alliance round 1 result", "/organizer/match-results", { matchId: m.id, winner: i % 3 === 2 ? m.team2 : m.team1 }, orgMena);
}
round = await duelRound(2);
check("alliance final and third place: 2 pairings x 3 games", round.length === 6 && round.filter((m) => /Third place/.test(m.matchName)).length === 3, JSON.stringify(round));
await soloLineups(round);
r = await req("POST", "/organizer/complete-round", duelComplete, orgMena);
check("complete alliance round 2", r.status === 200 && r.body.matchesCompleted === 6, JSON.stringify(r));
for (const m of round) await ok("alliance round 2 result", "/organizer/match-results", { matchId: m.id, winner: m.team1 }, orgMena);
await ok("alliance standings", "/organizer/standings", duelComplete, orgMena);
await ok("alliance prizes", "/organizer/distribute-prizes", duelComplete, orgMena);
body = (await req("GET", `/tournaments/${duel.tournamentId}/standings`)).body;
check("all 4 alliances placed", body.map((x) => x.placement).sort().join() === "1,2,3,4" && body.every((x) => allianceNames.includes(x.name)), JSON.stringify(body));

// error messages name things instead of showing ids
r = await req("POST", "/organizer/match-results", { matchId: match.matchId, winner: team }, orgMena);
check("a match is named in errors", r.status === 409 && r.body.error.includes(drawn[0].matchName) && !/match \d/.test(r.body.error), JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: rl.tournamentId, participant: team, approve: true }, orgEuro);
check("a tournament is named in errors", r.status === 403 && r.body.error.includes("RL") && !/tournament \d/.test(r.body.error), JSON.stringify(r));

// "Start tournament now": 3 of 4 places, before the start date; the best seed gets a bye
const crewToken = (name) => crew.get(name)[0];
const early = await ok("tournament to start early", "/organizer/tournaments",
  { ...base, name: "Early " + stamp, startDate: "2999-09-01", endDate: "2999-09-02", stages: 2, games: ["Rocket League"] }, orgMena);
const earlyId = { tournamentId: early.tournamentId };
const earlyTeams = [team, `Crew2 ${stamp}`, `Crew3 ${stamp}`];
for (const name of [...earlyTeams, team2]) await ok("register early " + name, "/leader/registrations", earlyId, crewToken(name));
await ok("approve first", "/organizer/registrations/decision", { ...earlyId, participant: team, approve: true }, orgMena);
r = await req("POST", "/organizer/start-tournament", earlyId, orgMena);
check("starting needs two participants", r.status === 409 && /At least two/.test(r.body.error), JSON.stringify(r));
for (const name of earlyTeams.slice(1)) await ok("approve " + name, "/organizer/registrations/decision", { ...earlyId, participant: name, approve: true }, orgMena);
await bad("someone else's tournament cannot be started", "/organizer/start-tournament", earlyId, orgEuro, 403);
await ok("start tournament now", "/organizer/start-tournament", earlyId, orgMena);
await bad("start twice", "/organizer/start-tournament", earlyId, orgMena);
r = await req("GET", `/tournaments/${early.tournamentId}/participants`);
check("the waiting registration is rejected at the start", r.body.find((x) => x.name === team2)?.status === "rejected", JSON.stringify(r.body));
await bad("no registration once started", "/leader/registrations", earlyId, crewToken(team2));
let early1 = (await req("GET", `/matches?tournamentId=${early.tournamentId}`)).body;
check("round 1 has one match; the top seed has a bye", early1.length === 1 && early1[0].round === 1, JSON.stringify(early1));
await lineups(early1);
await ok("complete early round 1", "/organizer/complete-round", earlyId, orgMena);
await ok("early round 1 result", "/organizer/match-results", { matchId: early1[0].id, winner: early1[0].team1 }, orgMena);
let early2 = (await req("GET", `/matches?tournamentId=${early.tournamentId}&round=2`)).body;
check("final drawn with the bye team and the winner", early2.length === 1 && [early2[0].team1, early2[0].team2].includes(early1[0].team1), JSON.stringify(early2));

// correcting a wrong result redraws the next round
await bad("correct to the same winner", "/organizer/match-results/correct", { matchId: early1[0].id, winner: early1[0].team1 }, orgMena);
await bad("correct someone else's match", "/organizer/match-results/correct", { matchId: early1[0].id, winner: early1[0].team2 }, orgEuro, 403);
await bad("correct a match without a result", "/organizer/match-results/correct", { matchId: early2[0].id, winner: early2[0].team1 }, orgMena);
await ok("correct the result", "/organizer/match-results/correct", { matchId: early1[0].id, winner: early1[0].team2 }, orgMena);
early1 = (await req("GET", `/matches?tournamentId=${early.tournamentId}&round=1`)).body;
early2 = (await req("GET", `/matches?tournamentId=${early.tournamentId}&round=2`)).body;
check("the corrected winner is recorded", early1[0].winner === early1[0].team2, JSON.stringify(early1));
check("the final is redrawn with the corrected winner", early2.length === 1 && [early2[0].team1, early2[0].team2].includes(early1[0].team2)
  && ![early2[0].team1, early2[0].team2].includes(early1[0].team1), JSON.stringify(early2));
await ok("loser disputes the corrected result", "/leader/disputes", { matchId: early1[0].id, description: "again" }, crewToken(early1[0].team1));
await bad("no correction while a dispute is pending", "/organizer/match-results/correct", { matchId: early1[0].id, winner: early1[0].team1 }, orgMena);
await ok("reject that dispute", "/organizer/disputes/decision",
  { leader: await meName(crewToken(early1[0].team1)), matchId: early1[0].id, uphold: false }, orgMena);
await lineups(early2);
await ok("complete the final", "/organizer/complete-round", earlyId, orgMena);
await ok("final result", "/organizer/match-results", { matchId: early2[0].id, winner: early2[0].team1 }, orgMena);
await bad("no correction once a later round is played", "/organizer/match-results/correct", { matchId: early1[0].id, winner: early1[0].team1 }, orgMena);
await ok("early prizes", "/organizer/distribute-prizes", earlyId, orgMena);
body = (await req("GET", `/tournaments/${early.tournamentId}/standings`)).body;
check("3 teams placed 1 to 3", body.map((x) => x.placement).sort().join() === "1,2,3", JSON.stringify(body));

// editing prizes before the start
const pz = await ok("tournament for prize edits", "/organizer/tournaments",
  { ...base, name: "Prizes " + stamp, startDate: "2999-10-01", endDate: "2999-10-02", stages: 2, games: ["Fortnite"] }, orgMena);
const newPrizes = { prizes: [{ type: "Cash", amount: 900 }, { type: "Physical", description: "Mouse" }, { type: "Physical", description: "Pad" }] };
await status("edit prizes", "PUT", `/organizer/tournaments/${pz.tournamentId}/prizes`, orgMena, 200, newPrizes);
r = await req("GET", `/tournaments/${pz.tournamentId}`);
check("the new prizes are saved", r.body.prizes.length === 3 && r.body.prizes[0].amount === 900 && r.body.prizes[2].description === "Pad", JSON.stringify(r.body.prizes));
await status("someone else's prizes", "PUT", `/organizer/tournaments/${pz.tournamentId}/prizes`, orgEuro, 403, newPrizes);
await status("qualification prize without a main tournament", "PUT", `/organizer/tournaments/${pz.tournamentId}/prizes`, orgMena, 409,
  { prizes: [{ type: "Qualification", description: "x" }] });
await status("prizes need a valid format", "PUT", `/organizer/tournaments/${pz.tournamentId}/prizes`, orgMena, 400, { prizes: [] });
await status("prizes are fixed once started", "PUT", `/organizer/tournaments/${early.tournamentId}/prizes`, orgMena, 409, newPrizes);
await status("prizes are fixed for started tournaments", "PUT", "/organizer/tournaments/1/prizes", orgMena, 409, newPrizes);

// clashing dates: team is approved in T (2999-04-10..12); its alliance is in A (2999-03-01..03)
const clashTeam = await ok("overlapping team tournament", "/organizer/tournaments",
  { ...base, name: "Clash " + stamp, startDate: "2999-04-11", endDate: "2999-04-13", games: ["Fortnite"] }, orgMena);
r = await req("POST", "/leader/registrations", { tournamentId: clashTeam.tournamentId }, leadToken);
check("a team cannot enter two overlapping tournaments", r.status === 409 && /overlap/.test(r.body.error) && r.body.error.includes("T"), JSON.stringify(r));
const clashAlliance = await ok("overlapping alliance tournament", "/organizer/tournaments",
  { ...base, name: "ClashA " + stamp, startDate: "2999-03-02", endDate: "2999-03-04", games: ["Tekken 8", "Street Fighter 6", "Hearthstone"] }, orgMena);
r = await req("POST", "/leader/registrations", { tournamentId: clashAlliance.tournamentId }, leadToken);
check("an alliance cannot enter two overlapping tournaments", r.status === 409 && /overlap/.test(r.body.error), JSON.stringify(r));
const clashViaAlliance = await ok("team tournament during the alliance's", "/organizer/tournaments",
  { ...base, name: "ClashB " + stamp, startDate: "2999-03-03", endDate: "2999-03-03", games: ["Fortnite"] }, orgMena);
r = await req("POST", "/leader/registrations", { tournamentId: clashViaAlliance.tournamentId }, crewToken(team2));
check("a team cannot play while its alliance plays elsewhere", r.status === 409 && /overlap/.test(r.body.error), JSON.stringify(r));
await ok("no clash on other dates", "/leader/registrations", { tournamentId: pz.tournamentId }, leadToken);

// left for the runner: 3 of 4 places, drawn by the hourly job once its start date arrives
const late = await ok("tournament filled to 3 of 4", "/organizer/tournaments",
  { ...base, name: "Late " + stamp, startDate: "2999-11-01", endDate: "2999-11-03", stages: 2, games: ["Rocket League"] }, orgMena);
for (const name of earlyTeams) {
  await ok("register late " + name, "/leader/registrations", { tournamentId: late.tournamentId }, crewToken(name));
  await ok("approve late " + name, "/organizer/registrations/decision", { tournamentId: late.tournamentId, participant: name, approve: true }, orgMena);
}
const lonely = await ok("tournament with one participant", "/organizer/tournaments",
  { ...base, name: "Lonely " + stamp, startDate: "2999-11-01", endDate: "2999-11-03", stages: 2, games: ["Fortnite"] }, orgMena);
await ok("register lonely", "/leader/registrations", { tournamentId: lonely.tournamentId }, crewToken(team2));
await ok("approve lonely", "/organizer/registrations/decision", { tournamentId: lonely.tournamentId, participant: team2, approve: true }, orgMena);

// teams need enough players for the game; alliances a big-enough team for each game
const big = await ok("six-player tournament", "/organizer/tournaments",
  { ...base, name: "Big " + stamp, startDate: "2999-12-01", endDate: "2999-12-02", games: ["Marvel Rivals"] }, orgMena);
r = await req("GET", "/leader/open-tournaments", null, crewToken(team2));
check("too small a team is told before registering", r.body.find((t) => t.id === big.tournamentId)?.reason === "Not enough players", JSON.stringify(r.body.find((t) => t.id === big.tournamentId)));
r = await req("POST", "/leader/registrations", { tournamentId: big.tournamentId }, crewToken(team2));
check("too small a team cannot register", r.status === 409 && /needs 6/.test(r.body.error), JSON.stringify(r));
const bigA = await ok("alliance tournament with a six-player game", "/organizer/tournaments",
  { ...base, name: "BigA " + stamp, startDate: "2999-12-05", endDate: "2999-12-06", games: ["Marvel Rivals", "Tekken 8", "Hearthstone"] }, orgMena);
r = await req("POST", "/leader/registrations", { tournamentId: bigA.tournamentId }, leadToken);
check("an alliance without a big-enough team cannot register", r.status === 409 && /Marvel Rivals/.test(r.body.error), JSON.stringify(r));

// withdrawing and cancelling once matches exist
await status("alliance cannot withdraw after matches", "DELETE", `/leader/registrations/${at.tournamentId}`, leadToken, 409);
await status("cancel a tournament with unplayed matches", "DELETE", `/organizer/tournaments/${at.tournamentId}`, orgMena, 200);
check("its matches are gone", (await req("GET", `/matches?tournamentId=${at.tournamentId}`)).body.length === 0);

// ---------- friendlies: Master+ teams host, any team is invited, no points ----------
const master = await login("Tarek_Becker", "Password123!");   // Casablanca Corsairs (Master)
const silver = await login("Nermeen_Hegazi", "Password123!"); // Rabat Raptors (Silver)
r = await req("GET", "/leader/friendlies", null, master);
check("a Master team can host friendlies", r.status === 200 && r.body.canHost === true && r.body.team === "Casablanca Corsairs", JSON.stringify(r.body).slice(0, 200));
check("a Silver team cannot", (await req("GET", "/leader/friendlies", null, silver)).body.canHost === false);
r = await req("POST", "/leader/friendlies", { guest: "Casablanca Corsairs", game: "Valorant", time: "2999-12-20T03:00:00Z" }, silver);
check("a lower-ranked team cannot host", r.status === 409 && /Master/.test(r.body.error), JSON.stringify(r));
r = await req("POST", "/leader/friendlies", { guest: "Rabat Raptors", game: "Valorant", time: "2999-12-20T03:00:00Z" }, master);
check("host invites a team of any rank", r.status === 200 && r.body.state === "invited" && r.body.guestTeam === "Rabat Raptors", JSON.stringify(r));
const friendly = r.body.id;
r = await req("POST", "/leader/friendlies", { guest: "Cologne Comets", game: "Valorant", time: "2999-12-20T03:30:00Z" }, master);
check("the host cannot book two friendlies in the same hour", r.status === 409 && /already plays/.test(r.body.error), JSON.stringify(r));
r = await req("POST", "/leader/friendlies", { guest: "Rabat Raptors", game: "Valorant", time: "2020-01-01T15:00:00Z" }, master);
check("a friendly must be in the future", r.status === 409, JSON.stringify(r));
r = await req("POST", "/leader/friendlies", { guest: "Casablanca Corsairs", game: "Valorant", time: "2999-12-21T03:00:00Z" }, master);
check("not against itself", r.status === 409, JSON.stringify(r));
r = await req("GET", "/leader/friendlies", null, silver);
check("the invited team can answer", r.body.friendlies.find((f) => f.id === friendly)?.canRespond === true, JSON.stringify(r.body).slice(0, 300));
await status("the host cannot answer its own invitation", "POST", "/leader/friendlies/respond", master, 409, { friendlyId: friendly, accept: true });
await status("the invited team accepts", "POST", "/leader/friendlies/respond", silver, 200, { friendlyId: friendly, accept: true });
await status("no result before the friendly is played", "POST", "/leader/friendlies/result", master, 409, { friendlyId: friendly, winner: "Rabat Raptors" });
r = await req("GET", "/friendlies?teams_like=Rabat%20Raptors");
check("friendlies are public", r.body.some((f) => f.id === friendly && f.state === "upcoming"), JSON.stringify(r.body).slice(0, 300));
check("only the host can start it", (await req("GET", "/leader/friendlies", null, master)).body.friendlies.find((f) => f.id === friendly)?.canStart === true
  && (await req("GET", "/leader/friendlies", null, silver)).body.friendlies.find((f) => f.id === friendly)?.canStart === false);
await status("the invited team cannot start it", "POST", "/leader/friendlies/start", silver, 409, { friendlyId: friendly });
await status("either leader cancels an accepted friendly", "POST", "/leader/friendlies/cancel", silver, 200, { friendlyId: friendly });
check("cancelled", (await req("GET", "/friendlies?teams_like=Rabat%20Raptors")).body.find((f) => f.id === friendly)?.state === "cancelled");
await status("a cancelled friendly cannot be accepted", "POST", "/leader/friendlies/respond", silver, 409, { friendlyId: friendly, accept: true });
await status("a cancelled friendly cannot be started", "POST", "/leader/friendlies/start", master, 409, { friendlyId: friendly });
r = await req("POST", "/leader/friendlies", { guest: "Rabat Raptors", game: "Valorant", time: "2999-12-22T03:00:00Z" }, master);
const startEarly = r.body.id;
await status("an invitation cannot be started", "POST", "/leader/friendlies/start", master, 409, { friendlyId: startEarly });
await status("accepted", "POST", "/leader/friendlies/respond", silver, 200, { friendlyId: startEarly, accept: true });
await status("the host starts it early", "POST", "/leader/friendlies/start", master, 200, { friendlyId: startEarly });
check("it waits for its result", (await req("GET", "/friendlies?teams_like=Rabat%20Raptors")).body.find((f) => f.id === startEarly)?.state === "awaiting result");
await status("not twice", "POST", "/leader/friendlies/start", master, 409, { friendlyId: startEarly });
await status("a started friendly cannot be cancelled", "POST", "/leader/friendlies/cancel", silver, 409, { friendlyId: startEarly });
await status("the host records the result straight away", "POST", "/leader/friendlies/result", master, 200, { friendlyId: startEarly, winner: "Rabat Raptors" });
await status("the invited team confirms it", "POST", "/leader/friendlies/confirm", silver, 200, { friendlyId: startEarly, confirm: true });
check("played", (await req("GET", "/friendlies?teams_like=Rabat%20Raptors")).body.find((f) => f.id === startEarly)?.state === "played");

// win streaks are shown with the player's stats; loss protection with teams
r = await req("GET", "/players/Tarek_Becker");
check("player shows win streak and next multiplier", Number.isInteger(r.body.winStreak) && r.body.nextWinMultiplier >= 1, JSON.stringify(r.body));
r = await req("GET", "/teams/Casablanca%20Corsairs");
check("team shows loss protection", Number.isInteger(r.body.lossProtection), JSON.stringify(r.body).slice(0, 200));

console.log(failed ? `\n${failed} FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
