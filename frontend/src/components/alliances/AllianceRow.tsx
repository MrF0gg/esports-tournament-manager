import { useNavigate } from "react-router";
import { Eye, Users } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { AllianceLink, Pill, PlayerLink, TeamLink, enc, fmtDay } from "../../lib/pageKit";

function AllianceRow({ alliance }: { alliance: any }) {
  const navigate = useNavigate();
  const { name, leadingTeam, leader, rankName, points, numberOfTeams, foundingDate } = alliance;

  return (
    <Table.Row>
      <div className="ui-cell--name"><AllianceLink name={name} /></div>
      <div><TeamLink name={leadingTeam} /></div>
      <div><PlayerLink name={leader} /></div>
      <div><Pill tone="info">{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>
      <div className="ui-cell--num">{numberOfTeams}</div>
      <div>{fmtDay(foundingDate)}</div>

      <Menus.Menu>
        <Menus.Toggle id={name} />
        <Menus.List id={name}>
          <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/alliances/${enc(name)}`)}>See alliance</Menus.Button>
          <Menus.Button icon={<Users size={16} />} onClick={() => navigate(`/teams/${enc(leadingTeam)}`)}>See leading team</Menus.Button>
        </Menus.List>
      </Menus.Menu>
    </Table.Row>
  );
}

export default AllianceRow;
