import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

// Starter schema: replace/extend based on the project's design documents.
export const teams = pgTable("teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const tournaments = pgTable("tournaments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  game: text("game").notNull(),
  startDate: timestamp("start_date"),
  maxTeams: integer("max_teams").default(16).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
