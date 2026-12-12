# Book Heaven — Session Handoff

Last updated: 2026-12-12. Branch: `main`. HEAD: `e6ccdb4 animation fix`.
**Uncommitted right now:** the cover-speed batch (17 modified files + untracked `public/covers/`, 120 files) — needs the user's commit + push (see §11).

---

## 1. Project identity

- **Book Heaven** — mobile-first, installable PWA audiobook & reading tracker.
- Sources: free public-domain audiobooks from **Internet Archive** (LibriVox / Project Gutenberg / general audio streams) and **Open Library** (covers only).
- Live frontend: `https://ronouk.github.io/book-heaven/` (GitHub Pages, base `/book-heaven/`).
- Live backend API: `https://bookheaven-server.innoviaedge.com` (user's VPS; only `/api/*`).
- Logo: open book with orbiting ring, recreated as [public/logo.svg](public/logo.svg) / `favicon.svg`, Berks-green everywhere.

## 2. Locked decisions (do not relitigate without asking)

| Decision | Choice |
|---|---|
| Scope order | Frontend MVP first, backend second |
| Database | SQLite in dev → Postgres later (Prisma provider switch only) |
| Auth | Google OAuth via Firebase; backend verifies ID tokens against Google certs (no service account) |
| Frontend deploy | GitHub Pages via GitHub Actions on push to `main` |
| Backend deploy | VPS (Plesk + AlmaLinux EL8 + PM2); canonical command `sudo bash /opt/bookheaven/server/deploy/deploy.sh` — **only when `server/**` changes** |
| Catalogue data | **No local catalogue copy.** Everything live from IA/OL except the bundled daily snapshots (§5) |
| Secrets | Build-time only: 7 `VITE_FIREBASE_*` GitHub **secrets**; `VITE_API_BASE_URL` is a repo **Variable** = `https://bookheaven-server.innoviaedge.com` |

## 3. Stack

- **Frontend:** React 19 + Vite 8 + TypeScript, React Router v7, Tailwind CSS v4 (`@tailwindcss/vite`, `@theme inline` CSS-var mapping), Lucide icons, `idb`, `vite-plugin-pwa` v2 (Workbox generateSW, `autoUpdate`). Deps: firebase ^13.4, idb ^8, lucide-react ^1.89, react-router-dom ^7.18. DevDeps incl. sharp (icons + cover generation), oxlint, typescript ~7.
- **Backend:** Node 22 ESM, Express 5, Prisma **6.19.3 pinned** (not v7), SQLite via `DATABASE_URL`, `jsonwebtoken`, hand-rolled CORS/security-headers/rate-limiters.
- **CI:** `.github/workflows/deploy.yml` (push→Pages; copies `dist/index.html`→`dist/404.html`; node 22; the seven Firebase secrets + API-base variable are build-time — changing them requires a workflow re-run) and `.github/workflows/refresh-data.yml` (daily cron `17 4 * * *` UTC + dispatch; runs `npm ci && npm run generate-data`, commits `src/data` + `public/covers`, then explicitly dispatches the deploy workflow because `GITHUB_TOKEN` pushes do not trigger other workflows).

## 4. Architecture map

### Frontend (`src/`)

- [main.tsx](src/main.tsx) — SW registration (`immediate`), pointer-click blur for glow buttons (**must skip `aria-haspopup` elements** or menus close in the click that opens them).
- [App.tsx](src/App.tsx) — lazy routes (About/Browse/BookDetail/Library/Stats); `PlayerProvider > AuthSync > BrowserRouter` (basename from `BASE_URL`); `AuthGate` wraps Library/Stats.
- [components/AppShell.tsx](src/components/AppShell.tsx) — `<main class="mx-auto max-w-7xl px-4 pt-6 pb-16 md:pb-12">`.
- Pages: [HomePage](src/pages/HomePage.tsx), [BrowsePage](src/pages/BrowsePage.tsx), [BookDetailPage](src/pages/BookDetailPage.tsx), [LibraryPage](src/pages/LibraryPage.tsx), [StatsPage](src/pages/StatsPage.tsx), [AboutPage](src/pages/AboutPage.tsx).
- Player: [player/PlayerContext.tsx](src/player/PlayerContext.tsx) (single persistent `<audio preload="none">`), [MiniPlayer.tsx](src/components/player/MiniPlayer.tsx), [PlayerSheet.tsx](src/components/player/PlayerSheet.tsx), [SeekBar.tsx](src/components/player/SeekBar.tsx).
- Key libs: [lib/archive.ts](src/lib/archive.ts) (catalogue, covers, snapshots, `localCoverUrl`), [lib/prefetch.ts](src/lib/prefetch.ts), [lib/auth.ts](src/lib/auth.ts), [lib/firebase.ts](src/lib/firebase.ts), [lib/localShelves.ts](src/lib/localShelves.ts), [lib/listening.ts](src/lib/listening.ts), [lib/offlineAudio.ts](src/lib/offlineAudio.ts), [lib/stats.ts](src/lib/stats.ts).

### Backend (`server/`)

- Routes mounted: `/api/auth`, `/api/library`, `/api/stats`, `/api/health` → `{ok, firebaseConfigured, signedIn}`. `optionalAuth` never rejects; `parseBookMeta` whitelists fields (client `language` is silently dropped server-side — known).
- Hardening (deployed, live-verification still pending — §11): `trust proxy loopback`; security headers (nosniff/DENY/no-referrer/HSTS everywhere; CSP `default-src 'none'` + `Cache-Control: no-store` on `/api`); per-IP rate limits (600/min reads, 180/min writes, 429 + `Retry-After`); `express.json({limit:'1mb'})`.
- VPS layout: code `/opt/bookheaven`, SQLite `/var/lib/bookheaven/prod.db`, logs `/var/log/bookheaven/`, PM2 app `bookheaven-server` running as user `bookheaven` on `127.0.0.1:4000` (Plesk Nginx proxies `/api/`). [deploy.sh](server/deploy/deploy.sh) self-pulls into `APP_DIR=/opt/bookheaven` (cwd-independent, `npm ci`, `prisma generate && db push`, `pm2 startOrReload`). The `~/book-heaven` clone is bootstrap-only. If a push changes `deploy.sh` itself, run it twice.
- **Deploy rule:** frontend-only changes → commit/push to GitHub only. Run the VPS deploy **only** when `server/**` changes.

### Data layer essentials

- **Catalogue:** IA `advancedsearch` partitioned into disjoint streams (librivoxaudio / gutenberg−librivox / audio_bookspoetry−both) + capped OL-rescue stream. Quality gates: author + subject required, runtime ≥600s (search-index runtime, else metadata total). `sourceLabel()` from `collections`. Pages cached per session (LRU 16), quiet-gate (300ms) prevents search contention, `fetchRawPage` timeout 20s. `CATALOGUE_PAGE_SIZE = 30` is the single source for Browse rows, homepage counts, and prefetch warming so cache matches display. Runtime sorts use a cached 200-row pool per filter set (`prefetchSorts` warms them; warmed switches measured 53–104ms vs 4–5s cold). Global Newest/A–Z ordering via `publishedAt` on summaries + `bySort` queue merge (benchmarked ≤0.040ms/sort).
- **Dynamic languages/categories:** probes require ≥100 usable books (bundled fallback `[en,fr,de,es,ru,vi,nl,it,pt]`; 8 categories). Category display labels map to **real IA subjects** (Mystery = Thriller/Detective/Mystery/Crime fiction; Sci-Fi = Science fiction/Fantasy/Fantasy fiction) — invented labels returned zero books historically.
- **Shelves:** localStorage `book-heaven:shelves:v1` is a **MAP keyed by identifier** (`Record<string, StoredBook>`), not an array — this format bug bit once during testing. `SHELF_LABELS = {WANT_TO_READ, CURRENTLY_READING, FINISHED_READING}`. Hooks refresh on custom `book-heaven-shelves-changed` event + cross-tab `storage` event (direct same-tab `setItem` does not refresh mounted hooks).
- **Progress/stats:** `book-heaven:progress:v1`, `book-heaven:logs:v1` ([listening.ts](src/lib/listening.ts)); goals `book-heaven:goals:v1` default `{dailyMinutes:15, yearlyBooks:12}` ([stats.ts](src/lib/stats.ts)); goal option sets: yearly **[3,6,12,24,52]**, daily **[15,30,45,60,120]**.
- **Removing a book from the library wipes its progress/stats** (local `deleteProgress` + server row delete) — confirmations at both removal sites say so explicitly.
- **Offline audio:** IndexedDB `book-heaven-audio` v1 (`chapter-audio` blobs + `chapter-index`), download metadata in localStorage `book-heaven:download-meta:v1`, `OFFLINE_CHANGED_EVENT`. Downloads tab in My Library joins offline summaries ← shelf ← recorded meta ← humanized-identifier fallback.
- **Playback:** IDB-first offline blobs, sleep timer, Media Session, Wake Lock. Auto-shelf: >30s → CURRENTLY_READING; ≥95% of last chapter → FINISHED. `stop()` flushes progress and may re-shelf — removal must `stop()` **first**, then delete shelf+progress. Streaming src: `` `https://archive.org/download/${identifier}/${encodeURIComponent(fileName)}` `` (no SW rule — network direct).

### Auth & sync

- Firebase Google popup ([auth.ts](src/lib/auth.ts)); `API_BASE_URL` from `VITE_API_BASE_URL` (empty = same-origin `/api`, dev proxy). Sync helpers check `firebaseAuth?.currentUser` synchronously and return bool (documented silent-swallow exception, also: prefetch best-effort, probe per-candidate catch, BotD hide-on-empty-pool, generator keeps previous snapshot on per-file failure).
- **Firebase is statically bundled** in the main chunk (536.6 KB raw / 159.9 KB gzip; >500KB warning). Lazy-loading it was analyzed (~40–55 KB gzip saving for guests) but **deferred** — session detection on load + popup user-activation make it risky; treat as a separate deliberate task (§12).
- [AuthGate.tsx](src/components/AuthGate.tsx): signed-out Library/Stats render placeholder + `SignInDialog` (children NOT mounted). "Maybe later" must return to the page you came from — discriminated by `location.key !== 'default'`. Gate line is `if (!user) {` (line ~164; temporarily bypassed with `&& !import.meta.env.DEV` for signed-out screenshots, always reverted exactly).
- Sign-in dialog copy (user-approved wording): "…your reading history" / "You can keep listening as a guest, but signing in will merge your reading habit statistics across devices."

## 5. First-paint system (snapshots) — the core speed architecture

[scripts/generate-static-data.mjs](scripts/generate-static-data.mjs) (`npm run generate-data`) regenerates daily in CI and commits:

| Artifact | Contents | Powers |
|---|---|---|
| `src/data/top-downloaded.json` | 100 most-downloaded usable books, unattributed authors excluded (`isUnattributedAuthor`) | Book of the Day (djb2 of **local** date → same book per local day, rolls at local midnight) |
| `src/data/home-trending.json` | 30 books | Homepage Trending grid |
| `src/data/home-librivox-newest.json` | 30 books | Homepage LibriVox grid |
| `src/data/languages.json` | 9 language codes | Language filter |
| `src/data/categories.json` | 8 category ids | Category chips/dropdown |
| `public/covers/<id>.jpg` | **New (uncommitted batch):** 120 covers, ~1.0 MB total | Instant first-paint covers (§8) |

Rules: per-file failure keeps the previous snapshot (min guards: top ≥50, home grids ≥15); covers are enhancement-only (failure → remote fallback). Client consumes snapshots synchronously at first paint, then refreshes in background; a failed refresh keeps snapshot content. Pool updates **daily** via CI (not 30d — that was an earlier localStorage design, replaced). BotD rollover = device-local midnight timer + focus/visibility refresh (VPN normally irrelevant — it's clock-based).

**Prefetch system** ([prefetch.ts](src/lib/prefetch.ts)): route chunks; `prefetchAhead` warms Browse pages N+1/N+2 after every load (incl. search queries — SearchBar navigates to `/browse?q=…`); idle warming = default browse ×3 pages + LibriVox newest ×3 + languages ×3 + genres ×3; hover/focus warms book details and "View all". `constrainedConnection()` gate (Save-Data or slow-2g/2g/3g) skips catalogue warming (route chunks still warm); intent-driven warming is never gated.

## 6. Design system

- **Theme:** `data-theme` light/dark; accent `#22C55E` both modes (hover `#16A34A` light / `#4ADE80` dark); tokens `--bg-canvas #f8fafc/#090d16`, `--bg-surface #fff/#111827`, `--bg-elevated #f1f5f9/#1e293b`, `--border-subtle #e2e8f0/#1e293b`; destructive = `streak` amber. Fonts: Inter + Fraunces (`display=swap`).
- **Fluid scale (important):** `html { font-size: clamp(14.5px, calc(13px + 0.45vw), 16px) }` in [index.css](src/index.css) — **every rem-based size scales continuously** 320→667px (14.5px @320, 14.62 @360, 15.16 @480, 15.88 @640, 16px cap ≥~667px). All former `text-[Npx]` were converted to rem (none remain). Primary buttons `min-h-10 sm:min-h-11 md:min-h-12` (37px@360 → 44@640 → 48@768). Known trade-off: smallest touch targets ~33–37px at ≤360px. **Never use bare `grid`** (implicit auto tracks overflow) — always `grid-cols-1` on mobile; grid items need `min-w-0` chains; `body{overflow-x:clip}` is a backstop, not a fix.
- **Homepage grids:** `grid-cols-2 sm:3 md:4 lg:5`; counts snap per breakpoint via `useGridColumns()` (initial ≈15 snapped to a multiple of cols: 16/15/16/15; expanded = largest multiple ≤30: 30/30/28/30) so the last row is never partial. Browse grid is 2/3/4/6 cols, fixed 30/page, infinite scroll (not row-snapped).
- **Section identity:** icon tile (`bg-accent/15`) + serif title + subtitle + "View all"; LibriVox section is a rounded panel with accent glow blob; NEW pills on LibriVox cards. Scroll reveal via [Reveal.tsx](src/components/Reveal.tsx) (IntersectionObserver once, threshold 0.1, rootMargin `80px 0px`, 0.28s/10px, stagger `min(index,6)*25ms`; reduced-motion forces visible). Cover hover zoom (`.cover-hover`) is desktop-only, **requires a `.group` ancestor** (BotD cover has neither — no hover zoom there, deliberate so far).
- **Cover overlays (BookCard):** shelf badge top-left, NEW pill top-right, language badge **bottom-left**, play bottom-right; uniform offsets (mobile `2`, `sm:2.5`), uniform type size. Rank numerals were removed.
- **Glow system:** `.menu-glow`/`.theme-toggle` conic-gradient comet (`@property --glow-angle`); hover gated `@media (hover:hover) and (pointer:fine)`; touch via `@media (pointer:coarse) :active`. `.download-glow` runs only while downloading.
- **Body-button light effect (`.btn-light`, [index.css](src/index.css)):** sheen sweep (`::after`, 105deg gradient) + lift −1px + green glow + border tint on hover (fine pointers) / while pressed (coarse). Applied to **all body buttons incl. player transport** (MiniPlayer 9/9, PlayerSheet 75/75). Excluded by design: header/footer (own glow system), invisible dialog backdrops, SeekBar/volume range inputs (native sliders), header SearchBar input. `.btn-light.absolute` carve-out preserves absolute overlays. Inputs use `input.btn-light` (replaced elements have no `::after` — animated background-gradient sweep instead).
- **btn-light anomaly fix (commit `e6ccdb4`):** the effect clips to the element's own corners, so radius-less elements showed a rectangular highlight. Fixed everywhere: "View all" + BookDetail "Show more" became pills (`rounded-full` + padding + negative-margin flush alignment, mirroring the pre-existing "Stats" link pattern); full-width rows (chapter titles, queue rows, mini-player title) got `rounded-xl` + new **`.btn-light-flat`** variant (sweep only — no lift/glow around edge-to-edge rows). Audit conclusion: those five were the only square `btn-light` sites.
- **Player sheet scrollbar:** `.thin-scroll` (6px webkit, accent 55% thumb, Firefox `scrollbar-width: thin`) + `[scrollbar-gutter:stable]` so content never slides under the thumb, inside an `overflow-hidden` rounded wrapper so the thumb clips to the sheet radius. Same class styles the Select dropdown panel.
- **Select:** custom dropdown (trigger + options carry `btn-light`; options `rounded-xl`).

## 7. Service worker runtime caching (current, [vite.config.ts](vite.config.ts))

| Pattern | Handler | Cache | Notes |
|---|---|---|---|
| `archive.org/(advancedsearch\|metadata)/` | StaleWhileRevalidate | `archive-metadata` 24h/300 | Instant stale, then revalidates (new books visible next visit; worst-case freshness bound 24h) |
| `openlibrary.org/search.json` | SWR | `openlibrary-search` 7d/300 | |
| `archive.org/services/img/` | CacheFirst | `archive-covers` 30d/500 | Warm reloads measured 0ms median |
| `covers.openlibrary.org/` | CacheFirst | `covers` 30d/500 | |
| **`/<base>covers/` (same-origin)** | **CacheFirst** | **`bundled-covers` 30d/300** | **New in uncommitted batch** |
| `fonts.googleapis.com/` | SWR | `google-fonts-css` 7d/10 | |
| `fonts.gstatic.com/` | CacheFirst | `google-fonts-files` 365d/100 | Hashed immutable URLs |

**Removed (audit):** the old `archive-downloads` NetworkFirst rule for `archive.org/download/` — every downloaded chapter was stored twice (IDB blob + Cache Storage) and range-stream responses aren't cacheable anyway. Playback is now network-direct; downloads are IDB-only. `purgeStreamCache()` in [offlineAudio.ts](src/lib/offlineAudio.ts) still cleans legacy Cache Storage copies on delete.

**Precache:** 21 entries ~679 KiB (includes lazy route chunks + icons; background install after first paint — deliberate). `public/covers/*.jpg` is **not** precached (glob has no jpg) — on demand only.

## 8. Covers — full story (most-worked area)

**Fallback chain** ([BookCover.tsx](src/components/BookCover.tsx)): bundled local (new) → IA `services/img/<id>` → OL `/b/ia/<id>-L.jpg` → OL search-by-title/author → OL `/b/id/<cover_i>-L.jpg` → branded default (also rendered *behind* loading images, pulsing via `animate-pulse` while genuinely in flight). Validity is dimension-based because both IA (180×45 landscape banner) and OL (43-byte 1×1 GIF) return HTTP 200 placeholders: reject landscape or <50px. IA real thumbs are **180×180 squares** (~13–25 KB), displayed `object-cover` in 2:3 wrappers. `fetchPriority="high"` only when `eager` (BotD + detail heroes); `decoding="async"` everywhere.

**Diagnosis (2026-12-12, measured live, fresh profile):**

| Endpoint | Latency | Notes |
|---|---|---|
| IA `services/img` isolated (curl) | TTFB 0.75–1.1s typical, one 7.4s outlier | `Cache-Control: max-age=300`, `X-Cache-Status: MISS` — origin-generated, **no CDN cache**; latency is server time, files are tiny |
| Same, in cold homepage browser | **median duration 3,242ms**, 15 of 31 covers not even started after 4s | 6-connection/host limit shared with background `advancedsearch`/`metadata` fetches to `archive.org` |
| OL `/b/ia/` for LibriVox ids | ~0.9s | always 43-byte 1×1 placeholder (dead stage) |
| OL `search.json` | TTFB 1.33s | client limiter 3 concurrent, 3s timeout, circuit breaker after 3 failures |
| Warm reload (SW CacheFirst) | median 0ms | problem is first visits + never-cached new releases only |
| Browse mid-session | median 415ms | confirms contention/cold-connection effect, not bandwidth |

Placeholder rate in newest LibriVox sample: 3/12 IA banners → those paid a ~5s sequential waterfall (IA → OL-ia → search → OL-id). Trending sample: 12/12 real.

**Fix implemented (uncommitted batch, user approved "Full plan"):**
1. Generator bundles covers (§5) — 120 unique files, 1,033 KiB, avg 8.6 KiB; coverage trending 30/30, top-100 95/100, newest 24/30. Reuse-if-exists across runs; orphans pruned; per-book failures fall back to remote chain.
2. LibriVox books skip the OL-ia stage (`isLibrivox` prop → stage 0→2).
3. `preconnect` (was dns-prefetch) for `openlibrary.org` + `covers.openlibrary.org` in [index.html](index.html).
4. Homepage live-refresh deferred 2s (timer in BookGrid effect, abort-aware) so covers claim connections first.
5. Loading pulse on the default tile (with the terminal-state fix: no pulse once search resolves).

**Verified in production preview:** homepage at-load 31 covers, **0 IA requests**, local median 33ms (localhost; GH Pages adds normal CDN RTT); after scroll + live refresh 26/26 loaded, all same-origin; detail hero uses `/covers/<id>.jpg`; no-cover book ends on a static branded tile; grid screenshot shows painted covers. Caught+fixed during verification: generator cover fields missing on cross-pool duplicate objects (group-by-id assignment), pulse-forever on resolved-null search.

**Known limits:** books outside snapshot pools (Browse/search live results) still pay IA ~1s on first view per device (then SW-cached 30d) — accepted; only the librivox dead-stage saving applies there. Bundled covers are ≤360px wide (IA thumbs stay 180px — same as today's remote quality).

## 9. Problem → fix history (condensed, chronological themes)

- **Catalogue quality:** unavailable/podcast/random-voice items removed via author+subject+runtime gates; OL-rescue stream for cover-less IA items; unattributed-author exclusion for BotD.
- **Covers v1:** IA → OL `/b/ia/` → OL search → branded default; dimension guards vs both placeholder traps.
- **Secrets incident:** GitHub secret-scan email (Firebase key in history) → config moved to env vars; never hardcode; key never appears in user-facing text; env values never read/printed (key names only).
- **Search/navigation:** quiet gate + session caching fixed slowness, scroll-yank, sticky "Could not load books", load-more stutter (ref-locked loader); duplicate-key crash fixed.
- **Detail page:** ISBN/publisher/year/language/source rows; confirm-before-add "+" (icon flips Plus⇄Trash2 with shelf state); chapter hover play; player close button + padding.
- **Downloads:** progress fill + cancel (big button and per-chapter ring), delete confirmations, download glow, offline semantics clarified in UI copy.
- ** responsiveness saga:** bare-`grid` implicit-track overflow (`grid-cols-1`), Library `min-w-0` chain, fluid rem scale, badge de-overlap (language → bottom-left), Library controls restack (`xl:` single row; search+sort stack <640px), BotD hero `min-w-0`, account menu width `w-[268px]`. Full audit sweep: 29 route×width combos, zero overflow/offenders/console errors.
- **Auth UX:** user menu dead-after-login (pointer-blur `aria-haspopup` exclusion), always-present guest menu, sign-out dialog portal clipping, AuthGate "Maybe later" wrong-page redirect (location-key fix), signed-out shelf pick opens `SignInDialog kind="shelf"` and stages nothing, "Remove from Library" label gated on `user && currentShelfValue`.
- **Sync/deploy sagas:** GitHub Pages sign-in "not configured" = missing build-time secrets (fix: 7 secrets + workflow re-run); cross-device sync failure = backend not yet deployed; five-environment VPS saga (clone/cd, dnf-vs-apt, Passenger GPG, sudo `secure_path` node symlink, Plesk vhost vs Certbot) ending live-verified; CORS multi-origin fix; goals-save localhost 401 troubleshooting (persistent = Firebase project-ID mismatch to investigate).
- **npm audit:** server 4 highs fixed via `overrides` in `server/package.json` (never `npm audit fix --force`); frontend highs fixed lockfile-only (8→4 moderate build-time-only remain via workbox-build/glob — fixing needs a breaking vite-plugin-pwa downgrade, deliberately skipped). Server audit: **0 vulnerabilities**.
- **Homepage visual tier + fixes:** section identity system, panel + glow for LibriVox, Reveal animations, rank numerals removed, NEW pill sized to language badge, overlay offsets increased, row-snapped counts (empty-slot fix), desktop cover hover.
- **btn-light system (3 passes + player pass):** About-card sheen adapted to all body buttons, then View Details/Download Offline/chapter buttons, then Library Browse Catalog + Library search input (`input.btn-light` gradient variant), then **all player buttons** (MiniPlayer 9/9, PlayerSheet 75/75) + chapter filter input, then the rectangular-corner anomaly fix (§6). Commit `e6ccdb4`.
- **Player scrollbar:** native → `.thin-scroll` + stable gutter + radius-clipping wrapper (user flagged scrollbar-area overflow specifically).
- **Full audit (scores §10):** removed duplicate audio SW caching; added Google Fonts runtime rules; `preconnect archive.org` + dns-prefetch OL (later upgraded to preconnect); `fetchPriority`/`decoding` on covers; lockfile security patch (+2.1 KB gzip main chunk, accepted).
- **Cover speed (latest, uncommitted):** §8.

## 10. Performance scores (latest)

Audit scoresheet (before cover batch): Code Quality 86 · Network 88 · Render 89 · Security 88 · Maintainability 82 · Bundle 71 · **Overall 87**. After cover batch (reported to user as actuals): Network 93 (+5) · Render 93 (+4) · Bundle 70 (−1) · Maintainability 81 (−1) · **Overall 89 (+2)**. Standing format rule: optimization reports = table (`Area | Before | After | Score/Gain`) + 0–100 Δ scorecard with exactly these axes.

Known bundle facts: main chunk 536.57 KB / 159.91 KB gzip (Firebase static — §12); lazy route chunks are small; precache 21 entries ~679 KiB.

## 11. Current state & immediate next steps

**Git:** HEAD `e6ccdb4 animation fix`. Uncommitted (user to commit + push — assistant never commits/pushes):
`M .github/workflows/refresh-data.yml, index.html, scripts/generate-static-data.mjs, src/components/{BookCard,BookCover,BookOfTheDay,HomeStatsStrip}.tsx, src/components/player/{MiniPlayer,PlayerSheet}.tsx, src/data/{home-librivox-newest,home-trending,top-downloaded}.json, src/lib/archive.ts, src/pages/{BookDetailPage,HomePage,LibraryPage}.tsx, vite.config.ts` + `?? public/covers/` (120 jpgs). Frontend-only → **no VPS deploy**; `git add -A` then push; Pages auto-deploys with covers included.

**User verifications outstanding (real devices/live):**
1. Cold first-paint covers on phone (incognito/new PWA install) after deploying the cover batch.
2. Cross-device sync end-to-end (desktop add → phone verify).
3. Goals save on localhost (persistent 401 ⇒ Firebase project-ID mismatch investigation; endpoint `/api/stats` preferences).
4. VPS security headers actually live: `curl -sI https://bookheaven-server.innoviaedge.com/api/health | grep -i x-content` — if absent, one `sudo bash /opt/bookheaven/server/deploy/deploy.sh`.
5. Phone visual pass after deploy: btn-light everywhere, player sheens, chapter-filter sweep, thin scrollbar, row-snapped counts, NEW pill, Downloads tab signed-in.
6. Sort-switch instant feel + Newest/A–Z ordering on device.

## 12. Offered / undecided improvements (pick up here)

1. **Decode HTML entities in IA chapter titles** — observed raw `dec&iacute;a`, `m&eacutedico`, `le&oauth;` in PlayerSheet queue + BookDetail chapter lists (certain IA metadata not entity-decoded). Small, isolated fix in title normalization; offered, awaiting user's go.
2. **Lazy-load Firebase** (~40–55 KB gzip for guests) — separate deliberate task; risks: session detection on load, popup user-activation. Largest remaining bundle item.
3. **Light-mode accent text contrast** — `#22C55E` on white ≈2.3:1 for small accent text; offered darker `#16A34A` for small text. User design decision, unanswered.
4. **Header SearchBar input `input.btn-light`** — currently only Library search + chapter filter got the input sweep (header excluded per earlier instruction). One-line add if wanted.
5. **BotD cover hover zoom** — cover link lacks `.cover-hover`/`.group`; only if user meant the cover itself.
6. **Heuristic language-tag guessing** for language-less IA items — previously advised against; skip unless asked.
7. **Browse row-snapped counts** — Browse still loads fixed 30s (infinite scroll); homepage counts are snapped. Optional consistency task.
8. **Fonts self-hosting** — advised skip (now SW-cached). **SW `archive-metadata` maxAge shortening** — advised against (slower repeat searches). **Weekly top-100-only cron** — unnecessary (daily is cheap).
9. **Housekeeping (harmless, optional):** sync VPS `server/.env` `CLIENT_ORIGIN` to the multi-origin list (PM2 env wins); stale per-device localStorage keys (`book-heaven:top-downloaded:v1`, old language/category caches) are unread; `.playwright-cli/` console logs accumulate (gitignored); stale comment in archive.ts re CATALOGUE_PAGE_SIZE "homepage grids (which show half before Show more)".

## 13. Tooling & workflow lessons (hard-won)

- **Verification gate (every change):** inspect first → surgical edits → `touch` edited files (stale Vite transforms on long-running dev servers bit twice) → `npx tsc --noEmit` → `npm run lint` → `npm run build` → playwright-cli verification (open/console/screenshot/fix/close) → bulleted changed-files + manual-steps report. Lint baseline: **exactly 10 pre-existing warnings, 0 errors** (`react(set-state-in-effect)` ×8 in localShelves/AuthGate/SearchBar/auth/StatsPage/BrowsePage/BookDetailPage×2; `react(purity)` StatsPage Date-in-render; `react(only-export-components)` PlayerContext). No new warnings allowed.
- **Dev servers:** project dev serves **HTTPS** (cert via `os.homedir()` + `existsSync` in [vite.config.ts](vite.config.ts) — never hardcode `C:\Users\...`). Ports 5173/5174 may be user's — **never kill the user's server**; if none is up, starting one for verification is fine but kill it after. `npm run preview` inherits HTTPS and binds **IPv6 `[::1]:4173`** — probe with `curl -sk https://[::1]:4173/…`; plain HTTP gets connection resets. Preview build uses base `/` unless `VITE_BASE` set — open preview at root `/`, not `/book-heaven/`, or the router 404s.
- **Playwright lessons:** `run-code` callbacks run in Node — DOM access via `page.evaluate`/`locator.evaluate` only; closure vars aren't serialized into `page.evaluate` (pass args / use locator handles); `:has-text()` is invalid in `document.querySelector`; synthetic `dispatchEvent(mouseover)` does **not** trigger CSS `:hover` (use real `locator.hover()`); scope locators to `[role="dialog"]` when mini-player coexists beneath the sheet; headless Chromium overlay scrollbars auto-hide in screenshots (computed styles are authoritative); element screenshots ~210ms into the 700ms sheen sweep catch the band mid-flight (450ms misses it); cross-origin Resource Timing zeroes `ttfb`/sizes (no Timing-Allow-Origin) but `duration` is reliable; same-origin entries have full timing.
- **Shell:** PowerShell primary, Bash tool = Git Bash (`taskkill //PID <pid> //F`, `MSYS_NO_PATHCONV=1` for `/book-heaven/` env values, HTTPS dev via `curl -k`). **`rm -rf` is denied** — use targeted `rm -f`. Python = `python -I` for untrusted data; `sys.stdout.reconfigure(encoding='utf-8')` on cp1252 consoles.
- **Browser state:** `playwright-cli open` = fresh in-memory profile (cold cache/SW) — perfect for cold measurements; same browser session across `goto`s stays warm. Close browser after every verification; delete `.playwright-cli/*.js` probes and screenshots when done (console logs may remain, gitignored).
- **Git rules:** never commit/push without explicit permission; never destructive git; never commit directly to `main` without permission (user commits themselves today). If ever committing: `Co-Authored-By: Claude Code <noreply@anthropic.com>`; PRs end `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Communication:** be direct, no pleasantries; ask 1–2 clarifying questions when genuinely ambiguous (AskUserQuestion with a Recommended first option); multi-file tasks end with bulleted changed files + manual steps; mention clickable file links as `[name](path)` (no backticks for paths).

## 14. Environment snapshot

Windows 11, Node v22.23.5, npm 12.2.3, Python 3.12. Project on `D:\Official\Book-heaven`. Recent commits: `e6ccdb4 animation fix` ← `17cb5a7 scrollbar fixed` ← `c57ba4d homepage layout reworked` ← `8b478b4 smaller screen responsiveness reworked` ← `b6d7f28 Book of the day responsiveness issue` ← `f12bc9f Loading time minimized`. Disk note: earlier C: cleanup freed npm-cache/Playwright/Temp (~82 GB free then); project `node_modules`+`dist` are normal, not a leak.
