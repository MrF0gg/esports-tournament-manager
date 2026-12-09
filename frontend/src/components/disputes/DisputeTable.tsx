import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { Pagination } from "../ui/TableOperations";
import DisputeRow from "./DisputeRow";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

/** Disputes on the organizer's tournaments; only pending ones until "All" is chosen. */
function DisputeTable() {
  const { isLoading, error, rows, count, pageSize, reload } = useTableQuery("/organizer/disputes", {
    defaultSort: "date-desc",
    params: { status: "status", search: "tournamentName_like" },
    defaults: { status: "pending" },
  });

  if (isLoading && !rows.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <Menus>
      <Table columns="1.8fr 1.4fr 1.1fr 2.4fr 1.3fr 1fr 3.2rem">
        <Table.Header>
          <div>Match</div>
          <div>Disputed by</div>
          <div>Recorded winner</div>
          <div>Reason</div>
          <div>Filed</div>
          <div>Status</div>
          <div></div>
        </Table.Header>
        <Table.Body data={rows} empty="No disputes here."
          render={(d) => <DisputeRow key={`${d.matchId}-${d.leaderName}`} dispute={d} onChange={reload} />} />
        <Table.Footer>
          <Pagination count={count} pageSize={pageSize} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default DisputeTable;
