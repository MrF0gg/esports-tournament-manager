import { Filter, Search, SortBy, TableOperations } from "../ui/TableOperations";

function TournamentTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search tournaments" />

      <Filter
        filterField="status"
        options={[
          { value: "all", label: "All" },
          { value: "upcoming", label: "Upcoming" },
          { value: "ongoing", label: "Ongoing" },
          { value: "completed", label: "Completed" },
        ]}
      />

      <Filter
        filterField="type"
        options={[
          { value: "all", label: "All types" },
          { value: "team", label: "Team" },
          { value: "alliance", label: "Alliance" },
        ]}
      />

      <SortBy
        options={[
          { value: "startDate-asc", label: "Sort by date (soonest first)" },
          { value: "startDate-desc", label: "Sort by date (latest first)" },
          { value: "tournamentName-asc", label: "Sort by name (A-Z)" },
          { value: "tournamentName-desc", label: "Sort by name (Z-A)" },
          { value: "country-asc", label: "Sort by country" },
        ]}
      />
    </TableOperations>
  );
}

export default TournamentTableOperations;
