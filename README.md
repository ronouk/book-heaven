# Book Heaven

A mobile-first, installable PWA for listening to free public-domain audiobooks —
with a persistent player, offline chapters, a personal bookshelf, and detailed
listening statistics (streaks, goals, heatmaps).

**Live demo:** [ronouk.github.io/book-heaven](https://ronouk.github.io/book-heaven)

The catalog is streamed live from the [Internet Archive](https://archive.org) /
[LibriVox](https://librivox.org) collections — no fees, no locked catalog.
Everything works as a guest on-device for browsing and listening; signing in with Google (Firebase Auth)
unlocks My Library and Statistics, whose shelves, progress, and stats sync to the backend so they follow
you across devices. Guest shelves/listening merge into the account on first sign-in.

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
- **My Library** (sign-in required) — Three shelves (Want to Read / Currently Reading / Finished) with
  search, sorting, per-book progress bars ("Chapter 4 of 7 • 45%"), resume, and
  mark-finished actions. Shelves update automatically while you listen
  (>30s listened → Currently Reading; finishing the last chapter → Finished).
- **Statistics** (sign-in required) — Current/longest streak (a day counts at ≥10 minutes listened),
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

## Configuration

Firebase web config comes from env vars (see `.env.example`): copy it to
`.env.local` for local dev, or set the same names as GitHub Actions secrets
for deploys. `VITE_BASE` optionally sets a subpath base (the deploy workflow
sets `/book-heaven/` itself). The static GitHub Pages build runs in guest
mode — account sync needs the `server/` API reachable.

## Deployment (GitHub Pages via Actions)

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds and
publishes `dist/` to GitHub Pages. One-time setup:

1. Repo **Settings → Pages → Source: GitHub Actions**.
2. Repo **Settings → Secrets and variables → Actions** — add each
   `VITE_FIREBASE_*` variable from `.env.example` as a secret.

## Credits

Audiobooks and metadata come from the Internet Archive and LibriVox (public-domain
recordings); cover images fall back to Open Library and then to generated
typographic covers. Book Heaven is a listening/reading tracker — all titles remain
free and public-domain.