#!/usr/bin/env bash
set -euo pipefail

pin=$1
output=$2
read -r revision checksum < <(python3 - "$pin" <<'PY'
import json
import re
import sys
from pathlib import Path

pin = json.loads(Path(sys.argv[1]).read_text())
revision, checksum = pin['revision'], pin['sha256']
if not re.fullmatch(r'[a-f0-9]{40}', revision) or not re.fullmatch(r'[a-f0-9]{64}', checksum):
    raise SystemExit('Invalid Status release pin')
print(revision, checksum)
PY
)

temp_dir=$(mktemp -d)
trap 'rm -rf -- "$temp_dir"' EXIT
gh release download "status-$revision" --repo "$GITHUB_REPOSITORY" \
  --pattern status-web.tar.gz --dir "$temp_dir"
printf '%s  %s\n' "$checksum" "$temp_dir/status-web.tar.gz" | sha256sum --check --status

mkdir -p "$output"
# The archive uses fixed timestamps. Use extraction time so S3 sync uploads
# changed objects even when an existing object has the same size.
tar --touch --no-same-owner --no-same-permissions -xzf "$temp_dir/status-web.tar.gz" -C "$output"
for page in index.html office/index.html agents/index.html ui-material-test.html; do
    test -s "$output/$page"
done
