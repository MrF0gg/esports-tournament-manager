import { config } from "./config.js"; // first: loads .env before the database connects
import express from "express";
import cors from "cors";
import { ApiError, errorHandler } from "./lib/errors.js";
import { callProcedure } from "./lib/procedure.js";
import { requestLog } from "./middleware/log.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { allianceRouter } from "./routes/alliances.js";
import { friendlyRouter } from "./routes/friendlies.js";
import { leaderRouter } from "./routes/leader.js";
import { organizerRouter } from "./routes/organizer.js";
import { playerRouter } from "./routes/player.js";
import { profileRouter } from "./routes/profile.js";
import { publicRouter } from "./routes/public.js";
import { reportsRouter } from "./routes/reports.js";
import { matchRouter } from "./routes/matches.js";
import { teamRouter } from "./routes/teams.js";
import { tournamentRouter } from "./routes/tournaments.js";

const app = express();
app.disable("x-powered-by");
app.use(requestLog);
app.use(cors({ origin: config.corsOrigins, exposedHeaders: ["x-total-count"] }));
app.use(express.json({ limit: "100kb" }));
app.use(publicRouter, tournamentRouter, matchRouter, teamRouter, allianceRouter, authRouter, profileRouter, playerRouter, leaderRouter, friendlyRouter, organizerRouter, adminRouter, reportsRouter);
app.use((_req, _res, next) => next(new ApiError(404, "Unknown route")));
app.use(errorHandler);

app.listen(config.port, () => console.log(`API listening on http://localhost:${config.port}`));

// when a tournament's start date arrives: reject registrations still waiting and draw it if it is not
// full yet (byes for the best seeds). Now, then every hour.
async function closeRegistrations() {
  try {
    const { p_rejected, p_drawn } = await callProcedure("sp_close_registrations", [null, null]);
    if (p_rejected > 0) console.log(`Rejected ${p_rejected} registration(s) for tournaments that have started`);
    if (p_drawn > 0) console.log(`Drew ${p_drawn} tournament(s) that started without filling every place`);
  } catch (e) {
    console.error("Could not close registrations:", e);
  }
}
void closeRegistrations();
setInterval(closeRegistrations, 60 * 60 * 1000).unref();
