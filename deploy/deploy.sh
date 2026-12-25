#!/usr/bin/env bash
#
# Release-based deploy of a Next.js app on a VPS (pnpm + PM2 behind Nginx).
# Reusable for any Next.js project: only the variables below change.
#
# Each deploy clones the branch into a fresh releases/<timestamp> folder,
# installs and builds there while the current version keeps serving, then
# switches the `current` symlink and restarts the app in PM2. If the build fails, or the new
# version does not answer, the site stays on (or rolls back to) the previous
# release. The last $KEEP releases are kept.
#
# Usage (run as the deploy user on the server, or piped over SSH by CI):
#   APP=asifkhan PORT=3001 REPO=github-asifkhan:owner/repo.git bash deploy/deploy.sh
#
# Layout:  /var/www/$APP/releases/<timestamp>   one folder per deploy
#          /var/www/$APP/current               symlink to the live release
#          /var/www/$APP/shared/.env.production secrets, linked into each release
set -euo pipefail

APP="${APP:?set APP, e.g. asifkhan}"
PORT="${PORT:?set PORT, e.g. 3001}"
REPO="${REPO:?set REPO, e.g. github-asifkhan:owner/repo.git}"
BRANCH="${BRANCH:-main}"
KEEP="${KEEP:-3}"
# Build memory cap; with swap enabled this fits a 1-2 GB VPS.
BUILD_MEMORY_MB="${BUILD_MEMORY_MB:-1536}"

# pnpm comes from Corepack (the version in package.json); never prompt in CI.
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

BASE="/var/www/$APP"
REL="$BASE/releases/$(date +%Y%m%d%H%M%S)"
PREV="$(readlink -f "$BASE/current" 2>/dev/null || true)"

log() { printf '\n==> %s\n' "$*"; }
fail() {
  log "Deploy failed: $*"
  rm -rf "$REL"
  exit 1
}

mkdir -p "$BASE/releases" "$BASE/shared"

log "Cloning $BRANCH into $REL"
git clone --quiet --depth 1 --branch "$BRANCH" "$REPO" "$REL" || fail "git clone"
cd "$REL"
log "Commit: $(git log -1 --format='%h %s')"

if [ -f "$BASE/shared/.env.production" ]; then
  ln -sfn "$BASE/shared/.env.production" .env.production
else
  log "Warning: $BASE/shared/.env.production not found (admin panel will be off)"
fi

log "Installing dependencies"
pnpm install --frozen-lockfile || fail "pnpm install"

# Keep the original CV outside each release. On the first upgrade, copy the
# existing public PDF before switching releases. Never publish it in the new one.
CV_DIR="$BASE/shared/cv-private"
mkdir -p "$CV_DIR"
chmod 700 "$CV_DIR"
if [ ! -f "$CV_DIR/current.json" ]; then
  if [ -n "$PREV" ] && [ -f "$PREV/public/files/Md-Asif-Khan-CV.pdf" ]; then
    log "Initializing private CV storage from the previous release"
    CV_DATA_DIR="$CV_DIR" node scripts/seed-cv.mjs "$PREV/public/files/Md-Asif-Khan-CV.pdf" || fail "CV initialization"
  else
    fail "private CV missing and previous public CV unavailable"
  fi
fi
printf 'CV_DATA_DIR=%s\n' "$CV_DIR" > .env.production.local

# Visitor statistics (see ANALYTICS.md). Visits are kept outside each release.
# Locations need the free DB-IP databases: use the server's copy if there is
# one, else keep our own and refresh it when it is over a month old. A failed
# download never stops the deploy; the page then says locations are off.
VISITS_DIR="$BASE/shared/visits"
GEOIP_DIR="$BASE/shared/geoip"
mkdir -p "$VISITS_DIR" "$GEOIP_DIR"
chmod 700 "$VISITS_DIR"
printf 'VISITS_DIR=%s\nGEOIP_DIR=%s\n' "$VISITS_DIR" "$GEOIP_DIR" >> .env.production.local

# Photos of the Talks & Events page. Kept outside each release and out of the
# public repository, so hiding the gallery really hides them (see ADMIN.md).
GALLERY_DIR="$BASE/shared/gallery"
mkdir -p "$GALLERY_DIR"
chmod 700 "$GALLERY_DIR"
printf 'GALLERY_DIR=%s\n' "$GALLERY_DIR" >> .env.production.local

# Private files of the research assistant (see ASK.md). Kept outside each
# release and out of the public repository.
ASK_DIR="$BASE/shared/ask"
mkdir -p "$ASK_DIR"
chmod 700 "$ASK_DIR"
printf 'ASK_DIR=%s\n' "$ASK_DIR" >> .env.production.local
chmod 600 .env.production.local
# Optional settings, sent by the deploy workflow. A value left empty there does
# not replace one in shared/.env.production. Values are never printed.
ask_setting() {
  local name="$1" value="$2" pattern="$3"
  if [ -z "$value" ]; then return 0; fi
  if [[ "$value" =~ $pattern ]]; then
    printf '%s=%s\n' "$name" "$value" >> .env.production.local
  else
    log "Warning: $name has characters it should not have; ignored"
  fi
}
ask_setting ANTHROPIC_API_KEY "${ANTHROPIC_API_KEY:-}" '^[A-Za-z0-9_-]+$'
ask_setting RESEND_API_KEY "${RESEND_API_KEY:-}" '^[A-Za-z0-9_-]+$'
ask_setting ASK_MODEL "${ASK_MODEL:-}" '^[a-z0-9.-]+$'
ask_setting ASK_MONTHLY_USD "${ASK_MONTHLY_USD:-}" '^[0-9]+([.][0-9]+)?$'

fetch_geoip() {
  local db="$1" month
  for month in "$(date +%Y-%m)" "$(date -d "$(date +%Y-%m-01) -1 day" +%Y-%m)"; do
    if curl -fsSL --max-time 300 -o "$GEOIP_DIR/$db.gz" "https://download.db-ip.com/free/dbip-$db-lite-$month.mmdb.gz" &&
      gunzip -c "$GEOIP_DIR/$db.gz" > "$GEOIP_DIR/$db.new"; then
      mv "$GEOIP_DIR/$db.new" "$GEOIP_DIR/$db.mmdb"
      rm -f "$GEOIP_DIR/$db.gz"
      return 0
    fi
  done
  rm -f "$GEOIP_DIR/$db.gz" "$GEOIP_DIR/$db.new"
  return 1
}
for db in city asn; do
  if [ -r "/usr/local/share/geoip/$db.mmdb" ]; then
    log "Location database $db: using the server's copy"
  elif [ -n "$(find "$GEOIP_DIR" -name "$db.mmdb" -mtime -35)" ]; then
    log "Location database $db: up to date"
  elif fetch_geoip "$db"; then
    log "Location database $db: downloaded"
  else
    log "Warning: location database $db could not be downloaded"
  fi
done

log "Building"
NODE_OPTIONS="--max-old-space-size=$BUILD_MEMORY_MB" pnpm build || fail "build"

log "Switching to the new release"
ln -sfn "$REL" "$BASE/current"

# (Re)start from the new release. A fresh start (not `pm2 reload`) guarantees
# PM2 runs the folder `current` now points to; the gap is a second or two.
start_app() {
  pm2 delete "$APP" >/dev/null 2>&1 || true
  pm2 start "$BASE/current/node_modules/next/dist/bin/next" \
    --name "$APP" \
    --cwd "$BASE/current" \
    --max-memory-restart 512M \
    -- start -p "$PORT" -H 127.0.0.1
}
start_app
pm2 save >/dev/null

log "Checking the site answers on port $PORT"
ok=""
for _ in $(seq 1 20); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/"; then ok=1; break; fi
  sleep 2
done
if [ -z "$ok" ]; then
  if [ -n "$PREV" ] && [ -d "$PREV" ]; then
    log "New release did not answer; rolling back to $PREV"
    ln -sfn "$PREV" "$BASE/current"
    start_app
    pm2 save >/dev/null
  fi
  rm -rf "$REL"
  exit 1
fi

log "Removing old releases (keeping $KEEP)"
ls -1dt "$BASE"/releases/*/ | tail -n +"$((KEEP + 1))" | xargs -r rm -rf

log "Deployed $APP: $(basename "$REL")"
