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
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, team: "Cairo Phantoms", approve: true }, orgEuro);
check("other organizer decides registration -> 400", r.status === 400, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, team: "Cairo Phantoms", approve: true }, orgMena);
check("owner approves pending registration -> 200", r.status === 200, JSON.stringify(r));
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, team: "Cairo Phantoms", approve: true }, orgMena);
check("deciding again (no longer pending) -> 400", r.status === 400);
r = await req("POST", "/organizer/registrations/decision", { tournamentId: 1, team: "Cairo Phantoms", approve: true }, userToken);
check("player deciding registration -> 401/403", [401, 403].includes(r.status));

// organizer: prizes
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgEuro);
check("other organizer distributes prizes -> 400", r.status === 400);
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgMena);
check("owner distributes prizes -> 200", r.status === 200, JSON.stringify(r));
r = await req("POST", "/organizer/distribute-prizes", { tournamentId: 4 }, orgMena);
check("distributing twice -> 400", r.status === 400);

console.log(failed ? `\n${failed} FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
