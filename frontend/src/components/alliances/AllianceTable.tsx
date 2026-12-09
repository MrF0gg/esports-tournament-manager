import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { Pagination } from "../ui/TableOperations";
import AllianceRow from "./AllianceRow";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

function AllianceTable() {
  const { isLoading, error, rows: alliances, count, pageSize } = useTableQuery("/alliances", {
    defaultSort: "points-desc",
    params: { search: "name_like" },
  });

  if (isLoading && !alliances.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <Menus>
      <Table columns="1.8fr 1.6fr 1.4fr 1.1fr 0.8fr 0.8fr 1.1fr 3.2rem">
        <Table.Header>
          <div>Alliance</div>
          <div>Leading team</div>
          <div>Leader</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div className="ui-cell--num">Teams</div>
          <div>Founded</div>
          <div></div>
        </Table.Header>
        <Table.Body data={alliances} empty="No alliances match your search."
          render={(alliance) => <AllianceRow key={alliance.name} alliance={alliance} />} />
        <Table.Footer>
          <Pagination count={count} pageSize={pageSize} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default AllianceTable;
