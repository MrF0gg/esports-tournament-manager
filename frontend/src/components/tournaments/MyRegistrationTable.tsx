import { useNavigate } from "react-router";
import { Eye, LogOut } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api } from "../../lib/apiClient";
import { Loading, Notice, StatusPill, TournamentLink, fmtDay, placeLabel, todayIso, useData } from "../../lib/pageKit";

function MyRegistrationRow({ reg, onChange }: { reg: any; onChange: () => void }) {
  const navigate = useNavigate();
  const { tournamentId, tournamentName, startDate, name, status, placement, drawn, disputesLeft } = reg;
  // withdrawing is possible until the bracket is drawn or the tournament starts
  const canWithdraw = status !== "rejected" && !drawn && fmtDay(startDate) > todayIso();

  return (
    <Table.Row>
      <div className="ui-cell--name"><TournamentLink id={tournamentId} name={tournamentName} /></div>
      <div>{fmtDay(startDate)}</div>
      <div>{name}</div>
      <div><StatusPill value={status} /></div>
      <div>{placeLabel(placement)}</div>
      <div>{status === "approved"
        ? `${disputesLeft} of 3`
        : <span className="pg-muted">-</span>}</div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={tournamentId} />
          <Menus.List id={tournamentId}>
            <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/tournaments/${tournamentId}`)}>See tournament</Menus.Button>
            {canWithdraw && (
              <Modal.Open opens="withdraw"><Menus.Button icon={<LogOut size={16} />}>Withdraw</Menus.Button></Modal.Open>
            )}
          </Menus.List>
          <Modal.Window name="withdraw">
            <ConfirmAction title={`Withdraw from ${tournamentName}`} confirmLabel="Withdraw" danger
              onConfirm={async () => { await api.del(`/leader/registrations/${tournamentId}`); onChange(); }}>
              {name} gives up its place request. You can register again while registration is open.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

/** Tournaments the leader's team or alliance registered for. */
function MyRegistrationTable() {
  const regs = useData<any[]>("/leader/registrations");
  if (regs.error) return <Notice error>{regs.error}</Notice>;
  if (!regs.data) return <Loading />;

  return (
    <Menus>
      <Table columns="2fr 1.1fr 1.5fr 1.1fr 1fr 1.2fr 3.2rem">
        <Table.Header>
          <div>Tournament</div>
          <div>Starts</div>
          <div>Registered as</div>
          <div>Status</div>
          <div>Placement</div>
          <div>Disputes left</div>
          <div></div>
        </Table.Header>
        <Table.Body data={regs.data} empty="You have not registered for any tournament yet. Use Register in the list of tournaments."
          render={(r) => <MyRegistrationRow key={r.tournamentId} reg={r} onChange={regs.reload} />} />
      </Table>
    </Menus>
  );
}

export default MyRegistrationTable;
