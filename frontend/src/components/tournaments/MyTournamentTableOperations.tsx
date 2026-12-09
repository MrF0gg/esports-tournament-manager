import { Filter, Search, SortBy, TableOperations } from "../ui/TableOperations";

function MyTournamentTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search my tournaments" />
      <Filter filterField="status" options={[
        { value: "all", label: "All" },
        { value: "upcoming", label: "Upcoming" },
        { value: "ongoing", label: "Ongoing" },
        { value: "completed", label: "Completed" },
      ]} />
      <SortBy options={[
        { value: "startDate-desc", label: "Sort by date (latest first)" },
        { value: "startDate-asc", label: "Sort by date (soonest first)" },
        { value: "pendingRegistrations-desc", label: "Sort by registrations waiting" },
        { value: "matchesWithoutResult-desc", label: "Sort by results missing" },
        { value: "pendingDisputes-desc", label: "Sort by open disputes" },
      ]} />
    </TableOperations>
  );
}

export default MyTournamentTableOperations;
