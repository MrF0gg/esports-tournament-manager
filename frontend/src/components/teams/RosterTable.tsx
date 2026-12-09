import { useNavigate } from "react-router";
import { Crown, Eye, UserMinus } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import { api, refreshStoredUser } from "../../lib/apiClient";
import { Pill, PlayerLink, enc } from "../../lib/pageKit";

function RosterRow({ player, leaderTools, onChange }: { player: any; leaderTools: boolean; onChange: () => void }) {
  const navigate = useNavigate();
  const { username, isLeader, rankName, points } = player;

  return (
    <Table.Row>
      <div className="ui-cell--name"><PlayerLink name={username} /></div>
      <div>{isLeader ? <Pill tone="info">Leader</Pill> : "Member"}</div>
      <div><Pill>{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={username} />
          <Menus.List id={username}>
            <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/players/${enc(username)}`)}>See player</Menus.Button>
            {leaderTools && !isLeader && (
              <>
                <Modal.Open opens="lead"><Menus.Button icon={<Crown size={16} />}>Make leader</Menus.Button></Modal.Open>
                <Modal.Open opens="remove"><Menus.Button icon={<UserMinus size={16} />}>Remove from team</Menus.Button></Modal.Open>
              </>
            )}
          </Menus.List>
          <Modal.Window name="lead">
            <ConfirmAction title={`Make ${username} the leader`} confirmLabel="Make leader"
              onConfirm={async () => { await api.post("/leader/transfer", { player: username }); await refreshStoredUser(); onChange(); }}>
              {username} will lead the team and you become a member.
            </ConfirmAction>
          </Modal.Window>
          <Modal.Window name="remove">
            <ConfirmAction title={`Remove ${username}`} confirmLabel="Remove" danger
              onConfirm={async () => { await api.post("/leader/members/remove", { player: username }); onChange(); }}>
              {username} leaves the team and is taken out of its upcoming lineups.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

/** A team's players. The team's leader gets Make leader and Remove. */
function RosterTable({ roster, leaderTools, onChange }: { roster: any[]; leaderTools: boolean; onChange: () => void }) {
  return (
    <Menus>
      <Table columns="2fr 1fr 1.2fr 0.8fr 3.2rem">
        <Table.Header>
          <div>Player</div>
          <div>Role</div>
          <div>Rank</div>
          <div className="ui-cell--num">Points</div>
          <div></div>
        </Table.Header>
        <Table.Body data={roster} render={(p) => <RosterRow key={p.username} player={p} leaderTools={leaderTools} onChange={onChange} />} />
      </Table>
    </Menus>
  );
}

export default RosterTable;
