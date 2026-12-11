// Matches: schedule and results for everyone; lineups for leaders; results for organizers
import { useState } from "react";
import { api } from "../lib/apiClient";
import {
  Btn, enc, Field, fmtTime, MatchLink, Notice, Page, Panel, Pill, Select, Show, Table,
  Tabs, Toolbar, useAction, useData, useMe, useTab, useUser, isCompetitor,
} from "../lib/pageKit";
import { OrganizerMatches } from "./organizerTools";
import MatchTable from "../components/matches/MatchTable";
import MatchTableOperations from "../components/matches/MatchTableOperations";
import { LeaderFriendlies, TeamFriendlies } from "../components/matches/Friendlies";

function Schedule() {
  return (
    <Panel title="Schedule and results" desc="Every match in every tournament. Use the menu on a row to see the lineups.">
      <MatchTableOperations />
      <MatchTable />
    </Panel>
  );
}

function MyMatches({ team }: { team?: string }) {
  return (
    <Panel title="My matches" desc="Your team's matches and the ones you are in the lineup for.">
      <MatchTableOperations />
      <MatchTable mine myTeam={team} />
    </Panel>
  );
}

function LineupPicker({ match, roster, onSaved }: { match: any; roster: string[]; onSaved: () => void }) {
  const act = useAction();
  const [chosen, setChosen] = useState<string[]>(match.lineup ?? []);
  const toggle = (u: string) => setChosen(chosen.includes(u) ? chosen.filter((x) => x !== u) : [...chosen, u]);
  const short = chosen.length !== match.playersNeeded;
  return (
    <div className="pg-item" style={{ alignItems: "flex-start", flexDirection: "column" }}>
      <div>
        <p className="pg-item__title"><MatchLink id={match.id} name={match.matchName} /></p>
        <p className="pg-item__desc">{fmtTime(match.scheduledTime)} · {match.game} · pick {match.playersNeeded} players
          {match.status === "awaiting result" && <>{" "}<Pill tone="warn">time passed: the result waits for the lineups</Pill></>}
          {" "}<Pill tone={short ? "warn" : "ok"}>{chosen.length} / {match.playersNeeded} chosen</Pill></p>
        {roster.length < match.playersNeeded && (
          <p className="pg-item__desc"><Pill tone="bad">Your team has only {roster.length} players: add members, or (in an alliance
            tournament) ask your alliance leader to send another team to this game.</Pill></p>
        )}
      </div>
      {act.banner}
      <div className="pg-checks">
        {roster.map((u) => (
          <label key={u}><input type="checkbox" checked={chosen.includes(u)} onChange={() => toggle(u)} />{u}</label>
        ))}
      </div>
      <Btn small kind="primary" disabled={act.busy}
        onClick={() => act.run(() => api.post("/leader/lineups", { matchId: match.id, players: chosen }), "Lineup saved.", onSaved)}>Save lineup</Btn>
    </div>
  );
}

/** Team leader: choose who plays each match that still needs its result, including one whose time has
 *  passed (a round drawn late): its result cannot be recorded until both lineups are full. */
function Lineups({ team }: { team: string }) {
  const matches = useData<any[]>("/leader/matches?_end=500");
  const short = useData<any[]>("/leader/short-lineups");
  const roster = useData<any>(`/teams/${enc(team)}`);
  const reload = () => { matches.reload(); short.reload(); };
  return (
    <>
      <Show from={short}>{(rows) => rows.length > 0 && (
        <Panel tone="warn" title="Lineups that need players" desc="A ban or a player leaving can leave a lineup short. Pick replacements below.">
          <Table rows={rows} columns={[
            { key: "matchName", title: "Match" },
            { key: "scheduledTime", title: "Time", render: (r) => fmtTime(r.scheduledTime) },
            { key: "playersAssigned", title: "Assigned", align: "right" },
            { key: "playersNeeded", title: "Needed", align: "right" },
          ]} />
        </Panel>
      )}</Show>
      <Panel title="Lineups for upcoming matches" desc={`Choose which ${team} players play each match.`}>
        <Show from={matches}>{(all) => {
          const rows = all.filter((m) => !m.winner && !m.completed);
          return (
          <Show from={roster}>{(t) => rows.length === 0 ? <p className="pg-empty">No upcoming matches for your team.</p> : (
            <div className="pg-list">
              {rows.map((m) => <LineupPicker key={m.id} match={m} roster={t.roster.map((p: any) => p.username)} onSaved={reload} />)}
            </div>
          )}</Show>
          );
        }}</Show>
      </Panel>
    </>
  );
}

/** Alliance leader: which team plays each game of the alliance's matches. */
function AllianceMatches() {
  const act = useAction();
  const rows = useData<any[]>("/leader/alliance-matches");
  return (
    <Panel title="Alliance matches" desc="Each game is played by one of the alliance's teams; that team's leader then picks the players.">
      {act.banner}
      <Show from={rows}>{(list) => (
        <Table rows={list} empty="No upcoming alliance matches." columns={[
          { key: "matchName", title: "Match", render: (m) => <MatchLink id={m.id} name={m.matchName} /> },
          { key: "scheduledTime", title: "Time", render: (m) => fmtTime(m.scheduledTime) },
          { key: "game", title: "Game" },
          { key: "ourTeam", title: "Our team", render: (m) => <b>{m.ourTeam}</b> },
          { key: "x", title: "Swap for", render: (m) => m.otherTeams?.length ? (
            <div className="pg-btn-row">
              {m.otherTeams.map((team: string) => (
                <Btn key={team} small disabled={act.busy} onClick={() => act.run(
                  () => api.post("/leader/alliance-matches/team", { matchId: m.id, team }), `${team} will play ${m.game}.`, rows.reload)}>{team}</Btn>
              ))}
            </div>
          ) : "-" },
        ]} />
      )}</Show>
    </Panel>
  );
}

/** Organizer: pick one of their tournaments and record results. */
function OrganizerResults() {
  const mine = useData<any[]>("/organizer/tournaments?_end=200&_sort=startDate&_order=desc");
  const [id, setId] = useState("");
  return (
    <Panel title="Record results" desc="Pick one of your tournaments to record winners, correct results or change venues and referees.">
      <Show from={mine}>{(rows) => {
        const busy = rows.filter((r) => r.matchesWithoutResult > 0);
        return (
          <Toolbar>
            <Field label="Tournament" wide>
              <Select placeholder="Choose a tournament" value={id} onChange={setId}
                options={rows.map((r) => ({ value: r.id, label: `${r.tournamentName}${r.matchesWithoutResult ? ` (${r.matchesWithoutResult} results missing)` : ""}` }))} />
            </Field>
            {!id && busy.length > 0 && <span className="pg-muted">{busy.length} tournament(s) have results missing.</span>}
          </Toolbar>
        );
      }}</Show>
      {id && <OrganizerMatches key={id} tournamentId={Number(id)} onChange={mine.reload} />}
    </Panel>
  );
}

type Tab = "mine" | "lineups" | "alliance" | "friendlies" | "results" | "all";

export default function MatchesPage() {
  const user = useUser();
  const me = useMe();
  const competitor = isCompetitor(user);
  const organizer = user?.role === "Organizer";
  const team = me.data?.team?.status === "accepted" ? me.data.team.name : undefined;
  const tabs = [
    { id: "mine" as Tab, label: "My matches", hidden: !competitor },
    { id: "lineups" as Tab, label: "Lineups", hidden: !me.data?.isTeamLeader || !team },
    { id: "alliance" as Tab, label: "Alliance matches", hidden: !me.data?.isAllianceLeader },
    { id: "friendlies" as Tab, label: "Friendlies", hidden: !team },
    { id: "results" as Tab, label: "Record results", hidden: !organizer },
    { id: "all" as Tab, label: "All matches" },
  ];
  // ?tab=friendlies opens that tab (the dashboard links to it)
  const [tab, setTab] = useTab(tabs, new URLSearchParams(window.location.search).get("tab") as Tab | undefined ?? undefined);
  return (
    <Page title="Matches" intro={organizer
      ? "Follow every match and record the results of your tournaments."
      : "Your schedule, finished results and every match in the system."}>
      {me.error && <Notice error>{me.error}</Notice>}
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === "mine" && <MyMatches team={team} />}
      {tab === "lineups" && team && <Lineups team={team} />}
      {tab === "alliance" && <AllianceMatches />}
      {tab === "friendlies" && team && (me.data?.isTeamLeader ? <LeaderFriendlies team={team} /> : <TeamFriendlies team={team} title="Our friendlies" />)}
      {tab === "results" && <OrganizerResults />}
      {tab === "all" && <Schedule />}
    </Page>
  );
}
