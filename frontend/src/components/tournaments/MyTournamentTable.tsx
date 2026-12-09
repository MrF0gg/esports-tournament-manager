import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { Pagination } from "../ui/TableOperations";
import MyTournamentRow from "./MyTournamentRow";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

/** The organizer's own tournaments. */
function MyTournamentTable() {
  const { isLoading, error, rows, count, pageSize, reload } = useTableQuery("/organizer/tournaments", {
    pageSize: 10,
    defaultSort: "startDate-desc",
    params: { search: "tournamentName_like", status: "status", type: "type" },
  });

  if (isLoading && !rows.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <Menus>
      <Table columns="2fr 1.1fr 0.9fr 1.3fr 1.1fr 1.1fr 1fr 3.2rem">
        <Table.Header>
          <div>Tournament</div>
          <div>Starts</div>
          <div>Type</div>
          <div>Status</div>
          <div className="ui-cell--num">Registrations</div>
          <div className="ui-cell--num">Results missing</div>
          <div className="ui-cell--num">Disputes</div>
          <div></div>
        </Table.Header>
        <Table.Body data={rows} empty="You have not created a tournament yet."
          render={(t) => <MyTournamentRow key={t.id} tournament={t} onChange={reload} />} />
        <Table.Footer>
          <Pagination count={count} pageSize={pageSize} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default MyTournamentTable;
