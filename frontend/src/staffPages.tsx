// Pages for organizers and administrators, including the reports
import { useState } from "react";
import { Button, enc, Form, useRun, type Field, type Run } from "./actions";
import { Get, link, Table, when } from "./ui";

const named = (rows: any[]) => rows.map((r) => ({ value: r.id, label: r.name }));
// select values are text; turn the chosen ids into numbers
const numbers = (v: Record<string, any>, ...keys: string[]) =>
  ({ ...v, ...Object.fromEntries(keys.filter((k) => v[k]).map((k) => [k, Number(v[k])])) });

// ---------- organizer ----------
/** One day per round. */
const addDays = (day: string, days: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const placeName = ["1st", "2nd", "3rd"];
const row = { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", margin: "6px 0" } as const;

function CreateTournament({ run }: { run: Run }) {
  return (
    <Get path="/sponsors?_end=500">{(sponsors) => (<Get path="/ranks">{(ranks) => (
      <Get path="/games?_end=500">{(games) => (<Get path="/venues?_end=500">{(venues) => (
        <Get path="/organizer/tournaments?status=upcoming&_end=200">{(mine) => (
          <TournamentForm run={run} sponsors={sponsors} ranks={ranks} games={games} mine={mine}
            countries={[...new Set<string>(venues.map((v: any) => v.country))].filter((c) => c !== "Online").sort()} />
        )}</Get>
      )}</Get>)}</Get>
    )}</Get>)}</Get>
  );
}

function TournamentForm({ run, sponsors, ranks, games, countries, mine }: {
  run: Run; sponsors: any[]; ranks: any[]; games: any[]; countries: string[]; mine: any[];
}) {
  const [v, setV] = useState({
    name: "", kind: "team", game: "", allianceGames: [] as string[], startDate: "", stages: 3, endDate: "",
    country: "", minimumRank: String(ranks[0]?.id ?? ""), sponsorId: "",
    entry: "open" as "open" | "qualifiersOnly" | "qualifier", mainTournamentId: "", qualify: 1,
    prizes: [{ type: "Cash", value: "" }, { type: "", value: "" }, { type: "", value: "" }],
  });
  const set = (patch: Partial<typeof v>) => setV((old) => {
    const next = { ...old, ...patch };
    // the end date follows the start date and the stages; it can still be changed by hand
    if (("startDate" in patch || "stages" in patch) && next.startDate) next.endDate = addDays(next.startDate, next.stages - 1);
    return next;
  });
  const places = 2 ** v.stages;

  // a qualifier feeds one of the organizer's "qualifiers only" tournaments of the same type that starts after it
  const mains = mine.filter((t: any) => t.hasPrerequisites && t.type === v.kind && (!v.endDate || t.startDate > v.endDate))
    .map((t: any) => ({ ...t, left: t.places - t.qualifierPlaces }));
  const main = mains.find((t: any) => String(t.id) === v.mainTournamentId);
  const maxQualify = main ? Math.min(3, main.left, places) : 0;
  const qualify = v.entry === "qualifier" && main ? Math.min(v.qualify, maxQualify) : 0;

  const toggleGame = (g: string) => set({
    allianceGames: v.allianceGames.includes(g) ? v.allianceGames.filter((x) => x !== g) : [...v.allianceGames, g],
  });
  const setPrize = (i: number, patch: object) => set({ prizes: v.prizes.map((p, k) => (k === i ? { ...p, ...patch } : p)) });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const prizes = v.prizes.slice(0, Math.min(3, places)).map((p, i) => i < qualify
      ? { type: "Qualification", description: `Spot in ${main.tournamentName}` }
      : p.type === "Cash" ? { type: "Cash", amount: Number(p.value) }
      : p.type ? { type: p.type, description: p.value } : null);
    // places must be filled in order: stop at the first place without a prize
    const firstEmpty = prizes.indexOf(null);
    run("POST", "/organizer/tournaments", {
      name: v.name, startDate: v.startDate, endDate: v.endDate, stages: v.stages, country: v.country,
      minimumRank: Number(v.minimumRank), sponsorId: Number(v.sponsorId),
      games: v.kind === "team" ? [v.game].filter(Boolean) : v.allianceGames,
      prizes: firstEmpty === -1 ? prizes : prizes.slice(0, firstEmpty),
      hasPrerequisites: v.entry === "qualifiersOnly",
      ...(v.entry === "qualifier" && main ? { mainTournamentId: main.id, minPlacement: qualify } : {}),
    });
  };

  const select = (value: string, onChange: (x: string) => void, options: { value: string | number; label: string }[]) => (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">-</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  return (
    <form onSubmit={submit} style={{ border: "1px solid #ccc", padding: 10 }}>
      <div style={row}>
        <label>Name <input value={v.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>Type {select(v.kind, (kind) => set({ kind, mainTournamentId: "" }),
          [{ value: "team", label: "Team tournament (one game)" }, { value: "alliance", label: "Alliance tournament (3, 5... games)" }])}</label>
        {v.kind === "team" ? (
          <label>Game {select(v.game, (game) => set({ game }), games.map((g) => ({ value: g.name, label: `${g.name} (${g.teamSize} per team)` })))}</label>
        ) : (
          <span>Games ({v.allianceGames.length} chosen, pick an odd number from 3):{" "}
            {games.map((g) => (
              <label key={g.name} style={{ marginRight: 8 }}>
                <input type="checkbox" checked={v.allianceGames.includes(g.name)} onChange={() => toggleGame(g.name)} />{g.name}
              </label>
            ))}
          </span>
        )}
      </div>
      <div style={row}>
        <label>Places {select(String(v.stages), (s) => set({ stages: Number(s) || 1 }),
          [1, 2, 3, 4, 5, 6].map((s) => ({ value: s, label: `${2 ** s} (${s} round${s > 1 ? "s" : ""})` })))}</label>
        <label>Starts <input type="date" value={v.startDate} onChange={(e) => set({ startDate: e.target.value })} /></label>
        <label>Ends <input type="date" value={v.endDate} onChange={(e) => set({ endDate: e.target.value })} /></label>
        <i>(filled in: one day per round)</i>
      </div>
      <div style={row}>
        <label>Country {select(v.country, (country) => set({ country }), countries.map((c) => ({ value: c, label: c })))}</label>
        <label>Minimum rank {select(v.minimumRank, (minimumRank) => set({ minimumRank }), named(ranks))}</label>
        <label>Sponsor {select(v.sponsorId, (sponsorId) => set({ sponsorId }), named(sponsors))}</label>
      </div>
      <div style={row}>
        <b>Who takes part:</b>
        {([["open", "Teams register"], ["qualifiersOnly", "Only through qualifier tournaments (has prerequisites)"],
          ["qualifier", "Teams register, and the best qualify for another tournament"]] as const).map(([value, label]) => (
          <label key={value}><input type="radio" checked={v.entry === value} onChange={() => set({ entry: value })} />{label}</label>
        ))}
      </div>
      {v.entry === "qualifier" && (
        <div style={row}>
          {mains.length ? (
            <>
              <label>Qualifies into {select(v.mainTournamentId, (mainTournamentId) => set({ mainTournamentId }),
                mains.map((t: any) => ({ value: t.id, label: `${t.tournamentName} (${t.left} of ${t.places} places left)` })))}</label>
              {main && (maxQualify > 0 ? (
                <label>Top places that qualify {select(String(qualify), (q) => set({ qualify: Number(q) || 1 }),
                  Array.from({ length: maxQualify }, (_, i) => ({ value: i + 1, label: String(i + 1) })))}</label>
              ) : <i>No places are left in {main.tournamentName}.</i>)}
            </>
          ) : <i>You have no upcoming {v.kind} tournament that takes qualifiers and starts after this one ends.</i>}
        </div>
      )}
      <div style={row}>
        <b>Prizes:</b>
        {v.prizes.slice(0, Math.min(3, places)).map((p, i) => (
          <span key={i}>
            {placeName[i]}{" "}
            {i < qualify ? <i>a place in {main.tournamentName}</i> : (
              <>
                {select(p.type, (type) => setPrize(i, { type }), [{ value: "Cash", label: "Cash" }, { value: "Physical", label: "Physical" }])}{" "}
                {p.type && <input placeholder={p.type === "Cash" ? "amount" : "description"} value={p.value} size={12}
                  onChange={(e) => setPrize(i, { value: e.target.value })} />}
              </>
            )}
          </span>
        ))}
      </div>
      <button type="submit">Create tournament</button>
    </form>
  );
}

/** Edits the 1st-3rd place prizes before the tournament starts. Places must be filled in order. */
function PrizeEditor({ t, run }: { t: any; run: Run }) {
  const places = Math.min(3, t.places);
  const [prizes, setPrizes] = useState(() => Array.from({ length: places }, (_, i) => {
    const p = t.prizes.find((x: any) => x.placement === i + 1);
    return { type: p?.type ?? "", value: p ? String(p.type === "Cash" ? p.amount : p.description) : "" };
  }));
  const types = t.qualifiesFor ? ["Cash", "Physical", "Qualification"] : ["Cash", "Physical"];
  const change = (i: number, patch: object) => setPrizes(prizes.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const filled = prizes.slice(0, prizes.findIndex((p) => !p.type) === -1 ? places : prizes.findIndex((p) => !p.type));
    run("PUT", `/organizer/tournaments/${t.id}/prizes`, {
      prizes: filled.map((p) => p.type === "Cash" ? { type: "Cash", amount: Number(p.value) } : { type: p.type, description: p.value }),
    });
  };
  return (
    <form onSubmit={save} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
      <b>Prizes (before the start):</b>
      {prizes.map((p, i) => (
        <span key={i}>
          {placeName[i]}{" "}
          <select value={p.type} onChange={(e) => change(i, { type: e.target.value })}>
            <option value="">-</option>
            {types.map((x) => <option key={x}>{x}</option>)}
          </select>{" "}
          {p.type && <input size={12} placeholder={p.type === "Cash" ? "amount" : "description"} value={p.value}
            onChange={(e) => change(i, { value: e.target.value })} />}
        </span>
      ))}
      <button type="submit">Save prizes</button>
    </form>
  );
}

function ManageTournament({ id, run }: { id: number; run: Run }) {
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
        <PrizeEditor t={t} run={run} />
        <Button label="Start tournament now" onClick={() => run("POST", "/organizer/start-tournament", { tournamentId: id })} />
        <Button label="Cancel tournament" onClick={() => run("DELETE", `/organizer/tournaments/${id}`)} />
        <Button label="Calculate standings" onClick={() => run("POST", "/organizer/standings", { tournamentId: id })} />
        <Button label="Distribute prizes" onClick={() => run("POST", "/organizer/distribute-prizes", { tournamentId: id })} />
        <p><i>Matches are drawn by seeding as soon as all places are approved. If places are still free on the start date,
          or you press "Start tournament now" (at least 2 participants), it is drawn with the participants it has and
          the best seeds skip round 1.</i></p>

        <h4>Matches</h4>
        <p>
          <Button label="Complete current round" onClick={() => run("POST", "/organizer/complete-round", { tournamentId: id })} />
          <i>Marks this round's matches as played now (teams need full lineups), so you can record the results.</i>
        </p>
        <Get path="/venues?_end=500">{(venues) => (<Get path="/referees?_end=500">{(referees) => (
        <Get path={`/matches?tournamentId=${id}&_end=200&_sort=scheduledTime`}>{(rows) => (
          <Table rows={rows} columns={[
            { key: "round", title: "Round" },
            { key: "matchName", title: "Match", render: (m) => link(`matches/${m.id}`, m.matchName) },
            { key: "scheduledTime", title: "Time", render: (m) => when(m.scheduledTime) },
            { key: "game", title: "Game" }, { key: "venueName", title: "Venue" }, { key: "refereeName", title: "Referee" },
            { key: "status", title: "Status", render: (m) => m.completed && !m.winner ? "completed, awaiting result" : m.status },
            { key: "winner", title: "Result", render: (m) => m.winner ? (
              <>
                {m.winner}{" "}
                <Button label={`Correct: ${m.winner === m.team1 ? m.team2 : m.team1} won`} onClick={() => run("POST", "/organizer/match-results/correct",
                  { matchId: m.id, winner: m.winner === m.team1 ? m.team2 : m.team1 })} />
              </>
            ) : m.status !== "awaiting result" ? "-" : [m.team1, m.team2].map((team) => (
              <Button key={team} label={`${team} won`} onClick={() => run("POST", "/organizer/match-results", { matchId: m.id, winner: team })} />
            )) },
            { key: "x", title: "Change", render: (m) => m.winner || m.completed ? "-" : (
              <>
                <Form submit="Change" fields={[
                  { name: "venueId", label: "venue", options: named(venues) },
                  { name: "refereeId", label: "referee", options: referees
                    .filter((r: any) => r.game === m.game)
                    .sort((a: any, b: any) => b.certificationLevel - a.certificationLevel)
                    .map((r: any) => ({ value: r.id, label: `${r.name} (level ${r.certificationLevel})` })) },
                ]} onSubmit={(v) => run("PUT", `/organizer/matches/${m.id}`, numbers(v, "venueId", "refereeId"))} />
              </>
            ) },
          ]} />
        )}</Get>
        )}</Get>)}</Get>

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
          { key: "startDate", title: "Starts" },
          { key: "status", title: "Status", render: (t) => t.tooFewParticipants
            ? <b style={{ color: "#b00" }}>started with fewer than 2 participants: cancel it</b> : t.status },
          { key: "type", title: "Type" },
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
