// Players & Rankings: my rank and rating, leaderboards for players, teams and alliances, and the rank ladder
import { useState } from "react";
import { useNavigate } from "react-router";
import {
  AllianceLink, Btn, enc, Field, FormRow, Input, Page, Panel, Show, Table, Tabs, TeamLink, useData, useMe,
  useTab, Pill, type Me,
} from "../lib/pageKit";
import LeaderboardTable from "../components/rankings/LeaderboardTable";
import LeaderboardTableOperations from "../components/rankings/LeaderboardTableOperations";
import type { BoardKind } from "../components/rankings/LeaderboardRow";
import { RankWheel, WinLossDonut } from "../components/stats/StatCharts";

function MyRanking({ me }: { me: Me }) {
  const stats = useData<any>("/player/stats");
  const team = me.team?.status === "accepted" ? me.team.name : null;
  const teamInfo = useData<any>(team ? `/teams/${enc(team)}` : null);
  const alliance = me.alliance?.status === "accepted" ? me.alliance.name : null;
  const allianceInfo = useData<any>(alliance ? `/alliances/${enc(alliance)}` : null);
  const points = me.points ?? 0;
  return (
    <Panel title="My rank and rating" desc="Player points change with match results; team and alliance points change with tournament placements.">
      <div className="pg-grid">
        <div>
          <h4 className="pg-chart-title">Wins and losses</h4>
          <Show from={stats}>{(s) => <WinLossDonut won={s.matchesWon} lost={Math.max(0, s.matchesPlayed - s.matchesWon)} />}</Show>
        </div>
        <div>
          <h4 className="pg-chart-title">Rank progress</h4>
          <RankWheel points={stats.data?.points ?? points} rankName={stats.data?.rankName ?? me.rankName} />
        </div>
      </div>
      {(team || alliance) && (
        <div className="pg-list">
          {team && teamInfo.data && (
            <div className="pg-item">
              <div><p className="pg-item__title"><TeamLink name={team} /></p><p className="pg-item__desc">Your team</p></div>
              <span><Pill tone="info">{teamInfo.data.rankName}</Pill> {teamInfo.data.points} pts</span>
            </div>
          )}
          {alliance && allianceInfo.data && (
            <div className="pg-item">
              <div><p className="pg-item__title"><AllianceLink name={alliance} /></p><p className="pg-item__desc">Your alliance</p></div>
              <span><Pill tone="info">{allianceInfo.data.rankName}</Pill> {allianceInfo.data.points} pts</span>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function Board({ kind, me }: { kind: BoardKind; me?: Me }) {
  // highlight the user's own row: their name, team or alliance
  const mine = [me?.username, me?.team?.status === "accepted" ? me.team.name : undefined,
    me?.alliance?.status === "accepted" ? me.alliance.name : undefined].filter(Boolean) as string[];
  return (
    <>
      <LeaderboardTableOperations kind={kind} />
      <LeaderboardTable kind={kind} me={mine} />
    </>
  );
}

type Tab = "players" | "teams" | "alliances";

export default function PlayersPage() {
  const me = useMe();
  const ranks = useData<any[]>("/ranks");
  const navigate = useNavigate();
  const [find, setFind] = useState("");
  const tabs = [
    { id: "players" as Tab, label: "Players" },
    { id: "teams" as Tab, label: "Teams" },
    { id: "alliances" as Tab, label: "Alliances" },
  ];
  const [tab, setTab] = useTab(tabs);
  return (
    <Page title="Players & Rankings" intro="Your rank and rating, the leaderboards and the points each rank needs."
      actions={
        <FormRow onSubmit={() => find && navigate(`/players/${enc(find.trim())}`)}>
          <Field label="Find a player"><Input placeholder="Exact username" value={find} onChange={(e) => setFind(e.target.value)} /></Field>
          <Btn type="submit">Open</Btn>
        </FormRow>
      }>
      {me.data?.role === "player" && <MyRanking me={me.data} />}
      <div className="pg-grid" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)" }}>
        <Panel title="Leaderboards">
          <Tabs tabs={tabs} active={tab} onChange={setTab} />
          <Board key={tab} kind={tab} me={me.data} />
        </Panel>
        <Panel title="Ranks" desc="Points needed for each rank.">
          <Show from={ranks}>{(rows) => (
            <Table rows={[...rows].sort((a, b) => a.requiredPoints - b.requiredPoints)} columns={[
              { key: "name", title: "Rank", render: (r) => (me.data?.rankName === r.name ? <><b>{r.name}</b> <Pill tone="info">You</Pill></> : r.name) },
              { key: "requiredPoints", title: "From", align: "right" },
            ]} />
          )}</Show>
        </Panel>
      </div>
    </Page>
  );
}
