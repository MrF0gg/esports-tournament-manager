CREATE TABLE "admin" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"appointed_date" date DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alliances_in_tournament" (
	"tournament_id" integer NOT NULL,
	"alliance_name" varchar(100) NOT NULL,
	"placement" integer,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "alliances_in_tournament_tournament_id_alliance_name_pk" PRIMARY KEY("tournament_id","alliance_name"),
	CONSTRAINT "ata_status_valid" CHECK ("alliances_in_tournament"."status" IN ('pending','approved','rejected')),
	CONSTRAINT "ata_placement_pos" CHECK ("alliances_in_tournament"."placement" IS NULL OR "alliances_in_tournament"."placement" > 0)
);
--> statement-breakpoint
CREATE TABLE "games_in_alliance_tournament" (
	"tournament_id" integer NOT NULL,
	"game_name" varchar(100) NOT NULL,
	CONSTRAINT "games_in_alliance_tournament_tournament_id_game_name_pk" PRIMARY KEY("tournament_id","game_name")
);
--> statement-breakpoint
CREATE TABLE "alliance_tournament" (
	"tournament_id" integer PRIMARY KEY NOT NULL,
	"number_of_games" integer NOT NULL,
	CONSTRAINT "alliance_tournaments_games_pos" CHECK ("alliance_tournament"."number_of_games" > 0)
);
--> statement-breakpoint
CREATE TABLE "alliance" (
	"alliance_name" varchar(100) PRIMARY KEY NOT NULL,
	"founding_date" date NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"rank" integer DEFAULT 1 NOT NULL,
	"leading_team" varchar(100) NOT NULL,
	CONSTRAINT "alliance_leading_team_unique" UNIQUE("leading_team"),
	CONSTRAINT "alliances_points_nonneg" CHECK ("alliance"."points" >= 0)
);
--> statement-breakpoint
CREATE TABLE "banned_users" (
	"username" varchar(50) NOT NULL,
	"start_date" timestamp NOT NULL,
	"end_date" timestamp NOT NULL,
	"admin_name" varchar(50) NOT NULL,
	CONSTRAINT "banned_users_username_start_date_pk" PRIMARY KEY("username","start_date"),
	CONSTRAINT "bans_dates_valid" CHECK ("banned_users"."end_date" > "banned_users"."start_date")
);
--> statement-breakpoint
CREATE TABLE "dispute" (
	"leader_name" varchar(50) NOT NULL,
	"match_id" integer NOT NULL,
	"date" timestamp DEFAULT now() NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "dispute_leader_name_match_id_pk" PRIMARY KEY("leader_name","match_id"),
	CONSTRAINT "disputes_status_valid" CHECK ("dispute"."status" IN ('pending','upheld','rejected'))
);
--> statement-breakpoint
CREATE TABLE "game" (
	"game_name" varchar(100) PRIMARY KEY NOT NULL,
	"team_size" integer NOT NULL,
	"category" varchar(50) NOT NULL,
	"publisher" varchar(100) NOT NULL,
	CONSTRAINT "games_team_size_pos" CHECK ("game"."team_size" > 0)
);
--> statement-breakpoint
CREATE TABLE "leader" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"team_name" varchar(100) NOT NULL,
	CONSTRAINT "leader_team_name_unique" UNIQUE("team_name")
);
--> statement-breakpoint
CREATE TABLE "match" (
	"match_id" serial PRIMARY KEY NOT NULL,
	"match_name" varchar(150) NOT NULL,
	"scheduled_time" timestamp NOT NULL,
	"round" integer NOT NULL,
	"tournament_id" integer NOT NULL,
	"venue_id" integer NOT NULL,
	"referee_id" integer NOT NULL,
	"game" varchar(100) NOT NULL,
	CONSTRAINT "matches_referee_time_unique" UNIQUE("referee_id","scheduled_time"),
	CONSTRAINT "matches_round_pos" CHECK ("match"."round" > 0)
);
--> statement-breakpoint
CREATE TABLE "member" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"team_name" varchar(100),
	"status" varchar(20),
	CONSTRAINT "members_status_valid" CHECK ("member"."status" IN ('pending','accepted')),
	CONSTRAINT "members_team_status_together" CHECK (("member"."team_name" IS NULL) = ("member"."status" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "organizer" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"organization_name" varchar(100) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "players_in_match" (
	"match_id" integer NOT NULL,
	"username" varchar(50) NOT NULL,
	CONSTRAINT "players_in_match_match_id_username_pk" PRIMARY KEY("match_id","username")
);
--> statement-breakpoint
CREATE TABLE "player" (
	"username" varchar(50) PRIMARY KEY NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"rank" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "players_points_nonneg" CHECK ("player"."points" >= 0)
);
--> statement-breakpoint
CREATE TABLE "prize" (
	"prize_id" serial PRIMARY KEY NOT NULL,
	"type" varchar(50) NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"description" text,
	CONSTRAINT "prizes_amount_nonneg" CHECK ("prize"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "rank" (
	"rank_id" integer PRIMARY KEY NOT NULL,
	"rank_name" varchar(50) NOT NULL,
	"required_points" integer NOT NULL,
	CONSTRAINT "rank_rank_name_unique" UNIQUE("rank_name"),
	CONSTRAINT "rank_required_points_unique" UNIQUE("required_points"),
	CONSTRAINT "rank_id_pos" CHECK ("rank"."rank_id" > 0),
	CONSTRAINT "rank_points_nonneg" CHECK ("rank"."required_points" >= 0)
);
--> statement-breakpoint
CREATE TABLE "referee" (
	"referee_id" serial PRIMARY KEY NOT NULL,
	"referee_name" varchar(100) NOT NULL,
	"email" varchar(255) NOT NULL,
	"certification_level" integer NOT NULL,
	"game" varchar(100) NOT NULL,
	CONSTRAINT "referee_email_unique" UNIQUE("email"),
	CONSTRAINT "referees_cert_range" CHECK ("referee"."certification_level" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE "sponsor" (
	"sponsor_id" serial PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"sponsor_name" varchar(100) NOT NULL,
	"industry" varchar(100) NOT NULL,
	CONSTRAINT "sponsor_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "teams_in_tournament" (
	"tournament_id" integer NOT NULL,
	"team_name" varchar(100) NOT NULL,
	"placement" integer,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "teams_in_tournament_tournament_id_team_name_pk" PRIMARY KEY("tournament_id","team_name"),
	CONSTRAINT "ttt_status_valid" CHECK ("teams_in_tournament"."status" IN ('pending','approved','rejected')),
	CONSTRAINT "ttt_placement_pos" CHECK ("teams_in_tournament"."placement" IS NULL OR "teams_in_tournament"."placement" > 0)
);
--> statement-breakpoint
CREATE TABLE "team_tournament" (
	"tournament_id" integer PRIMARY KEY NOT NULL,
	"game_name" varchar(100) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team" (
	"team_name" varchar(100) PRIMARY KEY NOT NULL,
	"founding_date" date NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"rank" integer DEFAULT 1 NOT NULL,
	"alliance_name" varchar(100),
	CONSTRAINT "teams_points_nonneg" CHECK ("team"."points" >= 0)
);
--> statement-breakpoint
CREATE TABLE "teams_in_match" (
	"match_id" integer PRIMARY KEY NOT NULL,
	"team1" varchar(100) NOT NULL,
	"team2" varchar(100) NOT NULL,
	"winner" varchar(100),
	CONSTRAINT "teams_in_match_distinct" CHECK ("teams_in_match"."team1" <> "teams_in_match"."team2"),
	CONSTRAINT "teams_in_match_winner_valid" CHECK ("teams_in_match"."winner" IS NULL OR "teams_in_match"."winner" IN ("teams_in_match"."team1", "teams_in_match"."team2"))
);
--> statement-breakpoint
CREATE TABLE "tournament_prerequisites" (
	"main_tournament" integer NOT NULL,
	"sub_tournament" integer PRIMARY KEY NOT NULL,
	"min_placement" integer NOT NULL,
	CONSTRAINT "prereq_distinct" CHECK ("tournament_prerequisites"."main_tournament" <> "tournament_prerequisites"."sub_tournament"),
	CONSTRAINT "prereq_min_placement" CHECK ("tournament_prerequisites"."min_placement" BETWEEN 1 AND 3)
);
--> statement-breakpoint
CREATE TABLE "prizes_in_tournament" (
	"tournament_id" integer NOT NULL,
	"prize_id" integer NOT NULL,
	"placement" integer NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	CONSTRAINT "prizes_in_tournament_tournament_id_prize_id_pk" PRIMARY KEY("tournament_id","prize_id"),
	CONSTRAINT "tournament_prizes_unique_prize" UNIQUE("prize_id"),
	CONSTRAINT "tournament_prizes_unique_placement" UNIQUE("tournament_id","placement"),
	CONSTRAINT "tp_placement_top3" CHECK ("prizes_in_tournament"."placement" BETWEEN 1 AND 3),
	CONSTRAINT "tp_status_valid" CHECK ("prizes_in_tournament"."status" IN ('pending','distributed'))
);
--> statement-breakpoint
CREATE TABLE "tournament" (
	"tournament_id" serial PRIMARY KEY NOT NULL,
	"tournament_name" varchar(150) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"number_of_stages" integer NOT NULL,
	"country" varchar(60) NOT NULL,
	"minimum_rank" integer DEFAULT 1 NOT NULL,
	"sponsor_id" integer NOT NULL,
	"organizer_name" varchar(50) NOT NULL,
	CONSTRAINT "tournaments_dates_valid" CHECK ("tournament"."end_date" >= "tournament"."start_date"),
	CONSTRAINT "tournaments_stages_pos" CHECK ("tournament"."number_of_stages" > 0)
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
CREATE TABLE "venue" (
	"venue_id" serial PRIMARY KEY NOT NULL,
	"venue_name" varchar(150) NOT NULL,
	"country" varchar(60) NOT NULL,
	"city" varchar(60) NOT NULL,
	"street" varchar(150) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin" ADD CONSTRAINT "admin_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliances_in_tournament" ADD CONSTRAINT "alliances_in_tournament_tournament_id_alliance_tournament_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."alliance_tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alliances_in_tournament" ADD CONSTRAINT "alliances_in_tournament_alliance_name_alliance_alliance_name_fk" FOREIGN KEY ("alliance_name") REFERENCES "public"."alliance"("alliance_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "games_in_alliance_tournament" ADD CONSTRAINT "games_in_alliance_tournament_tournament_id_alliance_tournament_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."alliance_tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games_in_alliance_tournament" ADD CONSTRAINT "games_in_alliance_tournament_game_name_game_game_name_fk" FOREIGN KEY ("game_name") REFERENCES "public"."game"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliance_tournament" ADD CONSTRAINT "alliance_tournament_tournament_id_tournament_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alliance" ADD CONSTRAINT "alliance_rank_rank_rank_id_fk" FOREIGN KEY ("rank") REFERENCES "public"."rank"("rank_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "alliance" ADD CONSTRAINT "alliance_leading_team_team_team_name_fk" FOREIGN KEY ("leading_team") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "banned_users" ADD CONSTRAINT "banned_users_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "banned_users" ADD CONSTRAINT "banned_users_admin_name_admin_username_fk" FOREIGN KEY ("admin_name") REFERENCES "public"."admin"("username") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_leader_name_leader_username_fk" FOREIGN KEY ("leader_name") REFERENCES "public"."leader"("username") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_match_id_match_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("match_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leader" ADD CONSTRAINT "leader_username_player_username_fk" FOREIGN KEY ("username") REFERENCES "public"."player"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "leader" ADD CONSTRAINT "leader_team_name_team_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_tournament_id_tournament_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_venue_id_venue_venue_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venue"("venue_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_referee_id_referee_referee_id_fk" FOREIGN KEY ("referee_id") REFERENCES "public"."referee"("referee_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_game_game_game_name_fk" FOREIGN KEY ("game") REFERENCES "public"."game"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_username_player_username_fk" FOREIGN KEY ("username") REFERENCES "public"."player"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_team_name_team_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "organizer" ADD CONSTRAINT "organizer_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "players_in_match" ADD CONSTRAINT "players_in_match_match_id_match_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("match_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players_in_match" ADD CONSTRAINT "players_in_match_username_player_username_fk" FOREIGN KEY ("username") REFERENCES "public"."player"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "player" ADD CONSTRAINT "player_username_users_username_fk" FOREIGN KEY ("username") REFERENCES "public"."users"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "player" ADD CONSTRAINT "player_rank_rank_rank_id_fk" FOREIGN KEY ("rank") REFERENCES "public"."rank"("rank_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "referee" ADD CONSTRAINT "referee_game_game_game_name_fk" FOREIGN KEY ("game") REFERENCES "public"."game"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "teams_in_tournament" ADD CONSTRAINT "teams_in_tournament_tournament_id_team_tournament_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."team_tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams_in_tournament" ADD CONSTRAINT "teams_in_tournament_team_name_team_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "team_tournament" ADD CONSTRAINT "team_tournament_tournament_id_tournament_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tournament" ADD CONSTRAINT "team_tournament_game_name_game_game_name_fk" FOREIGN KEY ("game_name") REFERENCES "public"."game"("game_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_rank_rank_rank_id_fk" FOREIGN KEY ("rank") REFERENCES "public"."rank"("rank_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_alliance_name_alliance_alliance_name_fk" FOREIGN KEY ("alliance_name") REFERENCES "public"."alliance"("alliance_name") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "teams_in_match" ADD CONSTRAINT "teams_in_match_match_id_match_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("match_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams_in_match" ADD CONSTRAINT "teams_in_match_team1_team_team_name_fk" FOREIGN KEY ("team1") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "teams_in_match" ADD CONSTRAINT "teams_in_match_team2_team_team_name_fk" FOREIGN KEY ("team2") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "teams_in_match" ADD CONSTRAINT "teams_in_match_winner_team_team_name_fk" FOREIGN KEY ("winner") REFERENCES "public"."team"("team_name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tournament_prerequisites" ADD CONSTRAINT "tournament_prerequisites_main_tournament_tournament_tournament_id_fk" FOREIGN KEY ("main_tournament") REFERENCES "public"."tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_prerequisites" ADD CONSTRAINT "tournament_prerequisites_sub_tournament_tournament_tournament_id_fk" FOREIGN KEY ("sub_tournament") REFERENCES "public"."tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prizes_in_tournament" ADD CONSTRAINT "prizes_in_tournament_tournament_id_tournament_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prizes_in_tournament" ADD CONSTRAINT "prizes_in_tournament_prize_id_prize_prize_id_fk" FOREIGN KEY ("prize_id") REFERENCES "public"."prize"("prize_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tournament" ADD CONSTRAINT "tournament_minimum_rank_rank_rank_id_fk" FOREIGN KEY ("minimum_rank") REFERENCES "public"."rank"("rank_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tournament" ADD CONSTRAINT "tournament_sponsor_id_sponsor_sponsor_id_fk" FOREIGN KEY ("sponsor_id") REFERENCES "public"."sponsor"("sponsor_id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tournament" ADD CONSTRAINT "tournament_organizer_name_organizer_username_fk" FOREIGN KEY ("organizer_name") REFERENCES "public"."organizer"("username") ON DELETE no action ON UPDATE cascade;