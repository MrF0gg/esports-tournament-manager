// Public detail pages: one team, one alliance, one player
import { useParams } from "react-router";
import {
  enc, fmtDay, MatchLink, Page, Panel, PlayerLink, Show, StatusPill, Table, TeamLink, TournamentLink, useData, Pill,
  PlacementCell, protectionText, TournamentPoints,
} from "../lib/pageKit";
import { TeamFriendlies } from "../components/matches/Friendlies";
import { TeamCard, TeamHistory } from "./TeamsPage";
import { AllianceHistory } from "./AlliancesPage";
import { RankWheel, ShareDonut, WinLossDonut } from "../components/stats/StatCharts";

export function TeamDetailPage() {
  const { name = "" } = useParams();
  return (
    <Page title={name} intro="Team roster, rank and tournament history.">
      <TeamCard key={name} team={name} />
      <TeamHistory key={`h-${name}`} team={name} />
      <TeamFriendlies key={`f-${name}`} team={name} />
    </Page>
  );
}

export function AllianceDetailPage() {
  const { name = "" } = useParams();
  const a = useData<any>(`/alliances/${enc(name)}`);
  return (
    <Page title={name} intro="An alliance of teams, led by the leader of its founding team.">
      <Show from={a}>{(d) => (
        <>
          <div className="pg-grid">
            <Panel title="Alliance rank" desc={d.status === "disbanded"
              ? <><Pill tone="bad">Disbanded</Pill> This alliance was disbanded: its teams left. Its history stays.</>
              : <>Led by {d.leader ? <PlayerLink name={d.leader} /> : "-"}.</>}>
              <RankWheel points={d.points} rankName={d.rankName} />
              <p className="pg-muted"><Pill tone={d.lossProtection > 0 ? "ok" : undefined}>Loss protection: {d.lossProtection}</Pill>{" "}
                {protectionText(d.lossProtection)}</p>
            </Panel>
            <Panel title="Points by team" desc="How much each team brings to the alliance.">
              <ShareDonut center={d.teams.length} sub="teams" items={d.teams.map((t: any) => ({ label: t.name, value: t.points }))} />
            </Panel>
          </div>
          <Panel title="Teams" desc={`Founded ${fmtDay(d.foundingDate)}.${d.leadingTeam ? ` Leading team: ${d.leadingTeam}.` : ""}`}>
            <Table rows={d.teams} columns={[
              { key: "name", title: "Team", render: (t) => <TeamLink name={t.name} /> },
              { key: "lead", title: "", render: (t) => (t.name === d.leadingTeam ? <Pill tone="info">Leading team</Pill> : null) },
              { key: "rankName", title: "Rank" },
              { key: "points", title: "Points", align: "right" },
            ]} />
          </Panel>
        </>
      )}</Show>
      <AllianceHistory key={`h-${name}`} alliance={name} />
    </Page>
  );
}

/** Wins in a row and what the next win is worth (x1.1 from the third win, up to x1.5; a loss resets it). */
export function WinStreak({ streak, next }: { streak: number; next: number }) {
  return (
    <>
      <Pill tone={streak >= 2 ? "ok" : undefined}>Win streak: {streak}</Pill>{" "}
      {next > 1 ? `The next win is worth x${next.toFixed(1)} points.` : "From the third win in a row, wins are worth more points (up to x1.5)."}
    </>
  );
}

export function PlayerDetailPage() {
  const { name = "" } = useParams();
  const p = useData<any>(`/players/${enc(name)}`);
  const matches = useData<any[]>(`/matches?player=${enc(name)}&_end=20&_sort=scheduledTime&_order=desc`);
  const played = useData<any[]>(`/matches?player=${enc(name)}&status=played&_end=500`);
  return (
    <Page title={name} intro="Player profile: points, rank, team and recent matches.">
      <Show from={p}>{(d) => (
        <div className="pg-grid">
          <Panel title="Rank progress" desc={d.deleted ? "This player deleted their account. Their past results stay."
            : <>{d.isTeamLeader ? "Leads" : d.team ? "Plays for" : "No team"} {d.team && <TeamLink name={d.team} />}</>}>
            <RankWheel points={d.points} rankName={d.rankName} />
            <p className="pg-muted"><WinStreak streak={d.winStreak} next={d.nextWinMultiplier} /></p>
          </Panel>
          <Panel title="Wins and losses" desc="Finished matches this player was in the lineup for, counted for their current team.">
            {/* a lineup player played for their team in that match */}
            <Show from={played}>{(rows) => {
              const mine = rows.filter((m) => d.team && (m.team1 === d.team || m.team2 === d.team));
              const won = mine.filter((m) => m.winner === d.team).length;
              return <WinLossDonut won={won} lost={mine.length - won} />;
            }}</Show>
          </Panel>
        </div>
      )}</Show>
      <Panel title="Recent matches" desc="Matches this player was in the lineup for.">
        <Show from={matches}>{(rows) => (
          <Table rows={rows} empty="No matches yet." columns={[
            { key: "matchName", title: "Match", render: (m) => <MatchLink id={m.id} name={m.matchName} /> },
            { key: "tournamentName", title: "Tournament" },
            { key: "teams", title: "Teams", render: (m) => `${m.team1} vs ${m.team2}` },
            { key: "status", title: "Status", render: (m) => <StatusPill value={m.status} /> },
            { key: "winner", title: "Winner", render: (m) => m.winner ?? "-" },
          ]} />
        )}</Show>
      </Panel>
    </Page>
  );
}
