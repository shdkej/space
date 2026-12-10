// 검색엔진용 정적 산출물을 만든다: 가게별 페이지(s/<id>.html), 홈 보드 미리 그리기, JSON-LD, sitemap.xml, robots.txt, privacy.html.
// 사용: node tools/build-seo.mjs   (dist/data/stores.json 기준, 여러 번 실행해도 결과가 같다)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const BASE = "https://korea.minimalcollector.com";
const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../dist");
const data = JSON.parse(fs.readFileSync(path.join(DIST, "data/stores.json"), "utf8"));
vm.runInThisContext(fs.readFileSync(path.join(DIST, "assets/describe.js"), "utf8"));
const describe = globalThis.koreaDescribe;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => n >= 10000 ? (n / 10000).toFixed(n % 10000 ? 1 : 0) + "만" : n >= 1000 ? (n / 1000).toFixed(n % 1000 ? 1 : 0) + "천" : String(n);
const abs = (u) => "/" + u.replace(/^\//, "");
const catLabel = Object.fromEntries(data.cats.map((c) => [c.key, c.label]));
const oneLine = (t, n) => { const s = String(t || "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const firstLine = (t) => (String(t || "").split("\n").find((l) => l.trim()) || "").trim();
const ldJson = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const write = (rel, body) => { const p = path.join(DIST, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); };

const byLikes = (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.likes - a.likes || a.id.localeCompare(b.id);
const stores = [...data.stores].sort(byLikes);

// 1) 홈 화면: 인라인 스타일을 공용 CSS로 옮기고, 보드를 미리 그리고, JSON-LD를 넣는다
let home = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
const styleMatch = home.match(/<style>\n([\s\S]*?)<\/style>\n/);
const cssPath = path.join(DIST, "assets/site.css");
if (styleMatch) { fs.writeFileSync(cssPath, styleMatch[1]); home = home.replace(styleMatch[0], ""); }
const MARK = "\n/* ==== tools/site-extra.css ==== */\n";
fs.writeFileSync(cssPath, fs.readFileSync(cssPath, "utf8").split(MARK)[0] + MARK + fs.readFileSync(path.join(path.dirname(DIST), "tools/site-extra.css"), "utf8"));
const cardHTML = (s) => `<a class="card${s.pinned ? " pin" : ""}" href="/s/${esc(s.id)}.html" data-id="${esc(s.id)}">` +
  (s.thumb ? `<img src="${esc(abs(s.thumb))}" alt="${esc(s.handle)} 대표 사진" loading="lazy" decoding="async" width="480" height="360">` : "") +
  `<div class="b">${s.pinned ? '<span class="badge">하이라이트</span>' : ""}<div class="h"><span>@${esc(s.handle)}</span><span class="likes">♥ ${fmt(s.likes)}</span></div><p>${esc(firstLine(s.text) || "사진으로 소개한 가게예요.")}</p></div></a>`;
const board = data.cats.map((c) => {
  const items = stores.filter((s) => s.cat === c.key);
  return `<section class="col glass" aria-label="${esc(c.label)}"><h2>${esc(c.label)}<span>${items.length}곳</span></h2><div class="list">${items.slice(0, 20).map(cardHTML).join("")}${items.length > 20 ? `<button class="more" type="button" data-more="${esc(c.key)}">더보기 <span>${items.length - 20}곳 남음</span></button>` : ""}</div></section>`;
}).join("");
home = home.replace(/<b id="nStore">[^<]*<\/b>/, `<b id="nStore">${stores.length}</b>`);
home = home.replace(/<!--prerender:board-->[\s\S]*?<!--\/prerender:board-->/, `<!--prerender:board-->${board}<!--/prerender:board-->`);
home = home.replace(/<!--seo:jsonld-->[\s\S]*?<!--\/seo:jsonld-->/, `<!--seo:jsonld-->${ldJson({
  "@context": "https://schema.org", "@graph": [
    { "@type": "WebSite", "@id": BASE + "/#site", url: BASE + "/", name: "국산 어디있어", inLanguage: "ko-KR",
      description: "쓰레드 ‘국산 어디있어’ 글에 모인 국내 제조 가게 디렉터리" },
    { "@type": "CollectionPage", "@id": BASE + "/#page", url: BASE + "/", name: "국산 어디있어 · 국내에서 만드는 가게 모음", isPartOf: { "@id": BASE + "/#site" },
      mainEntity: { "@type": "ItemList", numberOfItems: stores.length,
        itemListElement: stores.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${BASE}/s/${s.id}.html`, name: "@" + s.handle })) } },
  ] })}<!--/seo:jsonld-->`);
fs.writeFileSync(path.join(DIST, "index.html"), home);

// 2) 가게별 페이지
const shell = ({ title, desc, url, image, ld, body, props }) => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#ffffff">
<meta property="og:type" content="website">
<meta property="og:site_name" content="국산 어디있어">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/assets/site.css">
<script>window.koreaPageProps = ${JSON.stringify(props || {}).replace(/</g, "\\u003c")};</script>
<script src="/analytics-config.js"></script>
<script src="/assets/first-visit.js" defer></script>
<script src="/assets/analytics.js" defer></script>
${ld ? ldJson(ld) : ""}
</head>
<body class="sub">
<div class="wrap">
<header class="glass" style="border-width:0 0 1px">
  <a class="logo" href="/">국산 어디있어</a>
  <nav aria-label="주요 메뉴"><a href="/">가게 모음</a><a href="/privacy.html">개인정보</a></nav>
</header>
<main>
${body}
</main>
<footer><p>가게 정보와 사진은 각 가게가 쓰레드 원글 <a href="https://www.threads.com/@issueha2/post/DelbQP4kwSZ" target="_blank" rel="noopener">@issueha2 “국산 어디있어”</a>에 직접 올린 댓글을 2026년 12월 10일에 모은 것이에요.<br>구매 전에 가게에서 원산지와 제조 정보를 확인해 주세요.<br>정보 수정이나 삭제를 원하시면 <a href="mailto:sam@minimalcollector.com">sam@minimalcollector.com</a>으로 알려 주세요.<br><a href="/privacy.html">개인정보·방문 분석 안내</a> · <button type="button" class="linkbtn" onclick="window.koreaAnalyticsSettings?.()">방문 분석 설정</button></p></footer>
</div>
<script>
document.addEventListener("click", (e) => { const a = e.target.closest("a[data-out]"); if (a) window.koreaCapture?.("outbound_clicked", { store: a.dataset.store || "", kind: a.dataset.out, via: "store_page" }); });
document.querySelectorAll(".pics").forEach((p) => {
  const big = p.querySelector(".stage img"), count = p.querySelector(".count"), btns = [...p.querySelectorAll(".thumbs button")];
  btns.forEach((b, i) => b.addEventListener("click", () => { big.src = b.dataset.src; count && (count.textContent = (i + 1) + " / " + btns.length); btns.forEach((x) => x.setAttribute("aria-current", x === b)); }));
});
</script>
</body>
</html>
`;

const urls = [{ loc: BASE + "/", lastmod: data.collected || "2026-12-10" }];
fs.rmSync(path.join(DIST, "s"), { recursive: true, force: true });
for (const s of stores) {
  const d = describe(s);
  const cat = catLabel[s.cat] || "";
  const url = `${BASE}/s/${s.id}.html`;
  const desc = oneLine(`${cat} 가게 @${s.handle}. ${[d.regions.join("·"), ...d.tags].filter(Boolean).join(", ")}${d.regions.length || d.tags.length ? ". " : ""}${s.text}`, 155);
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "";
  const facts = [
    row("지역", esc(d.regions.join(", "))),
    row("판매처", [...d.chans.map(esc), ...d.sites.map((x) => `<a href="https://${esc(x)}" target="_blank" rel="noopener nofollow" data-out="site" data-store="${esc(s.handle)}">${esc(x)}</a>`)].join(" · ")),
    row("특징", d.tags.length ? `<span class="tags">${d.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</span>` : ""),
    row("반응", `공감 ${fmt(s.likes)}${s.posts.length > 1 ? ` · 댓글 ${s.posts.length}개` : ""}`),
    row("올린 날", `<time datetime="${esc(s.date)}">${esc(s.date.replaceAll("-", "."))}</time>` + (s.video ? " · 동영상은 원문에서" : "")),
  ].join("");
  const pics = s.imgs.length ? `<div class="pics"><div class="stage"><img src="${esc(abs(s.imgs[0]))}" alt="@${esc(s.handle)} 사진 1" width="900" height="900" fetchpriority="high">${s.imgs.length > 1 ? `<span class="count">1 / ${s.imgs.length}</span>` : ""}</div>${s.imgs.length > 1 ? `<div class="thumbs">${s.imgs.map((u, i) => `<button type="button" data-src="${esc(abs(u))}" aria-label="사진 ${i + 1}" aria-current="${i === 0}"><img src="${esc(abs(u))}" alt="@${esc(s.handle)} 사진 ${i + 1}" loading="lazy"></button>`).join("")}</div>` : ""}</div>` : "";
  const posts = s.posts.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-out="threads_post" data-store="${esc(s.handle)}">${s.posts.length > 1 ? `댓글 원문 ${i + 1}` : "댓글 원문 보기"}</a>`).join("");
  const related = stores.filter((x) => x.cat === s.cat && x.id !== s.id).slice(0, 6);
  const body = `<nav class="crumb" aria-label="현재 위치"><a href="/">국산 어디있어</a> › <span>${esc(cat)}</span></nav>
<article class="glass page sd${s.imgs.length ? "" : " nophoto"}">${pics}<div class="info">
  <div class="kicker"><span class="cat">${esc(cat)}</span>${s.pinned ? "<span>하이라이트</span>" : ""}</div>
  <h1 id="mtitle">@${esc(s.handle)}</h1>
  <p class="lead">${esc(d.first)}</p>
  <dl class="facts">${facts}</dl>
  ${d.rest.length ? `<div class="story"><h2>가게 소개</h2>${d.rest.map((p) => `<p>${esc(p)}</p>`).join("")}</div>` : ""}
  <div class="links"><a class="pri" href="https://www.threads.com/@${encodeURIComponent(s.handle)}" target="_blank" rel="noopener" data-out="threads_profile" data-store="${esc(s.handle)}">가게 쓰레드 가기</a>${posts}</div>
</div></article>
${related.length ? `<section class="related glass"><h2>${esc(cat)} 가게 더 보기</h2><div class="rgrid">${related.map(cardHTML).join("")}</div></section>` : ""}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Store", "@id": url + "#store", name: "@" + s.handle, url, description: oneLine(s.text, 300) || undefined,
      image: s.imgs.map((u) => BASE + abs(u)), sameAs: [`https://www.threads.com/@${s.handle}`],
      ...(d.regions.length ? { areaServed: d.regions.join(", ") } : {}) },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "국산 어디있어", item: BASE + "/" },
      { "@type": "ListItem", position: 2, name: cat, item: BASE + "/" },
      { "@type": "ListItem", position: 3, name: "@" + s.handle, item: url } ] },
  ] };
  write(`s/${s.id}.html`, shell({
    title: `@${s.handle} · ${cat} 국산 가게 | 국산 어디있어`, desc, url,
    image: s.imgs[0] ? BASE + abs(s.imgs[0]) : BASE + "/og/home.jpg", ld,
    props: { store: s.handle, cat: s.cat, page_kind: "store" }, body,
  }));
  urls.push({ loc: url, lastmod: s.date });
}

// 3) 개인정보·방문 분석 안내
write("privacy.html", shell({
  title: "개인정보·방문 분석 안내 | 국산 어디있어", desc: "국산 어디있어가 수집하는 정보와 방문 분석 동의에 대한 안내예요.",
  url: BASE + "/privacy.html", image: BASE + "/og/home.jpg", props: { page_kind: "privacy" },
  body: `<article class="glass page prose-page"><h1>개인정보·방문 분석 안내</h1>
<h2>방문 분석</h2>
<p>어떤 가게가 많이 열리고 어디로 이동하는지 세어 더 많은 가게가 알려지도록 쓰고 있어요. 하단 동의 바에서 ‘좋아요’를 고른 브라우저에서만 PostHog(미국)와 Microsoft Clarity(미국)를 사용해요. 고르기 전이나 ‘괜찮아요’를 고르면 둘 다 불러오지 않아요.</p>
<p>보내는 것: 페이지 보기, 가게 상세 열기(가게 계정·품목), 쓰레드·원문 이동, 검색어의 글자 수와 결과 수, 필터 변경, 문의 전송 성공 여부, 탭 단위 임시 식별자.</p>
<p>재방문 집계: 처음 방문한 세션에서 가게 상세를 열었는지, 이후 30일 안에 다시 열었는지 세기 위해 이 브라우저에 익명 번호를 30일 동안 저장해요. 이 번호는 이름·이메일과 연결하지 않고, ‘괜찮아요’로 바꾸면 바로 지워요.</p>
<p>Microsoft Clarity: 클릭·스크롤·화면 이동을 익명으로 기록해 열 지도와 사용 흐름 재생으로 봐요. 이를 위해 Clarity 쿠키(_clck, _clsk)를 써요. 문의 양식에 적는 내용은 기록에서 가려요.</p>
<p>PostHog로 보내지 않는 것: 검색어 원문, 이메일, 문의 내용, 쿠키, 로그인 정보, 위치 추정. 사람별 프로필도 만들지 않아요.</p>
<p>선택은 이 브라우저에만 저장되고, 하단 ‘방문 분석 설정’에서 언제든 바꿀 수 있어요.</p>
<h2>문의</h2>
<p>문의 양식에 적은 답장 이메일과 내용은 답장을 위해 Amazon Web Services(서울)에 보관하고 운영자에게 메일로 전달돼요. 삭제를 원하시면 <a href="mailto:sam@minimalcollector.com">sam@minimalcollector.com</a>으로 알려 주세요.</p>
<h2>가게 정보</h2>
<p>가게 정보와 사진은 각 가게가 공개 쓰레드 댓글에 직접 올린 내용이에요. 수정·삭제를 원하는 가게는 위 메일로 알려 주시면 바로 반영할게요.</p>
<p><a href="/">← 가게 모음으로</a></p></article>`,
}));
urls.push({ loc: BASE + "/privacy.html", lastmod: "2026-12-10" });

// 4) sitemap, robots
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${esc(u.lastmod)}</lastmod></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`stores ${stores.length}, sitemap urls ${urls.length}`);
