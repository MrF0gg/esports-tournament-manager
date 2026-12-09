// What each global list shows, how it is searched and sorted, and the admin form for it
import type { ReactNode } from "react";
import type { FormField } from "../ui/FormModal";
import { Pill } from "../../lib/pageKit";

export type CatalogName = "games" | "venues" | "sponsors" | "referees";
type Option = { value: string; label: string };

interface View {
  columns: string;
  header: string[];
  cells: (row: any) => ReactNode[];
  defaultSort: string;
  sortOptions: Option[];
  /** URL parameter -> API filter */
  params: Record<string, string>;
  filter?: { field: string; options: Option[] };
}

export interface CatalogConfig {
  title: string;
  singular: string;
  /** read-only list everyone with access sees */
  public: View;
  /** admin list (with emails) and its add / edit form */
  admin: View & { idField: string; nameField: string; fields: (games: Option[]) => FormField[] };
}

const levels = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `Level ${n}` }));
const levelFilter = (field: string) => ({ field, options: [{ value: "all", label: "All levels" }, ...levels.map((l) => ({ ...l, label: `L${l.value}` }))] });
const level = (n: number) => <Pill tone={n >= 4 ? "ok" : undefined}>Level {n}</Pill>;

export const catalogs: Record<CatalogName, CatalogConfig> = {
  games: {
    title: "Games",
    singular: "game",
    public: {
      columns: "2fr 1.4fr 1.6fr 1fr",
      header: ["Game", "Category", "Publisher", "Players per team"],
      cells: (g) => [<b>{g.name}</b>, g.category, g.publisher, g.teamSize],
      defaultSort: "name-asc",
      params: { search: "name_like" },
      sortOptions: [
        { value: "name-asc", label: "Sort by name (A-Z)" },
        { value: "category-asc", label: "Sort by category" },
        { value: "teamSize-desc", label: "Sort by team size (largest first)" },
      ],
    },
    admin: {
      idField: "game_name",
      nameField: "game_name",
      columns: "2fr 1.4fr 1.6fr 1fr 3.2rem",
      header: ["Game", "Category", "Publisher", "Players per team"],
      cells: (g) => [<b>{g.game_name}</b>, g.category, g.publisher, g.team_size],
      defaultSort: "game_name-asc",
      params: { search: "game_name_like" },
      sortOptions: [
        { value: "game_name-asc", label: "Sort by name (A-Z)" },
        { value: "category-asc", label: "Sort by category" },
        { value: "team_size-desc", label: "Sort by team size (largest first)" },
      ],
      fields: () => [
        { name: "game_name", label: "Name", required: true },
        { name: "team_size", label: "Players per team", type: "number", min: 1, max: 20, required: true },
        { name: "category", label: "Category", required: true },
        { name: "publisher", label: "Publisher", required: true },
      ],
    },
  },

  venues: {
    title: "Venues",
    singular: "venue",
    public: {
      columns: "2fr 1.2fr 1.2fr 2fr",
      header: ["Venue", "City", "Country", "Address"],
      cells: (v) => [<b>{v.name}</b>, v.city, v.country === "Online" ? <Pill tone="info">Online</Pill> : v.country, v.street],
      defaultSort: "name-asc",
      params: { search: "name_like" },
      sortOptions: [
        { value: "name-asc", label: "Sort by name (A-Z)" },
        { value: "country-asc", label: "Sort by country" },
        { value: "city-asc", label: "Sort by city" },
      ],
    },
    admin: {
      idField: "venue_id",
      nameField: "venue_name",
      columns: "2fr 1.2fr 1.2fr 2fr 3.2rem",
      header: ["Venue", "City", "Country", "Address"],
      cells: (v) => [<b>{v.venue_name}</b>, v.city, v.country, v.street],
      defaultSort: "venue_name-asc",
      params: { search: "venue_name_like" },
      sortOptions: [
        { value: "venue_name-asc", label: "Sort by name (A-Z)" },
        { value: "country-asc", label: "Sort by country" },
        { value: "city-asc", label: "Sort by city" },
      ],
      fields: () => [
        { name: "venue_name", label: "Name", required: true },
        { name: "country", label: "Country", required: true },
        { name: "city", label: "City", required: true },
        { name: "street", label: "Street", required: true },
      ],
    },
  },

  sponsors: {
    title: "Sponsors",
    singular: "sponsor",
    public: {
      columns: "2fr 2fr",
      header: ["Sponsor", "Industry"],
      cells: (s) => [<b>{s.name}</b>, s.industry],
      defaultSort: "name-asc",
      params: { search: "name_like" },
      sortOptions: [
        { value: "name-asc", label: "Sort by name (A-Z)" },
        { value: "industry-asc", label: "Sort by industry" },
      ],
    },
    admin: {
      idField: "sponsor_id",
      nameField: "sponsor_name",
      columns: "2fr 2.2fr 1.6fr 3.2rem",
      header: ["Sponsor", "Contact email", "Industry"],
      cells: (s) => [<b>{s.sponsor_name}</b>, s.email, s.industry],
      defaultSort: "sponsor_name-asc",
      params: { search: "sponsor_name_like" },
      sortOptions: [
        { value: "sponsor_name-asc", label: "Sort by name (A-Z)" },
        { value: "industry-asc", label: "Sort by industry" },
      ],
      fields: () => [
        { name: "sponsor_name", label: "Name", required: true },
        { name: "email", label: "Contact email", type: "email", required: true },
        { name: "industry", label: "Industry", required: true },
      ],
    },
  },

  referees: {
    title: "Referees",
    singular: "referee",
    public: {
      columns: "2fr 1.6fr 1.2fr",
      header: ["Referee", "Game", "Certification"],
      cells: (r) => [<b>{r.name}</b>, r.game, level(r.certificationLevel)],
      defaultSort: "name-asc",
      params: { search: "name_like", level: "certificationLevel" },
      filter: levelFilter("level"),
      sortOptions: [
        { value: "name-asc", label: "Sort by name (A-Z)" },
        { value: "certificationLevel-desc", label: "Sort by certification (highest first)" },
        { value: "game-asc", label: "Sort by game" },
      ],
    },
    admin: {
      idField: "referee_id",
      nameField: "referee_name",
      columns: "1.8fr 2fr 1.4fr 1.1fr 3.2rem",
      header: ["Referee", "Email", "Game", "Certification"],
      cells: (r) => [<b>{r.referee_name}</b>, r.email, r.game, level(r.certification_level)],
      defaultSort: "referee_name-asc",
      params: { search: "referee_name_like", level: "certification_level" },
      filter: levelFilter("level"),
      sortOptions: [
        { value: "referee_name-asc", label: "Sort by name (A-Z)" },
        { value: "certification_level-desc", label: "Sort by certification (highest first)" },
        { value: "game-asc", label: "Sort by game" },
      ],
      fields: (games) => [
        { name: "referee_name", label: "Name", required: true },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "game", label: "Game", options: games, required: true },
        { name: "certification_level", label: "Certification", type: "number", options: levels, required: true },
      ],
    },
  },
};
