// Admin: accounts, bans, and the global lists of games, venues and sponsors
import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "database";
import { ApiError, handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { dateTime, email, int, optional, parse, password, str, username, type Rule } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";

export const adminRouter = Router();
const admin = requireAuth("admin");

const one = async (sql: string, args: unknown[]) => {
  const { rows } = await pool.query(sql, args);
  if (!rows[0]) throw new ApiError(404, "Not found");
  return rows[0];
};

adminRouter.post("/admin/admins", admin, handle(async (req) => {
  const b = parse({ username, email, password }, req.body);
  await pool.query("CALL sp_create_admin($1, $2, $3, $4)",
    [currentUser(req).username, b.username, b.email, await bcrypt.hash(b.password, 10)]);
}));

adminRouter.post("/admin/ban", admin, handle(async (req) => {
  const b = parse({ username: str(50), start: dateTime, end: dateTime }, req.body);
  if (b.end <= b.start) throw new ApiError(400, "end must be after start");
  const r = await pool.query("CALL sp_ban_user($1, $2, $3, $4, NULL::int)", [currentUser(req).username, b.username, b.start, b.end]);
  return { removedFromMatches: r.rows[0].p_removed };
}));

// ---------- accounts (password hashes are never selected) ----------
adminRouter.get("/admin/users", admin, handle((req, res) => list(req, res, `
  SELECT u.username AS id, u.username, u.email, u.date_created,
         CASE WHEN a.username IS NOT NULL THEN 'admin' WHEN o.username IS NOT NULL THEN 'organizer' ELSE 'player' END AS role,
         EXISTS (SELECT 1 FROM banned_users b WHERE b.username = u.username AND now() BETWEEN b.start_date AND b.end_date) AS banned
    FROM users u LEFT JOIN admin a USING (username) LEFT JOIN organizer o USING (username)`,
  ["username", "email", "role", "banned", "date_created"])));

adminRouter.put("/admin/users/:username", admin, handle(async (req) => {
  const b = parse({ email: optional(email), password: optional(password) }, req.body);
  if (!b.email && !b.password) throw new ApiError(400, "Nothing to change");
  const hash = b.password ? await bcrypt.hash(b.password, 10) : null;
  return one("UPDATE users SET email = coalesce($2, email), password = coalesce($3, password) WHERE username = $1 RETURNING username, email",
    [req.params.username, b.email ?? null, hash]);
}));

adminRouter.delete("/admin/users/:username", admin, handle(async (req) => {
  if (req.params.username === currentUser(req).username) throw new ApiError(409, "You cannot delete your own account");
  return one("DELETE FROM users WHERE username = $1 RETURNING username", [req.params.username]);
}));

// ---------- games, venues, sponsors ----------
// table and column names come only from this list, never from the request
const resources: Record<string, { table: string; key: string; keyRule: Rule<unknown>; columns: Record<string, Rule<unknown>> }> = {
  games: { table: "game", key: "game_name", keyRule: str(100),
    columns: { game_name: str(100), team_size: int(1, 20), category: str(50), publisher: str(100) } },
  venues: { table: "venue", key: "venue_id", keyRule: int(),
    columns: { venue_name: str(150), country: str(60), city: str(60), street: str(150) } },
  sponsors: { table: "sponsor", key: "sponsor_id", keyRule: int(),
    columns: { sponsor_name: str(100), email, industry: str(100) } },
};

for (const [name, { table, key, keyRule, columns }] of Object.entries(resources)) {
  const path = `/admin/${name}`;
  const id = (value: string) => parse({ id: keyRule }, { id: value }).id;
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
