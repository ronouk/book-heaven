# Book Heaven API — VPS deployment

Production API at **https://bookheaven-server.innoviaedge.com**, serving the
GitHub Pages frontend at https://ronouk.github.io/book-heaven.

Stack on the VPS: Node 22 (PM2, user `bookheaven`, bound to `127.0.0.1:4000`)
→ Nginx reverse proxy → Let's Encrypt HTTPS. Database: SQLite file at
`/var/lib/bookheaven/prod.db` (single instance by design; switch to Postgres
later by changing the Prisma provider + `DATABASE_URL`, see `../prisma/schema.prisma`).

## 1. DNS (do this first)

In your DNS panel for `innoviaedge.com`, add:

| Type | Host | Value |
|------|------|-------|
| A | `bookheaven-server` | your VPS public IPv4 |

Wait until `getent hosts bookheaven-server.innoviaedge.com` on the VPS shows
that IP (usually a few minutes).

## 2. Deploy (one command, idempotent)

SSH into the VPS as root, then:

```bash
git clone https://github.com/ronouk/book-heaven.git ~/book-heaven
cd ~/book-heaven/server/deploy
sudo bash deploy.sh
```

The script installs Node 22/PM2/Nginx/Certbot if missing, clones the repo to
`/opt/bookheaven`, writes `server/.env` (once), installs dependencies, creates
the DB, installs the Nginx site, starts the app under PM2 with boot-time
resurrection, and health-checks `127.0.0.1:4000/api/health`.

## 3. HTTPS

**If the VPS runs Plesk** (look for `/etc/nginx/plesk.conf.d/`): Plesk already
has a generated vhost for this domain and wins over any hand-written Nginx
block — Certbot's `--nginx` authenticator will fail with a 404 from the Plesk
docroot. Use Plesk instead; the deploy script detects Plesk and removes its
own block:

1. Remove any standalone block a previous run may have installed, then reload:
   `rm -f /etc/nginx/conf.d/bookheaven-server.conf && nginx -t && systemctl reload nginx`
2. In Plesk → Websites & Domains → `bookheaven-server.innoviaedge.com` →
   **SSL/TLS**: issue a free Let's Encrypt certificate there (skip if the
   domain already has a valid cert — check with
   `curl -sv https://bookheaven-server.innoviaedge.com/ 2>&1 | grep issuer`).
3. Same domain → **Apache & nginx Settings** → *Additional nginx directives* —
   paste exactly this and save (Plesk regenerates the vhost with it; only
   `/api/` is proxied, the domain root stays a normal Plesk site):

   ```nginx
   location /api/ {
       proxy_pass http://127.0.0.1:4000;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
   }
   ```

**Otherwise (plain Nginx):**

```bash
sudo certbot --nginx -d bookheaven-server.innoviaedge.com
```

Either way, verify:

```bash
curl https://bookheaven-server.innoviaedge.com/api/health
# {"ok":true,"firebaseConfigured":true,"signedIn":false}
```

Certbot/Plesk both handle automatic renewal.

## 4. Point the frontend at the API

GitHub repo → Settings → Secrets and variables → Actions → **Variables**:

| Variable | Value |
|----------|-------|
| `VITE_API_BASE_URL` | `https://bookheaven-server.innoviaedge.com` |

Then Actions → "Deploy to GitHub Pages" → **Run workflow**. From that deploy
on, sign-in syncs shelves, progress, and listening stats across devices.

(If you previously added the seven `VITE_FIREBASE_*` secrets, they are still
required — the browser needs them to sign in; the API variable above only
tells it where the backend lives.)

## Updating after a code push

```bash
ssh your-vps
sudo bash /opt/bookheaven/server/deploy/deploy.sh
```

It pulls `main`, reinstalls deps, pushes any Prisma schema change
(`db push` does not delete data), and reloads PM2 + Nginx.

## Day-to-day

```bash
sudo -u bookheaven pm2 logs          # app logs (also /var/log/bookheaven/)
sudo -u bookheaven pm2 status
sudo systemctl reload nginx
sudo nginx -t                        # always test config before reload
```

Back up the database by copying the file (safe while running for this size):

```bash
cp /var/lib/bookheaven/prod.db ~/bookheaven-backup-$(date +%F).db
```

## Troubleshooting

- **`dnf` aborts on a repo GPG error (e.g. `passenger`):** a broken
  third-party repo blocks *all* installs. The script retries with
  `--disablerepo='*passenger*'` for its own transactions only (repo left
  intact for the apps that need it). To fix the repo itself, refresh its
  signing key from the vendor — or check `dnf repolist` for the repo id in
  the error.
- **Shared host / other sites:** our Nginx config is one extra `server`
  block matched by `server_name bookheaven-server.innoviaedge.com`; Nginx
  routes each domain to its own block, so existing sites are unaffected.
  The script installs it into `sites-enabled/` (Debian-style) or `conf.d/`
  (stock RHEL-style), whichever your `nginx.conf` includes, and Certbot's
  `--nginx` only edits our block. If port 80 is already held by Apache
  instead of Nginx, the Nginx step will fail to start — paste that error.
- **Health check fails during deploy:** `sudo -u bookheaven pm2 logs` — most
  commonly a wrong `FIREBASE_PROJECT_ID`/`DATABASE_URL` in `deploy.sh` +
  `ecosystem.config.cjs` + `server/.env` (keep all three in sync), or the DB
  directory not owned by `bookheaven`.
- **502 from Nginx:** app down (`pm2 status`), or port 4000 taken. The app
  binds `127.0.0.1` only — external scans can't reach it directly, by design.
- **CORS errors in the browser:** `CLIENT_ORIGIN` is a comma-separated list
  of allowed origins (`https://ronouk.github.io` in production, plus
  `https://localhost:5173` if you test a local frontend against this host)
  and must be in sync in all three places above (`deploy.sh`,
  `ecosystem.config.cjs`, `server/.env`); then redeploy this server *and*
  re-run the Pages workflow.
- **Certbot fails:** DNS must resolve to this VPS first (step 1); ports 80/443
  must be open (runbook step 2 allows `Nginx Full` in ufw if active; also
  check any cloud firewall panel).
- **Sync still not working after all this:** open
  `https://bookheaven-server.innoviaedge.com/api/health` — `ok:true` and
  `firebaseConfigured:true` required; then check the browser DevTools Network
  tab on the GitHub Pages site for failing `/api/...` calls to this host.
