// One page per public part of the API
import { allianceLink, Get, link, ListTable, playerLink, Table, teamLink, when } from "./ui";

const sideLink = (type: string, name: string) => (type === "alliance" ? allianceLink(name) : teamLink(name));
const prizeText = (p: any) =>
  p ? `${p.type}: ${p.amount ?? p.description}${p.status === "distributed" ? " (distributed)" : ""}` : "-";

const matchColumns = [
  { key: "matchName", title: "Match", sortable: true, render: (m: any) => link(`matches/${m.id}`, m.matchName) },
  { key: "scheduledTime", title: "Time", sortable: true, render: (m: any) => when(m.scheduledTime) },
  { key: "tournamentName", title: "Tournament", sortable: true, render: (m: any) => link(`tournaments/${m.tournamentId}`, m.tournamentName) },
  { key: "game", title: "Game", sortable: true },
  { key: "team1", title: "Team 1", render: (m: any) => teamLink(m.team1) },
  { key: "team2", title: "Team 2", render: (m: any) => teamLink(m.team2) },
  { key: "winner", title: "Winner", sortable: true },
  { key: "status", title: "Status", sortable: true },
];

export function Tournaments() {
  return (
    <>
      <h2>Tournaments</h2>
      <ListTable resource="tournaments"
        filters={[
          { field: "tournamentName", label: "Name", contains: true },
          { field: "status", label: "Status", options: ["upcoming", "ongoing", "completed"] },
          { field: "type", label: "Type", options: ["team", "alliance"] },
          { field: "games", label: "Game", contains: true },
          { field: "country", label: "Country", contains: true },
        ]}
        columns={[
          { key: "tournamentName", title: "Name", sortable: true, render: (t) => link(`tournaments/${t.id}`, t.tournamentName) },
          { key: "startDate", title: "Starts", sortable: true },
          { key: "endDate", title: "Ends", sortable: true },
          { key: "status", title: "Status", sortable: true },
          { key: "type", title: "Type", sortable: true },
          { key: "games", title: "Games", sortable: true },
          { key: "country", title: "Country", sortable: true },
          { key: "organizerName", title: "Organizer", sortable: true },
        ]} />
    </>
  );
}

export function Tournament({ id }: { id: string }) {
  return (
    <Get path={`/tournaments/${id}`}>{(t) => (
      <>
        <h2>{t.tournamentName}</h2>
        <p>
          {t.type} tournament, {t.status}, {t.startDate} to {t.endDate}, {t.country}<br />
          Games: {t.games}<br />
          Organizer: {t.organizationName} ({t.organizerName}). Sponsor: {t.sponsorName}<br />
          Minimum rank: {t.minimumRankName}. Stages: {t.numberOfStages}
        </p>
        {t.qualifiesFor && <p>Top {t.qualifiesFor.minPlacement} qualify for {link(`tournaments/${t.qualifiesFor.tournamentId}`, t.qualifiesFor.tournamentName)}</p>}
        {t.hasPrerequisites && <p><i>Teams enter only through its qualifiers ({t.qualifierPlaces} of {t.places} places given to qualifiers so far).</i></p>}
        {t.qualifiers.length > 0 && (
          <p>Qualifiers: {t.qualifiers.map((q: any) => <span key={q.tournamentId}>{link(`tournaments/${q.tournamentId}`, q.tournamentName)} (top {q.minPlacement}) </span>)}</p>
        )}
        <h3>Prizes</h3>
        <Table rows={t.prizes} columns={[{ key: "placement", title: "Place" }, { key: "prize", title: "Prize", render: prizeText }]} />
        <h3>Standings</h3>
        <Get path={`/tournaments/${id}/standings`}>{(rows) => (
          <Table rows={rows} columns={[
            { key: "placement", title: "Place" },
            { key: "name", title: "Name", render: (r) => sideLink(t.type, r.name) },
            { key: "prize", title: "Prize", render: (r) => prizeText(r.prize) },
          ]} />
        )}</Get>
        <h3>Participants</h3>
        <Get path={`/tournaments/${id}/participants`}>{(rows) => (
          <Table rows={rows} columns={[
            { key: "name", title: "Name", render: (r) => sideLink(t.type, r.name) },
            { key: "status", title: "Registration" },
            { key: "points", title: "Points" },
            { key: "rankName", title: "Rank" },
          ]} />
        )}</Get>
        <h3>Bracket</h3>
        <Get path={`/tournaments/${id}/bracket`}>{(b) => b.rounds.length === 0 ? <p><i>No matches yet.</i></p> : b.rounds.map((r: any) => (
          <div key={r.round}>
            <h4>Round {r.round}</h4>
            <Table rows={r.matches} columns={matchColumns.filter((c) => c.key !== "tournamentName").map((c) => ({ ...c, sortable: false }))} />
          </div>
        ))}</Get>
      </>
    )}</Get>
  );
}

export function Matches() {
  return (
    <>
      <h2>Matches</h2>
      <ListTable resource="matches"
        filters={[
          { field: "status", label: "Status", options: ["played", "upcoming", "awaiting result"] },
          { field: "team", label: "Team (exact name)" },
          { field: "player", label: "Player (exact username)" },
          { field: "from", label: "From", type: "date" },
          { field: "to", label: "To", type: "date" },
        ]}
        columns={matchColumns} />
    </>
  );
}

export function Match({ id }: { id: string }) {
  return (
    <Get path={`/matches/${id}`}>{(m) => (
      <>
        <h2>{m.matchName}</h2>
        <p>
          {link(`tournaments/${m.tournamentId}`, m.tournamentName)}, round {m.round}, {m.game}<br />
          {when(m.scheduledTime)} at {m.venueName}. Referee: {m.refereeName}<br />
          Status: {m.status}. Winner: {m.winner ? teamLink(m.winner) : "-"}
        </p>
        {m.lineups.map((l: any) => (
          <div key={l.team}>
            <h3>{teamLink(l.team)}</h3>
            {l.players.length ? <ul>{l.players.map((p: string) => <li key={p}>{playerLink(p)}</li>)}</ul> : <p><i>No lineup.</i></p>}
          </div>
        ))}
        {m.formerPlayers.length > 0 && <p>Former players: {m.formerPlayers.join(", ")}</p>}
      </>
    )}</Get>
  );
}

export function Teams() {
  return (
    <>
      <h2>Teams</h2>
      <ListTable resource="teams"
        filters={[{ field: "name", label: "Name", contains: true }]}
        columns={[
          { key: "name", title: "Team", sortable: true, render: (t) => teamLink(t.name) },
          { key: "points", title: "Points", sortable: true },
          { key: "rankName", title: "Rank", sortable: true },
          { key: "leader", title: "Leader", sortable: true },
          { key: "allianceName", title: "Alliance", sortable: true, render: (t) => t.allianceName ? allianceLink(t.allianceName) : "-" },
          { key: "numberOfPlayers", title: "Players", sortable: true },
          { key: "foundingDate", title: "Founded", sortable: true },
        ]} />
    </>
  );
}

export function Team({ name }: { name: string }) {
  const path = `/teams/${encodeURIComponent(name)}`;
  return (
    <>
      <Get path={path}>{(t) => (
        <>
          <h2>{t.name}</h2>
          <p>{t.points} points, {t.rankName}. Founded {t.foundingDate}. Alliance: {t.allianceName ? allianceLink(t.allianceName) : "none"}</p>
          <h3>Roster</h3>
          <Table rows={t.roster} columns={[
            { key: "username", title: "Player", render: (p) => playerLink(p.username) },
            { key: "isLeader", title: "Leader", render: (p) => (p.isLeader ? "yes" : "") },
            { key: "points", title: "Points" },
            { key: "rankName", title: "Rank" },
          ]} />
        </>
      )}</Get>
      <Get path={`${path}/history`}>{(h) => (
        <>
          <h3>History: {h.matchesPlayed} played, {h.matchesWon} won, {h.matchesLost} lost</h3>
          <Table rows={h.tournaments} columns={[
            { key: "tournamentName", title: "Tournament", render: (r) => link(`tournaments/${r.tournamentId}`, r.tournamentName) },
            { key: "startDate", title: "Starts" },
            { key: "registrationStatus", title: "Registration" },
            { key: "placement", title: "Placement" },
            { key: "matchesPlayed", title: "Played" },
            { key: "matchesWon", title: "Won" },
            { key: "matchesLost", title: "Lost" },
          ]} />
        </>
      )}</Get>
    </>
  );
}

export function Alliances() {
  return (
    <>
      <h2>Alliances</h2>
      <ListTable resource="alliances"
        filters={[{ field: "name", label: "Name", contains: true }]}
        columns={[
          { key: "name", title: "Alliance", sortable: true, render: (a) => allianceLink(a.name) },
          { key: "points", title: "Points", sortable: true },
          { key: "rankName", title: "Rank", sortable: true },
          { key: "leadingTeam", title: "Leading team", sortable: true, render: (a) => teamLink(a.leadingTeam) },
          { key: "leader", title: "Leader", sortable: true },
          { key: "numberOfTeams", title: "Teams", sortable: true },
        ]} />
    </>
  );
}

export function Alliance({ name }: { name: string }) {
  const path = `/alliances/${encodeURIComponent(name)}`;
  return (
    <>
      <Get path={path}>{(a) => (
        <>
          <h2>{a.name}</h2>
          <p>{a.points} points, {a.rankName}. Founded {a.foundingDate}. Leading team: {teamLink(a.leadingTeam)}, leader: {a.leader ? playerLink(a.leader) : "-"}</p>
          <h3>Teams</h3>
          <Table rows={a.teams} columns={[
            { key: "name", title: "Team", render: (t) => teamLink(t.name) },
            { key: "points", title: "Points" },
            { key: "rankName", title: "Rank" },
          ]} />
        </>
      )}</Get>
      <Get path={`${path}/history`}>{(h) => (
        <>
          <h3>History</h3>
          <Table rows={h.tournaments} columns={[
            { key: "tournamentName", title: "Tournament", render: (r) => link(`tournaments/${r.tournamentId}`, r.tournamentName) },
            { key: "startDate", title: "Starts" },
            { key: "registrationStatus", title: "Registration" },
            { key: "placement", title: "Placement" },
          ]} />
        </>
      )}</Get>
    </>
  );
}

export function Player({ name }: { name: string }) {
  return (
    <Get path={`/players/${encodeURIComponent(name)}`}>{(p) => (
      <>
        <h2>{p.username}</h2>
        <p>{p.points} points, {p.rankName}<br />
          Team: {p.team ? teamLink(p.team) : "none"}{p.isTeamLeader ? " (leader)" : ""}</p>
        <p>{link("matches", "Search this player's matches on the Matches page")}</p>
      </>
    )}</Get>
  );
}

export function Leaderboards() {
  const board = (kind: string, title: string, render: (name: string) => JSX.Element) => (
    <div key={kind}>
      <h3>{title}</h3>
      <ListTable resource={`leaderboards/${kind}`} columns={[
        { key: "position", title: "#", sortable: true },
        { key: "name", title: "Name", sortable: true, render: (r) => render(r.name) },
        { key: "points", title: "Points", sortable: true },
        { key: "rankName", title: "Rank", sortable: true },
      ]} />
    </div>
  );
  return (
    <>
      <h2>Leaderboards</h2>
      <div style={{ display: "flex", gap: 32, flexWrap: "wrap" }}>
        {board("players", "Players", playerLink)}
        {board("teams", "Teams", teamLink)}
        {board("alliances", "Alliances", allianceLink)}
      </div>
    </>
  );
}

export function Lookups() {
  const section = (resource: string, title: string, columns: [string, string][]) => (
    <div key={resource}>
      <h3>{title}</h3>
      <ListTable resource={resource} columns={columns.map(([key, t]) => ({ key, title: t, sortable: true }))} />
    </div>
  );
  return (
    <>
      <h2>Games, venues, sponsors, referees, ranks</h2>
      {section("games", "Games", [["name", "Game"], ["teamSize", "Team size"], ["category", "Category"], ["publisher", "Publisher"]])}
      {section("venues", "Venues", [["name", "Venue"], ["country", "Country"], ["city", "City"]])}
      {section("sponsors", "Sponsors", [["name", "Sponsor"], ["industry", "Industry"]])}
      {section("referees", "Referees", [["name", "Referee"], ["game", "Game"], ["certificationLevel", "Certification"]])}
      <h3>Ranks</h3>
      <Get path="/ranks">{(rows) => <Table rows={rows} columns={[{ key: "name", title: "Rank" }, { key: "requiredPoints", title: "Required points" }]} />}</Get>
    </>
  );
}
