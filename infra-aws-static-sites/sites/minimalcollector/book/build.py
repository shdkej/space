"""Build the book, its two reading surfaces, and the local question index."""
import html
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "dist/books/next-home"
BOOK = json.loads((ROOT / "manuscript.json").read_text())
TITLE = BOOK["title"]
CHAPTERS = BOOK["chapters"]
CREATOR = "미니멀모음"
EDITION = "2026년 12월 9일  ·  디지털 초판"
ID = "urn:uuid:c4fc1939-671b-4656-b469-8c472a5b1991"
ESC = html.escape

def linkify(value):
    escaped = ESC(value)
    def link(match):
        url = match[0]
        return f'<a href="{url}">{url.split("/reels/")[-1].split(".")[0]}편 원문 읽기</a>'
    return re.sub(r"https://minimalcollector\.com/reels/[\w-]+\.html", link, escaped)

def section_html(section):
    text = "".join(f"<p>{linkify(p)}</p>" for p in section["paragraphs"])
    return f'<section id="{section["id"]}"><h3>{ESC(section["title"])}</h3>{text}</section>'

def chapter_html(chapter):
    contents = "".join(section_html(s) for s in chapter["sections"])
    return f'<article id="{chapter["id"]}" class="chapter"><header><p class="label">{ESC(chapter["label"])}</p><h2>{ESC(chapter["title"])}</h2></header>{contents}</article>'

def colophon():
    return f'<h2>이 책을 만든 곳</h2><p>{ESC(TITLE)}<br/>{ESC(BOOK["subtitle"])}</p><p>기획·편집　미니멀모음<br/>발행　{EDITION}<br/>언어　한국어</p><p>{ESC(BOOK["editionNote"])}</p><p>글은 이 판을 위해 AI의 도움을 받아 새로 집필·편집했습니다. 표지는 미니멀모음 작업실의 나무 의자 정물 습작을 두 가지 색으로 재구성했습니다.</p>'

def head(title, desc):
    return f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#ffffff"><title>{ESC(title)} · 미니멀모음</title><meta name="description" content="{ESC(desc)}"><link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="book.css"><script type="module" src="reader.js"></script></head>'''

def masthead(reader=False):
    toc_link = "index.html#contents" if reader else "#contents"
    return f'''<a class="skip" href="#main">본문으로</a><header class="mast"><div class="wrap mast-inner"><a class="brand" href="index.html" aria-label="미니멀모음 서재"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span>미니멀모음 <span>서재</span></a><nav aria-label="독서 메뉴"><a href="{toc_link}">목차</a><button class="ask-open" type="button">책에 묻기 <span aria-hidden="true">↗</span></button></nav></div></header>'''

def dialog():
    return '''<dialog id="chat" aria-labelledby="chat-title"><div class="chat-shell"><header class="chat-head"><div><p class="label">독서 문답</p><h2 id="chat-title">책에 묻기</h2></div><button class="close" type="button" aria-label="대화 닫기">×</button></header><div class="chat-body"><p class="chat-intro">궁금한 상황을 적어 보세요. 책에서 관련 대목과 해볼 일을 찾아드려요.</p><div class="prompts" aria-label="예시 질문"><button>여행 가방에 뭘 남길까요?</button><button>가족과 같이 쓰는 서랍은요?</button><button>추억이 담긴 물건은 어떻게 해요?</button></div><div id="turns" role="log" aria-live="polite" aria-label="대화"></div></div><div class="chat-controls"><details id="ai-options"><summary>기기 내 AI로 대화하기</summary><p>지원되는 WebGPU 기기에서 한국어 생성 모델을 내려받아 실행합니다. 처음 한 번 기기에 따라 약 0.3~0.9GB를 받습니다. 대화 내용은 기기 안에서 처리해요.</p><button id="load-model" type="button">모델 내려받기</button> <button hidden id="cancel-model" type="button">중단</button><span id="model-status" role="status"></span></details><form id="ask-form"><label class="sr" for="question">책에 묻고 싶은 내용</label><textarea id="question" maxlength="600" rows="2" placeholder="책에 묻고 싶은 내용을 적어 주세요" required></textarea><button class="send" type="submit" aria-label="질문 보내기">↑</button></form><div class="chat-note"><p class="privacy">최근 대화는 이 탭에만 남아요.</p><button id="clear-chat" type="button">대화 지우기</button></div></div></div></dialog>'''

def build_web():
    rows = "".join(f'<li><a href="read.html#{c["id"]}"><span>{ESC(c["label"])}</span><strong>{ESC(c["title"])}</strong><b aria-hidden="true">↗</b></a></li>' for c in CHAPTERS)
    landing = head(TITLE, BOOK["description"]) + "<body>" + masthead() + f'''<main id="main"><section class="hero wrap"><div class="hero-copy"><p class="eyebrow"><span aria-hidden="true"></span> 생활 에세이</p><h1>다음 집에도<br/> 가져갈 것</h1><p class="subtitle">{ESC(BOOK["subtitle"])}</p><div class="hero-actions"><a class="primary start" href="read.html#opening">첫 장 읽기 <span aria-hidden="true">→</span></a><a class="download" href="next-home.epub" download>EPUB 받기 <span aria-hidden="true">↓</span></a></div></div><figure class="stage" aria-label="푸른 종이에 나무 의자를 두 가지 색으로 인쇄한 책 표지"><div class="book-object"><img src="cover.jpg" width="1600" height="2500" alt="다음 집에도 가져갈 것 초판 표지"/></div></figure></section><section class="contents wrap" id="contents"><div class="about"><p class="label">이 책에 대하여</p><h2>맨 나중에 싸는<br/> 물건이 있어요.</h2><p>{ESC(BOOK["description"])}</p><button class="ask-open text-link">책에 질문하기 ↗</button></div><div class="toc"><h2>차례</h2><ol>{rows}</ol></div></section></main><footer class="wrap footer"><span>미니멀모음 서재</span><a href="read.html#edition">판권과 제작 정보 ↗</a></footer>''' + dialog() + "</body></html>"
    (OUT / "index.html").write_text(landing)
    options = "".join(f'<option value="{c["id"]}">{ESC(c["label"])} · {ESC(c["title"])}</option>' for c in CHAPTERS)
    articles = "".join(chapter_html(c) for c in CHAPTERS)
    reader = head(TITLE+" · 본문", BOOK["subtitle"]) + '<body data-reader="true">' + masthead(True) + f'''<main id="main" class="reader"><div class="reader-bar"><a href="index.html">← 책 표지</a><label><span class="sr">읽을 장 선택</span><select id="chapter-select">{options}<option value="edition">판권과 제작 정보</option></select></label></div>{articles}<article id="edition" class="chapter edition">{colophon()}</article><nav class="page-turn" aria-label="장 이동"><a id="prev">← 이전 장</a><a id="next">다음 장 →</a></nav><button class="ask-open reader-ask">이 장에 질문하기 ↗</button></main>''' + dialog() + "</body></html>"
    (OUT / "read.html").write_text(reader)
    (OUT / "passages.json").write_text(json.dumps(CHAPTERS, ensure_ascii=False,separators=(",",":")))

def xhtml(title, body, kind="bodymatter"):
    return f'''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="ko" xml:lang="ko"><head><title>{ESC(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body epub:type="{kind}">{body}</body></html>'''

def build_epub():
    links = "".join(f'<li><a href="{c["id"]}.xhtml">{ESC(c["label"])} · {ESC(c["title"])}</a></li>' for c in CHAPTERS)
    nav = f'<nav epub:type="toc" id="toc"><h1>차례</h1><ol>{links}<li><a href="edition.xhtml">판권과 제작 정보</a></li></ol></nav>'
    files = {
        "cover.xhtml": xhtml("표지",f'<div class="cover"><img src="cover.jpg" alt="{ESC(TITLE)}. 나무 의자를 인쇄한 표지"/></div>',"cover"),
        "title.xhtml": xhtml(TITLE,f'<div class="titlepage"><p>미니멀모음 생활 에세이</p><h1>{ESC(TITLE)}</h1><p>{ESC(BOOK["subtitle"])}</p><p>미니멀모음 편집</p></div>',"titlepage"),
        "nav.xhtml": xhtml("차례",nav,"frontmatter")
    }
    for c in CHAPTERS:
        files[c["id"]+".xhtml"] = xhtml(c["title"],chapter_html(c))
    files["edition.xhtml"] = xhtml("판권과 제작 정보",colophon(),"colophon")
    manifest, spine = [], []
    for i,name in enumerate(files):
        prop = ' properties="nav"' if name == "nav.xhtml" else ''
        manifest.append(f'<item id="doc{i}" href="{name}" media-type="application/xhtml+xml"{prop}/>')
        spine.append(f'<itemref idref="doc{i}"/>')
    package = f'''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="ko"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">{ID}</dc:identifier><dc:title>{ESC(TITLE)}</dc:title><dc:language>ko</dc:language><dc:creator>{CREATOR}</dc:creator><dc:publisher>{CREATOR}</dc:publisher><dc:date>2026-12-09</dc:date><dc:subject>생활 에세이 · 미니멀리즘</dc:subject><dc:description>{ESC(BOOK["description"])}</dc:description><meta property="dcterms:modified">2026-12-09T00:00:00Z</meta><meta property="schema:accessMode">textual</meta><meta property="schema:accessibilityFeature">tableOfContents</meta></metadata><manifest>{''.join(manifest)}<item id="cover-image" properties="cover-image" href="cover.jpg" media-type="image/jpeg"/><item id="style" href="style.css" media-type="text/css"/></manifest><spine>{''.join(spine)}</spine></package>'''
    files.update({"book.opf":package,"style.css":(ROOT / "epub.css").read_text(),"cover.jpg":(OUT / "cover.jpg").read_bytes()})
    container = '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
    with ZipFile(OUT / "next-home.epub", "w") as archive:
        def add(name, data, compression=ZIP_DEFLATED):
            info = ZipInfo(name,(2026,12,9,0,0,0))
            archive.writestr(info,data,compress_type=compression)
        add("mimetype","application/epub+zip",ZIP_STORED)
        add("META-INF/container.xml",container)
        for name,data in files.items():
            add("EPUB/"+name,data)

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    build_web()
    build_epub()
