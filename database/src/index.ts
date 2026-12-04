import { config } from "dotenv";
config({ path: "../.env" });
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

// All times are UTC: the session runs in UTC, timestamps without a zone are read as UTC,
// and plain dates stay as YYYY-MM-DD text instead of turning into local midnight.
pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, (v) => new Date(v.replace(" ", "T") + "Z"));
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, options: "-c timezone=UTC" });
// a dropped idle connection must not stop the server
pool.on("error", (e) => console.error("database connection", e.message));
export const db = drizzle(pool, { schema });
export * from "./schema.js";
