#!/usr/bin/env bash
# Book Heaven API — one-shot VPS deployment (Ubuntu/Debian, run as root).
# Idempotent: safe to re-run after every push; it pulls, reinstalls, re-pushes
# the DB schema (no data loss), and reloads the PM2 app.
#   sudo bash deploy.sh
set -euo pipefail

# --- Edit these for your environment ---------------------------------------
DOMAIN="bookheaven-server.innoviaedge.com"
CLIENT_ORIGIN="https://ronouk.github.io"   # the static frontend origin
FIREBASE_PROJECT_ID="book-heaven-3d973"     # Firebase projectId (web config)
REPO_URL="https://github.com/ronouk/book-heaven.git"
APP_DIR="/opt/bookheaven"                   # repo clone lives here
DATA_DIR="/var/lib/bookheaven"              # SQLite DB lives here (survives updates)
LOG_DIR="/var/log/bookheaven"
APP_USER="bookheaven"
PORT="4000"
DATABASE_URL="file:${DATA_DIR}/prod.db"
# ---------------------------------------------------------------------------

SERVER_DIR="${APP_DIR}/server"
APP_HOME="/home/${APP_USER}"

run_app() { runuser -u "${APP_USER}" -- env HOME="${APP_HOME}" PATH="${PATH}" bash -c "$1"; }

echo "== System packages =="
export DEBIAN_FRONTEND=noninteractive
if command -v apt-get >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl git nginx certbot python3-certbot-nginx
elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
  PM=dnf; command -v dnf >/dev/null 2>&1 || PM=yum
  ${PM} install -y -q ca-certificates curl git nginx
  # Certbot lives in EPEL on RHEL-family distros (AlmaLinux/Rocky/CentOS).
  ${PM} install -y -q epel-release || true
  ${PM} install -y -q certbot python3-certbot-nginx \
    || echo "WARN: certbot install failed — install it manually later (see README)" >&2
else
  echo "ERROR: no supported package manager (apt-get/dnf/yum) found on this system." >&2
  exit 1
fi
# RHEL-family SELinux blocks Nginx from proxying to non-standard ports by default.
if command -v getenforce >/dev/null 2>&1 && [ "$(getenforce)" = "Enforcing" ] && command -v setsebool >/dev/null 2>&1; then
  setsebool -P httpd_can_network_connect on || true
fi

echo "== Node.js 22 =="
NODE_MAJOR="$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || true)"
if [ "${NODE_MAJOR}" != "22" ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -qq nodejs
fi
node -v

echo "== PM2 =="
command -v pm2 >/dev/null 2>&1 || npm install -g pm2

echo "== App user and directories =="
id "${APP_USER}" >/dev/null 2>&1 || useradd -m -s /bin/bash "${APP_USER}"
mkdir -p "${APP_DIR}" "${DATA_DIR}" "${LOG_DIR}"
chown "${APP_USER}:" "${APP_DIR}" "${DATA_DIR}" "${LOG_DIR}"

echo "== Fetch repo =="
if [ -d "${APP_DIR}/.git" ]; then
  run_app "git -C '${APP_DIR}' pull --ff-only"
else
  # /opt/bookheaven was just created empty and owned by the app user.
  run_app "git clone '${REPO_URL}' '${APP_DIR}'"
fi

echo "== server/.env (created once, never overwritten) =="
ENV_FILE="${SERVER_DIR}/.env"
if [ ! -f "${ENV_FILE}" ]; then
  run_app "cat > '${ENV_FILE}' <<EOF
PORT=${PORT}
HOST=127.0.0.1
DATABASE_URL=${DATABASE_URL}
FIREBASE_PROJECT_ID=${FIREBASE_PROJECT_ID}
CLIENT_ORIGIN=${CLIENT_ORIGIN}
EOF
chmod 600 '${ENV_FILE}'"
fi

echo "== Dependencies and database =="
# Full `npm ci` (not --omit=dev): the Prisma CLI is a devDependency and is
# needed here for generate/db push.
run_app "cd '${SERVER_DIR}' && npm ci"
run_app "cd '${SERVER_DIR}' && DATABASE_URL='${DATABASE_URL}' npx prisma generate && DATABASE_URL='${DATABASE_URL}' npx prisma db push"

echo "== Nginx =="
cp "${SERVER_DIR}/deploy/nginx/bookheaven-server.conf" /etc/nginx/sites-available/bookheaven-server
ln -sf /etc/nginx/sites-available/bookheaven-server /etc/nginx/sites-enabled/bookheaven-server
nginx -t
systemctl enable -q nginx
systemctl reload nginx
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 'Nginx Full' || true
fi
if systemctl is-active firewalld >/dev/null 2>&1; then
  firewall-cmd --permanent --add-service=http --add-service=https >/dev/null
  firewall-cmd --reload >/dev/null
fi

echo "== PM2 app =="
run_app "cd '${SERVER_DIR}/deploy' && pm2 startOrReload ecosystem.config.cjs --update-env && pm2 save"
# Register the boot-time resurrection unit for the app user (idempotent).
STARTUP_CMD="$(run_app "pm2 startup systemd -u '${APP_USER}' --hp '${APP_HOME}'" | tail -n 1)"
eval "${STARTUP_CMD}"

echo "== Health check =="
for _ in 1 2 3 4 5; do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health"; then break; fi
  sleep 2
done

echo
echo "Done. Remaining manual steps (see server/deploy/README.md):"
echo "  1. Point DNS ${DOMAIN} -> this server's public IP."
echo "  2. sudo certbot --nginx -d ${DOMAIN}   (HTTPS)"
echo "  3. GitHub repo variable VITE_API_BASE_URL=https://${DOMAIN}, then re-run the Pages workflow."
