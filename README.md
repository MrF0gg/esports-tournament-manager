# Esports Tournament Manager

PERN stack app (PostgreSQL, Express, React, Node) using Drizzle ORM and Refine core.

| Folder | Purpose |
|---|---|
| `frontend/` | React + Vite + Refine core |
| `backend/` | Express REST API (TypeScript) |
| `database/` | Drizzle schema, migrations, db client |

## Setup
1. `copy .env.example .env`, then set `DATABASE_URL` and `JWT_SECRET` (a long random value; the API will not start without it). `CORS_ORIGIN` is the frontend address allowed to call the API (default `http://localhost:5173`).
2. `npm install` (root, installs all workspaces).
3. `npm run db:migrate`. The migrations were rebuilt, so drop and recreate any database created from the earlier ones.
4. `npm run dev:backend` (http://localhost:4000) and `npm run dev:frontend` (http://localhost:5173).

5. `npm run db:seed` loads sample data (25 matches, 40 players, 8 teams...). Logins: `admin` / `Admin123!`, all others `Password123!`.

## Database
Schema in `database/src/schema.ts` follows the ER diagrams (27 tables; `team.alliance_status` is an addition to the schema diagram). Derived ER attributes (Number_of_Players,
Number_of_Teams, Number_of_matches, Ban_Duration) are computed in queries, not stored.
Rank is stored and follows Points through a trigger. Design rules are enforced in `database/migrations/0002_ranks_and_rules.sql`.
All stored procedures are in `database/migrations/0003_procedures.sql`; reports (views) are in `0005_report_views.sql`.

## API conventions
Every route is listed in `docs/API.md`.

- Errors are `{ "error": "message" }`: 400 invalid input, 401 not logged in, 403 not allowed, 404 not found, 409 conflicts with a rule or existing data, 429 too many wrong passwords.
- All dates and times are UTC. A time sent without an offset is read as UTC.
- Lists accept `_start`, `_end`, `_sort`, `_order`, `field=value` and `field_like=text`; the total is in the `x-total-count` header (100 rows by default, 500 at most).
- Usernames at sign-up are 3-50 letters, digits, `_`, `.` or `-`; passwords are at least 8 characters.
- Test: start the API, then `node backend/scripts/smoke-test.mjs` (changes data; reseed afterwards).

## Branching
- `main`: stable, release-ready
- `develop`: integration branch
- `feature/*`: branch from `develop`, PR back into `develop`
