import { Filter, Search, SortBy, TableOperations } from "../ui/TableOperations";

function MatchTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search by tournament" />

      <Filter
        filterField="status"
        options={[
          { value: "all", label: "All" },
          { value: "upcoming", label: "Upcoming" },
          { value: "awaiting result", label: "Awaiting result" },
          { value: "played", label: "Played" },
        ]}
      />

      <SortBy
        options={[
          { value: "scheduledTime-desc", label: "Sort by time (newest first)" },
          { value: "scheduledTime-asc", label: "Sort by time (oldest first)" },
          { value: "tournamentName-asc", label: "Sort by tournament (A-Z)" },
          { value: "game-asc", label: "Sort by game (A-Z)" },
        ]}
      />
    </TableOperations>
  );
}

export default MatchTableOperations;
