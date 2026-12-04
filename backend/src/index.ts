import { config } from "dotenv";
config({ path: "../.env" });
import express from "express";
import cors from "cors";
import { db, tournaments } from "database";
import { router } from "./routes.js";
import { authRouter } from "./auth.js";
import { adminRouter } from "./admin.js";

const app = express();
app.use(cors());
app.use(express.json());
app.use(authRouter);
app.use(router);
app.use(adminRouter);

app.get("/health", (_req, res) => res.json({ ok: true }));

// Refine simple-rest compatible list endpoint
app.get("/tournaments", async (_req, res) => {
  const rows = await db.select().from(tournaments);
  res.setHeader("x-total-count", rows.length);
  res.setHeader("Access-Control-Expose-Headers", "x-total-count");
  res.json(rows.map((r) => ({ id: r.tournamentId, ...r })));
});

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
