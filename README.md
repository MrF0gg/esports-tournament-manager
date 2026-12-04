# Esports Tournament Manager

PERN stack app (PostgreSQL, Express, React, Node) using Drizzle ORM and Refine core.

| Folder | Purpose |
|---|---|
| `frontend/` | React + Vite + Refine core |
| `backend/` | Express REST API (TypeScript) |
| `database/` | Drizzle schema, migrations, db client |

## Setup
1. `copy .env.example .env` and set `DATABASE_URL`.
2. `npm install` (root, installs all workspaces).
3. `npm run db:migrate`. The migrations were rebuilt, so drop and recreate any database created from the earlier ones.
4. `npm run dev:backend` (http://localhost:4000) and `npm run dev:frontend` (http://localhost:5173).

5. `npm run db:seed` loads sample data (25 matches, 40 players, 8 teams...). Logins: `admin` / `Admin123!`, all others `Password123!`.

## Database
Schema in `database/src/schema.ts` follows the ER diagrams (27 tables; `team.alliance_status` is an addition to the schema diagram). Derived ER attributes (Number_of_Players,
Number_of_Teams, Number_of_matches, Ban_Duration) are computed in queries, not stored.
Rank is stored and follows Points through a trigger. Design rules are enforced in `database/migrations/0002_ranks_and_rules.sql`.
All stored procedures are in `database/migrations/0003_procedures.sql`; reports (views) are in `0005_report_views.sql`.

## Branching
- `main`: stable, release-ready
- `develop`: integration branch
- `feature/*`: branch from `develop`, PR back into `develop`
