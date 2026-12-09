import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { Pagination } from "../ui/TableOperations";
import TournamentRow from "./TournamentRow";
import { Loading, Notice, useMe } from "../../lib/pageKit";
import { PAGE_SIZE, useTournaments } from "../../hooks/useTournaments";
import { useOpenTournaments } from "../../hooks/useOPenTournaments";

function TournamentTable() {
  const { isLoading, error, tournaments, count, reload } = useTournaments();
  const me = useMe();
  const isLeader = !!(me.data?.isTeamLeader || me.data?.isAllianceLeader);
  const { eligibility, reload: reloadEligibility } =
    useOpenTournaments(isLeader);

  if (isLoading && !tournaments.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  // leaders get an extra "Entry" column: open, full, rank too low...
  const columns = `2fr 0.9fr 1.6fr 1.7fr 1fr 1fr 1fr${isLeader ? " 1.2fr" : ""} 3.2rem`;

  return (
    <Menus>
      <Table columns={columns}>
        <Table.Header>
          <div>Tournament</div>
          <div>Type</div>
          <div>Games</div>
          <div>Dates</div>
          <div>Country</div>
          <div>Min. rank</div>
          <div>Status</div>
          {isLeader && <div>Entry</div>}
          <div></div>
        </Table.Header>

        <Table.Body
          data={tournaments}
          empty="No tournaments match these filters."
          render={(tournament) => (
            <TournamentRow
              key={tournament.id}
              tournament={tournament}
              eligibility={eligibility.get(tournament.id)}
              showEntry={isLeader}
              onRegistered={() => {
                reload();
                reloadEligibility();
              }}
            />
          )}
        />

        <Table.Footer>
          <Pagination count={count} pageSize={PAGE_SIZE} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default TournamentTable;
