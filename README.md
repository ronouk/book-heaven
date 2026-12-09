# Book Heaven

A mobile-first, installable PWA for listening to free public-domain audiobooks —
with a persistent player, offline chapters, a personal bookshelf, and detailed
listening statistics (streaks, goals, heatmaps).

**Live demo:** [ronouk.github.io/book-heaven](https://ronouk.github.io/book-heaven)

The catalog is streamed live from the [Internet Archive](https://archive.org) /
[LibriVox](https://librivox.org) collections — no fees, no locked catalog.
Everything works as a guest on-device; signing in with Google (Firebase Auth)
syncs your shelf, progress, and stats to the backend so they follow you across devices.

## Features

- **Catalog** — Home carousels (Trending Classics, New LibriVox Releases), genre
  chips, full-text search, browse filters (source, language, genre, sort) with
  infinite scroll, and book detail pages with chapter lists and narrator credits.
- **Player** — Persistent mini-player + full player sheet that survives navigation:
  seek, playback speed (0.75×–2.5×), volume, sleep timer (minutes or end of chapter),
  next/previous chapter, auto-advance, Media Session controls (lock screen / notification),
  and Wake Lock while the player is open.
- **Offline listening** — Download individual chapters or a whole book into
  IndexedDB; playback prefers the offline copy and falls back to streaming.
  PWA app-shell, search/metadata, and covers are cached by a service worker.
- **My Library** — Three shelves (Want to Read / Currently Reading / Finished) with
  search, sorting, per-book progress bars ("Chapter 4 of 7 • 45%"), resume, and
  mark-finished actions. Shelves update automatically while you listen
  (>30s listened → Currently Reading; finishing the last chapter → Finished).
- **Statistics** — Current/longest streak (a day counts at ≥10 minutes listened),
  total listening time, 30-day average pace, daily + yearly goals with progress,
  books finished by year, minutes per month, a 365-day listening heatmap,
  and top genres/authors. A streak pill + Continue Listening card also appear on Home.
- **Accounts & sync** — Google sign-in via Firebase Auth. Guest data merges into
  your account on first sign-in (newer timestamps win; listening logs merge by
  daily maximum so re-merges never double-count). The backend verifies Firebase
  ID tokens against Google's public certificates — no service-account key needed.
- **Design** — Light/dark themes (system-aware, toggle in header), Inter for UI and
  Fraunces for book titles, mobile-first layout with bottom navigation on small screens.

## Pages

| Route | Page |
|---|---|
| `/` | Home — hero, genre nav, carousels, streak/continue strip |
| `/browse` | Browse — search + filters + infinite scroll |
| `/book/:identifier` | Book detail — chapters, shelf picker, play & offline downloads |
| `/library` | My Library — shelves with progress |
| `/stats` | Statistics — streaks, KPIs, charts, goal settings |

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 19, Vite 8, TypeScript, React Router v7 |
| Styling | Tailwind CSS v4 (CSS-variable theme tokens), Lucide icons |
| PWA | `vite-plugin-pwa` (Workbox `generateSW`), manifest + generated icons (`sharp`) |
| Offline audio | IndexedDB via `idb` |
| Auth | Firebase Auth (JS SDK, Google popup sign-in) |
| Backend | Node 22 (ESM), Express 5, Prisma 6 |
| Database | SQLite for local dev (`server/prisma/dev.db`); schema is Postgres-ready |
| Catalog APIs | Internet Archive `advancedsearch` / `metadata` / download endpoints |

## Getting started

### Prerequisites

- Node.js 22+ and npm

### Frontend only (guest mode — no backend required)

```bash
npm install
npm run dev        # http://localhost:5173 (https:// if local SSL certs exist)
```

Browsing, playback, offline downloads, library, and stats all work locally
in guest mode with zero configuration.

### Full stack (accounts + cross-device sync)

Terminal 1 — API (port 4000, hot reload):

```bash
npm run server:dev
```

Terminal 2 — frontend (Vite proxies `/api` → `:4000`):

```bash
npm run dev
```

First-time database setup (only after changing `server/prisma/schema.prisma`):

```bash
npm run server:db  # prisma db push (creates/updates server/prisma/dev.db)
```

### Firebase setup (for sign-in)

1. In the [Firebase Console](https://console.firebase.google.com), open the
   **Book Heaven** project → Project settings → *Your apps* → Web app → copy the
   SDK config values into [`src/lib/firebaseConfig.ts`](src/lib/firebaseConfig.ts)
   (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
2. Authentication → Sign-in method → **Google → Enable**. `localhost` is an
   authorized domain by default.
3. Set `FIREBASE_PROJECT_ID` in `server/.env` to the same `projectId` (see
   [`server/.env.example`](server/.env.example)) and restart the API.

These web config values are identifiers, not secrets — Firebase protects access
with Auth rules and authorized domains. Never commit service-account keys.

## Configuration

| File | Setting | Purpose |
|---|---|---|
| `src/lib/firebaseConfig.ts` | `apiKey`, `authDomain`, `projectId`, `appId`, … | Firebase web app config (frontend) |
| `server/.env` | `DATABASE_URL` | Prisma datasource (`file:./dev.db` for SQLite) |
| `server/.env` | `PORT` | API port (default `4000`) |
| `server/.env` | `FIREBASE_PROJECT_ID` | Verifies Firebase ID tokens (`aud` claim) |

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Typecheck + production build (incl. PWA generation) |
| `npm run preview` | Preview the production build (proxies `/api` → `:4000`) |
| `npm run lint` | Run Oxlint |
| `npm run icons` | Regenerate PWA icons from `public/logo.svg` |
| `npm run server:dev` | Run the API with hot reload (`node --watch`) |
| `npm run server:db` | Push the Prisma schema to the database |

## Project structure

```
├── public/                 # logo.svg, favicon, PWA icons
├── scripts/                # generate-icons.mjs (sharp)
├── server/                 # Express + Prisma API (see server/README.md)
│   ├── prisma/schema.prisma
│   └── src/
│       ├── auth.js         # Firebase ID-token verification (Google certs)
│       ├── config.js
│       ├── routes/         # auth, catalog, library, stats
│       └── index.js
└── src/
    ├── components/         # Header, Footer, BookCard, player/, …
    ├── hooks/              # useTheme, usePwaInstall
    ├── lib/                # archive.ts (IA API), auth.ts (Firebase),
    │                       # firebase.ts, firebaseConfig.ts, listening.ts,
    │                       # localShelves.ts, offlineAudio.ts, stats.ts
    ├── pages/              # Home, Browse, BookDetail, Library, Stats
    ├── player/             # PlayerContext (persistent audio engine)
    ├── index.css           # theme tokens (light/dark)
    └── main.tsx            # app entry + service-worker registration
```

## API endpoints

| Endpoint | Description |
|---|---|
| `GET /api/health` | `{ ok, firebaseConfigured, signedIn }` |
| `GET /api/auth/me` | Current user profile + goal preferences (Bearer token optional) |
| `PATCH /api/auth/preferences` | Update daily/yearly goals (auth required) |
| `GET /api/catalog/search` | Internet Archive search proxy |
| `GET /api/catalog/book/:identifier` | Book metadata proxy |
| `GET /api/library` | The signed-in user's books (auth required) |
| `POST /api/library/status` | Set shelf status / remove book (auth required) |
| `POST /api/library/progress` | Save playback progress (auth required) |
| `POST /api/library/merge` | Merge guest library + logs into the account (auth required) |
| `POST /api/stats/heartbeat` | Accumulate listening seconds, capped at 60s/call (auth required) |
| `GET /api/stats/summary` | Streaks, totals, books by year, monthly minutes, heatmap, top lists (auth required) |

Full backend details: [`server/README.md`](server/README.md).

## How data works

The app is **local-first**: shelves, progress, listening logs, and goals live in
`localStorage` (offline audio blobs in IndexedDB) and work with no account and no
network. When signed in, changes sync to the API; on sign-in, guest data is merged
once per device (see above) and the merged server state replaces local copies.
Playback progress flushes every 15s while playing (and on pause/chapter change/close),
with per-chapter "watched" watermarks driving library percentages and stats.

## PWA & offline behavior

- Installable from the browser ("Install app" button / browser prompt).
- Runtime caching: Archive.org search/metadata/download `NetworkFirst` (24h),
  Open Library covers `CacheFirst` (30d); the app shell is precached.
- Chapters downloaded for offline playback are stored per identifier + chapter
  index in IndexedDB (`book-heaven-audio`).

## Deployment

- **Live demo:** [ronouk.github.io/book-heaven](https://ronouk.github.io/book-heaven)
  (GitHub Pages — static frontend, so it runs in guest mode; account sync needs
  the API server reachable, e.g. when self-hosting the full stack).
- For subpath deployments such as GitHub Pages project sites, build with
  `base: '/book-heaven/'` in `vite.config.ts` and set the router basename accordingly.
- Production API: `npm --prefix server start` serves the API and, if `dist/`
  exists, the built frontend with SPA fallback on the same port. To move to
  Postgres, change the Prisma `provider` to `"postgresql"` and set a Postgres
  `DATABASE_URL`.

## Credits

Audiobooks and metadata come from the Internet Archive and LibriVox (public-domain
recordings); cover images fall back to Open Library and then to generated
typographic covers. Book Heaven is a listening/reading tracker — all titles remain
free and public-domain.
