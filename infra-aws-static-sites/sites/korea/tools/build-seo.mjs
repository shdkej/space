// 검색엔진용 정적 산출물을 만든다: 카테고리 페이지(c/<cat>.html), 품목 키워드 페이지(k/<slug>.html),
// 가게별 페이지(s/<id>.html), 홈 보드·키워드 링크 미리 그리기, JSON-LD, sitemap.xml, robots.txt, privacy.html.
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

// 카테고리별 SEO 제목·설명 보강
const CAT_META = {
  food: {
    keywords: "국산 참기름·들기름·고춧가루·김치·된장·산지직송",
    intro: "국산 원재료와 산지직송 농수산물로 직접 만드는 먹거리 가게들을 모았어요. 참기름·들기름·고춧가루·김치·청국장·꿀·해산물까지 확인해 보세요.",
  },
  living: {
    keywords: "국산 수건·이불·수저세트·도자기·천연수세미·국내제작 소파",
    intro: "국내 공장과 공방에서 직접 생산하는 생활·리빙 가게들을 모았어요. 국산 수건·이불·매트리스·수저세트·도자기·러그·소파를 한눈에 볼 수 있어요.",
  },
  fashion: {
    keywords: "국산 양말·우산·가방·에코백·국내제작 의류",
    intro: "국산 원단과 국내 봉제 공장에서 직접 만드는 패션·잡화 가게들이에요. 국산 양말·우산·에코백·머리끈·의류 브랜드를 찾아보세요.",
  },
  beauty: {
    keywords: "국산 비누·화장품·황토 찜질팩·건강용품",
    intro: "국산 원료와 국내 제조 시설에서 만드는 뷰티·건강 가게들을 모았어요. 국산 비누·황토 찜질팩·쑥뜸기·화장품을 살펴보세요.",
  },
  baby: {
    keywords: "국산 아기옷·유아양말·어린이 식판·출산용품",
    intro: "아이가 직접 입고 쓰는 제품을 국내에서 만드는 아이·육아 가게들이에요. 국산 아기옷·손수건·유아양말·어린이 도자기 식판을 찾아보세요.",
  },
  etc: {
    keywords: "국내제작 공방·서비스·선물·생활 브랜드",
    intro: "국내에서 직접 제작하거나 서비스를 운영하는 다양한 국산 가게와 브랜드를 모았어요.",
  },
};

// 실측 검색량 + 실제 입점 가게(stores.json) 1:1 매칭 키워드 페이지 정의
const KEYWORDS = [
  {
    slug: "chamgireum", label: "국산 참기름·들기름", short: "참기름·들기름", cat: "food",
    title: "국산 참기름·들기름 가게 모음 · 100% 국내산 방앗간·생들기름",
    desc: "국산 참깨·들깨로 직접 짜는 100% 국내산 참기름·생들기름 가게들을 모았어요. 산지직송 방앗간과 가게 쓰레드 정보를 한곳에서 확인하세요.",
    intro: "국산 참깨·들깨 원물로 직접 착유하는 국내산 참기름·생들기름 가게들이에요.",
    match: (s) => s.cat === "food" && /참기름|들기름|들깨|참깨/.test(s.text),
  },
  {
    slug: "gochugaru", label: "국산 고춧가루", short: "고춧가루", cat: "food",
    title: "국산 고춧가루 가게 모음 · 100% 국내산 햇고춧가루·농가 직송",
    desc: "국내 농가에서 직접 키우고 빻은 100% 국산 고춧가루와 국산 고춧가루 사용 가게들을 모았어요.",
    intro: "국산 고추를 직접 재배하거나 100% 국내산 고춧가루를 쓰는 먹거리 가게들이에요.",
    match: (s) => s.cat === "food" && /고춧가루|고추가루|고추\s*농부|고추씨/.test(s.text),
  },
  {
    slug: "kimchi", label: "국산 김치", short: "김치", cat: "food",
    title: "국산 김치 가게 모음 · 100% 국내산 배추·고춧가루·수제김치",
    desc: "배추·고춧가루·젓갈까지 100% 국산 재료로 직접 담그는 국산 김치·겉절이·김치찜 가게를 모았어요.",
    intro: "중국산 김치 대신 100% 국산 재료로 직접 담그는 김치·겉절이 가게들이에요.",
    match: (s) => s.cat === "food" && /김치|겉절이|깍두기/.test(s.text),
  },
  {
    slug: "socks", label: "국산 양말", short: "양말", cat: "fashion",
    title: "국산 양말 가게 모음 · 국내 공장 직영·유아동·성인 양말",
    desc: "국내 양말 공장에서 직접 편직·생산하는 국산 양말과 유아동 니삭스·타이즈 브랜드를 모았어요.",
    intro: "국내 공장에서 직접 짜고 마무리하는 국산 양말·유아동 양말 가게들이에요.",
    match: (s) => /양말|니삭스|타이즈|발토시/.test(s.text),
  },
  {
    slug: "loofah", label: "국산 천연수세미·세제", short: "수세미·세제", cat: "living",
    title: "국산 천연수세미·주방세제 가게 모음 · 국내생산 살림용품",
    desc: "국내에서 직접 만드는 국산 수세미·천연수세미·국내생산 세제 가게들을 모았어요.",
    intro: "매일 쓰는 주방·살림용품을 국내에서 직접 만드는 국산 수세미·세제 가게들이에요.",
    match: (s) => s.cat === "living" && /수세미|세제|주방비누/.test(s.text),
  },
  {
    slug: "jang", label: "국산 된장·청국장·간장", short: "된장·청국장", cat: "food",
    title: "국산 된장·청국장·간장 가게 모음 · 국내산 콩 전통 발효 장류",
    desc: "국산 콩과 신안 천일염으로 직접 메주를 쑤고 발효하는 국산 된장·청국장·간장 가게를 모았어요.",
    intro: "국산 콩과 천일염으로 직접 발효하는 전통 된장·청국장·장류 가게들이에요.",
    match: (s) => s.cat === "food" && /된장|청국장|간장|고추장/.test(s.text),
  },
  {
    slug: "towel", label: "국산 수건·타월", short: "수건·타월", cat: "living",
    title: "국산 수건·타월 가게 모음 · 국내생산 호텔수건·아기 손수건",
    desc: "국내 방직·봉제 공장에서 만드는 국산 수건·목욕타월·아기 손수건 가게들을 모았어요.",
    intro: "피부에 닿는 수건과 손수건을 국내에서 직접 직조·생산하는 가게들이에요.",
    match: (s) => /수건|타월|타올/.test(s.text),
  },
  {
    slug: "bedding", label: "국산 이불·침구·매트리스", short: "이불·매트리스", cat: "living",
    title: "국산 이불·침구·매트리스 가게 모음 · 국내제작 침대패드·베개",
    desc: "국산 원단과 국내 공장에서 직접 만드는 국산 이불·침대패드·베개·매트리스 가게들을 모았어요.",
    intro: "원단부터 봉제·내장재까지 국내에서 만드는 이불·침구·매트리스 가게들이에요.",
    match: (s) => /이불|침구|침대패드|베개|매트리스|담요/.test(s.text),
  },
  {
    slug: "honey", label: "국산 꿀·전통 먹거리", short: "꿀·떡·전통먹거리", cat: "food",
    title: "국산 꿀·떡·전통 먹거리 가게 모음 · 국내산 원물 직송",
    desc: "국내 양봉 천연꿀부터 국산 쌀로 만든 떡·약밥·식혜·요거트까지 정직한 국산 먹거리 가게를 모았어요.",
    intro: "우리 땅에서 채밀한 국산 천연꿀과 국산 쌀·곡물로 만든 전통 먹거리 가게들이에요.",
    match: (s) => s.cat === "food" && /꿀|양봉|조청|한과|떡|약밥|누룽지|식혜|쌀요거트/.test(s.text),
  },
  {
    slug: "kitchenware", label: "국산 수저세트·도자기·냄비", short: "수저세트·도자기", cat: "living",
    title: "국산 수저세트·도자기·스텐냄비 가게 모음 · 국내제작 주방용품",
    desc: "국내 포스코 스테인리스 수저세트·커트러리, 여주 도자기 식판·그릇, 100% 국산 스텐냄비 가게들을 모았어요.",
    intro: "입에 닿는 식기를 국내 금속 장인과 도자기 공방에서 직접 만드는 국산 주방용품 가게들이에요.",
    match: (s) => /수저|커트러리|숟가락|젓가락|냄비|프라이팬|도마|곰솥|그릇|도자기|식판|접시/.test(s.text),
  },
  {
    slug: "seafood", label: "국산 젓갈·김·해산물", short: "젓갈·김·해산물", cat: "food",
    title: "국산 젓갈·김·해산물 가게 모음 · 산지직송 완도김·깐새우·조기",
    desc: "국내 바다에서 직접 잡고 가공한 국산 김·곱창김·깐새우·조기·갈치·새우젓 가게들을 모았어요.",
    intro: "우리 바다에서 잡은 원물로 국내 가공·산지직송하는 국산 김·젓갈·해산물 가게들이에요.",
    match: (s) => s.cat === "food" && /새우|조기|갈치|해산물|수산|곱창김|국산\s*김|돌김|멸치|미역|전복|젓갈/.test(s.text) && !/김치찜|김치야/.test(s.text),
  },
  {
    slug: "rug", label: "국산 러그·매트", short: "러그·매트", cat: "living",
    title: "국산 러그·매트 가게 모음 · 국내생산 거실러그·탄소매트",
    desc: "국내에서 직접 제작하는 국산 러그·매트·방석·온수/탄소매트 가게들을 모았어요.",
    intro: "거실과 침실에 두는 러그·매트를 국내에서 직접 제조하는 가게들이에요.",
    match: (s) => /러그|매트(?!리스)|방석/.test(s.text),
  },
  {
    slug: "sofa", label: "국산 소파·국내제작 가구", short: "소파·가구", cat: "living",
    title: "국산 소파·국내제작 가구 가게 모음 · 경기도 광주 등 공장 직영",
    desc: "중국산 OEM 없이 국내 자사 공장에서 직접 만드는 국산 소파·원목 가구 가게들을 모았어요.",
    intro: "자사 공장에서 직접 설계·제작하는 국내제작 소파와 가구 가게들이에요.",
    match: (s) => /소파|쇼파|가구|의자|책상|선반/.test(s.text),
  },
  {
    slug: "umbrella", label: "국산 우산·양산", short: "우산·양산", cat: "fashion",
    title: "국산 우산·양산 가게 모음 · 대구 30년 공장 등 국내생산",
    desc: "국내 공장에서 직접 조립·생산하는 국산 우산·양산·우양산 가게들을 모았어요.",
    intro: "국내에서 오래 우산·양산을 만들어 온 국산 제조 가게들이에요.",
    match: (s) => /우산|양산/.test(s.text),
  },
  {
    slug: "bag", label: "국산 가방·에코백", short: "가방·에코백", cat: "fashion",
    title: "국산 가방·에코백 가게 모음 · 국내제작 토트백·파우치·가죽가방",
    desc: "국내 공장과 공방에서 직접 봉제·제작하는 국산 가방·에코백·토트백·파우치 브랜드를 모았어요.",
    intro: "국내 봉제·가죽 공방에서 직접 만드는 국산 가방과 에코백 가게들이에요.",
    match: (s) => /가방|에코백|토트백|파우치/.test(s.text),
  },
  {
    slug: "clothes", label: "국산 원단 의류·속옷·머리끈", short: "국산 의류·머리끈", cat: "fashion",
    title: "국내제작 의류·국산 속옷·머리끈 가게 모음 · 국산 원단·국내 봉제",
    desc: "국산 원단과 국내 미싱 장인이 직접 제작하는 의류·니트·속옷·수제 구두·국내생산 머리끈 가게들을 모았어요.",
    intro: "해외 OEM 대신 국산 원단과 국내 봉제로 만드는 의류·속옷·신발·머리끈 가게들이에요.",
    match: (s) => s.cat === "fashion" && /원단|봉제|의류|니트|티셔츠|코트|자켓|속옷|잠옷|파자마|고쟁이|머리끈|모자|구두|신발|옷/.test(s.text),
  },
  {
    slug: "baby", label: "국산 아기옷·식판·육아용품", short: "아기옷·육아", cat: "baby",
    title: "국산 아기옷·유아용품 가게 모음 · 국내생산 유아내의·식판·손수건",
    desc: "아이에게 안심하고 입히고 쓸 수 있는 국내생산 아기옷·턱받이·수유쿠션·어린이 도자기 식판 가게들을 모았어요.",
    intro: "국내 원단·국내 제조로 아이 용품을 만드는 국산 아기옷·육아 가게들이에요.",
    match: (s) => s.cat === "baby" || /아기|유아|아동|키즈|신생아|턱받이|수유|이유식|어린이/.test(s.text),
  },
  {
    slug: "beauty", label: "국산 비누·화장품·찜질팩", short: "비누·화장품·찜질팩", cat: "beauty",
    title: "국산 비누·화장품·황토 찜질팩 가게 모음 · 국내제조 뷰티·건강",
    desc: "국산 원료로 국내에서 직접 만드는 국산 비누·화장품·황토 찜질팩·쑥뜸기·헤어빗 가게들을 모았어요.",
    intro: "국산 황토·동백·쑥 등 국내 원료와 제조로 만드는 뷰티·건강 가게들이에요.",
    match: (s) => s.cat === "beauty" || /비누|화장품|찜질팩|황토|쑥뜸|헤어빗/.test(s.text),
  },
];

// 각 키워드 페이지의 실제 매칭 가게 계산 (최소 2곳 이상만 발행)
const activeKeywords = KEYWORDS.map((k) => ({ ...k, items: stores.filter(k.match) })).filter((k) => k.items.length >= 2);
const storeKeywords = new Map();
for (const s of stores) storeKeywords.set(s.id, []);
for (const k of activeKeywords) {
  for (const s of k.items) storeKeywords.get(s.id).push(k);
}

// 1) 홈 화면: 인라인 스타일을 공용 CSS로 옮기고, 보드·키워드 링크를 미리 그리고, JSON-LD를 넣는다
let home = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
// 제목·설명·h1의 가게 수를 실제 수로 맞춘다
home = home.replace(/<head>[\s\S]*?<\/head>/, (h) => h.replace(/가게 \d+곳/g, `가게 ${stores.length}곳`))
  .replace(/(<h1 class="sr">[^<]*?가게 )\d+(곳)/, `$1${stores.length}$2`);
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

const kwBar = `<section class="kwbar glass" aria-label="품목·키워드별 국산 가게 모아보기"><h2>품목·키워드별 국산 가게 모아보기</h2><div class="kwlist">${
  data.cats.map((c) => {
    const n = stores.filter((s) => s.cat === c.key).length;
    return `<a class="catlink" href="/c/${esc(c.key)}.html">${esc(c.label)} <span>${n}곳</span></a>`;
  }).join("") +
  activeKeywords.map((k) => `<a href="/k/${esc(k.slug)}.html">${esc(k.label)} <span>${k.items.length}곳</span></a>`).join("")
}</div></section>`;

home = home.replace(/<b id="nStore">[^<]*<\/b>/, `<b id="nStore">${stores.length}</b>`);
home = home.replace(/<!--prerender:board-->[\s\S]*?<!--\/prerender:board-->/, `<!--prerender:board-->${board}<!--/prerender:board-->`);
home = home.replace(/<!--seo:keywords-->[\s\S]*?<!--\/seo:keywords-->/, `<!--seo:keywords-->${kwBar}<!--/seo:keywords-->`);
home = home.replace(/<!--seo:jsonld-->[\s\S]*?<!--\/seo:jsonld-->/, `<!--seo:jsonld-->${ldJson({
  "@context": "https://schema.org", "@graph": [
    { "@type": "WebSite", "@id": BASE + "/#site", url: BASE + "/", name: "국산 어디있어",
      alternateName: ["국산 어디갔어", "국산 가게 모음", "국산 제품 디렉터리"],
      inLanguage: "ko-KR",
      description: `국산 참기름·들기름·고춧가루·김치·수건·양말·수저세트·국내제작 소파 등 국내 제조 가게 ${stores.length}곳 디렉터리` },
    { "@type": "CollectionPage", "@id": BASE + "/#page", url: BASE + "/", name: `국산 어디있어 · 국산·국내제작 가게 ${stores.length}곳 모음`, isPartOf: { "@id": BASE + "/#site" },
      mainEntity: { "@type": "ItemList", numberOfItems: stores.length,
        itemListElement: stores.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${BASE}/s/${s.id}.html`, name: "@" + s.handle })) } },
  ] })}<!--/seo:jsonld-->`);
fs.writeFileSync(path.join(DIST, "index.html"), home);

// 공용 서브페이지 껍데기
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
  <nav aria-label="주요 메뉴"><a href="/">가게 모음</a><a href="/c/food.html">먹거리</a><a href="/c/living.html">생활·리빙</a><a href="/c/fashion.html">패션·잡화</a><a href="/privacy.html">개인정보</a></nav>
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

const TODAY = "2026-12-11";
const urls = [{ loc: BASE + "/", lastmod: TODAY }];

// 2) 카테고리별 정적 페이지 (c/<cat>.html)
fs.rmSync(path.join(DIST, "c"), { recursive: true, force: true });
for (const c of data.cats) {
  const items = stores.filter((s) => s.cat === c.key);
  const cm = CAT_META[c.key] || { keywords: `${c.label} 국산 제품`, intro: `${c.label} 분야 국내 제조 가게를 모았어요.` };
  const url = `${BASE}/c/${c.key}.html`;
  const title = `${c.label} 국산 가게 ${items.length}곳 · ${cm.keywords} | 국산 어디있어`;
  const desc = oneLine(`${c.label} 국산·국내제작 가게 ${items.length}곳 모음. ${cm.intro}`, 155);
  const subKws = activeKeywords.filter((k) => k.cat === c.key);
  const otherCats = data.cats.filter((x) => x.key !== c.key);
  const body = `<nav class="crumb" aria-label="현재 위치"><a href="/">국산 어디있어</a> › <span>${esc(c.label)}</span></nav>
<section class="khead glass">
  <h1>${esc(c.label)} 국산 가게 ${items.length}곳</h1>
  <p>${esc(cm.intro)}</p>
  ${subKws.length ? `<div class="kwlist">${subKws.map((k) => `<a href="/k/${esc(k.slug)}.html">${esc(k.label)} <span>${k.items.length}곳</span></a>`).join("")}</div>` : ""}
</section>
<section class="kwrap" aria-label="${esc(c.label)} 가게 목록"><div class="kgrid">${items.map(cardHTML).join("")}</div></section>
<section class="related glass"><h2>다른 품목 보기</h2><div class="kwlist">${otherCats.map((x) => `<a class="catlink" href="/c/${esc(x.key)}.html">${esc(x.label)} <span>${stores.filter((s) => s.cat === x.key).length}곳</span></a>`).join("")}<a href="/">전체 ${stores.length}곳 보기</a></div></section>`;
  const ld = {
    "@context": "https://schema.org", "@graph": [
      { "@type": "CollectionPage", "@id": url + "#page", url, name: `${c.label} 국산 가게 모음`, description: desc, inLanguage: "ko-KR",
        isPartOf: { "@id": BASE + "/#site" },
        mainEntity: { "@type": "ItemList", numberOfItems: items.length,
          itemListElement: items.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${BASE}/s/${s.id}.html`, name: "@" + s.handle })) } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "국산 어디있어", item: BASE + "/" },
        { "@type": "ListItem", position: 2, name: c.label, item: url } ] },
    ],
  };
  const firstImg = items.find((s) => s.imgs?.[0])?.imgs?.[0];
  write(`c/${c.key}.html`, shell({
    title, desc, url, image: firstImg ? BASE + abs(firstImg) : BASE + "/og/home.jpg", ld,
    props: { cat: c.key, page_kind: "category" }, body,
  }));
  urls.push({ loc: url, lastmod: TODAY });
}

// 3) 품목 키워드별 정적 페이지 (k/<slug>.html)
fs.rmSync(path.join(DIST, "k"), { recursive: true, force: true });
for (const k of activeKeywords) {
  const items = k.items;
  const cat = catLabel[k.cat] || "";
  const url = `${BASE}/k/${k.slug}.html`;
  const title = `${k.title} (${items.length}곳) | 국산 어디있어`;
  const desc = oneLine(`${k.desc} 현재 ${items.length}곳의 국내 제조 가게가 등록돼 있어요.`, 155);
  const siblings = activeKeywords.filter((x) => x.slug !== k.slug);
  const body = `<nav class="crumb" aria-label="현재 위치"><a href="/">국산 어디있어</a> › <a href="/c/${esc(k.cat)}.html">${esc(cat)}</a> › <span>${esc(k.label)}</span></nav>
<section class="khead glass">
  <h1>${esc(k.label)} 가게 ${items.length}곳</h1>
  <p>${esc(k.intro)} 구매 전 각 가게 쓰레드와 원문에서 최신 원산지·판매 정보를 확인해 주세요.</p>
</section>
<section class="kwrap" aria-label="${esc(k.label)} 가게 목록"><div class="kgrid">${items.map(cardHTML).join("")}</div></section>
<section class="related glass"><h2>다른 국산 품목 찾기</h2><div class="kwlist">${siblings.map((x) => `<a href="/k/${esc(x.slug)}.html">${esc(x.label)} <span>${x.items.length}곳</span></a>`).join("")}<a class="catlink" href="/c/${esc(k.cat)}.html">${esc(cat)} 전체 보기</a></div></section>`;
  const ld = {
    "@context": "https://schema.org", "@graph": [
      { "@type": "CollectionPage", "@id": url + "#page", url, name: `${k.label} 가게 모음`, description: desc, inLanguage: "ko-KR",
        isPartOf: { "@id": BASE + "/#site" },
        mainEntity: { "@type": "ItemList", numberOfItems: items.length,
          itemListElement: items.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${BASE}/s/${s.id}.html`, name: "@" + s.handle })) } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "국산 어디있어", item: BASE + "/" },
        { "@type": "ListItem", position: 2, name: cat, item: `${BASE}/c/${k.cat}.html` },
        { "@type": "ListItem", position: 3, name: k.label, item: url } ] },
    ],
  };
  const firstImg = items.find((s) => s.imgs?.[0])?.imgs?.[0];
  write(`k/${k.slug}.html`, shell({
    title, desc, url, image: firstImg ? BASE + abs(firstImg) : BASE + "/og/home.jpg", ld,
    props: { keyword: k.slug, cat: k.cat, page_kind: "keyword" }, body,
  }));
  urls.push({ loc: url, lastmod: TODAY });
}

// 4) 가게별 페이지 (s/<id>.html)
fs.rmSync(path.join(DIST, "s"), { recursive: true, force: true });
for (const s of stores) {
  const d = describe(s);
  const cat = catLabel[s.cat] || "";
  const url = `${BASE}/s/${s.id}.html`;
  const kws = storeKeywords.get(s.id) || [];
  const kwLead = kws.slice(0, 2).map((k) => k.label).join("·");
  const desc = oneLine(`${kwLead ? kwLead + " · " : ""}${cat} 국산 가게 @${s.handle}. ${[d.regions.join("·"), ...d.tags].filter(Boolean).join(", ")}${d.regions.length || d.tags.length ? ". " : ""}${s.text}`, 155);
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "";
  const facts = [
    row("품목", kws.length ? `<span class="stags">${kws.map((k) => `<a href="/k/${esc(k.slug)}.html">${esc(k.label)}</a>`).join("")}</span>` : `<a href="/c/${esc(s.cat)}.html">${esc(cat)}</a>`),
    row("지역", esc(d.regions.join(", "))),
    row("판매처", [...d.chans.map(esc), ...d.sites.map((x) => `<a href="https://${esc(x)}" target="_blank" rel="noopener nofollow" data-out="site" data-store="${esc(s.handle)}">${esc(x)}</a>`)].join(" · ")),
    row("특징", d.tags.length ? `<span class="tags">${d.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</span>` : ""),
    row("반응", `공감 ${fmt(s.likes)}${s.posts.length > 1 ? ` · 댓글 ${s.posts.length}개` : ""}`),
    row("올린 날", `<time datetime="${esc(s.date)}">${esc(s.date.replaceAll("-", "."))}</time>` + (s.video ? " · 동영상은 원문에서" : "")),
  ].join("");
  const pics = s.imgs.length ? `<div class="pics"><div class="stage"><img src="${esc(abs(s.imgs[0]))}" alt="@${esc(s.handle)} ${esc(kwLead || cat)} 사진 1" width="900" height="900" fetchpriority="high">${s.imgs.length > 1 ? `<span class="count">1 / ${s.imgs.length}</span>` : ""}</div>${s.imgs.length > 1 ? `<div class="thumbs">${s.imgs.map((u, i) => `<button type="button" data-src="${esc(abs(u))}" aria-label="사진 ${i + 1}" aria-current="${i === 0}"><img src="${esc(abs(u))}" alt="@${esc(s.handle)} 사진 ${i + 1}" loading="lazy"></button>`).join("")}</div>` : ""}</div>` : "";
  const posts = s.posts.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-out="threads_post" data-store="${esc(s.handle)}">${s.posts.length > 1 ? `댓글 원문 ${i + 1}` : "댓글 원문 보기"}</a>`).join("");
  const related = stores.filter((x) => x.cat === s.cat && x.id !== s.id).slice(0, 6);
  const body = `<nav class="crumb" aria-label="현재 위치"><a href="/">국산 어디있어</a> › <a href="/c/${esc(s.cat)}.html">${esc(cat)}</a> › <span>@${esc(s.handle)}</span></nav>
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
      { "@type": "ListItem", position: 2, name: cat, item: `${BASE}/c/${s.cat}.html` },
      { "@type": "ListItem", position: 3, name: "@" + s.handle, item: url } ] },
  ] };
  const pageTitle = kwLead
    ? `@${s.handle} · ${kwLead} · ${cat} 국산 가게 | 국산 어디있어`
    : `@${s.handle} · ${cat} 국산 가게 | 국산 어디있어`;
  write(`s/${s.id}.html`, shell({
    title: pageTitle, desc, url,
    image: s.imgs[0] ? BASE + abs(s.imgs[0]) : BASE + "/og/home.jpg", ld,
    props: { store: s.handle, cat: s.cat, page_kind: "store" }, body,
  }));
  urls.push({ loc: url, lastmod: s.date });
}

// 5) 개인정보·방문 분석 안내
write("privacy.html", shell({
  title: "개인정보·방문 분석 안내 | 국산 어디있어", desc: "국산 어디있어가 수집하는 정보와 방문 분석 동의에 대한 안내예요.",
  url: BASE + "/privacy.html", image: BASE + "/og/home.jpg", props: { page_kind: "privacy" },
  body: `<article class="glass page prose-page"><h1>개인정보·방문 분석 안내</h1>
<h2>방문 분석</h2>
<p>어떤 가게가 많이 열리고 어디로 이동하는지 세어 더 많은 가게가 알려지도록 쓰고 있어요. 하단 동의 바에서 ‘좋아요’를 고른 브라우저에서만 PostHog(미국), Microsoft Clarity(미국), Google 애널리틱스(미국)를 사용해요. 고르기 전이나 ‘괜찮아요’를 고르면 셋 다 불러오지 않아요.</p>
<p>보내는 것: 페이지 보기, 가게 상세 열기(가게 계정·품목), 쓰레드·원문 이동, 검색어의 글자 수와 결과 수, 필터 변경, 문의 전송 성공 여부, 탭 단위 임시 식별자.</p>
<p>재방문 집계: 처음 방문한 세션에서 가게 상세를 열었는지, 이후 30일 안에 다시 열었는지 세기 위해 이 브라우저에 익명 번호를 30일 동안 저장해요. 이 번호는 이름·이메일과 연결하지 않고, ‘괜찮아요’로 바꾸면 바로 지워요.</p>
<p>Microsoft Clarity: 클릭·스크롤·화면 이동을 익명으로 기록해 열 지도와 사용 흐름 재생으로 봐요. 이를 위해 Clarity 쿠키(_clck, _clsk)를 써요. 문의 양식에 적는 내용은 기록에서 가려요.</p>
<p>Google 애널리틱스: 방문 수, 들어온 경로(검색·쓰레드 등), 페이지 보기, 스크롤, 외부 링크 이동, 위 가게 상세 열기 같은 행동을 집계해요. 이를 위해 Google 쿠키(_ga, _ga_*)를 써요. 광고 신호와 맞춤 광고는 꺼 두었고, ‘괜찮아요’로 바꾸면 쿠키를 지우고 수집을 멈춰요.</p>
<p>PostHog로 보내지 않는 것: 검색어 원문, 이메일, 문의 내용, 쿠키, 로그인 정보, 위치 추정. 사람별 프로필도 만들지 않아요.</p>
<p>선택은 이 브라우저에만 저장되고, 하단 ‘방문 분석 설정’에서 언제든 바꿀 수 있어요.</p>
<h2>문의</h2>
<p>문의 양식에 적은 답장 이메일과 내용은 답장을 위해 Amazon Web Services(서울)에 보관하고 운영자에게 메일로 전달돼요. 삭제를 원하시면 <a href="mailto:sam@minimalcollector.com">sam@minimalcollector.com</a>으로 알려 주세요.</p>
<h2>가게 정보</h2>
<p>가게 정보와 사진은 각 가게가 공개 쓰레드 댓글에 직접 올린 내용이에요. 수정·삭제를 원하는 가게는 위 메일로 알려 주시면 바로 반영할게요.</p>
<p><a href="/">← 가게 모음으로</a></p></article>`,
}));
urls.push({ loc: BASE + "/privacy.html", lastmod: "2026-12-10" });

// 6) sitemap, robots
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${esc(u.lastmod)}</lastmod></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`cats ${data.cats.length}, keywords ${activeKeywords.length}, stores ${stores.length}, sitemap urls ${urls.length}`);
