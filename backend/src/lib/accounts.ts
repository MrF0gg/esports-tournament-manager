// Password hashing and account checks shared by sign-up, login, profile and admin routes
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { PoolClient } from "pg";
import { pool } from "database";
import { ApiError } from "./errors.js";
import { email } from "./validate.js";

/** An account email, kept in lower case so the same address cannot be registered twice with different capitals. */
export const accountEmail = (v: unknown) => email(v).toLowerCase();

const COST = 10;
// compared against when the username does not exist, so a wrong username takes as long as a wrong password
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", COST);

export const hashPassword = (plain: string) => bcrypt.hash(plain, COST);
export const checkPassword = (plain: string, hash: string | undefined) => bcrypt.compare(plain, hash ?? DUMMY_HASH);

/** A short fingerprint of the stored hash: tokens carry it, so changing the password ends older sessions. */
export const passwordStamp = (hash: string) => createHash("sha256").update(hash).digest("base64url").slice(0, 16);

/** Usernames must differ by more than letter case ("Admin" next to "admin" would invite impersonation). */
export async function assertUsernameFree(username: string, db: Pick<PoolClient, "query"> = pool) {
  const { rows } = await db.query("SELECT 1 FROM users WHERE lower(username) = lower($1)", [username]);
  if (rows[0]) throw new ApiError(409, "Username already in use");
}
