#!/usr/bin/env python3
"""Sync Notion '소셜 미디어 콘텐츠' Threads & Instagram links into dist/data/items.json,
with optional Cloudflare Clef (@cf/cloudflare/clef) scoring and Notion write-back.

Usage:
  python3 scripts/sync-notion.py                    # Live Notion -> items.json
  python3 scripts/sync-notion.py --run-clef         # Also score unscored items via Clef
  python3 scripts/sync-notion.py --run-clef --write-notion  # Persist Clef/summary/traits back to Notion
  python3 scripts/sync-notion.py --from-raw FILE    # Reuse cached Notion+oEmbed dump
"""
from __future__ import annotations

import argparse
import concurrent.futures
import html as html_mod
import json
import os
import re
import subprocess
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

NOTION_VERSION = "2022-06-28"
DEFAULT_DB_ID = "4342859c-e195-8170-ba9d-e6ff35589d77"
CLEF_MODEL = "@cf/cloudflare/clef"
CLEF_SECRET_ID = "image-annotator/cloudflare-clef"

SCRIPT_DIR = Path(__file__).resolve().parent
SITE_DIR = SCRIPT_DIR.parent
DEFAULT_CURATED = SCRIPT_DIR / "curated_meta.json"
DEFAULT_OUT = SITE_DIR / "dist" / "data" / "items.json"

TOPIC_LABELS = {
    "minimal": "미니멀라이프",
    "ai": "AI",
    "business": "비즈니스",
    "other": "기타",
}
FIT_LABELS = {
    "high": "높음",
    "medium": "보통",
    "low": "낮음",
}
HOOK_LABELS = {
    "contrarian": "반전·역발상",
    "number": "수치·실전사례",
    "list": "리스트·도구",
    "story": "질문·공감서사",
    "visual": "비주얼·무드",
    "dm": "댓글·DM유도",
}
SUGGEST_LABELS = {
    "adopt": "채택",
    "hold": "보류",
    "pass": "패스",
}

CLEF_QUESTIONS = {
    "topic": {
        "type": "choice",
        "instructions": "이 SNS 소재가 가장 잘 속하는 핵심 주제를 고르세요.",
        "criteria": {
            "minimal": "미니멀라이프·정리·물건·공간·일상 철학",
            "ai": "AI·에이전트·자동화·프롬프트·개발 워크플로우",
            "business": "비즈니스·1인개발·마케팅·수익화·창업·콘텐츠 전략",
            "other": "위 세 주제 외 디자인·여행 등 기타",
        },
    },
    "fit": {
        "type": "choice",
        "instructions": "미니멀라이프·AI·비즈니스 콘텐츠 크리에이터가 소재로 참고할 적합도는?",
        "criteria": {
            "high": "핵심 주제와 직결되며 바로 변형해 쓸 만한 강한 각도·구조가 있음",
            "medium": "관련성은 있으나 각도나 포맷을 바꿔야 쓸 수 있음",
            "low": "핵심 주제와 거리가 멀거나 단순 일상·홍보에 가까움",
        },
    },
    "hook": {
        "type": "choice",
        "instructions": "이 게시물의 가장 강한 후킹/포맷 특징은?",
        "criteria": {
            "contrarian": "반전·역발상·통념 깨기",
            "number": "구체적 수치·실전 사례·실험",
            "list": "리스트·도구·레퍼런스 큐레이션",
            "story": "질문·공감·개인 경험 서사",
            "visual": "강한 비주얼·인터랙션·무드",
            "dm": "키워드 댓글·DM 유도 퍼널",
        },
    },
    "suggest": {
        "type": "choice",
        "instructions": "소재 판별 큐에서의 추천 판단은?",
        "criteria": {
            "adopt": "채택 — 소재 후보로 우선 검토할 가치 높음",
            "hold": "보류 — 참고용으로 남겨둘 만함",
            "pass": "패스 — 우선순위 낮거나 정보 부족",
        },
    },
}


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


def get_clef_credentials() -> tuple[str, str]:
    env = load_dotenv(Path.home() / ".env")
    acc = (os.environ.get("CLOUDFLARE_ACCOUNT_ID") or env.get("CLOUDFLARE_ACCOUNT_ID") or "").strip()
    tok = (
        os.environ.get("CLOUDFLARE_WORKERS_AI_API_TOKEN")
        or os.environ.get("CLOUDFLARE_API_TOKEN")
        or env.get("CLOUDFLARE_WORKERS_AI_API_TOKEN")
        or env.get("CLOUDFLARE_API_TOKEN")
        or ""
    ).strip()
    if acc and tok:
        return acc, tok
    aws_bin = "/home/sam/.local/bin/aws" if Path("/home/sam/.local/bin/aws").exists() else "aws"
    raw = subprocess.check_output(
        [
            aws_bin, "secretsmanager", "get-secret-value",
            "--region", "ap-northeast-2",
            "--secret-id", CLEF_SECRET_ID,
            "--query", "SecretString", "--output", "text",
        ],
        text=True,
    )
    sec = json.loads(raw)
    return sec["account"], sec["token"]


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


def evaluate_clef(item: dict, account: str, token: str) -> dict | None:
    body = {
        "model": "clef",
        "state": {
            "focus_topics": ["미니멀라이프", "AI", "비즈니스"],
            "platform": item["platform"],
            "author": item["author"],
            "format": item["format"],
            "title": item["title"],
            "content": item["content"][:800],
            "summary": item["summary"][:400],
            "traits": item["traits"][:200],
        },
        "questions": CLEF_QUESTIONS,
    }
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/{CLEF_MODEL}",
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            res = json.loads(resp.read().decode("utf-8"))
        answers = res.get("result", {}).get("answers", {})
        if not answers:
            return None
        topic_c = answers["topic"]["choice"]
        fit_c = answers["fit"]["choice"]
        hook_c = answers["hook"]["choice"]
        sug_c = answers["suggest"]["choice"]
        return {
            "topic": TOPIC_LABELS.get(topic_c, topic_c),
            "topic_code": topic_c,
            "fit": fit_c,
            "fit_label": FIT_LABELS.get(fit_c, fit_c),
            "fit_prob": round(float(answers["fit"].get("probabilities", {}).get(fit_c, 0)), 3),
            "hook": HOOK_LABELS.get(hook_c, hook_c),
            "hook_code": hook_c,
            "suggest": SUGGEST_LABELS.get(sug_c, sug_c),
            "suggest_code": sug_c,
            "confidence": round(float(answers["fit"].get("confidence", 0)), 3),
            "scored_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
    except Exception:
        return None


def format_clef_text(clef: dict) -> str:
    return (
        f"적합:{clef['fit_label']}({int(clef.get('fit_prob', 0) * 100)}%) | "
        f"주제:{clef['topic']} | 훅:{clef['hook']} | 추천:{clef['suggest']}"
    )


def parse_clef_text(text: str) -> dict | None:
    if not text or "적합:" not in text:
        return None
    m_fit = re.search(r"적합:(높음|보통|낮음)(?:\((\d+)%\))?", text)
    m_topic = re.search(r"주제:([^|]+)", text)
    m_hook = re.search(r"훅:([^|]+)", text)
    m_sug = re.search(r"추천:([^|]+)", text)
    if not m_fit:
        return None
    rev_fit = {v: k for k, v in FIT_LABELS.items()}
    fit_lbl = m_fit.group(1)
    prob = int(m_fit.group(2)) / 100.0 if m_fit.group(2) else 0.0
    return {
        "topic": m_topic.group(1).strip() if m_topic else "기타",
        "fit": rev_fit.get(fit_lbl, "medium"),
        "fit_label": fit_lbl,
        "fit_prob": round(prob, 3),
        "hook": m_hook.group(1).strip() if m_hook else "",
        "suggest": m_sug.group(1).strip() if m_sug else "보류",
    }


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


def normalize_triage_status(raw_status: str) -> str:
    s = (raw_status or "").strip()
    if s in ("채택", "보류", "패스", "미판별"):
        return s
    return "미판별"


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


def build_clean_item(raw: dict, curated_map: dict[str, dict], existing_map: dict[str, dict]) -> dict:
    canonical = raw["canonical_url"]
    cur = curated_map.get(canonical, {})
    prev = existing_map.get(canonical, {})
    eng = parse_engagement(raw.get("og_description", ""))
    author = extract_author(raw, eng)
    saved_date = (raw.get("original_created") or raw.get("written_date") or raw.get("created_time") or "")[:10]
    platform = raw["platform"]

    raw_title = (raw.get("title") or "").strip()
    og_desc = (raw.get("og_description") or "").strip()
    clean_quote = re.sub(r'^[^"]*?"', "", og_desc).rstrip('".').strip() if '"' in og_desc else og_desc
    body_clean = (raw.get("body") or "").strip()
    if body_clean.startswith("Log in") or body_clean.startswith("Log In"):
        body_clean = ""

    title = cur.get("title") or (raw_title[:80] if raw_title and raw_title != "Instagram" else f"{author} 게시물")
    content = cur.get("content") or raw.get("reason") or (clean_quote[:240] if clean_quote else body_clean[:240]) or "원문 링크에서 본문을 확인하세요."
    summary = raw.get("notion_summary") or cur.get("summary") or raw.get("reason") or (clean_quote.splitlines()[0][:110] if clean_quote else "Notion 소셜 미디어 콘텐츠에서 가져온 소재.")
    default_fmt = "릴스" if "/reel/" in canonical else ("텍스트" if platform == "threads" else "카드뉴스")
    fmt = cur.get("format") or raw.get("content_type") or default_fmt
    traits = raw.get("notion_traits") or cur.get("traits") or f"{'Threads' if platform == 'threads' else 'Instagram'} · {fmt}"
    notion_cats = raw.get("categories") or []
    category = notion_cats[0] if notion_cats else (cur.get("category") or "미분류")
    triage_status = normalize_triage_status(raw.get("status", ""))
    memo = raw.get("notion_memo") or prev.get("memo") or ""
    source_origin = raw.get("source_origin") or "수동저장"
    clef = parse_clef_text(raw.get("notion_clef", "")) or prev.get("clef")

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
        "triage_status": triage_status,
        "memo": memo,
        "source_origin": source_origin,
        "clef": clef,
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
            "status": props.get("상태", "").strip(),
            "notion_summary": props.get("요약", "").strip(),
            "notion_traits": props.get("특징", "").strip(),
            "notion_memo": props.get("판별 메모", "").strip(),
            "notion_clef": props.get("Clef 판정", "").strip(),
            "source_origin": props.get("수집 출처", "").strip(),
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


def write_back_notion(items: list[dict], token: str) -> int:
    """Persist Clef verdict, summary, traits, and default status to Notion pages."""
    def patch_one(item: dict) -> bool:
        props: dict = {
            "요약": {"rich_text": [{"type": "text", "text": {"content": item["summary"][:1900]}}]},
            "특징": {"rich_text": [{"type": "text", "text": {"content": item["traits"][:1900]}}]},
            "상태": {"select": {"name": item["triage_status"]}},
            "카테고리": {"multi_select": [{"name": item["category"]}]},
        }
        if item.get("clef"):
            props["Clef 판정"] = {
                "rich_text": [{"type": "text", "text": {"content": format_clef_text(item["clef"])}}]
            }
        try:
            notion_req(token, "PATCH", f"pages/{item['id']}", {"properties": props})
            return True
        except Exception:
            return False

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        results = list(ex.map(patch_one, items))
    return sum(1 for ok in results if ok)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db-id", default=DEFAULT_DB_ID)
    parser.add_argument("--from-raw", type=Path, default=None)
    parser.add_argument("--curated", type=Path, default=DEFAULT_CURATED)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--run-clef", action="store_true", help="Evaluate unscored items with Cloudflare Clef")
    parser.add_argument("--force-clef", action="store_true", help="Re-evaluate all items with Cloudflare Clef")
    parser.add_argument("--write-notion", action="store_true", help="Write summary/traits/Clef/status back to Notion")
    args = parser.parse_args()

    curated_map = json.loads(args.curated.read_text(encoding="utf-8")) if args.curated.exists() else {}
    existing_map: dict[str, dict] = {}
    if args.output.exists():
        prev_data = json.loads(args.output.read_text(encoding="utf-8"))
        for x in prev_data.get("items", []):
            existing_map[x["canonical_url"]] = x

    raw_items = json.loads(args.from_raw.read_text(encoding="utf-8")) if args.from_raw else fetch_from_notion(args.db_id)

    deduped: list[dict] = []
    seen: set[str] = set()
    for raw in raw_items:
        url_key = raw["canonical_url"]
        if url_key in seen:
            continue
        seen.add(url_key)
        deduped.append(build_clean_item(raw, curated_map, existing_map))

    if args.run_clef or args.force_clef:
        account, cf_token = get_clef_credentials()
        targets = [x for x in deduped if args.force_clef or not x.get("clef")]
        print(f"Scoring {len(targets)} items with Cloudflare Clef...")
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            scored = list(ex.map(lambda it: evaluate_clef(it, account, cf_token), targets))
        ok_cnt = 0
        for item, verdict in zip(targets, scored):
            if verdict:
                item["clef"] = verdict
                ok_cnt += 1
        print(f"Clef scored {ok_cnt}/{len(targets)} items.")

    if args.write_notion:
        ntok = get_notion_token()
        patched = write_back_notion(deduped, ntok)
        print(f"Wrote back to Notion: {patched}/{len(deduped)} pages.")

    deduped.sort(key=lambda x: x["saved_date"], reverse=True)

    payload = {
        "source": {
            "system": "Notion",
            "database": "소셜 미디어 콘텐츠",
            "database_id": args.db_id,
            "focus_topics": ["미니멀라이프", "AI", "비즈니스"],
            "clef_model": CLEF_MODEL,
            "synced_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "counts": {
            "total": len(deduped),
            "threads": sum(1 for x in deduped if x["platform"] == "threads"),
            "instagram": sum(1 for x in deduped if x["platform"] == "instagram"),
            "embeddable": sum(1 for x in deduped if x["oembed_ok"]),
            "clef_scored": sum(1 for x in deduped if x.get("clef")),
            "unreviewed": sum(1 for x in deduped if x["triage_status"] == "미판별"),
            "adopted": sum(1 for x in deduped if x["triage_status"] == "채택"),
            "held": sum(1 for x in deduped if x["triage_status"] == "보류"),
            "passed": sum(1 for x in deduped if x["triage_status"] == "패스"),
        },
        "items": deduped,
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.output}: {payload['counts']}")


if __name__ == "__main__":
    main()
