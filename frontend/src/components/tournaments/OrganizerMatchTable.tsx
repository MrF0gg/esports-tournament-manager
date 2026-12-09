import { useNavigate } from "react-router";
import { ArrowLeftRight, Eye, MapPin, Trophy } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import FormModal from "../ui/FormModal";
import { api } from "../../lib/apiClient";
import { Loading, MatchLink, Notice, StatusPill, fmtTime, useData } from "../../lib/pageKit";

function OrganizerMatchRow({ match, venues, referees, onChange }: { match: any; venues: any[]; referees: any[]; onChange: () => void }) {
  const navigate = useNavigate();
  const { id, round, matchName, scheduledTime, team1, team2, game, venueName, refereeName, status, winner, completed } = match;
  const other = winner === team1 ? team2 : team1;
  const canChange = !winner && !completed;

  const record = (team: string) => async () => {
    await api.post("/organizer/match-results", { matchId: id, winner: team });
    onChange();
  };

  return (
    <Table.Row>
      <div>{round}</div>
      <div className="ui-cell--name"><MatchLink id={id} name={matchName} /></div>
      <div>{fmtTime(scheduledTime)}</div>
      <div>{team1} vs {team2}</div>
      <div>{venueName}<div className="pg-muted">{refereeName}</div></div>
      <div><StatusPill value={completed && !winner ? "awaiting result" : status} /></div>
      <div>{winner ? <b>{winner}</b> : <span>&mdash;</span>}</div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={id} />
          <Menus.List id={id}>
            <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/matches/${id}`)}>See match</Menus.Button>
            {status === "awaiting result" && !winner && (
              <>
                <Modal.Open opens="team1"><Menus.Button icon={<Trophy size={16} />}>{team1} won</Menus.Button></Modal.Open>
                <Modal.Open opens="team2"><Menus.Button icon={<Trophy size={16} />}>{team2} won</Menus.Button></Modal.Open>
              </>
            )}
            {winner && (
              <Modal.Open opens="correct"><Menus.Button icon={<ArrowLeftRight size={16} />}>Correct: {other} won</Menus.Button></Modal.Open>
            )}
            {canChange && (
              <Modal.Open opens="change"><Menus.Button icon={<MapPin size={16} />}>Change venue or referee</Menus.Button></Modal.Open>
            )}
          </Menus.List>

          <Modal.Window name="team1">
            <ConfirmAction title={`${team1} won`} confirmLabel="Save result" onConfirm={record(team1)}>
              Record <b>{team1}</b> as the winner of {matchName}.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="team2">
            <ConfirmAction title={`${team2} won`} confirmLabel="Save result" onConfirm={record(team2)}>
              Record <b>{team2}</b> as the winner of {matchName}.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="correct">
            <ConfirmAction title="Correct the result" confirmLabel="Correct result" danger
              onConfirm={async () => { await api.post("/organizer/match-results/correct", { matchId: id, winner: other }); onChange(); }}>
              The winner of {matchName} changes from <b>{winner}</b> to <b>{other}</b>.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="change">
            <FormModal title={`Change ${matchName}`} intro="Leave a field empty to keep it. Referees are listed for this game, most certified first."
              fields={[
                { name: "venueId", label: `Venue (now ${venueName})`, options: venues.map((v) => ({ value: v.id, label: `${v.name} (${v.city})` })) },
                { name: "refereeId", label: `Referee (now ${refereeName})`, options: referees.filter((r) => r.game === game)
                  .sort((a, b) => b.certificationLevel - a.certificationLevel)
                  .map((r) => ({ value: r.id, label: `${r.name} (level ${r.certificationLevel})` })) },
              ]}
              onSubmit={async (v) => {
                const body: Record<string, number> = {};
                if (v.venueId) body.venueId = Number(v.venueId);
                if (v.refereeId) body.refereeId = Number(v.refereeId);
                if (!Object.keys(body).length) throw new Error("Choose a new venue or a new referee.");
                await api.put(`/organizer/matches/${id}`, body);
                onChange();
              }} />
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

/** Matches of one of the organizer's tournaments: record winners, correct results, change venue or referee. */
function OrganizerMatchTable({ tournamentId, onChange }: { tournamentId: number; onChange?: () => void }) {
  const matches = useData<any[]>(`/matches?tournamentId=${tournamentId}&_end=500&_sort=scheduledTime`);
  const venues = useData<any[]>("/venues?_end=500");
  const referees = useData<any[]>("/referees?_end=500");
  if (matches.error) return <Notice error>{matches.error}</Notice>;
  if (!matches.data) return <Loading />;

  return (
    <Menus>
      <Table columns="0.6fr 1.8fr 1.4fr 2fr 1.6fr 1.3fr 1.2fr 3.2rem">
        <Table.Header>
          <div>Round</div>
          <div>Match</div>
          <div>Time</div>
          <div>Teams</div>
          <div>Venue / referee</div>
          <div>Status</div>
          <div>Winner</div>
          <div></div>
        </Table.Header>
        <Table.Body data={matches.data} empty="No matches yet. They are drawn once the places are filled or you start the tournament."
          render={(m) => (
            <OrganizerMatchRow key={m.id} match={m} venues={venues.data ?? []} referees={referees.data ?? []}
              onChange={() => { matches.reload(); onChange?.(); }} />
          )} />
      </Table>
    </Menus>
  );
}

export default OrganizerMatchTable;
