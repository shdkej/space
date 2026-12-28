#!/usr/bin/env python3
"""Sync Notion '소셜 미디어 콘텐츠' Threads & Instagram links into dist/data/items.json,
with live Notion Clef criteria rubric, user decision feedback, and 8-factor Clef scoring.

Usage:
  python3 scripts/sync-notion.py                           # Live Notion -> items.json
  python3 scripts/sync-notion.py --run-clef                # Score unscored items via Clef
  python3 scripts/sync-notion.py --force-clef --write-notion  # Re-score all items with latest Notion rubric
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
DEFAULT_CRITERIA_PAGE_ID = "4382859c-e195-81d8-ac9f-dab8ecdea47e"
DEFAULT_CRITERIA_PAGE_URL = "https://app.notion.com/p/SNS-Clef-4382859ce19581d8ac9fdab8ecdea47e"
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
ORIGINALITY_LABELS = {
    "fresh": "새로움",
    "adaptable": "변형가치",
    "cliche": "진부함",
}
EFFORT_LABELS = {
    "quick": "바로제작",
    "medium": "중간",
    "high": "높음",
}
BEST_FORMAT_LABELS = {
    "threads": "스레드",
    "reels": "릴스·쇼츠",
    "card": "카드뉴스",
    "blog": "블로그·글",
}
NOISE_LABELS = {
    "pure": "순수인사이트",
    "soft": "소프트홍보",
    "bait": "단순홍보·미끼",
}
SUGGEST_LABELS = {
    "adopt": "채택",
    "hold": "보류",
    "pass": "패스",
}
FIT_REASONS = {
    "high_problem": "시청자가 겪는 문제와 해결책이 구체적으로 드러남",
    "high_example": "바로 참고·변형해 볼 수 있는 구체적인 실전 사례",
    "high_result": "궁금해할 결과·실험·비교가 분명하게 제시됨",
    "medium_target": "주제는 맞지만 내 타겟·각도에 맞게 좁힐 필요 있음",
    "medium_benefit": "관심사는 겹치지만 시청자가 얻을 점이 더 선명해야 함",
    "low_other": "핵심 주제·타겟 시청자의 관심사와 거리가 있음",
    "low_evidence": "제목·본문 근거가 부족해 관련성을 확인하기 어려움",
}
CLICK_LABELS = {
    "problem": "겪는 문제의 답을 기대함",
    "outcome": "어떤 결과가 나올지 궁금함",
    "example": "구체적인 사례를 보고 싶음",
    "unclear": "누를 이유가 아직 불명확함",
}
RISK_LABELS = {
    "delay": "본론이 늦게 시작됨",
    "mismatch": "제목 기대와 내용 거리 있음",
    "context": "맥락 이해가 어려움",
    "none": "뚜렷한 이탈 요인 없음",
}

CLEF_QUESTIONS = {
    "topic": {
        "type": "choice",
        "instructions": "이 SNS 소재가 가장 잘 속하는 핵심 주제를 criteria_doc 기준으로 고르세요.",
        "criteria": {
            "minimal": "미니멀라이프·정리·물건·공간·일상 철학",
            "ai": "AI·에이전트·자동화·프롬프트·개발 워크플로우",
            "business": "비즈니스·1인개발·마케팅·수익화·창업·콘텐츠 전략",
            "other": "위 세 주제 외 디자인·여행 등 기타",
        },
    },
    "fit": {
        "type": "choice",
        "instructions": "state.criteria_doc(판별 기준 문서)와 state.user_feedback(과거 채택·패스 성향)을 엄격히 따라 이 소재의 적합도를 판정하세요.",
        "criteria": {
            "high": "criteria_doc의 채택 조건을 충족하고 user_feedback의 채택 성향과 맞음",
            "medium": "관련성이나 참고 가치는 있으나 각도·포맷 변형이 필요한 보류 수준",
            "low": "criteria_doc의 무조건 패스 조건에 해당하거나 핵심 주제와 거리가 멀음",
        },
    },
    "fit_reason": {
        "type": "choice",
        "instructions": "위 fit 판정의 가장 핵심적인 편집 근거 1가지를 고르세요. 본문 근거가 부족하면 low_evidence를 선택하세요.",
        "criteria": FIT_REASONS,
    },
    "click": {
        "type": "choice",
        "instructions": "타겟 시청자·독자가 이 제목/소재를 클릭할 가장 강한 이유는?",
        "criteria": CLICK_LABELS,
    },
    "hook": {
        "type": "choice",
        "instructions": "이 게시물의 가장 강한 후킹·포맷 특징은?",
        "criteria": {
            "contrarian": "반전·역발상·통념 깨기",
            "number": "구체적 수치·실전 사례·실험",
            "list": "리스트·도구·레퍼런스 큐레이션",
            "story": "질문·공감·개인 경험 서사",
            "visual": "강한 비주얼·인터랙션·무드",
            "dm": "키워드 댓글·DM 유도 퍼널",
        },
    },
    "originality": {
        "type": "choice",
        "instructions": "소재의 신선도와 관점 차별성은?",
        "criteria": {
            "fresh": "흔치 않은 독창적 관점·실험·구조",
            "adaptable": "익숙한 주제지만 프레이밍이나 사례가 변형할 가치 있음",
            "cliche": "어디서나 보는 뻔한 뉴스 재탕·추상적 명언·상투적 내용",
        },
    },
    "effort": {
        "type": "choice",
        "instructions": "1인 크리에이터가 이 소재를 변형 제작하는 데 드는 난이도는?",
        "criteria": {
            "quick": "글·화면녹화·간단 촬영으로 1시간 내 바로 제작 가능",
            "medium": "자료조사·정리·중간 편집이 필요함",
            "high": "특수 장비·3D·장기 로케이션 등 1인 재제작 난이도가 높음",
        },
    },
    "best_format": {
        "type": "choice",
        "instructions": "이 소재를 내 채널 콘텐츠로 변형할 때 가장 잘 어울리는 포맷은?",
        "criteria": {
            "threads": "짧은 텍스트·인사이트·토론형 스레드",
            "reels": "시각 데모·비포애프터·스토리텔링 릴스/쇼츠",
            "card": "단계별 정리·체크리스트·비교형 카드뉴스",
            "blog": "깊이 있는 분석·가이드형 블로그/뉴스레터",
        },
    },
    "noise": {
        "type": "choice",
        "instructions": "홍보성·미끼성 노이즈 정도는?",
        "criteria": {
            "pure": "본문에 구체적 인사이트·경험이 담긴 순수 콘텐츠",
            "soft": "제품·계정 소개가 섞여 있으나 내용 자체가 유익함",
            "bait": "알맹이 없이 댓글 DM 유도·단순 홍보·판매 미끼 위주",
        },
    },
    "suggest": {
        "type": "choice",
        "instructions": "criteria_doc과 user_feedback을 종합한 최종 추천 판단은?",
        "criteria": {
            "adopt": "채택 — 우선 검토·제작 후보로 추천",
            "hold": "보류 — 참고 자료로 보류",
            "pass": "패스 — 노이즈·주제 이탈·재제작 비효율로 패스",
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


def fetch_criteria_doc(notion_token: str, page_id: str = DEFAULT_CRITERIA_PAGE_ID) -> str:
    """Read live plain-text rubric from the dedicated Notion criteria page."""
    if not page_id:
        return ""
    lines: list[str] = []
    cursor = None
    try:
        while True:
            qs = f"page_size=100{f'&start_cursor={cursor}' if cursor else ''}"
            res = notion_req(notion_token, "GET", f"blocks/{page_id}/children?{qs}")
            for b in res.get("results", []):
                bt = b.get("type", "")
                if bt in (
                    "heading_1", "heading_2", "heading_3", "paragraph",
                    "bulleted_list_item", "numbered_list_item", "callout", "quote", "to_do",
                ):
                    txt = "".join(x.get("plain_text", "") for x in b.get(bt, {}).get("rich_text", [])).strip()
                    if not txt:
                        continue
                    if bt.startswith("heading_"):
                        lines.append(f"## {txt}")
                    elif bt in ("bulleted_list_item", "numbered_list_item", "to_do"):
                        lines.append(f"- {txt}")
                    else:
                        lines.append(txt)
            if not res.get("has_more"):
                break
            cursor = res.get("next_cursor")
    except Exception:
        return ""
    return "\n".join(lines)[:3200]


def build_user_feedback(items: list[dict]) -> dict:
    """Summarize recent user adopted/passed decisions so Clef adapts to real taste."""
    adopted = [x for x in items if x.get("triage_status") == "채택"][:8]
    passed = [x for x in items if x.get("triage_status") == "패스"][:8]
    def compact(it: dict) -> dict:
        row = {"title": it.get("title", "")[:80], "summary": it.get("summary", "")[:120], "traits": it.get("traits", "")[:80]}
        if it.get("memo"):
            row["memo"] = it["memo"][:120]
        return row
    return {
        "adopted_examples": [compact(x) for x in adopted],
        "passed_examples": [compact(x) for x in passed],
    }


def split_evidence_lines(text: str, max_lines: int = 8) -> dict[str, str]:
    raw = (text or "").strip()
    if not raw:
        return {}
    parts = [s.strip()[:220] for s in re.split(r"[\n]+|(?<=[.!?。])\s+", raw) if len(s.strip()) >= 8]
    return {f"line_{i}": line for i, line in enumerate(parts[:max_lines])}


def log_clef_error(message: str) -> None:
    print(f"[CLEF ERROR] {message}", flush=True)


def evaluate_clef(
    item: dict,
    account: str,
    token: str,
    criteria_doc: str = "",
    user_feedback: dict | None = None,
) -> dict | None:
    excerpt = str(item.get("captions") or item.get("content") or "").strip()
    evidence = split_evidence_lines(excerpt, max_lines=8)
    state: dict = {
        "focus_topics": ["미니멀라이프", "AI", "비즈니스"],
        "platform": item["platform"],
        "author": item["author"],
        "format": item["format"],
        "title": item["title"],
        "content": item["content"][:800],
        "summary": item["summary"][:400],
        "traits": item["traits"][:200],
    }
    if item.get("captions"):
        state["captions_30s"] = str(item["captions"])[:1000]
    if evidence:
        state["lines"] = evidence
    if item.get("likes") or item.get("comments") or item.get("views") or item.get("followers"):
        eng_payload: dict = {
            "views": item.get("views", ""),
            "likes": item.get("likes", ""),
            "comments": item.get("comments", ""),
        }
        if item.get("followers"):
            eng_payload["followers"] = item["followers"]
        if item.get("outlier_ratio") is not None:
            eng_payload["outlier_ratio"] = f"{item['outlier_ratio']}x"
        if item.get("engagement_ratio") is not None:
            eng_payload["engagement_rate"] = f"{item['engagement_ratio']}%"
        state["engagement"] = eng_payload
    if criteria_doc:
        state["criteria_doc"] = criteria_doc
    if user_feedback and (user_feedback.get("adopted_examples") or user_feedback.get("passed_examples")):
        state["user_feedback"] = user_feedback

    questions = dict(CLEF_QUESTIONS)
    if evidence:
        questions["risk"] = {
            "type": "choice",
            "instructions": "제공된 본문·도입부에서 가장 큰 이탈 요인은?",
            "criteria": RISK_LABELS,
        }
        questions["evidence"] = {
            "type": "choice",
            "instructions": "위 판정의 가장 직접적인 근거가 되는 원문 한 줄을 고르세요.",
            "criteria": {**evidence, "unknown": "해당 문장 없음"},
        }

    body = {"model": "clef", "state": state, "questions": questions}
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
            log_clef_error(f"empty answers: {json.dumps(res, ensure_ascii=False)[:300]}")
            return None
        topic_c = answers["topic"]["choice"]
        fit_c = answers["fit"]["choice"]
        fit_reason_c = answers.get("fit_reason", {}).get("choice", "")
        click_c = answers.get("click", {}).get("choice", "")
        risk_c = answers.get("risk", {}).get("choice", "")
        ev_c = answers.get("evidence", {}).get("choice", "")
        hook_c = answers["hook"]["choice"]
        orig_c = answers["originality"]["choice"]
        eff_c = answers["effort"]["choice"]
        fmt_c = answers["best_format"]["choice"]
        noise_c = answers["noise"]["choice"]
        sug_c = answers["suggest"]["choice"]
        return {
            "topic": TOPIC_LABELS.get(topic_c, topic_c),
            "topic_code": topic_c,
            "fit": fit_c,
            "fit_label": FIT_LABELS.get(fit_c, fit_c),
            "fit_prob": round(float(answers["fit"].get("probabilities", {}).get(fit_c, 0)), 3),
            "fit_reason_code": fit_reason_c,
            "fit_reason": FIT_REASONS.get(fit_reason_c, ""),
            "click_code": click_c,
            "click": CLICK_LABELS.get(click_c, ""),
            "risk_code": risk_c,
            "risk": RISK_LABELS.get(risk_c, ""),
            "evidence_quote": evidence.get(ev_c, "") if ev_c and ev_c != "unknown" else "",
            "hook": HOOK_LABELS.get(hook_c, hook_c),
            "hook_code": hook_c,
            "originality": ORIGINALITY_LABELS.get(orig_c, orig_c),
            "originality_code": orig_c,
            "effort": EFFORT_LABELS.get(eff_c, eff_c),
            "effort_code": eff_c,
            "best_format": BEST_FORMAT_LABELS.get(fmt_c, fmt_c),
            "best_format_code": fmt_c,
            "noise": NOISE_LABELS.get(noise_c, noise_c),
            "noise_code": noise_c,
            "suggest": SUGGEST_LABELS.get(sug_c, sug_c),
            "suggest_code": sug_c,
            "confidence": round(float(answers["fit"].get("confidence", 0)), 3),
            "scored_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
    except urllib.error.HTTPError as err:
        # 429 also covers the daily free allocation, which resets at 00:00 UTC (09:00 KST).
        detail = " ".join(err.read(2000).decode("utf-8", errors="replace").split())[:300]
        log_clef_error(f"HTTP {err.code}: {detail}")
        return None
    except Exception as err:
        log_clef_error(f"{type(err).__name__}: {err}")
        return None


def format_clef_text(clef: dict) -> str:
    parts = [
        f"적합:{clef['fit_label']}({int(clef.get('fit_prob', 0) * 100)}%)",
        f"주제:{clef['topic']}",
        f"훅:{clef.get('hook', '')}",
    ]
    if clef.get("originality"):
        parts.append(f"신선:{clef['originality']}")
    if clef.get("effort"):
        parts.append(f"난이도:{clef['effort']}")
    if clef.get("best_format"):
        parts.append(f"포맷:{clef['best_format']}")
    if clef.get("noise"):
        parts.append(f"노이즈:{clef['noise']}")
    parts.append(f"추천:{clef.get('suggest', '')}")
    return " | ".join(parts)


def parse_clef_text(text: str) -> dict | None:
    if not text or "적합:" not in text:
        return None
    m_fit = re.search(r"적합:(높음|보통|낮음)(?:\((\d+)%\))?", text)
    if not m_fit:
        return None
    def grab(label: str) -> str:
        m = re.search(rf"{label}:([^|]+)", text)
        return m.group(1).strip() if m else ""
    rev_fit = {v: k for k, v in FIT_LABELS.items()}
    rev_orig = {v: k for k, v in ORIGINALITY_LABELS.items()}
    rev_eff = {v: k for k, v in EFFORT_LABELS.items()}
    rev_noise = {v: k for k, v in NOISE_LABELS.items()}
    fit_lbl = m_fit.group(1)
    prob = int(m_fit.group(2)) / 100.0 if m_fit.group(2) else 0.0
    orig = grab("신선")
    eff = grab("난이도")
    bfmt = grab("포맷")
    noise = grab("노이즈")
    return {
        "topic": grab("주제") or "기타",
        "fit": rev_fit.get(fit_lbl, "medium"),
        "fit_label": fit_lbl,
        "fit_prob": round(prob, 3),
        "hook": grab("훅"),
        "originality": orig,
        "originality_code": rev_orig.get(orig, ""),
        "effort": eff,
        "effort_code": rev_eff.get(eff, ""),
        "best_format": bfmt,
        "noise": noise,
        "noise_code": rev_noise.get(noise, ""),
        "suggest": grab("추천") or "보류",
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
    if s in ("채택", "보류", "패스", "제외", "미판별"):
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


def extract_youtube_id(url: str) -> str:
    if not url:
        return ""
    parsed = urllib.parse.urlparse(url)
    host = (parsed.netloc or "").lower()
    path = parsed.path or ""
    if "youtu.be" in host:
        m = re.match(r"^/([A-Za-z0-9_-]{11})", path)
        return m.group(1) if m else ""
    if "youtube.com" in host or "youtube-nocookie.com" in host:
        qs = urllib.parse.parse_qs(parsed.query)
        if qs.get("v") and re.fullmatch(r"[A-Za-z0-9_-]{11}", qs["v"][0]):
            return qs["v"][0]
        m = re.match(r"^/(?:shorts|embed|live)/([A-Za-z0-9_-]{11})", path)
        if m:
            return m.group(1)
    return ""


def canonicalize(url: str, platform: str) -> str:
    if platform == "youtube":
        vid = extract_youtube_id(url)
        return f"https://www.youtube.com/watch?v={vid}" if vid else url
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
    if platform == "youtube":
        return bool(extract_youtube_id(url)), ""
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
    default_fmt = (
        ("쇼츠" if "/shorts/" in raw.get("url", "").lower() else "영상")
        if platform == "youtube"
        else ("릴스" if "/reel/" in canonical else ("텍스트" if platform == "threads" else "카드뉴스"))
    )
    fmt = cur.get("format") or raw.get("content_type") or default_fmt
    plat_name = {"threads": "Threads", "instagram": "Instagram", "youtube": "YouTube"}.get(platform, platform)
    traits = raw.get("notion_traits") or cur.get("traits") or f"{plat_name} · {fmt}"
    notion_cats = raw.get("categories") or []
    category = notion_cats[0] if notion_cats else (cur.get("category") or "미분류")
    triage_status = normalize_triage_status(raw.get("status", ""))
    memo = raw.get("notion_memo") or prev.get("memo") or ""
    source_origin = raw.get("source_origin") or "수동저장"
    parsed_clef = parse_clef_text(raw.get("notion_clef", ""))
    prev_clef = prev.get("clef")
    # Prefer richer structured clef object (with fit_reason/evidence) if present
    if prev_clef and prev_clef.get("fit_reason"):
        clef = prev_clef
    elif parsed_clef and parsed_clef.get("originality"):
        clef = parsed_clef
    else:
        clef = prev_clef or parsed_clef

    vid = extract_youtube_id(canonical) if platform == "youtube" else ""
    return {
        "id": raw["id"],
        "platform": platform,
        "canonical_url": canonical,
        "original_url": raw.get("url", canonical),
        "notion_url": raw.get("notion_url", ""),
        "video_id": vid,
        "author": prev.get("author") if (platform == "youtube" and prev.get("author")) else author,
        "saved_date": saved_date,
        "title": title,
        "content": content,
        "summary": summary,
        "traits": traits,
        "category": category,
        "format": fmt,
        "views": prev.get("views", ""),
        "followers": prev.get("followers", ""),
        "outlier_ratio": prev.get("outlier_ratio"),
        "engagement_ratio": prev.get("engagement_ratio"),
        "likes": eng.get("likes", "") or prev.get("likes", ""),
        "comments": eng.get("comments", "") or prev.get("comments", ""),
        "captions": prev.get("captions", ""),
        "triage_status": triage_status,
        "memo": memo,
        "use_tag": raw.get("use_tag") or "소재",
        "use_state": raw.get("use_state") or "사용 전",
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
        elif "youtube.com" in ul or "youtu.be" in ul or "youtube" in plat or "유튜브" in plat:
            platform = "youtube"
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
            "use_tag": props.get("용도", "").strip(),
            "use_state": props.get("사용 여부", "").strip(),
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
    parser.add_argument("--criteria-page-id", default=DEFAULT_CRITERIA_PAGE_ID)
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
    metrics_cache_path = Path.home() / ".local/state/sns-daily-collect/metrics-cache.json"
    if metrics_cache_path.exists():
        try:
            mcache = json.loads(metrics_cache_path.read_text(encoding="utf-8"))
            for url_k, mrow in mcache.items():
                merged = dict(existing_map.get(url_k, {}))
                for fk in ("author", "views", "followers", "outlier_ratio", "engagement_ratio", "likes", "comments", "captions", "clef"):
                    if mrow.get(fk) is not None and mrow.get(fk) != "" and not merged.get(fk):
                        merged[fk] = mrow[fk]
                existing_map[url_k] = merged
        except Exception:
            pass

    raw_items = json.loads(args.from_raw.read_text(encoding="utf-8")) if args.from_raw else fetch_from_notion(args.db_id)

    deduped: list[dict] = []
    seen: set[str] = set()
    for raw in raw_items:
        url_key = raw["canonical_url"]
        if url_key in seen:
            continue
        seen.add(url_key)
        deduped.append(build_clean_item(raw, curated_map, existing_map))

    ntok = get_notion_token()
    criteria_doc = fetch_criteria_doc(ntok, args.criteria_page_id)

    if args.run_clef or args.force_clef:
        account, cf_token = get_clef_credentials()
        feedback = build_user_feedback(deduped)
        targets = [
            x for x in deduped
            if args.force_clef or not x.get("clef") or not x["clef"].get("fit_reason")
        ]
        print(f"Scoring {len(targets)} items with Reelroom-grade Clef (criteria_len={len(criteria_doc)}, feedback={len(feedback['adopted_examples'])}/{len(feedback['passed_examples'])})...")
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            scored = list(ex.map(lambda it: evaluate_clef(it, account, cf_token, criteria_doc, feedback), targets))
        ok_cnt = 0
        for item, verdict in zip(targets, scored):
            if verdict:
                item["clef"] = verdict
                ok_cnt += 1
        print(f"Clef scored {ok_cnt}/{len(targets)} items.")

    if args.write_notion:
        patched = write_back_notion(deduped, ntok)
        print(f"Wrote back to Notion: {patched}/{len(deduped)} pages.")

    deduped.sort(key=lambda x: x["saved_date"], reverse=True)

    payload = {
        "source": {
            "system": "Notion",
            "database": "소셜 미디어 콘텐츠",
            "database_id": args.db_id,
            "criteria_page_id": args.criteria_page_id,
            "criteria_page_url": DEFAULT_CRITERIA_PAGE_URL,
            "focus_topics": ["미니멀라이프", "AI", "비즈니스"],
            "clef_model": CLEF_MODEL,
            "synced_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "counts": {
            "total": len(deduped),
            "threads": sum(1 for x in deduped if x["platform"] == "threads"),
            "instagram": sum(1 for x in deduped if x["platform"] == "instagram"),
            "youtube": sum(1 for x in deduped if x["platform"] == "youtube"),
            "embeddable": sum(1 for x in deduped if x["oembed_ok"]),
            "clef_scored": sum(1 for x in deduped if x.get("clef")),
            "unreviewed": sum(1 for x in deduped if x["triage_status"] == "미판별"),
            "adopted": sum(1 for x in deduped if x["triage_status"] == "채택"),
            "held": sum(1 for x in deduped if x["triage_status"] == "보류"),
            "passed": sum(1 for x in deduped if x["triage_status"] == "패스"),
            "excluded": sum(1 for x in deduped if x["triage_status"] == "제외"),
        },
        "items": deduped,
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.output}: {payload['counts']}")


if __name__ == "__main__":
    main()
