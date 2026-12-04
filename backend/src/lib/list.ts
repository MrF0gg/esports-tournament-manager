// List responses in the format @refinedev/simple-rest uses:
// ?_start=0&_end=10&_sort=name&_order=asc&field=value&field_like=text, total in x-total-count.
import type { Request, Response } from "express";
import { pool } from "database";
import { ApiError } from "./errors.js";

const MAX_ROWS = 500;
const DEFAULT_ROWS = 100;

/**
 * @param source SQL (without ORDER BY) whose column names are the ones the client sees
 * @param columns the columns that may be sorted and filtered; nothing else reaches the SQL
 * @param sourceArgs values for any $1, $2... placeholders used inside source
 */
export async function list(req: Request, res: Response, source: string, columns: string[], defaultSort = columns[0],
  sourceArgs: unknown[] = []) {
  const q = req.query as Record<string, unknown>;
  const text = (key: string) => (typeof q[key] === "string" ? (q[key] as string) : undefined);
  const whole = (key: string, fallback: number) => {
    const v = text(key);
    if (v === undefined) return fallback;
    if (!/^\d{1,9}$/.test(v)) throw new ApiError(400, `${key} must be a whole number`);
    return Number(v);
  };

  const args: unknown[] = [...sourceArgs];
  const where: string[] = [];
  for (const column of columns) {
    const exact = text(column);
    if (exact !== undefined) where.push(`"${column}"::text = $${args.push(exact)}`);
    const like = text(`${column}_like`);
    if (like !== undefined) where.push(`"${column}"::text ILIKE $${args.push(`%${like.replace(/[\\%_]/g, "\\$&")}%`)}`);
  }

  // "-column" in the default sort means descending
  const defaults = defaultSort.split(",").map((c) => ({ column: c.replace(/^-/, ""), order: c.startsWith("-") ? "desc" : "asc" }));
  const requested = text("_sort")?.split(",");
  const sorts = requested ?? defaults.map((d) => d.column);
  const orders = text("_order")?.split(",") ?? (requested ? [] : defaults.map((d) => d.order));
  const orderBy = sorts.map((name, i) => {
    const column = name === "id" && !columns.includes("id") ? defaults[0].column : name;
    if (!columns.includes(column)) throw new ApiError(400, `Cannot sort by ${name}`);
    return `"${column}" ${orders[i]?.toLowerCase() === "desc" ? "DESC" : "ASC"}`;
  });

  const start = whole("_start", 0);
  const limit = Math.min(Math.max(whole("_end", start + DEFAULT_ROWS) - start, 0), MAX_ROWS);
  const filtered = `SELECT * FROM (${source}) AS src${where.length ? ` WHERE ${where.join(" AND ")}` : ""}`;

  const total = await pool.query(`SELECT count(*)::int AS n FROM (${filtered}) AS counted`, args);
  const { rows } = await pool.query(
    `${filtered} ORDER BY ${orderBy.join(", ")} LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
    [...args, limit, start],
  );
  res.setHeader("x-total-count", total.rows[0].n);
  return rows;
}
