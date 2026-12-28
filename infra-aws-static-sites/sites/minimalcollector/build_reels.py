"""Build the shared room and its direct links from the published episodes."""
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
template = (ROOT / "room-template.html").read_text()
episodes = sorted(json.loads((ROOT / "episodes.json").read_text()),
                  key=lambda e: e["number"])


def write_page(path, title, fallback, entrance=False):
    html = template.replace("{{scene}}", "entrance" if entrance else "studio")
    html = html.replace("{{foyer_hidden}}", "" if entrance else "hidden")
    html = html.replace("{{room_hidden}}", "hidden" if entrance else "")
    overview = path.name == "workroom.html"
    drawers = path.name == "studio.html"
    station = "entrance" if entrance else "overview" if overview else "drawers" if drawers else "reels"
    html = (html.replace("{{station}}", station)
                .replace("{{furniture_inert}}", "" if overview else "inert")
                .replace("{{overview_nav_hidden}}", "hidden" if overview else "")
                .replace("{{overview_hidden}}", "" if overview else "hidden")
                .replace("{{drawers_hidden}}", "" if drawers else "hidden")
                .replace("{{collection_hidden}}", "" if station == "reels" else "hidden")
                .replace("{{return_url}}", "./" if overview else "workroom.html")
                .replace("{{return_text}}", "입구" if overview else "작업실"))
    path.write_text(html.replace("{{title}}", escape(title)).replace("{{fallback}}", fallback))


def media(view, label):
    """Check the files of one language and return its no-script markup."""
    html = ""
    names = [view[key] for key in ("video", "poster") if view.get("video")] + view.get("cards", [])
    for name in names:
        if not (DIST / "reels" / name).is_file():
            raise FileNotFoundError(name)
    if view.get("video"):
        html += f'<video controls preload="none" src="reels/{escape(view["video"])}"></video>'
    first = 2 if view.get("video") else 1
    for index, name in enumerate(view.get("cards", []), first):
        html += f'<img loading="lazy" width="270" src="reels/{escape(name)}" alt="{escape(label)} {index}">'
    return html


links = []
seen = set()
for episode in episodes:
    number = episode["number"]
    if not isinstance(number, int) or number < 1 or number in seen:
        raise ValueError(f"Invalid episode number {number}")
    seen.add(number)
    path = f"reels/{number:02}.html"
    title = escape(episode["title"])
    links.append(f'<li><a href="{path}">{number:02} {title}</a></li>')
    content = f"<h2>{title}</h2>"
    content += media(episode, episode["subject"])
    content += "".join(f"<p>{escape(p)}</p>" for p in episode["paragraphs"])
    en = episode.get("en")
    if en:
        content += f'<section lang="en"><h3>English · {escape(en["title"])}</h3>'
        content += media(en, en["subject"])
        content += "".join(f"<p>{escape(p)}</p>" for p in en["paragraphs"]) + "</section>"
    content += "<h3>사진·영상·음원 크레디트</h3>"
    for credit in episode.get("credits", []):
        parts = [escape(credit["text"])]
        for url, label in ((credit.get("source"), "원본 자료"), (credit.get("license"), credit.get("label"))):
            if url:
                parts.append(f'<a href="{escape(url)}">{escape(label)}</a>')
        content += "<p>" + " · ".join(parts) + "</p>"
    write_page(DIST / path, episode["title"] + " · Minimal Collector", content)

listing = '<h2>미니멀 모으기</h2><ol>' + "".join(links) + "</ol>"
write_page(DIST / "index.html", "Minimal Collector", "", entrance=True)
write_page(DIST / "workroom.html", "작업실 · Minimal Collector", '<p><a href="studio.html">서랍</a> · <a href="reels.html">미니멀 모으기</a></p>')
write_page(DIST / "studio.html", "서랍 · Minimal Collector", listing)
write_page(DIST / "reels.html", "미니멀 모으기 · Minimal Collector", listing)
(DIST / "collection.js").write_text("const episodes = " + json.dumps(episodes, ensure_ascii=False, indent=2) + ";\n")
