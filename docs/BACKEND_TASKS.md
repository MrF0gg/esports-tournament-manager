# Backend tasks

Everything the backend (`backend/src`) needs, based on the design report, the project requirements and the code on `feature/backend`.

**Status:** `[x]` route exists (may still need the fixes in section 1) · `[ ]` to build
**Access:** *Public*, *Any* (logged in), *Player*, *Leader* (a player who leads a team), *Alliance leader*, *Organizer*, *Admin*

Tokens only carry `admin`, `organizer` or `player`. Leader and alliance-leader checks are made by the stored procedures for writes; **new read routes must check them themselves**.

## 1. Foundation and fixes to existing code (do first)

- [x] Split `routes.ts` into modules (`routes/`: auth, public, player, leader, organizer, admin, reports)
- [x] One error handler
- [x] Consistent status codes: 400 invalid input, 401, 403, 404, 409 conflict
- [x] Do not return raw database messages for unexpected errors; keep the readable ones raised by procedures and triggers
- [x] Validate every request body and path parameter (types, required fields, lengths, dates, arrays)
- [x] Refuse to start without `JWT_SECRET`
- [x] Re-check on each request that the account still exists and is not banned
- [x] Apply the 8-character password rule in `POST /admin/admins`
- [x] Limit repeated login attempts
- [x] Restrict CORS to the frontend address
- [x] Time zones: everything is UTC
- [x] Never return password hashes
- [x] List routes: pagination, sorting and filtering in the format `@refinedev/simple-rest` sends (`_start`, `_end`, `_sort`, `_order`, `x-total-count`) (`lib/list.ts`; use it for every new list route)
- [x] Return names along with IDs everywhere (the requirements forbid making users memorize IDs): done for existing routes, applies to every new one
- [x] Request logging

## 2. Authentication and profile

| | Method and path | Access | Notes |
|---|---|---|---|
| [x] | `POST /auth/signup` | Public | Player or organizer |
| [x] | `POST /auth/login` | Public | Refuses banned users |
| [x] | `POST /auth/change-password` | Any | `sp_change_password` |
| [x] | `GET /me` | Any | Role; players: team, alliance, leader flags, points, rank; organizers: organization name (banned users are refused) |
| [x] | `PUT /me` (or `PATCH`) | Any | Email; organization name for organizers |

Log out needs no route: the frontend discards the token.

## 3. Public / shared reading

No login needed. Contact emails, passwords and ban details are never returned. Lists take the paging, sorting and filtering parameters from section 1.

| | Method and path | Returns |
|---|---|---|
| [x] | `GET /health` | Server and database check |
| [x] | `GET /tournaments` | List; filters such as `status` (upcoming, ongoing, finished), `games_like`, `country`, `type` |
| [x] | `GET /tournaments/:id` | Details, type, games, organizer, sponsor, prizes, `qualifiers`, `qualifiesFor` |
| [x] | `GET /tournaments/:id/participants` | Teams or alliances with status, placement, points, rank |
| [x] | `GET /tournaments/:id/bracket` | Matches grouped by round |
| [x] | `GET /tournaments/:id/standings` | Placements and prizes (empty until calculated) |
| [x] | `GET /matches` | Filters: `from`, `to`, `date`, `tournamentId`, `team`, `player`, `status` (played, upcoming, awaiting result) |
| [x] | `GET /matches/:id` | Teams, lineups, venue, referee, game, winner |
| [x] | `GET /teams`, `GET /teams/:name` | Roster, points, rank, alliance |
| [x] | `GET /teams/:name/history` | Tournaments, placements, matches won and lost |
| [x] | `GET /alliances`, `GET /alliances/:name` | Teams, leader, points, rank |
| [x] | `GET /alliances/:name/history` | Tournaments and placements |
| [x] | `GET /players/:username` | Points, rank, team |
| [x] | `GET /leaderboards/players` | `teams` | `alliances` | Rankings by points |
| [x] | `GET /games`, `/venues`, `/sponsors`, `/referees`, `/ranks` | Lookup lists for dropdowns |

## 4. Player (team member)

| | Method and path | Procedure / source |
|---|---|---|
| [x] | `POST /player/teams` | `sp_create_team` |
| [x] | `POST /player/join-requests` | `sp_request_join_team` |
| [x] | `POST /player/team/leave` | `sp_leave_team` (also withdraws a pending request) |
| [ ] | `GET /player/stats` | `rpt_d2_player_performance`, own row (no row until a match is finished) |
| [ ] | `GET /player/matches` | Own schedule and results |
| [ ] | `GET /player/team` | Own team, or pending request |

The design report says members "accept captain invites". There is **no invitation** in the database, only join requests (see section 10).

## 5. Team leader

| | Method and path | Procedure / source |
|---|---|---|
| [ ] | `GET /leader/join-requests` | Pending members of own team |
| [x] | `POST /leader/join-requests/decision` | `sp_decide_join_request` |
| [x] | `POST /leader/members/remove` | `sp_remove_member` |
| [x] | `POST /leader/transfer` | `sp_transfer_leadership` (the old token's user stays "player") |
| [x] | `POST /leader/registrations` | `sp_register_tournament` |
| [ ] | `GET /leader/registrations` | Own registrations and their status |
| [ ] | `DELETE /leader/registrations/:tournamentId` | Withdraw a pending registration (**no procedure yet**) |
| [x] | `POST /leader/lineups` | `sp_set_lineup` |
| [x] | `GET /leader/short-lineups` | `vw_short_lineups` (ban replacement alert) |
| [x] | `POST /leader/disputes` | `sp_file_dispute` |
| [ ] | `GET /leader/disputes` | Own disputes and outcomes |
| [x] | `POST /leader/alliances` | `sp_create_alliance` |
| [x] | `POST /leader/alliance-requests` | `sp_request_join_alliance` |
| [x] | `POST /leader/alliance-teams/remove` | `sp_remove_from_alliance` (leave, or cancel a request) |

## 6. Alliance leader

| | Method and path | Procedure / source |
|---|---|---|
| [ ] | `GET /leader/alliance-requests` | Teams waiting to join |
| [x] | `POST /leader/alliance-requests/decision` | `sp_decide_alliance_request` |
| [x] | `POST /leader/alliance-teams/remove` | Same route as in section 5 |
| [x] | `POST /leader/registrations` | Registers the alliance for alliance tournaments |
| [ ] | `GET /leader/alliance-matches` | Upcoming alliance matches and which team plays each |
| [x] | `POST /leader/alliance-matches/team` | `sp_choose_alliance_team` |

## 7. Organizer

| | Method and path | Procedure / source |
|---|---|---|
| [x] | `POST /organizer/tournaments` | `sp_create_tournament` |
| [ ] | `GET /organizer/tournaments` | Own tournaments with their state |
| [ ] | `PUT /organizer/tournaments/:id` | Edit name, dates, venue country, minimum rank, sponsor |
| [ ] | `DELETE /organizer/tournaments/:id` | Cancel before any match is played |
| [ ] | `GET /organizer/registrations` | Pending registrations for own tournaments |
| [x] | `POST /organizer/registrations/decision` | `sp_decide_registration` |
| [x] | `POST /organizer/brackets` | `sp_generate_bracket`, one call per round |
| [x] | `POST /organizer/matches` | `sp_schedule_match` (do not mix with generated brackets) |
| [ ] | `PUT /organizer/matches/:id` | Change time, venue or referee |
| [ ] | `DELETE /organizer/matches/:id` | Remove an unplayed match |
| [ ] | `GET /organizer/available-referees?game&time` | Free referees with certification level |
| [ ] | `GET /organizer/available-venues?country&time` | Free venues |
| [x] | `POST /organizer/match-results` | `sp_record_match_result` |
| [ ] | `GET /organizer/disputes` | Disputes on own tournaments |
| [x] | `POST /organizer/disputes/decision` | `sp_resolve_dispute` |
| [x] | `POST /organizer/standings` | `sp_calculate_standings` |
| [x] | `POST /organizer/distribute-prizes` | `sp_distribute_prizes` |

Sponsor assignment happens at tournament creation; referee assignment at match creation or editing.

## 8. Admin

| | Method and path | Notes |
|---|---|---|
| [x] | `POST /admin/admins` | `sp_create_admin` |
| [x] | `GET /admin/users` | Search, filters and pagination |
| [x] | `PUT /admin/users/:username` | Email, password |
| [x] | `DELETE /admin/users/:username` | Refused when the account has history |
| [x] | `POST /admin/ban` | `sp_ban_user` (players only) |
| [ ] | `GET /admin/bans` | Current and past bans |
| [ ] | `DELETE /admin/bans/:username/:start` | Lift or shorten a ban, and refresh the `banned` flag |
| [x] | `GET/POST/PUT/DELETE /admin/games` | |
| [x] | `GET/POST/PUT/DELETE /admin/venues` | |
| [x] | `GET/POST/PUT/DELETE /admin/sponsors` | |
| [ ] | `GET/POST/PUT/DELETE /admin/referees` | **Nothing can create referees today**, and all data entry must go through the app |

## 9. Reports (Admin)

| | Method and path | Notes |
|---|---|---|
| [x] | `GET /reports` | Should also return a readable title and type (simple / complex) |
| [x] | `GET /reports/m1-…` to `m8-…` | 8 simple (managerial) |
| [x] | `GET /reports/d1-…` to `d3-…` | 3 complex (detailed) |
| [ ] | Optional filters on `d1`–`d3` | Tournament, team, organizer, sorting |

## 10. Decisions needed before building

1. **Invitations:** the report says leaders invite players. Add invitations (database change), or keep join requests only?
2. **Tournament roster:** the report says leaders choose a roster per tournament; the database only has a lineup per match. Is that enough?
3. **Referees:** managed by admins (assumed above) or by organizers?
4. **Disbanding:** can a team or alliance be deleted?
5. **Reports:** admin only, or may organizers see reports about their own tournaments?
6. **Organizer sign-up:** open to anyone (current), or approved by an admin?

## 11. Testing and delivery

- [x] `backend/scripts/smoke-test.mjs` covers auth and procedure routes (it changes data; reseed afterwards)
- [ ] Add checks for every new route, including wrong-role and wrong-owner cases
- [ ] Document request and response bodies (OpenAPI or a README table)
- [x] Update `.env.example` and the README

## Suggested order

1. Section 1 (done)
2. `GET /me` and the lookup lists (done)
3. Tournament, match, team and alliance reading (done)
4. The "pending items" lists for leaders and organizers
5. Referee management, ban management, editing and cancelling
6. Report titles and filters, documentation, tests
