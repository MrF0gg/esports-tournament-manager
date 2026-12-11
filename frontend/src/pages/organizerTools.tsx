// Organizer pieces used on the Tournaments, Matches and Sponsors & Prizes pages
import { useState } from "react";
import { api } from "../lib/apiClient";
import {
  Btn, cashValue, ConfirmBtn, Field, firstStartDay, FormRow, Input, Notice, Panel, prizeText, Select, Show, Table, useAction, useData,
  type Option,
} from "../lib/pageKit";
import RegistrationReviewTable from "../components/tournaments/RegistrationReviewTable";
import OrganizerMatchTable from "../components/tournaments/OrganizerMatchTable";

const named = (rows: any[]): Option[] => rows.map((r) => ({ value: r.id, label: r.name }));
const placeName = ["1st", "2nd", "3rd"];
/** whole days from one yyyy-mm-dd date to another; 0 when either is not a full date */
const daysBetween = (from: string, to: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)
    ? Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) : 0;
const addDays = (day: string, days: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/* ======================= create a tournament ======================= */
export function CreateTournament({ onCreated }: { onCreated: () => void }) {
  const sponsors = useData<any[]>("/sponsors?_end=500");
  const ranks = useData<any[]>("/ranks");
  const games = useData<any[]>("/games?_end=500");
  const venues = useData<any[]>("/venues?_end=500");
  const mine = useData<any[]>("/organizer/tournaments?status=upcoming&_end=200");
  const all = { sponsors, ranks, games, venues, mine };
  const failed = Object.values(all).find((x) => x.error);
  if (failed) return <Notice error>{failed.error}</Notice>;
  if (Object.values(all).some((x) => !x.data)) return <p className="pg-empty">Loading…</p>;
  return (
    <TournamentForm
      sponsors={sponsors.data!} ranks={ranks.data!} games={games.data!} mine={mine.data!}
      countries={[...new Set<string>(venues.data!.map((v: any) => v.country))].filter((c) => c !== "Online").sort()}
      onCreated={() => { mine.reload(); onCreated(); }}
    />
  );
}

function TournamentForm({ sponsors, ranks, games, countries, mine, onCreated }: {
  sponsors: any[]; ranks: any[]; games: any[]; countries: string[]; mine: any[]; onCreated: () => void;
}) {
  const act = useAction();
  const blank = {
    name: "", kind: "team", game: "", allianceGames: [] as string[], startDate: "", stages: 3, endDate: "",
    country: "", minimumRank: String(ranks[0]?.id ?? ""), sponsorId: "",
    entry: "open" as "open" | "qualifiersOnly" | "qualifier", mainTournamentId: "", qualify: 1,
    prizes: [{ type: "Cash", value: "" }, { type: "", value: "" }, { type: "", value: "" }],
  };
  const [v, setV] = useState(blank);
  const set = (patch: Partial<typeof v>) => setV((old) => {
    const next = { ...old, ...patch };
    // one day per round; the end date can still be changed by hand
    if (("startDate" in patch || "stages" in patch) && next.startDate) next.endDate = addDays(next.startDate, next.stages - 1);
    return next;
  });
  const places = 2 ** v.stages;

  // a qualifier feeds one of the organizer's "qualifiers only" tournaments of the same type that starts after it
  const mains = mine
    .filter((t: any) => t.hasPrerequisites && t.type === v.kind && (!v.endDate || t.startDate > v.endDate))
    .map((t: any) => ({ ...t, left: t.places - t.qualifierPlaces }));
  const main = mains.find((t: any) => String(t.id) === v.mainTournamentId);
  const maxQualify = main ? Math.min(3, main.left, places) : 0;
  const qualify = v.entry === "qualifier" && main ? Math.min(v.qualify, maxQualify) : 0;

  const toggleGame = (g: string) => set({
    allianceGames: v.allianceGames.includes(g) ? v.allianceGames.filter((x) => x !== g) : [...v.allianceGames, g],
  });
  const setPrize = (i: number, patch: object) => set({ prizes: v.prizes.map((p, k) => (k === i ? { ...p, ...patch } : p)) });

  const submit = async () => {
    const prizes = v.prizes.slice(0, Math.min(3, places)).map((p, i) => i < qualify
      ? { type: "Qualification", description: `Spot in ${main.tournamentName}` }
      : p.type === "Cash" ? { type: "Cash", amount: Number(p.value) }
      : p.type ? { type: p.type, description: p.value } : null);
    const firstEmpty = prizes.indexOf(null); // places are filled in order
    const ok = await act.run(() => api.post("/organizer/tournaments", {
      name: v.name, startDate: v.startDate, endDate: v.endDate, stages: v.stages, country: v.country,
      minimumRank: Number(v.minimumRank), sponsorId: Number(v.sponsorId),
      games: v.kind === "team" ? [v.game].filter(Boolean) : v.allianceGames,
      prizes: firstEmpty === -1 ? prizes : prizes.slice(0, firstEmpty),
      hasPrerequisites: v.entry === "qualifiersOnly",
      ...(v.entry === "qualifier" && main ? { mainTournamentId: main.id, minPlacement: qualify } : {}),
    }), `Tournament "${v.name}" created. Teams can now register.`, onCreated);
    if (ok) setV(blank);
  };

  return (
    <Panel title="New tournament" desc="Set the game, dates, place, entry rules, sponsor and the prizes for the top three.">
      {act.banner}
      <FormRow onSubmit={submit}>
        <div className="pg-fieldset" style={{ width: "100%" }}>
          <h4>Basics</h4>
          <div className="pg-form">
            <Field label="Name" wide><Input required value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Type">
              <Select placeholder="Choose" required value={v.kind} onChange={(kind) => set({ kind, mainTournamentId: "" })}
                options={[{ value: "team", label: "Team tournament (one game)" }, { value: "alliance", label: "Alliance tournament (several games)" }]} />
            </Field>
            {v.kind === "team" && (
              <Field label="Game">
                <Select placeholder="Choose" required value={v.game} onChange={(game) => set({ game })}
                  options={games.map((g) => ({ value: g.name, label: `${g.name} (${g.teamSize} per team)` }))} />
              </Field>
            )}
          </div>
          {v.kind === "alliance" && (
            <Field label={`Games (${v.allianceGames.length} chosen; pick an odd number, at least 3)`} wide>
              <div className="pg-checks">
                {games.map((g) => (
                  <label key={g.name}>
                    <input type="checkbox" checked={v.allianceGames.includes(g.name)} onChange={() => toggleGame(g.name)} />
                    {g.name}
                  </label>
                ))}
              </div>
            </Field>
          )}
        </div>

        <div className="pg-fieldset" style={{ width: "100%" }}>
          <h4>Bracket and schedule</h4>
          <div className="pg-form">
            <Field label="Places">
              <Select placeholder="Choose" value={String(v.stages)} onChange={(s) => set({ stages: Number(s) || 1 })}
                options={[1, 2, 3, 4, 5, 6].map((s) => ({ value: s, label: `${2 ** s} teams (${s} round${s > 1 ? "s" : ""})` }))} />
            </Field>
            <Field label="Starts"><Input type="date" required min={firstStartDay()} value={v.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field>
            <Field label="Ends (one day per round)"><Input type="date" required value={v.endDate} onChange={(e) => set({ endDate: e.target.value })} /></Field>
            <Field label="Country (all matches)">
              <Select placeholder="Choose" required value={v.country} onChange={(country) => set({ country })}
                options={countries.map((c) => ({ value: c, label: c }))} />
            </Field>
            <Field label="Minimum rank">
              <Select placeholder="Choose" required value={v.minimumRank} onChange={(minimumRank) => set({ minimumRank })} options={named(ranks)} />
            </Field>
            <Field label="Sponsor">
              <Select placeholder="Choose" required value={v.sponsorId} onChange={(sponsorId) => set({ sponsorId })} options={named(sponsors)} />
            </Field>
          </div>
        </div>

        <div className="pg-fieldset" style={{ width: "100%" }}>
          <h4>Who takes part</h4>
          <div className="pg-checks">
            {([["open", "Teams register and you approve them"], ["qualifiersOnly", "Only teams that win qualifier tournaments"],
              ["qualifier", "Open, and the best qualify for another tournament"]] as const).map(([value, label]) => (
              <label key={value}><input type="radio" checked={v.entry === value} onChange={() => set({ entry: value })} />{label}</label>
            ))}
          </div>
          {v.entry === "qualifier" && (mains.length ? (
            <div className="pg-form">
              <Field label="Qualifies into" wide>
                <Select placeholder="Choose" value={v.mainTournamentId} onChange={(mainTournamentId) => set({ mainTournamentId })}
                  options={mains.map((t: any) => ({ value: t.id, label: `${t.tournamentName} (${t.left} of ${t.places} places left)` }))} />
              </Field>
              {main && (maxQualify > 0 ? (
                <Field label="Top places that qualify">
                  <Select placeholder="Choose" value={String(qualify)} onChange={(q) => set({ qualify: Number(q) || 1 })}
                    options={Array.from({ length: maxQualify }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} />
                </Field>
              ) : <span className="pg-muted">No places are left in {main.tournamentName}.</span>)}
            </div>
          ) : <span className="pg-muted">You have no upcoming {v.kind} tournament that takes qualifiers and starts after this one ends.</span>)}
        </div>

        <div className="pg-fieldset" style={{ width: "100%" }}>
          <h4>Prizes</h4>
          <div className="pg-form">
            {v.prizes.slice(0, Math.min(3, places)).map((p, i) => (
              <Field key={i} label={`${placeName[i]} place`}>
                {i < qualify ? <span className="pg-muted">A place in {main.tournamentName}</span> : (
                  <div style={{ display: "flex", gap: 6 }}>
                    <Select placeholder="None" value={p.type} onChange={(type) => setPrize(i, { type, ...(type === "Cash" ? { value: cashValue(p.value) } : {}) })}
                      options={[{ value: "Cash", label: "Cash" }, { value: "Physical", label: "Physical" }]} />
                    {p.type && <Input placeholder={p.type === "Cash" ? "Amount" : "Description"} value={p.value}
                      inputMode={p.type === "Cash" ? "decimal" : "text"}
                      onChange={(e) => setPrize(i, { value: p.type === "Cash" ? cashValue(e.target.value) : e.target.value })} />}
                  </div>
                )}
              </Field>
            ))}
          </div>
        </div>
        <Btn type="submit" kind="primary" disabled={act.busy}>Create tournament</Btn>
      </FormRow>
    </Panel>
  );
}

/* ======================= registrations waiting for approval ======================= */
export function RegistrationReview({ tournamentId, onChange }: { tournamentId?: number; onChange?: () => void }) {
  return (
    <Panel title="Registrations to review" desc="Teams and alliances asking to enter your tournaments. Brackets are drawn once every place is approved.">
      <RegistrationReviewTable tournamentId={tournamentId} onChange={onChange} />
    </Panel>
  );
}

/* ======================= manage one of my tournaments ======================= */
function PrizeEditor({ t, onSaved }: { t: any; onSaved: () => void }) {
  const act = useAction();
  const places = Math.min(3, t.places);
  const [prizes, setPrizes] = useState(() => Array.from({ length: places }, (_, i) => {
    const p = t.prizes.find((x: any) => x.placement === i + 1)?.prize ?? t.prizes.find((x: any) => x.placement === i + 1);
    return { type: p?.type ?? "", value: p ? String(p.type === "Cash" ? p.amount : p.description ?? "") : "" };
  }));
  const types = t.qualifiesFor ? ["Cash", "Physical", "Qualification"] : ["Cash", "Physical"];
  const change = (i: number, patch: object) => setPrizes(prizes.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const save = () => {
    const stop = prizes.findIndex((p) => !p.type);
    const filled = prizes.slice(0, stop === -1 ? places : stop);
    act.run(() => api.put(`/organizer/tournaments/${t.id}/prizes`, {
      prizes: filled.map((p) => p.type === "Cash" ? { type: "Cash", amount: Number(p.value) } : { type: p.type, description: p.value }),
    }), "Prizes saved.", onSaved);
  };
  return (
    <>
      {act.banner}
      <FormRow onSubmit={save}>
        {prizes.map((p, i) => (
          <Field key={i} label={`${placeName[i]} place`}>
            <div style={{ display: "flex", gap: 6 }}>
              <Select placeholder="None" value={p.type} onChange={(type) => change(i, { type, ...(type === "Cash" ? { value: cashValue(p.value) } : {}) })} options={types.map((x) => ({ value: x, label: x }))} />
              {p.type && <Input placeholder={p.type === "Cash" ? "Amount" : "Description"} value={p.value}
                inputMode={p.type === "Cash" ? "decimal" : "text"}
                onChange={(e) => change(i, { value: p.type === "Cash" ? cashValue(e.target.value) : e.target.value })} />}
            </div>
          </Field>
        ))}
        <Btn type="submit" kind="primary" disabled={act.busy}>Save prizes</Btn>
      </FormRow>
    </>
  );
}

/** Edit, start, cancel, standings and prizes for one tournament (shown to its organizer). */
export function ManageTournament({ t, onChange }: { t: any; onChange: () => void }) {
  const act = useAction();
  const sponsors = useData<any[]>("/sponsors?_end=500");
  const ranks = useData<any[]>("/ranks");
  const [edit, setEdit] = useState({
    name: t.tournamentName ?? "", startDate: String(t.startDate ?? "").slice(0, 10), endDate: String(t.endDate ?? "").slice(0, 10), country: t.country ?? "",
    minimumRank: String(t.minimumRank ?? ""), sponsorId: String(t.sponsorId ?? ""),
  });
  // moving the start date moves the end date by the same number of days, so the tournament keeps its length
  const moveStart = (startDate: string) => {
    const shift = daysBetween(edit.startDate, startDate);
    setEdit({ ...edit, startDate, endDate: shift && edit.endDate ? addDays(edit.endDate, shift) : edit.endDate });
  };
  const post = (path: string, done: string) => act.run(() => api.post(path, { tournamentId: t.id }), done, onChange);
  const saveEdit = () => {
    const body: Record<string, unknown> = {};
    if (edit.name && edit.name !== t.tournamentName) body.name = edit.name;
    if (edit.startDate && edit.startDate !== String(t.startDate).slice(0, 10)) body.startDate = edit.startDate;
    if (edit.endDate && edit.endDate !== String(t.endDate).slice(0, 10)) body.endDate = edit.endDate;
    if (edit.country && edit.country !== t.country) body.country = edit.country;
    if (edit.minimumRank && edit.minimumRank !== String(t.minimumRank ?? "")) body.minimumRank = Number(edit.minimumRank);
    if (edit.sponsorId && edit.sponsorId !== String(t.sponsorId ?? "")) body.sponsorId = Number(edit.sponsorId);
    if (!Object.keys(body).length) return act.setNotice({ text: "Nothing changed.", error: false });
    act.run(() => api.put(`/organizer/tournaments/${t.id}`, body), "Tournament updated.", onChange);
  };
  const upcoming = t.status === "upcoming";
  // a drawn tournament is "ongoing", but its details can still change until its start date (dates only before the draw)
  const beforeStart = String(t.startDate ?? "").slice(0, 10) > new Date().toISOString().slice(0, 10);

  return (
    <Panel title="Organizer controls" desc="Only you, as this tournament's organizer, see this panel.">
      {act.banner}
      <div className="pg-fieldset">
        <h4>Run the tournament</h4>
        <div className="pg-btn-row">
          {upcoming && (
            <ConfirmBtn kind="primary" disabled={act.busy} title={`Start ${t.tournamentName} now?`} confirmLabel="Start now"
              question="The bracket is drawn now with the participants approved so far (at least 2). Registrations still waiting are rejected."
              onConfirm={() => post("/organizer/start-tournament", "Tournament started and bracket drawn.")}>Start now</ConfirmBtn>
          )}
          <Btn disabled={act.busy} onClick={() => post("/organizer/complete-round", "Current round marked as played. Record the results below.")}>Complete current round</Btn>
          <Btn disabled={act.busy} onClick={() => post("/organizer/standings", "Standings calculated and published.")}>Publish standings</Btn>
          <ConfirmBtn disabled={act.busy} title="Distribute the prizes?" confirmLabel="Distribute prizes"
            question="The prizes go to the top three places and the standings become final. This cannot be undone."
            onConfirm={() => post("/organizer/distribute-prizes", "Prizes distributed.")}>Distribute prizes</ConfirmBtn>
          <ConfirmBtn kind="danger" disabled={act.busy} title={`Cancel ${t.tournamentName}?`} confirmLabel="Cancel tournament"
            question="The tournament is deleted for everyone, with its registrations and matches. This cannot be undone, and is only possible before any result is recorded."
            onConfirm={() => act.run(() => api.del(`/organizer/tournaments/${t.id}`), "Tournament cancelled.", () => window.history.back())}>
            Cancel tournament
          </ConfirmBtn>
        </div>
        <span className="pg-muted">
          The bracket is drawn by seeding on the start date, even when every place is already approved. "Start now"
          draws it earlier with the approved participants; when places are empty the best seeds skip round 1 (byes).
          Next rounds are drawn when a round's results are in.
        </span>
      </div>

      {beforeStart && (
        <div className="pg-fieldset">
          <h4>Edit details (before the start)</h4>
          <FormRow onSubmit={saveEdit}>
            <Field label="Name" wide><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Starts"><Input type="date" min={firstStartDay()} value={edit.startDate} onChange={(e) => moveStart(e.target.value)} /></Field>
            <Field label="Ends"><Input type="date" value={edit.endDate} onChange={(e) => setEdit({ ...edit, endDate: e.target.value })} /></Field>
            <Field label="Country"><Input value={edit.country} onChange={(e) => setEdit({ ...edit, country: e.target.value })} /></Field>
            <Field label="Minimum rank">
              <Select placeholder="Keep" value={edit.minimumRank} onChange={(minimumRank) => setEdit({ ...edit, minimumRank })} options={named(ranks.data ?? [])} />
            </Field>
            <Field label="Sponsor">
              <Select placeholder="Keep" value={edit.sponsorId} onChange={(sponsorId) => setEdit({ ...edit, sponsorId })} options={named(sponsors.data ?? [])} />
            </Field>
            <Btn type="submit" kind="primary" disabled={act.busy}>Save changes</Btn>
          </FormRow>
        </div>
      )}

      {upcoming && (
        <div className="pg-fieldset">
          <h4>Prizes for the top three</h4>
          <PrizeEditor t={t} onSaved={onChange} />
        </div>
      )}
    </Panel>
  );
}

/* ======================= matches of one of my tournaments ======================= */
/** Results, corrections and venue/referee changes for one tournament's matches. */
export function OrganizerMatches({ tournamentId, onChange }: { tournamentId: number; onChange?: () => void }) {
  return <OrganizerMatchTable tournamentId={tournamentId} onChange={onChange} />;
}

/* ======================= prizes of my tournaments ======================= */
export function MyTournamentPrizes() {
  const mine = useData<any[]>("/organizer/tournaments?_end=200");
  const [id, setId] = useState("");
  const t = useData<any>(id ? `/tournaments/${id}` : null);
  return (
    <Panel title="Prizes of my tournaments" desc="Prizes go to the top three. Edit them before the start; distribute them after the standings are published.">
      <Show from={mine}>{(rows) => (
        <Field label="Tournament" wide>
          <Select placeholder="Choose a tournament" value={id} onChange={setId}
            options={rows.map((r) => ({ value: r.id, label: `${r.tournamentName} (${r.status})` }))} />
        </Field>
      )}</Show>
      {id && <Show from={t}>{(tour) => (
        <>
          <Table rows={tour.prizes} empty="No prizes set." columns={[
            { key: "placement", title: "Place", render: (p) => placeName[p.placement - 1] ?? p.placement },
            { key: "prize", title: "Prize", render: (p) => prizeText(p.prize ?? p) },
          ]} />
          {tour.status === "upcoming"
            ? <PrizeEditor key={tour.id} t={tour} onSaved={t.reload} />
            : <span className="pg-muted">Prizes can no longer be edited. Use "Distribute prizes" on the tournament page once standings are published.</span>}
        </>
      )}</Show>}
    </Panel>
  );
}
