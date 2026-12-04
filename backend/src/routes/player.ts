// Actions of a player without leadership (team member)
import { Router } from "express";
import { procedureRoute } from "../lib/procedure.js";
import { str } from "../lib/validate.js";

export const playerRouter = Router();

procedureRoute(playerRouter, "/player/teams", "player", "sp_create_team", { team: str(100) });
procedureRoute(playerRouter, "/player/join-requests", "player", "sp_request_join_team", { team: str(100) });
procedureRoute(playerRouter, "/player/team/leave", "player", "sp_leave_team", {});
