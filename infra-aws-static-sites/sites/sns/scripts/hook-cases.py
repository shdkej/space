#!/usr/bin/env python3
"""Build the hooking-point-check case library: Korean first lines that really took off, and ones that did not.

Runs every morning after collect-daily.py. The yardstick is views / followers. Rows whose ratio
cannot be trusted are excluded with a reason, never silently. Nothing is scored here; the
hooking-point-check skill reads the result when the user asks to check their own line.

State (default ~/.local/state/sns-daily-collect):
  last-candidates.json   everything collect-daily.py discovered today (input)
  hook-cases-raw.json    accumulated posts with their latest metrics
  hook-cases.json        the library: winners, flops, waiting, excluded
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import statistics
import sys
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_ITEMS = SCRIPT_DIR.parent / "dist" / "data" / "items.json"
STATE_DIR = Path(os.environ.get("SNS_STATE_DIR", Path.home() / ".local/state/sns-daily-collect"))
BOARD_API = "https://sns.aws.shdkej.com/api/yt/board"
KST = timezone(timedelta(hours=9))

RULES = {
    "min_followers": 1000,        # tiny accounts make the ratio explode
    "min_age_days": 7,            # views are still moving
    "max_age_days": 730,          # today's follower count no longer describes that time
    "min_like_rate": 0.001,       # views without reactions: likely ads
    "extreme_mad": 2.5,           # log-ratio further than this many robust deviations above the median
    "winner_ratio": 10,
    "winner_min_views": 10000,
    "flop_ratio": 1,
    "flop_max_followers": 100000, # huge channels always look like flops
    "max_per_author": 2,
}
AD = re.compile(r"#\s?(?:광고|협찬|유료광고)|\((?:광고|협찬|제공)\)|유료\s?광고")


def to_int(value) -> int:
    digits = re.sub(r"[^\d]", "", str(value or ""))
    return int(digits) if digits else 0


def first_line(text: str) -> str:
    for line in (text or "").splitlines():
        line = line.strip()
        if len(line) >= 4 and not line.startswith("#"):
            return line[:200]
    return ""


def youtube_id(url: str) -> str:
    m = re.search(r"(?:v=|shorts/|youtu\.be/)([\w-]{11})", url or "")
    return m.group(1) if m else ""


def get_json(url: str):
    with urllib.request.urlopen(url, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def youtube_key() -> str:
    env = dict(os.environ)
    path = Path.home() / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            m = re.match(r"\s*(?:export\s+)?(GOG_YOUTUBE_API_KEY|YOUTUBE_API_KEY)=(.*)", line)
            if m:
                env.setdefault(m.group(1), m.group(2).strip().strip("'\""))
    return (env.get("GOG_YOUTUBE_API_KEY") or env.get("YOUTUBE_API_KEY") or "").strip()


def hydrate_youtube(ids: list[str], key: str) -> list[dict]:
    """Original title and current metrics. One quota unit per 50 ids."""
    def fetch(kind: str, part: str, wanted: list[str]) -> list[dict]:
        rows: list[dict] = []
        for n in range(0, len(wanted), 50):
            qs = urllib.parse.urlencode({"part": part, "id": ",".join(wanted[n:n + 50]), "key": key})
            rows += get_json(f"https://www.googleapis.com/youtube/v3/{kind}?{qs}").get("items", [])
        return rows

    videos = fetch("videos", "snippet,statistics", ids)
    channels = {c["id"]: c.get("statistics") or {}
                for c in fetch("channels", "statistics", sorted({v["snippet"]["channelId"] for v in videos}))}
    out = []
    for v in videos:
        snip, st = v["snippet"], v.get("statistics") or {}
        ch = channels.get(snip["channelId"], {})
        out.append({
            "url": f"https://www.youtube.com/watch?v={v['id']}",
            "platform": "youtube",
            "text": first_line(snip.get("title", "")),
            "author": snip.get("channelTitle", ""),
            "published": snip.get("publishedAt", "")[:10],
            "views": to_int(st.get("viewCount")),
            "followers": 0 if ch.get("hiddenSubscriberCount") else to_int(ch.get("subscriberCount")),
            "likes": to_int(st["likeCount"]) if "likeCount" in st else None,
            "ad": bool(AD.search(snip.get("title", "") + "\n" + snip.get("description", ""))),
        })
    return out


def is_winner(row: dict) -> bool:
    return row["ratio"] >= RULES["winner_ratio"] and row["views"] >= RULES["winner_min_views"]


def exclusion(row: dict, cutoff: float) -> str:
    if not re.search("[가-힣]", row["text"]):
        return "한글 문구 아님"
    if not row["views"] or not row["followers"]:
        return "조회수나 팔로워 수 없음"
    if row["ad"]:
        return "광고·협찬"
    if row["followers"] < RULES["min_followers"]:
        return "팔로워 1천 미만"
    age = (date.fromisoformat(row["measured"]) - date.fromisoformat(row["published"])).days
    if age > RULES["max_age_days"]:
        return "2년 넘은 글"
    if row["likes"] is not None and row["likes"] < row["views"] * RULES["min_like_rate"]:
        return "조회수에 비해 좋아요가 너무 적음"
    if row["ratio"] > cutoff:
        return "배수가 비정상으로 큼"
    # Views only grow, so a young post that already cleared the bar can count; the rest must wait.
    if age < RULES["min_age_days"] and not is_winner(row):
        return "게시 7일 미만"
    return ""


def build(rows: list[dict]) -> dict:
    for r in rows:
        r["ratio"] = round(r["views"] / r["followers"], 2) if r["followers"] else 0
    logs = [math.log10(r["ratio"]) for r in rows if r["ratio"] > 0 and r["followers"] >= RULES["min_followers"]]
    cutoff = float("inf")
    if len(logs) >= 30:
        mid = statistics.median(logs)
        spread = statistics.median(abs(x - mid) for x in logs) * 1.4826
        cutoff = round(10 ** (mid + RULES["extreme_mad"] * spread), 1)

    winners, flops, middle, waiting, excluded = [], [], 0, [], []
    per_author: Counter = Counter()
    for r in sorted(rows, key=lambda x: -x["ratio"]):
        reason = exclusion(r, cutoff)
        if reason:
            (waiting if reason == "게시 7일 미만" else excluded).append({**r, "reason": reason})
        elif is_winner(r):
            per_author[r["author"]] += 1
            if per_author[r["author"]] > RULES["max_per_author"]:
                excluded.append({**r, "reason": "같은 계정 3번째부터"})
            else:
                winners.append(r)
        elif r["ratio"] <= RULES["flop_ratio"] and r["followers"] <= RULES["flop_max_followers"]:
            flops.append(r)
        else:
            middle += 1
    return {
        "built_at": datetime.now(KST).isoformat(timespec="seconds"),
        "rules": {**RULES, "extreme_ratio": cutoff if math.isfinite(cutoff) else None},
        "counts": {"total": len(rows), "winners": len(winners), "flops": len(flops), "middle": middle,
                   "waiting": len(waiting), "excluded": dict(Counter(x["reason"] for x in excluded))},
        "winners": winners, "flops": flops, "waiting": waiting, "excluded": excluded,
    }


def write_json(path: Path, data) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    tmp.replace(path)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--items", type=Path, default=DEFAULT_ITEMS)
    parser.add_argument("--state", type=Path, default=STATE_DIR)
    args = parser.parse_args()
    today = datetime.now(KST).date().isoformat()

    raw_path = args.state / "hook-cases-raw.json"
    raw = json.loads(raw_path.read_text(encoding="utf-8")) if raw_path.exists() else {}
    cand_path = args.state / "last-candidates.json"
    candidates = json.loads(cand_path.read_text(encoding="utf-8")) if cand_path.exists() else {"date": today, "items": []}
    items = json.loads(args.items.read_text(encoding="utf-8"))["items"]
    status = 0

    # Instagram: metrics come only from the scrape itself. Threads exposes no view count.
    for c in candidates["items"]:
        if c["platform"] == "instagram" and c.get("published_at"):
            row = {
                "url": c["canonical_url"], "platform": "instagram", "text": first_line(c["raw_text"]),
                "author": c["author"], "published": c["published_at"], "views": to_int(c.get("views")),
                "followers": to_int(c.get("followers")), "likes": to_int(c.get("likes")) or None,
                "ad": bool(AD.search(c["raw_text"])), "measured": candidates["date"],
            }
            # The same reel may already be here as /reel/ or /p/, with cover text from import-hook-cases.py.
            code = c["canonical_url"].rstrip("/").rsplit("/", 1)[-1]
            known = next((u for u in raw if u.rstrip("/").endswith("/" + code)), None)
            if known and not (row["views"] and row["followers"]):
                continue
            if known and raw[known].get("text_from"):
                row = {**raw[known], **{k: row[k] for k in ("views", "followers", "likes", "measured")}}
            raw[known or row["url"]] = row

    # YouTube: ids from every place we already look, then fresh metrics for all of them.
    ids = {youtube_id(u) for u in raw} | {youtube_id(c["canonical_url"]) for c in candidates["items"]}
    ids |= {youtube_id(i["canonical_url"]) for i in items if i["platform"] == "youtube"}
    try:
        boards = [b["board_id"] for b in get_json(BOARD_API)["recent_boards"]]
        with ThreadPoolExecutor(4) as ex:
            for board in ex.map(lambda b: get_json(f"{BOARD_API}?id={urllib.parse.quote(b)}"), boards):
                ids |= {v["video_id"] for v in board["board"]["items"]}
    except Exception as err:
        print(f"[HOOK-CASES ERROR] explore boards: {type(err).__name__}")
        status = 1
    ids.discard("")
    try:
        for row in hydrate_youtube(sorted(ids), youtube_key()):
            raw[row["url"]] = {**row, "measured": today}
    except Exception as err:  # keep yesterday's metrics; the URL holds the key, so print the type only
        print(f"[HOOK-CASES ERROR] youtube metrics: {type(err).__name__}")
        status = 1

    if not raw:
        print("[HOOK-CASES ERROR] no cases; previous library kept")
        return 1
    library = build([dict(r) for r in raw.values()])
    args.state.mkdir(parents=True, exist_ok=True)
    write_json(raw_path, raw)
    if library["winners"]:
        write_json(args.state / "hook-cases.json", library)
    print(f"[HOOK-CASES] {json.dumps(library['counts'], ensure_ascii=False)}")
    return status


if __name__ == "__main__":
    sys.exit(main())
