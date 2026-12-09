import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { Pagination } from "../ui/TableOperations";
import MatchRow from "./MatchRow";
import { Loading, Notice } from "../../lib/pageKit";
import { MATCHES_PAGE_SIZE, useMatches } from "../../hooks/useMatches";

/** All matches, or only the player's own when `mine` is set (adds the "Lineup" column and Win / Loss). */
function MatchTable({ mine = false, myTeam }: { mine?: boolean; myTeam?: string }) {
  const { isLoading, error, matches, count } = useMatches(mine ? "/player/matches" : "/matches");

  if (isLoading && !matches.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  const columns = `1.5fr 1.8fr 1.6fr 1.1fr 2.2fr${mine ? " 0.9fr" : ""} 1.1fr 1fr 3.2rem`;

  return (
    <Menus>
      <Table columns={columns}>
        <Table.Header>
          <div>Time</div>
          <div>Match</div>
          <div>Tournament</div>
          <div>Game</div>
          <div>Teams</div>
          {mine && <div>Lineup</div>}
          <div>Status</div>
          <div>{mine ? "Result" : "Winner"}</div>
          <div></div>
        </Table.Header>

        <Table.Body
          data={matches}
          empty={mine ? "No matches yet. They appear once your team plays in a tournament." : "No matches match these filters."}
          render={(match) => <MatchRow key={match.id} match={match} myTeam={myTeam} showLineup={mine} />}
        />

        <Table.Footer>
          <Pagination count={count} pageSize={MATCHES_PAGE_SIZE} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default MatchTable;
