CREATE TABLE "invite" (
	"team_name" varchar(100) NOT NULL,
	"username" varchar(50) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "invite_team_name_username_pk" PRIMARY KEY("team_name","username")
);
--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_team_name_team_team_name_fk" FOREIGN KEY ("team_name") REFERENCES "public"."team"("team_name") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_username_player_username_fk" FOREIGN KEY ("username") REFERENCES "public"."player"("username") ON DELETE cascade ON UPDATE cascade;