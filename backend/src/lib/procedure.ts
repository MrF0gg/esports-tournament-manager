import { Router } from "express";
import { pool } from "database";
import { requireAuth, currentUser, type Role } from "../middleware/auth.js";
import { handle } from "./errors.js";
import { parse, type Rule } from "./validate.js";

/**
 * A POST route backed by a stored procedure that takes the logged-in username followed by the
 * schema's fields in order. The procedure itself checks ownership.
 */
export function procedureRoute(router: Router, path: string, role: Role, procedure: string, schema: Record<string, Rule<unknown>>) {
  router.post(path, requireAuth(role), handle(async (req) => {
    const body = parse(schema, req.body);
    const args = [currentUser(req).username, ...Object.keys(schema).map((f) => body[f] ?? null)];
    await pool.query(`CALL ${procedure}(${args.map((_, i) => "$" + (i + 1)).join(", ")})`, args);
  }));
}
