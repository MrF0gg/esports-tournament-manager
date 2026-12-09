import { useNavigate } from "react-router";
import { Crown, Eye, UserMinus } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api, refreshStoredUser } from "../../lib/apiClient";
import { Pill, TeamLink, enc } from "../../lib/pageKit";

function AllianceTeamRow({ team, leadingTeam, myTeam, leads, onChange }: {
  team: any; leadingTeam: string; myTeam?: string; leads: boolean; onChange: () => void;
}) {
  const navigate = useNavigate();
  const { name, rankName, points } = team;

  return (
    <Table.Row>
      <div className="ui-cell--name"><TeamLink name={name} /></div>
      <div>{name === leadingTeam ? <Pill tone="info">Leading team</Pill> : name === myTeam ? <Pill>Your team</Pill> : <span>&mdash;</span>}</div>
      <div><Pill>{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={name} />
          <Menus.List id={name}>
            <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/teams/${enc(name)}`)}>See team</Menus.Button>
            {leads && name !== leadingTeam && (
              <>
                <Modal.Open opens="lead"><Menus.Button icon={<Crown size={16} />}>Make leading team</Menus.Button></Modal.Open>
                <Modal.Open opens="remove"><Menus.Button icon={<UserMinus size={16} />}>Remove from alliance</Menus.Button></Modal.Open>
              </>
            )}
          </Menus.List>
          <Modal.Window name="lead">
            <ConfirmAction title={`Make ${name} the leading team`} confirmLabel="Make leading team"
              onConfirm={async () => { await api.post("/leader/alliance-lead", { team: name }); await refreshStoredUser(); onChange(); }}>
              {name}'s leader becomes the alliance leader, and you no longer lead the alliance.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="remove">
            <ConfirmAction title={`Remove ${name}`} confirmLabel="Remove" danger
              onConfirm={async () => { await api.post("/leader/alliance-teams/remove", { team: name }); onChange(); }}>
              {name} leaves the alliance.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

/** Teams of an alliance. The alliance leader can change the leading team or remove teams. */
function AllianceTeamsTable({ teams, leadingTeam, myTeam, leads, onChange }: {
  teams: any[]; leadingTeam: string; myTeam?: string; leads: boolean; onChange: () => void;
}) {
  return (
    <Menus>
      <Table columns="2fr 1.3fr 1.2fr 0.8fr 3.2rem">
        <Table.Header>
          <div>Team</div>
          <div>Role</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div></div>
        </Table.Header>
        <Table.Body data={teams} render={(t) => (
          <AllianceTeamRow key={t.name} team={t} leadingTeam={leadingTeam} myTeam={myTeam} leads={leads} onChange={onChange} />
        )} />
      </Table>
    </Menus>
  );
}

export default AllianceTeamsTable;
