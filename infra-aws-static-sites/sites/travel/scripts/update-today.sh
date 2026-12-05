#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
APP_DIR="$ROOT/sites/travel"
TODAY="${1:-$(TZ=Asia/Seoul date +%F)}"
BUCKET="${TRAVEL_S3_BUCKET:-static-travel-aws-shdkej-com}"
DIST_ID="${TRAVEL_CLOUDFRONT_DISTRIBUTION_ID:-E1RZMVOTKJUBLQ}"
OPENCLAW_ENV="${OPENCLAW_ENV:-/home/ubuntu/.config/systemd/user/openclaw-gateway.service.d/override.conf}"

NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then
  # Cron is non-interactive; keep Node-based helpers on the NVM default.
  . "$NVM_DIR/nvm.sh"
  nvm use --silent default >/dev/null
fi
export PATH="${NVM_BIN:-}:/home/ubuntu/.local/bin:/usr/local/bin:/usr/bin:/bin:${PATH:-}"

load_systemd_env() {
  local key="$1"
  local current="${!key:-}"
  if [[ -n "$current" || ! -r "$OPENCLAW_ENV" ]]; then
    return
  fi

  local value
  value="$(
    sed -nE "s/^Environment=\"${key}=([^\"]*)\"$/\\1/p" "$OPENCLAW_ENV" | tail -n 1
  )"
  if [[ -n "$value" ]]; then
    export "$key=$value"
  fi
}

load_systemd_env GOG_ACCOUNT
load_systemd_env GOG_KEYRING_PASSWORD
load_systemd_env NOTION_KIMNOZ_TRAVEL_API_KEY
load_systemd_env NOTION_API_TOKEN

# Cron does not inherit the interactive shell's ~/.env. Keep the token out of
# the unit override, but load the existing local dotenv file when available.
load_dotenv_env() {
  local key="$1"
  local current="${!key:-}"
  local dotenv="${2:-${HOME}/.env}"
  if [[ -n "$current" || ! -r "$dotenv" ]]; then
    return
  fi

  local value
  value="$(sed -nE "s/^${key}=['\"]?([^'\"]*)['\"]?[[:space:]]*$/\\1/p" "$dotenv" | tail -n 1)"
  if [[ -n "$value" ]]; then
    export "$key=$value"
  fi
}

load_dotenv_env NOTION_KIMNOZ_TRAVEL_API_KEY
load_dotenv_env NOTION_API_TOKEN
# gog stores its non-interactive account/keyring settings in OpenClaw's dotenv,
# which cron does not inherit. Load only the two required values without sourcing
# the full file or printing secrets.
load_dotenv_env GOG_ACCOUNT "${HOME}/.openclaw/.env"
load_dotenv_env GOG_KEYRING_PASSWORD "${HOME}/.openclaw/.env"

echo "[$(date -u +%FT%TZ)] Updating Travel Ledger for $TODAY"

"$APP_DIR/scripts/build-travel-data.py" \
  --date "$TODAY" \
  --merge-existing \
  --output "$APP_DIR/dist/travel-data.json" \
  --state-output "$APP_DIR/data/raw-events-private.json" \
  --geocode-cache "$APP_DIR/data/geocode-cache.json"

# Notion is the authoritative expense ledger; overlay it before deploying.
"$APP_DIR/scripts/sync-notion-expenses-to-dashboard.py" \
  --input "$APP_DIR/dist/travel-data.json" \
  --output "$APP_DIR/dist/travel-data.json"

"$APP_DIR/scripts/sync-expenses-to-notion.py" \
  --input "$APP_DIR/dist/travel-data.json" \
  --from-date "$TODAY"

aws s3 cp "$APP_DIR/dist/travel-data.json" "s3://$BUCKET/travel-data.json" \
  --cache-control "no-cache, max-age=60"

aws cloudfront create-invalidation \
  --distribution-id "$DIST_ID" \
  --paths "/travel-data.json" >/dev/null

# The expense ledger contains personal transactions. Keep the authoritative
# JSON in S3 only; the GitHub deploy workflow excludes travel-data.json.


echo "[$(date -u +%FT%TZ)] Updated Travel Ledger for $TODAY"
