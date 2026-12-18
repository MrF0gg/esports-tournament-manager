// Admin: accounts, bans, and the global lists of games, venues, sponsors and referees
import { Router } from "express";
import { accountEmail, assertUsernameFree, hashPassword } from "../lib/accounts.js";
import { many, one } from "../lib/db.js";
import { ApiError, handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { callProcedure } from "../lib/procedure.js";
import { dateTime, email, int, optional, parse, password, pathId, str, username, type Rule } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";

export const adminRouter = Router();
const admin = requireAuth("admin");

adminRouter.post("/admin/admins", admin, handle(async (req) => {
  const b = parse({ username, email: accountEmail, password }, req.body);
  await assertUsernameFree(b.username);
  await callProcedure("sp_create_admin", [currentUser(req).username, b.username, b.email, await hashPassword(b.password)]);
}));

// ---------- bans ----------
// A banned team leader hands the team to newLeader (default: the active member with the most points who is
// not banned then); the lineups the player leaves are topped up from the team's free players.
adminRouter.post("/admin/ban", admin, handle(async (req) => {
  const b = parse({ username: str(50), start: dateTime, end: dateTime, newLeader: optional(str(50)) }, req.body);
  if (b.end <= b.start) throw new ApiError(400, "end must be after start");
  const out = await callProcedure("sp_ban_user",
    [currentUser(req).username, b.username, b.start, b.end, b.newLeader ?? null, null, null]);
  return { removedFromMatches: out.p_removed, stillShort: out.p_short, newLeader: out.p_new_leader };
}));

// What banning a player would change: the team they lead (if any) and the members who could take it over,
// best first (the first is the default).
adminRouter.get("/admin/ban-options/:username", admin, handle(async (req) => {
  const p = parse({ username: str(50) }, req.params);
  const row = await one(`
    SELECT pl.username,
           (SELECT team_name FROM leader WHERE username = pl.username) AS "leadsTeam",
           (SELECT a.alliance_name FROM alliance a JOIN leader l ON l.team_name = a.leading_team
             WHERE l.username = pl.username) AS "leadsAlliance"
      FROM player pl WHERE pl.username = $1 AND pl.status = 'active'`, [p.username], `No active player ${p.username}`);
  const candidates = row.leadsTeam ? await many(`
    SELECT m.username, p.points
      FROM member m JOIN player p USING (username)
     WHERE m.team_name = $1 AND m.status = 'accepted' AND p.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.username = m.username AND b.end_date > now())
     ORDER BY p.points DESC, m.username`, [row.leadsTeam]) : [];
  return { leadsTeam: row.leadsTeam, leadsAlliance: row.leadsAlliance, candidates };
}));

adminRouter.get("/admin/bans", admin, handle((req, res) => list(req, res, `
  SELECT username, start_date AS "startDate", end_date AS "endDate", admin_name AS "adminName",
         CASE WHEN end_date <= now() THEN 'past' WHEN start_date > now() THEN 'future' ELSE 'active' END AS "state"
    FROM banned_users`,
  ["startDate", "endDate", "username", "adminName", "state"], "-startDate")));

adminRouter.delete("/admin/bans/:username/:start", admin, handle(async (req) => {
  const p = parse({ username: str(50), start: dateTime }, req.params);
  await callProcedure("sp_lift_ban", [currentUser(req).username, p.username, p.start]);
}));

// ---------- accounts (password hashes are never selected) ----------
adminRouter.get("/admin/users", admin, handle((req, res) => list(req, res, `
  SELECT u.username AS id, u.username, u.email, u.date_created,
         CASE WHEN a.username IS NOT NULL THEN 'admin' WHEN o.username IS NOT NULL THEN 'organizer' ELSE 'player' END AS role,
         EXISTS (SELECT 1 FROM banned_users b WHERE b.username = u.username AND now() BETWEEN b.start_date AND b.end_date) AS banned,
         EXISTS (SELECT 1 FROM player p WHERE p.username = u.username AND p.status = 'deleted') AS deleted
    FROM users u LEFT JOIN admin a USING (username) LEFT JOIN organizer o USING (username)`,
  ["username", "email", "role", "banned", "deleted", "date_created"])));

// Admins may only reset a user's password: they cannot change usernames or emails, or delete accounts.
adminRouter.put("/admin/users/:username", admin, handle(async (req) => {
  if (req.body && typeof req.body === "object" && ("email" in req.body || "username" in req.body)) {
    throw new ApiError(403, "Admins cannot change usernames or emails");
  }
  const b = parse({ password }, req.body);
  // a new password also ends the user's open sessions
  return one("UPDATE users SET password = $2 WHERE username = $1 RETURNING username, email",
    [req.params.username, await hashPassword(b.password)]);
}));

// ---------- games, venues, sponsors, referees ----------
// table and column names come only from this list, never from the request
const resources: Record<string, { table: string; key: string; keyRule: Rule<unknown>; columns: Record<string, Rule<unknown>> }> = {
  games: { table: "game", key: "game_name", keyRule: str(100),
    columns: { game_name: str(100), team_size: int(1, 20), category: str(50), publisher: str(100) } },
  venues: { table: "venue", key: "venue_id", keyRule: int(),
    columns: { venue_name: str(150), country: str(60), city: str(60), street: str(150) } },
  sponsors: { table: "sponsor", key: "sponsor_id", keyRule: int(),
    columns: { sponsor_name: str(100), email, industry: str(100) } },
  referees: { table: "referee", key: "referee_id", keyRule: int(),
    columns: { referee_name: str(100), email, certification_level: int(1, 5), game: str(100) } },
};

for (const [name, { table, key, keyRule, columns }] of Object.entries(resources)) {
  const path = `/admin/${name}`;
  const id = (value: string) => pathId(value, keyRule);
  const all = [...new Set([key, ...Object.keys(columns)])];

  adminRouter.get(path, admin, handle((req, res) =>
    list(req, res, `SELECT ${key} AS id, ${all.join(", ")} FROM ${table}`, all)));

  adminRouter.get(`${path}/:id`, admin, handle((req) =>
    one(`SELECT ${key} AS id, * FROM ${table} WHERE ${key} = $1`, [id(req.params.id)])));

  adminRouter.post(path, admin, handle(async (req, res) => {
    const b = parse(columns, req.body);
    const cols = Object.keys(columns);
    res.status(201).json(await one(
      `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((_, i) => "$" + (i + 1))}) RETURNING ${key} AS id, *`,
      cols.map((c) => b[c])));
  }));

  // PUT and PATCH both change only the fields that are sent (Refine uses PATCH)
  const update = handle(async (req) => {
    const b = parse(Object.fromEntries(Object.entries(columns).map(([c, rule]) => [c, optional(rule)])), req.body);
    const cols = Object.keys(columns).filter((c) => b[c] !== undefined);
    if (!cols.length) throw new ApiError(400, "Nothing to change");
    return one(`UPDATE ${table} SET ${cols.map((c, i) => `${c} = $${i + 2}`)} WHERE ${key} = $1 RETURNING ${key} AS id, *`,
      [id(req.params.id), ...cols.map((c) => b[c])]);
  });
  adminRouter.put(`${path}/:id`, admin, update);
  adminRouter.patch(`${path}/:id`, admin, update);

  adminRouter.delete(`${path}/:id`, admin, handle((req) =>
    one(`DELETE FROM ${table} WHERE ${key} = $1 RETURNING ${key} AS id, *`, [id(req.params.id)])));
}
