import { useNavigate } from "react-router";
import { Settings, Trash2 } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api } from "../../lib/apiClient";
import { Pill, StatusPill, TournamentLink, fmtDay } from "../../lib/pageKit";

/** One of the organizer's tournaments, with what is waiting for them. */
function MyTournamentRow({ tournament, onChange }: { tournament: any; onChange: () => void }) {
  const navigate = useNavigate();
  const {
    id, tournamentName, startDate, type, status, tooFewParticipants,
    pendingRegistrations, matchesWithoutResult, pendingDisputes,
  } = tournament;
  const count = (n: number, tone: "warn" | "bad") => (n ? <Pill tone={tone}>{n}</Pill> : <span className="pg-muted">0</span>);

  return (
    <Table.Row>
      <div className="ui-cell--name"><TournamentLink id={id} name={tournamentName} /></div>
      <div>{fmtDay(startDate)}</div>
      <div><Pill>{type}</Pill></div>
      <div>{tooFewParticipants ? <Pill tone="bad">Too few teams</Pill> : <StatusPill value={status} />}</div>
      <div className="ui-cell--num">{count(pendingRegistrations, "warn")}</div>
      <div className="ui-cell--num">{count(matchesWithoutResult, "warn")}</div>
      <div className="ui-cell--num">{count(pendingDisputes, "bad")}</div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={id} />
          <Menus.List id={id}>
            <Menus.Button icon={<Settings size={16} />} onClick={() => navigate(`/tournaments/${id}`)}>Manage</Menus.Button>
            {(status === "upcoming" || tooFewParticipants) && (
              <Modal.Open opens="cancel">
                <Menus.Button icon={<Trash2 size={16} />}>Cancel tournament</Menus.Button>
              </Modal.Open>
            )}
          </Menus.List>
          <Modal.Window name="cancel">
            <ConfirmAction title={`Cancel ${tournamentName}`} confirmLabel="Cancel tournament" danger
              onConfirm={async () => { await api.del(`/organizer/tournaments/${id}`); onChange(); }}>
              The tournament is deleted for everyone, with its registrations and matches. This cannot be undone, and is only possible before any result is recorded.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

export default MyTournamentRow;
