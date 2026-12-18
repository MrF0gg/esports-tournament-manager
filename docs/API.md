# API reference

Base address: `http://localhost:4000`. Bodies and responses are JSON.

- **Login:** send `Authorization: Bearer <token>` with every route that is not public.
- **Errors:** `{ "error": "message" }` with 400 (bad input), 401, 403 (not allowed), 404, 409 (breaks a rule) or 429.
- **Success without data:** `{ "ok": true }`. Creating a game, venue, sponsor or referee returns 201 with the row.
- **Times:** UTC (`2027-01-31T18:00:00Z`). Dates are `YYYY-MM-DD`.
- **Lists marked "list":** accept `_start`, `_end`, `_sort`, `_order`, `column=value`, `column_like=text`; the total is in `x-total-count`.

## Authentication and profile
| Method and path | Who | Body | Returns |
|---|---|---|---|
| `POST /auth/signup` | Public | `username, email, password, role?, organizationName?` | `username, role` (201) |
| `POST /auth/login` | Public | `username` (a username or an email), `password` | `token, username, role` |
| `POST /auth/change-password` | Any | `currentPassword, newPassword` | a new `token, username, role` |
| `GET /me` | Any | | profile; players also `points, rankName, team, alliance, isTeamLeader, isAllianceLeader` |
| `PUT /me` (or `PATCH`) | Any | `username?, email?, organizationName?` | updated profile; with a new `token` when the username changed (older sessions end). Admins cannot change their username or email (403) |
| `DELETE /me` | Player | `password` | deletes the account: leaves every match not played yet (as a ban does, allowed mid-tournament) and the team; the player is kept with `status = 'deleted'` and renamed `Deleted_Account_<n>` (past results, disputes and bans follow the new name), so the old username and email are free for a new account. Usernames starting with `Deleted_Account_` are refused at sign-up and rename. Team leaders must hand over first. Returns `deleted, removedFromMatches` |

## Public reading
| Method and path | Returns |
|---|---|
| `GET /health` | `ok` |
| `GET /tournaments` (list) | `id, tournamentName, startDate, endDate, status, type, games, country, minimumRankName, sponsorName, organizerName, ...` |
| `GET /tournaments/:id` | the above with `prizes, qualifiers, qualifiesFor` |
| `GET /tournaments/:id/participants` | `name, status, placement, points, rankName` |
| `GET /tournaments/:id/bracket` | `numberOfStages, rounds[{ round, matches }]` |
| `GET /tournaments/:id/standings` | `placement, name, prize` |
| `GET /matches` (list; also `team, player, from, to`) | match rows with names, `winner, completed, status` (`upcoming`, `awaiting result`, `played`) |
| `GET /matches/:id` | match with `lineups, formerPlayers` |
| `GET /teams` (list), `/teams/:name`, `/teams/:name/history` | team, `roster`, history |
| `GET /alliances` (list), `/alliances/:name`, `/alliances/:name/history` | alliance, `teams`, history |
| `GET /players/:username` | `username, points, rankName, team, isTeamLeader, winStreak, nextWinMultiplier` |
| `GET /friendlies` (list) | friendly rows `hostTeam, guestTeam, game, scheduledTime, started, state, winner, resultStatus`; `teams_like=<team>` finds a team's |
| `GET /leaderboards/players`, `/teams`, `/alliances` (list) | `position, name, points, rankName` |
| `GET /games`, `/venues`, `/sponsors`, `/referees` (list), `/ranks` | lookup rows |

## Player
| Method and path | Body | Returns |
|---|---|---|
| `GET /player/team` | | `team` (`name, status, isLeader, leader, points, rankName`) or `null` |
| `GET /player/matches` (list) | | match rows with `inLineup` |
| `GET /player/stats` | | `points, rankName, matchesPlayed, matchesWon, winRatePct, winStreak, nextWinMultiplier` |
| `POST /player/teams` | `team` | creates a team led by the caller |
| `POST /player/join-requests` | `team` | one pending request at a time (409 until it is cancelled or decided) |
| `POST /player/team/leave` | | also cancels a pending request |
| `GET /player/invites` | | invites waiting for the player: `team, leader, rankName, points, numberOfPlayers, invitedAt` |
| `POST /player/invites/respond` | `team, accept` | accepting joins the team (replacing a pending request) and deletes all the player's invites; declining deletes that invite |

## Team leader and alliance leader
Role `player`; leadership is checked by the server.

| Method and path | Body | Returns / effect |
|---|---|---|
| `GET /leader/join-requests` | | pending players |
| `POST /leader/join-requests/decision` | `player, approve` | |
| `POST /leader/members/remove` | `player` | |
| `POST /leader/transfer` | `player` | hands over leadership |
| `POST /leader/invites` | `player` | invites an active player who is not in a team (one invite per team and player) |
| `POST /leader/invites/cancel` | `player` | withdraws an invite the team sent |
| `GET /leader/invites` | | invites the team sent that are not answered yet |
| `GET /leader/invitable-players` | | active players not in a team and not yet invited by this team |
| `POST /leader/team/disband` | | team becomes `disbanded`: every player leaves, it leaves its alliance, pending registrations are withdrawn, open friendlies cancelled and its invites deleted. Refused while in an unfinished tournament or while it leads an alliance |
| `GET /leader/matches` (list) | | match rows with `playersNeeded, lineup` |
| `POST /leader/lineups` | `matchId, players[]` | |
| `GET /leader/short-lineups` | | `matchId, matchName, scheduledTime, playersNeeded, playersAssigned` for matches lacking players (players banned now are not counted) |
| `GET /leader/roster` | | `username, points, isLeader, banned, bannedUntil`: a player banned now counts as out of the team and cannot be picked for any lineup until the ban ends |
| `GET /leader/registrations` | | team and alliance registrations with status and `drawn` (matches exist, so no withdrawal) |
| `POST /leader/registrations` | `tournamentId` | team, or the alliance for alliance tournaments |
| `DELETE /leader/registrations/:tournamentId` | | withdraws before the start, if no matches are scheduled |
| `GET /leader/disputes` | | own disputes and outcomes |
| `POST /leader/disputes` | `matchId, description` | only a match the team lost; one per team per tournament, used even if upheld (`disputesLeft` on `GET /leader/matches`). While a dispute in a tournament is pending, its next round is not drawn, Complete round is refused and later results cannot be recorded; deciding the last one draws the next round |
| `GET /leader/friendlies` | | `team, rankName, canHost, friendlies[]` with `role, opponent, canRespond, canCancel, canStart, canRecord, canConfirm` |
| `POST /leader/friendlies` | `guest, game, time` | host a friendly (Master or higher team; always online); returns the friendly |
| `POST /leader/friendlies/respond` | `friendlyId, accept` | invited team accepts or declines |
| `POST /leader/friendlies/cancel` | `friendlyId` | before it starts: the host, or either leader once accepted |
| `POST /leader/friendlies/start` | `friendlyId` | host starts an accepted friendly before its time (both lineups full) |
| `POST /leader/friendlies/result` | `friendlyId, winner` | host records the winner once started or after the start time |
| `POST /leader/friendlies/confirm` | `friendlyId, confirm` | invited team confirms, or rejects so the host records it again |
| `POST /leader/friendlies/lineup` | `friendlyId, players` | sets the team's lineup (exactly the game's team size, players of the team, none banned at its time) until the result is recorded; the invited team after accepting. Lineups are filled in with each team's best players when the friendly is hosted (host) and accepted (guest); both must be full to start it or record the result. `GET /leader/friendlies` gives `lineup, opponentLineup, playersReady, playersNeeded, canEditLineup` |
| `POST /leader/alliances` | `alliance` | creates an alliance |
| `POST /leader/alliance-requests` | `alliance` | asks to join; one pending request at a time |
| `POST /leader/alliance-teams/remove` | `team` | leave, cancel a request, or remove a team |
| `GET /leader/alliance-requests` | | teams waiting (alliance leader) |
| `POST /leader/alliance-requests/decision` | `team, approve` | alliance leader |
| `POST /leader/alliance-lead` | `team` | alliance leader hands the lead to another accepted team |
| `POST /leader/alliance/disband` | | alliance becomes `disbanded` with no leading team: every team leaves and pending registrations are withdrawn. Refused while in an unfinished tournament |
| `GET /leader/alliance-matches` | | upcoming matches with `ourTeam, otherTeams` |
| `POST /leader/alliance-matches/team` | `matchId, team` | changes which team plays |

## Organizer
| Method and path | Body or query | Returns / effect |
|---|---|---|
| `GET /organizer/tournaments` (list) | | own tournaments with `pendingRegistrations, matchesWithoutResult, pendingDisputes` |
| `POST /organizer/tournaments` | `name, startDate, endDate, stages, country, minimumRank, sponsorId, games[], prizes[{ type, amount?, description? }], hasPrerequisites?, mainTournamentId?, minPlacement?` | `tournamentId` |

**Prerequisites.** `hasPrerequisites: true` makes a tournament take participants only through qualifiers: nobody registers
directly. A qualifier names it with `mainTournamentId` and sends its top `minPlacement` places. The places all qualifiers
send cannot exceed the main tournament's 2^stages places, and a qualifier cannot send more places than it has. The main
tournament is drawn on its start date once every qualifier has distributed its prizes (with at least two participants),
or earlier with `start-tournament`. A full tournament is never drawn before its start date unless its organizer starts it.
`GET /tournaments` rows carry `places, hasPrerequisites, qualifierPlaces`.
| `PUT /organizer/tournaments/:id` | `name?, startDate?, endDate?, country?, minimumRank?, sponsorId?` | before the start only |
| `PUT /organizer/tournaments/:id/prizes` | `prizes[{ type, amount?, description? }]` | replaces the 1st-3rd place prizes; before the start only |
| `POST /organizer/start-tournament` | `tournamentId` | draws now with the approved participants (at least 2; byes for the best seeds); rejects waiting registrations |
| `POST /organizer/match-results/correct` | `matchId, winner` | swaps a recorded winner while no later round has a result; redraws later rounds |
| `DELETE /organizer/tournaments/:id` | | cancels if no match has a result |
| `GET /organizer/registrations` | | pending registrations |
| `POST /organizer/registrations/decision` | `tournamentId, participant, approve` | |
| `PUT /organizer/matches/:id` | `venueId?, refereeId?` | unplayed matches |
| `POST /organizer/match-results` | `matchId, winner` | |
| `GET /organizer/disputes` (list) | | disputes on own tournaments |
| `POST /organizer/disputes/decision` | `leader, matchId, uphold` | |
| `POST /organizer/complete-round` | `tournamentId` | `matchesCompleted`: marks the current round's matches as played now so results can be recorded; every match needs full lineups |
| `POST /organizer/standings` | `tournamentId` | |
| `POST /organizer/distribute-prizes` | `tournamentId` | |

**Brackets are automatic.** A tournament has 2^stages places. Approving the last one draws round 1 by seeding (points);
recording the last result of a round draws the next. Round 1 is on the start date and the final on the end date, from
12:00 UTC. A free venue and referee are filled in, and the organizer can change them. Upholding a dispute redraws later
rounds if none of their matches has a result. Dates cannot change once matches exist.

**Tournament status.** `upcoming` until the start date or the first played match, then `ongoing`, and `completed`
once the prizes are distributed.

**Disputes.** A result can be disputed until a match of a later round has a result or the prizes are distributed.
While a dispute on an earlier round is pending, later results cannot be recorded and prizes cannot be distributed,
so a dispute can always still be upheld.

**Registrations close by themselves.** When round 1 is drawn, registrations still pending are rejected. Once the start
date arrives, pending registrations are rejected too (the API checks at start-up and every hour), and approving one
returns 409. At that point a tournament that is not full but has two or more participants is drawn with byes for the
best seeds, and a full one is drawn as it is (approving the last place never draws a tournament
before its start date); one with fewer is marked `tooFewParticipants` in `GET /organizer/tournaments` for the organizer to cancel.

**Overlapping dates.** A team cannot register for a tournament whose dates overlap another unfinished tournament it,
or its alliance, is registered in; for an alliance tournament the same holds for the alliance and its teams.

**Team sizes.** A team needs at least as many players (leader and accepted members) as the game's team size to
register or be approved; an alliance needs a different such team for each game. `GET /leader/open-tournaments` gives
the reason `Not enough players`. When an alliance round is drawn, each game goes to a team big enough for it (games
needing the most players choose first), and an alliance leader cannot swap a team into a game it is too small for.
`GET /matches/:id` includes `playersNeeded`.

**Win streaks.** A win gives 25 points times the player's streak multiplier: x1 for the first two wins in a row,
x1.1 for the third, 0.1 more for each further win, at most x1.5 (seventh and later). A loss gives -15 and resets the
streak. Each lineup entry keeps the outcome and the points it gave (`players_in_match.won, points_change`), so a
corrected or overturned result takes back exactly that amount. Friendlies do not count.

**Loss protection.** A team (team tournaments) or alliance (alliance tournaments) that finishes in the top 4 of a
tournament with 8 or more places earns one. When prizes are distributed, a placement that would cost points uses one
up instead, but only if it really stops a loss (not at 0 points). Protection adds up. Team and alliance histories show
`pointsChange, protectionEarned, protectionUsed`; teams and alliances show `lossProtection`.

**Friendlies.** A leader of a Master-or-higher team invites any team. Both teams need enough players for the game and
must be free that hour. Friendlies are always online and give no points. The host may start an accepted friendly
before its time (it can no longer be cancelled) and record the winner right away. Tournament draws
skip hours in which a team has an accepted friendly.

## Admin
| Method and path | Body | Returns / effect |
|---|---|---|
| `POST /admin/admins` | `username, email, password` | |
| `GET /admin/users` (list) | | `username, email, role, banned, date_created` |
| `PUT /admin/users/:username` | `password` | resets the password; admins cannot change usernames or emails (403) or delete accounts |
| `GET /admin/ban-options/:username` | | `leadsTeam, leadsAlliance, candidates` (members who could lead the team, most points first) |
| `POST /admin/ban` | `username, start, end`, optional `newLeader` | `removedFromMatches, stillShort, newLeader`. A team leader hands the team to `newLeader` (default: the first candidate) for good; the player leaves every match and friendly lineup without a result (any date), and those lineups are refilled from the team's free players |
| `GET /admin/bans` (list) | | `username, startDate, endDate, adminName, state` |
| `DELETE /admin/bans/:username/:startDate` | | lifts a running or future ban |
| `GET, POST /admin/games` and `GET, PUT, PATCH, DELETE /admin/games/:id` | `game_name, team_size, category, publisher` | `:id` is the game name |
| same for `/admin/venues` | `venue_name, country, city, street` | |
| same for `/admin/sponsors` | `sponsor_name, email, industry` | |
| same for `/admin/referees` | `referee_name, email, certification_level, game` | |

## Reports (admin)
| Method and path | Returns |
|---|---|
| `GET /reports` | `name, title, type` for 8 simple and 3 complex reports |
| `GET /reports/m1-...` to `m8-...` | one summary row |
| `GET /reports/d1-team-standings` (list) | `tournament_name, placement, team_name, matches_played, matches_won` |
| `GET /reports/d2-player-performance` (list) | `username, team_name, points, rank_name, matches_played, matches_won, win_rate_pct` |
| `GET /reports/d3-tournament-overview` (list) | `organizer_name, sponsor_name, tournaments, matches, cash_prize_pool, non_cash_prizes` |

Complex reports return at most 100 rows unless `_end` asks for more (500 at most).
