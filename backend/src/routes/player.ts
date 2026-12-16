// Actions of a player without leadership (team member)
import { Router } from "express";
import { many, one } from "../lib/db.js";
import { handle } from "../lib/errors.js";
import { list } from "../lib/list.js";
import { procedureRoute } from "../lib/procedure.js";
import { bool, str } from "../lib/validate.js";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { matchSelect } from "./matches.js";

export const playerRouter = Router();

const player = requireAuth("player");

// own team, or the team a join request is waiting on
playerRouter.get("/player/team", player, handle(async (req) => {
  const [team] = await many(`
    SELECT t.team_name AS "name", x.status, x.leader AS "isLeader", l.username AS "leader",
           t.points, r.rank_name AS "rankName"
      FROM (SELECT team_name, 'accepted' AS status, true AS leader FROM leader WHERE username = $1
            UNION ALL
            SELECT team_name, status, false FROM member WHERE username = $1 AND team_name IS NOT NULL) x
      JOIN team t ON t.team_name = x.team_name
      JOIN rank r ON r.rank_id = t.rank
      LEFT JOIN leader l ON l.team_name = t.team_name`, [currentUser(req).username]);
  return { team: team ?? null };
}));

// matches the player is in the lineup of, or their current team plays
playerRouter.get("/player/matches", player, handle((req, res) => list(req, res, `
  SELECT x.*, EXISTS (SELECT 1 FROM players_in_match pm WHERE pm.match_id = x."id" AND pm.username = $1) AS "inLineup"
    FROM (${matchSelect}) AS x
   WHERE EXISTS (SELECT 1 FROM players_in_match pm WHERE pm.match_id = x."id" AND pm.username = $1)
      OR EXISTS (SELECT 1 FROM (SELECT team_name FROM leader WHERE username = $1
                                UNION ALL
                                SELECT team_name FROM member WHERE username = $1 AND status = 'accepted') mine
                  WHERE mine.team_name IN (x.team1, x.team2))`,
  ["scheduledTime", "status", "tournamentName", "game", "inLineup"], "scheduledTime", [currentUser(req).username])));

// the player's row of the performance report (there is no row until a match is finished)
playerRouter.get("/player/stats", player, handle((req) => one(`
  SELECT p.username, COALESCE(s.team_name, l.team_name, m.team_name) AS "teamName", p.points, r.rank_name AS "rankName",
         COALESCE(s.matches_played, 0)::int AS "matchesPlayed", COALESCE(s.matches_won, 0)::int AS "matchesWon",
         COALESCE(s.win_rate_pct, 0)::float8 AS "winRatePct",
         player_win_streak(p.username) AS "winStreak",
         streak_multiplier(player_win_streak(p.username) + 1)::float8 AS "nextWinMultiplier"
    FROM player p
    JOIN rank r ON r.rank_id = p.rank
    LEFT JOIN leader l ON l.username = p.username
    LEFT JOIN member m ON m.username = p.username AND m.status = 'accepted'
    LEFT JOIN rpt_d2_player_performance s ON s.username = p.username
   WHERE p.username = $1`, [currentUser(req).username])));

procedureRoute(playerRouter, "/player/teams", "player", "sp_create_team", { team: str(100) });
procedureRoute(playerRouter, "/player/join-requests", "player", "sp_request_join_team", { team: str(100) });
procedureRoute(playerRouter, "/player/team/leave", "player", "sp_leave_team", {});
// accepting joins the team and deletes all the player's other invites; declining deletes this one
procedureRoute(playerRouter, "/player/invites/respond", "player", "sp_respond_invite", { team: str(100), accept: bool });

// invites waiting for the player's answer
playerRouter.get("/player/invites", player, handle(async (req) => many(`
  SELECT i.team_name AS "team", l.username AS "leader", t.points, r.rank_name AS "rankName",
         team_player_count(t.team_name) AS "numberOfPlayers", i.created_at AS "invitedAt"
    FROM invite i JOIN team t USING (team_name) JOIN rank r ON r.rank_id = t.rank
    LEFT JOIN leader l ON l.team_name = t.team_name
   WHERE i.username = $1 ORDER BY i.created_at DESC`, [currentUser(req).username])));
