// One match: teams, lineups, venue, referee and result
import { useParams } from "react-router";
import {
  fmtTime,
  Page,
  Panel,
  PlayerLink,
  Show,
  StatusPill,
  TeamLink,
  TournamentLink,
  useData,
  Pill,
} from "../lib/pageKit";

export default function MatchDetailPage() {
  const { id = "" } = useParams();
  const match = useData<any>(`/matches/${id}`);
  return (
    <Show from={match}>
      {(m) => (
        <Page
          title={m.matchName}
          intro={
            <>
              Round {m.round} of{" "}
              <TournamentLink id={m.tournamentId} name={m.tournamentName} />
            </>
          }
          actions={<StatusPill value={m.status} />}
        >
          <Panel>
            <dl className="pg-facts">
              <div>
                <dt>Game</dt>
                <dd>{m.game}</dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>{fmtTime(m.scheduledTime)}</dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>{m.venueName}</dd>
              </div>
              <div>
                <dt>Referee</dt>
                <dd>{m.refereeName}</dd>
              </div>
              <div>
                <dt>Winner</dt>
                <dd>
                  {m.winner ? <TeamLink name={m.winner} /> : "Not decided"}
                </dd>
              </div>
            </dl>
          </Panel>
          <div className="pg-grid">
            {m.lineups.map((l: any) => (
              <Panel
                key={l.team}
                title={<TeamLink name={l.team} />}
                actions={
                  m.winner ? (
                    <Pill tone={m.winner === l.team ? "ok" : "bad"}>
                      {m.winner === l.team ? "Won" : "Lost"}
                    </Pill>
                  ) : l.players.length < m.playersNeeded ? (
                    <Pill tone="warn">Lineup not full</Pill>
                  ) : undefined
                }
                desc={`${l.players.length} of ${m.playersNeeded} players in the lineup`}
              >
                {l.players.length ? (
                  <div className="pg-list">
                    {l.players.map((p: string) => (
                      <div key={p} className="pg-item">
                        <PlayerLink name={p} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="pg-empty">
                    The team leader has not chosen the lineup yet.
                  </p>
                )}
              </Panel>
            ))}
          </div>
          {m.formerPlayers.length > 0 && (
            <Panel
              title="Former players"
              desc="Played in this match but have since left the team."
            >
              <p>
                {m.formerPlayers.map((p: string, i: number) => (
                  <span key={p}>
                    {i > 0 && ", "}
                    <PlayerLink name={p} />
                  </span>
                ))}
              </p>
            </Panel>
          )}
        </Page>
      )}
    </Show>
  );
}
