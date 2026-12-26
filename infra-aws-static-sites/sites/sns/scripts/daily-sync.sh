#!/usr/bin/env bash
# Daily 09:10 KST pipeline (just after the Cloudflare free allocation resets at 09:00 KST):
#   1) Collect fresh 미니멀라이프 · AI · 비즈니스 SNS links -> Clef pre-filter -> Notion (미판별)
#   2) Sync full Notion DB + Clef verdicts -> dist/data/items.json
#   3) Publish data/items.json to S3 (no-cache) so sns.aws.shdkej.com reflects new items immediately
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
STATE_DIR="${SNS_STATE_DIR:-$HOME/.local/state/sns-daily-collect}"
BUCKET="${SNS_S3_BUCKET:-static-sns-aws-shdkej-com}"
AWS_BIN="${AWS_BIN:-$HOME/.local/bin/aws}"
PYTHON_BIN="${PYTHON_BIN:-/usr/bin/python3}"

mkdir -p "$STATE_DIR"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:${PATH:-}"

echo "[$(date -u +%FT%TZ)] Starting SNS daily collect & sync"

# 0. Pull latest live items.json from S3 first so Lambda-promoted metrics (followers/outlier_ratio/clef) are preserved
"$AWS_BIN" s3 cp "s3://$BUCKET/data/items.json" "$SITE_DIR/dist/data/items.json" >/dev/null 2>&1 || true

# 1. Discover & insert new candidates into Notion (status=미판별, source=에이전트)
#    A collector failure must not block steps 2-3 (user triage still syncs); it is reported at the end.
COLLECT_STATUS=0
"$PYTHON_BIN" "$SCRIPT_DIR/collect-daily.py" \
  --sources "$SCRIPT_DIR/sources.json" \
  --receipt "$STATE_DIR/last-collect.json" || COLLECT_STATUS=$?

# 2. Rebuild full items.json from live Notion (preserves user triage states & memos, scores any manual additions)
"$PYTHON_BIN" "$SCRIPT_DIR/sync-notion.py" \
  --run-clef \
  --output "$SITE_DIR/dist/data/items.json"

# 2.5 Refresh the hooking-point-check case library from what took off (never blocks publishing)
"$PYTHON_BIN" "$SCRIPT_DIR/hook-cases.py" \
  --items "$SITE_DIR/dist/data/items.json" --state "$STATE_DIR" || echo "[HOOK-CASES ERROR] refresh incomplete; see lines above"

# 3. Publish fresh items.json directly to S3 (served live by /api/items and static fallback)
"$AWS_BIN" s3 cp "$SITE_DIR/dist/data/items.json" "s3://$BUCKET/data/items.json" \
  --cache-control "no-cache, max-age=0" \
  --content-type "application/json; charset=utf-8"

# 4. Keep small copies of new post images for the 레퍼런스 tab (never blocks the sync)
"$PYTHON_BIN" "$SCRIPT_DIR/sync-ref-thumbs.py" --items "$SITE_DIR/dist/data/items.json" \
  --bucket "$BUCKET" --aws "$AWS_BIN" || echo "[REF-THUMBS ERROR] some post images were not stored"

if [ "$COLLECT_STATUS" -ne 0 ]; then
  echo "[$(date -u +%FT%TZ)] FAILED SNS daily collect (exit $COLLECT_STATUS); Notion sync and publish completed"
  exit "$COLLECT_STATUS"
fi

echo "[$(date -u +%FT%TZ)] Completed SNS daily collect & sync"
