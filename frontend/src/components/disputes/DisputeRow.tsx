import { useNavigate } from "react-router";
import { Check, Eye, X } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api } from "../../lib/apiClient";
import { MatchLink, StatusPill, fmtTime } from "../../lib/pageKit";

/** A dispute on one of the organizer's tournaments. */
function DisputeRow({ dispute, onChange }: { dispute: any; onChange: () => void }) {
  const navigate = useNavigate();
  const { matchId, matchName, tournamentName, teamName, leaderName, team1, team2, winner, description, status, date } = dispute;
  const id = `${matchId}-${leaderName}`;
  const other = winner === team1 ? team2 : team1;
  const decide = (uphold: boolean) => async () => {
    await api.post("/organizer/disputes/decision", { leader: leaderName, matchId, uphold });
    onChange();
  };

  return (
    <Table.Row>
      <div>
        <div className="ui-cell--name"><MatchLink id={matchId} name={matchName} /></div>
        <div className="pg-muted">{tournamentName}</div>
      </div>
      <div>{teamName}<div className="pg-muted">{leaderName}</div></div>
      <div><b>{winner}</b></div>
      <div className="ui-cell--wrap">{description}</div>
      <div>{fmtTime(date)}</div>
      <div><StatusPill value={status} /></div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={id} />
          <Menus.List id={id}>
            <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/matches/${matchId}`)}>See match</Menus.Button>
            {status === "pending" && (
              <>
                <Modal.Open opens="uphold"><Menus.Button icon={<Check size={16} />}>Uphold (change winner)</Menus.Button></Modal.Open>
                <Modal.Open opens="reject"><Menus.Button icon={<X size={16} />}>Reject (keep result)</Menus.Button></Modal.Open>
              </>
            )}
          </Menus.List>
          <Modal.Window name="uphold">
            <ConfirmAction title="Uphold the dispute" confirmLabel="Uphold" onConfirm={decide(true)}>
              The winner of {matchName} changes from <b>{winner}</b> to <b>{other}</b>.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="reject">
            <ConfirmAction title="Reject the dispute" confirmLabel="Reject" danger onConfirm={decide(false)}>
              The result stands: <b>{winner}</b> won {matchName}.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

export default DisputeRow;
