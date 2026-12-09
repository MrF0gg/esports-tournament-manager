import { Filter, Search, SortBy, TableOperations } from "../ui/TableOperations";

function UserTableOperations() {
  return (
    <TableOperations>
      <Search field="search" placeholder="Search usernames" />
      <Filter filterField="role" options={[
        { value: "all", label: "All roles" },
        { value: "player", label: "Players" },
        { value: "organizer", label: "Organizers" },
        { value: "admin", label: "Admins" },
      ]} />
      <Filter filterField="banned" options={[
        { value: "all", label: "Any status" },
        { value: "true", label: "Banned" },
        { value: "false", label: "Active" },
      ]} />
      <SortBy options={[
        { value: "username-asc", label: "Sort by username (A-Z)" },
        { value: "date_created-desc", label: "Sort by joined (newest first)" },
        { value: "date_created-asc", label: "Sort by joined (oldest first)" },
        { value: "role-asc", label: "Sort by role" },
      ]} />
    </TableOperations>
  );
}

export default UserTableOperations;
