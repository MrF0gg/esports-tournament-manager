import { Check, X } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api } from "../../lib/apiClient";
import { Loading, Notice, Pill, PlayerLink, useData } from "../../lib/pageKit";

function JoinRequestRow({ request, onChange }: { request: any; onChange: () => void }) {
  const { username, rankName, points } = request;
  const decide = (approve: boolean) => async () => {
    await api.post("/leader/join-requests/decision", { player: username, approve });
    onChange();
  };
  return (
    <Table.Row>
      <div className="ui-cell--name"><PlayerLink name={username} /></div>
      <div><Pill>{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>
      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={username} />
          <Menus.List id={username}>
            <Modal.Open opens="accept"><Menus.Button icon={<Check size={16} />}>Accept</Menus.Button></Modal.Open>
            <Modal.Open opens="reject"><Menus.Button icon={<X size={16} />}>Reject</Menus.Button></Modal.Open>
          </Menus.List>
          <Modal.Window name="accept">
            <ConfirmAction title={`Accept ${username}`} confirmLabel="Accept" onConfirm={decide(true)}>
              {username} joins your team and can be picked for lineups.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="reject">
            <ConfirmAction title={`Reject ${username}`} confirmLabel="Reject" danger onConfirm={decide(false)}>
              {username}'s request is turned down.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

/** Players asking to join the leader's team. */
function JoinRequestTable({ onChange }: { onChange: () => void }) {
  const reqs = useData<any[]>("/leader/join-requests");
  if (reqs.error) return <Notice error>{reqs.error}</Notice>;
  if (!reqs.data) return <Loading />;
  return (
    <Menus>
      <Table columns="2fr 1.2fr 0.8fr 3.2rem">
        <Table.Header>
          <div>Player</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div></div>
        </Table.Header>
        <Table.Body data={reqs.data} empty="No one is waiting."
          render={(r) => <JoinRequestRow key={r.username} request={r} onChange={() => { reqs.reload(); onChange(); }} />} />
      </Table>
    </Menus>
  );
}

export default JoinRequestTable;
