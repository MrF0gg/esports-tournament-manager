// Re-applies procedures and report views after migrating, so that edits to these two files
// also reach databases where drizzle already recorded them as applied. Both files are re-runnable.
import { readFileSync } from "node:fs";
import { pool } from "./index.js";

const client = await pool.connect();
try {
  await client.query("BEGIN");
  for (const file of ["0003_procedures.sql", "0005_report_views.sql"]) {
    const text = readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8");
    for (const statement of text.split("--> statement-breakpoint")) {
      if (statement.trim()) await client.query(statement);
    }
  }
  await client.query("COMMIT");
  console.log("Procedures and report views are up to date.");
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  client.release();
  await pool.end();
}
