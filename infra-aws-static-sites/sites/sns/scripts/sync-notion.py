#!/usr/bin/env python3
"""Sync Notion '소셜 미디어 콘텐츠' Threads & Instagram links into dist/data/items.json.

Usage:
  # From live Notion API (reads NOTION_PERSONAL_API_KEY / NOTION_API_KEY from env or ~/.env):
  python3 scripts/sync-notion.py

  # Offline rebuild from a cached enriched JSON file:
  python3 scripts/sync-notion.py --from-raw /path/to/notion_enriched_raw.json
"""
from __future__ import annotations

import argparse
import concurrent.futures
import html as html_mod
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

NOTION_VERSION = "2022-06-28"
DEFAULT_DB_ID = "4342859c-e195-8170-ba9d-e6ff35589d77"

SCRIPT_DIR = Path(__file__).resolve().parent
SITE_DIR = SCRIPT_DIR.parent
DEFAULT_CURATED = SCRIPT_DIR / "curated_meta.json"
DEFAULT_OUT = SITE_DIR / "dist" / "data" / "items.json"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def load_dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        values[key.removeprefix("export ").strip()] = val.strip().strip("'").strip('"')
    return values


def get_notion_token() -> str:
    env = load_dotenv(Path.home() / ".env")
    for name in ("NOTION_PERSONAL_API_KEY", "NOTION_API_KEY", "NOTION_API_TOKEN"):
        token = os.environ.get(name) or env.get(name)
        if token:
            return token
    raise SystemExit("Missing NOTION_PERSONAL_API_KEY / NOTION_API_KEY")


def notion_req(token: str, method: str, path: str, payload: dict | None = None) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        f"https://api.notion.com/v1/{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Notion-Version": NOTION_VERSION,
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def extract_prop(prop: dict):
    t = prop.get("type")
    if t == "title":
        return "".join(x.get("plain_text", "") for x in prop.get("title", []))
    if t == "rich_text":
        return "".join(x.get("plain_text", "") for x in prop.get("rich_text", []))
    if t == "url":
        return prop.get("url") or ""
    if t == "select":
        return (prop.get("select") or {}).get("name") or ""
    if t == "status":
        return (prop.get("status") or {}).get("name") or ""
    if t == "multi_select":
        return [x.get("name") for x in prop.get("multi_select", [])]
    if t == "date":
        return (prop.get("date") or {}).get("start") or ""
    if t == "created_time":
        return prop.get("created_time") or ""
    return ""


def resolve_share_url(url: str) -> str:
    opener = urllib.request.build_opener(NoRedirect)
    cur = url
    for _ in range(4):
        if "/share/" not in cur and "l.instagram.com" not in cur:
            break
        req = urllib.request.Request(cur, headers={"User-Agent": "curl/8.5.0"})
        try:
            opener.open(req, timeout=8)
            break
        except urllib.error.HTTPError as e:
            loc = e.headers.get("Location") if e.headers else None
            if loc and loc != cur:
                cur = urllib.parse.urljoin(cur, loc)
            else:
                break
        except Exception:
            break
    return cur


def canonicalize(url: str, platform: str) -> str:
    parsed = urllib.parse.urlparse(url)
    path = parsed.path
    if platform == "instagram":
        m = re.search(r"/(p|reel|reels|tv)/([A-Za-z0-9_-]+)", path)
        if m:
            kind = "reel" if m.group(1) == "reels" else m.group(1)
            return f"https://www.instagram.com/{kind}/{m.group(2)}/"
        return f"https://www.instagram.com{path}"
    if platform == "threads":
        m = re.search(r"/@([^/]+)/post/([A-Za-z0-9_-]+)", path)
        if m:
            return f"https://www.threads.com/@{m.group(1)}/post/{m.group(2)}"
        m2 = re.search(r"/t/([A-Za-z0-9_-]+)", path)
        if m2:
            return f"https://www.threads.com/t/{m2.group(1)}"
        return f"https://www.threads.com{path}"
    return url


def fetch_oembed(url: str, platform: str) -> tuple[bool, str]:
    q = urllib.parse.quote(url, safe="")
    if platform == "instagram":
        ep = f"https://graph.facebook.com/v27.0/instagram_oembed?url={q}&omitscript=true&maxwidth=420"
    else:
        ep = f"https://graph.threads.com/v1.0/oembed?url={q}&maxwidth=420"
    req = urllib.request.Request(ep, headers={"User-Agent": "curl/8.5.0"})
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            h = re.sub(r"<script[^>]*>.*?</script>", "", data.get("html", ""), flags=re.S | re.I).strip()
            return bool(h), h
    except Exception:
        return False, ""


def fetch_og(url: str) -> tuple[str, str]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
            "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            raw = resp.read(200000).decode("utf-8", errors="replace")
        res = []
        for prop in ("og:title", "og:description"):
            m = re.search(rf'<meta[^>]+property=["\']{re.escape(prop)}["\'][^>]+content=["\']([^"\']*)["\']', raw, re.I)
            if not m:
                m = re.search(rf'<meta[^>]+content=["\']([^"\']*)["\'][^>]+property=["\']{re.escape(prop)}["\']', raw, re.I)
            res.append(html_mod.unescape(m.group(1)).strip() if m else "")
        return res[0], res[1]
    except Exception:
        return "", ""


def parse_engagement(og_desc: str) -> dict[str, str]:
    """Parse likes, comments, handle, and posted date from Instagram OG description when present."""
    info: dict[str, str] = {}
    if not og_desc:
        return info
    m = re.match(
        r"^(?:([\d.,]+[KM]?)\s+likes?,\s+([\d.,]+[KM]?)\s+comments?\s*-\s*)?([A-Za-z0-9._]+)\s*-\s*([A-Z][a-z]+\s+\d+,\s+\d{4}):",
        og_desc,
    )
    if m:
        if m.group(1):
            info["likes"] = m.group(1)
        if m.group(2):
            info["comments"] = m.group(2)
        if m.group(3):
            info["handle"] = f"@{m.group(3)}"
        if m.group(4):
            info["posted_label"] = m.group(4)
    return info


def extract_author(raw: dict, eng: dict[str, str]) -> str:
    if raw.get("author_handle"):
        return raw["author_handle"]
    if eng.get("handle"):
        return eng["handle"]
    m = re.search(r"threads\.(?:com|net)/@([^/]+)", raw.get("canonical_url", ""))
    if m:
        return f"@{m.group(1)}"
    m2 = re.search(r"Instagram의\s+(.+?)님", raw.get("title", ""))
    if m2:
        return m2.group(1).strip()
    m3 = re.search(r"Threads의\s+(.+?)님", raw.get("title", ""))
    if m3:
        return m3.group(1).strip()
    return raw.get("platform", "").capitalize()


def build_clean_item(raw: dict, curated_map: dict[str, dict]) -> dict:
    canonical = raw["canonical_url"]
    cur = curated_map.get(canonical, {})
    eng = parse_engagement(raw.get("og_description", ""))
    author = extract_author(raw, eng)
    saved_date = (raw.get("original_created") or raw.get("written_date") or raw.get("created_time") or "")[:10]
    platform = raw["platform"]

    # Fallback auto-fields for future Notion items not yet in curated_meta.json
    raw_title = (raw.get("title") or "").strip()
    og_desc = (raw.get("og_description") or "").strip()
    clean_quote = re.sub(r'^[^"]*?"', "", og_desc).rstrip('".').strip() if '"' in og_desc else og_desc
    body_clean = (raw.get("body") or "").strip()
    if body_clean.startswith("Log in") or body_clean.startswith("Log In"):
        body_clean = ""

    title = cur.get("title") or (raw_title[:80] if raw_title and raw_title != "Instagram" else f"{author} 게시물")
    content = cur.get("content") or raw.get("reason") or (clean_quote[:220] if clean_quote else body_clean[:220]) or "원문 링크에서 본문을 확인하세요."
    summary = cur.get("summary") or raw.get("reason") or (clean_quote.splitlines()[0][:110] if clean_quote else "Notion 소셜 미디어 콘텐츠에서 가져온 소재.")
    default_fmt = "릴스" if "/reel/" in canonical else ("텍스트" if platform == "threads" else "카드뉴스")
    fmt = cur.get("format") or raw.get("content_type") or default_fmt
    traits = cur.get("traits") or f"{'Threads' if platform == 'threads' else 'Instagram'} · {fmt}"
    notion_cats = raw.get("categories") or []
    category = cur.get("category") or (notion_cats[0] if notion_cats else "미분류")

    # Strip trailing oEmbed inline min-width traps only? No, keep official blockquote cleanly,
    # while storing canonical_url + oembed_ok so frontend renders official blockquote smoothly.
    return {
        "id": raw["id"],
        "platform": platform,
        "canonical_url": canonical,
        "original_url": raw.get("url", canonical),
        "notion_url": raw.get("notion_url", ""),
        "author": author,
        "saved_date": saved_date,
        "title": title,
        "content": content,
        "summary": summary,
        "traits": traits,
        "category": category,
        "format": fmt,
        "likes": eng.get("likes", ""),
        "comments": eng.get("comments", ""),
        "oembed_ok": bool(raw.get("oembed_ok")),
        "oembed_html": raw.get("oembed_html", "") if raw.get("oembed_ok") else "",
    }


def fetch_from_notion(db_id: str) -> list[dict]:
    token = get_notion_token()
    rows = []
    cursor = None
    while True:
        payload = {"page_size": 100}
        if cursor:
            payload["start_cursor"] = cursor
        res = notion_req(token, "POST", f"databases/{db_id}/query", payload)
        rows.extend(res.get("results", []))
        if not res.get("has_more"):
            break
        cursor = res.get("next_cursor")

    raw_items = []
    for r in rows:
        props = {k: extract_prop(v) for k, v in r.get("properties", {}).items()}
        url = (props.get("URL") or "").strip()
        ul = url.lower()
        plat = (props.get("플랫폼") or "").lower()
        platform = None
        if "threads.net" in ul or "threads.com" in ul or "threads" in plat or "쓰레드" in plat or "스레드" in plat:
            platform = "threads"
        elif "instagram.com" in ul or "instagram" in plat or "인스타" in plat:
            platform = "instagram"
        if not platform or not url:
            continue
        raw_items.append({
            "id": r["id"],
            "notion_url": r.get("url", ""),
            "platform": platform,
            "url": url,
            "title": props.get("제목", "").strip(),
            "reason": props.get("저장 이유", "").strip(),
            "categories": props.get("카테고리", []),
            "content_type": props.get("콘텐츠 타입", "").strip(),
            "written_date": props.get("작성일", "").strip(),
            "original_created": props.get("원본 생성일", "").strip(),
            "created_time": r.get("created_time", ""),
            "body": "",
        })

    def enrich(item: dict) -> dict:
        resolved = resolve_share_url(item["url"])
        canonical = canonicalize(resolved, item["platform"])
        item["resolved_url"] = resolved
        item["canonical_url"] = canonical
        ok, h = fetch_oembed(canonical, item["platform"])
        item["oembed_ok"] = ok
        item["oembed_html"] = h
        og_t, og_d = fetch_og(canonical)
        item["og_title"] = og_t
        item["og_description"] = og_d
        return item

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        return list(ex.map(enrich, raw_items))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db-id", default=DEFAULT_DB_ID)
    parser.add_argument("--from-raw", type=Path, default=None)
    parser.add_argument("--curated", type=Path, default=DEFAULT_CURATED)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    curated_map = json.loads(args.curated.read_text(encoding="utf-8")) if args.curated.exists() else {}
    raw_items = json.loads(args.from_raw.read_text(encoding="utf-8")) if args.from_raw else fetch_from_notion(args.db_id)

    # Deduplicate by canonical_url keeping the newest save
    deduped: list[dict] = []
    seen: set[str] = set()
    for raw in raw_items:
        url_key = raw["canonical_url"]
        if url_key in seen:
            continue
        seen.add(url_key)
        deduped.append(build_clean_item(raw, curated_map))

    deduped.sort(key=lambda x: x["saved_date"], reverse=True)

    payload = {
        "source": {
            "system": "Notion",
            "database": "소셜 미디어 콘텐츠",
            "database_id": args.db_id,
            "synced_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "counts": {
            "total": len(deduped),
            "threads": sum(1 for x in deduped if x["platform"] == "threads"),
            "instagram": sum(1 for x in deduped if x["platform"] == "instagram"),
            "embeddable": sum(1 for x in deduped if x["oembed_ok"]),
        },
        "items": deduped,
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.output}: {payload['counts']}")


if __name__ == "__main__":
    main()
