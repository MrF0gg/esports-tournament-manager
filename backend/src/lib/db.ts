import type { PoolClient } from "pg";
import { pool } from "database";
import { ApiError } from "./errors.js";

/** Runs fn inside BEGIN/COMMIT on one connection; any error rolls everything back. */
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

/** The first row of the query, or 404. */
export async function one(sql: string, args: unknown[], missing = "Not found") {
  const { rows } = await pool.query(sql, args);
  if (!rows[0]) throw new ApiError(404, missing);
  return rows[0];
}

export const many = async (sql: string, args: unknown[] = []) => (await pool.query(sql, args)).rows;
