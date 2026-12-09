import { useNavigate } from "react-router";
import { Eye } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { AllianceLink, Pill, PlayerLink, TeamLink, enc } from "../../lib/pageKit";

export type BoardKind = "players" | "teams" | "alliances";

const pathOf: Record<BoardKind, string> = { players: "players", teams: "teams", alliances: "alliances" };

function LeaderboardRow({ entry, kind, highlight }: { entry: any; kind: BoardKind; highlight?: boolean }) {
  const navigate = useNavigate();
  const { position, name, rankName, points } = entry;
  const NameLink = kind === "players" ? PlayerLink : kind === "teams" ? TeamLink : AllianceLink;

  return (
    <Table.Row>
      <div className={`ui-cell--position ${position <= 3 ? `ui-cell--top${position}` : ""}`}>{position}</div>
      <div className="ui-cell--name"><NameLink name={name} /> {highlight && <Pill tone="info">You</Pill>}</div>
      <div><Pill tone="info">{rankName}</Pill></div>
      <div className="ui-cell--num">{points}</div>

      <Menus.Menu>
        <Menus.Toggle id={name} />
        <Menus.List id={name}>
          <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/${pathOf[kind]}/${enc(name)}`)}>See profile</Menus.Button>
        </Menus.List>
      </Menus.Menu>
    </Table.Row>
  );
}

export default LeaderboardRow;
