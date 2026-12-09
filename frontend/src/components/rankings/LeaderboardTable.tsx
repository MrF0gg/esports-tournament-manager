import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { Pagination } from "../ui/TableOperations";
import LeaderboardRow, { type BoardKind } from "./LeaderboardRow";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

/** Ranking of players, teams or alliances by points. `me` highlights the user's own entry. */
function LeaderboardTable({ kind, me }: { kind: BoardKind; me?: string[] }) {
  const { isLoading, error, rows, count, pageSize } = useTableQuery(`/leaderboards/${kind}`, {
    defaultSort: "position-asc",
    params: { search: "name_like" },
  });

  if (isLoading && !rows.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <Menus>
      <Table columns="0.6fr 2.4fr 1.2fr 1fr 3.2rem">
        <Table.Header>
          <div>#</div>
          <div>{kind === "players" ? "Player" : kind === "teams" ? "Team" : "Alliance"}</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div></div>
        </Table.Header>
        <Table.Body data={rows} empty="No one matches your search."
          render={(entry) => <LeaderboardRow key={entry.name} entry={entry} kind={kind} highlight={me?.includes(entry.name)} />} />
        <Table.Footer>
          <Pagination count={count} pageSize={pageSize} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default LeaderboardTable;
