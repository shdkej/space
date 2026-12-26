#!/usr/bin/env python3
"""Daily SNS idea collector for 미니멀라이프 · AI · 비즈니스.

Sources (both keyword/hashtag discovery AND tracked accounts):
  - Threads: Apify webdata_labs~threads-scraper (posts from tracked accounts + keyword search)
  - Instagram: Apify apify~instagram-scraper (posts/reels from tracked accounts + hashtag search)

Pipeline:
  1. Discover fresh Threads & Instagram posts (rotating subset each day to stay well inside Apify free tier).
  2. Deduplicate against existing Notion DB ('소셜 미디어 콘텐츠') canonical URLs.
  3. Verify live public embeddability via official tokenless Meta oEmbed.
  4. Synthesize grounded Korean 제목/내용/요약/특징/카테고리 via Cloudflare Workers AI Llama 3.3 70B.
  5. Score & pre-filter via Cloudflare Clef (@cf/cloudflare/clef), keeping high/medium fit on focus topics.
  6. Insert up to daily_cap items into Notion with 상태='미판별', 수집 출처='에이전트'.

Usage:
  python3 scripts/collect-daily.py --dry-run --limit 5
  python3 scripts/collect-daily.py
"""
from __future__ import annotations

import argparse
import concurrent.futures
import html as html_mod
import importlib.util
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))

_spec = importlib.util.spec_from_file_location("sync_notion", SCRIPT_DIR / "sync-notion.py")
assert _spec and _spec.loader
sn = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(sn)

DEFAULT_SOURCES = SCRIPT_DIR / "sources.json"
THREADS_ACTOR = "webdata_labs~threads-scraper"
INSTAGRAM_ACTOR = "apify~instagram-scraper"
LLM_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"


def load_env() -> dict[str, str]:
    env = sn.load_dotenv(Path.home() / ".env")
    for k, v in os.environ.items():
        env.setdefault(k, v)
    return env


def get_cf_creds(env: dict[str, str]) -> tuple[str, str]:
    acc = env.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    tok = env.get("CLOUDFLARE_WORKERS_AI_API_TOKEN", "").strip() or env.get("CLOUDFLARE_API_TOKEN", "").strip()
    if acc and tok:
        return acc, tok
    return sn.get_clef_credentials()


def run_apify_actor(actor: str, payload: dict, token: str, max_wait: int = 90) -> list[dict]:
    """Start an Apify actor run, poll until completion, and return dataset items."""
    start_req = urllib.request.Request(
        f"https://api.apify.com/v2/acts/{actor}/runs?token={token}",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(start_req, timeout=20) as resp:
        run = json.loads(resp.read().decode("utf-8"))["data"]
    run_id = run["id"]
    deadline = time.time() + max_wait
    status = run.get("status", "RUNNING")
    dataset_id = run.get("defaultDatasetId", "")

    while status in ("READY", "RUNNING") and time.time() < deadline:
        time.sleep(3)
        with urllib.request.urlopen(
            f"https://api.apify.com/v2/actor-runs/{run_id}?token={token}", timeout=15
        ) as resp:
            run = json.loads(resp.read().decode("utf-8"))["data"]
        status = run.get("status", "")
        dataset_id = run.get("defaultDatasetId", dataset_id)

    if status != "SUCCEEDED" or not dataset_id:
        print(f"  WARN: Apify {actor} ended with status={status}", file=sys.stderr)
        return []

    with urllib.request.urlopen(
        f"https://api.apify.com/v2/datasets/{dataset_id}/items?token={token}&limit=60", timeout=20
    ) as resp:
        return json.loads(resp.read().decode("utf-8"))


def collect_threads(sources: dict, day_seed: int, apify_token: str) -> list[dict]:
    results: list[dict] = []

    # A. Rotating tracked Threads accounts (4 accounts/day, latest 3 posts each)
    accounts = [a.lstrip("@") for a in sources.get("accounts", {}).get("threads", [])]
    if accounts:
        start = (day_seed * 4) % len(accounts)
        picked = [accounts[(start + i) % len(accounts)] for i in range(min(4, len(accounts)))]
        print(f"Threads tracked accounts: {picked}")
        try:
            rows = run_apify_actor(
                THREADS_ACTOR,
                {"usernames": picked, "maxPosts": 3, "mode": "posts", "includeProfile": True},
                apify_token,
            )
            results.extend(rows)
        except Exception as err:
            print(f"  WARN: Threads account scrape failed: {err}", file=sys.stderr)

    # B. Threads keyword search (1 query per focus topic)
    kw_map = sources.get("keywords", {})
    search_queries = []
    for topic in ("미니멀라이프", "AI", "비즈니스"):
        phrases = kw_map.get(topic) or []
        if phrases:
            search_queries.append(phrases[day_seed % len(phrases)])
    if search_queries:
        print(f"Threads keyword search: {search_queries}")
        try:
            rows = run_apify_actor(
                THREADS_ACTOR,
                {"searchQueries": search_queries, "maxPosts": 5, "mode": "search", "includeProfile": False},
                apify_token,
            )
            results.extend(rows)
        except Exception as err:
            print(f"  WARN: Threads search failed: {err}", file=sys.stderr)

    followers_by_user: dict[str, int] = {}
    for row in results:
        if row.get("type") == "profile":
            uname = (row.get("username") or "").lstrip("@").lower()
            fc = row.get("followerCount") or row.get("followersCount") or row.get("followers")
            if uname and str(fc or "").isdigit() and int(fc) > 0:
                followers_by_user[uname] = int(fc)

    candidates: list[dict] = []
    for row in results:
        if row.get("type") == "profile" or row.get("isReply") or row.get("isRepost"):
            continue
        url = (row.get("url") or "").strip()
        text = (row.get("text") or "").strip()
        if not url or not re.search(r"threads\.(?:com|net)/@[^/]+/post/", url):
            continue
        if len(text) < 25:
            continue
        canon = sn.canonicalize(url, "threads")
        user = (row.get("username") or "").lstrip("@")
        like_cnt = int(row["likeCount"]) if str(row.get("likeCount", "")).isdigit() else 0
        foll = followers_by_user.get(user.lower())
        er = round(like_cnt / foll * 100, 2) if (foll and foll > 0 and like_cnt > 0) else None
        candidates.append({
            "platform": "threads",
            "canonical_url": canon,
            "author": f"@{user}" if user else "Threads",
            "format": "텍스트",
            "raw_text": text[:1200],
            "followers": f"{foll:,}" if foll else "",
            "engagement_ratio": er,
            "likes": str(like_cnt) if like_cnt else "",
            "comments": str(row.get("replyCount") or "") if row.get("replyCount") else "",
            "published_at": str(row.get("date") or "")[:10],
        })
    return candidates


def collect_instagram(sources: dict, day_seed: int, apify_token: str) -> list[dict]:
    direct_urls: list[str] = []

    # A. Rotating tracked Instagram accounts (3 accounts/day)
    accounts = [a.lstrip("@") for a in sources.get("accounts", {}).get("instagram", [])]
    if accounts:
        start = (day_seed * 3) % len(accounts)
        picked = [accounts[(start + i) % len(accounts)] for i in range(min(3, len(accounts)))]
        print(f"Instagram tracked accounts: {picked}")
        direct_urls.extend(f"https://www.instagram.com/{u}/" for u in picked)

    # B. Rotating hashtag per focus topic (1 tag per topic)
    tag_map = sources.get("instagram_hashtags", {})
    picked_tags = []
    for topic in ("미니멀라이프", "AI", "비즈니스"):
        tags = tag_map.get(topic) or []
        if tags:
            tag = tags[day_seed % len(tags)].lstrip("#")
            picked_tags.append(tag)
            direct_urls.append(f"https://www.instagram.com/explore/tags/{urllib.parse.quote(tag)}/")
    if picked_tags:
        print(f"Instagram hashtags: {picked_tags}")

    if not direct_urls:
        return []

    try:
        rows = run_apify_actor(
            INSTAGRAM_ACTOR,
            {
                "directUrls": direct_urls,
                "resultsType": "posts",
                "resultsLimit": 3,
                "addParentData": True,
            },
            apify_token,
            max_wait=110,
        )
    except Exception as err:
        print(f"  WARN: Instagram scrape failed: {err}", file=sys.stderr)
        return []

    candidates: list[dict] = []
    for row in rows:
        url = (row.get("url") or "").strip()
        short = (row.get("shortCode") or "").strip()
        is_video = row.get("type") == "Video" or bool(row.get("videoUrl"))
        if not url and short:
            url = f"https://www.instagram.com/{'reel' if is_video else 'p'}/{short}/"
        if not url or not re.search(r"instagram\.com/(?:p|reel)/", url):
            continue
        caption = (row.get("caption") or "").strip()
        if len(caption) < 20:
            continue
        canon = sn.canonicalize(url, "instagram")
        user = (row.get("ownerUsername") or "").lstrip("@")
        parent = row.get("parent") if isinstance(row.get("parent"), dict) else {}
        meta = row.get("metaData") if isinstance(row.get("metaData"), dict) else {}
        meta_foll = meta.get("followersCount") if meta.get("username") == user else None  # account pages only, not hashtags
        raw_foll = row.get("ownerFollowersCount") or parent.get("followersCount") or row.get("followersCount") or meta_foll
        foll = int(raw_foll) if str(raw_foll or "").isdigit() and int(raw_foll) > 0 else None
        like_cnt = int(row["likesCount"]) if (isinstance(row.get("likesCount"), int) and row["likesCount"] > 0) else 0
        play_cnt = int(row["videoPlayCount"]) if (isinstance(row.get("videoPlayCount"), int) and row["videoPlayCount"] > 0) else 0
        outlier = round(play_cnt / foll, 2) if (foll and play_cnt > 0) else None
        er = round(like_cnt / foll * 100, 2) if (foll and like_cnt > 0) else None
        candidates.append({
            "platform": "instagram",
            "canonical_url": canon,
            "author": f"@{user}" if user else "Instagram",
            "format": "릴스" if ("/reel/" in canon or is_video) else "카드뉴스",
            "raw_text": caption[:1200],
            "views": f"{play_cnt:,}" if play_cnt else "",
            "followers": f"{foll:,}" if foll else "",
            "outlier_ratio": outlier,
            "engagement_ratio": er,
            "likes": str(like_cnt) if like_cnt else "",
            "comments": str(row.get("commentsCount") or "") if row.get("commentsCount") and row.get("commentsCount") > 0 else "",
            "published_at": str(row.get("timestamp") or "")[:10],
        })
    return candidates


def fetch_youtube_captions_30s(video_id: str) -> str:
    """Best-effort local extraction of first 30s YouTube captions without external packages."""
    try:
        req = urllib.request.Request(
            f"https://www.youtube.com/watch?v={video_id}&hl=ko",
            headers={
                "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
                "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
            },
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            page = resp.read(700000).decode("utf-8", errors="replace")
        m = re.search(r'"captionTracks"\s*:\s*(\[.*?\])', page)
        if not m:
            return ""
        tracks = json.loads(m.group(1))
        if not tracks:
            return ""
        chosen = None
        for lang in ("ko", "en"):
            chosen = next((t for t in tracks if str(t.get("languageCode", "")).startswith(lang)), None)
            if chosen:
                break
        chosen = chosen or tracks[0]
        base_url = chosen.get("baseUrl", "")
        if not base_url:
            return ""
        with urllib.request.urlopen(urllib.request.Request(base_url, headers={"User-Agent": "Mozilla/5.0"}), timeout=8) as resp:
            xml_raw = resp.read(300000)
        root = ET.fromstring(xml_raw)
        lines: list[str] = []
        for elem in root.findall(".//text"):
            start = float(elem.attrib.get("start", "999"))
            if start >= 30.0:
                continue
            txt = html_mod.unescape("".join(elem.itertext())).replace("\n", " ").strip()
            if txt:
                lines.append(txt)
        return "\n".join(lines)[:1500]
    except Exception:
        return ""


def collect_youtube(sources: dict, day_seed: int, yt_key: str) -> list[dict]:
    if not yt_key:
        return []
    since = (datetime.now(timezone.utc) - timedelta(days=90)).strftime("%Y-%m-%dT%H:%M:%SZ")
    kw_map = sources.get("keywords", {})
    queries: list[str] = []
    for topic in ("미니멀라이프", "AI", "비즈니스"):
        phrases = kw_map.get(topic) or []
        if phrases:
            queries.append(phrases[day_seed % len(phrases)])
    if not queries:
        return []
    print(f"YouTube keyword search: {queries}")
    video_ids: list[str] = []
    seen: set[str] = set()
    for q in queries:
        try:
            qs = urllib.parse.urlencode({
                "part": "snippet",
                "type": "video",
                "q": q,
                "maxResults": 6,
                "publishedAfter": since,
                "order": "viewCount",
                "key": yt_key,
            })
            with urllib.request.urlopen(f"https://www.googleapis.com/youtube/v3/search?{qs}", timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            for it in data.get("items", []):
                vid = ((it.get("id") or {}).get("videoId") or "").strip()
                if vid and vid not in seen:
                    seen.add(vid)
                    video_ids.append(vid)
        except Exception as err:
            print(f"  WARN: YouTube search '{q}' failed: {err}", file=sys.stderr)
    if not video_ids:
        return []
    try:
        qs = urllib.parse.urlencode({
            "part": "snippet,statistics,contentDetails",
            "id": ",".join(video_ids[:20]),
            "key": yt_key,
        })
        with urllib.request.urlopen(f"https://www.googleapis.com/youtube/v3/videos?{qs}", timeout=12) as resp:
            rows = json.loads(resp.read().decode("utf-8")).get("items", [])
    except Exception as err:
        print(f"  WARN: YouTube video hydration failed: {err}", file=sys.stderr)
        return []

    ch_ids = list({((r.get("snippet") or {}).get("channelId") or "").strip() for r in rows} - {""})
    subs_map: dict[str, int] = {}
    if ch_ids:
        try:
            cqs = urllib.parse.urlencode({"part": "statistics", "id": ",".join(ch_ids[:50]), "key": yt_key})
            with urllib.request.urlopen(f"https://www.googleapis.com/youtube/v3/channels?{cqs}", timeout=10) as resp:
                for crow in json.loads(resp.read().decode("utf-8")).get("items", []):
                    cst = crow.get("statistics") or {}
                    if not cst.get("hiddenSubscriberCount") and str(cst.get("subscriberCount", "")).isdigit():
                        subs_map[crow["id"]] = int(cst["subscriberCount"])
        except Exception:
            pass

    candidates: list[dict] = []
    for row in rows:
        vid = row.get("id", "")
        snip = row.get("snippet") or {}
        stats = row.get("statistics") or {}
        dur = (row.get("contentDetails") or {}).get("duration", "")
        m_dur = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", dur)
        dur_sec = (int(m_dur.group(1) or 0) * 3600 + int(m_dur.group(2) or 0) * 60 + int(m_dur.group(3) or 0)) if m_dur else 0
        title = html_mod.unescape(snip.get("title") or "").strip()
        desc = (snip.get("description") or "").strip()
        channel = html_mod.unescape(snip.get("channelTitle") or "YouTube").strip()
        ch_id = (snip.get("channelId") or "").strip()
        captions = fetch_youtube_captions_30s(vid)
        raw_text = f"{title}\n\n[첫 30초 자막]\n{captions}\n\n[설명]\n{desc[:500]}" if captions else f"{title}\n\n{desc[:900]}"
        views = int(stats["viewCount"]) if str(stats.get("viewCount", "")).isdigit() else 0
        subs = subs_map.get(ch_id)
        outlier = round(views / subs, 2) if (subs and subs > 0 and views > 0) else None
        candidates.append({
            "platform": "youtube",
            "canonical_url": f"https://www.youtube.com/watch?v={vid}",
            "video_id": vid,
            "author": channel,
            "format": "쇼츠" if 0 < dur_sec <= 65 else "영상",
            "raw_text": raw_text[:1400],
            "captions": captions,
            "views": f"{views:,}" if views else "",
            "followers": f"{subs:,}" if subs else "",
            "outlier_ratio": outlier,
            "likes": str(stats.get("likeCount") or ""),
            "comments": str(stats.get("commentCount") or ""),
            "published_at": str(snip.get("publishedAt") or "")[:10],
        })
    return candidates


def fetch_existing_notion_urls(notion_token: str, db_id: str) -> set[str]:
    existing: set[str] = set()
    cursor = None
    while True:
        payload: dict = {"page_size": 100}
        if cursor:
            payload["start_cursor"] = cursor
        res = sn.notion_req(notion_token, "POST", f"databases/{db_id}/query", payload)
        for row in res.get("results", []):
            url = (row.get("properties", {}).get("URL", {}).get("url") or "").strip()
            if not url:
                continue
            ul = url.lower()
            if "threads." in ul:
                existing.add(sn.canonicalize(url, "threads"))
            elif "instagram." in ul:
                existing.add(sn.canonicalize(url, "instagram"))
            elif "youtube." in ul or "youtu.be" in ul:
                existing.add(sn.canonicalize(url, "youtube"))
            existing.add(url)
        if not res.get("has_more"):
            break
        cursor = res.get("next_cursor")
    return existing


def synthesize_korean_meta(cand: dict, cf_account: str, cf_token: str) -> dict:
    snippet = (
        f"플랫폼: {cand['platform']}\n"
        f"작성자: {cand['author']}\n"
        f"형식: {cand['format']}\n"
        f"본문:\n{cand['raw_text'][:900]}"
    )
    system_prompt = (
        "너는 미니멀라이프·AI·비즈니스 콘텐츠 크리에이터를 돕는 소재 큐레이터다. "
        "주어진 실제 SNS 게시물 본문만 근거로 삼아(없는 사실을 지어내지 말 것) 반드시 JSON 객체만 출력하라. "
        "키: title(간결한 한국어 제목 45자 이내), content(게시물 핵심 내용 1~2문장), "
        "summary(콘텐츠 소재로 활용할 핵심 인사이트 1문장), traits('A · B' 형식의 포맷/후킹 특징 2개), "
        "category(다음 중 하나만: 미니멀라이프, AI, 비즈니스, 디자인·웹·공간, 콘텐츠·마케팅, 1인개발·창업, 라이프·에세이)."
    )
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{cf_account}/ai/run/{LLM_MODEL}",
        data=json.dumps({
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": snippet},
            ],
            "max_tokens": 360,
            "temperature": 0.2,
        }).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {cf_token}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            res = json.loads(resp.read().decode("utf-8"))
        raw_out = res.get("result", {}).get("response", "")
        if isinstance(raw_out, dict):
            parsed = raw_out
        else:
            m = re.search(r"\{.*\}", str(raw_out), re.S)
            parsed = json.loads(m.group(0)) if m else {}
        if parsed.get("title") and parsed.get("summary"):
            return parsed
    except Exception:
        pass

    first_line = cand["raw_text"].splitlines()[0][:55]
    return {
        "title": first_line or f"{cand['author']} 게시물",
        "content": cand["raw_text"][:220],
        "summary": first_line[:110] or "SNS 수집 소재",
        "traits": f"{'Threads' if cand['platform'] == 'threads' else 'Instagram'} · {cand['format']}",
        "category": "비즈니스",
    }


def insert_notion_page(item: dict, notion_token: str, db_id: str) -> str:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    plat_ko = {"threads": "쓰레드", "instagram": "인스타그램", "youtube": "유튜브"}.get(item["platform"], "쓰레드")
    content_type = "동영상" if item["format"] in ("릴스", "쇼츠", "영상") else ("텍스트" if item["platform"] == "threads" else "사진")
    props: dict = {
        "제목": {"title": [{"type": "text", "text": {"content": item["title"][:180]}}]},
        "URL": {"url": item["canonical_url"]},
        "플랫폼": {"select": {"name": plat_ko}},
        "콘텐츠 타입": {"select": {"name": content_type}},
        "카테고리": {"multi_select": [{"name": item["category"]}]},
        "저장 이유": {"rich_text": [{"type": "text", "text": {"content": item["content"][:1900]}}]},
        "요약": {"rich_text": [{"type": "text", "text": {"content": item["summary"][:1900]}}]},
        "특징": {"rich_text": [{"type": "text", "text": {"content": item["traits"][:1900]}}]},
        "Clef 판정": {"rich_text": [{"type": "text", "text": {"content": sn.format_clef_text(item["clef"])}}]},
        "상태": {"select": {"name": "미판별"}},
        "수집 출처": {"select": {"name": "에이전트"}},
        "원본 생성일": {"date": {"start": now_iso}},
    }
    if item.get("published_at") and re.fullmatch(r"\d{4}-\d{2}-\d{2}", item["published_at"]):
        props["작성일"] = {"date": {"start": item["published_at"]}}
    res = sn.notion_req(notion_token, "POST", "pages", {"parent": {"database_id": db_id}, "properties": props})
    return res.get("id", "")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sources", type=Path, default=DEFAULT_SOURCES)
    parser.add_argument("--db-id", default=sn.DEFAULT_DB_ID)
    parser.add_argument("--limit", type=int, default=None, help="Override daily_cap")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--receipt", type=Path, default=None)
    args = parser.parse_args()

    env = load_env()
    apify_token = env.get("APIFY_TOKEN", "").strip()
    if not apify_token:
        raise SystemExit("APIFY_TOKEN is required")
    notion_token = sn.get_notion_token()
    cf_account, cf_token = get_cf_creds(env)

    sources = json.loads(args.sources.read_text(encoding="utf-8"))
    daily_cap = args.limit if args.limit is not None else int(sources.get("daily_cap", 10))
    day_seed = datetime.now(timezone.utc).toordinal()

    yt_key = (env.get("GOG_YOUTUBE_API_KEY") or env.get("YOUTUBE_API_KEY") or "").strip()

    # 1. Discover Threads + Instagram + YouTube concurrently
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        fut_th = ex.submit(collect_threads, sources, day_seed, apify_token)
        fut_ig = ex.submit(collect_instagram, sources, day_seed, apify_token)
        fut_yt = ex.submit(collect_youtube, sources, day_seed, yt_key)
        raw_cands = fut_th.result() + fut_ig.result() + fut_yt.result()

    # Deduplicate within batch
    by_url: dict[str, dict] = {}
    for c in raw_cands:
        by_url.setdefault(c["canonical_url"], c)
    discovered = list(by_url.values())
    print(f"Discovered {len(discovered)} unique posts (Threads={sum(1 for x in discovered if x['platform']=='threads')}, IG={sum(1 for x in discovered if x['platform']=='instagram')}, YT={sum(1 for x in discovered if x['platform']=='youtube')}).")

    # Everything discovered, including what Clef drops later, feeds hook-cases.py
    if args.receipt and not args.dry_run:
        keep = ("platform", "canonical_url", "author", "raw_text", "views", "followers", "likes", "published_at")
        args.receipt.parent.mkdir(parents=True, exist_ok=True)
        (args.receipt.parent / "last-candidates.json").write_text(json.dumps({
            "date": datetime.now(timezone(timedelta(hours=9))).date().isoformat(),
            "items": [{k: c.get(k, "") for k in keep} for c in discovered],
        }, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    # 2. Deduplicate against live Notion DB
    existing = fetch_existing_notion_urls(notion_token, args.db_id)
    # Posts collected before stay out even after the user deletes them from Notion
    metrics_cache_path = (args.receipt.parent / "metrics-cache.json") if args.receipt else (Path.home() / ".local/state/sns-daily-collect/metrics-cache.json")
    metrics_cache: dict[str, dict] = {}
    if metrics_cache_path.exists():
        try:
            metrics_cache = json.loads(metrics_cache_path.read_text(encoding="utf-8"))
        except Exception:
            metrics_cache = {}
    existing |= set(metrics_cache)
    fresh = [c for c in discovered if c["canonical_url"] not in existing]
    print(f"After Notion dedup: {len(fresh)} new candidates.")

    # 3. Verify live public embeddability via Meta oEmbed
    def check_oembed(c: dict) -> dict | None:
        ok, _ = sn.fetch_oembed(c["canonical_url"], c["platform"])
        return c if ok else None

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        verified = [x for x in ex.map(check_oembed, fresh[:35]) if x is not None]
    print(f"Embeddable via oEmbed: {len(verified)}/{min(len(fresh), 35)}")

    # 4. Synthesize Korean metadata + 8-factor Clef pre-filter using live Notion criteria & user feedback
    criteria_page_id = sources.get("criteria_page_id") or sn.DEFAULT_CRITERIA_PAGE_ID
    criteria_doc = sn.fetch_criteria_doc(notion_token, criteria_page_id)
    prev_out = SCRIPT_DIR.parent / "dist" / "data" / "items.json"
    prev_items = json.loads(prev_out.read_text(encoding="utf-8")).get("items", []) if prev_out.exists() else []
    user_feedback = sn.build_user_feedback(prev_items)
    print(f"Loaded Notion criteria_doc ({len(criteria_doc)} chars) & feedback ({len(user_feedback['adopted_examples'])}/{len(user_feedback['passed_examples'])}).")

    def analyze(c: dict) -> dict | None:
        meta = synthesize_korean_meta(c, cf_account, cf_token)
        c.update({
            "title": meta["title"],
            "content": meta["content"],
            "summary": meta["summary"],
            "traits": meta["traits"],
            "category": meta["category"],
        })
        verdict = sn.evaluate_clef(c, cf_account, cf_token, criteria_doc, user_feedback)
        if not verdict:
            return None
        c["clef"] = verdict
        return c

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        analyzed = [x for x in ex.map(analyze, verified) if x is not None]

    # Keep only high/medium fit on focus topics AND drop blatant bait/spam noise
    kept = [
        x for x in analyzed
        if x["clef"]["fit"] in ("high", "medium")
        and x["clef"]["topic"] in ("미니멀라이프", "AI", "비즈니스")
        and x["clef"].get("noise_code") != "bait"
    ]
    kept.sort(key=lambda x: (1 if x["clef"]["fit"] == "high" else 0, x["clef"].get("fit_prob", 0)), reverse=True)
    selected = kept[:daily_cap]
    print(f"Clef pre-filter kept {len(kept)}/{len(analyzed)} -> selected {len(selected)} (cap={daily_cap}).")
    clef_failed = len(verified) - len(analyzed)
    if clef_failed:
        print(f"Clef failed to score {clef_failed}/{len(verified)} candidates.")

    inserted: list[dict] = []

    for item in selected:
        if args.dry_run:
            print(f"  [DRY-RUN] {item['platform'][:2].upper()} | {item['clef']['topic']} | 적합:{item['clef']['fit_label']}({int(item['clef']['fit_prob']*100)}%) | {item['title']} -> {item['canonical_url']}")
            inserted.append({"canonical_url": item["canonical_url"], "title": item["title"], "clef": item["clef"], "dry_run": True})
        else:
            page_id = insert_notion_page(item, notion_token, args.db_id)
            print(f"  [ADDED] {page_id} | {item['clef']['topic']} | 적합:{item['clef']['fit_label']} | {item['title']}")
            metrics_cache[item["canonical_url"]] = {
                "author": item.get("author", ""),
                "views": item.get("views", ""),
                "followers": item.get("followers", ""),
                "outlier_ratio": item.get("outlier_ratio"),
                "engagement_ratio": item.get("engagement_ratio"),
                "likes": item.get("likes", ""),
                "comments": item.get("comments", ""),
                "captions": item.get("captions", ""),
                "clef": item.get("clef"),
            }
            inserted.append({
                "page_id": page_id,
                "canonical_url": item["canonical_url"],
                "title": item["title"],
                "followers": item.get("followers", ""),
                "outlier_ratio": item.get("outlier_ratio"),
                "engagement_ratio": item.get("engagement_ratio"),
                "clef": item["clef"],
            })

    if not args.dry_run and metrics_cache:
        metrics_cache_path.parent.mkdir(parents=True, exist_ok=True)
        metrics_cache_path.write_text(json.dumps(metrics_cache, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    receipt = {
        "ran_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "dry_run": args.dry_run,
        "discovered": len(discovered),
        "fresh": len(fresh),
        "verified_embeddable": len(verified),
        "clef_scored": len(analyzed),
        "clef_failed": clef_failed,
        "clef_kept": len(kept),
        "inserted_count": len(inserted),
        "inserted": inserted,
    }
    if args.receipt:
        args.receipt.parent.mkdir(parents=True, exist_ok=True)
        args.receipt.write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if verified and not analyzed:
        sys.exit(f"[FAILED] Clef scored 0/{len(verified)} candidates; see [CLEF ERROR] lines above.")


if __name__ == "__main__":
    main()
