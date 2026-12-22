const CACHE_KEY = "image-annotator:gallery:v2";
const KEEP_KEY = "image-annotator:kept:v1";
const DELETE_CODE_KEY = "image-annotator:delete-code:v1";
const UNCLASSIFIED = "분류 대기";
const USE_PREFIX = "use:";
const DOUBLE_TAP_MS = 280;
const state = { categories: [], uses: [], category: "", images: [], annotations: new Map(), topics: new Map(), kept: new Set(), selected: null, query: "", view: "gallery", keptOnly: false };
const gallery = document.querySelector("#gallery");
const mapView = document.querySelector("#map-view");
const status = document.querySelector("#status");
const search = document.querySelector("#search");
const noteDialog = document.querySelector("#note-dialog");
const noteForm = document.querySelector("#note-form");
const noteInput = document.querySelector("#note-input");
const noteTitle = document.querySelector("#note-title");
const noteImage = document.querySelector("#note-image");
const noteCategory = document.querySelector("#note-category");
const noteUses = document.querySelector("#note-uses");
const noteUseList = document.querySelector("#note-use-list");
const categoryFilter = document.querySelector("#category-filter");
const deleteOpen = document.querySelector("#delete-open");
const deletePanel = document.querySelector("#delete-panel");
const deleteCodeField = document.querySelector("#delete-code-field");
const deleteCode = document.querySelector("#delete-code");
const deleteMessage = document.querySelector("#delete-message");
const deleteConfirm = document.querySelector("#delete-confirm");
const noteSaveMessage = document.querySelector("#note-save-message");
const toast = document.querySelector("#toast");
let toastTimer;

document.querySelector("#refresh").addEventListener("click", load);
search.addEventListener("input", (event) => { state.query = event.target.value.trim().toLowerCase(); renderCurrentView(); });
categoryFilter.addEventListener("change", () => { state.category = categoryFilter.value; renderCurrentView(); });
document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
document.querySelector("#dialog-close").addEventListener("click", () => noteDialog.close());
noteDialog.addEventListener("click", (event) => { if (event.target === noteDialog) noteDialog.close(); });
noteForm.addEventListener("submit", (event) => { event.preventDefault(); saveNote(); });
deleteOpen.addEventListener("click", openDeletePanel);
document.querySelector("#delete-cancel").addEventListener("click", closeDeletePanel);
deleteConfirm.addEventListener("click", deleteSelected);
deleteCode.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); deleteSelected(); } });
window.addEventListener("pageshow", (event) => { if (event.persisted) load(); });
load();

async function load() {
  state.kept = readKept();
  const cached = readCache();
  if (cached?.images?.length) {
    state.images = sortImages(cached.images);
    state.annotations = new Map(cached.annotations || []);
    state.topics = new Map(cached.topics || []);
    state.categories = cached.categories || [];
    state.uses = cached.uses || [];
    status.textContent = `${state.images.length}장의 이미지 · 캐시에서 먼저 표시했어요`;
    renderGallery();
  } else {
    status.textContent = "이미지를 불러오는 중";
  }

  try {
    const [images, settings] = await Promise.all([fetchAllImages(), fetchSettings()]);
    const [annotations, topics] = await Promise.all([
      fetchByKeys("annotations", images),
      fetchByKeys("topics", images).catch((error) => { console.warn("image_topics_unavailable", error); return new Map(); }),
    ]);
    state.images = sortImages(images);
    state.annotations = annotations;
    state.topics = topics;
    if (settings) { state.categories = settings.categories || []; state.uses = settings.uses || []; }
    writeCache();
    status.textContent = `${state.images.length}장의 이미지 · 최신 상태`;
    renderGallery();
  } catch (error) {
    if (!cached?.images?.length) {
      status.textContent = "불러오지 못했어요";
      gallery.innerHTML = `<p class="empty">이미지를 가져오지 못했어요. 잠시 후 다시 시도해보세요.</p>`;
    } else {
      status.textContent = `${state.images.length}장의 이미지 · 캐시 상태`;
    }
    console.error(error);
  }
}

async function fetchAllImages() {
  const images = new Map();
  const seen = new Set();
  let cursor = "";
  do {
    seen.add(cursor);
    const page = await getJSON(`/api/images?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store" });
    (page.images || []).forEach((image) => images.set(image.key, image));
    cursor = page.cursor || "";
  } while (cursor && !seen.has(cursor));
  return [...images.values()];
}

async function fetchByKeys(name, images) {
  const chunks = [];
  for (let start = 0; start < images.length; start += 100) chunks.push(images.slice(start, start + 100));
  const pages = await Promise.all(chunks.map((chunk) => getJSON(`/api/${name}?keys=${chunk.map((image) => encodeURIComponent(image.key)).join(",")}`, { cache: "no-store" })));
  return new Map(pages.flatMap((page) => page[name] || []).map((item) => [item.image_key, item]));
}

async function fetchSettings() {
  try { return await getJSON("/api/sort/settings", { cache: "no-store" }); }
  catch (error) { console.warn("categories_unavailable", error); return null; }
}

function topicOf(key) { return state.topics.get(key)?.topic || UNCLASSIFIED; }
// Uses are stored with the other judgment tags; settings decide which of them are uses.
function usesOf(key) { return (state.topics.get(key)?.judgment_tags || []).filter((tag) => state.uses.includes(tag)); }
function matchesCategory(image) {
  if (!state.category) return true;
  return state.category.startsWith(USE_PREFIX) ? usesOf(image.key).includes(state.category.slice(USE_PREFIX.length)) : topicOf(image.key) === state.category;
}
function renderCurrentView() { if (state.view === "map") renderMap(); else renderGallery(); }

function renderCategoryFilter() {
  const counts = new Map();
  state.images.forEach((image) => counts.set(topicOf(image.key), (counts.get(topicOf(image.key)) || 0) + 1));
  const option = (name) => `<option value="${escapeHTML(name)}">${escapeHTML(name)} (${counts.get(name) || 0})</option>`;
  const useCounts = new Map();
  state.images.forEach((image) => usesOf(image.key).forEach((name) => useCounts.set(name, (useCounts.get(name) || 0) + 1)));
  const useOption = (name) => `<option value="${USE_PREFIX}${escapeHTML(name)}">${escapeHTML(name)} (${useCounts.get(name) || 0})</option>`;
  const older = [...counts.keys()].filter((name) => name !== UNCLASSIFIED && !state.categories.includes(name)).sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b, "ko"));
  const isUse = state.category.startsWith(USE_PREFIX);
  if (isUse && !state.uses.includes(state.category.slice(USE_PREFIX.length))) state.category = "";
  if (!isUse && state.category && state.category !== UNCLASSIFIED && !state.categories.includes(state.category) && !counts.has(state.category)) state.category = "";
  categoryFilter.innerHTML = `<option value="">전체 (${state.images.length})</option><optgroup label="주제">${state.categories.map(option).join("")}${option(UNCLASSIFIED)}</optgroup>${state.uses.length ? `<optgroup label="용도">${state.uses.map(useOption).join("")}</optgroup>` : ""}${older.length ? `<optgroup label="이전 분류">${older.map(option).join("")}</optgroup>` : ""}`;
  categoryFilter.value = state.category;
}

function renderGallery() {
  renderCategoryFilter();
  const images = state.images.filter((image) => {
    const note = state.annotations.get(image.key)?.note || "";
    return matchesCategory(image) && (!state.query || `${image.key} ${note}`.toLowerCase().includes(state.query));
  });
  if (!images.length) { gallery.innerHTML = `<p class="empty">조건에 맞는 이미지가 없어요.</p>`; return; }
  const groups = new Map();
  images.forEach((image) => {
    const month = formatMonth(image.uploaded);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(image);
  });
  gallery.innerHTML = [...groups.entries()].map(([month, monthImages]) => `<section class="month-group" aria-labelledby="month-${month.replace(/[^0-9]/g, "")}"><h2 class="month-heading" id="month-${month.replace(/[^0-9]/g, "")}">${month}</h2><div class="month-items">${monthImages.map(renderCard).join("")}</div></section>`).join("");
  bindImageInteractions(gallery);
  updateSelectedUI(gallery);
  if (state.view === "map") renderMap();
}

function renderCard(image) {
    const note = state.annotations.get(image.key)?.note || "";
    const topic = state.topics.get(image.key);
    const selected = state.selected?.key === image.key ? " selected" : "";
    const noteMarkup = note.trim() ? `<div class="image-meta"><div class="annotation-preview">${escapeHTML(note)}</div></div>` : "";
    const subjectTags = topic?.subject_tags || topic?.tags || [];
    const uses = usesOf(image.key);
    const judgmentTags = (topic?.judgment_tags || []).filter((tag) => !uses.includes(tag));
    const topicMarkup = topic ? `<div class="image-topics"><span>주제 · ${escapeHTML(topic.topic)}</span>${subjectTags.length ? `<span>내용 · ${subjectTags.map(escapeHTML).join(" · ")}</span>` : ""}${uses.length ? `<span>용도 · ${uses.map(escapeHTML).join(" · ")}</span>` : ""}${judgmentTags.length ? `<span>판단 · ${judgmentTags.map(escapeHTML).join(" · ")}</span>` : ""}</div>` : "";
    return `<article class="image-object${selected}" data-key="${escapeHTML(image.key)}" tabindex="0" role="button" aria-label="${escapeHTML(image.key)} 이미지 · 한 번 눌러 링크 복사, 두 번 눌러 사진 정리">
      <div class="image-frame"><img src="${escapeHTML(image.url)}" alt="${escapeHTML(image.key)}" loading="lazy" />
        <div class="image-overlay"><time class="image-date" datetime="${escapeHTML(image.uploaded || "")}">${formatDate(image.uploaded)}</time></div>
      </div>
      ${topicMarkup}
      ${noteMarkup}
    </article>`;
}

function bindImageInteractions(root) {
  root.querySelectorAll(".image-object").forEach((node) => {
    const image = state.images.find((item) => item.key === node.dataset.key);
    let clickTimer;
    node.addEventListener("click", () => {
      // Mobile browsers do not all send dblclick, so detect the second tap here too.
      if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; openEditor(image); return; }
      clickTimer = setTimeout(() => { clickTimer = null; selectImage(image); }, DOUBLE_TAP_MS);
    });
    node.addEventListener("dblclick", (event) => { event.preventDefault(); clearTimeout(clickTimer); clickTimer = null; openEditor(image); });
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); openEditor(image); }
      if (event.key === " ") { event.preventDefault(); selectImage(image); }
    });
  });
}

function renderMap() {
  renderCategoryFilter();
  const images = filteredImages();
  if (!images.length) { mapView.innerHTML = `<p class="empty">조건에 맞는 이미지가 없어요.</p>`; return; }
  const groups = new Map();
  images.forEach((image) => {
    const topic = state.topics.get(image.key)?.topic || "분류 대기";
    if (!groups.has(topic)) groups.set(topic, []);
    groups.get(topic).push(image);
  });
  const clusters = [...groups.entries()].map(([topic, topicImages], clusterIndex) => {
    const left = 7 + (clusterIndex % 3) * 31;
    const top = 7 + Math.floor(clusterIndex / 3) * 43;
    const firstTopic = topicImages[0] ? state.topics.get(topicImages[0].key) : null;
    const subjectTags = (firstTopic?.subject_tags || firstTopic?.tags || []).slice(0, 3);
    const judgmentTags = (firstTopic?.judgment_tags || []).slice(0, 3);
    return `<section class="map-cluster" style="--cluster-left:${left}%;--cluster-top:${top}" aria-labelledby="map-${clusterIndex}">
      <div class="cluster-heading"><span class="cluster-dot"></span><div><h2 id="map-${clusterIndex}">${escapeHTML(topic)}</h2>${subjectTags.length ? `<p>내용 · ${subjectTags.map(escapeHTML).join(" · ")}</p>` : ""}${judgmentTags.length ? `<p>판단 · ${judgmentTags.map(escapeHTML).join(" · ")}</p>` : ""}</div><span>${topicImages.length}장</span></div>
      <div class="cluster-items">${topicImages.map(renderMapNode).join("")}</div>
    </section>`;
  }).join("");
  mapView.innerHTML = `<div class="map-toolbar"><div><p class="map-kicker">IMAGE MAP</p><h2>사진 사이의 방향을 한눈에 보세요.</h2><p class="map-description">이미지 내용을 읽어 만든 주제별 클러스터입니다. 아직 분석하지 않은 사진은 분류 대기 영역에 모입니다.</p></div><button class="quiet-button kept-filter${state.keptOnly ? " is-on" : ""}" id="kept-filter" type="button" aria-pressed="${state.keptOnly}">${state.keptOnly ? "전체 보기" : `남긴 사진 ${state.kept.size}장`}</button></div><div class="map-surface"><div class="map-route" aria-hidden="true"></div>${clusters}</div>`;
  mapView.querySelector("#kept-filter").addEventListener("click", () => { state.keptOnly = !state.keptOnly; renderMap(); });
  bindImageInteractions(mapView);
  mapView.querySelectorAll(".keep-toggle").forEach((button) => button.addEventListener("click", (event) => {
    event.preventDefault(); event.stopPropagation();
    toggleKept(button.dataset.key);
  }));
  updateSelectedUI(mapView);
}

function renderMapNode(image) {
  const tilt = ((hashKey(image.key) % 7) - 3) * 0.8;
  const kept = state.kept.has(image.key);
  return `<article class="image-object map-node${state.selected?.key === image.key ? " selected" : ""}" style="--tilt:${tilt}deg" data-key="${escapeHTML(image.key)}" tabindex="0" role="button" aria-label="${escapeHTML(image.key)} 이미지 · 한 번 눌러 링크 복사, 두 번 눌러 사진 정리">
    <div class="image-frame"><img src="${escapeHTML(image.url)}" alt="${escapeHTML(image.key)}" loading="lazy" /><button class="keep-toggle${kept ? " is-kept" : ""}" type="button" data-key="${escapeHTML(image.key)}" aria-label="${kept ? "남기기 해제" : "사진 남기기"}" aria-pressed="${kept}">${kept ? "남김" : "남기기"}</button></div>
    ${state.annotations.get(image.key)?.note?.trim() ? `<div class="map-note">${escapeHTML(state.annotations.get(image.key).note)}</div>` : ""}
  </article>`;
}

function filteredImages() {
  return state.images.filter((image) => {
    const note = state.annotations.get(image.key)?.note || "";
    const topic = state.topics.get(image.key)?.topic || "분류 대기";
    const classification = state.topics.get(image.key);
    const tags = [...(classification?.subject_tags || classification?.tags || []), ...(classification?.judgment_tags || [])].join(" ");
    const matchesQuery = !state.query || `${image.key} ${note} ${topic} ${tags}`.toLowerCase().includes(state.query);
    return matchesQuery && matchesCategory(image) && (!state.keptOnly || state.kept.has(image.key));
  });
}

function setView(view) {
  state.view = view === "map" ? "map" : "gallery";
  document.querySelectorAll("[data-view]").forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  gallery.hidden = state.view !== "gallery";
  mapView.hidden = state.view !== "map";
  if (state.view === "map") renderMap();
}

function selectImage(image) {
  if (!image) return;
  const x = window.scrollX;
  const y = window.scrollY;
  state.selected = image;
  updateSelectedUI(document);
  requestAnimationFrame(() => window.scrollTo({ left: x, top: y, behavior: "auto" }));
  copyImageLink(image);
}

function openEditor(image) {
  if (!image || noteDialog.open) return;
  state.selected = image;
  updateSelectedUI(document);
  const note = state.annotations.get(image.key)?.note || "";
  noteTitle.textContent = "사진 정리";
  renderNoteCategory(image);
  closeDeletePanel();
  noteImage.src = image.url;
  noteImage.alt = image.key;
  noteInput.value = note;
  noteSaveMessage.textContent = "";
  noteDialog.showModal();
  // Focusing a field opens the on-screen keyboard, so only do it with a mouse or trackpad.
  if (window.matchMedia("(pointer: fine)").matches) requestAnimationFrame(() => noteInput.focus({ preventScroll: true }));
}

function renderNoteCategory(image) {
  const current = state.topics.get(image.key)?.topic || "";
  const names = current && !state.categories.includes(current) ? [current, ...state.categories] : state.categories;
  noteCategory.innerHTML = `${current ? "" : `<option value="">${UNCLASSIFIED}</option>`}${names.map((name) => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join("")}`;
  noteCategory.value = current;
  const picked = usesOf(image.key);
  noteUses.hidden = !state.uses.length;
  noteUseList.innerHTML = state.uses.map((name) => `<label><input type="checkbox" value="${escapeHTML(name)}"${picked.includes(name) ? " checked" : ""} /><span>${escapeHTML(name)}</span></label>`).join("");
}

// uses is null when the user did not touch them, so suggestions waiting in the sorter are kept.
async function saveCategory(image, category, uses) {
  const old = state.topics.get(image.key) || {};
  const withUses = (names) => [...(old.judgment_tags || []).filter((tag) => !state.uses.includes(tag)), ...names];
  let judgmentTags = uses ? withUses(uses) : old.judgment_tags || [];
  const json = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(image.key));
  const id = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, 32);
  try {
    const { photo } = await getJSON(`/api/sort/photos/${id}`, json("PATCH", uses ? { category, uses } : { category }));
    if (photo.status === "sync_error") throw new Error(photo.error);
    if (photo.uses) judgmentTags = withUses(photo.uses);
  } catch (error) {
    if (error.status !== 404) throw error;
    // Not imported into the sorter yet: write the shared topic and keep its other fields.
    await getJSON("/api/topics", json("POST", { image_key: image.key, topic: category, tags: old.tags || [], subject_tags: old.subject_tags || old.tags || [], judgment_tags: judgmentTags, summary: old.summary || "", confidence: null, source: "manual" }));
  }
  state.topics.set(image.key, { ...state.topics.get(image.key), image_key: image.key, topic: category, judgment_tags: judgmentTags, source: "manual" });
}

function readDeleteCode() { try { return localStorage.getItem(DELETE_CODE_KEY) || ""; } catch { return ""; } }
function writeDeleteCode(code) { try { if (code) localStorage.setItem(DELETE_CODE_KEY, code); else localStorage.removeItem(DELETE_CODE_KEY); } catch { /* private browsing */ } }

function openDeletePanel() {
  deleteMessage.textContent = "";
  deleteCode.value = "";
  deleteCodeField.hidden = Boolean(readDeleteCode());
  deleteOpen.hidden = true;
  deletePanel.hidden = false;
  deletePanel.scrollIntoView({ block: "nearest" });
}

function closeDeletePanel() { deletePanel.hidden = true; deleteOpen.hidden = false; deleteCode.value = ""; }

async function deleteSelected() {
  const image = state.selected;
  if (!image || deleteConfirm.disabled) return;
  const code = readDeleteCode() || deleteCode.value.trim();
  if (!code) { deleteMessage.textContent = "삭제 코드를 입력해 주세요."; deleteCode.focus(); return; }
  deleteConfirm.disabled = true;
  deleteMessage.textContent = "삭제하는 중";
  try {
    await getJSON("/api/images/delete", { method: "POST", headers: { "Content-Type": "application/json", "X-Image-Delete-Token": code }, body: JSON.stringify({ image_key: image.key }) });
    writeDeleteCode(code);
    state.images = state.images.filter((item) => item.key !== image.key);
    state.annotations.delete(image.key);
    state.topics.delete(image.key);
    if (state.kept.delete(image.key)) writeKept();
    if (state.selected?.key === image.key) state.selected = null;
    writeCache();
    status.textContent = `${state.images.length}장의 이미지 · 최신 상태`;
    noteDialog.close();
    renderGalleryPreservingScroll();
    showToast("사진을 삭제했어요.");
  } catch (error) {
    if (error.status === 401) {
      writeDeleteCode("");
      deleteCodeField.hidden = false;
      deleteMessage.textContent = "삭제 코드가 맞지 않아요. 다시 입력해 주세요.";
    } else {
      deleteMessage.textContent = "삭제하지 못했어요. 잠시 후 다시 시도해 주세요.";
      console.error(error);
    }
  } finally { deleteConfirm.disabled = false; }
}

async function copyImageLink(image) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(image.url);
    } else {
      const helper = document.createElement("textarea");
      helper.value = image.url;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      if (!document.execCommand("copy")) throw new Error("Clipboard copy was rejected");
      helper.remove();
    }
    showToast("이미지 링크를 복사했어요.");
  } catch (error) {
    showToast("링크를 복사하지 못했어요. 브라우저 권한을 확인해보세요.", true);
    console.error(error);
  }
}

function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.classList.add("is-visible");
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2200);
}

async function saveNote() {
  const image = state.selected;
  if (!image) return;
  const button = noteForm.querySelector("button[type=submit]");
  const note = noteInput.value;
  button.disabled = true; noteSaveMessage.textContent = "저장하는 중";
  try {
    const payload = await getJSON("/api/annotations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image_key: image.key, note }) });
    state.annotations.set(image.key, payload.annotation);
    const category = noteCategory.value;
    const uses = [...noteUseList.querySelectorAll("input:checked")].map((input) => input.value);
    const usesChanged = uses.join("\n") !== state.uses.filter((name) => usesOf(image.key).includes(name)).join("\n");
    if (!category && uses.length) { noteSaveMessage.textContent = "용도를 저장하려면 카테고리도 골라 주세요"; return; }
    if (category && (usesChanged || category !== state.topics.get(image.key)?.topic)) await saveCategory(image, category, usesChanged ? uses : null);
    writeCache();
    noteSaveMessage.textContent = "저장했어요";
    renderGalleryPreservingScroll();
    noteDialog.close();
  } catch (error) { noteSaveMessage.textContent = "저장하지 못했어요"; console.error(error); }
  finally { button.disabled = false; }
}

function sortImages(images) { return [...images].sort((a, b) => dateValue(b.uploaded) - dateValue(a.uploaded)); }
function dateValue(value) { const time = Date.parse(value || ""); return Number.isFinite(time) ? time : 0; }
function formatMonth(value) { return value ? new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long" }).format(new Date(value)) : "날짜 없음"; }
function formatDate(value) { return value ? new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value)).replaceAll(". ", ".").replace(/\.$/, "") : ""; }
function readCache() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch { return null; } }
function writeCache() { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ images: state.images, annotations: [...state.annotations.entries()], topics: [...state.topics.entries()], categories: state.categories, uses: state.uses, savedAt: Date.now() })); } catch { /* private browsing or quota limits */ } }
function readKept() { try { return new Set(JSON.parse(localStorage.getItem(KEEP_KEY) || "[]")); } catch { return new Set(); } }
function writeKept() { try { localStorage.setItem(KEEP_KEY, JSON.stringify([...state.kept])); } catch { /* private browsing or quota limits */ } }
function toggleKept(key) { if (state.kept.has(key)) state.kept.delete(key); else state.kept.add(key); writeKept(); renderMap(); }
function renderGalleryPreservingScroll() { const x = window.scrollX; const y = window.scrollY; renderGallery(); requestAnimationFrame(() => window.scrollTo({ left: x, top: y, behavior: "auto" })); }
function updateSelectedUI(root) { root.querySelectorAll?.(".image-object").forEach((node) => node.classList.toggle("selected", node.dataset.key === state.selected?.key)); }
function hashKey(value) { return [...String(value)].reduce((hash, char) => ((hash << 5) - hash + char.charCodeAt(0)) | 0, 0) >>> 0; }
async function getJSON(url, options) { const response = await fetch(url, options); const payload = await response.json(); if (!response.ok) throw Object.assign(new Error(payload.error || `HTTP ${response.status}`), { status: response.status }); return payload; }
function escapeHTML(value) { return String(value).replace(/[&<>'"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" }[char])); }
