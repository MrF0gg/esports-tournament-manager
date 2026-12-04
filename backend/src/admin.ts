// Admin management of games, venues, sponsors and accounts
import { Router, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { pool } from "database";
import { requireAuth, currentUser } from "./auth.js";

export const adminRouter = Router();
const admin = requireAuth("admin");

const run = (fn: (req: Request) => Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    res.json(await fn(req));
  } catch (e: any) {
    if (e.code === "23503") return res.status(409).json({ error: "It is still used elsewhere, so it cannot be removed" });
    if (e.code === "23505") return res.status(409).json({ error: "It already exists" });
    res.status(400).json({ error: e.message });
  }
};
const one = async (sql: string, args: unknown[]) => {
  const { rows } = await pool.query(sql, args);
  if (!rows[0]) throw new Error("Not found");
  return rows[0];
};

// table and column names come only from this list, never from the request
const resources = {
  games: { table: "game", key: "game_name", columns: ["game_name", "team_size", "category", "publisher"] },
  venues: { table: "venue", key: "venue_id", columns: ["venue_name", "country", "city", "street"] },
  sponsors: { table: "sponsor", key: "sponsor_id", columns: ["sponsor_name", "email", "industry"] },
};

for (const [name, { table, key, columns }] of Object.entries(resources)) {
  const path = `/admin/${name}`;
  const given = (body: any) => columns.filter((c) => body?.[c] !== undefined);
  adminRouter.get(path, admin, run(async () => (await pool.query(`SELECT * FROM ${table} ORDER BY ${key}`)).rows));
  adminRouter.post(path, admin, run(async (req) => {
    const cols = given(req.body);
    return one(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((_, i) => "$" + (i + 1))}) RETURNING *`,
      cols.map((c) => req.body[c]));
  }));
  adminRouter.put(`${path}/:id`, admin, run(async (req) => {
    const cols = given(req.body);
    if (!cols.length) throw new Error("Nothing to change");
    return one(`UPDATE ${table} SET ${cols.map((c, i) => `${c} = $${i + 2}`)} WHERE ${key} = $1 RETURNING *`,
      [req.params.id, ...cols.map((c) => req.body[c])]);
  }));
  adminRouter.delete(`${path}/:id`, admin, run((req) => one(`DELETE FROM ${table} WHERE ${key} = $1 RETURNING *`, [req.params.id])));
}

adminRouter.get("/admin/users", admin, run(async () => (await pool.query(`
  SELECT u.username, u.email, u.date_created,
         CASE WHEN a.username IS NOT NULL THEN 'admin' WHEN o.username IS NOT NULL THEN 'organizer' ELSE 'player' END AS role,
         EXISTS (SELECT 1 FROM banned_users b WHERE b.username = u.username AND now() BETWEEN b.start_date AND b.end_date) AS banned
    FROM users u LEFT JOIN admin a USING (username) LEFT JOIN organizer o USING (username)
   ORDER BY u.username`)).rows));

adminRouter.put("/admin/users/:username", admin, run(async (req) => {
  const { email, password } = req.body ?? {};
  if (password !== undefined && String(password).length < 8) throw new Error("Password must be at least 8 characters");
  const hash = password === undefined ? null : await bcrypt.hash(String(password), 10);
  return one("UPDATE users SET email = coalesce($2, email), password = coalesce($3, password) WHERE username = $1 RETURNING username, email",
    [req.params.username, email ?? null, hash]);
}));

adminRouter.delete("/admin/users/:username", admin, run(async (req) => {
  if (req.params.username === currentUser(req).username) throw new Error("You cannot delete your own account");
  return one("DELETE FROM users WHERE username = $1 RETURNING username", [req.params.username]);
}));
