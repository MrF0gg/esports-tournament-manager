// Pages for players: own team and matches, team leader and alliance leader
import { useState } from "react";
import { Button, enc, Form, useRun, type Run } from "./actions";
import {
  allianceLink,
  Get,
  link,
  playerLink,
  Table,
  teamLink,
  when,
} from "./ui";

const matchCell = (m: any) => link(`matches/${m.id}`, m.matchName);

export function MyTeam() {
  const { run, version, banner } = useRun();
  return (
    <div key={version}>
      <h2>My team</h2>
      {banner}
      <Get path="/player/team">
        {({ team }) =>
          team ? (
            <>
              <p>
                {teamLink(team.name)}:{" "}
                {team.status === "pending"
                  ? "waiting for the leader to accept"
                  : team.isLeader
                    ? "you lead it"
                    : `member, led by ${team.leader}`}
              </p>
              {!team.isLeader && (
                <Button
                  label={
                    team.status === "pending" ? "Cancel request" : "Leave team"
                  }
                  onClick={() => run("POST", "/player/team/leave")}
                />
              )}
            </>
          ) : (
            <>
              <p>You are not in a team.</p>
              <Form
                fields={[{ name: "team", label: "New team name" }]}
                submit="Create team"
                onSubmit={(v) => run("POST", "/player/teams", v)}
              />
              <Get path="/teams?_end=500">
                {(teams) => (
                  <Form
                    fields={[
                      {
                        name: "team",
                        label: "Team",
                        options: teams.map((t: any) => t.name),
                      },
                    ]}
                    submit="Request to join"
                    onSubmit={(v) => run("POST", "/player/join-requests", v)}
                  />
                )}
              </Get>
            </>
          )
        }
      </Get>

      <h3>My statistics</h3>
      <Get path="/player/stats">
        {(s) => (
          <p>
            {s.points} points, {s.rankName}. Matches played {s.matchesPlayed},
            won {s.matchesWon}, win rate {s.winRatePct}%
          </p>
        )}
      </Get>

      <h3>My matches</h3>
      <Get path="/player/matches?_end=200&_sort=scheduledTime&_order=desc">
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { key: "matchName", title: "Match", render: matchCell },
              {
                key: "scheduledTime",
                title: "Time",
                render: (m) => when(m.scheduledTime),
              },
              { key: "team1", title: "Team 1" },
              { key: "team2", title: "Team 2" },
              { key: "status", title: "Status" },
              { key: "winner", title: "Winner" },
              {
                key: "inLineup",
                title: "In lineup",
                render: (m) => (m.inLineup ? "yes" : ""),
              },
            ]}
          />
        )}
      </Get>
    </div>
  );
}

function Lineup({
  match,
  roster,
  run,
}: {
  match: any;
  roster: any[];
  run: Run;
}) {
  const [chosen, setChosen] = useState<string[]>(match.lineup);
  const toggle = (u: string) =>
    setChosen(
      chosen.includes(u) ? chosen.filter((x) => x !== u) : [...chosen, u],
    );
  return (
    <div style={{ margin: "6px 0" }}>
      <b>{match.matchName}</b> ({when(match.scheduledTime)}), pick{" "}
      {match.playersNeeded}:{" "}
      {roster.map((p) => (
        <label key={p.username} style={{ marginRight: 8 }}>
          <input
            type="checkbox"
            checked={chosen.includes(p.username)}
            onChange={() => toggle(p.username)}
          />
          {p.username}
        </label>
      ))}
      <Button
        label="Save lineup"
        onClick={() =>
          run("POST", "/leader/lineups", { matchId: match.id, players: chosen })
        }
      />
    </div>
  );
}

function TeamLeaderSections({
  team,
  leadsAlliance,
  pendingAlliance,
  run,
}: {
  team: string;
  leadsAlliance: boolean;
  pendingAlliance?: string;
  run: Run;
}) {
  return (
    <>
      <h3>Join requests</h3>
      <Get path="/leader/join-requests">
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              {
                key: "username",
                title: "Player",
                render: (r) => playerLink(r.username),
              },
              { key: "points", title: "Points" },
              { key: "rankName", title: "Rank" },
              {
                key: "x",
                title: "Decision",
                render: (r) => (
                  <>
                    <Button
                      label="Accept"
                      onClick={() =>
                        run("POST", "/leader/join-requests/decision", {
                          player: r.username,
                          approve: true,
                        })
                      }
                    />
                    <Button
                      label="Reject"
                      onClick={() =>
                        run("POST", "/leader/join-requests/decision", {
                          player: r.username,
                          approve: false,
                        })
                      }
                    />
                  </>
                ),
              },
            ]}
          />
        )}
      </Get>

      <Get path={`/teams/${enc(team)}`}>
        {(t) => (
          <>
            <h3>Roster</h3>
            <Table
              rows={t.roster}
              columns={[
                {
                  key: "username",
                  title: "Player",
                  render: (r) => playerLink(r.username),
                },
                {
                  key: "x",
                  title: "Actions",
                  render: (r) =>
                    r.isLeader ? (
                      "leader"
                    ) : (
                      <>
                        <Button
                          label="Remove"
                          onClick={() =>
                            run("POST", "/leader/members/remove", {
                              player: r.username,
                            })
                          }
                        />
                        <Button
                          label="Make leader"
                          onClick={() =>
                            run("POST", "/leader/transfer", {
                              player: r.username,
                            })
                          }
                        />
                      </>
                    ),
                },
              ]}
            />

            <h3>Lineups for upcoming matches</h3>
            <Get path="/leader/matches?status=upcoming">
              {(matches) =>
                matches.length ? (
                  matches.map((m: any) => (
                    <Lineup key={m.id} match={m} roster={t.roster} run={run} />
                  ))
                ) : (
                  <p>
                    <i>No upcoming matches.</i>
                  </p>
                )
              }
            </Get>

            <h3>Alliance</h3>
            {t.allianceName ? (
              <p>
                {allianceLink(t.allianceName)}{" "}
                {leadsAlliance ? (
                  <i>
                    Your team leads it. To leave, first make another team the
                    leading team (below).
                  </i>
                ) : (
                  <Button
                    label="Leave alliance"
                    onClick={() =>
                      run("POST", "/leader/alliance-teams/remove", { team })
                    }
                  />
                )}
              </p>
            ) : pendingAlliance ? (
              <p>
                Waiting for {allianceLink(pendingAlliance)} to accept your team.{" "}
                <Button
                  label="Cancel request"
                  onClick={() =>
                    run("POST", "/leader/alliance-teams/remove", { team })
                  }
                />
              </p>
            ) : (
              <>
                <Form
                  fields={[{ name: "alliance", label: "New alliance name" }]}
                  submit="Create alliance"
                  onSubmit={(v) => run("POST", "/leader/alliances", v)}
                />
                <Get path="/alliances?_end=500">
                  {(rows) => (
                    <Form
                      fields={[
                        {
                          name: "alliance",
                          label: "Alliance",
                          options: rows.map((a: any) => a.name),
                        },
                      ]}
                      submit="Request to join"
                      onSubmit={(v) =>
                        run("POST", "/leader/alliance-requests", v)
                      }
                    />
                  )}
                </Get>
              </>
            )}
          </>
        )}
      </Get>

      <h3>Short lineups (for example after a ban)</h3>
      <Get path="/leader/short-lineups">
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { key: "matchName", title: "Match" },
              { key: "playersNeeded", title: "Needed" },
              { key: "playersAssigned", title: "Assigned" },
            ]}
          />
        )}
      </Get>

      <h3>Tournament registrations</h3>
      <Get path="/tournaments?status=upcoming&hasPrerequisites=false&_end=200">
        {(rows) => (
          <Form
            fields={[
              {
                name: "tournamentId",
                label: "Tournament",
                type: "number",
                options: rows.map((t: any) => ({
                  value: t.id,
                  label: `${t.tournamentName} (${t.type}, ${t.games})`,
                })),
              },
            ]}
            submit="Register"
            onSubmit={(v) =>
              run("POST", "/leader/registrations", {
                tournamentId: Number(v.tournamentId),
              })
            }
          />
        )}
      </Get>
      <Get path="/leader/registrations">
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              {
                key: "tournamentName",
                title: "Tournament",
                render: (r) =>
                  link(`tournaments/${r.tournamentId}`, r.tournamentName),
              },
              { key: "startDate", title: "Starts" },
              { key: "name", title: "Registered as" },
              { key: "status", title: "Status" },
              { key: "placement", title: "Placement" },
              {
                key: "x",
                title: "Actions",
                render: (r) =>
                  r.status === "rejected" ||
                  r.drawn ||
                  r.startDate <= new Date().toISOString().slice(0, 10) ? (
                    "-"
                  ) : (
                    <Button
                      label="Withdraw"
                      onClick={() =>
                        run("DELETE", `/leader/registrations/${r.tournamentId}`)
                      }
                    />
                  ),
              },
            ]}
          />
        )}
      </Get>

      <h3>Disputes</h3>
      <Get path="/leader/disputes">
        {(disputes) => (
          <>
            {/* a match can be disputed once */}
            <Get path="/leader/matches?status=played&_end=200&_sort=scheduledTime&_order=desc">
              {(matches) => {
                const open = matches.filter(
                  (m: any) =>
                    m.canDispute &&
                    !disputes.some((d: any) => d.matchId === m.id),
                );
                return open.length ? (
                  <Form
                    fields={[
                      {
                        name: "matchId",
                        label: "Match",
                        options: open.map((m: any) => ({
                          value: m.id,
                          label: `${m.matchName} (winner ${m.winner})`,
                        })),
                      },
                      { name: "description", label: "Why" },
                    ]}
                    submit="File dispute"
                    onSubmit={(v) =>
                      run("POST", "/leader/disputes", {
                        ...v,
                        matchId: Number(v.matchId),
                      })
                    }
                  />
                ) : (
                  <p>
                    <i>
                      No results left to dispute. A result can be disputed until
                      the next round is played or the prizes are distributed.
                    </i>
                  </p>
                );
              }}
            </Get>
            <Table
              rows={disputes}
              columns={[
                { key: "matchName", title: "Match" },
                { key: "date", title: "Filed", render: (r) => when(r.date) },
                { key: "status", title: "Status" },
                { key: "description", title: "Reason" },
              ]}
            />
          </>
        )}
      </Get>
    </>
  );
}

function AllianceLeaderSections({
  alliance,
  run,
}: {
  alliance: string;
  run: Run;
}) {
  return (
    <>
      <h2>Alliance leader: {alliance}</h2>
      <h3>Teams asking to join</h3>
      <Get path="/leader/alliance-requests">
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { key: "name", title: "Team", render: (r) => teamLink(r.name) },
              { key: "rankName", title: "Rank" },
              {
                key: "x",
                title: "Decision",
                render: (r) => (
                  <>
                    <Button
                      label="Accept"
                      onClick={() =>
                        run("POST", "/leader/alliance-requests/decision", {
                          team: r.name,
                          approve: true,
                        })
                      }
                    />
                    <Button
                      label="Reject"
                      onClick={() =>
                        run("POST", "/leader/alliance-requests/decision", {
                          team: r.name,
                          approve: false,
                        })
                      }
                    />
                  </>
                ),
              },
            ]}
          />
        )}
      </Get>
      <h3>Teams</h3>
      <Get path={`/alliances/${enc(alliance)}`}>
        {(a) => (
          <Table
            rows={a.teams}
            columns={[
              { key: "name", title: "Team", render: (t) => teamLink(t.name) },
              {
                key: "x",
                title: "Actions",
                render: (t) =>
                  t.name === a.leadingTeam ? (
                    "leading team"
                  ) : (
                    <>
                      <Button
                        label="Remove"
                        onClick={() =>
                          run("POST", "/leader/alliance-teams/remove", {
                            team: t.name,
                          })
                        }
                      />
                      <Button
                        label="Make leading team"
                        onClick={() =>
                          run("POST", "/leader/alliance-lead", { team: t.name })
                        }
                      />
                    </>
                  ),
              },
            ]}
          />
        )}
      </Get>
      <h3>Who plays upcoming alliance matches</h3>
      <Get path="/leader/alliance-matches">
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { key: "matchName", title: "Match", render: matchCell },
              { key: "game", title: "Game" },
              { key: "ourTeam", title: "Our team" },
              {
                key: "x",
                title: "Swap for",
                render: (m) =>
                  m.otherTeams.map((t: string) => (
                    <Button
                      key={t}
                      label={t}
                      onClick={() =>
                        run("POST", "/leader/alliance-matches/team", {
                          matchId: m.id,
                          team: t,
                        })
                      }
                    />
                  )),
              },
            ]}
          />
        )}
      </Get>
    </>
  );
}

export function Leader() {
  const { run, version, banner } = useRun();
  return (
    <div key={version}>
      <h2>Team leader</h2>
      {banner}
      <Get path="/me">
        {(me) =>
          !me.isTeamLeader ? (
            <p>You do not lead a team. Create one on the My team page.</p>
          ) : (
            <>
              <p>Team {teamLink(me.team.name)}</p>
              <TeamLeaderSections
                team={me.team.name}
                leadsAlliance={me.isAllianceLeader}
                pendingAlliance={
                  me.alliance?.status === "pending"
                    ? me.alliance.name
                    : undefined
                }
                run={run}
              />
              {me.isAllianceLeader && (
                <AllianceLeaderSections alliance={me.alliance.name} run={run} />
              )}
            </>
          )
        }
      </Get>
    </div>
  );
}
