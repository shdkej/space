const get = (id) => document.getElementById(id);
const sorts = new Set(["shelf", "reviews", "estimate", "price", "commission"]);
const pageSize = 50;
const defaultEmptyHint = get("empty").querySelector("p").textContent;
const count = new Intl.NumberFormat("ko-KR");
const won = (number) => number == null ? "미확인" : count.format(number) + "원";
const sourceButtons = Array.from(document.querySelectorAll("[data-source]"));
const inquiryAddress = "sam@minimalcollector.com";
const spaceKey = "product-index.naver-space";
const validSpace = /^\d{1,24}$/;
let naverSpace = "";
try {
  const saved = localStorage.getItem(spaceKey);
  if (validSpace.test(saved || "")) naverSpace = saved;
} catch { /* The connection can still be used for the current page. */ }
// A personal shelf link can carry the workspace without sending it to the site.
const linkedSpace = new URLSearchParams(location.hash.slice(1)).get("connect");
if (validSpace.test(linkedSpace || "") && (!naverSpace || naverSpace === linkedSpace)) {
  naverSpace = linkedSpace;
  try {
    localStorage.setItem(spaceKey, naverSpace);
    history.replaceState(null, "", location.pathname + location.search);
  } catch { /* Retain the fragment for reloads when storage is unavailable. */ }
}
let catalog;
let state;
let pendingProduct;
let categories;
let searchIndex;
const numericFilters = ["minPrice", "maxPrice", "minReviews", "minCommission", "maxOrder"];
const defaultFilters = {
  query: "", source: "naver", category: "", market: "",
  minPrice: "", maxPrice: "", minReviews: "", minCommission: "", maxOrder: ""
};

function connectBase() {
  return naverSpace
    ? "https://brandconnect.naver.com/" + naverSpace + "/affiliate/products"
    : catalog.sources.naver.connect_products_url;
}

function connectSearch(term) {
  const base = connectBase();
  if (!base) return null;
  const url = new URL(base + "/search");
  url.searchParams.set("query", term);
  return url.href;
}

function productDestination(p) {
  if (p.source !== "naver") return {url: p.listing_url, label: catalog.sources[p.source].link_label || "판매 페이지 열기"};
  const info = p.shopping_connect;
  const verified = info?.status === "verified" && info.product_id;
  const label = verified ? "쇼핑 커넥트에서 보기" : "쇼핑 커넥트에서 찾기";
  const base = connectBase();
  if (!base) return {url: null, label};
  if (verified) return {url: base + "/" + info.product_id, label};
  return {url: connectSearch(info?.search_term || p.name), label};
}

function setSpace(id) {
  naverSpace = id;
  try {
    if (id) localStorage.setItem(spaceKey, id);
    else localStorage.removeItem(spaceKey);
  } catch { /* Keep the selection in memory if storage is unavailable. */ }
  if (catalog) render();
  const next = id && pendingProduct ? productDestination(pendingProduct).url : null;
  get("connect-settings").close();
  if (next) location.assign(next);
}

function openConnectSettings(product) {
  pendingProduct = product;
  get("connect-target").hidden = !product;
  get("connect-target").textContent = product ? "선택한 상품 · " + product.name : "";
  get("connect-submit").textContent = product ? "연결하고 상품 열기" : "연결하기";
  get("connect-url").value = naverSpace ? "https://brandconnect.naver.com/" + naverSpace + "/affiliate/products" : "";
  get("connect-url").setCustomValidity("");
  get("disconnect").hidden = !naverSpace;
  const personalLink = get("personal-shelf");
  personalLink.hidden = !naverSpace;
  if (naverSpace) personalLink.href = location.pathname + "?source=naver#connect=" + naverSpace;
  else personalLink.removeAttribute("href");
  get("connect-settings").showModal();
}

get("open-connect").addEventListener("click", () => openConnectSettings(null));
get("connect-settings").addEventListener("close", () => { pendingProduct = null; });
get("connect-url").addEventListener("input", (event) => event.target.setCustomValidity(""));
get("connect-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = get("connect-url");
  let id;
  try {
    const url = new URL(input.value.trim());
    if (url.origin === "https://brandconnect.naver.com" && !url.username && !url.password) {
      id = url.pathname.match(/^\/(\d{1,24})(?:\/|$)/)?.[1];
    }
  } catch { /* Native URL validation handles incomplete addresses. */ }
  if (id) return setSpace(id);
  input.setCustomValidity("네이버 브랜드 커넥트에 로그인한 뒤 주소에 스페이스 번호가 보이는 상품 찾기 주소를 붙여 넣어 주세요.");
  input.reportValidity();
});
get("disconnect").addEventListener("click", () => setSpace(""));

function node(tag, value, className) {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", "lucide.svg#" + name);
  svg.append(use);
  return svg;
}

function destinationControl(p, className, caption) {
  const {url, label} = productDestination(p);
  const control = node(url ? "a" : "button", caption || label, className);
  if (url) {
    control.href = url;
    control.target = "_blank";
    control.rel = "noopener noreferrer";
    control.append(icon("arrow-up-right"));
    control.setAttribute("aria-label", p.name + " · " + label + " (새 창)");
  } else {
    control.type = "button";
    control.setAttribute("aria-haspopup", "dialog");
    control.setAttribute("aria-label", p.name + " · " + label + " (스페이스 연결)");
    control.addEventListener("click", () => openConnectSettings(p));
  }
  return control;
}

function validUnits(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 1000000;
}

function shelfGroup(p) {
  if (Object.hasOwn(catalog.china_marketplaces, p.source)) return "china";
  if (p.source !== "naver") return p.source;
  return p.shopping_connect?.status === "verified" && p.shopping_connect.product_id ? "naver" : "candidate";
}

function allowsSource(scope, group) {
  return scope === "all" || scope === group;
}

function clearInapplicableFilters(filters) {
  if (!allowsSource(filters.source, "china")) filters.market = "";
  if (!allowsSource(filters.source, "naver")) filters.minCommission = "";
  if (!allowsSource(filters.source, "wholesale")) filters.maxOrder = "";
}

function numericValue(key, raw) {
  if (raw == null || !/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim())) return "";
  const value = Number(raw);
  if (key === "minCommission") return value <= 100 ? value : "";
  return Number.isSafeInteger(value) ? value : "";
}

function readState() {
  const params = new URL(location.href).searchParams;
  const filters = {
    ...defaultFilters,
    query: params.get("q") || "",
    source: sourceButtons.some(b => b.dataset.source === params.get("source")) ? params.get("source") : "naver",
    category: categories.includes(params.get("category")) ? params.get("category") : "",
    market: Object.hasOwn(catalog.china_marketplaces, params.get("market")) ? params.get("market") : "",
    page: /^[1-9]\d{0,5}$/.test(params.get("page") || "") ? Number(params.get("page")) : 1,
    sort: sorts.has(params.get("sort")) ? params.get("sort") : "shelf",
    units: validUnits(params.get("units")) ? Number(params.get("units")) : catalog.estimate.assumed_monthly_units
  };
  for (const key of numericFilters) filters[key] = numericValue(key, params.get(key));
  clearInapplicableFilters(filters);
  return filters;
}

function writeState(push) {
  render();
  const url = new URL(location.href);
  const {query, ...rest} = state;
  const values = {q: query, ...rest};
  const defaults = {...defaultFilters, q: "", sort: "shelf", units: catalog.estimate.assumed_monthly_units, page: 1};
  for (const [key, value] of Object.entries(values)) {
    if (value === defaults[key]) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href !== location.href) {
    if (push) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }
}

function syncFilterInputs() {
  get("search").value = state.query;
  for (const key of numericFilters) get(key).value = state[key];
}

function restore() {
  state = readState();
  syncFilterInputs();
  get("units").value = state.units;
  get("sort").value = state.sort;
  get("units-error").hidden = true;
  get("units").removeAttribute("aria-invalid");
  writeState(false);
}

function matchText(value) {
  return value.normalize("NFKC").toLocaleLowerCase("ko").replace(/\s+/g, "");
}

function makeSearchIndex(p) {
  return matchText([p.name, p.seller, p.category, ...(p.keywords || []), catalog.sources[p.source].label,
    p.source === "wholesale" ? "도매상품" : ""].join(" "));
}

function commonMatches() {
  const terms = state.query.trim().split(/\s+/).filter(Boolean).map(matchText);
  return catalog.products.filter((p, i) => {
    if (state.minPrice !== "" && !(Number.isFinite(p.price_krw) && p.price_krw >= state.minPrice)) return false;
    if (state.maxPrice !== "" && !(Number.isFinite(p.price_krw) && p.price_krw <= state.maxPrice)) return false;
    if (state.minReviews !== "" && !(Number.isFinite(p.review_count) && p.review_count >= state.minReviews)) return false;
    return terms.every(term => searchIndex[i].includes(term));
  });
}

// Counts on source tabs predict the state after switching, including the removal of source-specific conditions.
function matchesSource(p, scope, ignoreMarket = false) {
  const group = shelfGroup(p);
  if (!allowsSource(scope, group)) return false;
  if (allowsSource(scope, "naver") && state.minCommission !== "") {
    const rate = p.shopping_connect?.commission_percent;
    if (group !== "naver" || !Number.isFinite(rate) || rate < state.minCommission) return false;
  }
  if (allowsSource(scope, "wholesale") && state.maxOrder !== "") {
    if (group !== "wholesale" || !Number.isFinite(p.min_order_units) || p.min_order_units > state.maxOrder) return false;
  }
  return ignoreMarket || !allowsSource(scope, "china") || !state.market || p.source === state.market;
}

function updateOptions(key, choices, items, field) {
  const totals = new Map();
  for (const p of items) totals.set(p[field], (totals.get(p[field]) || 0) + 1);
  const options = [new Option("전체 (" + count.format(items.length) + ")", "")];
  for (const [value, label] of choices) {
    const n = totals.get(value) || 0;
    if (n || state[key] === value) options.push(new Option(label + " (" + count.format(n) + ")", value));
  }
  const select = get(key);
  select.replaceChildren(...options);
  select.value = state[key];
}

function filterLabel(key, value) {
  switch (key) {
    case "query": return "검색어 “" + value + "”";
    case "source": return sourceButtons.find(b => b.dataset.source === value).firstChild.textContent.trim();
    case "category": return value;
    case "market": return catalog.china_marketplaces[value].label;
    case "minPrice": return won(value) + " 이상";
    case "maxPrice": return won(value) + " 이하";
    case "minReviews": return "리뷰 " + count.format(value) + "건 이상";
    case "minCommission": return "수수료 " + value + "% 이상";
    case "maxOrder": return "최소 주문 " + count.format(value) + "개 이하";
  }
}

function updateFilterSummary() {
  const chips = [];
  let detailed = 0;
  for (const key of Object.keys(defaultFilters)) {
    const value = state[key];
    if (value === "" || (key === "source" && value === "all")) continue;
    if (key !== "source" && key !== "query") detailed++;
    const label = filterLabel(key, value);
    const chip = node("button", label, "filter-chip");
    chip.type = "button";
    chip.dataset.remove = key;
    chip.setAttribute("aria-label", label + " 조건 해제");
    chip.append(icon("x"));
    chips.push(chip);
  }
  get("filter-chips").replaceChildren(...chips);
  get("facet-count").textContent = String(detailed);
  get("facet-count").hidden = detailed === 0;
  get("clear-filters").hidden = Object.entries(defaultFilters).every(([key, value]) => state[key] === value);
}

function filterError() {
  const invalid = numericFilters.filter(key => !get(key).validity.valid ||
    (get(key).value !== "" && numericValue(key, get(key).value) === ""));
  const reversed = state.minPrice !== "" && state.maxPrice !== "" && state.minPrice > state.maxPrice;
  const message = get("price-error");
  message.textContent = invalid.length ? "조건에 올바른 숫자를 입력해 주세요. 수수료는 0~100%, 수량과 원화 금액은 0 이상의 정수로 입력합니다." :
    reversed ? "최저 가격을 최고 가격 이하로 입력해 주세요." : "";
  message.hidden = !message.textContent;
  for (const key of numericFilters) {
    if (invalid.includes(key) || (reversed && ["minPrice", "maxPrice"].includes(key))) get(key).setAttribute("aria-invalid", "true");
    else get(key).removeAttribute("aria-invalid");
  }
  return invalid.length > 0 || reversed;
}

function reviews(p) {
  return p.review_count == null ? "미확인" : count.format(p.review_count) + "건";
}

function estimate(p) {
  return p.price_krw == null ? null : p.price_krw * state.units;
}

function displayPrice(p) {
  return won(p.price_krw);
}

let selectedKeyword = "";
let reportIndex;
let reportRequest;
const insights = get("keyword-insights");
const googleTrend = get("google-trend");

function keywordButton(keyword) {
  const button = node("button", "#" + keyword);
  button.type = "button";
  return button;
}

function showNaverReport() {
  const link = get("keyword-naver");
  const hash = reportIndex?.reports?.[selectedKeyword];
  const ready = /^N_[a-f0-9]{32}$/.test(hash || "");
  link.href = ready ? "https://datalab.naver.com/keyword/trendResult.naver?hashKey=" + hash :
    "https://datalab.naver.com/keyword/trendSearch.naver";
  link.replaceChildren(document.createTextNode(ready
    ? "네이버 데이터랩 · " + reportIndex.start + " ~ " + reportIndex.end + " "
    : "네이버 데이터랩 검색창 열기 "), icon("arrow-up-right"));
  get("naver-search-help").hidden = ready;
  get("naver-search-hint").textContent = ready ? "" : "검색창의 주제어에 ‘" + selectedKeyword + "’를 입력해 주세요.";
}

async function loadReports() {
  if (reportIndex) return;
  try {
    reportRequest ??= fetch("keyword-trends.json").then(response => {
      if (!response.ok) throw Error("report index unavailable");
      return response.json();
    });
    reportIndex = await reportRequest;
    showNaverReport();
  } catch {
    reportRequest = null; // The source link works while offline or before a new keyword is indexed.
  }
}

function googleQuery(keyword) {
  return new URLSearchParams({q: keyword, geo: "KR", date: "today 12-m", hl: "ko"});
}

function googleTrendsURL(keyword) {
  return "https://trends.google.com/trends/explore?" + googleQuery(keyword);
}

function googleFrame(keyword) {
  const request = {comparisonItem: [{keyword, geo: "KR", time: "today 12-m"}], category: 0, property: ""};
  const query = new URLSearchParams({hl: "ko", tz: "-540", req: JSON.stringify(request), eq: googleQuery(keyword).toString()});
  const frame = node("iframe");
  frame.title = keyword + " · Google 검색 관심도";
  frame.dataset.keyword = keyword;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.src = "https://trends.google.com/trends/embed/explore/TIMESERIES?" + query;
  return frame;
}

function showGoogleChart() {
  const chart = get("google-chart");
  if (!selectedKeyword || !insights.open || !googleTrend.open || !get("detail").open) {
    chart.replaceChildren();
    return;
  }
  if (chart.firstElementChild?.dataset.keyword === selectedKeyword) return;
  chart.replaceChildren(googleFrame(selectedKeyword));
}

function selectKeyword(keyword) {
  selectedKeyword = keyword;
  get("keyword-copy-status").textContent = "";
  for (const button of get("detail-keywords").children) {
    button.setAttribute("aria-pressed", String(button.dataset.keyword === keyword));
  }
  get("keyword-volume").href = "https://app.mgunexcel.com/keyword?" + new URLSearchParams({q: keyword});
  get("keyword-google").href = googleTrendsURL(keyword);
  showNaverReport();
  showGoogleChart();
}

get("copy-keyword").addEventListener("click", async () => {
  const keyword = selectedKeyword;
  try {
    await navigator.clipboard.writeText(keyword);
    if (keyword === selectedKeyword) get("keyword-copy-status").textContent = "복사했습니다.";
  } catch {
    get("keyword-copy-status").textContent = keyword;
    const range = document.createRange();
    range.selectNodeContents(get("keyword-copy-status"));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
});

insights.addEventListener("toggle", () => {
  if (insights.open) loadReports();
  else googleTrend.open = false;
  showGoogleChart();
});
googleTrend.addEventListener("toggle", showGoogleChart);
get("detail").addEventListener("close", () => {
  googleTrend.open = false;
  get("google-chart").replaceChildren();
});

function openDetail(p, keyword) {
  const source = catalog.sources[p.source];
  get("detail-source").textContent = source.label + " · " + p.category;
  get("detail-title").textContent = p.name;
  const keywords = p.keywords || [];
  googleTrend.open = false;
  insights.hidden = keywords.length === 0;
  insights.open = Boolean(keyword);
  get("detail-keywords").replaceChildren(...keywords.map(term => {
    const button = keywordButton(term);
    button.dataset.keyword = term;
    button.addEventListener("click", () => selectKeyword(term));
    return button;
  }));
  selectKeyword(keyword || keywords[0] || "");
  const fields = [
    ["판매처", p.seller || source.label + " · 입점 판매자 미확인"], ["표시 단가", displayPrice(p)],
    ["표시 리뷰 수", reviews(p)], ["월 예상매출", won(estimate(p))],
    ["매출 계산", p.price_krw == null ? "단가 확인 후 계산" : won(p.price_krw) + " × 월 " + count.format(state.units) + "개"], ["확인일", p.observed_on]
  ];
  if (p.reference_price) {
    const ref = p.reference_price;
    const amount = new Intl.NumberFormat("ko-KR", {style: "currency", currency: ref.currency}).format(ref.amount);
    fields.push(["과거 참고가", amount + " · " + ref.basis + " (" + ref.period + ")"]);
  }
  if (p.min_order_units != null) fields.push(["최소 주문수량", count.format(p.min_order_units) + "개"]);
  if (p.source === "naver") {
    const info = p.shopping_connect;
    const status = info?.status === "verified" ? "제휴 확인 · 수수료 " + info.commission_percent + "%" : "제휴 미확인";
    fields.push(["쇼핑 커넥트", status + (info?.checked_on ? " (" + info.checked_on + ")" : "")]);
  }
  get("facts").replaceChildren(...fields.flatMap(([name, value]) => [node("dt", name), node("dd", value)]));
  get("detail-note").textContent = source.price_basis + " " + source.review_basis + " 월 예상매출은 가정값입니다.";
  const primary = destinationControl(p, "ink-button");
  primary.id = "detail-link";
  get("detail-link").replaceWith(primary);
  get("original-link").hidden = p.source !== "naver";
  get("original-link").href = p.listing_url;
  get("detail").showModal();
  if (keyword) get("detail-keywords").querySelector('[aria-pressed="true"]').focus();
}

function numberCell(label, value, className = "") {
  const cell = node("td", value, ("number " + className).trim());
  cell.dataset.label = label;
  return cell;
}

const googleSnapshots = new Map([
  ["데스크매트", {src: "google-deskmat-20261209.png", checked: "2026.12.09", alt: "데스크매트의 1년 검색 관심도. 봄에 최고점을 찍고 연말에 다시 상승했습니다."}]
]);

const listChartObserver = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    listChartObserver.unobserve(entry.target);
    if (entry.target.isConnected) loadListChart(entry.target);
  }
}) : null;

function loadListChart(slot) {
  if (!slot.isConnected || slot.querySelector("iframe")) return;
  const frame = googleFrame(slot.dataset.keyword);
  frame.loading = "lazy";
  frame.addEventListener("error", () => {
    slot.replaceChildren(node("p", "차트를 불러오지 못했습니다. Google 트렌드 원문을 확인해 주세요."));
    slot.classList.add("unavailable");
  }, {once: true});
  slot.replaceChildren(frame);
}

function sourceLink(label, url) {
  const link = node("a", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

const listKeywordChoices = new Map();

function listTrend(p) {
  const box = node("section", undefined, "list-trend");
  box.id = "google-trend-" + p.id;
  box.tabIndex = -1;
  const heading = node("label", undefined, "trend-heading");
  const picker = node("select");
  picker.setAttribute("aria-label", p.name + "의 Google 검색 키워드");
  for (const keyword of p.keywords) picker.add(new Option(keyword, keyword));
  picker.value = listKeywordChoices.get(p.id) || p.keywords[0];
  picker.addEventListener("change", () => {
    listKeywordChoices.set(p.id, picker.value);
    syncListTrends(get("rows"));
  });
  const field = node("span", undefined, "select-field");
  field.append(picker, icon("chevron-down"));
  heading.append(node("strong", "Google 검색 관심도"), field);
  box.append(heading, node("div", undefined, "trend-body"));
  return box;
}

function jumpToListChart(id) {
  const link = node("a", "목록의 같은 키워드 차트 보기");
  link.href = "#" + id;
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = get(id);
    if (!target) return;
    event.preventDefault();
    target.focus({preventScroll: true});
    target.scrollIntoView({block: "center"});
  });
  return link;
}

function syncListTrends(rows) {
  const first = new Map();
  for (const box of rows.querySelectorAll(".list-trend")) {
    const keyword = box.querySelector("select").value;
    const snapshot = googleSnapshots.get(keyword);
    const owner = snapshot ? "" : first.get(keyword) || "";
    if (!owner) first.set(keyword, box.id);
    if (keyword === box.dataset.keyword && owner === box.dataset.owner) continue;
    box.dataset.keyword = keyword;
    box.dataset.owner = owner;
    box.setAttribute("aria-label", keyword + " Google 검색 관심도");
    const body = box.querySelector(".trend-body");
    const oldSlot = body.querySelector(".trend-widget");
    if (oldSlot) listChartObserver?.unobserve(oldSlot);
    body.replaceChildren();
    if (snapshot) {
      const img = node("img", undefined, "trend-line");
      img.src = snapshot.src;
      img.width = 459;
      img.height = 157;
      img.alt = snapshot.alt;
      body.append(img, node("small", snapshot.checked + " 확인 · 이전 12개월"));
    } else if (owner) {
      body.append(jumpToListChart(owner));
    } else {
      const slot = node("div", undefined, "trend-widget");
      slot.dataset.keyword = keyword;
      body.append(slot);
      if (listChartObserver) listChartObserver.observe(slot);
      else loadListChart(slot);
    }
    const links = node("div", undefined, "trend-links");
    links.append(sourceLink("Google 검색", "https://www.google.com/search?" + new URLSearchParams({q: keyword})),
      sourceLink("트렌드 원문", googleTrendsURL(keyword)));
    body.append(links);
  }
}

let previousList = [];
let previousUnits;
let previousSpace;

function showRows(products) {
  if (previousUnits === state.units && previousSpace === naverSpace && previousList.length === products.length &&
      products.every((product, index) => product === previousList[index])) return;
  listChartObserver?.disconnect();
  const rows = get("rows");
  rows.replaceChildren(...products.map(productRow));
  syncListTrends(rows);
  previousList = products;
  previousUnits = state.units;
  previousSpace = naverSpace;
}

function productRow(p) {
  const row = node("tr");
  const product = node("button", p.name, "product");
  product.type = "button";
  product.setAttribute("aria-haspopup", "dialog");
  product.addEventListener("click", () => openDetail(p));
  const item = node("td");
  const keywords = node("div", undefined, "keywords");
  for (const term of p.keywords || []) {
    const button = keywordButton(term);
    button.setAttribute("aria-label", term + " 검색량·트렌드 보기");
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => openDetail(p, term));
    keywords.append(button);
  }
  item.append(product, keywords);
  if (p.keywords?.length) item.append(listTrend(p));
  const outlet = node("td");
  const isNaver = p.source === "naver";
  const separateSource = isNaver || Boolean(catalog.sources[p.source].link_label);
  const link = destinationControl(p, separateSource ? "connect-row" : "store", separateSource ? undefined : p.seller);
  if (separateSource) outlet.append(node("span", p.seller || catalog.sources[p.source].label, "store"), link);
  else outlet.append(link, node("div", catalog.sources[p.source].label, "source-caption"));
  const price = numberCell("가격", displayPrice(p));
  if (shelfGroup(p) === "naver") {
    outlet.append(node("div", "수수료 " + p.shopping_connect.commission_percent + "%", "source-caption"));
  }
  if (p.source === "wholesale") price.append(node("div", "최소 " + count.format(p.min_order_units) + "개", "min-order"));
  row.append(item, outlet, price, numberCell("리뷰 수", reviews(p)), numberCell("예상매출 / 월", won(estimate(p)), "revenue"));
  return row;
}

function emptyHint() {
  const priced = state.minPrice !== "" || state.maxPrice !== "";
  const reviewed = state.minReviews !== "";
  if (!priced && !reviewed) return defaultEmptyHint;
  const scope = catalog.products.filter(p => allowsSource(state.source, shelfGroup(p)) && (!state.market || p.source === state.market));
  if (!scope.length) return defaultEmptyHint;
  const missingPrice = priced && !scope.some(p => Number.isFinite(p.price_krw));
  const missingReviews = reviewed && !scope.some(p => Number.isFinite(p.review_count));
  if (!missingPrice && !missingReviews) return defaultEmptyHint;
  const fields = missingPrice && missingReviews ? "가격과 리뷰 수" : missingPrice ? "가격" : "리뷰 수";
  return "이 출처에는 " + fields + " 정보가 확인된 상품이 없습니다. 해당 조건을 해제하거나 다른 출처를 선택해 주세요.";
}

function render() {
  const invalid = filterError();
  const pool = invalid ? [] : commonMatches();
  const inCategory = p => !state.category || p.category === state.category;
  const scoped = pool.filter(p => matchesSource(p, state.source));
  const items = scoped.filter(inCategory);
  const categorized = pool.filter(inCategory);
  get("market-field").hidden = !allowsSource(state.source, "china");
  get("order-field").hidden = !allowsSource(state.source, "wholesale");
  get("commission-field").hidden = !allowsSource(state.source, "naver");
  updateOptions("category", categories.map(c => [c, c]), scoped, "category");
  if (!get("market-field").hidden) {
    const markets = Object.entries(catalog.china_marketplaces).map(([value, market]) => [value, market.label]);
    updateOptions("market", markets, categorized.filter(p => matchesSource(p, state.source, true)), "source");
  }
  updateFilterSummary();
  if (state.sort === "reviews") items.sort((a, b) => (b.review_count ?? -1) - (a.review_count ?? -1));
  if (state.sort === "estimate") items.sort((a, b) => estimate(b) - estimate(a));
  if (state.sort === "price") items.sort((a, b) => (a.price_krw ?? Infinity) - (b.price_krw ?? Infinity));
  if (state.sort === "commission") items.sort((a, b) =>
    (b.shopping_connect?.commission_percent ?? -1) - (a.shopping_connect?.commission_percent ?? -1));
  if (state.source === "all") {
    items.sort((a, b) => Number(shelfGroup(b) === "naver") - Number(shelfGroup(a) === "naver"));
  }
  const search = get("discover-connect");
  const query = state.query.trim();
  search.href = query ? connectSearch(query) : connectBase();
  search.replaceChildren(query ? "쇼핑 커넥트에서 이 검색어로 찾기" : "쇼핑 커넥트 전체 상품 찾기", icon("arrow-up-right"));
  get("clear-search").hidden = !state.query;
  const mobileSource = get("source-mobile");
  for (const button of sourceButtons) {
    const source = button.dataset.source;
    button.setAttribute("aria-pressed", String(source === state.source));
    const n = categorized.filter(p => matchesSource(p, source)).length;
    button.querySelector("small").textContent = count.format(n);
    mobileSource.querySelector('option[value="' + source + '"]').textContent = filterLabel("source", source) + " (" + count.format(n) + ")";
  }
  mobileSource.value = state.source;
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * pageSize;
  const visible = items.slice(start, start + pageSize);
  showRows(visible);
  for (const nav of document.querySelectorAll(".pagination")) {
    nav.hidden = pages === 1;
    nav.querySelector("[data-prev]").disabled = state.page === 1;
    nav.querySelector("[data-next]").disabled = state.page === pages;
    const select = nav.querySelector("select");
    if (select.options.length !== pages) {
      select.replaceChildren(...Array.from({length: pages}, (_, i) => new Option((i + 1) + " / " + pages, String(i + 1))));
    }
    select.value = String(state.page);
  }
  get("list-trend-guide").hidden = !items.length;
  get("items").hidden = !items.length;
  get("empty").hidden = Boolean(items.length);
  if (!items.length) get("empty-hint").textContent = invalid ? get("price-error").textContent : emptyHint();
  get("total-count").textContent = "/ 전체 " + count.format(catalog.products.length) + "개";
  get("results-link").textContent = "상품 " + count.format(items.length) + "개 보기";
  get("result").textContent = "상품 " + count.format(items.length) + "개" +
    (pages > 1 ? " · " + count.format(start + 1) + "–" + count.format(start + visible.length) + "번째" : "");
  get("checked").textContent = "목록 갱신 " + catalog.as_of.replaceAll("-", ".");
  get("method").hidden = !items.length;
  get("method").textContent = "월 예상매출은 원화 단가 × " + count.format(state.units) + "개로 계산합니다. 도매꾹은 최소 주문 구간의 단가를 사용합니다.";
}

function goToPage(page, fromBottom) {
  state.page = page;
  writeState(true);
  if (fromBottom) document.querySelector(".result-section").scrollIntoView({block: "start"});
}

function refreshChinaSearch() {
  const term = get("china-search").value.trim();
  const links = get("china-links");
  links.replaceChildren();
  if (!term) return;
  for (const market of Object.values(catalog.china_marketplaces)) {
    const url = new URL(market.search_url);
    url.searchParams.set(market.query_param, term);
    const anchor = node("a", market.label, "feed");
    anchor.href = url.href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.append(icon("arrow-up-right"));
    links.append(anchor);
  }
}

async function loadCatalog() {
  try {
    const response = await fetch("products.json?v=connect-primary-1");
    if (!response.ok) throw new Error("catalog unavailable");
    catalog = await response.json();
    categories = [...new Set(catalog.products.map(p => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
    searchIndex = catalog.products.map(makeSearchIndex);
    const confirmed = catalog.products.filter(p => shelfGroup(p) === "naver");
    const rates = confirmed.map(p => p.shopping_connect.commission_percent).filter(Number.isFinite);
    if (rates.length) {
      const lo = Math.min(...rates), hi = Math.max(...rates);
      get("cover-count").textContent = count.format(confirmed.length) + "개";
      get("cover-commission").textContent = (lo === hi ? lo : lo + "–" + hi) + "%";
      get("overview").hidden = false;
    }
    get("china-search").addEventListener("input", refreshChinaSearch);
    refreshChinaSearch();
    const wide = matchMedia("(min-width: 960px)");
    const syncDisclosure = () => { get("advanced-filters").open = wide.matches; };
    syncDisclosure();
    wide.addEventListener("change", syncDisclosure);
    restore();
    if (location.hash.startsWith("#google-trend-")) {
      get(location.hash.slice(1))?.scrollIntoView({block: "center"});
    }
    for (const nav of document.querySelectorAll(".pagination")) {
      const fromBottom = nav.hasAttribute("data-bottom");
      nav.querySelector("[data-prev]").addEventListener("click", () => goToPage(state.page - 1, fromBottom));
      nav.querySelector("[data-next]").addEventListener("click", () => goToPage(state.page + 1, fromBottom));
      nav.querySelector("select").addEventListener("change", (event) => goToPage(Number(event.target.value), fromBottom));
    }
    for (const id of ["search", ...numericFilters]) {
      const field = get(id);
      let editing = false;
      field.addEventListener("blur", () => { editing = false; });
      field.addEventListener("input", () => {
        const key = id === "search" ? "query" : id;
        state[key] = id === "search" ? field.value : numericValue(key, field.value);
        state.page = 1;
        writeState(!editing);
        editing = true;
      });
    }
    for (const key of ["market", "category"]) get(key).addEventListener("change", event => {
      state[key] = event.target.value;
      state.page = 1;
      writeState(true);
    });
    get("clear-search").addEventListener("click", () => {
      const input = get("search");
      input.value = "";
      input.dispatchEvent(new Event("input"));
      input.focus();
    });
    get("sort").addEventListener("change", (event) => {
      state.sort = event.target.value;
      state.page = 1;
      writeState(true);
    });
    get("units").addEventListener("input", (event) => {
      const valid = validUnits(event.target.value);
      get("units-error").hidden = valid;
      event.target.setAttribute("aria-invalid", String(!valid));
      if (valid) {
        state.units = Number(event.target.value);
        writeState(false);
      }
    });
    get("source-mobile").addEventListener("change", event => {
      sourceButtons.find(button => button.dataset.source === event.target.value).click();
    });
    for (const button of sourceButtons) button.addEventListener("click", () => {
      state.source = button.dataset.source;
      clearInapplicableFilters(state);
      state.page = 1;
      syncFilterInputs();
      writeState(true);
    });
    get("filter-chips").addEventListener("click", event => {
      const chip = event.target.closest("button[data-remove]");
      if (!chip) return;
      const key = chip.dataset.remove;
      const index = Array.from(chip.parentElement.children).indexOf(chip);
      state[key] = key === "source" ? "all" : "";
      state.page = 1;
      syncFilterInputs();
      writeState(true);
      const chips = get("filter-chips").children;
      (chips[Math.min(index, chips.length - 1)] || get("result")).focus();
    });
    for (const id of ["reset", "clear-filters"]) get(id).addEventListener("click", () => {
      Object.assign(state, defaultFilters, {page: 1});
      syncFilterInputs();
      writeState(true);
      get("search").focus();
    });
    get("results-link").addEventListener("click", () => {
      const invalid = get("advanced-filters").querySelector('[aria-invalid="true"]');
      if (invalid) {
        invalid.focus();
        return;
      }
      if (!wide.matches) get("advanced-filters").open = false;
      const result = get("result");
      result.focus({preventScroll: true});
      document.querySelector(".result-section").scrollIntoView({block: "start"});
    });
    window.addEventListener("popstate", restore);
  } catch {
    get("result").textContent = "목록을 표시할 수 없습니다.";
    get("load-error").hidden = false;
  }
}

function inquiryDraft() {
  const data = new FormData(get("request-form"));
  const value = (key) => String(data.get(key) || "").trim();
  const subject = "[상품 서가] " + value("company") + " · " + value("product") + " 등록 문의";
  const body = ["브랜드 또는 판매처: " + value("company"), "제품명: " + value("product"),
    "제품 링크: " + (value("url") || "미입력"), "", value("message")].join("\n");
  return {subject, body};
}

for (const form of [get("connect-form"), get("request-form")]) {
  const message = form.querySelector(".validation");
  form.addEventListener("invalid", (event) => {
    event.preventDefault();
    const field = event.target;
    if (field !== form.querySelector(":invalid")) return;
    message.hidden = false;
    message.textContent = field.labels[0].textContent + " · " + field.validationMessage;
    field.setAttribute("aria-invalid", "true");
    field.focus();
  }, true);
  form.addEventListener("input", (event) => {
    message.hidden = true;
    event.target.removeAttribute("aria-invalid");
  });
  form.closest("dialog").addEventListener("close", () => {
    message.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach(field => field.removeAttribute("aria-invalid"));
  });
}

get("open-inquiry").addEventListener("click", () => {
  get("copy-status").textContent = "";
  get("copy-fallback").hidden = true;
  get("inquiry").showModal();
});
document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});
get("request-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const {subject, body} = inquiryDraft();
  location.href = "mailto:" + inquiryAddress + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
});
get("copy-inquiry").addEventListener("click", async () => {
  if (!get("request-form").reportValidity()) return;
  const {subject, body} = inquiryDraft();
  const text = "받는 주소: " + inquiryAddress + "\n제목: " + subject + "\n\n" + body;
  try {
    await navigator.clipboard.writeText(text);
    get("copy-status").textContent = "받는 주소와 문의 내용을 복사했습니다.";
    get("copy-fallback").hidden = true;
  } catch {
    const fallback = get("copy-fallback");
    fallback.value = text;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    get("copy-status").textContent = "선택된 문의 내용을 복사해 메일에 붙여 넣으세요.";
  }
});
loadCatalog();
