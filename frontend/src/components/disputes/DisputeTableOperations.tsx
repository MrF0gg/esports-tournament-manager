import { Filter, Search, SortBy, TableOperations } from "../ui/TableOperations";

function DisputeTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search by tournament" />
      <Filter filterField="status" options={[
        { value: "pending", label: "Waiting for you" },
        { value: "all", label: "All" },
      ]} />
      <SortBy options={[
        { value: "date-desc", label: "Sort by filed (newest first)" },
        { value: "date-asc", label: "Sort by filed (oldest first)" },
        { value: "tournamentName-asc", label: "Sort by tournament" },
      ]} />
    </TableOperations>
  );
}

export default DisputeTableOperations;
