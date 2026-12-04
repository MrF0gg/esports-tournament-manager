import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "database";
import { ApiError, handle } from "../lib/errors.js";
import { email, oneOf, optional, parse, password, str, username } from "../lib/validate.js";
import { accountState, bannedError, currentUser, requireAuth, signToken } from "../middleware/auth.js";
import { checkAttempts, clearFailures, recordFailure } from "../middleware/rateLimit.js";

export const authRouter = Router();

// players and organizers sign up; admins can only be created by an admin
authRouter.post("/auth/signup", handle(async (req, res) => {
  const b = parse({
    username, email, password,
    role: optional(oneOf("player", "organizer")),
    organizationName: optional(str(100)),
  }, req.body);
  const role = b.role ?? "player";
  if (role === "organizer" && !b.organizationName) throw new ApiError(400, "organizationName is required for organizers");

  const hash = await bcrypt.hash(b.password, 10);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO users (username, email, password) VALUES ($1, $2, $3)", [b.username, b.email, hash]);
    if (role === "player") {
      await client.query("INSERT INTO player (username) VALUES ($1)", [b.username]);
      // every player is a member (without a team) until they become a leader
      await client.query("INSERT INTO member (username) VALUES ($1)", [b.username]);
    } else {
      await client.query("INSERT INTO organizer (username, organization_name) VALUES ($1, $2)", [b.username, b.organizationName]);
    }
    await client.query("COMMIT");
  } catch (e: any) {
    await client.query("ROLLBACK");
    if (e.code === "23505") throw new ApiError(409, "Username or email already in use");
    throw e;
  } finally {
    client.release();
  }
  res.status(201).json({ username: b.username, role });
}));

authRouter.post("/auth/login", handle(async (req) => {
  const b = parse({ username: str(50), password: str(200) }, req.body);
  // the password is checked exactly as typed, without trimming
  const typed = String(req.body.password);
  const key = `${req.ip}|${b.username}`;
  checkAttempts(key);

  const { rows } = await pool.query("SELECT password FROM users WHERE username = $1", [b.username]);
  if (!rows[0] || !(await bcrypt.compare(typed, rows[0].password))) {
    recordFailure(key);
    throw new ApiError(401, "Invalid username or password");
  }
  clearFailures(key);

  // keep the stored flag in step with the ban periods (a ban may have ended or started)
  await pool.query(`UPDATE users SET banned = EXISTS (SELECT 1 FROM banned_users b
    WHERE b.username = users.username AND now() BETWEEN b.start_date AND b.end_date) WHERE username = $1`, [b.username]);
  const account = await accountState(b.username);
  if (account.banned_until) throw bannedError(account.banned_until);
  if (!account.role) throw new ApiError(403, "This account has no role");

  const user = { username: b.username, role: account.role };
  return { token: signToken(user), ...user };
}));

// any logged-in user changes their OWN password; the current one is required
authRouter.post("/auth/change-password", requireAuth(), handle(async (req) => {
  const b = parse({ newPassword: password }, req.body);
  const { username: me } = currentUser(req);
  const key = `change|${me}`;
  checkAttempts(key);
  const { rows } = await pool.query("SELECT password FROM users WHERE username = $1", [me]);
  if (!(await bcrypt.compare(String(req.body.currentPassword ?? ""), rows[0].password))) {
    recordFailure(key);
    throw new ApiError(400, "Current password is incorrect");
  }
  clearFailures(key);
  await pool.query("CALL sp_change_password($1, $2)", [me, await bcrypt.hash(b.newPassword, 10)]);
}));
