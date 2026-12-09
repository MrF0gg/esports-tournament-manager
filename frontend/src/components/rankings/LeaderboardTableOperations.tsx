import { Search, SortBy, TableOperations } from "../ui/TableOperations";

function LeaderboardTableOperations({ kind }: { kind: string }) {
  return (
    <TableOperations>
      <Search field="search" placeholder={`Search ${kind}`} />
      <SortBy
        options={[
          { value: "position-asc", label: "Sort by position (top first)" },
          { value: "position-desc", label: "Sort by position (bottom first)" },
          { value: "name-asc", label: "Sort by name (A-Z)" },
        ]}
      />
    </TableOperations>
  );
}

export default LeaderboardTableOperations;
