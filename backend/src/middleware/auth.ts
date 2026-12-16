import type { Request, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { pool } from "database";
import { config } from "../config.js";
import { passwordStamp } from "../lib/accounts.js";
import { ApiError } from "../lib/errors.js";

export type Role = "admin" | "organizer" | "player";
export interface AuthUser { username: string; role: Role }
interface TokenClaims extends AuthUser { pwd: string }

/** The account as stored now: role, active ban, whether the player deleted it, and password fingerprint. */
export async function accountState(username: string) {
  const { rows } = await pool.query<{ role: Role | null; banned_until: Date | null; deleted: boolean; password: string }>(
    `SELECT CASE WHEN EXISTS (SELECT 1 FROM admin a WHERE a.username = u.username) THEN 'admin'
                 WHEN EXISTS (SELECT 1 FROM organizer o WHERE o.username = u.username) THEN 'organizer'
                 WHEN EXISTS (SELECT 1 FROM player p WHERE p.username = u.username) THEN 'player' END AS role,
            (SELECT max(end_date) FROM banned_users b
              WHERE b.username = u.username AND now() BETWEEN b.start_date AND b.end_date) AS banned_until,
            EXISTS (SELECT 1 FROM player p WHERE p.username = u.username AND p.status = 'deleted') AS deleted,
            u.password
       FROM users u WHERE u.username = $1`,
    [username],
  );
  const row = rows[0];
  return row && { role: row.role, bannedUntil: row.banned_until, deleted: row.deleted, stamp: passwordStamp(row.password) };
}

export const signToken = (user: AuthUser, stamp: string) =>
  jwt.sign({ ...user, pwd: stamp } satisfies TokenClaims, config.jwtSecret, { expiresIn: "8h", algorithm: "HS256" });

export const bannedError = (until: Date) => new ApiError(403, `Account banned until ${until.toISOString()}`);

// The token only identifies the user: existence, role, bans and password changes are checked on every request.
export const requireAuth = (...roles: Role[]): RequestHandler => async (req, _res, next) => {
  try {
    let claims: TokenClaims;
    try {
      const token = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? "";
      claims = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] }) as TokenClaims;
    } catch {
      throw new ApiError(401, "Authentication required");
    }
    const account = await accountState(claims.username);
    if (!account?.role || account.deleted) throw new ApiError(401, "This account no longer exists");
    if (account.stamp !== claims.pwd) throw new ApiError(401, "The password was changed, please log in again");
    if (account.bannedUntil) throw bannedError(account.bannedUntil);
    if (roles.length && !roles.includes(account.role)) throw new ApiError(403, "Forbidden for your role");
    (req as any).user = { username: claims.username, role: account.role } satisfies AuthUser;
    next();
  } catch (e) {
    next(e);
  }
};

export const currentUser = (req: Request) => (req as any).user as AuthUser;
