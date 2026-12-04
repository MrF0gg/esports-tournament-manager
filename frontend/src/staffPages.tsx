// Pages for organizers and administrators, including the reports
import { useState } from "react";
import { Button, enc, Form, useRun, type Field, type Run } from "./actions";
import { Get, link, Table, when } from "./ui";

const named = (rows: any[]) => rows.map((r) => ({ value: r.id, label: r.name }));
// select values are text; turn the chosen ids into numbers
const numbers = (v: Record<string, any>, ...keys: string[]) =>
  ({ ...v, ...Object.fromEntries(keys.filter((k) => v[k]).map((k) => [k, Number(v[k])])) });

// ---------- organizer ----------
function CreateTournament({ run }: { run: Run }) {
  const send = (v: Record<string, any>) => {
    const prizes = [1, 2, 3].filter((i) => v[`type${i}`]).map((i) => ({
      type: v[`type${i}`],
      ...(v[`type${i}`] === "Cash" ? { amount: Number(v[`value${i}`]) } : { description: v[`value${i}`] }),
    }));
    run("POST", "/organizer/tournaments", {
      name: v.name, startDate: v.startDate, endDate: v.endDate, stages: v.stages, country: v.country,
      minimumRank: Number(v.minimumRank), sponsorId: Number(v.sponsorId),
      games: String(v.games ?? "").split(",").map((g) => g.trim()).filter(Boolean),
      prizes,
      mainTournamentId: v.mainTournamentId ? Number(v.mainTournamentId) : undefined,
      minPlacement: v.minPlacement,
    });
  };
  return (
    <Get path="/sponsors?_end=500">{(sponsors) => (
      <Get path="/ranks">{(ranks) => (
        <Get path="/organizer/tournaments?status=upcoming&_end=200">{(mine) => (
          <Form submit="Create tournament" onSubmit={send} fields={[
            { name: "name", label: "Name" },
            { name: "startDate", label: "Starts", type: "date" },
            { name: "endDate", label: "Ends", type: "date" },
            { name: "stages", label: "Stages", type: "number" },
            { name: "country", label: "Country" },
            { name: "minimumRank", label: "Minimum rank", options: named(ranks) },
            { name: "sponsorId", label: "Sponsor", options: named(sponsors) },
            { name: "games", label: "Game(s), comma separated (1 = team, 3+ = alliance)" },
            ...[1, 2, 3].flatMap((i): Field[] => [
              { name: `type${i}`, label: `Prize ${i}`, options: ["Cash", "Physical", "Qualification"] },
              { name: `value${i}`, label: "amount or description" },
            ]),
            { name: "mainTournamentId", label: "Qualifies into", options: mine.map((t: any) => ({ value: t.id, label: t.tournamentName })) },
            { name: "minPlacement", label: "Top places that qualify", type: "number" },
          ]} />
        )}</Get>
      )}</Get>
    )}</Get>
  );
}

function ManageTournament({ id, run }: { id: number; run: Run }) {
  const [slot, setSlot] = useState<{ time: string; game: string; country: string }>();
  return (
    <Get path={`/tournaments/${id}`}>{(t) => (
      <div style={{ border: "2px solid #888", padding: 12 }}>
        <h3>Managing {t.tournamentName}</h3>
        <Get path="/sponsors?_end=500">{(sponsors) => (
          <Get path="/ranks">{(ranks) => (
            <Form title="Edit:" submit="Save" onSubmit={(v) => run("PUT", `/organizer/tournaments/${id}`, numbers(v, "minimumRank", "sponsorId"))} fields={[
              { name: "name", label: "Name" }, { name: "startDate", label: "Starts", type: "date" },
              { name: "endDate", label: "Ends", type: "date" }, { name: "country", label: "Country" },
              { name: "minimumRank", label: "Minimum rank", options: named(ranks) },
              { name: "sponsorId", label: "Sponsor", options: named(sponsors) },
            ]} />
          )}</Get>
        )}</Get>
        <Button label="Cancel tournament" onClick={() => run("DELETE", `/organizer/tournaments/${id}`)} />
        <Button label="Calculate standings" onClick={() => run("POST", "/organizer/standings", { tournamentId: id })} />
        <Button label="Distribute prizes" onClick={() => run("POST", "/organizer/distribute-prizes", { tournamentId: id })} />
        <Form title="Bracket:" submit="Generate next round" fields={[{ name: "start", label: "First match", type: "datetime-local" }]}
          onSubmit={(v) => run("POST", "/organizer/brackets", { tournamentId: id, ...v })} />

        <h4>Matches</h4>
        <Get path="/venues?_end=500">{(venues) => (<Get path="/referees?_end=500">{(referees) => (
        <Get path={`/matches?tournamentId=${id}&_end=200`}>{(rows) => (
          <Table rows={rows} columns={[
            { key: "matchName", title: "Match", render: (m) => link(`matches/${m.id}`, m.matchName) },
            { key: "scheduledTime", title: "Time", render: (m) => when(m.scheduledTime) },
            { key: "game", title: "Game" }, { key: "venueName", title: "Venue" }, { key: "refereeName", title: "Referee" },
            { key: "winner", title: "Result", render: (m) => m.winner ?? [m.team1, m.team2].map((team) => (
              <Button key={team} label={`${team} won`} onClick={() => run("POST", "/organizer/match-results", { matchId: m.id, winner: team })} />
            )) },
            { key: "x", title: "Change", render: (m) => m.winner ? "-" : (
              <>
                <Form submit="Move" fields={[
                  { name: "time", label: "time", type: "datetime-local" },
                  { name: "venueId", label: "venue", options: named(venues) },
                  { name: "refereeId", label: "referee", options: named(referees.filter((r: any) => r.game === m.game)) },
                ]} onSubmit={(v) => run("PUT", `/organizer/matches/${m.id}`, numbers(v, "venueId", "refereeId"))} />
                <Button label="Remove" onClick={() => run("DELETE", `/organizer/matches/${m.id}`)} />
              </>
            ) },
          ]} />
        )}</Get>
        )}</Get>)}</Get>

        <h4>Schedule a match by hand</h4>
        <Form submit="Find free referees and venues" fields={[
          { name: "time", label: "Time", type: "datetime-local" },
          { name: "game", label: "Game", options: String(t.games).split(", ") },
        ]} onSubmit={(v) => v.time && v.game && setSlot({ time: v.time, game: v.game, country: t.country })} />
        {slot && (
          <Get path={`/organizer/available-referees?game=${enc(slot.game)}&time=${enc(slot.time)}`}>{(referees) => (
            <Get path={`/organizer/available-venues?country=${enc(slot.country)}&time=${enc(slot.time)}`}>{(venues) => (
              <Get path={`/tournaments/${id}/participants`}>{(sides) => {
                const approved = sides.filter((s: any) => s.status === "approved").map((s: any) => s.name);
                const teamField = (name: string, label: string): Field =>
                  t.type === "team" ? { name, label, options: approved } : { name, label: `${label} (team name)` };
                return (
                  <Form submit="Schedule" onSubmit={(v) => run("POST", "/organizer/matches", {
                    ...v, tournamentId: id, time: slot.time, game: slot.game, venueId: Number(v.venueId), refereeId: Number(v.refereeId),
                  })} fields={[
                    { name: "name", label: "Match name" }, { name: "round", label: "Round", type: "number" },
                    { name: "venueId", label: "Venue", options: named(venues) },
                    { name: "refereeId", label: "Referee", options: referees.map((r: any) => ({ value: r.id, label: `${r.name} (level ${r.certificationLevel})` })) },
                    teamField("team1", "Team 1"), teamField("team2", "Team 2"),
                  ]} />
                );
              }}</Get>
            )}</Get>
          )}</Get>
        )}
      </div>
    )}</Get>
  );
}

export function Organizer() {
  const { run, version, banner } = useRun();
  const [managed, setManaged] = useState<number>();
  return (
    <div key={version}>
      <h2>Organizer</h2>
      {banner}
      <h3>New tournament</h3>
      <CreateTournament run={run} />

      <h3>Pending registrations</h3>
      <Get path="/organizer/registrations">{(rows) => (
        <Table rows={rows} columns={[
          { key: "tournamentName", title: "Tournament" }, { key: "participant", title: "Team or alliance" },
          { key: "rankName", title: "Rank" },
          { key: "x", title: "Decision", render: (r) => [true, false].map((approve) => (
            <Button key={String(approve)} label={approve ? "Approve" : "Reject"} onClick={() => run("POST", "/organizer/registrations/decision",
              { tournamentId: r.tournamentId, participant: r.participant, approve })} />
          )) },
        ]} />
      )}</Get>

      <h3>Disputes</h3>
      <Get path="/organizer/disputes?_end=100">{(rows) => (
        <Table rows={rows} columns={[
          { key: "matchName", title: "Match" }, { key: "teamName", title: "Disputing team" }, { key: "winner", title: "Winner" },
          { key: "description", title: "Reason" }, { key: "status", title: "Status" },
          { key: "x", title: "Decision", render: (r) => r.status !== "pending" ? "-" : [true, false].map((uphold) => (
            <Button key={String(uphold)} label={uphold ? "Uphold (swap winner)" : "Reject"} onClick={() => run("POST", "/organizer/disputes/decision",
              { leader: r.leaderName, matchId: r.matchId, uphold })} />
          )) },
        ]} />
      )}</Get>

      <h3>My tournaments</h3>
      <Get path="/organizer/tournaments?_end=200">{(rows) => (
        <Table rows={rows} columns={[
          { key: "tournamentName", title: "Tournament", render: (t) => link(`tournaments/${t.id}`, t.tournamentName) },
          { key: "startDate", title: "Starts" }, { key: "status", title: "Status" }, { key: "type", title: "Type" },
          { key: "pendingRegistrations", title: "Pending registrations" },
          { key: "matchesWithoutResult", title: "Matches without result" },
          { key: "pendingDisputes", title: "Pending disputes" },
          { key: "x", title: "", render: (t) => <Button label="Manage" onClick={() => setManaged(t.id)} /> },
        ]} />
      )}</Get>
      {managed && <ManageTournament key={managed} id={managed} run={run} />}
    </div>
  );
}

// ---------- admin ----------
const resources: Record<string, { key: string; fields: Field[] }> = {
  games: { key: "game_name", fields: [
    { name: "game_name", label: "Name" }, { name: "team_size", label: "Team size", type: "number" },
    { name: "category", label: "Category" }, { name: "publisher", label: "Publisher" }] },
  venues: { key: "venue_id", fields: [
    { name: "venue_name", label: "Name" }, { name: "country", label: "Country" },
    { name: "city", label: "City" }, { name: "street", label: "Street" }] },
  sponsors: { key: "sponsor_id", fields: [
    { name: "sponsor_name", label: "Name" }, { name: "email", label: "Email", type: "email" }, { name: "industry", label: "Industry" }] },
  referees: { key: "referee_id", fields: [
    { name: "referee_name", label: "Name" }, { name: "email", label: "Email", type: "email" },
    { name: "certification_level", label: "Certification (1-5)", type: "number" }, { name: "game", label: "Game" }] },
};

function Resource({ name, run }: { name: string; run: Run }) {
  const { key, fields } = resources[name];
  const [editing, setEditing] = useState<any>();
  return (
    <>
      <h3>{name}</h3>
      <Form title="Add:" submit="Add" fields={fields} onSubmit={(v) => run("POST", `/admin/${name}`, v)} />
      {editing !== undefined && (
        <Form title={`Edit ${editing}:`} submit="Save (filled fields only)" fields={fields.filter((f) => f.name !== key)}
          onSubmit={(v) => run("PATCH", `/admin/${name}/${enc(editing)}`, v)} />
      )}
      <Get path={`/admin/${name}?_end=500`}>{(rows) => (
        <Table rows={rows} columns={[
          ...fields.map((f) => ({ key: f.name, title: f.label })),
          { key: "x", title: "Actions", render: (r: any) => (
            <>
              <Button label="Edit" onClick={() => setEditing(r[key])} />
              <Button label="Delete" onClick={() => run("DELETE", `/admin/${name}/${enc(r[key])}`)} />
            </>
          ) },
        ]} />
      )}</Get>
    </>
  );
}

export function Admin() {
  const { run, version, banner } = useRun();
  const [section, setSection] = useState("users");
  const [search, setSearch] = useState("");
  const [editingUser, setEditingUser] = useState<string>();
  return (
    <div>
      <h2>Administration</h2>
      {["users", "bans", ...Object.keys(resources)].map((s) => <Button key={s} label={s} onClick={() => setSection(s)} />)}
      {banner}
      <div key={`${version}-${section}`}>
        {section === "users" && (
          <>
            <Form title="New admin:" submit="Create" onSubmit={(v) => run("POST", "/admin/admins", v)} fields={[
              { name: "username", label: "Username" }, { name: "email", label: "Email", type: "email" },
              { name: "password", label: "Password", type: "password" }]} />
            {editingUser && (
              <Form key={editingUser} title={`Edit ${editingUser}:`} submit="Save user" onSubmit={(v) => run("PUT", `/admin/users/${enc(editingUser)}`, v)} fields={[
                { name: "email", label: "New email", type: "email" }, { name: "password", label: "New password", type: "password" }]} />
            )}
            <label>Search username <input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
            <Get path={`/admin/users?_end=30&username_like=${enc(search)}`}>{(rows) => (
              <Table rows={rows} columns={[
                { key: "username", title: "Username" }, { key: "email", title: "Email" }, { key: "role", title: "Role" },
                { key: "banned", title: "Banned", render: (u) => (u.banned ? "yes" : "") },
                { key: "x", title: "Actions", render: (u) => (
                  <>
                    <Button label="Edit" onClick={() => setEditingUser(u.username)} />
                    <Button label="Delete" onClick={() => run("DELETE", `/admin/users/${enc(u.username)}`)} />
                  </>
                ) },
              ]} />
            )}</Get>
            <p><i>The first 30 matches are shown.</i></p>
          </>
        )}
        {section === "bans" && (
          <>
            <Form title="Ban a player:" submit="Ban" onSubmit={(v) => run("POST", "/admin/ban", v)} fields={[
              { name: "username", label: "Username" }, { name: "start", label: "From", type: "datetime-local" },
              { name: "end", label: "Until", type: "datetime-local" }]} />
            <Get path="/admin/bans?_end=200">{(rows) => (
              <Table rows={rows} columns={[
                { key: "username", title: "Player" }, { key: "startDate", title: "From", render: (b) => when(b.startDate) },
                { key: "endDate", title: "Until", render: (b) => when(b.endDate) },
                { key: "adminName", title: "By" }, { key: "state", title: "State" },
                { key: "x", title: "", render: (b) => b.state === "past" ? null
                  : <Button label="Lift" onClick={() => run("DELETE", `/admin/bans/${enc(b.username)}/${enc(b.startDate)}`)} /> },
              ]} />
            )}</Get>
          </>
        )}
        {section in resources && <Resource name={section} run={run} />}
      </div>
    </div>
  );
}

// ---------- reports ----------
export function Reports() {
  return (
    <>
      <h2>Reports</h2>
      <Get path="/reports">{(reports) => reports.map((r: any) => (
        <div key={r.name}>
          <h3>{r.title} <small>({r.type})</small></h3>
          <Get path={`/reports/${r.name}${r.type === "complex" ? "?_end=500" : ""}`}>{(rows) => (
            <Table rows={rows} columns={Object.keys(rows[0] ?? {}).map((k) => ({ key: k, title: k.replaceAll("_", " ") }))} />
          )}</Get>
        </div>
      ))}</Get>
    </>
  );
}
