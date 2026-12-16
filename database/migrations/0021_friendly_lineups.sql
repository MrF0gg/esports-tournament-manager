CREATE TABLE "players_in_friendly" (
	"friendly_id" integer NOT NULL,
	"username" varchar(50) NOT NULL,
	"team_name" varchar(100) NOT NULL,
	CONSTRAINT "players_in_friendly_friendly_id_username_pk" PRIMARY KEY("friendly_id","username")
);
--> statement-breakpoint
ALTER TABLE "players_in_friendly" ADD CONSTRAINT "players_in_friendly_friendly_id_friendly_match_friendly_id_fk" FOREIGN KEY ("friendly_id") REFERENCES "public"."friendly_match"("friendly_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players_in_friendly" ADD CONSTRAINT "players_in_friendly_username_player_username_fk" FOREIGN KEY ("username") REFERENCES "public"."player"("username") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "players_in_friendly" ADD CONSTRAINT "players_in_friendly_team_name_team_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."team"("team_name") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
-- Friendlies not played yet get lineups now: each team's best players (most points first) who are not banned
-- at the friendly's time. The host's for an invitation, both teams' once accepted.
INSERT INTO "players_in_friendly" ("friendly_id", "username", "team_name")
SELECT x.friendly_id, x.username, x.team_name
  FROM (SELECT f.friendly_id, p.username, s.team_name, g.team_size,
               row_number() OVER (PARTITION BY f.friendly_id, s.team_name ORDER BY pl.points DESC, p.username) AS n
          FROM friendly_match f
          JOIN game g ON g.game_name = f.game
          CROSS JOIN LATERAL (VALUES (f.host_team), (f.guest_team)) AS s(team_name)
          JOIN (SELECT username, team_name FROM member WHERE status = 'accepted'
                UNION ALL SELECT username, team_name FROM leader) p ON p.team_name = s.team_name
          JOIN player pl ON pl.username = p.username
         WHERE f.result_status IS NULL
           AND (f.status = 'accepted' OR (f.status = 'invited' AND s.team_name = f.host_team))
           AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.username = p.username
                             AND f.scheduled_time BETWEEN b.start_date AND b.end_date)) x
 WHERE x.n <= x.team_size;
