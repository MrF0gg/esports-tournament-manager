// Friendly matches: Master-or-higher teams host, any team can be invited. No points change hands;
// the host's leader records the winner and the invited team's leader confirms it.
import { useState } from "react";
import { api } from "../../lib/apiClient";
import {
  Btn, ConfirmBtn, Field, fmtTime, FormRow, Input, Notice, Panel, Pill, Select, Show, StatusPill, Table, TeamLink,
  useAction, useData,
} from "../../lib/pageKit";

/** the browser's time zone, e.g. "Africa/Cairo" */
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
/** today's date on this computer's clock, as YYYY-MM-DD */
const localDay = () => new Date().toLocaleDateString("en-CA");

function HostForm({ team, onHosted }: { team: string; onHosted: () => void }) {
  const act = useAction();
  const teams = useData<any[]>("/teams?_end=500&_sort=name");
  const games = useData<any[]>("/games?_end=100&_sort=name");
  const venues = useData<any[]>("/venues?_end=200&_sort=name");
  const [guest, setGuest] = useState("");
  const [game, setGame] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("18:00");
  const [venue, setVenue] = useState("");
  const submit = () => act.run(
    () => api.post("/leader/friendlies", {
      guest, game, time: new Date(`${day}T${time}:00`).toISOString(), ...(venue ? { venueId: Number(venue) } : {}),
    }),
    `${guest} is invited. The friendly is on once they accept.`,
    () => { setGuest(""); onHosted(); },
  );
  return (
    <Panel title="Host a friendly" desc={`Invite any team, of any rank. Both teams need enough players for the game and a free hour. Times are in your time zone (${zone}).`}>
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
        <Field label={`Time (${zone})`}><Input type="time" required step={900} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Venue">
          <Select placeholder="No venue" value={venue} onChange={setVenue}
            options={(venues.data ?? []).map((v) => ({ value: v.id, label: `${v.name} (${v.city})` }))} />
        </Field>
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
        <Panel title="Our friendlies" desc="Friendlies give no points. After the match the host records the winner and the invited team confirms it.">
          {act.banner}
          <Table rows={d.friendlies} empty="No friendlies yet." columns={[
            { key: "opponent", title: "Opponent", render: (f) => <TeamLink name={f.opponent} /> },
            { key: "role", title: "", render: (f) => <Pill tone="info">{f.role === "host" ? "We host" : "Invited"}</Pill> },
            { key: "game", title: "Game" },
            { key: "scheduledTime", title: "Time", render: (f) => fmtTime(f.scheduledTime) },
            { key: "venueName", title: "Venue", render: (f) => f.venueName ?? "-" },
            { key: "state", title: "Status", render: (f) => <StatusPill value={f.state} /> },
            { key: "winner", title: "Winner", render: resultText },
            { key: "actions", title: "", render: (f) => <FriendlyActions f={f} act={act} reload={data.reload} /> },
          ]} />
        </Panel>
      </>
    )}</Show>
  );
}

/** Any team's friendlies, read only (team members and visitors). */
export function TeamFriendlies({ team, title = "Friendlies" }: { team: string; title?: string }) {
  const rows = useData<any[]>(`/friendlies?teams_like=${encodeURIComponent(team)}&_end=50`);
  return (
    <Panel title={title} desc="Matches outside tournaments, hosted by Master or higher teams. They give no points.">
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
