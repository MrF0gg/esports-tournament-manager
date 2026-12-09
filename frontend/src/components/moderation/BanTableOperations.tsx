import { Filter, Search, SortBy, TableOperations } from "../ui/TableOperations";

function BanTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search players" />
      <Filter filterField="state" options={[
        { value: "all", label: "All" },
        { value: "active", label: "Active" },
        { value: "future", label: "Starts later" },
        { value: "past", label: "Ended" },
      ]} />
      <SortBy options={[
        { value: "startDate-desc", label: "Sort by start (newest first)" },
        { value: "endDate-asc", label: "Sort by end (soonest first)" },
        { value: "username-asc", label: "Sort by player (A-Z)" },
      ]} />
    </TableOperations>
  );
}

export default BanTableOperations;
