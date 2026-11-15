#!/bin/bash
# ─────────────────────────────────────────────────────────────
# UTILIORA — VPS deploy script
#
# Run from local machine or on the VPS as root after pushing to GitHub:
#     ssh root@72.62.185.212 /var/www/utiliora/deploy.sh
#
# Supervised by systemd: /etc/systemd/system/utiliora.service
# Runs `npm start -- -H 127.0.0.1 -p 4500` as user `utiliora`.
# ─────────────────────────────────────────────────────────────
set -euo pipefail

PROJECT_DIR="/var/www/utiliora"
SERVICE="utiliora"
APP_USER="utiliora"
PORT=4500
STAMP="$(date -u +%Y%m%d-%H%M%S)"
BACKUP="/root/utiliora-deploy-$STAMP.tgz"

say()  { printf '\n\033[1;33m› %s\033[0m\n' "$*"; }
ok()   { printf '  \033[1;32m✓\033[0m %s\n' "$*"; }
die()  { printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this as root (it manages the systemd service)."
[ -d "$PROJECT_DIR/.git" ] || die "$PROJECT_DIR is not a git checkout."

cd "$PROJECT_DIR"

as_app() { runuser -u "$APP_USER" -- env HOME="$PROJECT_DIR" "$@"; }

printf '\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'
printf '  UTILIORA — deploy %s\n' "$STAMP"
printf '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'

PREV_COMMIT="$(as_app git rev-parse HEAD)"
say "Current commit: $PREV_COMMIT"

say "Backing up working tree to $BACKUP"
tar czf "$BACKUP" \
  --exclude='./node_modules' \
  --exclude='./.next' \
  --exclude='./.next.bak-*' \
  --exclude='./.npm' \
  . 2>/dev/null || true
ok "backup written ($(du -h "$BACKUP" | cut -f1))"

say "Resetting tracked files to committed state"
chown -R "$APP_USER:$APP_USER" "$PROJECT_DIR/.git" "$PROJECT_DIR/public" \
  "$PROJECT_DIR"/package.json "$PROJECT_DIR"/package-lock.json \
  "$PROJECT_DIR"/next-env.d.ts 2>/dev/null || true
as_app git checkout -- .
ok "working tree clean"

say "Pulling origin/main as $APP_USER"
as_app git pull --ff-only origin main
NEW_COMMIT="$(as_app git rev-parse HEAD)"
ok "now at $NEW_COMMIT"

say "Installing dependencies (as $APP_USER)"
as_app npm install --no-audit --no-fund

say "Building Next.js production bundle (as $APP_USER)"
if [ -d "$PROJECT_DIR/.next" ]; then
  as_app cp -a "$PROJECT_DIR/.next" "$PROJECT_DIR/.next.bak-$STAMP"
fi
if ! as_app npm run build; then
  printf '\n\033[1;31mBuild failed.\033[0m Restoring the previous build and restarting it.\n' >&2
  rm -rf "$PROJECT_DIR/.next"
  if [ -d "$PROJECT_DIR/.next.bak-$STAMP" ]; then
    mv "$PROJECT_DIR/.next.bak-$STAMP" "$PROJECT_DIR/.next"
    chown -R "$APP_USER:$APP_USER" "$PROJECT_DIR/.next" 2>/dev/null || true
  fi
  systemctl restart "$SERVICE" || true
  printf 'Roll back the code with:\n  git -C %s reset --hard %s\n\n' "$PROJECT_DIR" "$PREV_COMMIT" >&2
  exit 1
fi
rm -rf "$PROJECT_DIR/.next.bak-$STAMP"
chmod +x "$PROJECT_DIR/deploy.sh" 2>/dev/null || true
ok "build complete"

say "Restarting $SERVICE.service"
systemctl restart "$SERVICE"
for i in $(seq 1 30); do
  systemctl is-active --quiet "$SERVICE" && break
  sleep 1
done
systemctl is-active --quiet "$SERVICE" && ok "service is active" \
  || { journalctl -u "$SERVICE" -n 30 --no-pager; die "$SERVICE failed to start"; }

say "Health check on 127.0.0.1:$PORT"
CODE=000
ELAPSED=0
for i in $(seq 1 30); do
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" 2>/dev/null || echo 000)"
  ELAPSED=$i
  [ "$CODE" = "200" ] && break
  sleep 1
done
if [ "$CODE" = "200" ]; then
  ok "app responds 200 (after ${ELAPSED}s)"
else
  journalctl -u "$SERVICE" -n 30 --no-pager
  die "app did not come up: last status $CODE"
fi

printf '\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'
printf '  ✓ Deployed %s (utiliora.cloud is live)\n' "${NEW_COMMIT:0:7}"
printf '  Backup of previous state: %s\n' "$BACKUP"
printf '  Roll back with: git reset --hard %s && npm run build && systemctl restart %s\n' "${PREV_COMMIT:0:7}" "$SERVICE"
printf '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n'
