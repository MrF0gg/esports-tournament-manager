import { useNavigate } from "react-router";
import { Eye, Trophy } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import { MatchLink, Pill, StatusPill, TeamLink, fmtTime } from "../../lib/pageKit";

function MatchRow({ match, myTeam, showLineup }: {
  match: any;
  /** the player's team, to show Win / Loss from their side */
  myTeam?: string;
  showLineup: boolean;
}) {
  const navigate = useNavigate();

  const {
    id: matchId,
    matchName,
    scheduledTime,
    tournamentId,
    tournamentName,
    game,
    team1,
    team2,
    winner,
    status,
    inLineup,
  } = match;

  const ours = !!myTeam && (team1 === myTeam || team2 === myTeam);

  return (
    <Table.Row>
      <div>{fmtTime(scheduledTime)}</div>
      <div className="ui-cell--name"><MatchLink id={matchId} name={matchName} /></div>
      <div className="ui-cell--muted">{tournamentName}</div>
      <div>{game}</div>
      <div><TeamLink name={team1} /> vs <TeamLink name={team2} /></div>
      {showLineup && <div>{inLineup ? <Pill tone="info">You play</Pill> : <span>&mdash;</span>}</div>}
      <div><StatusPill value={status} /></div>
      <div>
        {!winner ? <span>&mdash;</span>
          : ours ? <Pill tone={winner === myTeam ? "ok" : "bad"}>{winner === myTeam ? "Win" : "Loss"}</Pill>
          : <b>{winner}</b>}
      </div>

      <Menus.Menu>
        <Menus.Toggle id={matchId} />
        <Menus.List id={matchId}>
          <Menus.Button icon={<Eye size={16} />} onClick={() => navigate(`/matches/${matchId}`)}>
            See details
          </Menus.Button>
          <Menus.Button icon={<Trophy size={16} />} onClick={() => navigate(`/tournaments/${tournamentId}`)}>
            Open tournament
          </Menus.Button>
        </Menus.List>
      </Menus.Menu>
    </Table.Row>
  );
}

export default MatchRow;
