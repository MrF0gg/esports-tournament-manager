import type { Request, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { pool } from "database";
import { config } from "../config.js";
import { ApiError } from "../lib/errors.js";

export type Role = "admin" | "organizer" | "player";
export interface AuthUser { username: string; role: Role }

export const signToken = (user: AuthUser) => jwt.sign(user, config.jwtSecret, { expiresIn: "8h", algorithm: "HS256" });

/** The account's current role and ban, read from the database. */
export async function accountState(username: string) {
  const { rows } = await pool.query<{ role: Role | null; banned_until: Date | null }>(
    `SELECT CASE WHEN EXISTS (SELECT 1 FROM admin a WHERE a.username = u.username) THEN 'admin'
                 WHEN EXISTS (SELECT 1 FROM organizer o WHERE o.username = u.username) THEN 'organizer'
                 WHEN EXISTS (SELECT 1 FROM player p WHERE p.username = u.username) THEN 'player' END AS role,
            (SELECT max(end_date) FROM banned_users b
              WHERE b.username = u.username AND now() BETWEEN b.start_date AND b.end_date) AS banned_until
       FROM users u WHERE u.username = $1`,
    [username],
  );
  return rows[0];
}

export const bannedError = (until: Date) => new ApiError(403, `Account banned until ${until.toISOString()}`);

// The token only identifies the user: existence, role and bans are checked on every request.
export const requireAuth = (...roles: Role[]): RequestHandler => async (req, _res, next) => {
  try {
    let name: string;
    try {
      const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
      name = (jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] }) as AuthUser).username;
    } catch {
      throw new ApiError(401, "Authentication required");
    }
    const account = await accountState(name);
    if (!account?.role) throw new ApiError(401, "This account no longer exists");
    if (account.banned_until) throw bannedError(account.banned_until);
    if (roles.length && !roles.includes(account.role)) throw new ApiError(403, "Forbidden for your role");
    (req as any).user = { username: name, role: account.role } satisfies AuthUser;
    next();
  } catch (e) {
    next(e);
  }
};

export const currentUser = (req: Request) => (req as any).user as AuthUser;
