// Friendly matches: Master-or-higher teams host, any team can be invited. Always online, no points.
// The host's leader can start it early, records the winner, and the invited team's leader confirms it.
import { useState } from "react";
import { api } from "../../lib/apiClient";
import {
  Btn, ConfirmBtn, enc, Field, fmtTime, FormRow, Input, Notice, Panel, Pill, Select, Show, StatusPill, Table, TeamLink,
  useAction, useData,
} from "../../lib/pageKit";

/** today's date on this computer's clock, as YYYY-MM-DD */
const localDay = () => new Date().toLocaleDateString("en-CA");

function HostForm({ team, onHosted }: { team: string; onHosted: () => void }) {
  const act = useAction();
  const teams = useData<any[]>("/teams?_end=500&_sort=name");
  const games = useData<any[]>("/games?_end=100&_sort=name");
  const [guest, setGuest] = useState("");
  const [game, setGame] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("18:00");
  const submit = () => act.run(
    () => api.post("/leader/friendlies", {
      guest, game, time: new Date(`${day}T${time}:00`).toISOString(),
    }),
    `${guest} is invited. The friendly is on once they accept.`,
    () => { setGuest(""); onHosted(); },
  );
  return (
    <Panel title="Host a friendly" desc={`Invite any team, of any rank. Friendlies are played online. Both teams need enough players for the game and a free hour.`}>
      {act.banner}
      <FormRow onSubmit={submit}>
        <Field label="Opponent" wide>
          <Select required placeholder="Choose a team" value={guest} onChange={setGuest}
            options={(teams.data ?? []).filter((t) => t.name !== team)
              .map((t) => ({ value: t.name, label: `${t.name} (${t.rankName}, ${t.numberOfPlayers} players)` }))} />
        </Field>
        <Field label="Game">
          <Select required placeholder="Choose a game" value={game} onChange={setGame}
            options={(games.data ?? []).map((g) => ({ value: g.name, label: `${g.name} (${g.teamSize}v${g.teamSize})` }))} />
        </Field>
        <Field label="Day"><Input type="date" required min={localDay()} value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <Field label="Time"><Input type="time" required step={900} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Btn type="submit" kind="primary" disabled={act.busy}>Send invitation</Btn>
      </FormRow>
    </Panel>
  );
}

/** What the leader can do on one friendly, as buttons. */
function FriendlyActions({ f, act, reload }: { f: any; act: ReturnType<typeof useAction>; reload: () => void }) {
  const post = (path: string, body: object, done: string) => act.run(() => api.post(path, { friendlyId: f.id, ...body }), done, reload);
  return (
    <div className="pg-btn-row">
      {f.canRespond && <>
        <Btn small kind="primary" disabled={act.busy} onClick={() => post("/leader/friendlies/respond", { accept: true }, `Friendly against ${f.opponent} accepted.`)}>Accept</Btn>
        <Btn small disabled={act.busy} onClick={() => post("/leader/friendlies/respond", { accept: false }, "Invitation declined.")}>Decline</Btn>
      </>}
      {f.canStart && (
        <ConfirmBtn kind="primary" disabled={act.busy} title={`Start the friendly against ${f.opponent} now?`} confirmLabel="Start match"
          question={`It was set for ${fmtTime(f.scheduledTime)}. Once started it cannot be cancelled, and you can record the winner right away.`}
          onConfirm={() => act.run(() => api.post("/leader/friendlies/start", { friendlyId: f.id }), "Friendly started. Record the winner when it is over.", reload)}>
          Start match
        </ConfirmBtn>
      )}
      {f.canRecord && [f.hostTeam, f.guestTeam].map((t: string) => (
        <Btn key={t} small disabled={act.busy}
          onClick={() => post("/leader/friendlies/result", { winner: t }, `Result sent: ${t} won. ${f.opponent} confirms it.`)}>{t} won</Btn>
      ))}
      {f.canConfirm && <>
        <Btn small kind="primary" disabled={act.busy} onClick={() => post("/leader/friendlies/confirm", { confirm: true }, "Result confirmed.")}>Confirm</Btn>
        <Btn small disabled={act.busy} onClick={() => post("/leader/friendlies/confirm", { confirm: false }, `Result rejected; ${f.opponent} records it again.`)}>Reject</Btn>
      </>}
      {f.canCancel && (
        <ConfirmBtn kind="danger" disabled={act.busy} title={`Cancel the friendly against ${f.opponent}?`} confirmLabel="Cancel friendly"
          question={`${fmtTime(f.scheduledTime)}, ${f.game}. Both teams see it as cancelled.`}
          onConfirm={() => act.run(() => api.post("/leader/friendlies/cancel", { friendlyId: f.id }), "Friendly cancelled.", reload)}>
          Cancel
        </ConfirmBtn>
      )}
    </div>
  );
}

/** One friendly's lineup for our team: tick the players, then save. */
function FriendlyLineupPicker({ f, roster, onSaved }: { f: any; roster: string[]; onSaved: () => void }) {
  const act = useAction();
  const [chosen, setChosen] = useState<string[]>(f.lineup ?? []);
  const toggle = (u: string) => setChosen(chosen.includes(u) ? chosen.filter((x) => x !== u) : [...chosen, u]);
  const short = chosen.length !== f.playersNeeded;
  return (
    <div className="pg-item" style={{ alignItems: "flex-start", flexDirection: "column" }}>
      <div>
        <p className="pg-item__title">vs <TeamLink name={f.opponent} /></p>
        <p className="pg-item__desc">{fmtTime(f.scheduledTime)} · {f.game} · pick {f.playersNeeded} players
          {" "}<Pill tone={short ? "warn" : "ok"}>{chosen.length} / {f.playersNeeded} chosen</Pill>
          {f.playersReady < f.playersNeeded && <>{" "}<Pill tone="bad">saved lineup is short: it cannot start or get a result</Pill></>}</p>
        {f.opponentLineup?.length > 0 && <p className="pg-item__desc">{f.opponent}: {f.opponentLineup.join(", ")}</p>}
      </div>
      {act.banner}
      <div className="pg-checks">
        {roster.map((u) => (
          <label key={u}><input type="checkbox" checked={chosen.includes(u)} onChange={() => toggle(u)} />{u}</label>
        ))}
      </div>
      <Btn small kind="primary" disabled={act.busy}
        onClick={() => act.run(() => api.post("/leader/friendlies/lineup", { friendlyId: f.id, players: chosen }), "Lineup saved.", onSaved)}>Save lineup</Btn>
    </div>
  );
}

/** Lineups of the friendlies not played yet (they are filled in when hosted or accepted). */
function FriendlyLineups({ team, friendlies, onSaved }: { team: string; friendlies: any[]; onSaved: () => void }) {
  const roster = useData<any>(`/teams/${enc(team)}`);
  const open = friendlies.filter((f) => f.canEditLineup);
  if (!open.length) return null;
  return (
    <Panel title="Lineups for friendlies" desc={`Choose which ${team} players play each friendly. Both lineups must be full to start it or record its result.`}>
      <Show from={roster}>{(t) => (
        <div className="pg-list">
          {open.map((f) => <FriendlyLineupPicker key={f.id} f={f} roster={t.roster.map((p: any) => p.username)} onSaved={onSaved} />)}
        </div>
      )}</Show>
    </Panel>
  );
}

const resultText = (f: any) =>
  f.winner ? <>{f.winner}{f.resultStatus === "proposed" && <> <Pill tone="warn">to confirm</Pill></>}</> : "-";

/** Team leader: host (Master or higher) and manage the team's friendlies. */
export function LeaderFriendlies({ team }: { team: string }) {
  const act = useAction();
  const data = useData<any>("/leader/friendlies");
  return (
    <Show from={data}>{(d) => (
      <>
        {d.canHost
          ? <HostForm team={team} onHosted={data.reload} />
          : <Notice>Only Master or higher teams can host friendlies, and {team} is {d.rankName}. You can still accept invitations from them.</Notice>}
        <Panel title="Our friendlies" desc="Friendlies are online and give no points. The host can start one early; after the match the host records the winner and the invited team confirms it.">
          {act.banner}
          <Table rows={d.friendlies} empty="No friendlies yet." columns={[
            { key: "opponent", title: "Opponent", render: (f) => <TeamLink name={f.opponent} /> },
            { key: "role", title: "", render: (f) => <Pill tone="info">{f.role === "host" ? "We host" : "Invited"}</Pill> },
            { key: "game", title: "Game" },
            { key: "scheduledTime", title: "Time", render: (f) => fmtTime(f.scheduledTime) },
            { key: "state", title: "Status", render: (f) => <StatusPill value={f.state} /> },
            { key: "playersReady", title: "Our lineup", render: (f) => f.canEditLineup
              ? <Pill tone={f.playersReady < f.playersNeeded ? "warn" : "ok"}>{f.playersReady} / {f.playersNeeded}</Pill> : "-" },
            { key: "winner", title: "Winner", render: resultText },
            { key: "actions", title: "", render: (f) => <FriendlyActions f={f} act={act} reload={data.reload} /> },
          ]} />
        </Panel>
        <FriendlyLineups team={team} friendlies={d.friendlies} onSaved={data.reload} />
      </>
    )}</Show>
  );
}

/** Any team's friendlies, read only (team members and visitors). */
export function TeamFriendlies({ team, title = "Friendlies" }: { team: string; title?: string }) {
  const rows = useData<any[]>(`/friendlies?teams_like=${encodeURIComponent(team)}&_end=50`);
  return (
    <Panel title={title} desc="Online matches outside tournaments, hosted by Master or higher teams. They give no points.">
      <Show from={rows}>{(list) => (
        <Table rows={list.filter((f) => f.hostTeam === team || f.guestTeam === team)} empty="No friendlies yet." columns={[
          { key: "teams", title: "Teams", render: (f) => <><TeamLink name={f.hostTeam} /> vs <TeamLink name={f.guestTeam} /></> },
          { key: "game", title: "Game" },
          { key: "scheduledTime", title: "Time", render: (f) => fmtTime(f.scheduledTime) },
          { key: "state", title: "Status", render: (f) => <StatusPill value={f.state} /> },
          { key: "winner", title: "Winner", render: resultText },
        ]} />
      )}</Show>
    </Panel>
  );
}
