// Columns of the detailed reports (they match backend/src/routes/reports.ts)
export interface DetailedReport {
  columns: string[];
  /** columns holding numbers: right-aligned and sorted high-first */
  numeric: string[];
  /** the column the search box looks in */
  searchIn: string;
  defaultSort: string;
}

export const detailedReports: Record<string, DetailedReport> = {
  "d1-team-standings": {
    columns: ["tournament_name", "placement", "team_name", "matches_played", "matches_won"],
    numeric: ["placement", "matches_played", "matches_won"],
    searchIn: "team_name",
    defaultSort: "tournament_name-asc",
  },
  "d2-player-performance": {
    columns: ["username", "team_name", "points", "rank_name", "matches_played", "matches_won", "win_rate_pct"],
    numeric: ["points", "matches_played", "matches_won", "win_rate_pct"],
    searchIn: "username",
    defaultSort: "matches_won-desc",
  },
  "d3-tournament-overview": {
    columns: ["organizer_name", "sponsor_name", "tournaments", "matches", "cash_prize_pool", "non_cash_prizes"],
    numeric: ["tournaments", "matches", "cash_prize_pool", "non_cash_prizes"],
    searchIn: "organizer_name",
    defaultSort: "cash_prize_pool-desc",
  },
};

export const columnTitle = (key: string) => key.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());

export const cellText = (v: unknown) =>
  v === null || v === undefined ? "-" : typeof v === "boolean" ? (v ? "Yes" : "No")
    : typeof v === "number" ? v.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(v);
