import * as React from "react";
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Film,
  Flame,
  Loader2,
  Play,
  Search,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import { IgReelsSection } from "@/components/IgReelsSection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ClefVerdict, YouTubeBoard, YouTubeCandidate, YouTubeDaySummary } from "@/types";

interface YouTubeExploreProps {
  ownerPin: string;
  pinVerified: boolean;
  onRequirePin: () => void;
  onPromoted: () => void;
  showToast: (msg: string) => void;
  criteriaPageUrl?: string;
}

const PRESET_QUERIES = [
  "미니멀라이프 루틴",
  "클로드 코드 워크플로우",
  "AI 에이전트 자동화",
  "1인 개발 수익화",
  "쇼츠 릴스 후킹",
];

function formatViews(n: number): string {
  if (!n) return "0";
  if (n >= 10000) return `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}천`;
  return String(n);
}

function formatRatio(r?: number | null): string {
  if (r == null || Number.isNaN(r)) return "";
  return r >= 10 ? `${Math.round(r)}x` : `${r.toFixed(1)}x`;
}

const FIT_BADGE: Record<string, { label: string; cls: string }> = {
  high: { label: "높음", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  medium: { label: "보통", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  low: { label: "낮음", cls: "border-zinc-200 bg-zinc-100 text-zinc-500" },
};

export function YouTubeExplore({
  ownerPin,
  pinVerified,
  onRequirePin,
  onPromoted,
  showToast,
  criteriaPageUrl,
}: YouTubeExploreProps) {
  const [board, setBoard] = React.useState<YouTubeBoard | null>(null);
  const [recentDays, setRecentDays] = React.useState<YouTubeDaySummary[]>([]);
  const [reelRoomUrl, setReelRoomUrl] = React.useState("https://reel.oracle.shdkej.com/");
  const [loading, setLoading] = React.useState(true);
  const [searching, setSearching] = React.useState(false);
  const [ytCollapsed, setYtCollapsed] = React.useState(false);

  // Search form
  const [queryInput, setQueryInput] = React.useState("");
  const [audienceInput, setAudienceInput] = React.useState(
    "미니멀라이프·AI·비즈니스 관심 한국 1인 크리에이터·직장인"
  );
  const [maxResults, setMaxResults] = React.useState<50 | 100>(100);

  // Board local filters
  const [fitFilter, setFitFilter] = React.useState<"all" | "high" | "medium" | "low">("all");
  const [shortsOnly, setShortsOnly] = React.useState(false);
  const [outlierOnly, setOutlierOnly] = React.useState(false);
  const [liftedOnly, setLiftedOnly] = React.useState(false);
  const [ytSort, setYtSort] = React.useState<"default" | "outlier" | "views">("default");
  const [localSearch, setLocalSearch] = React.useState("");

  // Inspector state
  const [activeId, setActiveId] = React.useState<string>("");
  const [scriptDraft, setScriptDraft] = React.useState("");
  const [reviewBusy, setReviewBusy] = React.useState(false);
  const [promoteBusyId, setPromoteBusyId] = React.useState("");

  const loadBoard = React.useCallback(async (boardId?: string) => {
    setLoading(true);
    try {
      const qs = boardId ? `?id=${encodeURIComponent(boardId)}` : "";
      const res = await fetch(`/api/yt/board${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBoard(data.board || null);
      setRecentDays(data.recent_boards || data.recent_days || []);
      if (data.reel_room_url) setReelRoomUrl(data.reel_room_url);
      if (data.board?.query) setQueryInput(data.board.query);
      if (data.board?.audience) setAudienceInput(data.board.audience);
      const firstId = data.board?.selected || data.board?.items?.[0]?.video_id || "";
      setActiveId(firstId);
    } catch {
      setBoard(null);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const activeVideo = React.useMemo(
    () => board?.items.find((x) => x.video_id === activeId) || board?.items[0] || null,
    [board, activeId]
  );

  React.useEffect(() => {
    setScriptDraft(activeVideo?.draft_script || "");
  }, [activeVideo?.video_id, activeVideo?.draft_script]);

  const outlierCount = React.useMemo(
    () => (board?.items || []).filter((x) => (x.outlier_ratio || 0) >= 3).length,
    [board]
  );

  const filteredItems = React.useMemo(() => {
    const items = board?.items || [];
    const q = localSearch.trim().toLowerCase();
    const list = items.filter((it) => {
      if (fitFilter !== "all" && it.triage?.fit !== fitFilter) return false;
      if (shortsOnly && !it.is_short) return false;
      if (outlierOnly && (it.outlier_ratio || 0) < 3) return false;
      if (liftedOnly && !it.lifted) return false;
      if (q) {
        const hay = `${it.title} ${it.channel} ${it.description} ${it.triage?.reason || ""}`.toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });
    if (ytSort === "outlier") {
      return [...list].sort((a, b) => (b.outlier_ratio || -1) - (a.outlier_ratio || -1) || b.views - a.views);
    }
    if (ytSort === "views") {
      return [...list].sort((a, b) => b.views - a.views);
    }
    return list;
  }, [board, fitFilter, shortsOnly, outlierOnly, liftedOnly, ytSort, localSearch]);

  const handleSearch = async (e?: React.FormEvent, overrideQuery?: string) => {
    e?.preventDefault();
    const q = (overrideQuery ?? queryInput).trim();
    if (!q) return;
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      showToast("YouTube 100 탐색을 실행하려면 오너 PIN을 입력해 주세요.");
      return;
    }
    setQueryInput(q);
    setSearching(true);
    try {
      const res = await fetch("/api/yt/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Owner-Pin": ownerPin,
        },
        body: JSON.stringify({
          query: q,
          audience: audienceInput.trim(),
          max_results: maxResults,
          days_back: 90,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setBoard(data.board);
      setRecentDays(data.recent_boards || data.recent_days || []);
      setFitFilter("all");
      setActiveId(data.board?.items?.[0]?.video_id || "");
      showToast(
        `YouTube ${data.board.counts.total}건 수집 · Clef 높음 ${data.board.counts.high}건 (S3 보드 저장)`
      );
    } catch (err) {
      showToast(`탐색 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setSearching(false);
    }
  };

  const handleDeepReview = async (video: YouTubeCandidate) => {
    if (!board) return;
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      return;
    }
    setReviewBusy(true);
    try {
      const res = await fetch("/api/yt/review", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Owner-Pin": ownerPin,
        },
        body: JSON.stringify({
          board_id: board.board_id || board.day,
          day: board.day,
          video_id: video.video_id,
          script: scriptDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const review: ClefVerdict = data.review;
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((x) =>
                x.video_id === video.video_id
                  ? { ...x, review, draft_script: scriptDraft.trim() || x.draft_script }
                  : x
              ),
            }
          : prev
      );
      showToast("Clef 심층 검토 완료 (클릭 이유 · 이탈 요인 · 근거 1줄)");
    } catch (err) {
      showToast(`심층 검토 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setReviewBusy(false);
    }
  };

  const handlePromote = async (video: YouTubeCandidate, pickToday: boolean) => {
    if (!board) return;
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      showToast("소재함 저장을 위해 오너 PIN을 입력해 주세요.");
      return;
    }
    setPromoteBusyId(video.video_id);
    try {
      const res = await fetch("/api/yt/promote", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Owner-Pin": ownerPin,
        },
        body: JSON.stringify({
          board_id: board.board_id || board.day,
          day: board.day,
          video_id: video.video_id,
          pick_today: pickToday,
          triage_status: pickToday ? "채택" : "미판별",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              selected: pickToday ? video.video_id : prev.selected,
              items: prev.items.map((x) =>
                x.video_id === video.video_id ? { ...x, promoted_id: data.item?.id || "saved" } : x
              ),
            }
          : prev
      );
      onPromoted();
      showToast(
        pickToday
          ? "오늘의 픽 선정 + Notion 소재함(채택) 저장 완료"
          : "Notion 소재함에 저장 완료"
      );
    } catch (err) {
      showToast(`저장 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setPromoteBusyId("");
    }
  };

  const counts = board?.counts || { total: 0, high: 0, medium: 0, low: 0 };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
      {/* Quick Section Anchor Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <a
            href="#section-ig"
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/80 bg-rose-50/80 px-3 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
          >
            <Film className="h-3.5 w-3.5" />
            Instagram 릴스
          </a>
          <a
            href="#section-yt"
            className="inline-flex items-center gap-1.5 rounded-full border border-red-200/80 bg-red-50/80 px-3 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100"
          >
            <Play className="h-3 w-3 fill-current" />
            YouTube ({counts.total})
          </a>
        </div>
        <span className="text-xs text-zinc-400">
          탐색 결과는 S3 보드에만 저장 · 고른 항목만 Notion 소재함으로 승격
        </span>
      </div>

      {/* Top Section: Instagram Reels Exploration + Live Apify Quota */}
      <IgReelsSection
        ownerPin={ownerPin}
        pinVerified={pinVerified}
        onRequirePin={onRequirePin}
        onPromoted={onPromoted}
        showToast={showToast}
        criteriaPageUrl={criteriaPageUrl}
        reelRoomUrl={reelRoomUrl}
      />

      {/* Bottom Section: YouTube 100 Exploration */}
      <section id="section-yt" className="space-y-4">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 items-center gap-1 rounded-md bg-red-50 px-2 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-200/70">
                  <Play className="h-3 w-3 fill-current" />
                  YouTube 100 탐색
                </span>
                <span className="text-xs text-zinc-400">
                  최근 90일 인기 영상 · 구독자 대비 배수 ({counts.total}건)
                </span>
              </div>
              {!ytCollapsed && (
                <p className="mt-1.5 text-xs text-zinc-500">
                  최근 90일 인기 영상을 최대 100건 수집해 25건씩 병렬 Clef 분류합니다. 채택 이력과 비슷한 후보를 같은 적합도 내에서 자동 부스팅합니다.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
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
                  릴룸 열기 ↗
                </a>
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setYtCollapsed((v) => !v)}
                className="text-zinc-500"
              >
                {ytCollapsed ? (
                  <>
                    펼치기 <ChevronDown className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    접기 <ChevronUp className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            </div>
          </div>

          {!ytCollapsed && (
            <>
              <form onSubmit={handleSearch} className="mt-4 grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="YouTube 검색 키워드 (예: 미니멀라이프 루틴, AI 에이전트)"
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={audienceInput}
            onChange={(e) => setAudienceInput(e.target.value)}
            placeholder="대상 시청자 (Clef 판정 대상)"
            className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 text-xs text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
          />
          <select
            aria-label="수집 개수"
            value={maxResults}
            onChange={(e) => setMaxResults(Number(e.target.value) as 50 | 100)}
            className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-zinc-900 focus:outline-none"
          >
            <option value={100}>최대 100건 (25×4)</option>
            <option value={50}>최대 50건 (25×2)</option>
          </select>
          <Button type="submit" size="sm" className="h-10 px-4" disabled={searching || !queryInput.trim()}>
            {searching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                수집·Clef 분류 중...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {maxResults}건 탐색 시작
              </>
            )}
          </Button>
        </form>

        {/* Quick presets & recent boards */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-400">추천 키워드</span>
            {PRESET_QUERIES.map((pq) => (
              <button
                key={pq}
                type="button"
                disabled={searching}
                onClick={() => setQueryInput(pq)}
                className="rounded-full border border-zinc-200/80 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white hover:text-zinc-950"
              >
                {pq}
              </button>
            ))}
          </div>

          {recentDays.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-400">저장된 보드 ({recentDays.length})</span>
              {recentDays.slice(0, 10).map((d) => {
                const bid = d.board_id || d.day;
                const activeBid = board?.board_id || board?.day;
                return (
                  <button
                    key={bid}
                    type="button"
                    onClick={() => loadBoard(bid)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition tabular-nums",
                      activeBid === bid
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400"
                    )}
                  >
                    {d.day.slice(5)} · {d.query} ({d.high_count}/{d.count})
                  </button>
                );
              })}
            </div>
          )}
        </div>
            </>
          )}
        </div>

      {/* KPI + Filter Strip */}
      {!ytCollapsed && board && counts.total > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "전체", count: counts.total },
                { id: "high", label: "적합 높음", count: counts.high },
                { id: "medium", label: "보통", count: counts.medium },
                { id: "low", label: "낮음", count: counts.low },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFitFilter(opt.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
                  fitFilter === opt.id
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                )}
              >
                <span>{opt.label}</span>
                <span className="tabular-nums opacity-75">{opt.count}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShortsOnly((v) => !v)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                shortsOnly
                  ? "border-red-600 bg-red-50 text-red-700"
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
              )}
            >
              쇼츠만 (≤65초)
            </button>

            {outlierCount > 0 && (
              <button
                type="button"
                onClick={() => setOutlierOnly((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition",
                  outlierOnly
                    ? "border-amber-600 bg-amber-50 text-amber-800"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                )}
              >
                <Flame className="h-3 w-3" />
                3x+ 아웃라이어 ({outlierCount})
              </button>
            )}

            {(board.lifted_count || 0) > 0 && (
              <button
                type="button"
                onClick={() => setLiftedOnly((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition",
                  liftedOnly
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                )}
              >
                <TrendingUp className="h-3 w-3" />
                취향 부스팅 ({board.lifted_count})
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="유튜브 정렬 기준"
              value={ytSort}
              onChange={(e) => setYtSort(e.target.value as "default" | "outlier" | "views")}
              className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 focus:border-zinc-900 focus:outline-none"
            >
              <option value="default">Clef · 취향순</option>
              <option value="outlier">구독대비 배수순 (Outlier)</option>
              <option value="views">조회수순</option>
            </select>
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="결과 내 검색..."
              className="h-8 w-44 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Main 2-column Split: Left Grid + Right Sticky Inspector */}
      {!ytCollapsed && (loading ? (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
          <div className="h-[460px] animate-pulse rounded-2xl border border-zinc-200/80 bg-white" />
          <div className="h-[460px] animate-pulse rounded-2xl border border-zinc-200/80 bg-white" />
        </div>
      ) : !board || counts.total === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-zinc-300/80 bg-white/80 px-6 py-20 text-center">
          <p className="text-base font-semibold text-zinc-900">아직 탐색한 YouTube 보드가 없습니다.</p>
          <p className="mt-1.5 text-xs text-zinc-500">
            위에서 키워드를 입력하고 <strong>100건 탐색 시작</strong>을 누르면 최근 90일 인기 영상을 Clef로 자동 분류합니다.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_430px]">
          {/* Left: Candidate Grid */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredItems.map((video) => {
              const isSelected = activeVideo?.video_id === video.video_id;
              const isTodayPick = board.selected === video.video_id;
              const fitInfo = video.triage ? FIT_BADGE[video.triage.fit] : null;
              return (
                <button
                  key={video.video_id}
                  type="button"
                  onClick={() => setActiveId(video.video_id)}
                  className={cn(
                    "group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all",
                    isSelected
                      ? "border-zinc-950 ring-2 ring-zinc-950/10 shadow-sm"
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
                          {formatRatio(video.outlier_ratio)}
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
                          오늘의 픽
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

                  <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                    <div>
                      <h3 className="text-[13px] font-semibold leading-snug text-zinc-900 line-clamp-2 break-keep">
                        {video.title}
                      </h3>
                      {video.triage?.reason && (
                        <p className="mt-1.5 text-[11.5px] leading-snug text-zinc-500 line-clamp-2">
                          {video.triage.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                      <span className="truncate max-w-[44%]">{video.channel}</span>
                      <span className="truncate">
                        조회 {formatViews(video.views)}
                        {video.subscribers ? ` · 구독 ${formatViews(video.subscribers)}` : ""}
                        {video.outlier_ratio != null ? ` (${formatRatio(video.outlier_ratio)})` : ""}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Sticky Inspector (Player + Deep Review + Promote / Reelroom Link) */}
          {activeVideo && (
            <div className="sticky top-[4.5rem] rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-[0_6px_24px_-12px_rgba(0,0,0,0.08)]">
              <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-950">
                <iframe
                  key={activeVideo.video_id}
                  src={`https://www.youtube-nocookie.com/embed/${activeVideo.video_id}?rel=0`}
                  title={activeVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>

              <div className="mt-3.5 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeVideo.triage && (
                    <Badge
                      variant={
                        activeVideo.triage.fit === "high"
                          ? "emerald"
                          : activeVideo.triage.fit === "medium"
                          ? "amber"
                          : "outline"
                      }
                    >
                      <Sparkles className="h-3 w-3" />
                      Clef 적합 {activeVideo.triage.fit_label}
                    </Badge>
                  )}
                  {activeVideo.lifted && (
                    <Badge variant="emerald">
                      <Flame className="h-3 w-3" />
                      내 채택 취향 유사
                    </Badge>
                  )}
                  {board.selected === activeVideo.video_id && (
                    <Badge variant="default">
                      <Star className="h-3 w-3 fill-current" />
                      오늘의 픽
                    </Badge>
                  )}
                  <a
                    href={activeVideo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-0.5 text-xs text-zinc-400 hover:text-zinc-900"
                  >
                    YouTube ↗
                  </a>
                </div>

                <div>
                  <h2 className="text-[15px] font-semibold leading-snug text-zinc-950 break-keep">
                    {activeVideo.title}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                    {activeVideo.channel} · 조회 {formatViews(activeVideo.views)}
                    {activeVideo.subscribers ? ` · 구독 ${formatViews(activeVideo.subscribers)}` : ""}
                    {activeVideo.outlier_ratio != null && (
                      <span
                        className={cn(
                          "ml-1.5 inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold",
                          activeVideo.outlier_ratio >= 3
                            ? "bg-amber-100 text-amber-800"
                            : "bg-zinc-100 text-zinc-700"
                        )}
                      >
                        구독대비 {formatRatio(activeVideo.outlier_ratio)}
                      </span>
                    )}
                    {" · "}좋아요 {formatViews(activeVideo.likes)} · {activeVideo.published_at}
                  </p>
                </div>

                {activeVideo.triage?.reason && (
                  <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2.5 text-xs text-zinc-700">
                    <span className="font-semibold text-zinc-500">1차 Clef 판정 근거: </span>
                    {activeVideo.triage.reason}
                  </div>
                )}

                {/* Stage 2 Deep Review (Click / Risk / Evidence Quote) */}
                <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-white p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-zinc-500">
                      심층 검토 (클릭 이유 · 이탈 요인 · 근거 1줄)
                    </span>
                    <Button
                      variant="clef"
                      size="xs"
                      disabled={reviewBusy}
                      onClick={() => handleDeepReview(activeVideo)}
                    >
                      {reviewBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      {activeVideo.review ? "다시 검토" : "심층 검토"}
                    </Button>
                  </div>

                  <textarea
                    rows={2}
                    value={scriptDraft}
                    onChange={(e) => setScriptDraft(e.target.value)}
                    placeholder="선택: 내 대본 도입부나 자막 30초를 붙여넣고 심층 검토 (비우면 영상 설명으로 검토)"
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
                  />

                  {activeVideo.review && (
                    <div className="space-y-1.5 border-t border-zinc-100 pt-2 text-xs">
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {activeVideo.review.click && (
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 font-medium text-sky-700">
                            클릭: {activeVideo.review.click}
                          </span>
                        )}
                        {activeVideo.review.risk && (
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 font-medium",
                              activeVideo.review.risk_code === "none"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            )}
                          >
                            이탈: {activeVideo.review.risk}
                          </span>
                        )}
                        {activeVideo.review.hook && (
                          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700">
                            훅: {activeVideo.review.hook}
                          </span>
                        )}
                        {activeVideo.review.effort && (
                          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700">
                            제작: {activeVideo.review.effort}
                          </span>
                        )}
                      </div>
                      {activeVideo.review.evidence_quote && (
                        <blockquote className="rounded-lg border-l-2 border-zinc-900 bg-zinc-50 px-2.5 py-1.5 text-[11.5px] text-zinc-700">
                          “{activeVideo.review.evidence_quote}”
                        </blockquote>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions: Save to Notion 소재함 / Pick Today / Open Reel Room */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={promoteBusyId === activeVideo.video_id}
                    onClick={() => handlePromote(activeVideo, false)}
                  >
                    {activeVideo.promoted_id ? (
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
                  <Button
                    variant="adoptActive"
                    size="sm"
                    disabled={promoteBusyId === activeVideo.video_id}
                    onClick={() => handlePromote(activeVideo, true)}
                  >
                    <Star className="h-3.5 w-3.5" />
                    오늘의 픽 (채택)
                  </Button>
                </div>

                <Button variant="default" size="sm" className="w-full" asChild>
                  <a href={reelRoomUrl} target="_blank" rel="noopener noreferrer">
                    <Clapperboard className="h-3.5 w-3.5" />
                    릴룸에서 대본 · 영상 제작 열기
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            </div>
          )}
        </div>
      ))}
      </section>
    </div>
  );
}
