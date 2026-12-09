import { useNavigate } from "react-router";
import { Eye, UserPlus } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { Pill, StatusPill, TournamentLink, fmtDay } from "../../lib/pageKit";
import { useRegisterTournament } from "../../hooks/useRegisterTournament";
import { Eligibility } from "../../hooks/useOPenTournaments";

function TournamentRow({
  tournament,
  eligibility,
  showEntry,
  onRegistered,
}: {
  tournament: any;
  /** only for leaders: can they register, and if not, why */
  eligibility?: Eligibility;
  showEntry: boolean;
  onRegistered: () => void;
}) {
  const navigate = useNavigate();
  const { isRegistering, registerTournament } =
    useRegisterTournament(onRegistered);

  const {
    id: tournamentId,
    tournamentName,
    type,
    games,
    startDate,
    endDate,
    country,
    minimumRankName,
    status,
  } = tournament;

  const canRegister = status === "upcoming" && !!eligibility?.canRegister;

  return (
    <Table.Row>
      <div className="ui-cell--name">
        <TournamentLink id={tournamentId} name={tournamentName} />
      </div>
      <div>
        <Pill>{type}</Pill>
      </div>
      <div className="ui-cell--muted">{games}</div>
      <div>
        {fmtDay(startDate)} → {fmtDay(endDate)}
      </div>
      <div>{country}</div>
      <div>{minimumRankName ?? "-"}</div>
      <div>
        <StatusPill value={status} />
      </div>
      {showEntry && (
        <div>
          {status !== "upcoming" || !eligibility ? (
            <span>&mdash;</span>
          ) : canRegister ? (
            <Pill tone="ok">Open</Pill>
          ) : (
            <Pill
              tone={
                eligibility.reason === "Already registered" ? "info" : undefined
              }
            >
              {eligibility.reason}
            </Pill>
          )}
        </div>
      )}

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={tournamentId} />

          <Menus.List id={tournamentId}>
            <Menus.Button
              icon={<Eye size={16} />}
              onClick={() => navigate(`/tournaments/${tournamentId}`)}
            >
              See details
            </Menus.Button>

            {canRegister && (
              <Modal.Open opens="register">
                <Menus.Button icon={<UserPlus size={16} />}>
                  Register
                </Menus.Button>
              </Modal.Open>
            )}
          </Menus.List>

          <Modal.Window name="register">
            <ConfirmAction
              title={`Register for ${tournamentName}`}
              confirmLabel={isRegistering ? "Registering…" : "Register"}
              onConfirm={() => registerTournament(tournamentId)}
            >
              Your {type === "alliance" ? "alliance" : "team"} will ask to enter
              this tournament. The organizer approves or rejects the
              registration.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

export default TournamentRow;
