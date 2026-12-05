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
    if episode.get("video"):
        for key in ("video", "poster"):
            if not (DIST / "reels" / episode[key]).is_file():
                raise FileNotFoundError(episode[key])
        content += f'<video controls preload="none" src="reels/{escape(episode["video"])}"></video>'
    content += "".join(f"<p>{escape(p)}</p>" for p in episode["paragraphs"])
    for credit in episode.get("credits", []):
        content += (f'<p>{escape(credit["text"])} <a href="{escape(credit["source"])}">사진 원본</a> · '
                    f'<a href="{escape(credit["license"])}">{escape(credit["label"])}</a></p>')
    write_page(DIST / path, episode["title"] + " · Minimal Collector", content)

listing = '<h2>미니멀 모으기</h2><ol>' + "".join(links) + "</ol>"
write_page(DIST / "index.html", "Minimal Collector", "", entrance=True)
write_page(DIST / "workroom.html", "작업실 · Minimal Collector", '<p><a href="studio.html">서랍</a> · <a href="reels.html">미니멀 모으기</a></p>')
write_page(DIST / "studio.html", "서랍 · Minimal Collector", listing)
write_page(DIST / "reels.html", "미니멀 모으기 · Minimal Collector", listing)
(DIST / "collection.js").write_text("const episodes = " + json.dumps(episodes, ensure_ascii=False, indent=2) + ";\n")
