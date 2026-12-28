import * as React from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { USAGE_STATES, USE_TAGS, type SnsItem } from "@/types";

interface SidebarProps {
  useTag: string;
  onUseTagChange: (v: string) => void;
  usageFilter: string;
  onUsageFilterChange: (v: string) => void;
  /** 채택 탭에서만 넘긴다. 없으면 사용 여부 필터를 숨긴다. */
  usageCounts?: Record<string, number>;
  unseenOnly: boolean;
  onUnseenOnlyChange: (v: boolean) => void;
  visibleCount: number;
  desktopOpen: boolean;
  mobileOpen: boolean;
  onClose: () => void;
  items: SnsItem[];
  query: string;
  onQueryChange: (v: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  topic: string;
  onTopicChange: (v: string) => void;
  clefFit: string;
  onClefFitChange: (v: string) => void;
  platform: string;
  onPlatformChange: (v: string) => void;
  sourceOrigin: string;
  onSourceOriginChange: (v: string) => void;
  category: string;
  onCategoryChange: (v: string) => void;
  format: string;
  onFormatChange: (v: string) => void;
  embedOnly: boolean;
  onEmbedOnlyChange: (v: boolean) => void;
  clefAdoptOnly: boolean;
  onClefAdoptOnlyChange: (v: boolean) => void;
  hideBait: boolean;
  onHideBaitChange: (v: boolean) => void;
  quickOnly: boolean;
  onQuickOnlyChange: (v: boolean) => void;
  onReset: () => void;
  onExportAdopted: () => void;
  onBatchClef: () => void;
  batchClefBusy: boolean;
  onNotionSync: () => void;
  syncBusy: boolean;
  criteriaPageUrl?: string;
  pinVerified: boolean;
  onOpenPinModal: () => void;
  syncedAt?: string;
}

const FOCUS_TOPICS = ["미니멀라이프", "AI", "비즈니스", "기타"] as const;
const FIT_OPTIONS = [
  { id: "all", label: "전체" },
  { id: "high", label: "높음" },
  { id: "medium", label: "보통" },
  { id: "low", label: "낮음" },
] as const;

export function Sidebar({
  useTag,
  onUseTagChange,
  usageFilter,
  onUsageFilterChange,
  usageCounts,
  unseenOnly,
  onUnseenOnlyChange,
  visibleCount,
  desktopOpen,
  mobileOpen,
  onClose,
  items,
  query,
  onQueryChange,
  searchInputRef,
  topic,
  onTopicChange,
  clefFit,
  onClefFitChange,
  platform,
  onPlatformChange,
  sourceOrigin,
  onSourceOriginChange,
  category,
  onCategoryChange,
  format,
  onFormatChange,
  embedOnly,
  onEmbedOnlyChange,
  clefAdoptOnly,
  onClefAdoptOnlyChange,
  hideBait,
  onHideBaitChange,
  quickOnly,
  onQuickOnlyChange,
  onReset,
  onExportAdopted,
  onBatchClef,
  batchClefBusy,
  onNotionSync,
  syncBusy,
  criteriaPageUrl,
  pinVerified,
  onOpenPinModal,
  syncedAt,
}: SidebarProps) {
  const scopedItems = React.useMemo(
    () => (useTag === "all" ? items : items.filter((x) => (x.use_tag || "소재") === useTag)),
    [items, useTag]
  );
  const total = items.length;
  const scopedTotal = scopedItems.length;
  const judged = scopedItems.filter((x) => x.triage_status !== "미판별").length;
  const adoptedCount = scopedItems.filter((x) => x.triage_status === "채택").length;
  const unscoredCount = scopedItems.filter((x) => !x.clef).length;
  const progressPct = scopedTotal > 0 ? Math.round((judged / scopedTotal) * 100) : 0;

  const categories = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      map.set(it.category, (map.get(it.category) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
  }, [items]);

  const topicCounts = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const it of items) {
      const t = it.clef?.topic || "기타";
      map[t] = (map[t] || 0) + 1;
    }
    return map;
  }, [items]);

  const fitCounts = React.useMemo(() => {
    const map: Record<string, number> = { high: 0, medium: 0, low: 0 };
    for (const it of items) {
      if (it.clef?.fit && map[it.clef.fit] !== undefined) {
        map[it.clef.fit] += 1;
      }
    }
    return map;
  }, [items]);

  const threadsCount = items.filter((x) => x.platform === "threads").length;
  const instaCount = items.filter((x) => x.platform === "instagram").length;
  const ytCount = items.filter((x) => x.platform === "youtube").length;
  const agentCount = items.filter((x) => x.source_origin === "에이전트").length;
  const manualCount = total - agentCount;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/35 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        id="sidebar"
        aria-label="사이드바"
        className={cn(
          "thin-scroll fixed right-0 top-0 z-50 flex h-screen h-[100dvh] w-[min(340px,88vw)] flex-col border-l border-zinc-200/80 bg-white transition-transform duration-200 lg:visible lg:border-l-0 lg:bg-transparent lg:sticky lg:top-14 lg:z-10 lg:w-[288px] lg:h-[calc(100vh-3.5rem)]",
          mobileOpen ? "translate-x-0" : "invisible translate-x-full",
          desktopOpen ? "lg:translate-x-0 lg:flex" : "lg:hidden"
        )}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 py-1.5 pl-5 pr-2 lg:hidden">
          <span className="text-sm font-semibold text-zinc-900">검색 · 필터</span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 py-5">
          {/* Progress */}
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-xs font-semibold text-zinc-700">판별 진행률</span>
              <span className="text-xs font-semibold text-zinc-900 tabular-nums">
                {judged} / {scopedTotal}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
              <div
                className="h-full rounded-full bg-zinc-900 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-500">
              <span>채택 {adoptedCount}건</span>
              <button
                type="button"
                onClick={onOpenPinModal}
                className={cn(
                  "inline-flex items-center gap-1 font-medium transition",
                  pinVerified ? "text-emerald-700" : "text-zinc-600 hover:text-zinc-950"
                )}
              >
                {pinVerified ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Notion 동기화 ON
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3 w-3" />
                    로그인
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="space-y-1.5">
            <label htmlFor="sidebarSearch" className="text-[11px] font-semibold text-zinc-400">
              검색
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                ref={searchInputRef}
                id="sidebarSearch"
                type="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="제목·요약·특징·계정 (/)"
                className="h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50/70 lg:h-9 pl-8 pr-8 text-xs text-zinc-900 placeholder:text-zinc-400 transition focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onQueryChange("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-800"
                  aria-label="검색어 지우기"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 용도: 소재 판별(상태)과 별개의 축 */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold text-zinc-400">용도</span>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-zinc-100/80 p-1">
              {["all", ...USE_TAGS].map((id) => {
                const active = useTag === id;
                const cnt = id === "all" ? total : items.filter((x) => (x.use_tag || "소재") === id).length;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUseTagChange(id)}
                    className={cn(
                      "flex flex-col items-center rounded-md py-1.5 text-[11px] font-medium transition",
                      active ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500 hover:text-zinc-900"
                    )}
                  >
                    <span>{id === "all" ? "전체" : id}</span>
                    <span className="text-[10px] text-zinc-400 tabular-nums">{cnt}</span>
                  </button>
                );
              })}
            </div>
            {usageCounts && (
              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-semibold text-zinc-400">사용 여부</span>
                <div role="group" aria-label="사용 여부로 거르기" className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-100/80 p-1">
                  {["all", ...USAGE_STATES].map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={usageFilter === id}
                      onClick={() => onUsageFilterChange(id)}
                      className={cn(
                        "flex flex-col items-center rounded-md py-1.5 text-[11px] font-medium transition",
                        usageFilter === id ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500 hover:text-zinc-900"
                      )}
                    >
                      <span>{id === "all" ? "전체" : id}</span>
                      <span className="text-[10px] text-zinc-400 tabular-nums">{usageCounts[id]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50">
              <span>안 본 것만</span>
              <input
                type="checkbox"
                checked={unseenOnly}
                onChange={(e) => onUnseenOnlyChange(e.target.checked)}
                className="h-3.5 w-3.5 accent-zinc-900"
              />
            </label>
          </div>

          {/* Source Origin: 전체 · 자동수집 · 내 저장 */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold text-zinc-400">수집 출처</span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-100/80 p-1">
              {[
                { id: "all", label: "전체", count: total },
                { id: "에이전트", label: "자동수집", count: agentCount },
                { id: "수동저장", label: "내 저장", count: manualCount },
              ].map((opt) => {
                const active = sourceOrigin === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSourceOriginChange(opt.id)}
                    className={cn(
                      "flex flex-col items-center rounded-md py-1.5 text-[11px] font-medium transition",
                      active
                        ? "bg-white text-zinc-950 shadow-sm"
                        : "text-zinc-500 hover:text-zinc-900"
                    )}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[10px] text-zinc-400 tabular-nums">{opt.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clef Focus Topics: 미니멀라이프 · AI · 비즈니스 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400">
                <Sparkles className="h-3 w-3 text-violet-500" />
                Clef 핵심 주제
              </span>
              {topic !== "all" && (
                <button
                  type="button"
                  onClick={() => onTopicChange("all")}
                  className="text-[11px] text-zinc-400 hover:text-zinc-700"
                >
                  전체
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {FOCUS_TOPICS.map((t) => {
                const active = topic === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onTopicChange(active ? "all" : t)}
                    className={cn(
                      "flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition",
                      active
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200/80 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
                    )}
                  >
                    <span className="truncate">{t}</span>
                    <span className={cn("tabular-nums text-[11px]", active ? "text-zinc-300" : "text-zinc-400")}>
                      {topicCounts[t] || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clef Suitability Fit */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold text-zinc-400">Clef 적합도</span>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-zinc-100/80 p-1">
              {FIT_OPTIONS.map((opt) => {
                const active = clefFit === opt.id;
                const cnt = opt.id === "all" ? total : fitCounts[opt.id] || 0;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onClefFitChange(opt.id)}
                    className={cn(
                      "flex flex-col items-center rounded-md py-1.5 text-[11px] font-medium transition",
                      active
                        ? "bg-white text-zinc-950 shadow-sm"
                        : "text-zinc-500 hover:text-zinc-900"
                    )}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[10px] text-zinc-400 tabular-nums">{cnt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Platform */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-zinc-400">플랫폼</span>
            <div className="space-y-0.5">
              {[
                { id: "all", label: "전체 플랫폼", count: total },
                { id: "threads", label: "Threads", count: threadsCount },
                { id: "instagram", label: "Instagram", count: instaCount },
                { id: "youtube", label: "YouTube", count: ytCount },
              ].map((p) => {
                const active = platform === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-platform={p.id}
                    onClick={() => onPlatformChange(p.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition",
                      active
                        ? "bg-zinc-100 font-semibold text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"
                    )}
                  >
                    <span>{p.label}</span>
                    <span className="tabular-nums text-[11px] text-zinc-400">{p.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-400">카테고리</span>
              {category !== "all" && (
                <button
                  type="button"
                  onClick={() => onCategoryChange("all")}
                  className="text-[11px] text-zinc-400 hover:text-zinc-700"
                >
                  전체
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              {categories.map(([cat, cnt]) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategoryChange(active ? "all" : cat)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition",
                      active
                        ? "bg-zinc-100 font-semibold text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"
                    )}
                  >
                    <span className="truncate">{cat}</span>
                    <span className="tabular-nums text-[11px] text-zinc-400">{cnt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format + Toggles */}
          <div className="space-y-2.5">
            <span className="text-[11px] font-semibold text-zinc-400">형식 · 조건</span>
            <div className="flex flex-wrap gap-1.5">
              {["all", "텍스트", "카드뉴스", "릴스", "영상", "쇼츠"].map((f) => {
                const active = format === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onFormatChange(f)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                      active
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                    )}
                  >
                    {f === "all" ? "전체" : f}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50">
                <span>단순홍보·미끼 제외</span>
                <input
                  type="checkbox"
                  checked={hideBait}
                  onChange={(e) => onHideBaitChange(e.target.checked)}
                  className="h-3.5 w-3.5 accent-zinc-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50">
                <span>1인 바로제작만</span>
                <input
                  type="checkbox"
                  checked={quickOnly}
                  onChange={(e) => onQuickOnlyChange(e.target.checked)}
                  className="h-3.5 w-3.5 accent-zinc-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50">
                <span>Clef 추천 채택만</span>
                <input
                  type="checkbox"
                  checked={clefAdoptOnly}
                  onChange={(e) => onClefAdoptOnlyChange(e.target.checked)}
                  className="h-3.5 w-3.5 accent-zinc-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50">
                <span>임베드 가능만</span>
                <input
                  type="checkbox"
                  checked={embedOnly}
                  onChange={(e) => onEmbedOnlyChange(e.target.checked)}
                  className="h-3.5 w-3.5 accent-zinc-900"
                />
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-auto space-y-2 border-t border-zinc-100 pt-4">
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 justify-center"
                disabled={syncBusy}
                onClick={onNotionSync}
              >
                <RefreshCw className={cn("h-3.5 w-3.5", syncBusy && "animate-spin")} />
                {syncBusy ? "동기화 중..." : "Notion 동기화"}
              </Button>
              {criteriaPageUrl && (
                <Button variant="outline" size="sm" asChild title="Notion Clef 판별 기준 문서 열기">
                  <a href={criteriaPageUrl} target="_blank" rel="noopener noreferrer">
                    <FileText className="h-3.5 w-3.5" />
                    기준
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                </Button>
              )}
            </div>

            <Button
              variant="clef"
              size="sm"
              className="w-full justify-center"
              disabled={batchClefBusy}
              onClick={onBatchClef}
            >
              <Sparkles className={cn("h-3.5 w-3.5", batchClefBusy && "animate-spin")} />
              {batchClefBusy
                ? "Clef 분석 중..."
                : unscoredCount > 0
                ? `미분석 ${Math.min(unscoredCount, 10)}건 Clef 판정`
                : "현재 목록 Clef 재판정"}
            </Button>

            <div className="flex gap-1.5">
              <Button
                variant="default"
                size="sm"
                className="flex-1"
                disabled={adoptedCount === 0}
                onClick={onExportAdopted}
              >
                <Download className="h-3.5 w-3.5" />
                채택 복사 ({adoptedCount})
              </Button>
              <Button variant="outline" size="sm" onClick={onReset} title="필터 초기화" aria-label="필터 초기화">
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="flex items-center justify-between pt-2 text-[11px] text-zinc-400">
              <span>Notion · Clef</span>
              <span className="tabular-nums">{syncedAt ? syncedAt.slice(0, 10) : "—"}</span>
            </div>
          </div>
        </div>
        <div className="shrink-0 border-t border-zinc-100 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
          <Button className="h-11 w-full" onClick={onClose}>
            {visibleCount}건 보기
          </Button>
        </div>
      </aside>
    </>
  );
}
