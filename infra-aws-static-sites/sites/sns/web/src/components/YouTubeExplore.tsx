import * as React from "react";
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Film,
  Flame,
  Gauge,
  Loader2,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle, MOBILE_SHEET } from "@/components/ui/dialog";
import { DESKTOP_QUERY, MOBILE_PAGE_SIZE, useBackToClose, useMediaQuery } from "@/lib/mobile";
import { cn } from "@/lib/utils";
import type {
  ApifyQuota,
  ClefVerdict,
  IgBoard,
  IgBoardSummary,
  IgCandidate,
  YouTubeBoard,
  YouTubeCandidate,
  YouTubeDaySummary,
} from "@/types";

interface YouTubeExploreProps {
  ownerPin: string;
  pinVerified: boolean;
  onRequirePin: () => void;
  onPromoted: () => void;
  showToast: (msg: string) => void;
  criteriaPageUrl?: string;
}

type SearchTarget = "both" | "ig" | "yt";
type ActiveSelection =
  | { kind: "ig"; id: string }
  | { kind: "yt"; id: string }
  | null;

const PRESET_QUERIES = [
  "미니멀라이프 루틴",
  "AI 에이전트 자동화",
  "바이브코딩",
  "1인 개발 수익화",
  "@ordinaryn.life",
];

function fmtNum(n?: number | null): string {
  if (!n) return "0";
  if (n >= 10000) return `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}천`;
  return String(n);
}

function fmtRatio(r?: number | null): string {
  if (r == null || Number.isNaN(r)) return "";
  return r >= 10 ? `${Math.round(r)}x` : `${r.toFixed(1)}x`;
}

const FIT_BADGE: Record<string, { label: string; cls: string }> = {
  high: { label: "높음", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  medium: { label: "보통", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  low: { label: "낮음", cls: "border-zinc-200 bg-zinc-100 text-zinc-500" },
};

/** Auto-scales Instagram vertical /embed/ iframe to fill the fixed stage cleanly with wide, uncropped proportions. */
function ScaledIgEmbed({
  shortcode,
  isReel,
  title,
}: {
  shortcode: string;
  isReel: boolean;
  title: string;
}) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(1);
  const nativeW = 360;
  const nativeH = isReel ? 610 : 510;

  React.useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const recalc = () => {
      const w = Math.max(240, el.clientWidth - 8);
      const h = Math.max(280, el.clientHeight - 8);
      setScale(Math.min(1.12, w / nativeW, h / nativeH));
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [nativeW, nativeH]);

  return (
    <div ref={stageRef} className="flex h-full w-full items-center justify-center overflow-hidden p-1">
      <div
        className="relative overflow-hidden rounded-lg bg-white shadow-sm"
        style={{ width: Math.round(nativeW * scale), height: Math.round(nativeH * scale) }}
      >
        <iframe
          key={`ig-${shortcode}`}
          src={`https://www.instagram.com/${isReel ? "reel" : "p"}/${shortcode}/embed/`}
          title={title}
          allowFullScreen
          className="origin-top-left border-0 bg-white"
          style={{
            width: nativeW,
            height: nativeH,
            transform: `scale(${scale.toFixed(4)})`,
          }}
        />
      </div>
    </div>
  );
}

export function YouTubeExplore({
  ownerPin,
  pinVerified,
  onRequirePin,
  onPromoted,
  showToast,
  criteriaPageUrl,
}: YouTubeExploreProps) {
  // Boards + Quota
  const [igBoard, setIgBoard] = React.useState<IgBoard | null>(null);
  const [igRecent, setIgRecent] = React.useState<IgBoardSummary[]>([]);
  const [ytBoard, setYtBoard] = React.useState<YouTubeBoard | null>(null);
  const [ytRecent, setYtRecent] = React.useState<YouTubeDaySummary[]>([]);
  const [quota, setQuota] = React.useState<ApifyQuota | null>(null);
  const [reelRoomUrl, setReelRoomUrl] = React.useState("https://reel.oracle.shdkej.com/");
  const [loading, setLoading] = React.useState(true);

  // Shared top search controls
  const [target, setTarget] = React.useState<SearchTarget>("both");
  const [queryInput, setQueryInput] = React.useState("");
  const [audienceInput, setAudienceInput] = React.useState(
    "미니멀라이프·AI·비즈니스 관심 한국 1인 크리에이터·직장인"
  );
  const [igLimit, setIgLimit] = React.useState<30 | 50 | 100>(30);
  const [ytLimit, setYtLimit] = React.useState<50 | 100>(100);
  const [igSearching, setIgSearching] = React.useState(false);
  const [ytSearching, setYtSearching] = React.useState(false);
  const [igPollLabel, setIgPollLabel] = React.useState("");

  // Shared filters & section collapse
  const [fitFilter, setFitFilter] = React.useState<"all" | "high" | "medium" | "low">("all");
  const [shortFormOnly, setShortFormOnly] = React.useState(false);
  const [outlierOnly, setOutlierOnly] = React.useState(false);
  const [sortBy, setSortBy] = React.useState<"default" | "outlier" | "views">("default");
  const [localSearch, setLocalSearch] = React.useState("");
  const [igCollapsed, setIgCollapsed] = React.useState(false);
  const [ytCollapsed, setYtCollapsed] = React.useState(false);
  const [brokenThumbs, setBrokenThumbs] = React.useState<Set<string>>(new Set());

  // Shared right inspector state
  const [selection, setSelection] = React.useState<ActiveSelection>(null);
  const [scriptDraft, setScriptDraft] = React.useState("");
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [reviewBusy, setReviewBusy] = React.useState(false);
  const [promoteBusy, setPromoteBusy] = React.useState(false);

  // 1024px 미만: 상세는 카드를 눌렀을 때만 모달로 연다 (자동 선택으로는 열지 않음)
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  const [mobileSource, setMobileSource] = React.useState<"ig" | "yt">("ig");
  const [mobileLimit, setMobileLimit] = React.useState(MOBILE_PAGE_SIZE);
  React.useEffect(
    () => setMobileLimit(MOBILE_PAGE_SIZE),
    [mobileSource, fitFilter, shortFormOnly, outlierOnly, sortBy, localSearch]
  );
  useBackToClose(!isDesktop && detailOpen, () => setDetailOpen(false));
  const openDetail = (next: NonNullable<ActiveSelection>) => {
    setSelection(next);
    setDetailOpen(true);
  };

  const pollTimerRef = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(pollTimerRef.current), []);

  const loadIgBoard = React.useCallback(async (boardId?: string, focusFirst = false) => {
    try {
      const qs = boardId ? `?id=${encodeURIComponent(boardId)}` : "";
      const res = await fetch(`/api/ig/board${qs}`, { cache: "no-store" });
      if (!res.ok) return null;
      const data = await res.json();
      setIgBoard(data.board || null);
      setIgRecent(data.recent_boards || []);
      if (data.quota) setQuota(data.quota);
      if (data.reel_room_url) setReelRoomUrl(data.reel_room_url);
      if (focusFirst && data.board?.items?.[0]) {
        setSelection({ kind: "ig", id: data.board.selected || data.board.items[0].shortcode });
      }
      return data.board as IgBoard | null;
    } catch {
      return null;
    }
  }, []);

  const loadYtBoard = React.useCallback(async (boardId?: string, focusFirst = false) => {
    try {
      const qs = boardId ? `?id=${encodeURIComponent(boardId)}` : "";
      const res = await fetch(`/api/yt/board${qs}`, { cache: "no-store" });
      if (!res.ok) return null;
      const data = await res.json();
      setYtBoard(data.board || null);
      setYtRecent(data.recent_boards || data.recent_days || []);
      if (data.reel_room_url) setReelRoomUrl(data.reel_room_url);
      if (focusFirst && data.board?.items?.[0]) {
        setSelection({ kind: "yt", id: data.board.selected || data.board.items[0].video_id });
      }
      return data.board as YouTubeBoard | null;
    } catch {
      return null;
    }
  }, []);

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      const [ig, yt] = await Promise.all([loadIgBoard(), loadYtBoard()]);
      if (!mounted) return;
      if (ig?.items?.[0]) {
        setSelection({ kind: "ig", id: ig.selected || ig.items[0].shortcode });
        if (ig.query) setQueryInput(ig.query);
      } else if (yt?.items?.[0]) {
        setSelection({ kind: "yt", id: yt.selected || yt.items[0].video_id });
        setMobileSource("yt");
        if (yt.query) setQueryInput(yt.query);
      }
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [loadIgBoard, loadYtBoard]);

  const activeIg: IgCandidate | null = React.useMemo(() => {
    if (selection?.kind === "ig") {
      return igBoard?.items.find((x) => x.shortcode === selection.id) || null;
    }
    return null;
  }, [selection, igBoard]);

  const activeYt: YouTubeCandidate | null = React.useMemo(() => {
    if (selection?.kind === "yt") {
      return ytBoard?.items.find((x) => x.video_id === selection.id) || null;
    }
    return null;
  }, [selection, ytBoard]);

  // Fallback if current selection disappeared
  React.useEffect(() => {
    if (activeIg || activeYt) return;
    if (igBoard?.items?.[0]) {
      setSelection({ kind: "ig", id: igBoard.items[0].shortcode });
    } else if (ytBoard?.items?.[0]) {
      setSelection({ kind: "yt", id: ytBoard.items[0].video_id });
    }
  }, [activeIg, activeYt, igBoard, ytBoard]);

  React.useEffect(() => {
    if (activeIg) setScriptDraft(activeIg.draft_script || "");
    else if (activeYt) setScriptDraft(activeYt.draft_script || "");
    else setScriptDraft("");
  }, [activeIg?.shortcode, activeIg?.draft_script, activeYt?.video_id, activeYt?.draft_script]);

  // Filtered + sorted IG items
  const filteredIg = React.useMemo(() => {
    const items = igBoard?.items || [];
    const q = localSearch.trim().toLowerCase();
    const list = items.filter((it) => {
      if (fitFilter !== "all" && it.triage?.fit !== fitFilter) return false;
      if (shortFormOnly && !it.is_reel) return false;
      if (outlierOnly && (it.outlier_ratio || 0) < 3) return false;
      if (q) {
        const hay = `${it.title} ${it.author} ${it.caption} ${it.triage?.reason || ""}`.toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });
    if (sortBy === "views") {
      return [...list].sort((a, b) => (b.views || b.likes * 15) - (a.views || a.likes * 15));
    }
    if (sortBy === "outlier") {
      return [...list].sort(
        (a, b) =>
          (b.outlier_ratio ?? (b.engagement_ratio ? b.engagement_ratio / 5 : -1)) -
          (a.outlier_ratio ?? (a.engagement_ratio ? a.engagement_ratio / 5 : -1))
      );
    }
    return list;
  }, [igBoard, fitFilter, shortFormOnly, outlierOnly, sortBy, localSearch]);

  // Filtered + sorted YT items
  const filteredYt = React.useMemo(() => {
    const items = ytBoard?.items || [];
    const q = localSearch.trim().toLowerCase();
    const list = items.filter((it) => {
      if (fitFilter !== "all" && it.triage?.fit !== fitFilter) return false;
      if (shortFormOnly && !it.is_short) return false;
      if (outlierOnly && (it.outlier_ratio || 0) < 3) return false;
      if (q) {
        const hay = `${it.title} ${it.channel} ${it.description} ${it.triage?.reason || ""}`.toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });
    if (sortBy === "outlier") {
      return [...list].sort((a, b) => (b.outlier_ratio || -1) - (a.outlier_ratio || -1) || b.views - a.views);
    }
    if (sortBy === "views") {
      return [...list].sort((a, b) => b.views - a.views);
    }
    return list;
  }, [ytBoard, fitFilter, shortFormOnly, outlierOnly, sortBy, localSearch]);

  const pollIgRun = React.useCallback(
    async (runId: string, attempt = 0) => {
      if (attempt > 45) {
        setIgSearching(false);
        setIgPollLabel("");
        showToast("IG Apify 수집 시간이 초과되었습니다.");
        return;
      }
      try {
        const res = await fetch("/api/ig/poll", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
          body: JSON.stringify({ run_id: runId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        if (data.status === "READY" || data.status === "RUNNING") {
          setIgPollLabel(`IG 수집 중 ${Math.round(data.elapsed_sec || attempt * 3)}초`);
          pollTimerRef.current = window.setTimeout(() => pollIgRun(runId, attempt + 1), 3200);
          return;
        }
        if (!data.ok) throw new Error(data.error || data.status);
        setIgBoard(data.board);
        setIgRecent(data.recent_boards || []);
        if (data.quota) setQuota(data.quota);
        if (data.board?.items?.[0]) {
          setSelection({ kind: "ig", id: data.board.items[0].shortcode });
        }
        setIgSearching(false);
        setIgPollLabel("");
        showToast(
          `IG ${data.board.counts.total}건 (릴스 ${data.board.counts.reels || 0}) · 높음 ${data.board.counts.high}건`
        );
      } catch (err) {
        setIgSearching(false);
        setIgPollLabel("");
        showToast(`IG 탐색 실패: ${err instanceof Error ? err.message : "오류"}`);
      }
    },
    [ownerPin, showToast]
  );

  const handleUnifiedSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const rawQ = queryInput.trim();
    if (!rawQ) return;
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      showToast("소재 탐색을 실행하려면 오너 PIN을 입력해 주세요.");
      return;
    }

    const isAccountQuery = rawQ.startsWith("@") || rawQ.toLowerCase().includes("instagram.com/");
    const runIg = target === "ig" || target === "both";
    const runYt = (target === "yt" || target === "both") && !isAccountQuery;

    if (target === "both" && isAccountQuery) {
      showToast("@계정 입력 감지: Instagram 계정 탐색만 실행합니다.");
    }

    if (runIg || runYt) setMobileSource(runIg ? "ig" : "yt");

    if (runIg) {
      setIgCollapsed(false);
      setIgSearching(true);
      setIgPollLabel("IG 시작 중...");
      fetch("/api/ig/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
        body: JSON.stringify({
          query: rawQ,
          audience: audienceInput.trim(),
          max_results: igLimit,
        }),
      })
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
          setIgPollLabel("IG 수집 중...");
          pollTimerRef.current = window.setTimeout(() => pollIgRun(d.run_id, 1), 3000);
        })
        .catch((err) => {
          setIgSearching(false);
          setIgPollLabel("");
          showToast(`IG 시작 실패: ${err instanceof Error ? err.message : "오류"}`);
        });
    }

    if (runYt) {
      setYtCollapsed(false);
      setYtSearching(true);
      const ytQ = rawQ.replace(/^#+/, "").trim();
      fetch("/api/yt/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
        body: JSON.stringify({
          query: ytQ,
          audience: audienceInput.trim(),
          max_results: ytLimit,
          days_back: 90,
        }),
      })
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
          setYtBoard(d.board);
          setYtRecent(d.recent_boards || d.recent_days || []);
          if (!runIg && d.board?.items?.[0]) {
            setSelection({ kind: "yt", id: d.board.items[0].video_id });
          }
          showToast(
            `YouTube ${d.board.counts.total}건 · 높음 ${d.board.counts.high}건 (S3 보드 저장)`
          );
        })
        .catch((err) => {
          showToast(`YouTube 탐색 실패: ${err instanceof Error ? err.message : "오류"}`);
        })
        .finally(() => setYtSearching(false));
    }
  };

  const handleDeepReview = async () => {
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      return;
    }
    setReviewBusy(true);
    try {
      if (activeIg && igBoard) {
        const res = await fetch("/api/ig/review", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
          body: JSON.stringify({
            board_id: igBoard.board_id || igBoard.day,
            shortcode: activeIg.shortcode,
            script: scriptDraft.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        const review: ClefVerdict = data.review;
        setIgBoard((prev) =>
          prev
            ? {
                ...prev,
                items: prev.items.map((x) =>
                  x.shortcode === activeIg.shortcode
                    ? { ...x, review, draft_script: scriptDraft.trim() || x.draft_script }
                    : x
                ),
              }
            : prev
        );
        showToast("IG 심층 검토 완료");
      } else if (activeYt && ytBoard) {
        const res = await fetch("/api/yt/review", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
          body: JSON.stringify({
            board_id: ytBoard.board_id || ytBoard.day,
            day: ytBoard.day,
            video_id: activeYt.video_id,
            script: scriptDraft.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        const review: ClefVerdict = data.review;
        setYtBoard((prev) =>
          prev
            ? {
                ...prev,
                items: prev.items.map((x) =>
                  x.video_id === activeYt.video_id
                    ? { ...x, review, draft_script: scriptDraft.trim() || x.draft_script }
                    : x
                ),
              }
            : prev
        );
        showToast("YouTube 심층 검토 완료");
      }
    } catch (err) {
      showToast(`심층 검토 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setReviewBusy(false);
    }
  };

  const handlePromote = async (pickToday: boolean) => {
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      showToast("소재함 저장을 위해 오너 PIN을 입력해 주세요.");
      return;
    }
    setPromoteBusy(true);
    try {
      if (activeIg && igBoard) {
        const res = await fetch("/api/ig/promote", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
          body: JSON.stringify({
            board_id: igBoard.board_id || igBoard.day,
            shortcode: activeIg.shortcode,
            pick_today: pickToday,
            triage_status: pickToday ? "채택" : "미판별",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setIgBoard((prev) =>
          prev
            ? {
                ...prev,
                selected: pickToday ? activeIg.shortcode : prev.selected,
                items: prev.items.map((x) =>
                  x.shortcode === activeIg.shortcode
                    ? { ...x, promoted_id: data.item?.id || "saved" }
                    : x
                ),
              }
            : prev
        );
      } else if (activeYt && ytBoard) {
        const res = await fetch("/api/yt/promote", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
          body: JSON.stringify({
            board_id: ytBoard.board_id || ytBoard.day,
            day: ytBoard.day,
            video_id: activeYt.video_id,
            pick_today: pickToday,
            triage_status: pickToday ? "채택" : "미판별",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setYtBoard((prev) =>
          prev
            ? {
                ...prev,
                selected: pickToday ? activeYt.video_id : prev.selected,
                items: prev.items.map((x) =>
                  x.video_id === activeYt.video_id
                    ? { ...x, promoted_id: data.item?.id || "saved" }
                    : x
                ),
              }
            : prev
        );
      }
      onPromoted();
      showToast(
        pickToday
          ? "오늘의 픽 선정 + Notion 소재함(채택) 저장 완료"
          : "Notion 소재함에 저장 완료"
      );
    } catch (err) {
      showToast(`저장 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setPromoteBusy(false);
    }
  };

  const navIds =
    selection?.kind === "yt" ? filteredYt.map((x) => x.video_id) : filteredIg.map((x) => x.shortcode);
  const navIndex = selection ? navIds.indexOf(selection.id) : -1;
  const moveDetail = (step: 1 | -1) => {
    const id = navIds[navIndex + step];
    if (selection && navIndex >= 0 && id) setSelection({ kind: selection.kind, id });
  };

  const anySearching = igSearching || ytSearching;
  const igCounts = igBoard?.counts || { total: 0, reels: 0, high: 0, medium: 0, low: 0 };
  const ytCounts = ytBoard?.counts || { total: 0, high: 0, medium: 0, low: 0 };
  const totalCombined = igCounts.total + ytCounts.total;
  const totalHigh = igCounts.high + ytCounts.high;
  const totalMedium = igCounts.medium + ytCounts.medium;
  const totalLow = igCounts.low + ytCounts.low;

  const activeReview: ClefVerdict | null | undefined = activeIg ? activeIg.review : activeYt?.review;
  const activePromoted = Boolean(activeIg ? activeIg.promoted_id : activeYt?.promoted_id);
  const activeIsTodayPick = activeIg
    ? igBoard?.selected === activeIg.shortcode
    : activeYt
    ? ytBoard?.selected === activeYt.video_id
    : false;

  // 데스크톱은 우측 고정 패널, 모바일은 모달에 같은 내용을 넣는다
  const inspector = !activeIg && !activeYt ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-zinc-400">
                <p>왼쪽 Instagram 또는 YouTube 목록에서</p>
                <p className="mt-1">항목을 선택하면 여기서 바로 재생·검토합니다.</p>
              </div>
            ) : (
              <>
                <div className="flex min-h-0 flex-1 flex-col max-lg:overflow-y-auto max-lg:overscroll-contain">
                {/* Full-Height Flexible Player Stage (fills ~68-74% of panel so vertical Reels/Shorts are wide & bold) */}
                <div
                  className={cn(
                    "flex w-full items-center justify-center overflow-hidden rounded-xl bg-zinc-950 max-lg:shrink-0 lg:min-h-[340px] lg:flex-1",
                    activeIg || activeYt?.is_short ? "max-lg:h-[58vh] max-lg:h-[58dvh]" : "max-lg:aspect-video"
                  )}
                >
                  {activeIg ? (
                    <ScaledIgEmbed
                      shortcode={activeIg.shortcode}
                      isReel={activeIg.is_reel}
                      title={activeIg.title}
                    />
                  ) : activeYt ? (
                    activeYt.is_short ? (
                      <div className="h-full aspect-[9/16] max-w-full overflow-hidden">
                        <iframe
                          key={`yt-${activeYt.video_id}`}
                          src={`https://www.youtube-nocookie.com/embed/${activeYt.video_id}?rel=0`}
                          title={activeYt.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      </div>
                    ) : (
                      <div className="w-full aspect-video max-h-full overflow-hidden">
                        <iframe
                          key={`yt-${activeYt.video_id}`}
                          src={`https://www.youtube-nocookie.com/embed/${activeYt.video_id}?rel=0`}
                          title={activeYt.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      </div>
                    )
                  ) : null}
                </div>

                {/* Compact Info & Collapsible Deep Review */}
                <div className="thin-scroll mt-3 shrink-0 space-y-2 lg:max-h-[42%] lg:overflow-y-auto lg:pr-0.5">
                  {/* Badges */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex h-5 items-center rounded-md px-2 text-[11px] font-semibold",
                        activeIg
                          ? "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80"
                          : "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200/80"
                      )}
                    >
                      {activeIg ? (activeIg.is_reel ? "IG Reel" : "Instagram") : "YouTube"}
                    </span>

                    {(activeIg?.triage || activeYt?.triage) && (
                      <Badge
                        variant={
                          (activeIg?.triage || activeYt?.triage)?.fit === "high"
                            ? "emerald"
                            : (activeIg?.triage || activeYt?.triage)?.fit === "medium"
                            ? "amber"
                            : "outline"
                        }
                      >
                        <Sparkles className="h-3 w-3" />
                        Clef 적합 {(activeIg?.triage || activeYt?.triage)?.fit_label}
                      </Badge>
                    )}

                    {(activeIg?.outlier_ratio ?? activeYt?.outlier_ratio) != null && (
                      <Badge
                        variant={
                          ((activeIg?.outlier_ratio ?? activeYt?.outlier_ratio) || 0) >= 3
                            ? "amber"
                            : "outline"
                        }
                      >
                        {activeIg ? "팔로워 대비" : "구독대비"}{" "}
                        {fmtRatio(activeIg?.outlier_ratio ?? activeYt?.outlier_ratio)}
                      </Badge>
                    )}

                    {activeIg && activeIg.outlier_ratio == null && activeIg.engagement_ratio != null && (
                      <Badge variant="outline">ER {activeIg.engagement_ratio}%</Badge>
                    )}

                    {(activeIg?.lifted || activeYt?.lifted) && (
                      <Badge variant="emerald">
                        <TrendingUp className="h-3 w-3" />
                        취향 유사
                      </Badge>
                    )}

                    {activeIsTodayPick && (
                      <Badge variant="default">
                        <Star className="h-3 w-3 fill-current" />
                        오늘의 픽
                      </Badge>
                    )}

                    <a
                      href={activeIg ? activeIg.url : activeYt!.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-0.5 px-2 py-2.5 text-xs text-zinc-500 lg:p-0 lg:text-zinc-400 hover:text-zinc-900"
                    >
                      원문 ↗
                    </a>
                  </div>

                  {/* Title & Metrics */}
                  <div>
                    <h2 className="text-[15px] font-semibold leading-snug text-zinc-950 break-keep">
                      {activeIg ? activeIg.title : activeYt!.title}
                    </h2>
                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                      {activeIg ? (
                        <>
                          {activeIg.author}
                          {activeIg.views ? ` · 재생 ${fmtNum(activeIg.views)}` : ""}
                          {activeIg.likes ? ` · 좋아요 ${fmtNum(activeIg.likes)}` : ""}
                          {activeIg.followers ? ` · 팔로워 ${fmtNum(activeIg.followers)}` : ""}
                          {activeIg.published_at ? ` · ${activeIg.published_at}` : ""}
                        </>
                      ) : (
                        <>
                          {activeYt!.channel} · 조회 {fmtNum(activeYt!.views)}
                          {activeYt!.subscribers ? ` · 구독 ${fmtNum(activeYt!.subscribers)}` : ""}
                          {" · "}좋아요 {fmtNum(activeYt!.likes)} · {activeYt!.published_at}
                        </>
                      )}
                    </p>
                  </div>

                  {/* 1st-Pass Clef Reason */}
                  {(activeIg?.triage?.reason || activeYt?.triage?.reason) && (
                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2.5 text-xs text-zinc-700">
                      <span className="font-semibold text-zinc-500">1차 Clef 근거: </span>
                      {activeIg?.triage?.reason || activeYt?.triage?.reason}
                    </div>
                  )}

                  {/* Stage 2 Deep Review (collapsible so Player stays huge by default) */}
                  <div className="rounded-xl border border-zinc-200/80 bg-white px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setReviewOpen((v) => !v)}
                        className="inline-flex h-10 items-center gap-1 text-xs font-semibold lg:h-auto lg:text-[11px] text-zinc-600 hover:text-zinc-950"
                      >
                        {reviewOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        심층 검토 {activeReview ? "(완료)" : "(클릭 · 이탈 · 근거)"}
                      </button>
                      <Button
                        variant="clef"
                        size="xs"
                        className="h-10 lg:h-7"
                        disabled={reviewBusy}
                        onClick={() => {
                          setReviewOpen(true);
                          handleDeepReview();
                        }}
                      >
                        {reviewBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        {activeReview ? "다시 검토" : "심층 검토"}
                      </Button>
                    </div>

                    {reviewOpen && (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={scriptDraft}
                          onChange={(e) => setScriptDraft(e.target.value)}
                          placeholder="선택: 내 대본 도입부·자막 붙여넣고 검토 (비우면 원문 설명/캡션으로 검토)"
                          className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50/70 px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
                        />

                        {activeReview && (
                          <div className="space-y-1.5 border-t border-zinc-100 pt-2 text-[11px]">
                            <div className="flex flex-wrap gap-1.5">
                              {activeReview.click && (
                                <span className="rounded-md bg-sky-50 px-2 py-0.5 font-medium text-sky-700">
                                  클릭: {activeReview.click}
                                </span>
                              )}
                              {activeReview.risk && (
                                <span
                                  className={cn(
                                    "rounded-md px-2 py-0.5 font-medium",
                                    activeReview.risk_code === "none"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-amber-50 text-amber-800"
                                  )}
                                >
                                  이탈: {activeReview.risk}
                                </span>
                              )}
                              {activeReview.hook && (
                                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700">
                                  훅: {activeReview.hook}
                                </span>
                              )}
                              {activeReview.effort && (
                                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700">
                                  제작: {activeReview.effort}
                                </span>
                              )}
                            </div>
                            {activeReview.evidence_quote && (
                              <blockquote className="rounded-lg border-l-2 border-zinc-900 bg-zinc-50 px-2.5 py-1.5 text-[11.5px] text-zinc-700">
                                “{activeReview.evidence_quote}”
                              </blockquote>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                </div>

                {/* Pinned Bottom Actions (always visible, never jumps) */}
                <div className="shrink-0 space-y-2 lg:mt-3 border-t border-zinc-100 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" className="h-11 lg:h-8" disabled={promoteBusy} onClick={() => handlePromote(false)}>
                      {activePromoted ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          소재함 담김
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          소재함에 담기
                        </>
                      )}
                    </Button>
                    <Button variant="adoptActive" size="sm" className="h-11 lg:h-8" disabled={promoteBusy} onClick={() => handlePromote(true)}>
                      <Star className="h-3.5 w-3.5" />
                      오늘의 픽 (채택)
                    </Button>
                  </div>

                  <Button variant="default" size="sm" className="h-11 w-full lg:h-8" asChild>
                    <a href={reelRoomUrl} target="_blank" rel="noopener noreferrer">
                      <Clapperboard className="h-3.5 w-3.5" />
                      릴룸에서 대본 · 영상 제작 열기
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </>
            );

  const targetPicker = (
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200/90 bg-zinc-100/80 p-0.5 text-xs">
              {(
                [
                  { id: "both", label: "IG + YouTube" },
                  { id: "ig", label: "Instagram만" },
                  { id: "yt", label: "YouTube만" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTarget(opt.id)}
                  className={cn(
                    "h-9 rounded-md px-2.5 font-medium transition lg:h-auto lg:py-1",
                    target === opt.id
                      ? "bg-white text-zinc-950 shadow-sm"
                      : "text-zinc-500 hover:text-zinc-900"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
  );
  const quotaAndLinks = (
    <>
            {quota && (
              <div
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/90 px-2.5 py-1 text-[11px] text-zinc-600 tabular-nums"
                title={`월간 사이클 종료: ${quota.cycle_end || "-"} · IG 30건 기준 약 ${quota.est_runs_30}회 잔여`}
              >
                <Gauge className="h-3.5 w-3.5 text-zinc-400" />
                <span>
                  Apify <strong className="text-zinc-900">${quota.used_usd.toFixed(2)}</strong> / $
                  {quota.limit_usd.toFixed(0)}
                </span>
                <div className="h-1.5 w-12 overflow-hidden rounded-full bg-zinc-200">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      quota.pct >= 80 ? "bg-rose-500" : quota.pct >= 50 ? "bg-amber-500" : "bg-emerald-500"
                    )}
                    style={{ width: `${Math.max(4, quota.pct)}%` }}
                  />
                </div>
                <span className="text-zinc-400">
                  잔여 ${quota.remaining_usd.toFixed(2)} (~{quota.est_runs_30}회)
                </span>
              </div>
            )}
            {criteriaPageUrl && (
              <Button variant="outline" size="xs" asChild>
                <a href={criteriaPageUrl} target="_blank" rel="noopener noreferrer">
                  판별 기준 ↗
                </a>
              </Button>
            )}
            <Button variant="outline" size="xs" asChild>
              <a href={reelRoomUrl} target="_blank" rel="noopener noreferrer">
                <Clapperboard className="h-3.5 w-3.5" />
                릴룸 ↗
              </a>
            </Button>
    </>
  );
  const audienceField = (
          <input
            type="text"
            value={audienceInput}
            onChange={(e) => setAudienceInput(e.target.value)}
            placeholder="대상 시청자 (Clef 판정 기준)"
            className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-700 placeholder:text-zinc-500 focus:border-zinc-900 focus:outline-none lg:h-10"
          />
  );
  const limitSelects = (
    <>
            {(target === "both" || target === "ig") && (
              <Select
                label="IG 수집 개수"
                value={String(igLimit)}
                options={[
                  { value: "30", label: "IG 30건 (~$0.07)" },
                  { value: "50", label: "IG 50건 (~$0.12)" },
                  { value: "100", label: "IG 100건 (~$0.23)" },
                ]}
                onValueChange={(v) => setIgLimit(Number(v) as 30 | 50 | 100)}
                className="lg:h-10"
              />
            )}
            {(target === "both" || target === "yt") && (
              <Select
                label="YT 수집 개수"
                value={String(ytLimit)}
                options={[
                  { value: "100", label: "YT 100건" },
                  { value: "50", label: "YT 50건" },
                ]}
                onValueChange={(v) => setYtLimit(Number(v) as 50 | 100)}
                className="lg:h-10"
              />
            )}
    </>
  );

  return (
    <div className="mx-auto max-w-[1460px] space-y-3 px-3 pb-3 sm:px-6 lg:space-y-5 lg:px-8 lg:py-5">
      {/* 검색 조작부. 모바일은 앱 메뉴에 붙은 회색 띠, PC는 회색 패널 */}
      <div
        className={cn(
          "relative -mx-3 border-b border-zinc-300 bg-zinc-200/70 px-3 pt-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-2xl lg:border lg:bg-zinc-200/50 lg:p-5",
          !isDesktop && optionsOpen && "z-[25] bg-zinc-200"
        )}
      >
        {isDesktop && (
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-zinc-950">통합 소재 탐색</span>
              {targetPicker}
            </div>
            <div className="flex flex-wrap items-center gap-2">{quotaAndLinks}</div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            setOptionsOpen(false);
            handleUnifiedSearch(e);
          }}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)_auto_auto]"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="키워드, #해시태그 또는 @인스타계정 (예: 미니멀라이프, AI 에이전트)"
              className="h-11 w-full rounded-xl border border-zinc-200 bg-white lg:h-10 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900 focus:outline-none"
            />
          </div>
          {isDesktop && audienceField}
          {isDesktop && <div className="flex items-center gap-1.5">{limitSelects}</div>}
          <Button type="submit" size="sm" className="h-11 px-4 lg:h-10" disabled={anySearching || !queryInput.trim()}>
            {anySearching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {igPollLabel || "수집·Clef 분류 중..."}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                탐색 시작
              </>
            )}
          </Button>

          {/* 모바일: 옵션을 접어도 유료 수집량은 보이게 둔다 */}
          {!isDesktop && (
            <button
              type="button"
              aria-expanded={optionsOpen}
              aria-controls="explore-options"
              onClick={() => setOptionsOpen((v) => !v)}
              className="col-span-2 flex h-11 w-full items-center gap-1.5 text-left text-xs text-zinc-700"
            >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            탐색 옵션
            {target !== "yt" && ` · IG ${igLimit}건 (~$${{ 30: "0.07", 50: "0.12", 100: "0.23" }[igLimit]})`}
            {target !== "ig" && ` · YT ${ytLimit}건`}
          </span>
          {optionsOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
            </button>
          )}

          {!isDesktop && optionsOpen && (
            <div
              id="explore-options"
              role="group"
              aria-label="탐색 옵션"
              className="absolute inset-x-0 top-full max-h-[calc(100vh-15rem)] space-y-4 overflow-y-auto overscroll-contain rounded-b-2xl bg-white p-4 shadow-[0_24px_40px_-16px_rgba(0,0,0,0.35)]"
            >
              <div>
                <p className="mb-1.5 text-xs font-medium text-zinc-600">찾을 곳</p>
                {targetPicker}
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-zinc-600">수집 개수</p>
                <div className="flex flex-wrap items-center gap-1.5">{limitSelects}</div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-zinc-600">대상 시청자</p>
                {audienceField}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-3">{quotaAndLinks}</div>
            </div>
          )}
        </form>
      </div>

      {/* 옵션이 열려 있을 때 바깥을 누르면 닫는다. 본문은 밀리지 않고 가려진다. */}
      {!isDesktop && optionsOpen && (
        <div aria-hidden="true" onClick={() => setOptionsOpen(false)} className="fixed inset-0 z-[24] !mt-0 bg-zinc-950/30" />
      )}

      {/* 결과 필터 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="no-scrollbar -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:w-auto lg:flex-wrap lg:overflow-visible lg:px-0">
            {(
              [
                { id: "all", label: "전체", count: totalCombined },
                { id: "high", label: "적합 높음", count: totalHigh },
                { id: "medium", label: "보통", count: totalMedium },
                { id: "low", label: "낮음", count: totalLow },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFitFilter(opt.id)}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs lg:h-auto lg:px-2.5 lg:py-1 font-medium transition",
                  fitFilter === opt.id
                    ? "border-zinc-900 bg-white font-semibold text-zinc-950 ring-1 ring-inset ring-zinc-900"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                )}
              >
                <span>{opt.label}</span>
                <span className="tabular-nums opacity-75">{opt.count}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShortFormOnly((v) => !v)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3 text-xs lg:h-auto lg:px-2.5 lg:py-1 font-medium transition",
                shortFormOnly
                  ? "border-rose-600 bg-rose-50 text-rose-700"
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
              )}
            >
              릴스·쇼츠만
            </button>

            <button
              type="button"
              onClick={() => setOutlierOnly((v) => !v)}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs lg:h-auto lg:px-2.5 lg:py-1 font-medium transition",
                outlierOnly
                  ? "border-amber-600 bg-amber-50 text-amber-800"
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
              )}
            >
              <Flame className="h-3 w-3" />
              3x+ 아웃라이어
            </button>

            <span className="mx-1 hidden h-3.5 w-px bg-zinc-200 sm:inline-block" />
            {PRESET_QUERIES.map((pq) => (
              <button
                key={pq}
                type="button"
                disabled={anySearching}
                onClick={() => setQueryInput(pq)}
                className="hidden rounded-full border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-500 transition hover:border-zinc-400 hover:bg-white hover:text-zinc-900 xl:inline-flex"
              >
                {pq}
              </button>
            ))}
          </div>

          <div className="grid w-full grid-cols-2 items-center gap-2 lg:flex lg:w-auto">
            <Select
                label="탐색 정렬"
                value={sortBy}
                options={[
                { value: "default", label: "Clef · 취향순" },
                { value: "outlier", label: "구독·팔로워 배수순" },
                { value: "views", label: "조회 · 재생순" },
              ]}
                onValueChange={(v) => setSortBy(v as "default" | "outlier" | "views")}
                className=""
              />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="결과 내 검색..."
              className="h-10 w-full min-w-0 rounded-lg lg:h-8 lg:w-40 border border-zinc-200 bg-white px-2.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
          </div>
        </div>

      {/* ONE 2-Column Workspace: Left (IG List + YT List) | Right (ONE Shared Sticky Video Inspector) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_450px]">
          <div className="h-[520px] animate-pulse rounded-2xl border border-zinc-200/80 bg-white" />
          <div className="hidden h-[520px] lg:block animate-pulse rounded-2xl border border-zinc-200/80 bg-white" />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_450px]">
          {/* LEFT COLUMN: Stacked Lists Only (Top IG, Bottom YouTube) */}
          <div className="min-w-0 space-y-3 lg:space-y-6">
            {/* 모바일: 두 목록을 이어 붙이지 않고 한 번에 하나만 보여 준다 */}
            <div
              role="group"
              aria-label="플랫폼 선택"
              className="sticky top-14 z-20 -mx-3 grid grid-cols-2 border-b border-zinc-300 bg-background px-3 sm:-mx-6 sm:px-6 lg:hidden"
            >
              {(
                [
                  { id: "ig", label: "Instagram", count: filteredIg.length, busy: igSearching },
                  { id: "yt", label: "YouTube", count: filteredYt.length, busy: ytSearching },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={mobileSource === opt.id}
                  onClick={() => setMobileSource(opt.id)}
                  className={cn(
                    "-mb-px inline-flex h-11 items-center justify-center gap-1.5 border-b-2 text-sm transition-colors",
                    mobileSource === opt.id
                      ? "border-zinc-900 font-semibold text-zinc-950"
                      : "border-transparent font-medium text-zinc-600"
                  )}
                >
                  {opt.busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {opt.label}
                  <span className="text-xs tabular-nums opacity-75">{opt.count}</span>
                </button>
              ))}
            </div>

            {/* List 1: Instagram Reels */}
            <section className={cn("space-y-3 lg:!mt-0", mobileSource !== "ig" && "max-lg:hidden")}>
              <div className="flex flex-wrap items-center justify-between gap-2 lg:rounded-xl lg:border lg:border-zinc-200/80 lg:bg-white lg:px-4 lg:py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-5 items-center gap-1 rounded-md bg-rose-50 px-2 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200/80">
                    <Film className="h-3 w-3" />
                    Instagram
                  </span>
                  <span className="text-xs font-semibold text-zinc-900">
                    {igBoard?.query || "탐색 결과 없음"}
                  </span>
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    {filteredIg.length} / {igCounts.total}건 (릴스 {igCounts.reels || 0})
                  </span>
                </div>

                <div className="no-scrollbar -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:w-auto lg:flex-wrap lg:overflow-visible lg:px-0">
                  {igRecent.slice(0, 5).map((b) => {
                    const activeBid = igBoard?.board_id || igBoard?.day;
                    return (
                      <button
                        key={b.board_id}
                        type="button"
                        onClick={() => loadIgBoard(b.board_id, true)}
                        className={cn(
                          "h-9 shrink-0 rounded-full border px-3 text-xs font-medium transition tabular-nums lg:h-auto lg:px-2 lg:py-0.5 lg:text-[10.5px]",
                          activeBid === b.board_id
                            ? "border-zinc-300 bg-zinc-200 font-semibold text-zinc-950"
                            : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-400"
                        )}
                      >
                        {b.day.slice(5)} · {b.query} ({b.high_count}/{b.count})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setIgCollapsed((v) => !v)}
                    className="hidden items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 lg:inline-flex hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    {igCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {!(isDesktop && igCollapsed) &&
                (filteredIg.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300/80 bg-white/70 px-4 py-8 text-center text-xs text-zinc-500">
                    표시할 Instagram 항목이 없습니다. 위 검색창에서 <strong>#해시태그</strong>나 <strong>@계정</strong>을 탐색해 보세요.
                  </div>
                ) : (
                  <div className="thin-scroll lg:max-h-[640px] lg:overflow-y-auto lg:pr-1">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:gap-3">
                      {(isDesktop ? filteredIg : filteredIg.slice(0, mobileLimit)).map((it) => {
                        const isSelected = selection?.kind === "ig" && selection.id === it.shortcode;
                        const isTodayPick = igBoard?.selected === it.shortcode;
                        const fitInfo = it.triage ? FIT_BADGE[it.triage.fit] : null;
                        const thumbFailed = brokenThumbs.has(it.shortcode) || !it.thumbnail;
                        return (
                          <button
                            key={it.shortcode}
                            type="button"
                            data-card={`ig-${it.shortcode}`}
                            onClick={() => openDetail({ kind: "ig", id: it.shortcode })}
                            className={cn(
                              "group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all",
                              isSelected
                                ? "border-rose-700 ring-2 ring-rose-700/15 shadow-sm"
                                : "border-zinc-200/80 hover:border-zinc-300 hover:shadow-sm"
                            )}
                          >
                            <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-950">
                              {thumbFailed ? (
                                <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-zinc-900 via-zinc-800 to-rose-950 p-3 text-white">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                                    {it.is_reel ? "Instagram Reel" : "Instagram Post"}
                                  </span>
                                  <p className="text-xs leading-snug text-zinc-100 line-clamp-5">{it.title}</p>
                                </div>
                              ) : (
                                <img
                                  src={it.thumbnail}
                                  alt={it.title}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={() => setBrokenThumbs((prev) => new Set(prev).add(it.shortcode))}
                                  className="h-full w-full object-contain transition duration-200 group-hover:scale-[1.02]"
                                />
                              )}
                              <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                                {fitInfo && (
                                  <span
                                    className={cn(
                                      "rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold backdrop-blur-sm",
                                      fitInfo.cls
                                    )}
                                  >
                                    {fitInfo.label}
                                  </span>
                                )}
                                {(it.outlier_ratio || 0) >= 3 && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                                    <Flame className="h-2.5 w-2.5" />
                                    {fmtRatio(it.outlier_ratio)}
                                  </span>
                                )}
                                {isTodayPick && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-zinc-950/90 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                    <Star className="h-2.5 w-2.5 fill-current" />
                                    픽
                                  </span>
                                )}
                                {!isTodayPick && it.promoted_id && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-zinc-900/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                                    <Check className="h-2.5 w-2.5" />
                                    담김
                                  </span>
                                )}
                              </div>
                              <div className="absolute bottom-2 right-2 flex items-center gap-1">
                                {it.is_reel && (
                                  <span className="rounded bg-rose-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                    Reel
                                  </span>
                                )}
                                {it.duration && (
                                  <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                                    {it.duration}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
                              <div>
                                <h3 className="text-[12.5px] font-semibold leading-snug text-zinc-900 line-clamp-2 break-keep">
                                  {it.title}
                                </h3>
                                {it.triage?.reason && (
                                  <p className="mt-1 text-[11px] leading-snug text-zinc-500 line-clamp-1">
                                    {it.triage.reason}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                                <span className="truncate max-w-[46%]">{it.author}</span>
                                <span className="truncate">
                                  {it.views ? `재생 ${fmtNum(it.views)}` : `좋아요 ${fmtNum(it.likes)}`}
                                  {it.outlier_ratio != null
                                    ? ` · ${fmtRatio(it.outlier_ratio)}`
                                    : it.engagement_ratio != null
                                    ? ` · ER ${it.engagement_ratio}%`
                                    : ""}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </section>

            {/* List 2: YouTube */}
            <section className={cn("space-y-3", mobileSource !== "yt" && "max-lg:hidden")}>
              <div className="flex flex-wrap items-center justify-between gap-2 lg:rounded-xl lg:border lg:border-zinc-200/80 lg:bg-white lg:px-4 lg:py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-5 items-center gap-1 rounded-md bg-red-50 px-2 text-[11px] font-semibold text-red-700 ring-1 ring-inset ring-red-200/80">
                    <Play className="h-3 w-3 fill-current" />
                    YouTube
                  </span>
                  <span className="text-xs font-semibold text-zinc-900">
                    {ytBoard?.query || "탐색 결과 없음"}
                  </span>
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    {filteredYt.length} / {ytCounts.total}건
                  </span>
                </div>

                <div className="no-scrollbar -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:w-auto lg:flex-wrap lg:overflow-visible lg:px-0">
                  {ytRecent.slice(0, 6).map((d) => {
                    const bid = d.board_id || d.day;
                    const activeBid = ytBoard?.board_id || ytBoard?.day;
                    return (
                      <button
                        key={bid}
                        type="button"
                        onClick={() => loadYtBoard(bid, true)}
                        className={cn(
                          "h-9 shrink-0 rounded-full border px-3 text-xs font-medium transition tabular-nums lg:h-auto lg:px-2 lg:py-0.5 lg:text-[10.5px]",
                          activeBid === bid
                            ? "border-zinc-300 bg-zinc-200 font-semibold text-zinc-950"
                            : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-400"
                        )}
                      >
                        {d.day.slice(5)} · {d.query} ({d.high_count}/{d.count})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setYtCollapsed((v) => !v)}
                    className="hidden items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 lg:inline-flex hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    {ytCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {!(isDesktop && ytCollapsed) &&
                (filteredYt.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300/80 bg-white/70 px-4 py-8 text-center text-xs text-zinc-500">
                    표시할 YouTube 영상이 없습니다. 위 검색창에서 키워드를 입력해 탐색해 보세요.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2 lg:gap-3 xl:grid-cols-3">
                    {(isDesktop ? filteredYt : filteredYt.slice(0, mobileLimit)).map((video) => {
                      const isSelected = selection?.kind === "yt" && selection.id === video.video_id;
                      const isTodayPick = ytBoard?.selected === video.video_id;
                      const fitInfo = video.triage ? FIT_BADGE[video.triage.fit] : null;
                      return (
                        <button
                          key={video.video_id}
                          type="button"
                          data-card={`yt-${video.video_id}`}
                          onClick={() => openDetail({ kind: "yt", id: video.video_id })}
                          className={cn(
                            "group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all",
                            isSelected
                              ? "border-zinc-950 ring-2 ring-zinc-950/15 shadow-sm"
                              : "border-zinc-200/80 hover:border-zinc-300 hover:shadow-sm"
                          )}
                        >
                          <div className="relative aspect-video w-full overflow-hidden bg-zinc-900">
                            <img
                              src={video.thumbnail}
                              alt={video.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                            />
                            <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                              {fitInfo && (
                                <span
                                  className={cn(
                                    "rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold backdrop-blur-sm",
                                    fitInfo.cls
                                  )}
                                >
                                  {fitInfo.label}
                                </span>
                              )}
                              {(video.outlier_ratio || 0) >= 3 && (
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                                  <Flame className="h-2.5 w-2.5" />
                                  {fmtRatio(video.outlier_ratio)}
                                </span>
                              )}
                              {video.lifted && (
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600/95 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  <TrendingUp className="h-2.5 w-2.5" />
                                  취향↑
                                </span>
                              )}
                              {isTodayPick && (
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-zinc-950/90 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  픽
                                </span>
                              )}
                              {!isTodayPick && video.promoted_id && (
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-zinc-900/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                                  <Check className="h-2.5 w-2.5" />
                                  담김
                                </span>
                              )}
                            </div>
                            <div className="absolute bottom-2 right-2 flex items-center gap-1">
                              {video.is_short && (
                                <span className="rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  Shorts
                                </span>
                              )}
                              {video.duration && (
                                <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                                  {video.duration}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
                            <div>
                              <h3 className="text-[12.5px] font-semibold leading-snug text-zinc-900 line-clamp-2 break-keep">
                                {video.title}
                              </h3>
                              {video.triage?.reason && (
                                <p className="mt-1 text-[11px] leading-snug text-zinc-500 line-clamp-1">
                                  {video.triage.reason}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                              <span className="truncate max-w-[44%]">{video.channel}</span>
                              <span className="truncate">
                                조회 {fmtNum(video.views)}
                                {video.subscribers ? ` · 구독 ${fmtNum(video.subscribers)}` : ""}
                                {video.outlier_ratio != null ? ` (${fmtRatio(video.outlier_ratio)})` : ""}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
            </section>

            {!isDesktop && (mobileSource === "ig" ? filteredIg : filteredYt).length > mobileLimit && (
              <Button
                variant="outline"
                className="h-12 w-full"
                onClick={() => setMobileLimit((n) => n + MOBILE_PAGE_SIZE)}
              >
                더 보기 ({(mobileSource === "ig" ? filteredIg : filteredYt).length - mobileLimit}건 남음)
              </Button>
            )}
          </div>

          {/* RIGHT COLUMN: ONE Fixed-Height Full-Viewport Sticky Inspector (Player takes full flexible height!) */}
          {isDesktop && (
            <div className="sticky top-[4.25rem] flex h-[calc(100vh-4.8rem)] min-h-[640px] flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-3.5 shadow-[0_6px_24px_-12px_rgba(0,0,0,0.08)]">
              {inspector}
            </div>
          )}
        </div>
      )}

      {/* 모바일 상세: 영상 + 근거 + 저장을 한 창에서 */}
      <Dialog
        open={!isDesktop && detailOpen && Boolean(activeIg || activeYt)}
        onOpenChange={(o) => !o && setDetailOpen(false)}
      >
        <DialogContent
          className={MOBILE_SHEET}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.focus();
          }}
          onCloseAutoFocus={(e) => {
            // 마지막으로 본 카드로 돌아간다
            e.preventDefault();
            if (!selection) return;
            const card = document.querySelector<HTMLElement>(
              `[data-card="${selection.kind}-${CSS.escape(selection.id)}"]`
            );
            card?.focus({ preventScroll: true });
            card?.scrollIntoView({ block: "nearest" });
          }}
        >
          <div className="flex h-14 shrink-0 items-center gap-1 border-b border-zinc-100 pl-4 pr-14">
            <DialogTitle className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900">
              {activeIg ? activeIg.author : activeYt?.channel}
            </DialogTitle>
            {navIndex >= 0 && (
              <>
                <button
                  type="button"
                  aria-label="이전 소재"
                  disabled={navIndex === 0}
                  onClick={() => moveDetail(-1)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-700 disabled:opacity-30"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {navIndex + 1}/{navIds.length}
                </span>
                <button
                  type="button"
                  aria-label="다음 소재"
                  disabled={navIndex >= navIds.length - 1}
                  onClick={() => moveDetail(1)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-700 disabled:opacity-30"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {inspector}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
