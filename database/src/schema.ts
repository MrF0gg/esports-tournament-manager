import { sql } from "drizzle-orm";
import {
  pgTable,
  pgSequence,
  serial,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  date,
  numeric,
  primaryKey,
  check,
  unique,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * Schema derived from the team's ER diagrams (Figure 1: attributes, Figure 2: relationships).
 * Derived attributes in the ER (dotted ovals) are NOT stored; compute them in queries/reports:
 *   Team.Number_of_Players, Alliance.Number_of_Teams, Match.Number_of_Players,
 *   Tournament(Team/Alliance).Number_of_matches, Ban.Ban_Duration
 * Rank of a player/team/alliance is stored (see schema diagram) and kept in step with Points by a trigger.
 * Rules that need more than one row or table are triggers in migrations/0002_ranks_and_rules.sql.
 */

// ---------- RANK (the higher the id, the higher the rank, starting at 1) ----------
export const ranks = pgTable(
  "rank",
  {
    rankId: integer("rank_id").primaryKey(),
    rankName: varchar("rank_name", { length: 50 }).notNull().unique(),
    requiredPoints: integer("required_points").notNull().unique(),
  },
  (t) => [
    check("rank_id_pos", sql`${t.rankId} > 0`),
    check("rank_points_nonneg", sql`${t.requiredPoints} >= 0`),
  ],
);

// ---------- USER hierarchy (disjoint specialization: Admin | Player | Organizer) ----------
export const users = pgTable("users", {
  username: varchar("username", { length: 50 }).primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  password: text("password").notNull(), // bcrypt hash
  dateCreated: timestamp("date_created").defaultNow().notNull(),
  banned: boolean("banned").default(false).notNull(),
});

export const admins = pgTable("admin", {
  username: varchar("username", { length: 50 })
    .primaryKey()
    .references(() => users.username, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
  appointedDate: date("appointed_date").defaultNow().notNull(),
});

export const organizers = pgTable("organizer", {
  username: varchar("username", { length: 50 })
    .primaryKey()
    .references(() => users.username, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
  organizationName: varchar("organization_name", { length: 100 }).notNull(),
});

export const players = pgTable(
  "player",
  {
    username: varchar("username", { length: 50 })
      .primaryKey()
      .references(() => users.username, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    points: integer("points").default(0).notNull(),
    rankId: integer("rank")
      .default(1)
      .notNull()
      .references(() => ranks.rankId, { onUpdate: "cascade" }),
    // a deleted account keeps its row so past match results still name the player
    status: varchar("status", { length: 10 }).default("active").notNull(),
  },
  (t) => [
    check("players_points_nonneg", sql`${t.points} >= 0`),
    check("players_status_valid", sql`${t.status} IN ('active','deleted')`),
  ],
);

// ---------- Ban (Admin 1 --- N User) ----------
export const bans = pgTable(
  "banned_users",
  {
    username: varchar("username", { length: 50 })
      .notNull()
      .references(() => users.username, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    startDate: timestamp("start_date").notNull(),
    endDate: timestamp("end_date").notNull(),
    adminName: varchar("admin_name", { length: 50 })
      .notNull()
      .references(() => admins.username, { onUpdate: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.username, t.startDate] }),
    check("bans_dates_valid", sql`${t.endDate} > ${t.startDate}`),
  ],
);

// ---------- GAME, SPONSOR, PRIZE, VENUE, REFEREE ----------
export const games = pgTable(
  "game",
  {
    gameName: varchar("game_name", { length: 100 }).primaryKey(),
    teamSize: integer("team_size").notNull(),
    category: varchar("category", { length: 50 }).notNull(),
    publisher: varchar("publisher", { length: 100 }).notNull(),
  },
  (t) => [check("games_team_size_pos", sql`${t.teamSize} > 0`)],
);

export const sponsors = pgTable("sponsor", {
  sponsorId: serial("sponsor_id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  sponsorName: varchar("sponsor_name", { length: 100 }).notNull(),
  industry: varchar("industry", { length: 100 }).notNull(),
});

export const prizes = pgTable(
  "prize",
  {
    prizeId: serial("prize_id").primaryKey(),
    type: varchar("type", { length: 50 }).notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }), // cash prizes only
    description: text("description"),
  },
  (t) => [
    check("prizes_amount_nonneg", sql`${t.amount} >= 0`),
    check(
      "prizes_type_valid",
      sql`${t.type} IN ('Cash','Physical','Qualification')`,
    ),
    check(
      "prizes_amount_only_cash",
      sql`(${t.type} = 'Cash') = (${t.amount} IS NOT NULL)`,
    ),
    check(
      "prizes_description_required",
      sql`${t.type} = 'Cash' OR ${t.description} IS NOT NULL`,
    ),
  ],
);

// Venue.Location is a composite attribute (Country, City, Street) -> flattened
export const venues = pgTable("venue", {
  venueId: serial("venue_id").primaryKey(),
  venueName: varchar("venue_name", { length: 150 }).notNull(),
  country: varchar("country", { length: 60 }).notNull(),
  city: varchar("city", { length: 60 }).notNull(),
  street: varchar("street", { length: 150 }).notNull(),
});

// Referee Manages Game (N:1) - a referee specializes in a single game
export const referees = pgTable(
  "referee",
  {
    refereeId: serial("referee_id").primaryKey(),
    refereeName: varchar("referee_name", { length: 100 }).notNull(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    certificationLevel: integer("certification_level").notNull(),
    gameName: varchar("game", { length: 100 })
      .notNull()
      .references(() => games.gameName, { onUpdate: "cascade" }),
  },
  (t) => [
    check("referees_cert_range", sql`${t.certificationLevel} BETWEEN 1 AND 5`),
  ],
);

// ---------- TEAM / ALLIANCE ----------
// Team.alliance_name (Team N --- Joins --- 1 Alliance) and Alliance.leading_team
// (Team 1 --- Leads --- 1 Alliance, the founding team) reference each other.
export const teams = pgTable(
  "team",
  {
    teamName: varchar("team_name", { length: 100 }).primaryKey(),
    foundingDate: date("founding_date").notNull(),
    points: integer("points").default(0).notNull(),
    rankId: integer("rank")
      .default(1)
      .notNull()
      .references(() => ranks.rankId, { onUpdate: "cascade" }),
    allianceName: varchar("alliance_name", { length: 100 }).references(
      (): AnyPgColumn => alliances.allianceName,
      { onUpdate: "cascade", onDelete: "set null" },
    ),
    // join request approval by the alliance leader (not in the schema diagram)
    allianceStatus: varchar("alliance_status", { length: 20 }),
    // tournaments in which a losing placement costs no points (earned by a top-4 finish with 8+ places)
    lossProtection: integer("loss_protection").default(0).notNull(),
    // a disbanded team keeps its row (and history) but has no players and no alliance
    status: varchar("status", { length: 10 }).default("active").notNull(),
  },
  (t) => [
    check("teams_points_nonneg", sql`${t.points} >= 0`),
    check("teams_status_valid", sql`${t.status} IN ('active','disbanded')`),
    check("teams_loss_protection_nonneg", sql`${t.lossProtection} >= 0`),
    check(
      "teams_alliance_status_valid",
      sql`${t.allianceStatus} IN ('pending','accepted')`,
    ),
    check(
      "teams_alliance_status_together",
      sql`(${t.allianceName} IS NULL) = (${t.allianceStatus} IS NULL)`,
    ),
  ],
);

export const alliances = pgTable(
  "alliance",
  {
    allianceName: varchar("alliance_name", { length: 100 }).primaryKey(),
    foundingDate: date("founding_date").notNull(),
    points: integer("points").default(0).notNull(),
    rankId: integer("rank")
      .default(1)
      .notNull()
      .references(() => ranks.rankId, { onUpdate: "cascade" }),
    // only an active alliance has a leading team; a disbanded one keeps its row (and history) but no teams
    leadingTeam: varchar("leading_team", { length: 100 })
      .unique()
      .references((): AnyPgColumn => teams.teamName, { onUpdate: "cascade" }),
    lossProtection: integer("loss_protection").default(0).notNull(),
    status: varchar("status", { length: 10 }).default("active").notNull(),
  },
  (t) => [
    check("alliances_points_nonneg", sql`${t.points} >= 0`),
    check("alliances_status_valid", sql`${t.status} IN ('active','disbanded')`),
    check("alliances_leading_team_when_active", sql`(${t.status} = 'active') = (${t.leadingTeam} IS NOT NULL)`),
    check("alliances_loss_protection_nonneg", sql`${t.lossProtection} >= 0`),
  ],
);

// ---------- PLAYER hierarchy (disjoint: Member | Leader) ----------
// Member Belongs to Team (N:1, partial) with relationship attribute Status (join request approval).
// A player who is not a leader is a member; team and status stay NULL until they request a team.
export const members = pgTable(
  "member",
  {
    username: varchar("username", { length: 50 })
      .primaryKey()
      .references(() => players.username, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    teamName: varchar("team_name", { length: 100 }).references(
      () => teams.teamName,
      { onUpdate: "cascade" },
    ),
    status: varchar("status", { length: 20 }),
  },
  (t) => [
    check("members_status_valid", sql`${t.status} IN ('pending','accepted')`),
    check(
      "members_team_status_together",
      sql`(${t.teamName} IS NULL) = (${t.status} IS NULL)`,
    ),
  ],
);

// Leader Leads Team (1:1, total on both sides)
export const leaders = pgTable("leader", {
  username: varchar("username", { length: 50 })
    .primaryKey()
    .references(() => players.username, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
  teamName: varchar("team_name", { length: 100 })
    .notNull()
    .unique()
    .references(() => teams.teamName, { onUpdate: "cascade" }),
});

// Team Invites Player: a team leader invites a player who is not in a team. Accepting one invite (or having
// a join request accepted) deletes all of that player's invites.
export const invites = pgTable(
  "invite",
  {
    teamName: varchar("team_name", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade", onDelete: "cascade" }),
    username: varchar("username", { length: 50 })
      .notNull()
      .references(() => players.username, { onUpdate: "cascade", onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.teamName, t.username] })],
);

// Numbers for the names of deleted accounts: Deleted_Account_1, Deleted_Account_2, ...
export const deletedAccountSeq = pgSequence("deleted_account_seq");

// ---------- TOURNAMENT hierarchy (disjoint: Team Tournament | Alliance Tournament) ----------
export const tournaments = pgTable(
  "tournament",
  {
    tournamentId: serial("tournament_id").primaryKey(),
    tournamentName: varchar("tournament_name", { length: 150 }).notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    numberOfStages: integer("number_of_stages").notNull(),
    country: varchar("country", { length: 60 }).notNull(),
    // Tournament Has Rank (minimum rank required to register)
    minimumRank: integer("minimum_rank")
      .default(1)
      .notNull()
      .references(() => ranks.rankId, { onUpdate: "cascade" }),
    // Sponsor Sponsors Tournament (1 sponsor : N tournaments)
    sponsorId: integer("sponsor_id")
      .notNull()
      .references(() => sponsors.sponsorId, { onUpdate: "cascade" }),
    // Organizer Organizes Tournament (1 : N)
    organizerName: varchar("organizer_name", { length: 50 })
      .notNull()
      .references(() => organizers.username, { onUpdate: "cascade" }),
    // participants enter only through qualifier (sub) tournaments; no direct registration
    hasPrerequisites: boolean("has_prerequisites").default(false).notNull(),
  },
  (t) => [
    check("tournaments_dates_valid", sql`${t.endDate} >= ${t.startDate}`),
    check("tournaments_stages_pos", sql`${t.numberOfStages} > 0`),
  ],
);

// Tournament Requires Tournament: a main tournament has many sub tournaments,
// each sub tournament qualifies into one main tournament.
export const tournamentPrerequisites = pgTable(
  "tournament_prerequisites",
  {
    mainTournament: integer("main_tournament")
      .notNull()
      .references(() => tournaments.tournamentId, { onDelete: "cascade" }),
    subTournament: integer("sub_tournament")
      .primaryKey()
      .references(() => tournaments.tournamentId, { onDelete: "cascade" }),
    minPlacement: integer("min_placement").notNull(),
  },
  (t) => [
    check("prereq_distinct", sql`${t.mainTournament} <> ${t.subTournament}`),
    check("prereq_min_placement", sql`${t.minPlacement} BETWEEN 1 AND 3`),
  ],
);

// Team Tournament Has Game (N:1)
export const teamTournaments = pgTable("team_tournament", {
  tournamentId: integer("tournament_id")
    .primaryKey()
    .references(() => tournaments.tournamentId, { onDelete: "cascade" }),
  gameName: varchar("game_name", { length: 100 })
    .notNull()
    .references(() => games.gameName, { onUpdate: "cascade" }),
});

export const allianceTournaments = pgTable(
  "alliance_tournament",
  {
    tournamentId: integer("tournament_id")
      .primaryKey()
      .references(() => tournaments.tournamentId, { onDelete: "cascade" }),
    numberOfGames: integer("number_of_games").notNull(),
  },
  (t) => [
    // odd, so that two alliances can never tie
    check(
      "alliance_tournaments_games_odd",
      sql`${t.numberOfGames} >= 3 AND ${t.numberOfGames} % 2 = 1`,
    ),
  ],
);

// Alliance Tournament Has Game (M:N)
export const allianceTournamentGames = pgTable(
  "games_in_alliance_tournament",
  {
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => allianceTournaments.tournamentId, {
        onDelete: "cascade",
      }),
    gameName: varchar("game_name", { length: 100 })
      .notNull()
      .references(() => games.gameName, { onUpdate: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.tournamentId, t.gameName] })],
);

// Team In Team Tournament (M:N) attrs: Placement, Status
export const teamTournamentTeams = pgTable(
  "teams_in_tournament",
  {
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => teamTournaments.tournamentId, { onDelete: "cascade" }),
    teamName: varchar("team_name", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade" }),
    placement: integer("placement"),
    status: varchar("status", { length: 20 }).default("pending").notNull(),
    // set when the prizes are distributed
    pointsChange: integer("points_change"),
    protectionEarned: boolean("protection_earned").default(false).notNull(),
    protectionUsed: boolean("protection_used").default(false).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tournamentId, t.teamName] }),
    uniqueIndex("ttt_unique_podium")
      .on(t.tournamentId, t.placement)
      .where(sql`${t.placement} <= 3`),
    check(
      "ttt_status_valid",
      sql`${t.status} IN ('pending','approved','rejected')`,
    ),
    check(
      "ttt_placement_pos",
      sql`${t.placement} IS NULL OR ${t.placement} > 0`,
    ),
  ],
);

// Alliance In Alliance Tournament (M:N) attrs: Placement, Status
export const allianceTournamentAlliances = pgTable(
  "alliances_in_tournament",
  {
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => allianceTournaments.tournamentId, {
        onDelete: "cascade",
      }),
    allianceName: varchar("alliance_name", { length: 100 })
      .notNull()
      .references(() => alliances.allianceName, { onUpdate: "cascade" }),
    placement: integer("placement"),
    status: varchar("status", { length: 20 }).default("pending").notNull(),
    // set when the prizes are distributed
    pointsChange: integer("points_change"),
    protectionEarned: boolean("protection_earned").default(false).notNull(),
    protectionUsed: boolean("protection_used").default(false).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tournamentId, t.allianceName] }),
    uniqueIndex("ata_unique_podium")
      .on(t.tournamentId, t.placement)
      .where(sql`${t.placement} <= 3`),
    check(
      "ata_status_valid",
      sql`${t.status} IN ('pending','approved','rejected')`,
    ),
    check(
      "ata_placement_pos",
      sql`${t.placement} IS NULL OR ${t.placement} > 0`,
    ),
  ],
);

// Tournament In Prize (M:N) attrs: Placement, Status (top 3 get prizes)
export const tournamentPrizes = pgTable(
  "prizes_in_tournament",
  {
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournaments.tournamentId, { onDelete: "cascade" }),
    prizeId: integer("prize_id")
      .notNull()
      .references(() => prizes.prizeId, { onUpdate: "cascade" }),
    placement: integer("placement").notNull(),
    status: varchar("status", { length: 20 }).default("pending").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tournamentId, t.prizeId] }),
    unique("tournament_prizes_unique_prize").on(t.prizeId), // a prize belongs to one tournament
    unique("tournament_prizes_unique_placement").on(
      t.tournamentId,
      t.placement,
    ),
    check("tp_placement_top3", sql`${t.placement} BETWEEN 1 AND 3`),
    check("tp_status_valid", sql`${t.status} IN ('pending','distributed')`),
  ],
);

// ---------- MATCH ----------
// Tournament Has Match (1:N), Match In Venue (N:1), Referee Manages Match (1:N), Match Has Game (N:1)
export const matches = pgTable(
  "match",
  {
    matchId: serial("match_id").primaryKey(),
    matchName: varchar("match_name", { length: 150 }).notNull(),
    scheduledTime: timestamp("scheduled_time").notNull(),
    round: integer("round").notNull(),
    // the organizer marked it as played before its time, so a result can be recorded now
    completed: boolean("completed").default(false).notNull(),
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournaments.tournamentId, { onDelete: "cascade" }),
    venueId: integer("venue_id")
      .notNull()
      .references(() => venues.venueId, { onUpdate: "cascade" }),
    refereeId: integer("referee_id")
      .notNull()
      .references(() => referees.refereeId, { onUpdate: "cascade" }),
    gameName: varchar("game", { length: 100 })
      .notNull()
      .references(() => games.gameName, { onUpdate: "cascade" }),
  },
  (t) => [
    check("matches_round_pos", sql`${t.round} > 0`),
    // a match lasts 1 hour; overlaps of referees, venues and teams are blocked by triggers
  ],
);

// Team Joins Match: a match is between exactly two teams (Team1, Team2); Winner is set once played
export const teamsInMatch = pgTable(
  "teams_in_match",
  {
    matchId: integer("match_id")
      .primaryKey()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    team1: varchar("team1", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade" }),
    team2: varchar("team2", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade" }),
    winner: varchar("winner", { length: 100 }).references(
      () => teams.teamName,
      { onUpdate: "cascade" },
    ),
  },
  (t) => [
    check("teams_in_match_distinct", sql`${t.team1} <> ${t.team2}`),
    check(
      "teams_in_match_winner_valid",
      sql`${t.winner} IS NULL OR ${t.winner} IN (${t.team1}, ${t.team2})`,
    ),
  ],
);

// Player Join Match (M:N), assigned by the team leader
export const playerMatches = pgTable(
  "players_in_match",
  {
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    username: varchar("username", { length: 50 })
      .notNull()
      .references(() => players.username, { onUpdate: "cascade" }), // history blocks deletion
    // set when the result is recorded: whether the player's team won, and the points it gave them
    // (a win streak multiplies the win points, so a changed result undoes exactly this amount)
    won: boolean("won"),
    pointsChange: integer("points_change"),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.username] })],
);

// Leader Dispute Match (N:M) attrs: Status, Date, Description
export const disputes = pgTable(
  "dispute",
  {
    // the player who filed it, and the team it belongs to (it stays with the team after a change of
    // leader, and stays on record if the team is disbanded)
    leaderName: varchar("leader_name", { length: 50 })
      .notNull()
      .references(() => players.username, { onUpdate: "cascade" }),
    teamName: varchar("team_name", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade" }),
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    date: timestamp("date").defaultNow().notNull(),
    status: varchar("status", { length: 20 }).default("pending").notNull(),
    description: text("description").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.leaderName, t.matchId] }),
    check(
      "disputes_status_valid",
      sql`${t.status} IN ('pending','upheld','rejected')`,
    ),
  ],
);

// Friendly match: a leader of a Master-or-higher team invites any other team. No tournament, no points.
// Always played online. The host may start it early; the host records the winner and the invited team confirms it.
export const friendlyMatches = pgTable(
  "friendly_match",
  {
    friendlyId: serial("friendly_id").primaryKey(),
    hostTeam: varchar("host_team", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade", onDelete: "cascade" }),
    guestTeam: varchar("guest_team", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade", onDelete: "cascade" }),
    gameName: varchar("game", { length: 100 })
      .notNull()
      .references(() => games.gameName, { onUpdate: "cascade" }),
    scheduledTime: timestamp("scheduled_time").notNull(),
    status: varchar("status", { length: 20 }).default("invited").notNull(),
    started: boolean("started").default(false).notNull(),
    winner: varchar("winner", { length: 100 }).references(() => teams.teamName, { onUpdate: "cascade" }),
    resultStatus: varchar("result_status", { length: 20 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    check("friendly_distinct", sql`${t.hostTeam} <> ${t.guestTeam}`),
    check("friendly_status_valid", sql`${t.status} IN ('invited','accepted','declined','cancelled')`),
    check("friendly_result_status_valid", sql`${t.resultStatus} IS NULL OR ${t.resultStatus} IN ('proposed','confirmed')`),
    check("friendly_winner_valid", sql`${t.winner} IS NULL OR ${t.winner} IN (${t.hostTeam}, ${t.guestTeam})`),
    check("friendly_result_together", sql`(${t.winner} IS NULL) = (${t.resultStatus} IS NULL)`),
    check("friendly_result_when_accepted", sql`${t.winner} IS NULL OR ${t.status} = 'accepted'`),
    check("friendly_started_when_accepted", sql`NOT ${t.started} OR ${t.status} = 'accepted'`),
  ],
);

// Players In Friendly: each team's lineup for a friendly, set by its leader (filled in with the team's best
// players when the friendly is hosted or accepted). Only players still in the team count.
export const playersInFriendly = pgTable(
  "players_in_friendly",
  {
    friendlyId: integer("friendly_id")
      .notNull()
      .references(() => friendlyMatches.friendlyId, { onDelete: "cascade" }),
    username: varchar("username", { length: 50 })
      .notNull()
      .references(() => players.username, { onUpdate: "cascade", onDelete: "cascade" }),
    teamName: varchar("team_name", { length: 100 })
      .notNull()
      .references(() => teams.teamName, { onUpdate: "cascade", onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.friendlyId, t.username] })],
);
