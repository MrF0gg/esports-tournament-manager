import { useNavigate } from "react-router";
import { Eye, ShieldCheck } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api } from "../../lib/apiClient";
import { StatusPill, enc, fmtTime } from "../../lib/pageKit";

function BanRow({ ban, onChange }: { ban: any; onChange: () => void }) {
  const navigate = useNavigate();
  const { username, startDate, endDate, adminName, state } = ban;
  const id = `${username}-${startDate}`;

  return (
    <Table.Row>
      <div className="ui-cell--name">{username}</div>
      <div>{fmtTime(startDate)}</div>
      <div>{fmtTime(endDate)}</div>
      <div>{adminName}</div>
      <div><StatusPill value={state} /></div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={id} />
          <Menus.List id={id}>
            <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/players/${enc(username)}`)}>See player</Menus.Button>
            {state !== "past" && (
              <Modal.Open opens="lift">
                <Menus.Button icon={<ShieldCheck size={16} />}>Lift ban</Menus.Button>
              </Modal.Open>
            )}
          </Menus.List>

          <Modal.Window name="lift">
            <ConfirmAction title={`Lift the ban on ${username}`} confirmLabel="Lift ban"
              onConfirm={async () => { await api.del(`/admin/bans/${enc(username)}/${enc(startDate)}`); onChange(); }}>
              {username} can log in again and be picked for lineups.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

export default BanRow;
