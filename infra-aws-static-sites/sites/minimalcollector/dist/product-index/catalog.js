const get = (id) => document.getElementById(id);
const sorts = new Set(["shelf", "reviews", "estimate", "price", "commission"]);
const pageSize = 50;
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

function readState() {
  const params = new URL(location.href).searchParams;
  return {
    query: params.get("q") || "",
    source: sourceButtons.some(b => b.dataset.source === params.get("source")) ? params.get("source") : "naver",
    page: /^[1-9]\d{0,5}$/.test(params.get("page") || "") ? Number(params.get("page")) : 1,
    sort: sorts.has(params.get("sort")) ? params.get("sort") : "shelf",
    units: validUnits(params.get("units")) ? Number(params.get("units")) : catalog.estimate.assumed_monthly_units
  };
}

function writeState(push) {
  render();
  const url = new URL(location.href);
  const values = {q: state.query, source: state.source, sort: state.sort, units: state.units, page: state.page};
  const defaults = {q: "", source: "naver", sort: "shelf", units: catalog.estimate.assumed_monthly_units, page: 1};
  for (const [key, value] of Object.entries(values)) {
    if (value === defaults[key]) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href !== location.href) {
    if (push) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }
}

function restore() {
  state = readState();
  get("search").value = state.query;
  get("units").value = state.units;
  get("sort").value = state.sort;
  get("units-error").hidden = true;
  get("units").removeAttribute("aria-invalid");
  writeState(false);
}

function matchText(value) {
  return value.normalize("NFKC").toLocaleLowerCase("ko").replace(/\s+/g, "");
}

function searchProducts() {
  const terms = state.query.trim().split(/\s+/).filter(Boolean).map(matchText);
  return catalog.products.filter((p) => {
    const haystack = matchText([p.name, p.seller, p.category, ...p.keywords, catalog.sources[p.source].label,
      p.source === "wholesale" ? "도매상품" : ""].join(" "));
    return terms.every((term) => haystack.includes(term));
  });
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

function openDetail(p) {
  const source = catalog.sources[p.source];
  get("detail-source").textContent = source.label + " · " + p.category;
  get("detail-title").textContent = p.name;
  get("detail-keywords").textContent = p.keywords.map((k) => "#" + k).join("  ");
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
}

function numberCell(label, value, className = "") {
  const cell = node("td", value, ("number " + className).trim());
  cell.dataset.label = label;
  return cell;
}

function productRow(p) {
  const row = node("tr");
  const product = node("button", p.name, "product");
  product.type = "button";
  product.setAttribute("aria-haspopup", "dialog");
  product.addEventListener("click", () => openDetail(p));
  const item = node("td");
  item.append(product, node("div", p.keywords.map((k) => "#" + k).join("  "), "keywords"));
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

function render() {
  const matches = searchProducts();
  const items = matches.filter((p) => state.source === "all" || shelfGroup(p) === state.source);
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
  for (const button of sourceButtons) {
    const source = button.dataset.source;
    button.setAttribute("aria-pressed", String(source === state.source));
    const n = source === "all" ? matches.length : matches.filter((p) => shelfGroup(p) === source).length;
    button.querySelector("small").textContent = count.format(n);
  }
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * pageSize;
  const visible = items.slice(start, start + pageSize);
  get("rows").replaceChildren(...visible.map(productRow));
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
  get("items").hidden = !items.length;
  get("empty").hidden = Boolean(items.length);
  get("result").textContent = "상품 " + count.format(items.length) + "개" +
    (pages > 1 ? " · " + count.format(start + 1) + "–" + count.format(start + visible.length) + "번째" : "");
  get("checked").textContent = "목록 갱신 " + catalog.as_of.replaceAll("-", ".");
  get("method").hidden = !items.length;
  get("method").textContent = "월 예상매출은 원화 단가 × " + count.format(state.units) + "개로 계산합니다. 도매꾹은 최소 주문 구간의 단가를 사용합니다.";
}

function goToPage(page, fromBottom) {
  state.page = page;
  writeState(true);
  if (fromBottom) get("result").scrollIntoView({block: "start"});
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
    restore();
    for (const nav of document.querySelectorAll(".pagination")) {
      const fromBottom = nav.hasAttribute("data-bottom");
      nav.querySelector("[data-prev]").addEventListener("click", () => goToPage(state.page - 1, fromBottom));
      nav.querySelector("[data-next]").addEventListener("click", () => goToPage(state.page + 1, fromBottom));
      nav.querySelector("select").addEventListener("change", (event) => goToPage(Number(event.target.value), fromBottom));
    }
    get("search").addEventListener("input", (event) => {
      state.query = event.target.value;
      state.page = 1;
      writeState(false);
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
    for (const button of sourceButtons) button.addEventListener("click", () => {
      state.source = button.dataset.source;
      state.page = 1;
      writeState(true);
    });
    get("reset").addEventListener("click", () => {
      state.query = "";
      state.source = "naver";
      state.page = 1;
      get("search").value = "";
      writeState(true);
      get("search").focus();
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
