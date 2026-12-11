// 국산 어디있어 방문 분석: 동의한 브라우저에서만 PostHog(미국) 공용 미니앱 프로젝트로 익명 이벤트를 보내고 Microsoft Clarity와 Google 애널리틱스(GA4)를 불러온다.
// GA4는 광고 신호·맞춤 광고를 끄고(consent mode ad_* denied) 유입·방문 집계에만 쓴다.
// Clarity는 쿠키와 화면 사용 기록을 쓰므로 동의 전에는 스크립트를 아예 불러오지 않는다. 문의 양식은 data-clarity-mask로 가린다.
// SDK·쿠키 없이 수집 주소로 직접 보내고, 사람 프로필·위치 추정은 끈다. 검색어·이메일·문의 내용은 보내지 않는다.
(function () {
  const KEY = "korea.analytics.v4"; // v2: Clarity 추가, v3: 첫 방문·30일 익명 번호 추가, v4: GA4 추가로 동의 범위가 넓어져 다시 묻는다
  const CLARITY_ID = "zqumzfnecl";
  const GA_ID = "G-YESQFYXMYW"; // GA4 속성 "국산 어디있어"(569278080), 웹 스트림 16527495366
  const config = window.koreaAnalyticsConfig || {};
  const projectKey = /^phc_[A-Za-z0-9]+$/.test(config.projectKey || "") ? config.projectKey : "";
  const ALLOWED = new Set(["$pageview", "store_opened", "outbound_clicked", "search_used", "filter_changed", "ad_inquiry_sent", "inquiry_opened"]);
  const synthetic = new URLSearchParams(location.search).get("qa") === "1";
  const pageId = window.crypto?.randomUUID?.() || String(Math.random()).slice(2);
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const write = (v) => { try { localStorage.setItem(KEY, v); } catch { /* 저장 불가 시 이번 페이지에만 적용 */ } memo = v; };
  let memo = read();
  const consented = () => memo === "accepted";
  const wasConsented = consented(); // 이 페이지 전에 이미 동의한 브라우저는 '첫 방문'으로 세지 않는다

  let session = null;
  function sessionId(now) {
    if (!session) { try { session = JSON.parse(sessionStorage.getItem("korea.analytics.session")); } catch { session = null; } }
    if (!session || !session.id || now - session.last > 30 * 60 * 1000 || now - session.started > 24 * 3600 * 1000) {
      const t = now.toString(16).padStart(12, "0");
      const r = (window.crypto?.randomUUID?.() || "00000000-0000-4000-8000-000000000000");
      session = { id: t.slice(0, 8) + "-" + t.slice(8) + "-7" + r.slice(15), started: now };
    }
    session.last = now;
    try { sessionStorage.setItem("korea.analytics.session", JSON.stringify(session)); } catch { /* 메모리로 유지 */ }
    return session.id;
  }

  function capture(event, props) {
    if (!ALLOWED.has(event) || !consented()) return;
    if (event !== "$pageview" && gaLoaded) window.gtag("event", event, Object.assign({}, props || {}));
    if (!projectKey) return;
    const now = Date.now();
    const properties = Object.assign({}, props || {}, {
      app_id: "korea", traffic_kind: synthetic ? "synthetic" : "user", page: location.pathname,
      $current_url: location.origin + location.pathname, $host: location.host, $pathname: location.pathname,
      $session_id: sessionId(now), $process_person_profile: false, $geoip_disable: true,
    });
    if (synthetic) properties.qa_run_id = pageId;
    if (event === "$pageview") void firstVisit()?.enter();
    if (event === "store_opened") void firstVisit()?.complete();
    fetch("https://us.i.posthog.com/i/v0/e/", {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
      body: JSON.stringify({ api_key: projectKey, event, distinct_id: pageId, timestamp: new Date(now).toISOString(), properties }),
    }).catch(() => {});
  }
  window.koreaCapture = capture;

  // 첫 방문 → 첫 핵심 행동(가게 상세 열기) → 30일 안 재사용을 Grafana 레이어 1·2가 집계한다 (policycock·Virtue와 같은 프로토콜)
  let tracker = null;
  function firstVisit() {
    if (!tracker && window.createFirstVisitTracker && projectKey) {
      tracker = window.createFirstVisitTracker({ app: "korea", key: projectKey, allowed: consented, knownReturning: () => wasConsented, sessionId });
    }
    return tracker;
  }

  let clarityLoaded = false;
  function loadClarity() {
    if (clarityLoaded || !consented() || synthetic) return;
    clarityLoaded = true;
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    const s = document.createElement("script");
    s.async = true; s.src = "https://www.clarity.ms/tag/" + CLARITY_ID;
    document.head.appendChild(s);
    window.clarity("consent");
  }

  let gaLoaded = false;
  function loadGA() {
    if (gaLoaded || !consented() || synthetic) return;
    gaLoaded = true;
    window["ga-disable-" + GA_ID] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    window.gtag("js", new Date());
    window.gtag("config", GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const s = document.createElement("script");
    s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(s);
  }
  function stopGA() {
    window["ga-disable-" + GA_ID] = true;
    if (gaLoaded) window.gtag("consent", "update", { analytics_storage: "denied" });
    // GA 쿠키(_ga, _ga_*)도 지운다
    for (const c of document.cookie.split(";")) {
      const n = c.split("=")[0].trim();
      if (n === "_ga" || n.startsWith("_ga_")) for (const d of ["", "; domain=" + location.hostname, "; domain=." + location.hostname.split(".").slice(-2).join(".")]) document.cookie = n + "=; Max-Age=0; path=/" + d;
    }
  }

  // 동의 바: 결정 전까지만 보이고, 하단 '방문 분석 설정'으로 다시 연다
  function bar() {
    if (!projectKey) return;
    let el = document.getElementById("consent");
    if (!el) {
      el = document.createElement("div");
      el.id = "consent";
      el.setAttribute("role", "region");
      el.setAttribute("aria-label", "방문 분석 동의");
      el.innerHTML = '<p>더 많은 가게가 알려지도록, 어떤 가게가 많이 열리고 화면을 어떻게 쓰는지 익명으로 살펴봐도 될까요? <a href="/privacy.html">자세히</a></p><div><button type="button" data-c="declined">괜찮아요</button><button type="button" data-c="accepted" class="yes">좋아요</button></div>';
      el.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-c]"); if (!b) return;
        const was = consented();
        write(b.dataset.c);
        el.remove();
        if (!was && consented()) { loadGA(); capture("$pageview", window.koreaPageProps || {}); loadClarity(); }
        if (!consented()) { firstVisit()?.clear(); if (clarityLoaded) window.clarity?.("consent", false); stopGA(); session = null; try { sessionStorage.removeItem("korea.analytics.session"); } catch { /* 무시 */ } }
      });
      document.body.appendChild(el);
    }
  }
  window.koreaAnalyticsSettings = bar;
  function start() {
    if (memo !== "accepted" && memo !== "declined") bar();
    loadGA();
    capture("$pageview", window.koreaPageProps || {});
    loadClarity();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
