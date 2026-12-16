import { useNavigate } from "react-router";
import { Eye, Flag } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import FormModal from "../ui/FormModal";
import { api } from "../../lib/apiClient";
import { Loading, MatchLink, Notice, StatusPill, fmtTime, useData } from "../../lib/pageKit";

function LeaderDisputeRow({ dispute }: { dispute: any }) {
  const navigate = useNavigate();
  const { matchId, matchName, tournamentName, date, description, status } = dispute;
  return (
    <Table.Row>
      <div className="ui-cell--name"><MatchLink id={matchId} name={matchName} /></div>
      <div>{tournamentName}</div>
      <div>{fmtTime(date)}</div>
      <div className="ui-cell--wrap">{description}</div>
      <div><StatusPill value={status} /></div>
      <Menus.Menu>
        <Menus.Toggle id={matchId} />
        <Menus.List id={matchId}>
          <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/matches/${matchId}`)}>See match</Menus.Button>
        </Menus.List>
      </Menus.Menu>
    </Table.Row>
  );
}

/** The team leader's disputes, and the button to file a new one. */
function LeaderDisputeTable() {
  const disputes = useData<any[]>("/leader/disputes");
  const played = useData<any[]>("/leader/matches?status=played&_end=200&_sort=scheduledTime&_order=desc");
  if (disputes.error) return <Notice error>{disputes.error}</Notice>;
  if (!disputes.data) return <Loading />;

  // a lost result can be disputed until the next round is played or the prizes are distributed; one per tournament
  const open = (played.data ?? []).filter((m) => m.canDispute && !disputes.data!.some((d) => d.matchId === m.id));

  return (
    <>
      <Modal>
        <div>
          <Modal.Open opens="file">
            <button type="button" className="pg-btn pg-btn--primary" disabled={!open.length}
              title={open.length ? undefined : "No results left to dispute"}><Flag size={16} /> Dispute a result</button>
          </Modal.Open>
          {!open.length && <span className="pg-muted" style={{ marginLeft: 10 }}>No results left to dispute (a team can dispute one result it lost per tournament, even if the dispute is upheld).</span>}
        </div>
        <Modal.Window name="file">
          <FormModal title="Dispute a result" intro="Tell the organizer why the result is wrong. They will uphold or reject it. Only a match your team lost can be disputed, and your team has one dispute per tournament: it is used even if the dispute is upheld." submitLabel="Send dispute"
            fields={[
              { name: "matchId", label: "Match", required: true,
                options: open.map((m) => ({ value: m.id, label: `${m.matchName} (${m.winner} won)` })) },
              { name: "description", label: "Why the result is wrong", required: true },
            ]}
            onSubmit={async (v) => {
              await api.post("/leader/disputes", { matchId: Number(v.matchId), description: v.description });
              disputes.reload();
              played.reload();
            }} />
        </Modal.Window>
      </Modal>

      <Menus>
        <Table columns="1.8fr 1.6fr 1.3fr 2.6fr 1fr 3.2rem">
          <Table.Header>
            <div>Match</div>
            <div>Tournament</div>
            <div>Filed</div>
            <div>Reason</div>
            <div>Outcome</div>
            <div></div>
          </Table.Header>
          <Table.Body data={disputes.data} empty="You have not filed any disputes."
            render={(d) => <LeaderDisputeRow key={d.matchId} dispute={d} />} />
        </Table>
      </Menus>
    </>
  );
}

export default LeaderDisputeTable;
