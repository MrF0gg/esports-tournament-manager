import { Router, type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "database";

export type Role = "admin" | "organizer" | "player";
export interface AuthUser { username: string; role: Role }

const secret = () => process.env.JWT_SECRET || "dev-secret-change-me";

export const authRouter = Router();

async function roleOf(username: string): Promise<Role | null> {
  const { rows } = await pool.query(
    `SELECT CASE WHEN EXISTS (SELECT 1 FROM admin WHERE username = $1) THEN 'admin'
                 WHEN EXISTS (SELECT 1 FROM organizer WHERE username = $1) THEN 'organizer'
                 WHEN EXISTS (SELECT 1 FROM player WHERE username = $1) THEN 'player' END AS role`,
    [username],
  );
  return rows[0].role;
}

// ---- Sign up (players and organizers; admins can only be created by an admin) ----
authRouter.post("/auth/signup", async (req, res) => {
  const { username, email, password, role = "player", organizationName } = req.body ?? {};
  if (!username || !email || !password) return res.status(400).json({ error: "username, email and password are required" });
  if (String(password).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
  if (!["player", "organizer"].includes(role)) return res.status(400).json({ error: "Role must be player or organizer" });
  if (role === "organizer" && !organizationName) return res.status(400).json({ error: "organizationName is required for organizers" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO users (username, email, password) VALUES ($1, $2, $3)",
      [username, email, await bcrypt.hash(password, 10)]);
    if (role === "player") {
      await client.query("INSERT INTO player (username) VALUES ($1)", [username]);
      // every player is a member (without a team) until they become a leader
      await client.query("INSERT INTO member (username) VALUES ($1)", [username]);
    } else await client.query("INSERT INTO organizer (username, organization_name) VALUES ($1, $2)", [username, organizationName]);
    await client.query("COMMIT");
    res.status(201).json({ username, role });
  } catch (e: any) {
    await client.query("ROLLBACK");
    if (e.code === "23505") return res.status(409).json({ error: "Username or email already in use" });
    res.status(400).json({ error: e.message });
  } finally {
    client.release();
  }
});

// ---- Login ----
authRouter.post("/auth/login", async (req, res) => {
  const { username, password } = req.body ?? {};
  const { rows } = await pool.query("SELECT username, password FROM users WHERE username = $1", [username]);
  if (!rows[0] || !(await bcrypt.compare(String(password ?? ""), rows[0].password))) {
    return res.status(401).json({ error: "Invalid username or password" });
  }
  // keep the stored flag in step with the ban periods (a ban may have ended or started)
  await pool.query(`UPDATE users SET banned = EXISTS (SELECT 1 FROM banned_users b
    WHERE b.username = users.username AND now() BETWEEN b.start_date AND b.end_date) WHERE username = $1`, [username]);
  const ban = await pool.query(
    "SELECT end_date FROM banned_users WHERE username = $1 AND now() BETWEEN start_date AND end_date", [username]);
  if (ban.rows[0]) return res.status(403).json({ error: `Account banned until ${ban.rows[0].end_date.toISOString()}` });

  const role = (await roleOf(username))!;
  const token = jwt.sign({ username, role } satisfies AuthUser, secret(), { expiresIn: "8h" });
  res.json({ token, username, role });
});

// ---- Middleware ----
export const requireAuth = (...roles: Role[]) => (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization ?? "";
  try {
    const user = jwt.verify(header.replace(/^Bearer /, ""), secret()) as AuthUser;
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ error: "Forbidden for your role" });
    (req as any).user = user;
    next();
  } catch {
    res.status(401).json({ error: "Authentication required" });
  }
};
export const currentUser = (req: Request) => (req as any).user as AuthUser;
