"""Generate the public archive and stable episode pages from episodes.json."""
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
episodes = sorted(json.loads((ROOT / "episodes.json").read_text()), key=lambda e: (not e.get("featured", False), -e["number"]))


def page(title, content, prefix=""):
    return f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · Minimal Collector</title>
<link rel="stylesheet" href="{prefix}style.css"><link rel="stylesheet" href="{prefix}reels.css"></head>
<body class="archive"><header><a class="brand" href="{prefix}index.html">Minimal Collector</a>
<nav aria-label="메뉴"><a href="{prefix}studio.html">서랍</a><a href="{prefix}reels.html">미니멀 모으기</a></nav></header>
<main>{content}</main></body></html>
"""


rows = []
seen = set()
for episode in episodes:
    number = episode["number"]
    if number in seen or not isinstance(number, int) or number < 1:
        raise ValueError(f"Invalid episode number {number}")
    seen.add(number)
    label = f"{number:02}"
    title, subject, category = (escape(episode[k]) for k in ("title", "subject", "category"))
    video = episode.get("video")
    status = "영상과 글" if video else "글"
    rows.append(f'<li><a href="reels/{label}.html"><span class="number">{label}</span>'
                f'<span><small>{subject}</small><strong>{title}</strong></span>'
                f'<span class="format">{status} ↗</span></a></li>')
    player = ""
    if video:
        for asset in (video, episode["poster"]):
            if not (DIST / "reels" / asset).is_file():
                raise FileNotFoundError(asset)
        player = (f'<video controls playsinline preload="none" poster="{escape(episode["poster"])}" '
                  f'aria-label="{subject} 릴스" src="{escape(video)}"></video>')
    paragraphs = "".join(f"<p>{escape(p)}</p>" for p in episode["paragraphs"])
    credit = ""
    for item in episode.get("credits", []):
        credit += (f'<div>{escape(item["text"])} <a href="{escape(item["source"])}">사진 원본</a> · '
                   f'<a href="{escape(item["license"])}">{escape(item["label"])}</a></div>')
    if credit:
        credit = f"<footer>{credit}</footer>"
    content = f"""<a class="back" href="../reels.html">← 전체 목록</a>
<article class="{'with-video' if video else 'text-only'}">{player}<div class="copy">
<p class="meta">미니멀 모으기 {label} / {category}</p><h1>{title}</h1>
<h2>{subject}</h2>{paragraphs}{credit}</div></article>"""
    (DIST / "reels" / f"{label}.html").write_text(page(title, content, "../"))

intro = f"""<section class="intro"><h1>미니멀 모으기</h1>
<p>일상에서 미니멀리즘을 발견할 때마다 하나씩 모아 소개합니다.</p></section>
<div class="count">모은 기록 {len(rows)}편 / 목표 100편</div>
<ol class="entries">{''.join(rows)}</ol>"""
(DIST / "reels.html").write_text(page("미니멀 모으기", intro))
