(() => {
  "use strict";

  const STORAGE_STARS = "sns-finder-stars-v1";
  const STORAGE_MEMOS = "sns-finder-memos-v1";
  const STORAGE_COLS = "sns-finder-cols-v1";

  const state = {
    source: null,
    items: [],
    platform: "all",
    category: "all",
    format: "all",
    query: "",
    sort: "newest",
    starredOnly: false,
    embedOnly: false,
    cols: loadCols(),
    stars: loadSet(STORAGE_STARS),
    memos: loadObj(STORAGE_MEMOS),
    activeModalId: null,
  };

  const dom = {
    cardGrid: document.getElementById("cardGrid"),
    resultSummary: document.getElementById("resultSummary"),
    activeChips: document.getElementById("activeChips"),
    emptyState: document.getElementById("emptyState"),
    errorState: document.getElementById("errorState"),
    errorDetail: document.getElementById("errorDetail"),
    retryBtn: document.getElementById("retryBtn"),
    emptyResetBtn: document.getElementById("emptyResetBtn"),
    sortSelect: document.getElementById("sortSelect"),
    searchInput: document.getElementById("searchInput"),
    searchClearBtn: document.getElementById("searchClearBtn"),
    platformFilters: document.getElementById("platformFilters"),
    categoryFilters: document.getElementById("categoryFilters"),
    formatFilters: document.getElementById("formatFilters"),
    starredOnlyToggle: document.getElementById("starredOnlyToggle"),
    embedOnlyToggle: document.getElementById("embedOnlyToggle"),
    starredCount: document.getElementById("starredCount"),
    embedCount: document.getElementById("embedCount"),
    shortlistTotal: document.getElementById("shortlistTotal"),
    exportMarkdownBtn: document.getElementById("exportMarkdownBtn"),
    resetAllBtn: document.getElementById("resetAllBtn"),
    syncedAt: document.getElementById("syncedAt"),
    sidebarSub: document.getElementById("sidebarSub"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    openSidebarBtn: document.getElementById("openSidebarBtn"),
    closeSidebarBtn: document.getElementById("closeSidebarBtn"),
    mobileFilterCount: document.getElementById("mobileFilterCount"),
    detailModal: document.getElementById("detailModal"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    modalPlatform: document.getElementById("modalPlatform"),
    modalAuthor: document.getElementById("modalAuthor"),
    modalDate: document.getElementById("modalDate"),
    modalOriginalLink: document.getElementById("modalOriginalLink"),
    modalEmbedStage: document.getElementById("modalEmbedStage"),
    modalTitle: document.getElementById("modalTitle"),
    modalMetaList: document.getElementById("modalMetaList"),
    modalMemoInput: document.getElementById("modalMemoInput"),
    modalStarBtn: document.getElementById("modalStarBtn"),
    modalCopyBtn: document.getElementById("modalCopyBtn"),
    modalNotionLink: document.getElementById("modalNotionLink"),
    toast: document.getElementById("toast"),
  };

  // Card registry (DOM nodes stay mounted to avoid reloading embeds on filter change)
  const cardNodes = new Map();
  let embedObserver = null;
  let resizeObserver = null;
  let processTimer = null;
  const loadedScripts = { instagram: false, threads: false };

  function loadSet(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set(Array.isArray(raw) ? raw : []);
    } catch {
      return new Set();
    }
  }

  function saveSet(key, set) {
    try {
      localStorage.setItem(key, JSON.stringify([...set]));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadObj(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function saveObj(key, obj) {
    try {
      localStorage.setItem(key, JSON.stringify(obj));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadCols() {
    try {
      const v = localStorage.getItem(STORAGE_COLS);
      return v === "1" ? "1" : "2";
    } catch {
      return "2";
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.hidden = true;
    }, 2200);
  }

  // =========================================================
  // Official Meta Embed Script Loader + Scaling
  // =========================================================
  function ensureEmbedScript(platform) {
    if (loadedScripts[platform]) {
      scheduleEmbedProcess();
      return;
    }
    loadedScripts[platform] = true;
    const s = document.createElement("script");
    s.async = true;
    s.src =
      platform === "instagram"
        ? "https://www.instagram.com/embed.js"
        : "https://www.threads.com/embed.js";
    s.onload = () => scheduleEmbedProcess();
    document.body.appendChild(s);
  }

  function scheduleEmbedProcess() {
    clearTimeout(processTimer);
    processTimer = setTimeout(() => {
      if (window.instgrm && window.instgrm.Embeds && typeof window.instgrm.Embeds.process === "function") {
        window.instgrm.Embeds.process();
      }
      // Also re-scale all hydrated stages after Meta inserts iframes
      document.querySelectorAll(".embed-viewport[data-hydrated='true']").forEach(updateStageScale);
    }, 90);
  }

  function updateStageScale(viewport) {
    const wrap = viewport.querySelector(".embed-scaler-wrap");
    const scaler = viewport.querySelector(".embed-scaler");
    if (!wrap || !scaler) return;
    const platform = viewport.dataset.embedPlatform;
    const naturalW = platform === "instagram" ? 328 : 316;
    const availW = Math.max(200, viewport.clientWidth - 16);
    const ratio = availW < naturalW ? availW / naturalW : 1;

    scaler.style.width = ratio < 1 ? `${naturalW}px` : "100%";
    scaler.style.transform = ratio < 1 ? `scale(${ratio.toFixed(4)})` : "none";

    // Adjust outer wrapper height so scrollbars reflect scaled height accurately
    const naturalH = scaler.scrollHeight || 420;
    wrap.style.height = `${Math.ceil(naturalH * ratio)}px`;
  }

  function hydrateViewport(viewport, item) {
    if (viewport.dataset.hydrated === "true") return;
    viewport.dataset.hydrated = "true";

    if (!item.oembed_ok || !item.oembed_html) {
      return;
    }

    viewport.innerHTML = `
      <div class="embed-scaler-wrap">
        <div class="embed-scaler">${item.oembed_html}</div>
      </div>
    `;
    updateStageScale(viewport);
    ensureEmbedScript(item.platform);

    // Watch size changes as Meta's iframe finishes auto-resizing
    const scaler = viewport.querySelector(".embed-scaler");
    if (scaler && resizeObserver) {
      resizeObserver.observe(scaler);
    }
    if (resizeObserver) {
      resizeObserver.observe(viewport);
    }
  }

  function setupObservers() {
    if ("IntersectionObserver" in window) {
      embedObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const vp = entry.target;
            const id = vp.dataset.itemId;
            const item = state.items.find((x) => x.id === id);
            if (item && item.oembed_ok) {
              hydrateViewport(vp, item);
            }
            embedObserver.unobserve(vp);
          }
        },
        { rootMargin: "320px 0px" }
      );
    }

    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const vp = entry.target.classList.contains("embed-viewport")
            ? entry.target
            : entry.target.closest(".embed-viewport");
          if (vp && vp.dataset.hydrated === "true") {
            updateStageScale(vp);
          }
        }
      });
    }
  }

  // =========================================================
  // Card Creation (Mounted Once)
  // =========================================================
  function buildTraitTags(traitsStr) {
    return String(traitsStr || "")
      .split("·")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((t) => `<span class="trait-tag">${esc(t)}</span>`)
      .join("");
  }

  function buildEngagement(item) {
    const parts = [];
    if (item.likes) parts.push(`좋아요 ${item.likes}`);
    if (item.comments) parts.push(`댓글 ${item.comments}`);
    return parts.length
      ? `<span class="engagement-pill">${esc(parts.join(" · "))}</span>`
      : "";
  }

  function buildCardElement(item) {
    const isStarred = state.stars.has(item.id);
    const memo = (state.memos[item.id] || "").trim();
    const platLabel = item.platform === "threads" ? "Threads" : "Instagram";
    const platClass = item.platform === "threads" ? "is-threads" : "is-instagram";

    const article = document.createElement("article");
    article.className = `idea-card${isStarred ? " is-starred" : ""}`;
    article.dataset.id = item.id;

    const embedInitialHtml = item.oembed_ok
      ? `
        <div class="embed-placeholder">
          <div>
            <p class="fallback-kicker">${platLabel} 임베드 불러오는 중</p>
            <p class="fallback-quote">${esc(item.content)}</p>
          </div>
          <div class="fallback-foot">
            <span class="card-date">${esc(item.author)}</span>
            <a class="fallback-link" href="${esc(item.canonical_url)}" target="_blank" rel="noopener noreferrer">원문 보기 ↗</a>
          </div>
        </div>
      `
      : `
        <div class="embed-fallback">
          <div>
            <p class="fallback-kicker">임베드 비공개 · 제한 게시물</p>
            <p class="fallback-quote">${esc(item.content)}</p>
          </div>
          <div class="fallback-foot">
            <span class="card-date">${esc(item.format)}</span>
            <a class="fallback-link" href="${esc(item.canonical_url)}" target="_blank" rel="noopener noreferrer">원문에서 확인 ↗</a>
          </div>
        </div>
      `;

    article.innerHTML = `
      <div class="card-content-pane">
        <div class="embed-topbar">
          <div class="embed-topbar-left">
            <span class="platform-pill ${platClass}">${platLabel}</span>
            <span class="author-text" title="${esc(item.author)}">${esc(item.author)}</span>
          </div>
          <div class="embed-topbar-actions">
            <button type="button" class="mini-btn" data-action="inspect" title="크게 보기 및 메모">확대</button>
            <a class="mini-btn" href="${esc(item.canonical_url)}" target="_blank" rel="noopener noreferrer" title="원문 링크 열기">원문 ↗</a>
          </div>
        </div>
        <div class="embed-viewport" data-item-id="${esc(item.id)}" data-embed-platform="${esc(item.platform)}" data-hydrated="false">
          ${embedInitialHtml}
        </div>
      </div>

      <div class="card-meta-pane">
        <div>
          <dl class="meta-dl">
            <div class="meta-row is-title">
              <dt>제목</dt>
              <dd>${esc(item.title)}</dd>
            </div>
            <div class="meta-row is-content">
              <dt>내용</dt>
              <dd>${esc(item.content)}</dd>
            </div>
            <div class="meta-row is-summary">
              <dt>요약</dt>
              <dd>${esc(item.summary)}</dd>
            </div>
            <div class="meta-row is-traits">
              <dt>특징</dt>
              <dd>${buildTraitTags(item.traits)}</dd>
            </div>
            <div class="meta-row is-category">
              <dt>카테고리</dt>
              <dd>
                <button type="button" class="cat-btn" data-action="filter-cat" data-cat="${esc(item.category)}">${esc(item.category)}</button>
                <span class="format-pill">${esc(item.format)}</span>
                ${buildEngagement(item)}
              </dd>
            </div>
          </dl>
          <div class="card-memo-preview" data-role="memo-preview" ${memo ? "" : "hidden"}>${esc(memo)}</div>
        </div>

        <div class="card-actions">
          <div class="card-actions-left">
            <button type="button" class="action-btn${isStarred ? " is-active" : ""}" data-action="star" aria-pressed="${isStarred}">
              ${isStarred ? "찜됨" : "찜"}
            </button>
            <button type="button" class="action-btn" data-action="inspect">메모</button>
            <button type="button" class="action-btn" data-action="copy">복사</button>
          </div>
          <span class="card-date">${esc(item.saved_date)}</span>
        </div>
      </div>
    `;

    // Wire card actions
    article.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const act = btn.dataset.action;
      if (act === "star") {
        toggleStar(item.id);
      } else if (act === "inspect") {
        openDetailModal(item.id);
      } else if (act === "copy") {
        copyItemSummary(item);
      } else if (act === "filter-cat") {
        state.category = state.category === btn.dataset.cat ? "all" : btn.dataset.cat;
        applyView();
      }
    });

    return article;
  }

  function mountAllCards() {
    dom.cardGrid.innerHTML = "";
    cardNodes.clear();
    const frag = document.createDocumentFragment();
    for (const item of state.items) {
      const el = buildCardElement(item);
      cardNodes.set(item.id, el);
      frag.appendChild(el);
    }
    dom.cardGrid.appendChild(frag);

    // Observe embed viewports
    if (embedObserver) {
      for (const item of state.items) {
        if (!item.oembed_ok) continue;
        const el = cardNodes.get(item.id);
        const vp = el.querySelector(".embed-viewport");
        if (vp) embedObserver.observe(vp);
      }
    }
  }

  // =========================================================
  // Filtering, Sorting & Reconciled Counts
  // =========================================================
  function matchesSearch(item, q) {
    if (!q) return true;
    const hay = [
      item.title,
      item.content,
      item.summary,
      item.traits,
      item.category,
      item.format,
      item.author,
      state.memos[item.id] || "",
    ]
      .join(" ")
      .toLowerCase();
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  }

  function filterItems(opts = {}) {
    const plat = opts.platform ?? state.platform;
    const cat = opts.category ?? state.category;
    const fmt = opts.format ?? state.format;
    const q = (opts.query ?? state.query).trim().toLowerCase();
    const starredOnly = opts.starredOnly ?? state.starredOnly;
    const embedOnly = opts.embedOnly ?? state.embedOnly;

    return state.items.filter((item) => {
      if (plat !== "all" && item.platform !== plat) return false;
      if (cat !== "all" && item.category !== cat) return false;
      if (fmt !== "all" && item.format !== fmt) return false;
      if (starredOnly && !state.stars.has(item.id)) return false;
      if (embedOnly && !item.oembed_ok) return false;
      if (!matchesSearch(item, q)) return false;
      return true;
    });
  }

  function sortItems(list) {
    const sorted = [...list];
    if (state.sort === "oldest") {
      sorted.sort((a, b) => a.saved_date.localeCompare(b.saved_date));
    } else if (state.sort === "starred") {
      sorted.sort((a, b) => {
        const sa = state.stars.has(a.id) ? 1 : 0;
        const sb = state.stars.has(b.id) ? 1 : 0;
        if (sb !== sa) return sb - sa;
        return b.saved_date.localeCompare(a.saved_date);
      });
    } else if (state.sort === "platform") {
      sorted.sort((a, b) => {
        if (a.platform !== b.platform) return a.platform.localeCompare(b.platform);
        return b.saved_date.localeCompare(a.saved_date);
      });
    } else {
      sorted.sort((a, b) => b.saved_date.localeCompare(a.saved_date));
    }
    return sorted;
  }

  function renderSidebarFilters() {
    // Platform counts (ignoring platform filter itself, reflecting search/cat/format/toggles)
    const platBase = filterItems({ platform: "all" });
    const platOptions = [
      { id: "all", label: "전체 플랫폼", count: platBase.length },
      { id: "threads", label: "Threads", count: platBase.filter((x) => x.platform === "threads").length },
      { id: "instagram", label: "Instagram", count: platBase.filter((x) => x.platform === "instagram").length },
    ];
    dom.platformFilters.innerHTML = platOptions
      .map(
        (opt) => `
        <button type="button" class="filter-item${state.platform === opt.id ? " is-active" : ""}" data-platform="${opt.id}">
          <span>${opt.label}</span>
          <span class="count-num">${opt.count}</span>
        </button>
      `
      )
      .join("");

    // Category counts (ignoring category filter itself)
    const catBase = filterItems({ category: "all" });
    const allCats = [...new Set(state.items.map((x) => x.category))];
    allCats.sort((a, b) => {
      const ca = state.items.filter((x) => x.category === a).length;
      const cb = state.items.filter((x) => x.category === b).length;
      return cb - ca || a.localeCompare(b, "ko");
    });

    const catOptions = [
      { id: "all", label: "전체 카테고리", count: catBase.length },
      ...allCats.map((c) => ({
        id: c,
        label: c,
        count: catBase.filter((x) => x.category === c).length,
      })),
    ];
    dom.categoryFilters.innerHTML = catOptions
      .map(
        (opt) => `
        <button type="button" class="filter-item${state.category === opt.id ? " is-active" : ""}" data-category="${esc(opt.id)}">
          <span>${esc(opt.label)}</span>
          <span class="count-num">${opt.count}</span>
        </button>
      `
      )
      .join("");

    // Format counts
    const fmtBase = filterItems({ format: "all" });
    const fmtOrder = ["all", "텍스트", "카드뉴스", "릴스"];
    dom.formatFilters.innerHTML = fmtOrder
      .map((f) => {
        const label = f === "all" ? "전체" : f;
        const cnt = f === "all" ? fmtBase.length : fmtBase.filter((x) => x.format === f).length;
        return `
          <button type="button" class="chip-btn${state.format === f ? " is-active" : ""}" data-format="${esc(f)}">
            <span>${label}</span>
            <span class="count-num">${cnt}</span>
          </button>
        `;
      })
      .join("");

    // Toggle counts
    const starTotal = state.items.filter((x) => state.stars.has(x.id)).length;
    const embedTotal = state.items.filter((x) => x.oembed_ok).length;
    dom.starredCount.textContent = String(starTotal);
    dom.embedCount.textContent = String(embedTotal);
    dom.shortlistTotal.textContent = `${starTotal}건`;
    dom.exportMarkdownBtn.disabled = starTotal === 0;
  }

  function renderActiveChips() {
    const chips = [];
    if (state.platform !== "all") {
      chips.push({ key: "platform", label: state.platform === "threads" ? "Threads" : "Instagram" });
    }
    if (state.category !== "all") {
      chips.push({ key: "category", label: state.category });
    }
    if (state.format !== "all") {
      chips.push({ key: "format", label: state.format });
    }
    if (state.starredOnly) {
      chips.push({ key: "starredOnly", label: "찜한 소재" });
    }
    if (state.embedOnly) {
      chips.push({ key: "embedOnly", label: "임베드 가능" });
    }
    if (state.query.trim()) {
      chips.push({ key: "query", label: `“${state.query.trim()}”` });
    }

    dom.activeChips.innerHTML = chips
      .map(
        (c) => `
        <button type="button" class="active-chip" data-clear="${c.key}">
          ${esc(c.label)} <span aria-hidden="true">×</span>
        </button>
      `
      )
      .join("");

    dom.mobileFilterCount.textContent = String(chips.length);
    dom.mobileFilterCount.hidden = chips.length === 0;
  }

  function applyView() {
    const visible = sortItems(filterItems());
    const visibleIds = new Set(visible.map((x) => x.id));

    // Reorder visible DOM nodes smoothly without destroying hydrated iframes
    for (const item of state.items) {
      const el = cardNodes.get(item.id);
      if (!el) continue;
      el.hidden = !visibleIds.has(item.id);
    }
    for (const item of visible) {
      const el = cardNodes.get(item.id);
      if (el) dom.cardGrid.appendChild(el);
    }

    const total = state.items.length;
    const thCount = visible.filter((x) => x.platform === "threads").length;
    const igCount = visible.filter((x) => x.platform === "instagram").length;
    dom.resultSummary.textContent =
      visible.length === total
        ? `전체 ${total}건 · Threads ${thCount} · Instagram ${igCount}`
        : `${total}건 중 ${visible.length}건 표시 · Threads ${thCount} · Instagram ${igCount}`;

    dom.emptyState.hidden = visible.length > 0;
    dom.cardGrid.dataset.cols = state.cols;
    dom.searchClearBtn.hidden = !state.query;

    renderSidebarFilters();
    renderActiveChips();

    // Re-trigger scale check for newly shown cards
    requestAnimationFrame(() => {
      visible.slice(0, 8).forEach((item) => {
        const el = cardNodes.get(item.id);
        const vp = el && el.querySelector(".embed-viewport");
        if (vp && vp.dataset.hydrated === "true") {
          updateStageScale(vp);
        }
      });
    });
  }

  // =========================================================
  // Stars, Memos, Copy & Export
  // =========================================================
  function syncCardVisualState(id) {
    const el = cardNodes.get(id);
    if (!el) return;
    const isStarred = state.stars.has(id);
    el.classList.toggle("is-starred", isStarred);
    const starBtn = el.querySelector("[data-action='star']");
    if (starBtn) {
      starBtn.classList.toggle("is-active", isStarred);
      starBtn.setAttribute("aria-pressed", String(isStarred));
      starBtn.textContent = isStarred ? "찜됨" : "찜";
    }
    const memo = (state.memos[id] || "").trim();
    const preview = el.querySelector("[data-role='memo-preview']");
    if (preview) {
      preview.textContent = memo;
      preview.hidden = !memo;
    }
  }

  function toggleStar(id) {
    if (state.stars.has(id)) {
      state.stars.delete(id);
      showToast("찜 목록에서 제거했습니다.");
    } else {
      state.stars.add(id);
      showToast("소재를 찜했습니다.");
    }
    saveSet(STORAGE_STARS, state.stars);
    syncCardVisualState(id);
    if (state.activeModalId === id) {
      updateModalStarButton(id);
    }
    applyView();
  }

  function updateModalStarButton(id) {
    const starred = state.stars.has(id);
    dom.modalStarBtn.textContent = starred ? "찜 해제" : "소재 찜하기";
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(successMsg);
    }
  }

  function copyItemSummary(item) {
    const memo = (state.memos[item.id] || "").trim();
    const lines = [
      `## ${item.title}`,
      `- 플랫폼: ${item.platform === "threads" ? "Threads" : "Instagram"} (${item.author})`,
      `- 카테고리: ${item.category} · ${item.format}`,
      `- 요약: ${item.summary}`,
      `- 특징: ${item.traits}`,
      `- 원문: ${item.canonical_url}`,
    ];
    if (memo) lines.push(`- 내 메모: ${memo}`);
    copyText(lines.join("\n"), "소재 요약을 복사했습니다.");
  }

  function exportStarredMarkdown() {
    const starred = state.items.filter((x) => state.stars.has(x.id));
    if (!starred.length) return;
    const chunks = [
      `# 찜한 SNS 소재 (${starred.length}건)`,
      "",
      ...starred.map((item, i) => {
        const memo = (state.memos[item.id] || "").trim();
        const rows = [
          `### ${i + 1}. ${item.title}`,
          `- 플랫폼/작성자: ${item.platform === "threads" ? "Threads" : "Instagram"} · ${item.author}`,
          `- 카테고리: ${item.category} (${item.format})`,
          `- 내용: ${item.content}`,
          `- 요약: ${item.summary}`,
          `- 특징: ${item.traits}`,
          `- 링크: ${item.canonical_url}`,
        ];
        if (memo) rows.push(`- 내 메모: ${memo}`);
        return rows.join("\n");
      }),
    ];
    copyText(chunks.join("\n\n"), `찜한 소재 ${starred.length}건을 마크다운으로 복사했습니다.`);
  }

  // =========================================================
  // Detail Modal
  // =========================================================
  function openDetailModal(id) {
    const item = state.items.find((x) => x.id === id);
    if (!item) return;
    state.activeModalId = id;

    const platLabel = item.platform === "threads" ? "Threads" : "Instagram";
    dom.modalPlatform.textContent = platLabel;
    dom.modalPlatform.className = `platform-pill ${item.platform === "threads" ? "is-threads" : "is-instagram"}`;
    dom.modalAuthor.textContent = item.author;
    dom.modalDate.textContent = item.saved_date;
    dom.modalOriginalLink.href = item.canonical_url;
    dom.modalNotionLink.href = item.notion_url || item.canonical_url;
    dom.modalTitle.textContent = item.title;

    dom.modalMetaList.innerHTML = `
      <div class="meta-row is-content"><dt>내용</dt><dd>${esc(item.content)}</dd></div>
      <div class="meta-row is-summary"><dt>요약</dt><dd>${esc(item.summary)}</dd></div>
      <div class="meta-row is-traits"><dt>특징</dt><dd>${buildTraitTags(item.traits)}</dd></div>
      <div class="meta-row is-category">
        <dt>카테고리</dt>
        <dd>
          <span class="cat-btn">${esc(item.category)}</span>
          <span class="format-pill">${esc(item.format)}</span>
          ${buildEngagement(item)}
        </dd>
      </div>
    `;

    dom.modalMemoInput.value = state.memos[id] || "";
    updateModalStarButton(id);

    if (item.oembed_ok && item.oembed_html) {
      dom.modalEmbedStage.innerHTML = item.oembed_html;
      ensureEmbedScript(item.platform);
    } else {
      dom.modalEmbedStage.innerHTML = `
        <div class="embed-fallback" style="width:100%">
          <div>
            <p class="fallback-kicker">임베드 비공개 · 제한 게시물</p>
            <p class="fallback-quote">${esc(item.content)}</p>
          </div>
          <div class="fallback-foot">
            <span class="card-date">${esc(item.author)}</span>
            <a class="fallback-link" href="${esc(item.canonical_url)}" target="_blank" rel="noopener noreferrer">원문 열기 ↗</a>
          </div>
        </div>
      `;
    }

    if (typeof dom.detailModal.showModal === "function") {
      dom.detailModal.showModal();
    }
  }

  function closeDetailModal() {
    state.activeModalId = null;
    dom.modalEmbedStage.innerHTML = "";
    if (dom.detailModal.open) dom.detailModal.close();
  }

  // =========================================================
  // Sidebar Drawer (Mobile)
  // =========================================================
  function setSidebarOpen(open) {
    dom.sidebar.classList.toggle("is-open", open);
    dom.sidebarBackdrop.hidden = !open;
    dom.openSidebarBtn.setAttribute("aria-expanded", String(open));
  }

  function resetAllFilters() {
    state.platform = "all";
    state.category = "all";
    state.format = "all";
    state.query = "";
    state.starredOnly = false;
    state.embedOnly = false;
    dom.searchInput.value = "";
    dom.starredOnlyToggle.checked = false;
    dom.embedOnlyToggle.checked = false;
    applyView();
  }

  // =========================================================
  // Event Binding
  // =========================================================
  function bindEvents() {
    dom.platformFilters.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-platform]");
      if (!btn) return;
      state.platform = btn.dataset.platform;
      applyView();
    });

    dom.categoryFilters.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-category]");
      if (!btn) return;
      state.category = btn.dataset.category;
      applyView();
    });

    dom.formatFilters.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-format]");
      if (!btn) return;
      state.format = btn.dataset.format;
      applyView();
    });

    dom.searchInput.addEventListener("input", () => {
      state.query = dom.searchInput.value;
      applyView();
    });

    dom.searchClearBtn.addEventListener("click", () => {
      state.query = "";
      dom.searchInput.value = "";
      dom.searchInput.focus();
      applyView();
    });

    dom.starredOnlyToggle.addEventListener("change", () => {
      state.starredOnly = dom.starredOnlyToggle.checked;
      applyView();
    });

    dom.embedOnlyToggle.addEventListener("change", () => {
      state.embedOnly = dom.embedOnlyToggle.checked;
      applyView();
    });

    dom.sortSelect.addEventListener("change", () => {
      state.sort = dom.sortSelect.value;
      applyView();
    });

    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.cols === state.cols);
      btn.setAttribute("aria-pressed", String(btn.dataset.cols === state.cols));
      btn.addEventListener("click", () => {
        state.cols = btn.dataset.cols;
        try {
          localStorage.setItem(STORAGE_COLS, state.cols);
        } catch {
          // Ignore
        }
        document.querySelectorAll(".seg-btn").forEach((b) => {
          const active = b.dataset.cols === state.cols;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        applyView();
      });
    });

    dom.activeChips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-clear]");
      if (!btn) return;
      const key = btn.dataset.clear;
      if (key === "platform") state.platform = "all";
      if (key === "category") state.category = "all";
      if (key === "format") state.format = "all";
      if (key === "starredOnly") {
        state.starredOnly = false;
        dom.starredOnlyToggle.checked = false;
      }
      if (key === "embedOnly") {
        state.embedOnly = false;
        dom.embedOnlyToggle.checked = false;
      }
      if (key === "query") {
        state.query = "";
        dom.searchInput.value = "";
      }
      applyView();
    });

    dom.exportMarkdownBtn.addEventListener("click", exportStarredMarkdown);
    dom.resetAllBtn.addEventListener("click", resetAllFilters);
    dom.emptyResetBtn.addEventListener("click", resetAllFilters);
    dom.retryBtn.addEventListener("click", loadData);

    dom.openSidebarBtn.addEventListener("click", () => setSidebarOpen(true));
    dom.closeSidebarBtn.addEventListener("click", () => setSidebarOpen(false));
    dom.sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));

    // Modal controls
    dom.closeModalBtn.addEventListener("click", closeDetailModal);
    dom.detailModal.addEventListener("click", (e) => {
      if (e.target === dom.detailModal) closeDetailModal();
    });
    dom.modalStarBtn.addEventListener("click", () => {
      if (state.activeModalId) toggleStar(state.activeModalId);
    });
    dom.modalCopyBtn.addEventListener("click", () => {
      const item = state.items.find((x) => x.id === state.activeModalId);
      if (item) copyItemSummary(item);
    });
    dom.modalMemoInput.addEventListener("input", () => {
      const id = state.activeModalId;
      if (!id) return;
      const val = dom.modalMemoInput.value.trim();
      if (val) {
        state.memos[id] = val;
      } else {
        delete state.memos[id];
      }
      saveObj(STORAGE_MEMOS, state.memos);
      syncCardVisualState(id);
    });

    // Keyboard shortcuts: "/" focuses search, Escape closes drawer/modal
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
        e.preventDefault();
        if (window.innerWidth <= 960) setSidebarOpen(true);
        dom.searchInput.focus();
      } else if (e.key === "Escape") {
        setSidebarOpen(false);
      }
    });
  }

  // =========================================================
  // Bootstrap
  // =========================================================
  async function loadData() {
    dom.errorState.hidden = true;
    try {
      const resp = await fetch("./data/items.json", { cache: "no-cache" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      state.source = data.source || null;
      state.items = Array.isArray(data.items) ? data.items : [];

      // Reconcile counts
      const realThreads = state.items.filter((x) => x.platform === "threads").length;
      const realInsta = state.items.filter((x) => x.platform === "instagram").length;
      console.assert(
        realThreads + realInsta === state.items.length,
        "Platform totals must reconcile with item count"
      );

      if (state.source && state.source.synced_at) {
        dom.syncedAt.textContent = state.source.synced_at.slice(0, 10);
      }
      if (dom.sidebarSub) {
        dom.sidebarSub.textContent = `Notion 소셜 미디어 콘텐츠 · ${state.items.length}건`;
      }

      mountAllCards();
      applyView();
    } catch (err) {
      dom.errorDetail.textContent = `데이터 로드 오류 (${err.message})`;
      dom.errorState.hidden = false;
      dom.resultSummary.textContent = "데이터를 불러오지 못했습니다.";
    }
  }

  setupObservers();
  bindEvents();
  loadData();
})();
