import { Search, SortBy, TableOperations } from "../ui/TableOperations";

function TeamTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search teams" />
      <SortBy
        options={[
          { value: "points-desc", label: "Sort by points (high first)" },
          { value: "points-asc", label: "Sort by points (low first)" },
          { value: "name-asc", label: "Sort by name (A-Z)" },
          { value: "numberOfPlayers-desc", label: "Sort by players (most first)" },
          { value: "foundingDate-asc", label: "Sort by founded (oldest first)" },
        ]}
      />
    </TableOperations>
  );
}

export default TeamTableOperations;
