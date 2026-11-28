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
3. `npm run db:generate` then `npm run db:migrate`.
4. `npm run dev:backend` (http://localhost:4000) and `npm run dev:frontend` (http://localhost:5173).

## Branching
- `main`: stable, release-ready
- `develop`: integration branch
- `feature/*`: branch from `develop`, PR back into `develop`
