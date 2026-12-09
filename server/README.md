# Book Heaven API

Express + Prisma backend. SQLite for local dev (`server/prisma/dev.db`); the schema is
Postgres-ready — to switch, change `provider` to `"postgresql"` in `prisma/schema.prisma`
and set a Postgres `DATABASE_URL`. Shelf status is a plain string because Prisma's SQLite
connector has no enum support.

## Run locally

```bash
# from project root, terminal 1 (API)
npm run server:dev          # http://localhost:4000 (node --watch, hot reload)

# terminal 2 (frontend, proxies /api -> :4000)
npm run dev                 # http://localhost:5173
```

First-time setup: `cp server/.env.example server/.env`, then
`npm --prefix server run db:push` (already done for the bundled dev.db).

## Authentication (Firebase Auth)

Sign-in happens in the browser with the Firebase JS SDK (`src/lib/firebaseConfig.ts`
holds the web app config; Google provider must be enabled under Firebase Console →
Authentication → Sign-in method). The frontend sends the Firebase ID token as a
`Bearer` header; this API verifies it against Google's public certificates — no
service-account key or OAuth client secret needed. The only server setting is
`FIREBASE_PROJECT_ID` in `server/.env` (must match the frontend project's `projectId`).

## Endpoints

- `GET /api/health` — `{ ok, firebaseConfigured, signedIn }`
- `GET /api/auth/me`, `PATCH /api/auth/preferences` (Bearer Firebase ID token required for the latter)
- `GET /api/catalog/search`, `GET /api/catalog/book/:identifier` — Internet Archive proxy
- `GET /api/library`, `POST /api/library/status`, `POST /api/library/progress`, `POST /api/library/merge` (guest merge; newer `updatedAt` wins, logs use max so re-merges are idempotent)
- `POST /api/stats/heartbeat` — `{ seconds, dateKey }`, capped at 60s per call
- `GET /api/stats/summary` — streak (≥10 min/day), totals, books by year, monthly minutes, 365-day heatmap, top genres/authors

All `/api/library` and `/api/stats` routes require a valid Bearer Firebase ID token.
