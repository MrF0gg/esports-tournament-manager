// One tournament: overview, bracket, participants, standings and prizes; organizer controls for its owner
import { useParams } from "react-router";
import {
  Btn, fmtDay, fmtTime, MatchLink, Page, Panel, Pill, placeLabel, prizeText, Show, SideLink, StatusPill, Table, Tabs,
  TournamentLink, useData, useMe, useTab, useUser,
} from "../lib/pageKit";
import { ManageTournament, OrganizerMatches, RegistrationReview } from "./organizerTools";
import { RegisterCell, useEligibility, useRegister } from "./TournamentPage";

function Bracket({ id }: { id: string }) {
  const bracket = useData<any>(`/tournaments/${id}/bracket`);
  return (
    <Show from={bracket}>{(b) => !b.rounds.length ? (
      <p className="pg-empty">The bracket is drawn once every place is approved, or when the organizer starts the tournament.</p>
    ) : (
      <div className="pg-bracket">
        {b.rounds.map((r: any) => (
          <div key={r.round} className="pg-round">
            <h4>{r.round === b.numberOfStages ? "Final" : r.round === b.numberOfStages - 1 ? "Semi-finals" : `Round ${r.round}`}</h4>
            {r.matches.map((m: any) => (
              <div key={m.id} className="pg-bout">
                {[m.team1, m.team2].map((side: string) => (
                  <div key={side} className={`pg-bout__side ${m.winner === side ? "pg-bout__side--win" : ""}`}>
                    <span>{side}</span>
                    {m.winner && <span>{m.winner === side ? "W" : "L"}</span>}
                  </div>
                ))}
                <div className="pg-bout__meta">
                  <MatchLink id={m.id} name={m.game} /> · {fmtTime(m.scheduledTime)}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    )}</Show>
  );
}

type Tab = "bracket" | "participants" | "standings" | "matches" | "manage";

export default function TournamentDetailPage() {
  const { id = "" } = useParams();
  const user = useUser();
  const me = useMe();
  const t = useData<any>(`/tournaments/${id}`);
  const participants = useData<any[]>(`/tournaments/${id}/participants`);
  const standings = useData<any[]>(`/tournaments/${id}/standings`);
  const owner = user?.role === "Organizer" && t.data && me.data && t.data.organizerName === me.data.username;
  const reloadAll = () => { t.reload(); participants.reload(); standings.reload(); };
  const elig = useEligibility(me.data);
  const reg = useRegister(() => { reloadAll(); elig.reload(); });

  const tabs = [
    { id: "bracket" as Tab, label: "Bracket" },
    { id: "participants" as Tab, label: `Participants${participants.data ? ` (${participants.data.length})` : ""}` },
    { id: "standings" as Tab, label: "Standings & prizes" },
    { id: "matches" as Tab, label: "Results", hidden: !owner },
    { id: "manage" as Tab, label: "Manage", hidden: !owner },
  ];
  const [tab, setTab] = useTab(tabs);

  return (
    <Show from={t}>{(tour) => (
      <Page
        title={tour.tournamentName}
        intro={`${tour.type === "team" ? "Team" : "Alliance"} tournament organized by ${tour.organizationName}. Sponsored by ${tour.sponsorName}.`}
        actions={<>
          <StatusPill value={tour.status} />
          <RegisterCell t={tour} elig={elig} reg={reg} />
        </>}
      >
        {reg.banner}
        <Panel>
          <dl className="pg-facts">
            <div><dt>Games</dt><dd>{tour.games}</dd></div>
            <div><dt>Dates</dt><dd>{fmtDay(tour.startDate)} → {fmtDay(tour.endDate)}</dd></div>
            <div><dt>Country</dt><dd>{tour.country}</dd></div>
            <div><dt>Places</dt><dd>{tour.places} ({tour.numberOfStages} rounds)</dd></div>
            <div><dt>Minimum rank</dt><dd>{tour.minimumRankName}</dd></div>
            <div><dt>Organizer</dt><dd>{tour.organizationName} ({tour.organizerName})</dd></div>
          </dl>
          {tour.qualifiesFor && (
            <p className="pg-muted">The top {tour.qualifiesFor.minPlacement} qualify for{" "}
              <TournamentLink id={tour.qualifiesFor.tournamentId} name={tour.qualifiesFor.tournamentName} />.</p>
          )}
          {tour.hasPrerequisites && (
            <p className="pg-muted">Entry is only through qualifier tournaments ({tour.qualifierPlaces} of {tour.places} places given to qualifiers so far).</p>
          )}
          {tour.qualifiers?.length > 0 && (
            <p className="pg-muted">Qualifiers:{" "}
              {tour.qualifiers.map((q: any, i: number) => (
                <span key={q.tournamentId}>{i > 0 && ", "}<TournamentLink id={q.tournamentId} name={q.tournamentName} /> (top {q.minPlacement})</span>
              ))}
            </p>
          )}
        </Panel>

        <Tabs tabs={tabs} active={tab} onChange={setTab} />

        {tab === "bracket" && <Panel title="Bracket" desc="Knockout: each win moves a team to the next round until the final."><Bracket id={id} /></Panel>}

        {tab === "participants" && (
          <Panel title="Participants" desc={tour.type === "team" ? "Teams registered for this tournament." : "Alliances registered for this tournament."}>
            <Show from={participants}>{(rows) => (
              <Table rows={rows} empty="No one has registered yet." columns={[
                { key: "name", title: tour.type === "team" ? "Team" : "Alliance", render: (r) => <SideLink type={tour.type} name={r.name} /> },
                { key: "status", title: "Registration", render: (r) => <StatusPill value={r.status} /> },
                { key: "rankName", title: "Rank" },
                { key: "points", title: "Points", align: "right" },
                { key: "placement", title: "Placement", render: (r) => placeLabel(r.placement) },
              ]} />
            )}</Show>
          </Panel>
        )}

        {tab === "standings" && (
          <div className="pg-grid">
            <Panel title="Final standings" desc="Published by the organizer when the tournament ends.">
              <Show from={standings}>{(rows) => (
                <Table rows={rows} empty="Standings are not published yet." columns={[
                  { key: "placement", title: "Place", render: (r) => <Pill tone={r.placement === 1 ? "ok" : undefined}>{placeLabel(r.placement)}</Pill> },
                  { key: "name", title: "Name", render: (r) => <SideLink type={tour.type} name={r.name} /> },
                  { key: "prize", title: "Prize", render: (r) => prizeText(r.prize) },
                ]} />
              )}</Show>
            </Panel>
            <Panel title="Prizes" desc={`Funded by ${tour.sponsorName}. The top three win.`}>
              <Table rows={tour.prizes} empty="No prizes set." columns={[
                { key: "placement", title: "Place", render: (p) => placeLabel(p.placement) },
                { key: "type", title: "Type" },
                { key: "prize", title: "Prize", render: (p) => prizeText(p) },
              ]} />
            </Panel>
          </div>
        )}

        {tab === "matches" && owner && (
          <Panel title="Matches and results" desc="Record each winner once the match is played. Venue and referee can change until then.">
            <OrganizerMatches tournamentId={tour.id} onChange={reloadAll} />
          </Panel>
        )}

        {tab === "manage" && owner && (
          <>
            <ManageTournament key={tour.id + tour.status} t={tour} onChange={reloadAll} />
            <RegistrationReview tournamentId={tour.id} onChange={reloadAll} />
          </>
        )}
      </Page>
    )}</Show>
  );
}
