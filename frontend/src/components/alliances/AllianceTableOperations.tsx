import { Search, SortBy, TableOperations } from "../ui/TableOperations";

function AllianceTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search alliances" />
      <SortBy
        options={[
          { value: "points-desc", label: "Sort by points (high first)" },
          { value: "points-asc", label: "Sort by points (low first)" },
          { value: "name-asc", label: "Sort by name (A-Z)" },
          { value: "numberOfTeams-desc", label: "Sort by teams (most first)" },
          { value: "foundingDate-asc", label: "Sort by founded (oldest first)" },
        ]}
      />
    </TableOperations>
  );
}

export default AllianceTableOperations;
