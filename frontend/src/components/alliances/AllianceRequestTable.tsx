import { Check, X } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api } from "../../lib/apiClient";
import { Loading, Notice, Pill, PlayerLink, TeamLink, useData } from "../../lib/pageKit";

function AllianceRequestRow({ request, onChange }: { request: any; onChange: () => void }) {
  const { name, leader, rankName, points } = request;
  const decide = (approve: boolean) => async () => {
    await api.post("/leader/alliance-requests/decision", { team: name, approve });
    onChange();
  };
  return (
    <Table.Row>
      <div className="ui-cell--name"><TeamLink name={name} /></div>
      <div><PlayerLink name={leader} /></div>
      <div><Pill>{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>
      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={name} />
          <Menus.List id={name}>
            <Modal.Open opens="accept"><Menus.Button icon={<Check size={16} />}>Accept</Menus.Button></Modal.Open>
            <Modal.Open opens="reject"><Menus.Button icon={<X size={16} />}>Reject</Menus.Button></Modal.Open>
          </Menus.List>
          <Modal.Window name="accept">
            <ConfirmAction title={`Accept ${name}`} confirmLabel="Accept" onConfirm={decide(true)}>
              {name} joins the alliance and can play its alliance matches.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="reject">
            <ConfirmAction title={`Reject ${name}`} confirmLabel="Reject" danger onConfirm={decide(false)}>
              {name}'s request is turned down.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

/** Teams asking to join the alliance (alliance leader only). */
function AllianceRequestTable({ onChange }: { onChange: () => void }) {
  const reqs = useData<any[]>("/leader/alliance-requests");
  if (reqs.error) return <Notice error>{reqs.error}</Notice>;
  if (!reqs.data) return <Loading />;
  return (
    <Menus>
      <Table columns="2fr 1.6fr 1.2fr 0.8fr 3.2rem">
        <Table.Header>
          <div>Team</div>
          <div>Leader</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div></div>
        </Table.Header>
        <Table.Body data={reqs.data} empty="No teams are waiting."
          render={(r) => <AllianceRequestRow key={r.name} request={r} onChange={() => { reqs.reload(); onChange(); }} />} />
      </Table>
    </Menus>
  );
}

export default AllianceRequestTable;
