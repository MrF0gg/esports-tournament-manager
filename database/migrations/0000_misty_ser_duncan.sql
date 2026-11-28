CREATE TABLE "admins" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"appointed_date" date DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alliance_tournament_alliances" (
	"tournament_id" integer NOT NULL,
	"alliance_name" varchar(100) NOT NULL,
	"placement" integer,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "alliance_tournament_alliances_tournament_id_alliance_name_pk" PRIMARY KEY("tournament_id","alliance_name"),
	CONSTRAINT "ata_status_valid" CHECK ("alliance_tournament_alliances"."status" IN ('pending','approved','rejected')),
	CONSTRAINT "ata_placement_pos" CHECK ("alliance_tournament_alliances"."placement" IS NULL OR "alliance_tournament_alliances"."placement" > 0)
);
--> statement-breakpoint
CREATE TABLE "alliance_tournament_games" (
	"tournament_id" integer NOT NULL,
	"game_name" varchar(100) NOT NULL,
	CONSTRAINT "alliance_tournament_games_tournament_id_game_name_pk" PRIMARY KEY("tournament_id","game_name")
);
--> statement-breakpoint
CREATE TABLE "alliance_tournaments" (
	"tournament_id" integer PRIMARY KEY NOT NULL,
	"number_of_games" integer NOT NULL,
	CONSTRAINT "alliance_tournaments_games_pos" CHECK ("alliance_tournaments"."number_of_games" > 0)
);
--> statement-breakpoint
CREATE TABLE "alliances" (
	"alliance_name" varchar(100) PRIMARY KEY NOT NULL,
	"founding_date" date NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	"leading_team" varchar(100) NOT NULL,
	CONSTRAINT "alliances_leading_team_unique" UNIQUE("leading_team"),
	CONSTRAINT "alliances_rating_nonneg" CHECK ("alliances"."rating" >= 0)
);
--> statement-breakpoint
CREATE TABLE "bans" (
	"username" varchar(50) NOT NULL,
	"start_date" timestamp NOT NULL,
	"end_date" timestamp NOT NULL,
	"admin_name" varchar(50) NOT NULL,
	CONSTRAINT "bans_username_start_date_pk" PRIMARY KEY("username","start_date"),
	CONSTRAINT "bans_dates_valid" CHECK ("bans"."end_date" > "bans"."start_date")
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"username" varchar(50) NOT NULL,
	"match_id" integer NOT NULL,
	"date" timestamp DEFAULT now() NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "disputes_username_match_id_date_pk" PRIMARY KEY("username","match_id","date"),
	CONSTRAINT "disputes_status_valid" CHECK ("disputes"."status" IN ('pending','upheld','rejected'))
);
--> statement-breakpoint
CREATE TABLE "games" (
	"game_name" varchar(100) PRIMARY KEY NOT NULL,
	"team_size" integer NOT NULL,
	"category" varchar(50) NOT NULL,
	"publisher" varchar(100) NOT NULL,
	CONSTRAINT "games_team_size_pos" CHECK ("games"."team_size" > 0)
);
--> statement-breakpoint
CREATE TABLE "leaders" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"team_name" varchar(100) NOT NULL,
	CONSTRAINT "leaders_team_name_unique" UNIQUE("team_name")
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"match_id" serial PRIMARY KEY NOT NULL,
	"match_name" varchar(150) NOT NULL,
	"scheduled_time" timestamp NOT NULL,
	"round" integer NOT NULL,
	"result" text,
	"tournament_id" integer NOT NULL,
	"venue_id" integer NOT NULL,
	"referee_id" integer NOT NULL,
	"game_name" varchar(100) NOT NULL,
	CONSTRAINT "matches_venue_time_unique" UNIQUE("venue_id","scheduled_time"),
	CONSTRAINT "matches_referee_time_unique" UNIQUE("referee_id","scheduled_time"),
	CONSTRAINT "matches_round_pos" CHECK ("matches"."round" > 0)
);
--> statement-breakpoint
CREATE TABLE "members" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"team_name" varchar(100) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "members_status_valid" CHECK ("members"."status" IN ('pending','accepted'))
);
--> statement-breakpoint
CREATE TABLE "organizers" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"organization_name" varchar(100) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_matches" (
	"match_id" integer NOT NULL,
	"username" varchar(50) NOT NULL,
	CONSTRAINT "player_matches_match_id_username_pk" PRIMARY KEY("match_id","username")
);
--> statement-breakpoint
CREATE TABLE "players" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	CONSTRAINT "players_rating_nonneg" CHECK ("players"."rating" >= 0)
);
--> statement-breakpoint
CREATE TABLE "prizes" (
	"prize_id" serial PRIMARY KEY NOT NULL,
	"type" varchar(50) NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"description" text,
	CONSTRAINT "prizes_amount_nonneg" CHECK ("prizes"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "referees" (
	"referee_id" serial PRIMARY KEY NOT NULL,
	"referee_name" varchar(100) NOT NULL,
	"email" varchar(255) NOT NULL,
	"certification_level" integer NOT NULL,
	"game_name" varchar(100) NOT NULL,
	CONSTRAINT "referees_email_unique" UNIQUE("email"),
	CONSTRAINT "referees_cert_range" CHECK ("referees"."certification_level" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE "sponsors" (
	"sponsor_id" serial PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"sponsor_name" varchar(100) NOT NULL,
	"industry" varchar(100) NOT NULL,
	CONSTRAINT "sponsors_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "team_matches" (
	"match_id" integer NOT NULL,
	"team_name" varchar(100) NOT NULL,
	CONSTRAINT "team_matches_match_id_team_name_pk" PRIMARY KEY("match_id","team_name")
);
--> statement-breakpoint
CREATE TABLE "team_tournament_teams" (
	"tournament_id" integer NOT NULL,
	"team_name" varchar(100) NOT NULL,
	"placement" integer,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "team_tournament_teams_tournament_id_team_name_pk" PRIMARY KEY("tournament_id","team_name"),
	CONSTRAINT "ttt_status_valid" CHECK ("team_tournament_teams"."status" IN ('pending','approved','rejected')),
	CONSTRAINT "ttt_placement_pos" CHECK ("team_tournament_teams"."placement" IS NULL OR "team_tournament_teams"."placement" > 0)
);
--> statement-breakpoint
CREATE TABLE "team_tournaments" (
	"tournament_id" integer PRIMARY KEY NOT NULL,
	"game_name" varchar(100) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"team_name" varchar(100) PRIMARY KEY NOT NULL,
	"founding_date" date NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	"alliance_name" varchar(100),
	CONSTRAINT "teams_rating_nonneg" CHECK ("teams"."rating" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tournament_prizes" (
	"tournament_id" integer NOT NULL,
	"prize_id" integer NOT NULL,
	"placement" integer NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "tournament_prizes_tournament_id_prize_id_pk" PRIMARY KEY("tournament_id","prize_id"),
	CONSTRAINT "tournament_prizes_unique_placement" UNIQUE("tournament_id","placement"),
	CONSTRAINT "tp_placement_top3" CHECK ("tournament_prizes"."placement" BETWEEN 1 AND 3),
	CONSTRAINT "tp_status_valid" CHECK ("tournament_prizes"."status" IN ('pending','distributed'))
);
--> statement-breakpoint
CREATE TABLE "tournaments" (
	"tournament_id" serial PRIMARY KEY NOT NULL,
	"tournament_name" varchar(150) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"number_of_stages" integer NOT NULL,
	"country" varchar(60) NOT NULL,
	"minimum_rank" integer DEFAULT 0 NOT NULL,
	"sponsor_id" integer NOT NULL,
	"organizer_name" varchar(50) NOT NULL,
	CONSTRAINT "tournaments_dates_valid" CHECK ("tournaments"."end_date" >= "tournaments"."start_date"),
	CONSTRAINT "tournaments_stages_pos" CHECK ("tournaments"."number_of_stages" > 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"password" text NOT NULL,
	"date_created" timestamp DEFAULT now() NOT NULL,
	"banned" boolean DEFAULT false NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"venue_id" serial PRIMARY KEY NOT NULL,
	"venue_name" varchar(150) NOT NULL,
	"country" varchar(60) NOT NULL,
	"city" varchar(60) NOT NULL,
	"street" varchar(150) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admins" ADD CONSTRAINT "admins_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliance_tournament_alliances" ADD CONSTRAINT "alliance_tournament_alliances_tournament_id_alliance_tournaments_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."alliance_tournaments"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alliance_tournament_alliances" ADD CONSTRAINT "alliance_tournament_alliances_alliance_name_alliances_alliance_name_fk" FOREIGN KEY ("alliance_name") REFERENCES "public"."alliances"("alliance_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliance_tournament_games" ADD CONSTRAINT "alliance_tournament_games_tournament_id_alliance_tournaments_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."alliance_tournaments"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alliance_tournament_games" ADD CONSTRAINT "alliance_tournament_games_game_name_games_game_name_fk" FOREIGN KEY ("game_name") REFERENCES "public"."games"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliance_tournaments" ADD CONSTRAINT "alliance_tournaments_tournament_id_tournaments_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alliances" ADD CONSTRAINT "alliances_leading_team_teams_team_name_fk" FOREIGN KEY ("leading_team") REFERENCES "public"."teams"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "bans" ADD CONSTRAINT "bans_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "bans" ADD CONSTRAINT "bans_admin_name_admins_username_fk" FOREIGN KEY ("admin_name") REFERENCES "public"."admins"("username") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_username_leaders_username_fk" FOREIGN KEY ("username") REFERENCES "public"."leaders"("username") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_match_id_matches_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("match_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaders" ADD CONSTRAINT "leaders_username_players_username_fk" FOREIGN KEY ("username") REFERENCES "public"."players"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "leaders" ADD CONSTRAINT "leaders_team_name_teams_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."teams"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_tournament_id_tournaments_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_venue_id_venues_venue_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("venue_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_referee_id_referees_referee_id_fk" FOREIGN KEY ("referee_id") REFERENCES "public"."referees"("referee_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_game_name_games_game_name_fk" FOREIGN KEY ("game_name") REFERENCES "public"."games"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_username_players_username_fk" FOREIGN KEY ("username") REFERENCES "public"."players"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_team_name_teams_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."teams"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "organizers" ADD CONSTRAINT "organizers_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "player_matches" ADD CONSTRAINT "player_matches_match_id_matches_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("match_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_matches" ADD CONSTRAINT "player_matches_username_players_username_fk" FOREIGN KEY ("username") REFERENCES "public"."players"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "referees" ADD CONSTRAINT "referees_game_name_games_game_name_fk" FOREIGN KEY ("game_name") REFERENCES "public"."games"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "team_matches" ADD CONSTRAINT "team_matches_match_id_matches_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("match_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_matches" ADD CONSTRAINT "team_matches_team_name_teams_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."teams"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "team_tournament_teams" ADD CONSTRAINT "team_tournament_teams_tournament_id_team_tournaments_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."team_tournaments"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tournament_teams" ADD CONSTRAINT "team_tournament_teams_team_name_teams_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."teams"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "team_tournaments" ADD CONSTRAINT "team_tournaments_tournament_id_tournaments_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tournaments" ADD CONSTRAINT "team_tournaments_game_name_games_game_name_fk" FOREIGN KEY ("game_name") REFERENCES "public"."games"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_alliance_name_alliances_alliance_name_fk" FOREIGN KEY ("alliance_name") REFERENCES "public"."alliances"("alliance_name") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tournament_prizes" ADD CONSTRAINT "tournament_prizes_tournament_id_tournaments_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_prizes" ADD CONSTRAINT "tournament_prizes_prize_id_prizes_prize_id_fk" FOREIGN KEY ("prize_id") REFERENCES "public"."prizes"("prize_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_sponsor_id_sponsors_sponsor_id_fk" FOREIGN KEY ("sponsor_id") REFERENCES "public"."sponsors"("sponsor_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_organizer_name_organizers_username_fk" FOREIGN KEY ("organizer_name") REFERENCES "public"."organizers"("username") ON DELETE no action ON UPDATE cascade;