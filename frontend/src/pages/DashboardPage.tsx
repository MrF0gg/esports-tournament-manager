// Dashboard: charts of the user's statistics, plus only the actions the user can take
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "../lib/apiClient";
import { Bars, chartColors, Donut, Form, Wheel } from "../lib/charts";
import {
  Btn, fmtDay, fmtTime, MatchLink, Page, Panel, Pill, Show, Table, TournamentLink, useData, useMe, useUser, type Me,
} from "../lib/pageKit";
import { useRegister } from "./TournamentPage";
import { WinStreak } from "./ProfilesPages";

/** The x-total-count of a list route. */
function useTotal(path: string) {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    api.list(path, { _start: 0, _end: 1 }).then((r) => setTotal(r.total)).catch(() => setTotal(null));
  }, [path]);
  return total;
}

const Go = ({ to, children }: { to: string; children: ReactNode }) => <Link className="pg-link" to={to}>{children}</Link>;

/** One thing the user should do, with a button that goes where it is done. */
function Action({ text, to, button }: { text: ReactNode; to: string; button: string }) {
  const navigate = useNavigate();
  return (
    <div className="pg-item">
      <span>{text}</span>
      <Btn small kind="primary" onClick={() => navigate(to)}>{button}</Btn>
    </div>
  );
}

/** Position on the rank ladder. */
function rankProgress(ranks: any[], points: number) {
  const sorted = [...ranks].sort((a, b) => a.requiredPoints - b.requiredPoints);
  const current = [...sorted].reverse().find((r) => points >= r.requiredPoints) ?? sorted[0];
  const next = sorted.find((r) => r.requiredPoints > points);
  if (!next || !current) return { pct: 100, next: null as any };
  return { pct: Math.round(((points - current.requiredPoints) / (next.requiredPoints - current.requiredPoints)) * 100), next };
}

/* ======================= players, members and leaders ======================= */
function CompetitorDashboard({ me }: { me: Me }) {
  const stats = useData<any>("/player/stats");
  const ranks = useData<any[]>("/ranks");
  const played = useData<any[]>("/player/matches?status=played&_sort=scheduledTime&_order=desc&_end=200");
  const upcoming = useData<any[]>("/player/matches?status=upcoming&_sort=scheduledTime&_order=asc&_end=5");
  const team = me.team?.status === "accepted" ? me.team.name : null;
  const leader = !!me.isTeamLeader;

  // things only this user can act on
  const joinReqs = useData<any[]>(leader ? "/leader/join-requests" : null);
  const short = useData<any[]>(leader ? "/leader/short-lineups" : null);
  const allianceReqs = useData<any[]>(me.isAllianceLeader ? "/leader/alliance-requests" : null);
  const friendlies = useData<any>(leader && team ? "/leader/friendlies" : null);
  const toAnswer = (friendlies.data?.friendlies ?? []).filter((f: any) => f.canRespond || f.canRecord || f.canConfirm);

  // matches of the player's team, newest first
  const teamGames = (played.data ?? []).filter((m) => team && (m.team1 === team || m.team2 === team));
  const form = teamGames.slice(0, 10).reverse().map((m) => (m.winner === team ? "W" : "L") as "W" | "L");
  const byGame = Object.entries(teamGames.reduce<Record<string, [number, number]>>((acc, m) => {
    const row = (acc[m.game] ??= [0, 0]);
    row[m.winner === team ? 0 : 1] += 1;
    return acc;
  }, {})).sort((a, b) => b[1][0] + b[1][1] - (a[1][0] + a[1][1])).slice(0, 6);

  const actions = [
    !me.team && <Action key="team" to="/teams" button="Find a team" text="You are not in a team yet, so you cannot play in tournaments." />,
    me.team?.status === "pending" && <Action key="wait" to="/teams" button="View request" text={`Your request to join ${me.team.name} is waiting for its leader.`} />,
    !!joinReqs.data?.length && <Action key="join" to="/teams" button="Review" text={`${joinReqs.data.length} player(s) asked to join your team.`} />,
    !!short.data?.length && <Action key="short" to="/matches" button="Pick players" text={`${short.data.length} upcoming match(es) do not have enough players in the lineup.`} />,
    toAnswer.length > 0 && <Action key="friendly" to="/matches?tab=friendlies" button="Open friendlies"
      text={`${toAnswer.length} friendly match(es) wait for you: an invitation to answer or a result to record or confirm.`} />,
    !!allianceReqs.data?.length && <Action key="ally" to="/alliances" button="Review" text={`${allianceReqs.data.length} team(s) asked to join your alliance.`} />,
  ].filter(Boolean);

  return (
    <>
      {actions.length > 0 && (
        <Panel tone="warn" title="Needs your action" desc="Things waiting for you. This box disappears when there is nothing to do.">
          <div className="pg-list">{actions}</div>
        </Panel>
      )}

      <div className="pg-grid">
        <Panel title="Wins and losses" desc="Matches you played in the lineup.">
          <Show from={stats}>{(s) => (
            <>
            <p className="pg-muted"><WinStreak streak={s.winStreak} next={s.nextWinMultiplier} /></p>
            <Donut center={`${Math.round(s.winRatePct)}%`} sub="win rate" segments={[
              { label: "Won", value: s.matchesWon, color: chartColors.win },
              { label: "Lost", value: Math.max(0, s.matchesPlayed - s.matchesWon), color: chartColors.loss },
            ]} />
            </>
          )}</Show>
        </Panel>
        <Panel title="Rank progress" desc="Your points move with your match results.">
          <Show from={ranks}>{(r) => {
            const points = stats.data?.points ?? me.points ?? 0;
            const { pct, next } = rankProgress(r, points);
            return (
              <Wheel pct={pct} center={stats.data?.rankName ?? me.rankName} sub={`${points} pts`}
                caption={next ? <><b>{next.requiredPoints - points}</b> points to reach <b>{next.name}</b></> : "You hold the top rank."} />
            );
          }}</Show>
        </Panel>
      </div>

      <div className="pg-grid">
        <Panel title="Team results by game" desc={team ? `${team}'s finished matches.` : "Join a team to see results here."}>
          <Show from={played}>{() => (
            <Bars rows={byGame.map(([game, [w, l]]) => ({ label: game, values: [w, l] }))}
              parts={[{ label: "Won", color: chartColors.win }, { label: "Lost", color: chartColors.loss }]}
              empty="No finished matches yet." />
          )}</Show>
        </Panel>
        <Panel title="Recent form" desc="Your team's last 10 results, oldest first.">
          <Show from={played}>{() => <Form results={form} />}</Show>
          <Show from={upcoming}>{(rows) => rows.length > 0 && (
            <>
              <h4 style={{ margin: "8px 0 0", fontSize: 14 }}>Next matches</h4>
              <Table rows={rows} columns={[
                { key: "scheduledTime", title: "When", render: (m) => fmtTime(m.scheduledTime) },
                { key: "matchName", title: "Match", render: (m) => <MatchLink id={m.id} name={`${m.team1} vs ${m.team2}`} /> },
                { key: "inLineup", title: "", render: (m) => (m.inLineup ? <Pill tone="info">You play</Pill> : null) },
              ]} />
            </>
          )}</Show>
        </Panel>
      </div>

      {(me.isTeamLeader || me.isAllianceLeader) && <OpenForRegistration />}
    </>
  );
}

/** Only shown to leaders, and only with tournaments the backend says they can register for right now
 *  (not full, rank high enough, no date clash, not already registered, open entry). Hidden when there are none. */
function OpenForRegistration() {
  const open = useData<any[]>("/leader/open-tournaments");
  const reg = useRegister(open.reload);
  const rows = (open.data ?? []).filter((t) => t.canRegister).slice(0, 5);
  if (!rows.length) return reg.banner ? <>{reg.banner}</> : null;
  return (
    <Panel title="You can register for" desc="Upcoming tournaments your team or alliance can enter right now. The organizer approves each registration."
      actions={<Go to="/tournaments">All tournaments</Go>}>
      {reg.banner}
      <Table rows={rows} columns={[
        { key: "tournamentName", title: "Tournament", render: (t) => <TournamentLink id={t.id} name={t.tournamentName} /> },
        { key: "type", title: "Type", render: (t) => <Pill>{t.type}</Pill> },
        { key: "games", title: "Games" },
        { key: "startDate", title: "Starts", render: (t) => fmtDay(t.startDate) },
        { key: "places", title: "Places", align: "right" },
        { key: "x", title: "", render: (t) => <Btn small kind="primary" disabled={reg.busy} onClick={() => reg.register(t)}>Register</Btn> },
      ]} />
    </Panel>
  );
}

/* ======================= organizers ======================= */
function OrganizerDashboard() {
  const mine = useData<any[]>("/organizer/tournaments?_end=200&_sort=startDate&_order=desc");
  return (
    <Show from={mine}>{(rows) => {
      const count = (s: string) => rows.filter((t) => t.status === s).length;
      const sum = (k: string) => rows.reduce((n, t) => n + (t[k] ?? 0), 0);
      const attention = rows.filter((t) => t.pendingRegistrations || t.matchesWithoutResult || t.pendingDisputes || t.tooFewParticipants);
      const actions = [
        sum("pendingRegistrations") > 0 && <Action key="r" to="/tournaments" button="Review" text={`${sum("pendingRegistrations")} registration(s) are waiting for your approval.`} />,
        sum("matchesWithoutResult") > 0 && <Action key="m" to="/matches" button="Record results" text={`${sum("matchesWithoutResult")} match(es) have no result yet.`} />,
        sum("pendingDisputes") > 0 && <Action key="d" to="/disputes" button="Decide" text={`${sum("pendingDisputes")} dispute(s) are waiting for your decision.`} />,
        rows.some((t) => t.tooFewParticipants) && <Action key="c" to="/tournaments" button="Open" text="A tournament started with fewer than 2 participants and must be cancelled." />,
      ].filter(Boolean);
      return (
        <>
          {actions.length > 0 && (
            <Panel tone="warn" title="Needs your action" desc="Things waiting for you. This box disappears when there is nothing to do.">
              <div className="pg-list">{actions}</div>
            </Panel>
          )}
          <div className="pg-grid">
            <Panel title="My tournaments" desc="By status.">
              <Donut center={rows.length} sub="tournaments" segments={[
                { label: "Upcoming", value: count("upcoming"), color: chartColors.accent },
                { label: "Ongoing", value: count("ongoing"), color: chartColors.warn },
                { label: "Completed", value: count("completed"), color: chartColors.win },
              ]} />
            </Panel>
            <Panel title="Work waiting per tournament" desc="Registrations, missing results and disputes.">
              <Bars rows={attention.slice(0, 6).map((t) => ({
                label: <TournamentLink id={t.id} name={t.tournamentName} />,
                values: [t.pendingRegistrations, t.matchesWithoutResult, t.pendingDisputes],
              }))} parts={[
                { label: "Registrations", color: chartColors.accent },
                { label: "Results missing", color: chartColors.warn },
                { label: "Disputes", color: chartColors.loss },
              ]} empty="All caught up." />
            </Panel>
          </div>
        </>
      );
    }}</Show>
  );
}

/* ======================= admins ======================= */
function AdminDashboard() {
  const users = useTotal("/admin/users");
  const players = useTotal("/admin/users?role=player");
  const organizers = useTotal("/admin/users?role=organizer");
  const admins = useTotal("/admin/users?role=admin");
  const banned = useTotal("/admin/bans?state=active");
  const tournaments = useTotal("/tournaments");
  const upcoming = useTotal("/tournaments?status=upcoming");
  const ongoing = useTotal("/tournaments?status=ongoing");
  const completed = useTotal("/tournaments?status=completed");
  const teams = useTotal("/teams");
  const alliances = useTotal("/alliances");
  const matches = useTotal("/matches");
  return (
    <>
      <div className="pg-grid">
        <Panel title="Accounts" desc={banned ? `${banned} player(s) are banned right now.` : "No active bans."}
          actions={<Go to="/moderation">Moderation</Go>}>
          <Donut center={users ?? "–"} sub="accounts" segments={[
            { label: "Players", value: players ?? 0, color: chartColors.accent },
            { label: "Organizers", value: organizers ?? 0, color: chartColors.accent2 },
            { label: "Admins", value: admins ?? 0, color: chartColors.violet },
          ]} />
        </Panel>
        <Panel title="Tournaments" desc="By status." actions={<Go to="/reports">Reports</Go>}>
          <Donut center={tournaments ?? "–"} sub="tournaments" segments={[
            { label: "Upcoming", value: upcoming ?? 0, color: chartColors.accent },
            { label: "Ongoing", value: ongoing ?? 0, color: chartColors.warn },
            { label: "Completed", value: completed ?? 0, color: chartColors.win },
          ]} />
        </Panel>
      </div>
      <Panel title="System size">
        <Bars rows={[
          { label: "Players", values: [players ?? 0] },
          { label: "Teams", values: [teams ?? 0] },
          { label: "Alliances", values: [alliances ?? 0] },
          { label: "Matches", values: [matches ?? 0] },
          { label: "Tournaments", values: [tournaments ?? 0] },
        ]} parts={[{ label: "Count", color: chartColors.accent }]} />
      </Panel>
    </>
  );
}

export default function DashboardPage() {
  const user = useUser();
  const me = useMe();
  return (
    <Page title={`Welcome${user ? `, ${user.username}` : ""}`} intro={
      user?.role === "Organizer" ? "Your tournaments at a glance."
        : user?.role === "Admin" ? "The whole system at a glance."
        : "Your results, rank and team at a glance."}>
      <Show from={me}>{(m) =>
        m.role === "admin" ? <AdminDashboard /> : m.role === "organizer" ? <OrganizerDashboard /> : <CompetitorDashboard me={m} />}</Show>
    </Page>
  );
}
