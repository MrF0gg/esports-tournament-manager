// The logged-in user's own account
import { Router } from "express";
import { pool } from "database";
import { accountEmail, passwordStamp } from "../lib/accounts.js";
import { transaction } from "../lib/db.js";
import { ApiError, handle } from "../lib/errors.js";
import { optional, parse, str, username } from "../lib/validate.js";
import { currentUser, requireAuth, signToken, type AuthUser } from "../middleware/auth.js";

export const profileRouter = Router();

// every response is built from the database, so it also reflects changes made since login
async function profile({ username, role }: AuthUser) {
  const { rows } = await pool.query(
    `SELECT u.username, u.email, u.date_created AS "dateCreated",
            o.organization_name AS "organizationName", a.appointed_date AS "appointedDate",
            p.points, r.rank_name AS "rankName",
            t.team_name AS "teamName",
            CASE WHEN l.username IS NOT NULL THEN 'accepted' ELSE m.status END AS "teamStatus",
            l.username IS NOT NULL AS "isTeamLeader",
            t.alliance_name AS "allianceName", t.alliance_status AS "allianceStatus",
            (l.username IS NOT NULL AND al.alliance_name IS NOT NULL) AS "isAllianceLeader"
       FROM users u
       LEFT JOIN admin a ON a.username = u.username
       LEFT JOIN organizer o ON o.username = u.username
       LEFT JOIN player p ON p.username = u.username
       LEFT JOIN rank r ON r.rank_id = p.rank
       LEFT JOIN leader l ON l.username = u.username
       LEFT JOIN member m ON m.username = u.username
       LEFT JOIN team t ON t.team_name = COALESCE(l.team_name, m.team_name)
       LEFT JOIN alliance al ON al.leading_team = t.team_name
      WHERE u.username = $1`,
    [username]);
  const row = rows[0];
  const base = { id: row.username, username: row.username, email: row.email, role, dateCreated: row.dateCreated };

  if (role === "admin") return { ...base, appointedDate: row.appointedDate };
  if (role === "organizer") return { ...base, organizationName: row.organizationName };
  return {
    ...base,
    points: row.points,
    rankName: row.rankName,
    team: row.teamName ? { name: row.teamName, status: row.teamStatus } : null,
    alliance: row.allianceName ? { name: row.allianceName, status: row.allianceStatus } : null,
    isTeamLeader: row.isTeamLeader,
    isAllianceLeader: row.isAllianceLeader,
  };
}

profileRouter.get("/me", requireAuth(), handle((req) => profile(currentUser(req))));

// only the fields that are sent change; the password has its own route.
// A new username reaches every table through ON UPDATE CASCADE; tokens carry the username,
// so the response then also has a new token (older sessions of this account end).
const update = handle(async (req) => {
  const user = currentUser(req);
  const b = parse({
    username: optional(username), email: optional(accountEmail), organizationName: optional(str(100)),
  }, req.body);
  if (b.organizationName && user.role !== "organizer") {
    throw new ApiError(400, "Only organizers have an organization name");
  }
  const rename = b.username !== undefined && b.username !== user.username;
  if (!rename && !b.email && !b.organizationName) throw new ApiError(400, "Nothing to change");

  let name = user.username;
  let token: string | undefined;
  try {
    await transaction(async (db) => {
      if (rename) {
        // another account with the same name in any letter case is taken; changing only the case of your own is fine
        const { rows } = await db.query("SELECT 1 FROM users WHERE lower(username) = lower($1) AND username <> $2",
          [b.username, user.username]);
        if (rows[0]) throw new ApiError(409, "Username already in use");
        const updated = await db.query<{ password: string }>(
          "UPDATE users SET username = $2 WHERE username = $1 RETURNING password", [user.username, b.username]);
        name = b.username!;
        token = signToken({ username: name, role: user.role }, passwordStamp(updated.rows[0].password));
      }
      if (b.email) await db.query("UPDATE users SET email = $2 WHERE username = $1", [name, b.email]);
      if (b.organizationName) {
        await db.query("UPDATE organizer SET organization_name = $2 WHERE username = $1", [name, b.organizationName]);
      }
    });
  } catch (e: any) {
    if (e.code === "23505") throw new ApiError(409, e.constraint === "users_email_unique" ? "Email already in use" : "Username already in use");
    throw e;
  }
  return { ...(await profile({ username: name, role: user.role })), ...(token ? { token } : {}) };
});
profileRouter.put("/me", requireAuth(), update);
profileRouter.patch("/me", requireAuth(), update);
