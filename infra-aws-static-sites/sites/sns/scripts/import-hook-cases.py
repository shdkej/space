#!/usr/bin/env python3
"""Add checked Instagram reels to the hook case library.

Usage: python3 scripts/import-hook-cases.py reels.jsonl [--state DIR]
One JSON object per line: url, author, followers, views, likes, published, measured, caption,
cover (text on the first screen, may be empty), source. The cover text is the hook when there is
one; otherwise the first caption line is used. Run hook-cases.py afterwards: it applies the same
filters as for every other case, so importing a row does not make it a winner.
"""
import argparse
import importlib.util
import json
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("hook_cases", Path(__file__).with_name("hook-cases.py"))
hc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hc)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("rows", type=Path)
    ap.add_argument("--state", type=Path, default=hc.STATE_DIR)
    args = ap.parse_args()
    path = args.state / "hook-cases-raw.json"
    raw = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    added = 0
    for line in args.rows.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        text = " ".join(r["cover"].split()) or hc.first_line(r["caption"])
        added += r["url"] not in raw
        raw[r["url"]] = {
            "url": r["url"], "platform": "instagram", "text": text[:200],
            "caption": hc.first_line(r["caption"]), "text_from": "표지 글자" if r["cover"] else "캡션 첫 줄",
            "author": r["author"], "published": r["published"], "views": int(r["views"]),
            "followers": int(r["followers"]), "likes": hc.to_int(r.get("likes")) or None, "ad": bool(hc.AD.search(r["caption"])),
            "measured": r["measured"], "source": r["source"],
        }
    hc.write_json(path, raw)
    print(f"added {added}, total {len(raw)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
