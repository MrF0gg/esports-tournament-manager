import { Router } from "express";
import { pool } from "database";
import { accountEmail, assertUsernameFree, checkPassword, hashPassword, passwordStamp } from "../lib/accounts.js";
import { transaction } from "../lib/db.js";
import { callProcedure } from "../lib/procedure.js";
import { ApiError, handle } from "../lib/errors.js";
import { oneOf, optional, parse, password, secret, str, username } from "../lib/validate.js";
import { accountState, bannedError, currentUser, requireAuth, signToken } from "../middleware/auth.js";
import { checkAttempts, clearFailures, recordFailure } from "../middleware/rateLimit.js";

export const authRouter = Router();

// players and organizers sign up; admins can only be created by an admin
authRouter.post("/auth/signup", handle(async (req, res) => {
  const b = parse({
    username, email: accountEmail, password,
    role: optional(oneOf("player", "organizer")),
    organizationName: optional(str(100)),
  }, req.body);
  const role = b.role ?? "player";
  if ((role === "organizer") !== Boolean(b.organizationName)) {
    throw new ApiError(400, "organizationName is required for organizers and only for them");
  }

  const hash = await hashPassword(b.password);
  try {
    await transaction(async (db) => {
      await assertUsernameFree(b.username, db);
      await db.query("INSERT INTO users (username, email, password) VALUES ($1, $2, $3)", [b.username, b.email, hash]);
      if (role === "player") {
        await db.query("INSERT INTO player (username) VALUES ($1)", [b.username]);
        // every player is a member (without a team) until they become a leader
        await db.query("INSERT INTO member (username) VALUES ($1)", [b.username]);
      } else {
        await db.query("INSERT INTO organizer (username, organization_name) VALUES ($1, $2)", [b.username, b.organizationName]);
      }
    });
  } catch (e: any) {
    if (e.code === "23505") throw new ApiError(409, "Username or email already in use");
    throw e;
  }
  res.status(201).json({ username: b.username, role });
}));

authRouter.post("/auth/login", handle(async (req) => {
  const b = parse({ username: str(50), password: secret }, req.body);
  const key = `${req.ip}|${b.username}`;
  checkAttempts(key);

  const { rows } = await pool.query("SELECT password FROM users WHERE username = $1", [b.username]);
  // the hash is always compared first (even for unknown names), then the name must exist
  if (!(await checkPassword(b.password, rows[0]?.password)) || !rows[0]) {
    recordFailure(key);
    throw new ApiError(401, "Invalid username or password");
  }
  clearFailures(key);

  // keep the stored flag (an attribute of User in the design) in step with the ban periods
  await pool.query(`UPDATE users SET banned = EXISTS (SELECT 1 FROM banned_users b
    WHERE b.username = users.username AND now() BETWEEN b.start_date AND b.end_date) WHERE username = $1`, [b.username]);
  const account = (await accountState(b.username))!;
  if (account.bannedUntil) throw bannedError(account.bannedUntil);
  if (!account.role) throw new ApiError(403, "This account has no role");

  const user = { username: b.username, role: account.role };
  return { token: signToken(user, account.stamp), ...user };
}));

// any logged-in user changes their OWN password; the current one is required.
// Other sessions end; the response carries a new token for this one.
authRouter.post("/auth/change-password", requireAuth(), handle(async (req) => {
  const b = parse({ currentPassword: secret, newPassword: password }, req.body);
  const user = currentUser(req);
  const key = `change|${user.username}`;
  checkAttempts(key);
  const { rows } = await pool.query("SELECT password FROM users WHERE username = $1", [user.username]);
  if (!(await checkPassword(b.currentPassword, rows[0].password))) {
    recordFailure(key);
    throw new ApiError(400, "Current password is incorrect");
  }
  clearFailures(key);
  const hash = await hashPassword(b.newPassword);
  await callProcedure("sp_change_password", [user.username, hash]);
  return { token: signToken(user, passwordStamp(hash)), ...user };
}));
