import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { Pagination } from "../ui/TableOperations";
import TeamRow from "./TeamRow";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

function TeamTable() {
  const { isLoading, error, rows: teams, count, pageSize } = useTableQuery("/teams", {
    defaultSort: "points-desc",
    params: { search: "name_like" },
  });

  if (isLoading && !teams.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <Menus>
      <Table columns="1.8fr 1.4fr 1.1fr 0.8fr 0.8fr 1.5fr 1.1fr 3.2rem">
        <Table.Header>
          <div>Team</div>
          <div>Leader</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div className="ui-cell--num">Players</div>
          <div>Alliance</div>
          <div>Founded</div>
          <div></div>
        </Table.Header>
        <Table.Body data={teams} empty="No teams match your search." render={(team) => <TeamRow key={team.name} team={team} />} />
        <Table.Footer>
          <Pagination count={count} pageSize={pageSize} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default TeamTable;
