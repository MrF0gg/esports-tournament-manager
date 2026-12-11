import { Check, X } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api } from "../../lib/apiClient";
import { Loading, Notice, Pill, SideLink, TournamentLink, useData } from "../../lib/pageKit";

function RegistrationReviewRow({ reg, showTournament, onChange }: { reg: any; showTournament: boolean; onChange: () => void }) {
  const { tournamentId, tournamentName, participant, type, rankName, points } = reg;
  const id = `${tournamentId}-${participant}`;
  const decide = (approve: boolean) => async () => {
    await api.post("/organizer/registrations/decision", { tournamentId, participant, approve });
    onChange();
  };

  return (
    <Table.Row>
      {showTournament && <div><TournamentLink id={tournamentId} name={tournamentName} /></div>}
      <div className="ui-cell--name"><SideLink type={type} name={participant} /></div>
      <div><Pill>{type}</Pill></div>
      <div><Pill tone="info">{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={id} />
          <Menus.List id={id}>
            <Modal.Open opens="approve"><Menus.Button icon={<Check size={16} />}>Approve</Menus.Button></Modal.Open>
            <Modal.Open opens="reject"><Menus.Button icon={<X size={16} />}>Reject</Menus.Button></Modal.Open>
          </Menus.List>
          <Modal.Window name="approve">
            <ConfirmAction title={`Approve ${participant}`} confirmLabel="Approve" onConfirm={decide(true)}>
              {participant} gets a place in {tournamentName}. The bracket is drawn on the start date, or earlier if you press Start now.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="reject">
            <ConfirmAction title={`Reject ${participant}`} confirmLabel="Reject" danger onConfirm={decide(false)}>
              {participant} will not take part in {tournamentName}.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

/** Registrations waiting for the organizer: all of them, or one tournament's. */
function RegistrationReviewTable({ tournamentId, onChange }: { tournamentId?: number; onChange?: () => void }) {
  const regs = useData<any[]>("/organizer/registrations");
  if (regs.error) return <Notice error>{regs.error}</Notice>;
  if (!regs.data) return <Loading />;
  const rows = tournamentId ? regs.data.filter((r) => r.tournamentId === tournamentId) : regs.data;
  const showTournament = !tournamentId;

  return (
    <Menus>
      <Table columns={`${showTournament ? "1.8fr " : ""}1.8fr 0.9fr 1.1fr 0.8fr 3.2rem`}>
        <Table.Header>
          {showTournament && <div>Tournament</div>}
          <div>Team or alliance</div>
          <div>Type</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div></div>
        </Table.Header>
        <Table.Body data={rows} empty="No registrations are waiting."
          render={(r) => (
            <RegistrationReviewRow key={`${r.tournamentId}-${r.participant}`} reg={r} showTournament={showTournament}
              onChange={() => { regs.reload(); onChange?.(); }} />
          )} />
      </Table>
    </Menus>
  );
}

export default RegistrationReviewTable;
