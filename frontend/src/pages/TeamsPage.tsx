// Teams: create, join or leave a team; leaders manage requests and the roster; everyone browses teams
import { useEffect, useState } from "react";
import { api, refreshStoredUser } from "../lib/apiClient";
import {
  AllianceLink, Btn, ConfirmBtn, PlacementCell, Pill, PlayerLink, fmtTime, protectionText, TournamentPoints, enc, Field, fmtDay, FormRow, Input, Page, Panel, Select, Show, StatusPill,
  Table, Tabs, TeamLink, TournamentLink, useAction, useData, useMe, useTab, type Me,
} from "../lib/pageKit";
import RosterTable from "../components/teams/RosterTable";
import JoinRequestTable from "../components/teams/JoinRequestTable";
import TeamTable from "../components/teams/TeamTable";
import TeamTableOperations from "../components/teams/TeamTableOperations";
import { countBy, RankWheel, ShareDonut, WinLossBars, WinLossDonut } from "../components/stats/StatCharts";

/** Team history (tournaments and match record); also used on the team detail page. */
export function TeamHistory({ team }: { team: string }) {
  const h = useData<any>(`/teams/${enc(team)}/history`);
  return (
    <Panel title="History" desc="Tournaments entered, placements and matches won and lost.">
      <Show from={h}>{(d) => (
        <>
          <div className="pg-grid">
            <div>
              <h4 className="pg-chart-title">Wins and losses</h4>
              <WinLossDonut won={d.matchesWon} lost={d.matchesLost} />
            </div>
            <div>
              <h4 className="pg-chart-title">By tournament</h4>
              <WinLossBars empty="No finished matches yet."
                rows={d.tournaments.filter((r: any) => r.matchesPlayed > 0).slice(0, 6)
                  .map((r: any) => ({ label: r.tournamentName, won: r.matchesWon, lost: r.matchesLost }))} />
            </div>
          </div>
          <Table rows={d.tournaments} empty="No tournaments yet." columns={[
            { key: "tournamentName", title: "Tournament", render: (r) => <TournamentLink id={r.tournamentId} name={r.tournamentName} /> },
            { key: "startDate", title: "Starts", render: (r) => fmtDay(r.startDate) },
            { key: "entry", title: "Entered as", render: (r) => r.entry === team ? "Team" : <AllianceLink name={r.entry} /> },
            { key: "registrationStatus", title: "Registration", render: (r) => r.registrationStatus
                ? <StatusPill value={r.registrationStatus} /> : <span className="pg-muted">Not registered</span> },
            { key: "placement", title: "Placement", render: (r) => <PlacementCell row={r} /> },
            { key: "pointsChange", title: "Points", render: (r) => <TournamentPoints row={r} /> },
            { key: "record", title: "W–L", render: (r) => `${r.matchesWon}–${r.matchesLost}` },
          ]} />
        </>
      )}</Show>
    </Panel>
  );
}

/** Team summary card and roster; leaders get remove / make-leader buttons. */
export function TeamCard({ team, leaderTools, onChange, version = 0 }: {
  team: string; leaderTools?: boolean; onChange?: () => void;
  /** bump to reload the card, e.g. after a join request is accepted */
  version?: number;
}) {
  const t = useData<any>(`/teams/${enc(team)}`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (version) t.reload(); }, [version]);
  return (
    <Show from={t}>{(d) => (
      <>
        <div className="pg-grid">
          <Panel title="Team rank" desc={d.status === "disbanded"
            ? <><Pill tone="bad">Disbanded</Pill> This team was disbanded: its players left. Its history stays.</>
            : "Team points change with tournament placements."}>
            <RankWheel points={d.points} rankName={d.rankName} />
            <p className="pg-muted"><Pill tone={d.lossProtection > 0 ? "ok" : undefined}>Loss protection: {d.lossProtection}</Pill>{" "}
              {protectionText(d.lossProtection)}</p>
          </Panel>
          <Panel title="Players by rank" desc={<>Alliance: {d.allianceName ? <AllianceLink name={d.allianceName} /> : "none"}</>}>
            <ShareDonut center={d.roster.length} sub="players" items={countBy(d.roster, (p: any) => p.rankName)} />
          </Panel>
        </div>
        <Panel title="Roster" desc={`Founded ${fmtDay(d.foundingDate)}.${leaderTools ? " Use the menu on a player to make them leader or remove them." : ""}`}>
          <RosterTable roster={d.roster} leaderTools={!!leaderTools} onChange={() => { t.reload(); onChange?.(); }} />
        </Panel>
      </>
    )}</Show>
  );
}

function JoinRequests({ onChange }: { onChange: () => void }) {
  return (
    <Panel title="Join requests" desc="Players asking to join your team.">
      <JoinRequestTable onChange={onChange} />
    </Panel>
  );
}

/** Leader: invite players who are not in a team, and see (or withdraw) the invites sent. */
function TeamInvites() {
  const act = useAction();
  const sent = useData<any[]>("/leader/invites");
  const free = useData<any[]>("/leader/invitable-players");
  const [player, setPlayer] = useState("");
  const reload = () => { sent.reload(); free.reload(); setPlayer(""); };
  return (
    <Panel title="Invite players" desc="Invite a player who is not in a team. If they accept, they join your team and their other invites are deleted.">
      {act.banner}
      <FormRow onSubmit={() => act.run(() => api.post("/leader/invites", { player }), `${player} was invited.`, reload)}>
        <Field label="Player without a team" wide>
          <Select placeholder="Choose a player" required value={player} onChange={setPlayer}
            options={(free.data ?? []).map((p) => ({ value: p.username, label: `${p.username} (${p.rankName}, ${p.points} pts)` }))} />
        </Field>
        <Btn type="submit" kind="primary" disabled={act.busy || !player}>Send invite</Btn>
      </FormRow>
      <Show from={sent}>{(rows) => (
        <Table rows={rows} rowKey={(r) => r.username} empty="No invites waiting for an answer." columns={[
          { key: "username", title: "Invited player", render: (r) => <PlayerLink name={r.username} /> },
          { key: "rankName", title: "Rank", render: (r) => <Pill>{r.rankName}</Pill> },
          { key: "points", title: "Points" },
          { key: "invitedAt", title: "Sent", render: (r) => fmtTime(r.invitedAt) },
          { key: "cancel", title: "", render: (r) => (
            <Btn small kind="danger" disabled={act.busy}
              onClick={() => act.run(() => api.post("/leader/invites/cancel", { player: r.username }), `Invite to ${r.username} withdrawn.`, reload)}>
              Withdraw
            </Btn>
          ) },
        ]} />
      )}</Show>
    </Panel>
  );
}

/** Player without a team: invites from teams, to accept or decline. */
function MyInvites({ onChange }: { onChange: () => void }) {
  const act = useAction();
  const invites = useData<any[]>("/player/invites");
  const answer = (team: string, accept: boolean) => act.run(
    () => api.post("/player/invites/respond", { team, accept }),
    accept ? `You joined ${team}.` : `Invite from ${team} declined.`,
    invites.reload, ...(accept ? [onChange, () => void refreshStoredUser()] : []));
  return (
    <Panel title="Invitations" desc="Teams inviting you to join. Accepting one joins that team and deletes your other invites.">
      {act.banner}
      <Show from={invites}>{(rows) => (
        <Table rows={rows} rowKey={(r) => r.team} empty="No team has invited you yet." columns={[
          { key: "team", title: "Team", render: (r) => <TeamLink name={r.team} /> },
          { key: "rankName", title: "Rank", render: (r) => <Pill>{r.rankName}</Pill> },
          { key: "numberOfPlayers", title: "Players" },
          { key: "leader", title: "Leader", render: (r) => r.leader ? <PlayerLink name={r.leader} /> : "-" },
          { key: "invitedAt", title: "Sent", render: (r) => fmtTime(r.invitedAt) },
          { key: "answer", title: "", render: (r) => (
            <div className="pg-row-actions">
              <Btn small kind="primary" disabled={act.busy} onClick={() => answer(r.team, true)}>Accept</Btn>
              <Btn small disabled={act.busy} onClick={() => answer(r.team, false)}>Decline</Btn>
            </div>
          ) },
        ]} />
      )}</Show>
    </Panel>
  );
}

function NoTeam({ onChange }: { onChange: () => void }) {
  const act = useAction();
  const teams = useData<any[]>("/teams?_end=500&_sort=name");
  const [name, setName] = useState("");
  const [join, setJoin] = useState("");
  const done = () => { onChange(); void refreshStoredUser(); };
  return (
    <>
    <MyInvites onChange={onChange} />
    <div className="pg-grid">
      <Panel title="Create a team" desc="You become its leader and accept the players who ask to join.">
        {act.banner}
        <FormRow onSubmit={() => act.run(() => api.post("/player/teams", { team: name }), `Team ${name} created. You lead it.`, done)}>
          <Field label="Team name" wide><Input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Btn type="submit" kind="primary" disabled={act.busy}>Create team</Btn>
        </FormRow>
      </Panel>
      <Panel title="Join a team" desc="The team's leader must accept your request.">
        <FormRow onSubmit={() => act.run(() => api.post("/player/join-requests", { team: join }), `Request sent to ${join}.`, done)}>
          <Field label="Team" wide>
            <Select placeholder="Choose a team" required value={join} onChange={setJoin}
              options={(teams.data ?? []).map((t) => ({ value: t.name, label: `${t.name} (${t.rankName}, ${t.numberOfPlayers} players)` }))} />
          </Field>
          <Btn type="submit" kind="primary" disabled={act.busy}>Send request</Btn>
        </FormRow>
      </Panel>
    </div>
    </>
  );
}

function MyTeam({ me, reloadMe }: { me: Me; reloadMe: () => void }) {
  const status = useData<{ team: any }>("/player/team");
  const act = useAction();
  const [rosterVersion, setRosterVersion] = useState(0);
  const reload = () => { status.reload(); reloadMe(); };
  return (
    <Show from={status}>{({ team }) => {
      if (!team) return <NoTeam onChange={reload} />;
      if (team.status === "pending") return (
        <>
          <Panel title={`Request to join ${team.name}`} desc={`Waiting for ${team.leader} to accept you.`}>
            {act.banner}
            <div><Btn kind="danger" disabled={act.busy} onClick={() => act.run(() => api.post("/player/team/leave"), "Request cancelled.", reload)}>Cancel request</Btn></div>
          </Panel>
          <MyInvites onChange={reload} />
        </>
      );
      return (
        <>
          <Panel title={<TeamLink name={team.name} />}
            desc={team.isLeader ? "You lead this team." : `You are a member. Led by ${team.leader}.`}
            actions={team.isLeader ? (
              <ConfirmBtn kind="danger" disabled={act.busy} title={`Disband ${team.name}?`} confirmLabel="Disband team"
                question="Every player leaves the team, including you, and it leaves its alliance. Pending registrations are withdrawn and friendlies not played yet are cancelled. The team stays on record as disbanded with its history; it cannot be brought back. Not possible while it is in an unfinished tournament or leads an alliance."
                onConfirm={() => act.run(() => api.post("/leader/team/disband", {}), `${team.name} was disbanded.`, reload, () => void refreshStoredUser())}>
                Disband team
              </ConfirmBtn>
            ) : (
              <ConfirmBtn kind="danger" disabled={act.busy} title={`Leave ${team.name}?`} confirmLabel="Leave team"
                question="You leave the team and its upcoming lineups. To come back, you need to ask to join again."
                onConfirm={() => act.run(() => api.post("/player/team/leave"), `You left ${team.name}.`, reload, () => void refreshStoredUser())}>
                Leave team
              </ConfirmBtn>
            )}>
            {act.banner}
            {team.isLeader && <p className="pg-muted">To leave, first make another player the leader, or disband the team.</p>}
          </Panel>
          {me.isTeamLeader && <JoinRequests onChange={() => { setRosterVersion((v) => v + 1); reload(); }} />}
          {me.isTeamLeader && <TeamInvites />}
          <TeamCard team={team.name} leaderTools={!!me.isTeamLeader} onChange={reload} version={rosterVersion} />
          <TeamHistory team={team.name} />
        </>
      );
    }}</Show>
  );
}

function AllTeams() {
  return (
    <Panel title="All teams">
      <TeamTableOperations />
      <TeamTable />
    </Panel>
  );
}

type Tab = "mine" | "all";

export default function TeamsPage() {
  const me = useMe();
  const tabs = [{ id: "mine" as Tab, label: "My team" }, { id: "all" as Tab, label: "All teams" }];
  const [tab, setTab] = useTab(tabs);
  return (
    <Page title="Teams" intro="Join or create a team, manage your roster and see how every team is doing.">
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === "mine" && <Show from={me}>{(m) => <MyTeam me={m} reloadMe={me.reload} />}</Show>}
      {tab === "all" && <AllTeams />}
    </Page>
  );
}
