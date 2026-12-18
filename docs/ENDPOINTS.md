# All endpoints

Every route the API serves (114 in all), grouped by who may call it. Base address: `http://localhost:4000`.
Request bodies, response fields and the rules behind each action are in [API.md](API.md).

**Access:** *Public* needs no login. Every other route needs `Authorization: Bearer <token>` from `POST /auth/login`;
a missing token returns 401 and the wrong role 403. Team and alliance leaders log in as players; the server checks
leadership. Routes marked *list* accept `_start, _end, _sort, _order, column=value, column_like=text`.

## Public (25)
| # | Method | Path | Purpose |
|---|---|---|---|
| 1 | GET | `/health` | API and database are up |
| 2 | POST | `/auth/signup` | create a player or organizer account |
| 3 | POST | `/auth/login` | get a token |
| 4 | GET | `/tournaments` | tournaments (list) |
| 5 | GET | `/tournaments/:id` | one tournament with prizes and qualifiers |
| 6 | GET | `/tournaments/:id/participants` | registered teams or alliances |
| 7 | GET | `/tournaments/:id/bracket` | rounds and matches |
| 8 | GET | `/tournaments/:id/standings` | final placements and prizes |
| 9 | GET | `/matches` | matches (list; also `team, player, from, to`) |
| 10 | GET | `/matches/:id` | one match with lineups |
| 11 | GET | `/teams` | teams (list) |
| 12 | GET | `/teams/:name` | one team with its roster |
| 13 | GET | `/teams/:name/history` | a team's tournaments |
| 14 | GET | `/alliances` | alliances (list) |
| 15 | GET | `/alliances/:name` | one alliance with its teams |
| 16 | GET | `/alliances/:name/history` | an alliance's tournaments |
| 17 | GET | `/players/:username` | a player's public profile |
| 18 | GET | `/leaderboards/players` | player leaderboard (list) |
| 19 | GET | `/leaderboards/teams` | team leaderboard (list) |
| 20 | GET | `/leaderboards/alliances` | alliance leaderboard (list) |
| 21 | GET | `/games` | games (list) |
| 22 | GET | `/venues` | venues (list) |
| 23 | GET | `/sponsors` | sponsors (list) |
| 24 | GET | `/referees` | referees with certification level (list) |
| 25 | GET | `/ranks` | ranks and the points they need |

## Any logged-in user (4)
| # | Method | Path | Purpose |
|---|---|---|---|
| 26 | POST | `/auth/change-password` | change own password; returns a new token |
| 27 | GET | `/me` | own profile |
| 28 | PUT | `/me` | edit own email or organization name |
| 29 | PATCH | `/me` | same as PUT |

## Player (6)
| # | Method | Path | Purpose |
|---|---|---|---|
| 30 | GET | `/player/team` | own team or pending request |
| 31 | GET | `/player/matches` | own team's matches (list) |
| 32 | GET | `/player/stats` | points, rank, matches played and won |
| 33 | POST | `/player/teams` | create a team and lead it |
| 34 | POST | `/player/join-requests` | ask to join a team |
| 35 | POST | `/player/team/leave` | leave the team or cancel the request |

## Team leader (12)
| # | Method | Path | Purpose |
|---|---|---|---|
| 36 | GET | `/leader/join-requests` | players asking to join |
| 37 | POST | `/leader/join-requests/decision` | accept or reject a player |
| 38 | POST | `/leader/members/remove` | remove a member |
| 39 | POST | `/leader/transfer` | hand leadership to a member |
| 40 | GET | `/leader/matches` | team's matches with lineups (list) |
| 41 | POST | `/leader/lineups` | set a match lineup |
| 42 | GET | `/leader/short-lineups` | matches still missing players |
| 43 | GET | `/leader/roster` | the team for picking lineups, with who is banned now |
| 44 | GET | `/leader/registrations` | team and alliance registrations |
| 45 | POST | `/leader/registrations` | register for a tournament (the alliance leader for alliance tournaments) |
| 46 | DELETE | `/leader/registrations/:tournamentId` | withdraw before the draw |
| 47 | GET | `/leader/disputes` | own disputes |
| 48 | POST | `/leader/disputes` | dispute a match result |

## Alliances (8)
| # | Method | Path | Who | Purpose |
|---|---|---|---|---|
| 49 | POST | `/leader/alliances` | team leader | create an alliance and lead it |
| 50 | POST | `/leader/alliance-requests` | team leader | ask to join an alliance |
| 51 | POST | `/leader/alliance-teams/remove` | team or alliance leader | leave, cancel a request, or remove a team |
| 52 | GET | `/leader/alliance-requests` | alliance leader | teams asking to join |
| 53 | POST | `/leader/alliance-requests/decision` | alliance leader | accept or reject a team |
| 54 | POST | `/leader/alliance-lead` | alliance leader | hand the lead to another team |
| 55 | GET | `/leader/alliance-matches` | alliance leader | upcoming matches and which team plays |
| 56 | POST | `/leader/alliance-matches/team` | alliance leader | change which team plays a match |

## Organizer (16)
| # | Method | Path | Purpose |
|---|---|---|---|
| 57 | GET | `/organizer/tournaments` | own tournaments with what is waiting (list) |
| 58 | POST | `/organizer/tournaments` | create a tournament |
| 59 | PUT | `/organizer/tournaments/:id` | edit before the start |
| 60 | PUT | `/organizer/tournaments/:id/prizes` | replace the prizes before the start |
| 61 | DELETE | `/organizer/tournaments/:id` | cancel while no match has a result |
| 62 | POST | `/organizer/start-tournament` | draw now with the approved participants |
| 63 | GET | `/organizer/registrations` | pending registrations |
| 64 | POST | `/organizer/registrations/decision` | approve or reject a registration |
| 65 | PUT | `/organizer/matches/:id` | change a match's venue or referee |
| 66 | POST | `/organizer/complete-round` | mark the current round as played |
| 67 | POST | `/organizer/match-results` | record a winner |
| 68 | POST | `/organizer/match-results/correct` | correct a recorded winner |
| 69 | GET | `/organizer/disputes` | disputes on own tournaments (list) |
| 70 | POST | `/organizer/disputes/decision` | uphold or reject a dispute |
| 71 | POST | `/organizer/standings` | publish the standings |
| 72 | POST | `/organizer/distribute-prizes` | distribute the prizes |

## Admin (31)
| # | Method | Path | Purpose |
|---|---|---|---|
| 73 | POST | `/admin/admins` | create an admin |
| 74 | GET | `/admin/users` | all accounts (list) |
| 75 | PUT | `/admin/users/:username` | reset an account's password |
| 76 | GET | `/admin/ban-options/:username` | the team a player leads and who could take it over if banned |
| 77 | POST | `/admin/ban` | ban a player for a period (a team leader hands the team over) |
| 78 | GET | `/admin/bans` | bans (list) |
| 79 | DELETE | `/admin/bans/:username/:start` | lift a ban |

Games, venues, sponsors and referees each have the same six routes. `:id` is the game name for games and the
number for the others.

| # | Method | Path | Purpose |
|---|---|---|---|
| 79–82 | GET | `/admin/games`, `/admin/venues`, `/admin/sponsors`, `/admin/referees` | all rows (list) |
| 83–86 | GET | `/admin/games/:id`, `/admin/venues/:id`, `/admin/sponsors/:id`, `/admin/referees/:id` | one row |
| 87–90 | POST | `/admin/games`, `/admin/venues`, `/admin/sponsors`, `/admin/referees` | add a row (201) |
| 91–94 | PUT | `/admin/games/:id`, `/admin/venues/:id`, `/admin/sponsors/:id`, `/admin/referees/:id` | edit the fields sent |
| 95–98 | PATCH | `/admin/games/:id`, `/admin/venues/:id`, `/admin/sponsors/:id`, `/admin/referees/:id` | same as PUT |
| 99–102 | DELETE | `/admin/games/:id`, `/admin/venues/:id`, `/admin/sponsors/:id`, `/admin/referees/:id` | delete if unused |

## Reports, admin only (12)
| # | Method | Path | Report |
|---|---|---|---|
| 104 | GET | `/reports` | the list of reports |
| 105 | GET | `/reports/m1-user-summary` | user accounts |
| 106 | GET | `/reports/m2-player-points-stats` | player points |
| 107 | GET | `/reports/m3-team-points-stats` | team points |
| 108 | GET | `/reports/m4-alliance-size-stats` | alliance sizes |
| 109 | GET | `/reports/m5-prize-pool-stats` | prize pool |
| 110 | GET | `/reports/m6-matches-per-tournament-stats` | matches per tournament |
| 111 | GET | `/reports/m7-referee-workload-stats` | referee workload |
| 112 | GET | `/reports/m8-dispute-summary` | disputes |
| 113 | GET | `/reports/d1-team-standings` | team standings per tournament (list) |
| 114 | GET | `/reports/d2-player-performance` | player performance (list) |
| 115 | GET | `/reports/d3-tournament-overview` | activity per organizer and sponsor (list) |
