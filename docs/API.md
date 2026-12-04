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
| `POST /auth/login` | Public | `username, password` | `token, username, role` |
| `POST /auth/change-password` | Any | `currentPassword, newPassword` | a new `token, username, role` |
| `GET /me` | Any | | profile; players also `points, rankName, team, alliance, isTeamLeader, isAllianceLeader` |
| `PUT /me` (or `PATCH`) | Any | `email?, organizationName?` | updated profile |

## Public reading
| Method and path | Returns |
|---|---|
| `GET /health` | `ok` |
| `GET /tournaments` (list) | `id, tournamentName, startDate, endDate, status, type, games, country, minimumRankName, sponsorName, organizerName, ...` |
| `GET /tournaments/:id` | the above with `prizes, qualifiers, qualifiesFor` |
| `GET /tournaments/:id/participants` | `name, status, placement, points, rankName` |
| `GET /tournaments/:id/bracket` | `numberOfStages, rounds[{ round, matches }]` |
| `GET /tournaments/:id/standings` | `placement, name, prize` |
| `GET /matches` (list; also `team, player, from, to`) | match rows with names, `winner, status` |
| `GET /matches/:id` | match with `lineups, formerPlayers` |
| `GET /teams` (list), `/teams/:name`, `/teams/:name/history` | team, `roster`, history |
| `GET /alliances` (list), `/alliances/:name`, `/alliances/:name/history` | alliance, `teams`, history |
| `GET /players/:username` | `username, points, rankName, team, isTeamLeader` |
| `GET /leaderboards/players`, `/teams`, `/alliances` (list) | `position, name, points, rankName` |
| `GET /games`, `/venues`, `/sponsors`, `/referees` (list), `/ranks` | lookup rows |

## Player
| Method and path | Body | Returns |
|---|---|---|
| `GET /player/team` | | `team` (`name, status, isLeader, leader, points, rankName`) or `null` |
| `GET /player/matches` (list) | | match rows with `inLineup` |
| `GET /player/stats` | | `points, rankName, matchesPlayed, matchesWon, winRatePct` |
| `POST /player/teams` | `team` | creates a team led by the caller |
| `POST /player/join-requests` | `team` | |
| `POST /player/team/leave` | | also cancels a pending request |

## Team leader and alliance leader
Role `player`; leadership is checked by the server.

| Method and path | Body | Returns / effect |
|---|---|---|
| `GET /leader/join-requests` | | pending players |
| `POST /leader/join-requests/decision` | `player, approve` | |
| `POST /leader/members/remove` | `player` | |
| `POST /leader/transfer` | `player` | hands over leadership |
| `GET /leader/matches` (list) | | match rows with `playersNeeded, lineup` |
| `POST /leader/lineups` | `matchId, players[]` | |
| `GET /leader/short-lineups` | | `matchId, matchName, scheduledTime, playersNeeded, playersAssigned` for matches lacking players |
| `GET /leader/registrations` | | team and alliance registrations with status |
| `POST /leader/registrations` | `tournamentId` | team, or the alliance for alliance tournaments |
| `DELETE /leader/registrations/:tournamentId` | | withdraws before the start, if no matches are scheduled |
| `GET /leader/disputes` | | own disputes and outcomes |
| `POST /leader/disputes` | `matchId, description` | |
| `POST /leader/alliances` | `alliance` | creates an alliance |
| `POST /leader/alliance-requests` | `alliance` | asks to join |
| `POST /leader/alliance-teams/remove` | `team` | leave, cancel a request, or remove a team |
| `GET /leader/alliance-requests` | | teams waiting (alliance leader) |
| `POST /leader/alliance-requests/decision` | `team, approve` | alliance leader |
| `POST /leader/alliance-lead` | `team` | alliance leader hands the lead to another accepted team |
| `GET /leader/alliance-matches` | | upcoming matches with `ourTeam, otherTeams` |
| `POST /leader/alliance-matches/team` | `matchId, team` | changes which team plays |

## Organizer
| Method and path | Body or query | Returns / effect |
|---|---|---|
| `GET /organizer/tournaments` (list) | | own tournaments with `pendingRegistrations, matchesWithoutResult, pendingDisputes` |
| `POST /organizer/tournaments` | `name, startDate, endDate, stages, country, minimumRank, sponsorId, games[], prizes[{ type, amount?, description? }], mainTournamentId?, minPlacement?` | `tournamentId` |
| `PUT /organizer/tournaments/:id` | `name?, startDate?, endDate?, country?, minimumRank?, sponsorId?` | before the start only |
| `DELETE /organizer/tournaments/:id` | | cancels if no match has a result |
| `GET /organizer/registrations` | | pending registrations |
| `POST /organizer/registrations/decision` | `tournamentId, participant, approve` | |
| `POST /organizer/brackets` | `tournamentId, start` | `matchesCreated`, one round per call |
| `POST /organizer/matches` | `tournamentId, name, time, round, venueId, refereeId, game, team1, team2` | `matchId` |
| `PUT /organizer/matches/:id` | `time?, venueId?, refereeId?` | unplayed matches |
| `DELETE /organizer/matches/:id` | | unplayed match of the latest round |
| `GET /organizer/available-referees` | `?game&time` | `id, name, certificationLevel` |
| `GET /organizer/available-venues` | `?country&time` | `id, name, country, city` |
| `POST /organizer/match-results` | `matchId, winner` | |
| `GET /organizer/disputes` (list) | | disputes on own tournaments |
| `POST /organizer/disputes/decision` | `leader, matchId, uphold` | |
| `POST /organizer/standings` | `tournamentId` | |
| `POST /organizer/distribute-prizes` | `tournamentId` | |

## Admin
| Method and path | Body | Returns / effect |
|---|---|---|
| `POST /admin/admins` | `username, email, password` | |
| `GET /admin/users` (list) | | `username, email, role, banned, date_created` |
| `PUT /admin/users/:username` | `email?, password?` | |
| `DELETE /admin/users/:username` | | refused if the account has history |
| `POST /admin/ban` | `username, start, end` | `removedFromMatches` |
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
