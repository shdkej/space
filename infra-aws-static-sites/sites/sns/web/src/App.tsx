import * as React from "react";
import {
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock,
  Copy,
  EyeOff,
  KeyRound,
  PanelRight,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, MOBILE_SHEET } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { EmbedStage } from "@/components/EmbedStage";
import { IdeaCard } from "@/components/IdeaCard";
import { ItemDetails } from "@/components/ItemDetails";
import { MobileCard, MobileRow, MobileTile } from "@/components/MobileCard";
import { MobileDeck } from "@/components/MobileDeck";
import { ReferenceBoard } from "@/components/ReferenceBoard";
import { GoogleLogin } from "@/components/GoogleLogin";
import { Sidebar } from "@/components/Sidebar";
import { TAP_GUARD_MS, UndoBar, type UndoEntry } from "@/components/TriageControls";
import { ViewMenu } from "@/components/ViewMenu";
import { YouTubeExplore } from "@/components/YouTubeExplore";
import { computeAffinityMap } from "@/lib/affinity";
import { DESKTOP_QUERY, MOBILE_PAGE_SIZE, useBackToClose, useMediaQuery } from "@/lib/mobile";
import { hasCredential, ownerFetch, savePin, signOut, supabase } from "@/lib/auth";
import { platformName } from "@/lib/itemView";
import { cn } from "@/lib/utils";
import type { ItemsPayload, ReferencePayload, SnsItem, TriageStatus, UsageState, UseTag } from "@/types";

const LOCAL_OVERRIDES_KEY = "sns-local-triage-v1";
const LAYOUT_STORAGE_KEY = "sns-layout-v2";

const MOBILE_VIEW_KEY = "sns-mobile-view-v2";

type MobileView = "list" | "deck" | "one" | "two";
const MOBILE_VIEWS: { value: MobileView; label: string }[] = [
  { value: "list", label: "목록" },
  { value: "deck", label: "1건" },
  { value: "one", label: "1열" },
  { value: "two", label: "2열" },
];
const DESKTOP_VIEWS: { value: "focus" | "grid"; label: string }[] = [
  { value: "focus", label: "1열" },
  { value: "grid", label: "2열" },
];

function loadMobileView(): MobileView {
  try {
    const saved = localStorage.getItem(MOBILE_VIEW_KEY);
    if (MOBILE_VIEWS.some((v) => v.value === saved)) return saved as MobileView;
    // 앞 버전의 "목록"은 지금의 1열이다
    return localStorage.getItem("sns-mobile-view-v1") === "list" ? "one" : "deck";
  } catch {
    return "deck";
  }
}

/** 모바일 헤더(56)와 보기 메뉴(52)를 더한 높이 */
const MOBILE_TOP = 108;

const SEEN_STORAGE_KEY = "sns-seen-v1";

function loadSeen(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

type LocalOverride = { triage_status?: TriageStatus; memo?: string; use_tag?: UseTag; use_synced?: boolean; use_state?: UsageState; use_state_synced?: boolean };

type QueueTab = "미판별" | "채택" | "보류" | "패스" | "제외" | "전체";
const QUEUE_TABS: { id: QueueTab; label: string; dot?: string }[] = [
  { id: "미판별", label: "미판별", dot: "bg-zinc-400" },
  { id: "채택", label: "채택", dot: "bg-emerald-500" },
  { id: "보류", label: "보류", dot: "bg-amber-400" },
  { id: "패스", label: "패스", dot: "bg-zinc-700" },
  { id: "제외", label: "제외", dot: "bg-slate-400" },
  { id: "전체", label: "전체" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "최신순" },
  { value: "affinity", label: "취향순" },
  { value: "clef", label: "적합도순" },
  { value: "oldest", label: "오래된순" },
];

function loadLocalOverrides(): Record<string, LocalOverride> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_OVERRIDES_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveLocalOverrides(map: Record<string, LocalOverride>) {
  try {
    localStorage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function App() {
  const [items, setItems] = React.useState<SnsItem[]>([]);
  const [syncedAt, setSyncedAt] = React.useState<string>("");
  const [criteriaPageUrl, setCriteriaPageUrl] = React.useState<string>(
    "https://app.notion.com/p/SNS-Clef-4382859ce19581d8ac9fdab8ecdea47e"
  );
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState("");

  // Workspace mode: 소재함 (Notion) | 소재 탐색 (YouTube/IG) | 레퍼런스 | 나중에
  const [workspaceMode, setWorkspaceMode] = React.useState<"inbox" | "explore" | "references" | "later">("inbox");
  const [refData, setRefData] = React.useState<ReferencePayload | null>(null);
  const [refError, setRefError] = React.useState(false);

  const loadReferences = React.useCallback(async () => {
    setRefError(false);
    try {
      const res = await fetch("/api/references", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setRefData(await res.json());
    } catch {
      setRefError(true);
    }
  }, []);

  React.useEffect(() => {
    if ((workspaceMode === "references" || workspaceMode === "later") && !refData && !refError) {
      loadReferences();
    }
  }, [workspaceMode, refData, refError, loadReferences]);

  // Filters & view state
  const [queueTab, setQueueTab] = React.useState<QueueTab>("미판별");
  const [query, setQuery] = React.useState("");
  const [topic, setTopic] = React.useState("all");
  const [clefFit, setClefFit] = React.useState("all");
  const [sourceOrigin, setSourceOrigin] = React.useState("all");
  const [platform, setPlatform] = React.useState("all");
  const [category, setCategory] = React.useState("all");
  const [format, setFormat] = React.useState("all");
  const [embedOnly, setEmbedOnly] = React.useState(false);
  const [clefAdoptOnly, setClefAdoptOnly] = React.useState(false);
  const [hideBait, setHideBait] = React.useState(false);
  const [quickOnly, setQuickOnly] = React.useState(false);
  const [sortBy, setSortBy] = React.useState<"newest" | "clef" | "affinity" | "oldest">("newest");
  const [useTag, setUseTag] = React.useState("소재");
  const [usagePick, setUsagePick] = React.useState("all");
  // 사용 여부는 채택 탭에서만 거른다
  const usageFilter = queueTab === "채택" ? usagePick : "all";
  const [unseenOnly, setUnseenOnly] = React.useState(false);
  const [seen, setSeen] = React.useState<Record<string, string>>(loadSeen);
  const markSeen = React.useCallback((id: string) => {
    setSeen((prev) => {
      const next = { ...loadSeen(), ...prev, [id]: new Date().toISOString() };
      try {
        localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // 저장이 막히면 이번 화면에서만 표시
      }
      return next;
    });
  }, []);
  const handleInspect = React.useCallback(
    (item: SnsItem) => {
      markSeen(item.id);
      setInspectItem(item);
    },
    [markSeen]
  );
  const [layout, setLayout] = React.useState<"focus" | "grid">(() => {
    try {
      return localStorage.getItem(LAYOUT_STORAGE_KEY) === "grid" ? "grid" : "focus";
    } catch {
      return "focus";
    }
  });
  const [mobileView, setMobileView] = React.useState<MobileView>(loadMobileView);
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);

  // Triage / Clef / Auth state
  /** 저장된 로그인이나 PIN이 있음. 서버 확인이 끝나면 pinVerified가 켜진다. */
  const [canSave, setCanSave] = React.useState(hasCredential);
  const [accountEmail, setAccountEmail] = React.useState("");
  const [pinVerified, setPinVerified] = React.useState(false);
  const [pinModalOpen, setPinModalOpen] = React.useState(false);
  const [pinInput, setPinInput] = React.useState("");
  const [pinError, setPinError] = React.useState("");
  const [pinChecking, setPinChecking] = React.useState(false);

  const [busyIds, setBusyIds] = React.useState<Set<string>>(new Set());
  const [clefRunningIds, setClefRunningIds] = React.useState<Set<string>>(new Set());
  const [batchClefBusy, setBatchClefBusy] = React.useState(false);
  const [syncBusy, setSyncBusy] = React.useState(false);
  const [inspectItem, setInspectItem] = React.useState<SnsItem | null>(null);
  const [toast, setToast] = React.useState("");

  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [mobileLimit, setMobileLimit] = React.useState(MOBILE_PAGE_SIZE);
  React.useEffect(() => setMobileLimit(MOBILE_PAGE_SIZE), [queueTab, sortBy, query, useTag, usageFilter]);
  // 목록에서 소재를 눌러 연 한 장씩 보기. 목록은 그 아래에 그대로 두어 위치와 불러온 임베드를 지킨다.
  const [openedFromList, setOpenedFromList] = React.useState(false);
  React.useEffect(() => {
    if (!openedFromList) return;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [openedFromList]);
  const inboxSidebarOpen = workspaceMode === "inbox" && mobileSidebarOpen;
  useBackToClose(!isDesktop && (!!inspectItem || inboxSidebarOpen || openedFromList), () => {
    if (inspectItem) setInspectItem(null);
    else if (inboxSidebarOpen) setMobileSidebarOpen(false);
    else {
      closeOpened();
      return false;
    }
    return openedFromList;
  });

  // 저장 API는 items.json 전체를 읽고 다시 쓴다. 동시에 보내면 앞의 판별이 사라지므로 한 건씩 보낸다.
  const saveQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const pendingSavesRef = React.useRef(new Map<string, { count: number; confirmed: SnsItem }>());
  React.useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (pendingSavesRef.current.size > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const toastTimerRef = React.useRef<number | undefined>(undefined);

  const showToast = React.useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 2600);
  }, []);

  // Load items from live API (/api/items), fallback to static /data/items.json
  const fetchItems = React.useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      let data: ItemsPayload | null = null;
      try {
        const apiRes = await fetch("/api/items", { cache: "no-store" });
        if (apiRes.ok) {
          const ct = apiRes.headers.get("content-type") || "";
          if (ct.includes("application/json")) {
            data = await apiRes.json();
          }
        }
      } catch {
        // Fallback to static JSON in local preview
      }
      if (!data) {
        const res = await fetch("./data/items.json", { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        data = await res.json();
      }
      const overrides = loadLocalOverrides();
      const merged = (data?.items || []).map((it) => {
        const ov = overrides[it.id];
        return {
          ...it,
          triage_status: (it.triage_status || ov?.triage_status || "미판별") as TriageStatus,
          memo: it.memo || ov?.memo || "",
          // Notion에 저장된 값은 서버가 용도를 내려주면 서버를 따르고,
          // 동기화가 용도를 빠뜨렸거나 아직 저장 전(로그인 안 함)이면 브라우저 값을 쓴다
          use_tag: (ov?.use_tag && (!ov.use_synced || !it.use_tag) ? ov.use_tag : it.use_tag) || "소재",
          use_state: (ov?.use_state && (!ov.use_state_synced || !it.use_state) ? ov.use_state : it.use_state) || "사용 전",
        };
      });
      setItems(merged);
      setSyncedAt(data?.source?.synced_at || "");
      if (data?.source?.criteria_page_url) {
        setCriteriaPageUrl(data.source.criteria_page_url);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "불러오기 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // 저장된 로그인·PIN을 처음 열 때 조용히 확인한다
  React.useEffect(() => {
    if (!hasCredential()) return;
    supabase.auth.getSession().then(({ data }) => {
      setAccountEmail(data.session?.user.email || "");
      setCanSave(hasCredential());
    });
    ownerFetch("/api/auth/verify", { method: "POST" })
      .then((r) => setPinVerified(r.ok))
      .catch(() => setPinVerified(false));
  }, []);

  const finishLogin = () => {
    setCanSave(true);
    setPinVerified(true);
    setPinModalOpen(false);
    setPinInput("");
    showToast("로그인했어요. 이제 Notion에 바로 저장돼요.");
  };

  const handleGoogleSignedIn = async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const email = data.session?.user.email || "";
      const r = await ownerFetch("/api/auth/verify", { method: "POST" });
      if (r.ok) {
        setAccountEmail(email);
        finishLogin();
        return;
      }
      await supabase.auth.signOut({ scope: "local" });
      setPinError(
        r.status === 401
          ? `${email} 계정에는 저장 권한이 없습니다. 다른 계정으로 로그인해 주세요.`
          : "로그인을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요."
      );
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      setPinError("API 서버에 연결할 수 없습니다.");
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setCanSave(false);
    setPinVerified(false);
    setAccountEmail("");
    setPinModalOpen(false);
    showToast("로그아웃했어요.");
  };

  // Persist layout choice
  const updateLayout = (next: "focus" | "grid") => {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  // Keyboard shortcuts ("/" or Cmd+K focuses search)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSidebarOpen(true);
        setMobileSidebarOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (
        e.key === "/" &&
        !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")
      ) {
        e.preventDefault();
        setSidebarOpen(true);
        setMobileSidebarOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Reelroom-style local 2-gram similarity boost against adopted items
  const affinityMap = React.useMemo(() => computeAffinityMap(items), [items]);

  // Queue counts (선택한 용도 안에서)
  const queueCounts = React.useMemo(() => {
    const scoped = items.filter((it) => useTag === "all" || (it.use_tag || "소재") === useTag);
    const c: Record<QueueTab, number> = { 미판별: 0, 채택: 0, 보류: 0, 패스: 0, 제외: 0, 전체: scoped.length };
    for (const it of scoped) {
      const s = it.triage_status || "미판별";
      if (s in c) c[s as QueueTab] += 1;
    }
    return c;
  }, [items, useTag]);
  const usageCounts = React.useMemo(() => {
    const adopted = items.filter(
      (it) => it.triage_status === "채택" && (useTag === "all" || (it.use_tag || "소재") === useTag)
    );
    const used = adopted.filter((it) => it.use_state === "사용함").length;
    return { all: adopted.length, "사용 전": adopted.length - used, 사용함: used };
  }, [items, useTag]);

  // Filtered + sorted visible list
  const visibleItems = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((it) => {
      if (queueTab !== "전체" && it.triage_status !== queueTab) return false;
      if (useTag !== "all" && (it.use_tag || "소재") !== useTag) return false;
      if (usageFilter !== "all" && (it.use_state || "사용 전") !== usageFilter) return false;
      if (unseenOnly && seen[it.id]) return false;
      if (topic !== "all" && (it.clef?.topic || "기타") !== topic) return false;
      if (clefFit !== "all" && it.clef?.fit !== clefFit) return false;
      if (sourceOrigin !== "all") {
        const origin = it.source_origin === "에이전트" ? "에이전트" : "수동저장";
        if (origin !== sourceOrigin) return false;
      }
      if (platform !== "all" && it.platform !== platform) return false;
      if (category !== "all" && it.category !== category) return false;
      if (format !== "all" && it.format !== format) return false;
      if (embedOnly && !it.oembed_ok) return false;
      if (clefAdoptOnly && it.clef?.suggest !== "채택") return false;
      if (hideBait && it.clef?.noise_code === "bait") return false;
      if (quickOnly && it.clef?.effort_code !== "quick") return false;
      if (q) {
        const hay = [
          it.title,
          it.content,
          it.summary,
          it.traits,
          it.category,
          it.author,
          it.memo,
          it.clef?.topic || "",
          it.clef?.hook || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });

    const fitRank: Record<string, number> = { high: 3, medium: 2, low: 1 };
    const sorted = [...list];
    if (sortBy === "oldest") {
      sorted.sort((a, b) => a.saved_date.localeCompare(b.saved_date));
    } else if (sortBy === "affinity") {
      sorted.sort((a, b) => {
        const fa = fitRank[a.clef?.fit || ""] || 0;
        const fb = fitRank[b.clef?.fit || ""] || 0;
        if (fb !== fa) return fb - fa;
        const sa = (a.clef?.fit_prob || 0) + (affinityMap.get(a.id) || 0);
        const sb = (b.clef?.fit_prob || 0) + (affinityMap.get(b.id) || 0);
        if (sb !== sa) return sb - sa;
        return b.saved_date.localeCompare(a.saved_date);
      });
    } else if (sortBy === "clef") {
      sorted.sort((a, b) => {
        const fa = fitRank[a.clef?.fit || ""] || 0;
        const fb = fitRank[b.clef?.fit || ""] || 0;
        if (fb !== fa) return fb - fa;
        const pa = a.clef?.fit_prob || 0;
        const pb = b.clef?.fit_prob || 0;
        if (pb !== pa) return pb - pa;
        return b.saved_date.localeCompare(a.saved_date);
      });
    } else {
      sorted.sort((a, b) => b.saved_date.localeCompare(a.saved_date));
    }
    return sorted;
  }, [items, affinityMap, queueTab, query, topic, clefFit, sourceOrigin, platform, category, format, embedOnly, clefAdoptOnly, hideBait, quickOnly, sortBy, useTag, usageFilter, unseenOnly, seen]);

  const resetFilters = React.useCallback(() => {
    setQuery("");
    setTopic("all");
    setClefFit("all");
    setSourceOrigin("all");
    setPlatform("all");
    setCategory("all");
    setFormat("all");
    setEmbedOnly(false);
    setClefAdoptOnly(false);
    setHideBait(false);
    setQuickOnly(false);
    setUseTag("소재");
    setUsagePick("all");
    setUnseenOnly(false);
  }, []);

  // Verify PIN submit
  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!cleaned) return;
    setPinChecking(true);
    setPinError("");
    try {
      const r = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "X-Owner-Pin": cleaned },
      });
      if (!r.ok) {
        setPinError("PIN이 일치하지 않습니다.");
        return;
      }
      savePin(cleaned);
      finishLogin();
    } catch {
      setPinError("API 서버에 연결할 수 없습니다.");
    } finally {
      setPinChecking(false);
    }
  };

  // Triage status & memo update (Notion + S3 via /api/triage, or local preview if not signed in)
  /** 글을 Notion 원본과 소재함에서 지운다. 판별 저장과 겹치지 않게 같은 줄에서 순서를 기다린다. */
  const deleteItem = async (item: SnsItem) => {
    const previous = saveQueueRef.current;
    let release = () => {};
    saveQueueRef.current = new Promise<void>((resolve) => (release = resolve));
    await previous;
    try {
      const res = await ownerFetch("/api/references/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: `sns:${item.id}` }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "");
    } finally {
      release();
    }
    const ov = loadLocalOverrides();
    delete ov[item.id];
    saveLocalOverrides(ov);
    setInspectItem((prev) => (prev?.id === item.id ? null : prev));
    setItems((prev) => prev.filter((x) => x.id !== item.id));
  };

  const mutateTriage = React.useCallback(
    async (
      item: SnsItem,
      patch: { status?: TriageStatus; memo?: string; use_tag?: UseTag; use_state?: UsageState },
      quiet = false
    ): Promise<boolean> => {
      const nextStatus = patch.status ?? item.triage_status;
      const nextMemo = patch.memo ?? item.memo;
      const nextUse = patch.use_tag ?? item.use_tag ?? "소재";
      const nextState = patch.use_state ?? item.use_state ?? "사용 전";
      const changed = patch.status || patch.use_tag || patch.use_state;
      markSeen(item.id);

      // Optimistic update
      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, triage_status: nextStatus, memo: nextMemo, use_tag: nextUse, use_state: nextState } : x
        )
      );
      if (inspectItem?.id === item.id) {
        setInspectItem((prev) =>
          prev ? { ...prev, triage_status: nextStatus, memo: nextMemo, use_tag: nextUse, use_state: nextState } : null
        );
      }

      // 로그인 확인이 끝나기 전에 눌러도 서버로 보낸다. 권한이 없으면 서버가 거절하고 되돌린다.
      if (!canSave) {
        const ov = loadLocalOverrides();
        ov[item.id] = {
          ...ov[item.id],
          triage_status: nextStatus,
          memo: nextMemo,
          ...(patch.use_tag ? { use_tag: patch.use_tag, use_synced: false } : {}),
          ...(patch.use_state ? { use_state: patch.use_state, use_state_synced: false } : {}),
        };
        saveLocalOverrides(ov);
        if (!quiet) {
          showToast(
            patch.use_tag
              ? `'${patch.use_tag}'로 옮겼어요. (Notion 반영은 로그인 필요)`
              : changed
              ? `브라우저에 '${changed}'로 저장했어요. (Notion 반영은 로그인 필요)`
              : "브라우저에 메모를 저장했어요."
          );
        }
        return true;
      }

      setBusyIds((s) => new Set(s).add(item.id));
      const pending = pendingSavesRef.current;
      const entry = pending.get(item.id) || { count: 0, confirmed: item };
      entry.count += 1;
      pending.set(item.id, entry);
      const previous = saveQueueRef.current;
      let release = () => {};
      saveQueueRef.current = new Promise<void>((resolve) => (release = resolve));
      await previous;
      try {
        const res = await ownerFetch("/api/triage", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            id: item.id,
            status: patch.status,
            memo: patch.memo,
            use_tag: patch.use_tag,
            use_state: patch.use_state,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `HTTP ${res.status}`);
        }
        entry.confirmed = {
          ...entry.confirmed,
          triage_status: patch.status ?? entry.confirmed.triage_status,
          memo: patch.memo ?? entry.confirmed.memo,
          use_tag: patch.use_tag ?? entry.confirmed.use_tag,
          use_state: patch.use_state ?? entry.confirmed.use_state,
        };
        if (patch.use_tag) {
          const ov = loadLocalOverrides();
          ov[item.id] = { ...ov[item.id], use_tag: patch.use_tag, use_synced: true };
          saveLocalOverrides(ov);
        }
        if (patch.use_state) {
          const ov = loadLocalOverrides();
          ov[item.id] = { ...ov[item.id], use_state: patch.use_state, use_state_synced: true };
          saveLocalOverrides(ov);
        }
        if (!quiet) showToast(
          patch.use_tag
            ? `'${patch.use_tag}'로 옮겼어요.`
            : changed
            ? `Notion에 '${changed}'로 반영했어요.`
            : "Notion에 메모를 저장했어요."
        );
        return true;
      } catch (err) {
        // Rollback on failure (같은 소재의 다음 저장이 남아 있으면 그 결과를 따른다)
        if (entry.count === 1) {
          const back = {
            triage_status: entry.confirmed.triage_status,
            memo: entry.confirmed.memo,
            use_tag: entry.confirmed.use_tag,
            use_state: entry.confirmed.use_state,
          };
          setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, ...back } : x)));
          setInspectItem((prev) => (prev?.id === item.id ? { ...prev, ...back } : prev));
        }
        showToast(`저장하지 못했어요 (${item.title.slice(0, 18)}): ${err instanceof Error ? err.message : "오류"}`);
        return false;
      } finally {
        release();
        entry.count -= 1;
        if (entry.count === 0) {
          pending.delete(item.id);
          setBusyIds((s) => {
            const n = new Set(s);
            n.delete(item.id);
            return n;
          });
        }
      }
    },
    [canSave, inspectItem, showToast, markSeen]
  );

  // Live Cloudflare Clef scoring via /api/clef
  const runClefForIds = React.useCallback(
    async (ids: string[]) => {
      if (!pinVerified || !canSave) {
        setPinModalOpen(true);
        showToast("Clef 판정을 실행하려면 로그인해 주세요.");
        return;
      }
      const batch = ids.slice(0, 10);
      if (!batch.length) return;
      setClefRunningIds((prev) => new Set([...prev, ...batch]));
      try {
        const res = await ownerFetch("/api/clef", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ ids: batch, refresh_criteria: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        const byId = new Map<string, SnsItem["clef"]>();
        for (const u of data.updated || []) {
          byId.set(u.id, u.clef);
        }
        setItems((prev) =>
          prev.map((x) => (byId.has(x.id) ? { ...x, clef: byId.get(x.id) } : x))
        );
        showToast(`Clef 판정 ${byId.size}건 완료 · Notion 반영됨`);
      } catch (err) {
        showToast(`Clef 판정 실패: ${err instanceof Error ? err.message : "오류"}`);
      } finally {
        setClefRunningIds((prev) => {
          const next = new Set(prev);
          batch.forEach((id) => next.delete(id));
          return next;
        });
      }
    },
    [canSave, pinVerified, showToast]
  );

  const handleBatchClef = async () => {
    setBatchClefBusy(true);
    try {
      const unscored = items.filter((x) => !x.clef).map((x) => x.id);
      const targets = unscored.length > 0 ? unscored.slice(0, 10) : visibleItems.slice(0, 6).map((x) => x.id);
      await runClefForIds(targets);
    } finally {
      setBatchClefBusy(false);
    }
  };

  const handleNotionSync = async () => {
    if (!pinVerified || !canSave) {
      setPinModalOpen(true);
      showToast("Notion 동기화를 실행하려면 로그인해 주세요.");
      return;
    }
    setSyncBusy(true);
    try {
      const res = await ownerFetch("/api/sync", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      await fetchItems();
      showToast(
        data.added > 0
          ? `Notion 신규 ${data.added}건 동기화 + 기준 문서 갱신 완료`
          : "최신 Notion 기준 문서 갱신 완료 (신규 링크 없음)"
      );
    } catch (err) {
      showToast(`동기화 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setSyncBusy(false);
    }
  };

  const copyText = React.useCallback(
    async (text: string, msg: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(msg);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        showToast(msg);
      }
    },
    [showToast]
  );

  const handleCopyItem = React.useCallback(
    (item: SnsItem) => {
      const lines = [
        `## ${item.title}`,
        `- 플랫폼: ${platformName(item)} (${item.author})`,
        `- 카테고리: ${item.category} · ${item.format}`,
        item.clef
          ? `- Clef: 적합 ${item.clef.fit_label} · ${item.clef.topic} · ${item.clef.hook}`
          : "",
        `- 요약: ${item.summary}`,
        `- 특징: ${item.traits}`,
        `- 원문: ${item.canonical_url}`,
        item.memo ? `- 메모: ${item.memo}` : "",
      ].filter(Boolean);
      copyText(lines.join("\n"), "소재 요약을 복사했습니다.");
    },
    [copyText]
  );

  const handleExportAdopted = () => {
    const adopted = items.filter((x) => x.triage_status === "채택");
    if (!adopted.length) return;
    const md = [
      `# 채택한 SNS 소재 (${adopted.length}건)`,
      "",
      ...adopted.map((it, idx) =>
        [
          `### ${idx + 1}. ${it.title}`,
          `- 플랫폼/작성자: ${platformName(it)} · ${it.author}`,
          `- 주제/카테고리: ${it.clef?.topic || it.category} (${it.format})`,
          `- 요약: ${it.summary}`,
          `- 특징: ${it.traits}`,
          `- 사용 여부: ${it.use_state || "사용 전"}`,
          `- 링크: ${it.canonical_url}`,
          it.memo ? `- 내 메모: ${it.memo}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      ),
    ].join("\n\n");
    copyText(md, `채택 소재 ${adopted.length}건을 마크다운으로 복사했습니다.`);
  };

  // Active filter chips
  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (useTag !== "소재")
    activeChips.push({ key: "useTag", label: `용도: ${useTag === "all" ? "전체" : useTag}`, clear: () => setUseTag("소재") });
  if (usageFilter !== "all")
    activeChips.push({ key: "usage", label: `사용 여부: ${usageFilter}`, clear: () => setUsagePick("all") });
  if (unseenOnly)
    activeChips.push({ key: "unseen", label: "안 본 것만", clear: () => setUnseenOnly(false) });
  if (topic !== "all") activeChips.push({ key: "topic", label: `주제: ${topic}`, clear: () => setTopic("all") });
  if (sourceOrigin !== "all")
    activeChips.push({
      key: "source",
      label: sourceOrigin === "에이전트" ? "자동수집" : "내 저장",
      clear: () => setSourceOrigin("all"),
    });
  if (clefFit !== "all")
    activeChips.push({
      key: "fit",
      label: `Clef 적합: ${clefFit === "high" ? "높음" : clefFit === "medium" ? "보통" : "낮음"}`,
      clear: () => setClefFit("all"),
    });
  if (platform !== "all")
    activeChips.push({
      key: "platform",
      label: platform === "threads" ? "Threads" : platform === "youtube" ? "YouTube" : "Instagram",
      clear: () => setPlatform("all"),
    });
  if (category !== "all")
    activeChips.push({ key: "category", label: category, clear: () => setCategory("all") });
  if (format !== "all")
    activeChips.push({ key: "format", label: format, clear: () => setFormat("all") });
  if (clefAdoptOnly)
    activeChips.push({ key: "adoptOnly", label: "Clef 추천 채택", clear: () => setClefAdoptOnly(false) });
  if (hideBait)
    activeChips.push({ key: "hideBait", label: "홍보·미끼 제외", clear: () => setHideBait(false) });
  if (quickOnly)
    activeChips.push({ key: "quickOnly", label: "1인 바로제작", clear: () => setQuickOnly(false) });
  if (embedOnly)
    activeChips.push({ key: "embedOnly", label: "임베드 가능", clear: () => setEmbedOnly(false) });
  if (query.trim())
    activeChips.push({ key: "query", label: `“${query.trim()}”`, clear: () => setQuery("") });

  const deckMode = !isDesktop && (mobileView === "deck" || openedFromList);
  const deckKey = JSON.stringify([
    queueTab, sortBy, query, useTag, usageFilter, unseenOnly, topic, clefFit, sourceOrigin,
    platform, category, format, embedOnly, clefAdoptOnly, hideBait, quickOnly,
  ]);
  // 탐색 탭이나 목록에 다녀와도 보던 소재에서 이어 본다. ids는 보던 소재부터 뒤쪽 순서.
  const deckPositionRef = React.useRef<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const [deckPosition, setDeckPosition] = React.useState({ index: 0, total: 0 });
  const handleDeckPosition = React.useCallback(
    (ids: string[], index: number, total: number) => {
      deckPositionRef.current = { key: deckKey, ids };
      setDeckPosition({ index, total });
    },
    [deckKey]
  );
  const deckReady = deckMode && !loading && !loadError;
  // 빈 목록에서 시작한 경우만 안내 화면을 쓴다. 판별로 비워진 경우는 카드 화면이 끝을 알린다.
  const [deckOpenKey, setDeckOpenKey] = React.useState("");
  React.useEffect(() => {
    if (!deckReady || workspaceMode !== "inbox") setDeckOpenKey("");
    else if (visibleItems.length > 0) setDeckOpenKey(deckKey);
  }, [deckReady, workspaceMode, visibleItems.length, deckKey]);
  const showDeck =
    workspaceMode === "inbox" && deckReady && (visibleItems.length > 0 || deckOpenKey === deckKey);

  const showListLayer = !showDeck || openedFromList;

  const currentView: MobileView = openedFromList ? "deck" : mobileView;

  // 보기를 바꾸거나 필터를 걸어도 보던 소재를 메뉴 바로 아래에 맞춘다
  const [anchor, setAnchor] = React.useState<{ id: string } | null>(null);
  React.useLayoutEffect(() => {
    if (!anchor) return;
    const index = visibleItems.findIndex((it) => it.id === anchor.id);
    if (index >= mobileLimit) {
      setMobileLimit(Math.ceil((index + 1) / MOBILE_PAGE_SIZE) * MOBILE_PAGE_SIZE);
      return;
    }
    if (index === 0) window.scrollTo(0, 0);
    else if (index > 0) document.querySelector(`main [data-id="${CSS.escape(anchor.id)}"]`)?.scrollIntoView();
    setAnchor(null);
  }, [anchor, visibleItems, mobileLimit]);

  const deckItemId = () => deckPositionRef.current.ids.find((id) => visibleItems.some((it) => it.id === id));
  const topItemId = () =>
    [...document.querySelectorAll<HTMLElement>("main [data-id]")].find(
      (el) => el.getBoundingClientRect().bottom > MOBILE_TOP + 40
    )?.dataset.id;

  const openedKeyRef = React.useRef("");
  const openFromList = (item: SnsItem) => {
    deckPositionRef.current = { key: deckKey, ids: [item.id] };
    openedKeyRef.current = deckKey;
    setListUndo(null);
    setOpenedFromList(true);
  };
  const closeOpened = () => {
    setOpenedFromList(false);
    const id = deckItemId();
    if (openedKeyRef.current !== deckKey && id) setAnchor({ id });
  };
  const changeMobileView = (next: MobileView) => {
    if (next === currentView) return;
    if (openedFromList && next === mobileView) {
      closeOpened();
      return;
    }
    const id = showDeck ? deckItemId() : topItemId();
    if (next === "deck") deckPositionRef.current = { key: deckKey, ids: id ? [id] : [] };
    else if (id) setAnchor({ id });
    else window.scrollTo(0, 0);
    setListUndo(null);
    setOpenedFromList(false);
    setMobileView(next);
    try {
      localStorage.setItem(MOBILE_VIEW_KEY, next);
    } catch {
      // ignore
    }
  };

  // 목록·1열·2열에서 바로 판별 및 용도 변경 되돌리기. 카드가 사라지면 다음 카드가 손가락 밑으로 온다.
  const [listUndo, setListUndo] = React.useState<UndoEntry<TriageStatus | UseTag> | null>(null);
  const lastJudgeRef = React.useRef(0);
  React.useEffect(() => {
    if (!listUndo) return;
    const t = window.setTimeout(() => setListUndo(null), 4000);
    return () => window.clearTimeout(t);
  }, [listUndo]);
  const judgeInList = (item: SnsItem, status: TriageStatus) => {
    if (Date.now() - lastJudgeRef.current < TAP_GUARD_MS) return;
    lastJudgeRef.current = Date.now();
    const next = item.triage_status === status ? "미판별" : status;
    if (mobileView === "one" && queueTab !== "전체") {
      const following = visibleItems[visibleItems.findIndex((it) => it.id === item.id) + 1];
      if (following) setAnchor({ id: following.id });
    }
    setListUndo({ id: item.id, kind: "status", from: item.triage_status, to: next });
    mutateTriage(item, { status: next }, true);
  };
  const undoInList = () => {
    const target = listUndo && items.find((it) => it.id === listUndo.id);
    if (!listUndo || !target) return;
    if (listUndo.kind === "use_tag") {
      mutateTriage(target, { use_tag: listUndo.from as UseTag }, true);
      showToast(`'${listUndo.from}'로 되돌렸어요.`);
    } else {
      mutateTriage(target, { status: listUndo.from as TriageStatus }, true);
    }
    if (!isDesktop && mobileView === "one") setAnchor({ id: target.id });
    setListUndo(null);
  };

  /** 소재 안의 칩으로 필터를 바꿔도 그 소재에 머문다 */
  const filterFrom = (item: SnsItem, apply: () => void) => {
    if (showDeck) deckPositionRef.current = { key: "*", ids: [item.id] };
    else setAnchor({ id: item.id });
    apply();
  };
  /** 소재함에서 용도를 바꾸면 목록에서 빠지므로 UndoBar로 1클릭 되돌리기를 제공한다 */
  const changeUseTag = (item: SnsItem, tag: UseTag) => {
    const prevTag: UseTag = item.use_tag || "소재";
    if (prevTag === tag) return;
    if (!isDesktop) {
      if (Date.now() - lastJudgeRef.current < TAP_GUARD_MS) return;
      lastJudgeRef.current = Date.now();
      if (!showDeck && mobileView === "one" && useTag !== "all") {
        const following = visibleItems[visibleItems.findIndex((it) => it.id === item.id) + 1];
        if (following) setAnchor({ id: following.id });
      }
    }
    setListUndo({
      id: item.id,
      kind: "use_tag",
      from: prevTag,
      to: tag,
      label: `'${tag}'로 옮겼어요.`,
    });
    mutateTriage(item, { use_tag: tag }, true);
  };
  /** 사용 여부로 걸러 보는 중이면 바꾼 소재가 빠지므로 용도와 같은 방식으로 다룬다 */
  const changeUsage = (item: SnsItem, state: UsageState) => {
    if (Date.now() - lastJudgeRef.current < TAP_GUARD_MS) return;
    lastJudgeRef.current = Date.now();
    if (!showDeck && mobileView === "one" && usageFilter !== "all") {
      const following = visibleItems[visibleItems.findIndex((it) => it.id === item.id) + 1];
      if (following) setAnchor({ id: following.id });
    }
    mutateTriage(item, { use_state: state });
  };
  const renderDetails = (item: SnsItem) => (
    <ItemDetails
      item={item}
      affinityBonus={affinityMap.get(item.id) || 0}
      isClefRunning={clefRunningIds.has(item.id)}
      topic={topic}
      category={category}
      sourceOrigin={sourceOrigin}
      onRunClef={(it) => runClefForIds([it.id])}
      onUseTag={changeUseTag}
      onUsage={changeUsage}
      onSaveMemo={(it, memo) => mutateTriage(it, { memo })}
      onCopy={handleCopyItem}
      onFilterTopic={(it, v) => filterFrom(it, () => setTopic((cur) => (cur === v ? "all" : v)))}
      onFilterCategory={(it, v) => filterFrom(it, () => setCategory((cur) => (cur === v ? "all" : v)))}
      onFilterSource={(it, v) => filterFrom(it, () => setSourceOrigin((cur) => (cur === v ? "all" : v)))}
    />
  );

  // 채택 탭에서 사용 여부만 골랐는데 비었을 때의 안내
  const emptyUsage =
    activeChips.length === 1 && usageFilter !== "all" && usageCounts.all > 0 ? usageFilter : "";
  const activeTab = QUEUE_TABS.find((t) => t.id === queueTab);
  const sortLabel = SORT_OPTIONS.find((o) => o.value === sortBy)?.label;
  const positionText = loading
    ? "–"
    : showDeck
    ? `${Math.min(deckPosition.index + 1, deckPosition.total)}/${deckPosition.total}`
    : `${visibleItems.length}건`;

  /* 모바일 메뉴. 칸 너비가 고정이라 보기·상태·개수가 바뀌어도 움직이지 않는다. */
  const mobileToolbar = (
    <div data-toolbar className="px-2 pt-0.5">
      <div className="mx-auto grid max-w-[600px] grid-cols-[80px_44px_minmax(0,1fr)] items-center gap-1 min-[375px]:grid-cols-[88px_82px_minmax(0,1fr)] min-[375px]:gap-1.5">
        <Select
          label={`판별 상태: ${queueTab}, ${positionText}`}
          value={queueTab}
          options={QUEUE_TABS.map((t) => ({ value: t.id, label: t.label, dot: t.dot, count: queueCounts[t.id] }))}
          onValueChange={(v) => setQueueTab(v as QueueTab)}
          className="h-11 w-full gap-1 border-transparent bg-transparent hover:bg-zinc-950/[0.05] pl-2 pr-1.5 min-[375px]:pl-2.5 min-[375px]:pr-2"
        >
          <span className="flex min-w-0 items-center gap-1.5 text-zinc-900">
            {activeTab?.dot && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", activeTab.dot)} />}
            {queueTab}
          </span>
          <ChevronDown className="h-3 w-3 shrink-0 text-zinc-500" />
        </Select>
        <Select
          label={`정렬: ${sortLabel}`}
          value={sortBy}
          options={SORT_OPTIONS}
          onValueChange={(v) => setSortBy(v as typeof sortBy)}
          className="relative h-11 w-full border-transparent bg-transparent hover:bg-zinc-950/[0.05] justify-center gap-1 px-0 min-[375px]:justify-between min-[375px]:px-2"
        >
          <span className="hidden min-[375px]:inline">{sortLabel}</span>
          <ChevronDown className="hidden h-3 w-3 shrink-0 text-zinc-500 min-[375px]:block" />
          <ArrowUpDown className="h-4 w-4 min-[375px]:hidden" />
          {sortBy !== "newest" && (
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-zinc-900 min-[375px]:hidden" />
          )}
        </Select>
        <ViewMenu value={currentView} options={MOBILE_VIEWS} onChange={changeMobileView} />
      </div>
    </div>
  );

  return (
    <div className={cn("bg-background text-foreground", workspaceMode === "inbox" && "max-lg:bg-white", showListLayer && "min-h-screen")}>
      {/* 메뉴는 본문 위에 떠 있다. 바깥 높이(56px, 모바일 소재함 108px)는 스크롤 기준값과 맞물려 있다. */}
      <header
        className={cn(
          "pointer-events-none sticky top-0 z-30 px-2 pt-2 before:absolute before:inset-x-0 before:top-0 before:h-5 before:bg-gradient-to-b before:from-white before:from-40% before:to-transparent lg:px-4",
          workspaceMode === "inbox" && !isDesktop ? "h-[108px]" : "h-14"
        )}
      >
      <div className="float-panel pointer-events-auto relative rounded-2xl">
      <div className="flex h-12 items-center justify-between gap-1 pl-2 pr-1 min-[375px]:gap-2 min-[375px]:pl-2.5 sm:gap-3 lg:pl-3 lg:pr-2">
        <div className="flex min-w-0 items-center gap-1.5 min-[375px]:gap-2 sm:gap-4">
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950/[0.05]">
              <svg width="16" height="16" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <rect x="4" y="6" width="10" height="20" rx="2" fill="#18181B" />
                <path d="M18 9H28M18 14H28M18 19H25M18 24H23" stroke="#71717A" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>
            <h1 className="sr-only text-[15px] sm:not-sr-only font-semibold tracking-tight text-zinc-950">소재 서랍</h1>
          </div>

          {/* Workspace Switcher: 소재함 | 소재 탐색 | 레퍼런스 | 나중에 */}
          <div
            role="tablist"
            aria-label="작업 공간"
            className="flex items-center gap-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === "inbox"}
              onClick={() => setWorkspaceMode("inbox")}
              className={cn(
                "h-9 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition min-[375px]:px-2 min-[375px]:text-xs sm:px-3 lg:h-auto lg:px-2.5 lg:py-1",
                workspaceMode === "inbox"
                  ? "bg-zinc-950/[0.07] text-zinc-950"
                  : "text-zinc-600 hover:text-zinc-950"
              )}
            >
              소재함
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === "explore"}
              onClick={() => setWorkspaceMode("explore")}
              className={cn(
                "inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition min-[375px]:px-2 min-[375px]:text-xs sm:px-3 lg:h-auto lg:px-2.5 lg:py-1",
                workspaceMode === "explore"
                  ? "bg-zinc-950/[0.07] text-zinc-950"
                  : "text-zinc-600 hover:text-zinc-950"
              )}
            >
              <Sparkles className="hidden h-3 w-3 text-rose-600 sm:block" />
              <span className="hidden sm:inline">소재 </span>탐색
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === "references"}
              onClick={() => setWorkspaceMode("references")}
              className={cn(
                "h-9 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition min-[375px]:px-2 min-[375px]:text-xs sm:px-3 lg:h-auto lg:px-2.5 lg:py-1",
                workspaceMode === "references"
                  ? "bg-zinc-950/[0.07] text-zinc-950"
                  : "text-zinc-600 hover:text-zinc-950"
              )}
            >
              레퍼런스
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === "later"}
              onClick={() => setWorkspaceMode("later")}
              className={cn(
                "h-9 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition min-[375px]:px-2 min-[375px]:text-xs sm:px-3 lg:h-auto lg:px-2.5 lg:py-1",
                workspaceMode === "later"
                  ? "bg-zinc-950/[0.07] text-zinc-950"
                  : "text-zinc-600 hover:text-zinc-950"
              )}
            >
              나중에
            </button>
          </div>

          {/* Triage Queue Pill Tabs (Inbox mode only) */}
          {workspaceMode === "inbox" && (
            <nav
              aria-label="판별 상태 탭"
              className="hidden items-center gap-1 rounded-full bg-zinc-950/[0.05] p-1 lg:flex"
            >
              {QUEUE_TABS.map((tab) => {
                const active = queueTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQueueTab(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all",
                      active
                        ? "bg-white text-zinc-950 shadow-sm"
                        : "text-zinc-600 hover:text-zinc-950"
                    )}
                  >
                    {tab.dot && <span className={cn("h-1.5 w-1.5 rounded-full", tab.dot)} />}
                    <span>{tab.label}</span>
                    <span className={cn("tabular-nums text-[11px]", "text-zinc-500")}>{queueCounts[tab.id]}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {workspaceMode === "inbox" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(true);
                  setMobileSidebarOpen(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 40);
                }}
                className="hidden h-8 items-center gap-2 rounded-lg px-2.5 text-xs text-zinc-700 transition hover:bg-zinc-950/[0.05] hover:text-zinc-950 sm:inline-flex"
              >
                <Search className="h-3.5 w-3.5" />
                <span>검색</span>
                <kbd className="rounded bg-zinc-950/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
                  ⌘K
                </kbd>
              </button>

              <Select
                label="정렬 기준"
                value={sortBy}
                options={SORT_OPTIONS}
                onValueChange={(v) => setSortBy(v as typeof sortBy)}
                className="hidden border-transparent bg-transparent hover:bg-zinc-950/[0.05] lg:inline-flex"
              />

              <ViewMenu value={layout} options={DESKTOP_VIEWS} onChange={updateLayout} className="hidden w-24 lg:grid" />

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    setMobileSidebarOpen((v) => !v);
                  } else {
                    setSidebarOpen((v) => !v);
                  }
                }}
                aria-label="검색 · 필터 사이드바"
                className="relative h-10 border-transparent bg-transparent px-2 text-zinc-700 hover:border-transparent hover:bg-zinc-950/[0.05] min-[360px]:px-2.5 lg:h-8"
              >
                <SlidersHorizontal className="h-4 w-4 lg:hidden" />
                <span className="hidden min-[360px]:inline lg:hidden">
                  <span className="hidden min-[480px]:inline">검색 · </span>필터
                </span>
                {activeChips.length > 0 && (
                  <span className="absolute right-0 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] font-semibold tabular-nums text-white lg:hidden">
                    {activeChips.length}
                  </span>
                )}
                <PanelRight className="hidden h-3.5 w-3.5 lg:block" />
                <span className="hidden lg:inline">사이드바</span>
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="h-10 border-transparent bg-transparent text-zinc-700 hover:border-transparent hover:bg-zinc-950/[0.05] lg:h-8"
              onClick={() => {
                setPinError("");
                setPinModalOpen(true);
              }}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="max-sm:sr-only">{pinVerified ? "로그인됨" : "로그인"}</span>
            </Button>
          )}
        </div>
      </div>
      {workspaceMode === "inbox" && !isDesktop && mobileToolbar}
      </div>
      </header>

      {/* Main Content: 소재 탐색 | 레퍼런스 | 나중에 | 소재함 */}
      {workspaceMode === "explore" ? (
        <YouTubeExplore
          canSave={canSave}
          pinVerified={pinVerified}
          onRequirePin={() => {
            setPinError("");
            setPinModalOpen(true);
          }}
          onPromoted={() => {
            fetchItems();
          }}
          showToast={showToast}
          criteriaPageUrl={criteriaPageUrl}
        />
      ) : workspaceMode === "references" || workspaceMode === "later" ? (
        <ReferenceBoard
          key={workspaceMode}
          mode={workspaceMode === "later" ? "later" : "reference"}
          items={items}
          itemsLoading={loading}
          data={refData}
          error={refError}
          onReload={loadReferences}
          onDataChange={setRefData}
          canSave={canSave}
          onRequirePin={() => {
            setPinError("");
            setPinModalOpen(true);
          }}
          onDeleteItem={deleteItem}
          onChangeUseTag={(item, nextUseTag) => mutateTriage(item, { use_tag: nextUseTag }, true)}
          showToast={showToast}
        />
      ) : (
      <div className={cn("flex items-start", showListLayer && "min-h-[calc(100vh-3.5rem)]")}>
        {showDeck && (
            <MobileDeck
              key={deckKey}
              initialIds={visibleItems.map((it) => it.id)}
              startId={["*", deckKey].includes(deckPositionRef.current.key) ? deckPositionRef.current.ids[0] : undefined}
              useTag={useTag}
              usageFilter={usageFilter}
              items={items}
              synced={canSave}
              onPosition={handleDeckPosition}
              onSeen={markSeen}
              onTriage={(it, status) => mutateTriage(it, { status }, true)}
              isSeen={(id) => !!seen[id]}
              renderDetails={renderDetails}
              onInspect={handleInspect}
              onShowList={() => (openedFromList ? closeOpened() : changeMobileView("list"))}
            />
        )}
        {showListLayer && (
        <main className="min-w-0 flex-1 lg:px-10 lg:py-8" inert={showDeck}>
          <div className={cn("mx-auto", layout === "focus" ? "max-w-[960px]" : "max-w-[1440px]")}>
            {/* Sub-header context & active filter chips */}
            <div className={cn("flex flex-wrap items-center justify-between gap-3 px-3 py-2 lg:mb-6 lg:p-0", activeChips.length === 0 && "max-lg:hidden")}>
              <div className="hidden space-y-0.5 lg:block">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-900">{queueTab} 소재</span>
                  <span className="text-xs text-zinc-400 tabular-nums">
                    {visibleItems.length}건 표시 · 전체 {items.length}건
                  </span>
                </div>
                <p className="hidden text-xs text-zinc-500 lg:block">
                  핵심 주제 <span className="font-medium text-zinc-700">미니멀라이프 · AI · 비즈니스</span> 기준으로 Cloudflare Clef가 적합도와 훅을 분석했습니다.
                </p>
              </div>

              {activeChips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeChips.map((ch) => (
                    <button
                      key={ch.key}
                      type="button"
                      onClick={ch.clear}
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 lg:h-auto lg:py-1 text-xs font-medium text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50"
                    >
                      <span>{ch.label}</span>
                      <X className="h-3 w-3 text-zinc-400" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-1.5 text-xs text-zinc-400 hover:text-zinc-900"
                  >
                    초기화
                  </button>
                </div>
              )}
            </div>

            {/* Content States */}
            {loading ? (
              <div className="space-y-5">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-[420px] animate-pulse rounded-2xl border border-zinc-200/80 bg-white"
                  />
                ))}
              </div>
            ) : loadError ? (
              <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-16 text-center">
                <p className="text-sm font-semibold text-zinc-900">데이터를 불러오지 못했습니다.</p>
                <p className="mt-1 text-xs text-zinc-500">{loadError}</p>
                <Button variant="outline" size="sm" className="mt-4" onClick={fetchItems}>
                  다시 시도
                </Button>
              </div>
            ) : visibleItems.length === 0 && emptyUsage ? (
              <div className="rounded-2xl border border-dashed border-zinc-300/80 bg-white/80 px-6 py-20 text-center">
                <p className="text-base font-semibold text-zinc-900">
                  {emptyUsage === "사용 전" ? "채택한 소재를 모두 사용했습니다." : "아직 사용한 소재가 없습니다."}
                </p>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {emptyUsage === "사용 전"
                    ? "미판별에서 새 소재를 채택하거나, 사용한 소재를 다시 볼 수 있습니다."
                    : "콘텐츠에 쓴 소재에서 '사용함'을 선택하면 여기에 모입니다."}
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  {emptyUsage === "사용 전" ? (
                    <>
                      <Button variant="outline" size="sm" onClick={() => setUsagePick("사용함")}>
                        사용한 소재 보기
                      </Button>
                      <Button size="sm" onClick={() => setQueueTab("미판별")}>
                        미판별 소재 보기
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" onClick={() => setUsagePick("all")}>
                      채택한 소재 모두 보기
                    </Button>
                  )}
                </div>
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300/80 bg-white/80 px-6 py-20 text-center">
                <p className="text-base font-semibold text-zinc-900">
                  {queueTab === "미판별" && activeChips.length === 0
                    ? "오늘 미판별 소재를 모두 정리했습니다."
                    : "조건에 맞는 소재가 없습니다."}
                </p>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {activeChips.length > 0
                    ? "적용된 필터를 해제하거나 다른 탭을 확인해 보세요."
                    : "채택·보류·전체 탭에서 정리한 소재를 확인할 수 있습니다."}
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  {activeChips.length > 0 && (
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      필터 초기화
                    </Button>
                  )}
                  {queueTab !== "전체" && (
                    <Button size="sm" onClick={() => setQueueTab("전체")}>
                      전체 소재 보기
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              !isDesktop ? (
              <div
                key={mobileView}
                className={cn(
                  "mx-auto max-w-[600px] bg-zinc-100 [overflow-anchor:none]",
                  mobileView === "two" ? "grid grid-cols-2 gap-2 p-2" : mobileView === "list" ? "" : "space-y-2"
                )}
              >
                {visibleItems.slice(0, mobileLimit).map((item, index) => {
                  const position = `${index + 1}/${visibleItems.length}`;
                  const props = {
                    item,
                    isSeen: !!seen[item.id],
                    onOpen: openFromList,
                    onTriage: judgeInList,
                  };
                  if (mobileView === "list") return <MobileRow key={item.id} {...props} position={position} />;
                  if (mobileView === "two") return <MobileTile key={item.id} {...props} />;
                  return (
                    <MobileCard
                      key={item.id}
                      {...props}
                      position={position}
                      onInspect={handleInspect}
                    >
                      {renderDetails(item)}
                    </MobileCard>
                  );
                })}
              </div>
              ) : (
              <div
                className={cn(
                  "grid items-start",
                  layout === "focus"
                    ? "grid-cols-1 gap-6"
                    : "grid-cols-1 gap-5 md:grid-cols-2"
                )}
              >
                {visibleItems.map((item) => (
                  <IdeaCard
                    key={item.id}
                    item={item}
                    layout={layout}
                    isBusy={busyIds.has(item.id)}
                    isClefRunning={clefRunningIds.has(item.id)}
                    affinityBonus={affinityMap.get(item.id) || 0}
                    isSeen={!!seen[item.id]}
                    onTriage={(it, status) => mutateTriage(it, { status })}
                    onUseTag={changeUseTag}
                    onUsage={(it, state) => mutateTriage(it, { use_state: state })}
                    onSaveMemo={(it, memo) => mutateTriage(it, { memo })}
                    onRunClef={(it) => runClefForIds([it.id])}
                    onInspect={handleInspect}
                    onCopy={handleCopyItem}
                    onFilterCategory={(cat) => setCategory((cur) => (cur === cat ? "all" : cat))}
                    onFilterTopic={(tp) => setTopic((cur) => (cur === tp ? "all" : tp))}
                    onFilterSource={(src) => setSourceOrigin((cur) => (cur === src ? "all" : src))}
                  />
                ))}
              </div>
              )
            )}
            {!isDesktop && !loading && !loadError && visibleItems.length > mobileLimit && (
              <Button
                variant="outline"
                className="mx-3 my-4 h-12 w-[calc(100%-1.5rem)]"
                onClick={() => setMobileLimit((n) => n + MOBILE_PAGE_SIZE)}
              >
                더 보기 ({visibleItems.length - mobileLimit}건 남음)
              </Button>
            )}
          </div>
        </main>
        )}

        {/* Right Sidebar (Desktop collapsible + Mobile drawer) */}
        <Sidebar
          visibleCount={visibleItems.length}
          desktopOpen={sidebarOpen}
          mobileOpen={mobileSidebarOpen}
          onClose={() => setMobileSidebarOpen(false)}
          items={items}
          query={query}
          onQueryChange={setQuery}
          searchInputRef={searchInputRef}
          topic={topic}
          onTopicChange={setTopic}
          clefFit={clefFit}
          onClefFitChange={setClefFit}
          platform={platform}
          onPlatformChange={setPlatform}
          sourceOrigin={sourceOrigin}
          onSourceOriginChange={setSourceOrigin}
          category={category}
          onCategoryChange={setCategory}
          format={format}
          onFormatChange={setFormat}
          embedOnly={embedOnly}
          onEmbedOnlyChange={setEmbedOnly}
          clefAdoptOnly={clefAdoptOnly}
          onClefAdoptOnlyChange={setClefAdoptOnly}
          hideBait={hideBait}
          onHideBaitChange={setHideBait}
          quickOnly={quickOnly}
          onQuickOnlyChange={setQuickOnly}
          useTag={useTag}
          onUseTagChange={setUseTag}
          usageFilter={usageFilter}
          onUsageFilterChange={setUsagePick}
          usageCounts={queueTab === "채택" ? usageCounts : undefined}
          unseenOnly={unseenOnly}
          onUnseenOnlyChange={setUnseenOnly}
          onReset={resetFilters}
          onExportAdopted={handleExportAdopted}
          onBatchClef={handleBatchClef}
          batchClefBusy={batchClefBusy}
          onNotionSync={handleNotionSync}
          syncBusy={syncBusy}
          criteriaPageUrl={criteriaPageUrl}
          pinVerified={pinVerified}
          onOpenPinModal={() => {
            setPinError("");
            setPinModalOpen(true);
          }}
          syncedAt={syncedAt}
        />
      </div>
      )}

      {/* Inspect Modal (Full-width Embed + Metadata + Triage) */}
      <Dialog open={!!inspectItem} onOpenChange={(o) => !o && setInspectItem(null)}>
        {inspectItem && (
          <DialogContent className={MOBILE_SHEET} aria-describedby={undefined}>
            <DialogTitle className="sr-only">{inspectItem.title}</DialogTitle>
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3.5 pr-14 lg:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Badge variant={inspectItem.platform === "threads" ? "default" : "rose"}>
                  {inspectItem.platform === "threads" ? "Threads" : inspectItem.platform === "youtube" ? "YouTube" : "Instagram"}
                </Badge>
                <span className="truncate text-sm font-semibold text-zinc-900">{inspectItem.author}</span>
                <span className="shrink-0 whitespace-nowrap text-xs text-zinc-400 tabular-nums">{inspectItem.saved_date}</span>
              </div>
              <Button variant="outline" size="xs" className="h-10 lg:h-7" asChild>
                <a href={inspectItem.canonical_url} target="_blank" rel="noopener noreferrer">
                  원문 열기
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>

            <div className="grid max-h-[calc(100vh-8rem)] grid-cols-1 overflow-y-auto overscroll-contain max-lg:max-h-none max-lg:min-h-0 max-lg:flex-1 max-lg:content-start md:grid-cols-[420px_minmax(0,1fr)]">
              <div className="border-b border-zinc-100 bg-zinc-50/70 p-4 md:border-b-0 md:border-r">
                <EmbedStage item={inspectItem} eager maxHeightClass="min-h-[280px] md:h-[540px]" />
              </div>
              <div className="flex flex-col justify-between gap-5 p-4 lg:p-6">
                <div className="space-y-4">
                  {inspectItem.clef && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={inspectItem.clef.fit === "high" ? "emerald" : inspectItem.clef.fit === "medium" ? "amber" : "outline"}>
                        <Sparkles className="h-3 w-3" />
                        Clef 적합 {inspectItem.clef.fit_label}
                      </Badge>
                      <Badge variant="violet">{inspectItem.clef.topic}</Badge>
                      <Badge variant="secondary">{inspectItem.clef.hook}</Badge>
                    </div>
                  )}
                  <h2 className="text-lg font-semibold leading-snug text-zinc-950">{inspectItem.title}</h2>
                  <p className="text-sm leading-relaxed text-zinc-600">{inspectItem.content}</p>
                  <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3.5">
                    <div className="mb-1 text-[11px] font-semibold text-zinc-400">요약</div>
                    <p className="text-sm font-medium text-zinc-800">{inspectItem.summary}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs text-zinc-600">
                    <Badge variant="outline">{inspectItem.category}</Badge>
                    <Badge variant="secondary">{inspectItem.format}</Badge>
                    <Badge variant="secondary">{inspectItem.traits}</Badge>
                  </div>
                </div>

                <div className="hidden flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4 lg:flex">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant={inspectItem.triage_status === "채택" ? "adoptActive" : "adopt"}
                      onClick={() => mutateTriage(inspectItem, { status: "채택" })}
                    >
                      <Check className="h-3.5 w-3.5" />
                      채택
                    </Button>
                    <Button
                      size="sm"
                      variant={inspectItem.triage_status === "보류" ? "holdActive" : "hold"}
                      onClick={() => mutateTriage(inspectItem, { status: "보류" })}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      보류
                    </Button>
                    <Button
                      size="sm"
                      variant={inspectItem.triage_status === "패스" ? "passActive" : "pass"}
                      onClick={() => mutateTriage(inspectItem, { status: "패스" })}
                    >
                      <X className="h-3.5 w-3.5" />
                      패스
                    </Button>
                    <Button
                      size="sm"
                      variant={inspectItem.triage_status === "제외" ? "excludeActive" : "exclude"}
                      onClick={() => mutateTriage(inspectItem, { status: "제외" })}
                      title="다른 주제로 저장한 항목 제외 (Clef 학습 미반영)"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      제외
                    </Button>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handleCopyItem(inspectItem)}>
                    <Copy className="h-3.5 w-3.5" />
                    복사
                  </Button>
                </div>
              </div>
            </div>
            {/* 모바일: 판별 버튼은 스크롤과 무관하게 창 아래에 고정 */}
            <div className="grid shrink-0 grid-cols-4 gap-1.5 border-t border-zinc-100 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
              {(
                [
                  { status: "채택", icon: Check, on: "adoptActive", off: "adopt" },
                  { status: "보류", icon: Clock, on: "holdActive", off: "hold" },
                  { status: "패스", icon: X, on: "passActive", off: "pass" },
                  { status: "제외", icon: EyeOff, on: "excludeActive", off: "exclude" },
                ] as const
              ).map(({ status, icon: Icon, on, off }) => (
                <Button
                  key={status}
                  size="sm"
                  className="h-11"
                  variant={inspectItem.triage_status === status ? on : off}
                  onClick={() => mutateTriage(inspectItem, { status })}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {status}
                </Button>
              ))}
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* 로그인 창 */}
      <Dialog open={pinModalOpen} onOpenChange={setPinModalOpen}>
        <DialogContent className="w-[min(400px,calc(100vw-2rem))] p-6">
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900">
                <KeyRound className="h-4 w-4" />
              </div>
              <DialogTitle className="pt-1 text-base font-semibold text-zinc-950">
                {pinVerified ? "로그인됨" : "로그인"}
              </DialogTitle>
              <p className="break-all text-xs leading-relaxed text-zinc-500">
                {pinVerified
                  ? accountEmail || "오너 PIN으로 연결되어 있습니다."
                  : "로그인하면 채택·보류·패스와 메모가 Notion에 바로 저장됩니다."}
              </p>
            </div>

            {pinVerified ? (
              <Button type="button" variant="outline" size="sm" className="h-11 w-full" onClick={handleSignOut}>
                로그아웃
              </Button>
            ) : (
              <>
                <GoogleLogin onSignedIn={handleGoogleSignedIn} onError={setPinError} />
                {pinError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {pinError}
                  </p>
                )}
                <details className="text-xs text-zinc-500">
                  <summary className="cursor-pointer py-2">PIN으로 로그인</summary>
                  <form onSubmit={handleVerifyPin} className="flex gap-2 pt-1">
                    <input
                      type="password"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="오너 PIN 입력"
                      aria-label="오너 PIN"
                      className="h-11 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-base text-zinc-950 focus:border-zinc-900 focus:bg-white focus:outline-none lg:text-sm"
                    />
                    <Button type="submit" size="sm" className="h-11" disabled={pinChecking || !pinInput.trim()}>
                      {pinChecking ? "확인 중..." : "확인"}
                    </Button>
                  </form>
                </details>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* 다음 소재의 판별 버튼을 덮지 않도록 맨 위 줄 자리(데스크톱·1건 보기는 하단)에 띄운다. */}
      {listUndo &&
        workspaceMode === "inbox" &&
        (listUndo.kind === "use_tag" || (!isDesktop && !showDeck)) && (
          <UndoBar
            entry={listUndo}
            synced={canSave}
            onUndo={undoInList}
            className={
              isDesktop
                ? "fixed bottom-6 left-1/2 z-[65] w-[min(360px,calc(100vw-1.5rem))] -translate-x-1/2"
                : showDeck
                ? "fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40"
                : "fixed inset-x-3 top-1.5 z-40"
            }
          />
        )}

      {/* Floating Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 top-16 z-[70] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl bg-zinc-900 px-4 py-2 text-center lg:bottom-6 lg:top-auto lg:rounded-full text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
