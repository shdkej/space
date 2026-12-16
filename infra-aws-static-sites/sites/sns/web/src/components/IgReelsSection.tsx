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
  Gauge,
  Loader2,
  Search,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ApifyQuota, ClefVerdict, IgBoard, IgBoardSummary, IgCandidate } from "@/types";

interface IgReelsSectionProps {
  ownerPin: string;
  pinVerified: boolean;
  onRequirePin: () => void;
  onPromoted: () => void;
  showToast: (msg: string) => void;
  criteriaPageUrl?: string;
  reelRoomUrl?: string;
}

const IG_PRESETS = [
  "#미니멀라이프",
  "#바이브코딩",
  "#1인창업",
  "@ordinaryn.life",
  "@prompt_what",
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

export function IgReelsSection({
  ownerPin,
  pinVerified,
  onRequirePin,
  onPromoted,
  showToast,
  criteriaPageUrl,
  reelRoomUrl = "https://reel.oracle.shdkej.com/",
}: IgReelsSectionProps) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [board, setBoard] = React.useState<IgBoard | null>(null);
  const [recentBoards, setRecentBoards] = React.useState<IgBoardSummary[]>([]);
  const [quota, setQuota] = React.useState<ApifyQuota | null>(null);
  const [loading, setLoading] = React.useState(true);

  // Search + async poll state
  const [queryInput, setQueryInput] = React.useState("");
  const [audienceInput, setAudienceInput] = React.useState(
    "미니멀라이프·AI·비즈니스 관심 한국 1인 크리에이터·직장인"
  );
  const [maxResults, setMaxResults] = React.useState<30 | 50 | 100>(30);
  const [searching, setSearching] = React.useState(false);
  const [pollStatus, setPollStatus] = React.useState("");

  // Local filters
  const [fitFilter, setFitFilter] = React.useState<"all" | "high" | "medium" | "low">("all");
  const [reelsOnly, setReelsOnly] = React.useState(false);
  const [igSort, setIgSort] = React.useState<"default" | "views" | "outlier">("default");
  const [localSearch, setLocalSearch] = React.useState("");
  const [brokenThumbs, setBrokenThumbs] = React.useState<Set<string>>(new Set());

  // Inspector
  const [activeCode, setActiveCode] = React.useState("");
  const [scriptDraft, setScriptDraft] = React.useState("");
  const [reviewBusy, setReviewBusy] = React.useState(false);
  const [promoteBusyCode, setPromoteBusyCode] = React.useState("");

  const pollTimerRef = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    return () => window.clearTimeout(pollTimerRef.current);
  }, []);

  const loadBoard = React.useCallback(async (boardId?: string) => {
    setLoading(true);
    try {
      const qs = boardId ? `?id=${encodeURIComponent(boardId)}` : "";
      const res = await fetch(`/api/ig/board${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBoard(data.board || null);
      setRecentBoards(data.recent_boards || []);
      if (data.quota) setQuota(data.quota);
      if (data.board?.query) setQueryInput(data.board.query);
      const firstCode = data.board?.selected || data.board?.items?.[0]?.shortcode || "";
      setActiveCode(firstCode);
    } catch {
      setBoard(null);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const activeItem = React.useMemo(
    () => board?.items.find((x) => x.shortcode === activeCode) || board?.items[0] || null,
    [board, activeCode]
  );

  React.useEffect(() => {
    setScriptDraft(activeItem?.draft_script || "");
  }, [activeItem?.shortcode, activeItem?.draft_script]);

  const filteredItems = React.useMemo(() => {
    const items = board?.items || [];
    const q = localSearch.trim().toLowerCase();
    const list = items.filter((it) => {
      if (fitFilter !== "all" && it.triage?.fit !== fitFilter) return false;
      if (reelsOnly && !it.is_reel) return false;
      if (q) {
        const hay = `${it.title} ${it.author} ${it.caption} ${it.triage?.reason || ""}`.toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });
    if (igSort === "views") {
      return [...list].sort((a, b) => (b.views || b.likes * 15) - (a.views || a.likes * 15));
    }
    if (igSort === "outlier") {
      return [...list].sort(
        (a, b) =>
          (b.outlier_ratio ?? (b.engagement_ratio ? b.engagement_ratio / 5 : -1)) -
          (a.outlier_ratio ?? (a.engagement_ratio ? a.engagement_ratio / 5 : -1))
      );
    }
    return list;
  }, [board, fitFilter, reelsOnly, igSort, localSearch]);

  const pollRun = React.useCallback(
    async (runId: string, attempt = 0) => {
      if (attempt > 45) {
        setSearching(false);
        setPollStatus("");
        showToast("Apify 수집 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.");
        return;
      }
      try {
        const res = await fetch("/api/ig/poll", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Owner-Pin": ownerPin,
          },
          body: JSON.stringify({ run_id: runId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

        if (data.status === "READY" || data.status === "RUNNING") {
          setPollStatus(`Apify 수집 중... (${Math.round(data.elapsed_sec || attempt * 3)}초)`);
          pollTimerRef.current = window.setTimeout(() => pollRun(runId, attempt + 1), 3200);
          return;
        }
        if (!data.ok) {
          throw new Error(data.error || `Apify 상태: ${data.status}`);
        }
        setBoard(data.board);
        setRecentBoards(data.recent_boards || []);
        if (data.quota) setQuota(data.quota);
        setFitFilter("all");
        setActiveCode(data.board?.items?.[0]?.shortcode || "");
        setSearching(false);
        setPollStatus("");
        showToast(
          `Instagram ${data.board.counts.total}건 수집 (릴스 ${data.board.counts.reels || 0}건) · 높음 ${data.board.counts.high}건`
        );
      } catch (err) {
        setSearching(false);
        setPollStatus("");
        showToast(`IG 탐색 실패: ${err instanceof Error ? err.message : "오류"}`);
      }
    },
    [ownerPin, showToast]
  );

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = queryInput.trim();
    if (!q) return;
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      showToast("Instagram 릴스 탐색을 실행하려면 오너 PIN을 입력해 주세요.");
      return;
    }
    setCollapsed(false);
    setSearching(true);
    setPollStatus("Apify 작업 시작 중...");
    try {
      const res = await fetch("/api/ig/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Owner-Pin": ownerPin,
        },
        body: JSON.stringify({
          query: q,
          audience: audienceInput.trim(),
          max_results: maxResults,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setPollStatus("Apify 수집 중... (0초)");
      pollTimerRef.current = window.setTimeout(() => pollRun(data.run_id, 1), 3000);
    } catch (err) {
      setSearching(false);
      setPollStatus("");
      showToast(`IG 탐색 시작 실패: ${err instanceof Error ? err.message : "오류"}`);
    }
  };

  const handleDeepReview = async (item: IgCandidate) => {
    if (!board) return;
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      return;
    }
    setReviewBusy(true);
    try {
      const res = await fetch("/api/ig/review", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Owner-Pin": ownerPin,
        },
        body: JSON.stringify({
          board_id: board.board_id || board.day,
          shortcode: item.shortcode,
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
                x.shortcode === item.shortcode
                  ? { ...x, review, draft_script: scriptDraft.trim() || x.draft_script }
                  : x
              ),
            }
          : prev
      );
      showToast("IG 릴스 Clef 심층 검토 완료");
    } catch (err) {
      showToast(`심층 검토 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setReviewBusy(false);
    }
  };

  const handlePromote = async (item: IgCandidate, pickToday: boolean) => {
    if (!board) return;
    if (!pinVerified || !ownerPin) {
      onRequirePin();
      showToast("소재함 저장을 위해 오너 PIN을 입력해 주세요.");
      return;
    }
    setPromoteBusyCode(item.shortcode);
    try {
      const res = await fetch("/api/ig/promote", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Owner-Pin": ownerPin,
        },
        body: JSON.stringify({
          board_id: board.board_id || board.day,
          shortcode: item.shortcode,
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
              selected: pickToday ? item.shortcode : prev.selected,
              items: prev.items.map((x) =>
                x.shortcode === item.shortcode ? { ...x, promoted_id: data.item?.id || "saved" } : x
              ),
            }
          : prev
      );
      onPromoted();
      showToast(
        pickToday
          ? "IG 오늘의 픽 + Notion 소재함(채택) 저장 완료"
          : "IG 릴스 Notion 소재함에 저장 완료"
      );
    } catch (err) {
      showToast(`저장 실패: ${err instanceof Error ? err.message : "오류"}`);
    } finally {
      setPromoteBusyCode("");
    }
  };

  const counts = board?.counts || { total: 0, reels: 0, high: 0, medium: 0, low: 0 };

  return (
    <section id="section-ig" className="space-y-4">
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-6 items-center gap-1 rounded-md bg-rose-50 px-2 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200/80">
              <Film className="h-3.5 w-3.5" />
              Instagram 릴스 탐색
            </span>
            <span className="text-xs text-zinc-400">
              해시태그 · @계정 비동기 수집 → S3 보드 ({counts.total}건)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Apify Quota Meter */}
            {quota && (
              <div
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/90 px-2.5 py-1 text-[11px] text-zinc-600 tabular-nums"
                title={`월간 사이클 종료: ${quota.cycle_end || "-"} · 30건 탐색 기준 약 ${quota.est_runs_30}회 잔여`}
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

            <Button
              variant="ghost"
              size="xs"
              onClick={() => setCollapsed((v) => !v)}
              className="text-zinc-500"
            >
              {collapsed ? (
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

        {!collapsed && (
          <>
            <form
              onSubmit={handleSearch}
              className="mt-4 grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_auto]"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="#해시태그 또는 @계정 (예: #미니멀라이프, @ordinaryn.life)"
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={audienceInput}
                onChange={(e) => setAudienceInput(e.target.value)}
                placeholder="대상 시청자"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 text-xs text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
              <select
                aria-label="IG 수집 개수"
                value={maxResults}
                onChange={(e) => setMaxResults(Number(e.target.value) as 30 | 50 | 100)}
                className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-zinc-900 focus:outline-none"
              >
                <option value={30}>30건 (기본 · ~$0.07)</option>
                <option value={50}>50건 (~$0.12)</option>
                <option value={100}>100건 (~$0.23)</option>
              </select>
              <Button type="submit" size="sm" className="h-10 px-4" disabled={searching || !queryInput.trim()}>
                {searching ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {pollStatus || "수집 중..."}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {maxResults}건 탐색
                  </>
                )}
              </Button>
            </form>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-zinc-400">추천</span>
                {IG_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={searching}
                    onClick={() => setQueryInput(p)}
                    className="rounded-full border border-zinc-200/80 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white hover:text-zinc-950"
                  >
                    {p}
                  </button>
                ))}
              </div>

              {recentBoards.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-zinc-400">저장된 보드 ({recentBoards.length})</span>
                  {recentBoards.slice(0, 8).map((b) => {
                    const activeBid = board?.board_id || board?.day;
                    return (
                      <button
                        key={b.board_id}
                        type="button"
                        onClick={() => loadBoard(b.board_id)}
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition tabular-nums",
                          activeBid === b.board_id
                            ? "border-rose-700 bg-rose-700 text-white"
                            : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400"
                        )}
                      >
                        {b.day.slice(5)} · {b.query} ({b.high_count}/{b.count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {!collapsed && (
        <>
          {board && counts.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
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
                  onClick={() => setReelsOnly((v) => !v)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition",
                    reelsOnly
                      ? "border-rose-600 bg-rose-50 text-rose-700"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                  )}
                >
                  릴스만 ({counts.reels || 0})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="IG 정렬"
                  value={igSort}
                  onChange={(e) => setIgSort(e.target.value as "default" | "views" | "outlier")}
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 focus:border-zinc-900 focus:outline-none"
                >
                  <option value="default">Clef · 취향순</option>
                  <option value="views">재생 · 좋아요순</option>
                  <option value="outlier">팔로워 대비 배수·ER순</option>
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

          {loading ? (
            <div className="h-[220px] animate-pulse rounded-2xl border border-zinc-200/80 bg-white" />
          ) : !board || counts.total === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300/80 bg-white/70 px-6 py-10 text-center">
              <p className="text-sm font-semibold text-zinc-800">
                아직 탐색한 Instagram 릴스 보드가 없습니다.
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                위에서 <code>#해시태그</code> 또는 <code>@계정</code>을 입력하고 <strong>30건 탐색</strong>을 눌러보세요.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_430px]">
              {/* Left: Scrollable IG Candidate Grid (capped height so YouTube below stays easy to reach) */}
              <div className="thin-scroll max-h-[680px] overflow-y-auto pr-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredItems.map((it) => {
                    const isSelected = activeItem?.shortcode === it.shortcode;
                    const isTodayPick = board.selected === it.shortcode;
                    const fitInfo = it.triage ? FIT_BADGE[it.triage.fit] : null;
                    const thumbFailed = brokenThumbs.has(it.shortcode) || !it.thumbnail;
                    return (
                      <button
                        key={it.shortcode}
                        type="button"
                        onClick={() => setActiveCode(it.shortcode)}
                        className={cn(
                          "group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all",
                          isSelected
                            ? "border-rose-700 ring-2 ring-rose-700/15 shadow-sm"
                            : "border-zinc-200/80 hover:border-zinc-300 hover:shadow-sm"
                        )}
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
                          {thumbFailed ? (
                            <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-zinc-900 via-zinc-800 to-rose-950 p-3 text-white">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                                {it.is_reel ? "Instagram Reel" : "Instagram Post"}
                              </span>
                              <p className="text-xs leading-snug text-zinc-100 line-clamp-3">{it.title}</p>
                            </div>
                          ) : (
                            <img
                              src={it.thumbnail}
                              alt={it.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenThumbs((prev) => new Set(prev).add(it.shortcode))
                              }
                              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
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
                            {it.lifted && (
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

                        <div className="flex flex-1 flex-col justify-between gap-1.5 p-3">
                          <div>
                            <h3 className="text-[12.5px] font-semibold leading-snug text-zinc-900 line-clamp-2 break-keep">
                              {it.title}
                            </h3>
                            {it.triage?.reason && (
                              <p className="mt-1 text-[11px] leading-snug text-zinc-500 line-clamp-2">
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

              {/* Right: Sticky IG Inspector */}
              {activeItem && (
                <div className="sticky top-[4.5rem] rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-[0_6px_24px_-12px_rgba(0,0,0,0.08)]">
                  <div className="relative h-[320px] w-full overflow-hidden rounded-xl border border-zinc-200/70 bg-zinc-50">
                    <iframe
                      key={activeItem.shortcode}
                      src={`https://www.instagram.com/${activeItem.is_reel ? "reel" : "p"}/${activeItem.shortcode}/embed/`}
                      title={activeItem.title}
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>

                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeItem.triage && (
                        <Badge
                          variant={
                            activeItem.triage.fit === "high"
                              ? "emerald"
                              : activeItem.triage.fit === "medium"
                              ? "amber"
                              : "outline"
                          }
                        >
                          <Sparkles className="h-3 w-3" />
                          Clef 적합 {activeItem.triage.fit_label}
                        </Badge>
                      )}
                      {activeItem.outlier_ratio != null && (
                        <Badge variant={activeItem.outlier_ratio >= 3 ? "amber" : "outline"}>
                          팔로워 대비 {fmtRatio(activeItem.outlier_ratio)}
                        </Badge>
                      )}
                      {activeItem.outlier_ratio == null && activeItem.engagement_ratio != null && (
                        <Badge variant="outline">ER {activeItem.engagement_ratio}%</Badge>
                      )}
                      <a
                        href={activeItem.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-auto inline-flex items-center gap-0.5 text-xs text-zinc-400 hover:text-zinc-900"
                      >
                        Instagram ↗
                      </a>
                    </div>

                    <div>
                      <h2 className="text-[14.5px] font-semibold leading-snug text-zinc-950 break-keep">
                        {activeItem.title}
                      </h2>
                      <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                        {activeItem.author}
                        {activeItem.views ? ` · 재생 ${fmtNum(activeItem.views)}` : ""}
                        {activeItem.likes ? ` · 좋아요 ${fmtNum(activeItem.likes)}` : ""}
                        {activeItem.followers ? ` · 팔로워 ${fmtNum(activeItem.followers)}` : ""}
                      </p>
                    </div>

                    {activeItem.triage?.reason && (
                      <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3 py-2 text-xs text-zinc-700">
                        <span className="font-semibold text-zinc-500">1차 근거: </span>
                        {activeItem.triage.reason}
                      </div>
                    )}

                    {/* Deep Review */}
                    <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-white p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-zinc-500">
                          심층 검토 (클릭 · 이탈 · 근거 1줄)
                        </span>
                        <Button
                          variant="clef"
                          size="xs"
                          disabled={reviewBusy}
                          onClick={() => handleDeepReview(activeItem)}
                        >
                          {reviewBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          {activeItem.review ? "다시 검토" : "심층 검토"}
                        </Button>
                      </div>
                      <textarea
                        rows={2}
                        value={scriptDraft}
                        onChange={(e) => setScriptDraft(e.target.value)}
                        placeholder="선택: 내 대본 도입부 붙여넣고 검토 (비우면 캡션으로 검토)"
                        className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50/70 px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
                      />
                      {activeItem.review && (
                        <div className="space-y-1.5 border-t border-zinc-100 pt-2 text-[11px]">
                          <div className="flex flex-wrap gap-1.5">
                            {activeItem.review.click && (
                              <span className="rounded-md bg-sky-50 px-2 py-0.5 font-medium text-sky-700">
                                클릭: {activeItem.review.click}
                              </span>
                            )}
                            {activeItem.review.risk && (
                              <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                                이탈: {activeItem.review.risk}
                              </span>
                            )}
                            {activeItem.review.hook && (
                              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700">
                                훅: {activeItem.review.hook}
                              </span>
                            )}
                          </div>
                          {activeItem.review.evidence_quote && (
                            <blockquote className="rounded-lg border-l-2 border-zinc-900 bg-zinc-50 px-2.5 py-1.5 text-[11.5px] text-zinc-700">
                              “{activeItem.review.evidence_quote}”
                            </blockquote>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={promoteBusyCode === activeItem.shortcode}
                        onClick={() => handlePromote(activeItem, false)}
                      >
                        {activeItem.promoted_id ? (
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
                        disabled={promoteBusyCode === activeItem.shortcode}
                        onClick={() => handlePromote(activeItem, true)}
                      >
                        <Star className="h-3.5 w-3.5" />
                        오늘의 픽 (채택)
                      </Button>
                    </div>

                    <Button variant="default" size="sm" className="w-full" asChild>
                      <a href={reelRoomUrl} target="_blank" rel="noopener noreferrer">
                        <Clapperboard className="h-3.5 w-3.5" />
                        릴룸에서 제작 열기
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
