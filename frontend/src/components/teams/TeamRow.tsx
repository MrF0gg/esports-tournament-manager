import { useNavigate } from "react-router";
import { Eye, Shield } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { AllianceLink, Pill, PlayerLink, TeamLink, enc, fmtDay } from "../../lib/pageKit";

function TeamRow({ team }: { team: any }) {
  const navigate = useNavigate();
  const { name, leader, rankName, points, numberOfPlayers, allianceName, foundingDate } = team;

  return (
    <Table.Row>
      <div className="ui-cell--name"><TeamLink name={name} /></div>
      <div><PlayerLink name={leader} /></div>
      <div><Pill tone="info">{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>
      <div className="ui-cell--num">{numberOfPlayers}</div>
      <div>{allianceName ? <AllianceLink name={allianceName} /> : <span>&mdash;</span>}</div>
      <div>{fmtDay(foundingDate)}</div>

      <Menus.Menu>
        <Menus.Toggle id={name} />
        <Menus.List id={name}>
          <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/teams/${enc(name)}`)}>See team</Menus.Button>
          {allianceName && (
            <Menus.Button icon={<Shield size={16} />} onClick={() => navigate(`/alliances/${enc(allianceName)}`)}>See alliance</Menus.Button>
          )}
        </Menus.List>
      </Menus.Menu>
    </Table.Row>
  );
}

export default TeamRow;
