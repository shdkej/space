import * as React from "react";
import {
  ArrowUpRight,
  Bookmark,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Clock,
  Copy,
  EyeOff,
  Maximize2,
  RefreshCw,
  Sparkles,
  StickyNote,
  TrendingUp,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmbedStage } from "@/components/EmbedStage";
import { UsageToggle } from "@/components/UsageToggle";
import { cn } from "@/lib/utils";
import { USE_TAGS, type SnsItem, type TriageStatus, type UsageState, type UseTag } from "@/types";

interface IdeaCardProps {
  item: SnsItem;
  layout: "focus" | "grid";
  isActive?: boolean;
  isBusy?: boolean;
  isClefRunning?: boolean;
  affinityBonus?: number;
  reelRoomUrl?: string;
  isSeen?: boolean;
  onTriage: (item: SnsItem, status: TriageStatus) => void;
  onUseTag: (item: SnsItem, useTag: UseTag) => void;
  onUsage: (item: SnsItem, state: UsageState) => void;
  onSaveMemo: (item: SnsItem, memo: string) => void;
  onRunClef: (item: SnsItem) => void;
  onInspect: (item: SnsItem) => void;
  onCopy: (item: SnsItem) => void;
  onFilterCategory: (category: string) => void;
  onFilterTopic: (topic: string) => void;
  onFilterSource: (source: "에이전트" | "수동저장") => void;
}

const FIT_STYLE: Record<string, "emerald" | "amber" | "outline"> = {
  high: "emerald",
  medium: "amber",
  low: "outline",
};

export const IdeaCard = React.memo(function IdeaCard({
  item,
  layout,
  isActive = false,
  isBusy = false,
  isClefRunning = false,
  affinityBonus = 0,
  reelRoomUrl = "https://reel.oracle.shdkej.com/",
  isSeen = false,
  onTriage,
  onUseTag,
  onUsage,
  onSaveMemo,
  onRunClef,
  onInspect,
  onCopy,
  onFilterCategory,
  onFilterTopic,
  onFilterSource,
}: IdeaCardProps) {
  const [memoOpen, setMemoOpen] = React.useState(false);
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [memoDraft, setMemoDraft] = React.useState(item.memo || "");

  React.useEffect(() => {
    setMemoDraft(item.memo || "");
  }, [item.memo]);

  const traits = React.useMemo(
    () =>
      (item.traits || "")
        .split("·")
        .map((t) => t.trim())
        .filter(Boolean),
    [item.traits]
  );

  const isThreads = item.platform === "threads";
  const isYouTube = item.platform === "youtube";
  const isAgent = item.source_origin === "에이전트";
  const clef = item.clef;
  // 모바일은 제목·요약·판별만 먼저 보이고 나머지는 펼쳐서 본다
  const detailCls = detailOpen ? "" : "max-md:hidden";

  return (
    <article
      data-id={item.id}
      className={cn(
        "group relative grid overflow-hidden rounded-2xl border bg-white transition-all duration-150",
        "shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-zinc-300/90 hover:shadow-[0_6px_20px_-10px_rgba(0,0,0,0.08)]",
        isActive ? "border-zinc-900 ring-1 ring-zinc-900/10" : "border-zinc-200/80",
        layout === "focus"
          ? "grid-cols-1 md:grid-cols-[364px_minmax(0,1fr)]"
          : "grid-cols-1"
      )}
    >
      {/* Left/Top Pane: 컨텐츠 (Live Embed) */}
      <div
        className={cn(
          "flex min-w-0 flex-col border-b border-zinc-100 bg-zinc-50/50",
          layout === "focus" && "md:border-b-0 md:border-r"
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-white/90 py-1 pl-3.5 pr-1.5 md:px-3.5 md:py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "inline-flex h-5 items-center rounded-md px-2 text-[11px] font-semibold tracking-tight",
                isThreads
                  ? "bg-zinc-900 text-white"
                  : isYouTube
                  ? "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200/80"
                  : "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/70"
              )}
            >
              {isThreads ? "Threads" : isYouTube ? "YouTube" : "Instagram"}
            </span>
            <span className="truncate text-xs font-medium text-zinc-600" title={item.author}>
              {item.author}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {isSeen && (
              <span className="inline-flex h-5 items-center rounded-full border border-zinc-200 bg-zinc-100 px-2 text-[11px] font-medium text-zinc-600">
                확인함
              </span>
            )}
            <button
              type="button"
              onClick={() => onInspect(item)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md lg:h-7 lg:w-7 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900"
              title="크게 보기"
              aria-label="크게 보기"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <a
              href={item.canonical_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md lg:h-7 lg:w-7 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900"
              title="원문 열기"
              aria-label="원문 열기"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <EmbedStage
          item={item}
          maxHeightClass={layout === "focus" ? "h-[340px] md:h-[450px]" : "h-[340px]"}
        />
        {!isYouTube && item.oembed_ok && (
          <button
            type="button"
            onClick={() => onInspect(item)}
            className="flex h-11 items-center justify-center gap-1.5 border-t border-zinc-100 bg-white text-xs font-semibold text-zinc-700 md:hidden"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            전체 보기
          </button>
        )}
      </div>

      {/* Right Pane: 제목 · 내용 · 요약 · 특징 · 카테고리 + Clef + 판별 */}
      <div className={cn("flex min-w-0 flex-col justify-between", layout === "focus" ? "gap-4 p-4 md:gap-5 md:p-6" : "gap-4 p-4 md:p-5")}>
        <div className="space-y-4">
          {/* Top Row: Clef Verdict + Date/Engagement */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {clef ? (
                <>
                  <Badge variant={FIT_STYLE[clef.fit] || "outline"} className="font-semibold">
                    <Sparkles className="h-3 w-3" />
                    Clef 적합 {clef.fit_label}
                    {typeof clef.fit_prob === "number" && clef.fit_prob > 0
                      ? ` ${Math.round(clef.fit_prob * 100)}%`
                      : ""}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => onFilterTopic(clef.topic)}
                    className="inline-flex items-center rounded-full border border-violet-200/80 bg-violet-50/70 px-2.5 py-0.5 text-xs font-medium text-violet-700 transition hover:bg-violet-100"
                  >
                    {clef.topic}
                  </button>
                  {clef.suggest && (
                    <span className="text-xs text-zinc-400">
                      추천 <strong className="font-semibold text-zinc-700">{clef.suggest}</strong>
                    </span>
                  )}
                  {affinityBonus > 0 && item.triage_status === "미판별" && (
                    <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      <TrendingUp className="h-3 w-3" />
                      취향 유사
                    </span>
                  )}
                </>
              ) : (
                <Button
                  variant="clef"
                  size="xs"
                  disabled={isClefRunning}
                  onClick={() => onRunClef(item)}
                >
                  <Sparkles className={cn("h-3 w-3", isClefRunning && "animate-spin")} />
                  {isClefRunning ? "Clef 판정 중..." : "Clef 판정"}
                </Button>
              )}
              {clef && (
                <button
                  type="button"
                  disabled={isClefRunning}
                  onClick={() => onRunClef(item)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40"
                  title="Clef 다시 판정"
                  aria-label="Clef 다시 판정"
                >
                  <RefreshCw className={cn("h-3 w-3", isClefRunning && "animate-spin")} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums">
              <button
                type="button"
                onClick={() => onFilterSource(isAgent ? "에이전트" : "수동저장")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition",
                  isAgent
                    ? "border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100"
                    : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                )}
              >
                {isAgent ? <Bot className="h-3 w-3" /> : <Bookmark className="h-3 w-3" />}
                {isAgent ? "자동수집" : "내 저장"}
              </button>
              {item.views && <span>조회 {item.views}</span>}
              {item.followers && <span>{isYouTube ? "구독" : "팔로워"} {item.followers}</span>}
              {item.outlier_ratio != null && (
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10.5px] font-semibold",
                    item.outlier_ratio >= 3
                      ? "bg-amber-100 text-amber-800"
                      : "bg-zinc-100 text-zinc-700"
                  )}
                >
                  {item.outlier_ratio >= 10 ? `${Math.round(item.outlier_ratio)}x` : `${item.outlier_ratio.toFixed(1)}x`}
                </span>
              )}
              {item.outlier_ratio == null && item.engagement_ratio != null && (
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-700">
                  ER {item.engagement_ratio}%
                </span>
              )}
              {item.likes && <span>좋아요 {item.likes}</span>}
              {item.comments && <span>댓글 {item.comments}</span>}
              <span>{item.saved_date}</span>
            </div>
          </div>

          {/* 제목 */}
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-zinc-400">제목</span>
            <h2
              className={cn(
                "font-semibold tracking-tight text-zinc-950 leading-snug break-keep",
                layout === "focus" ? "text-[17px]" : "text-[15.5px]"
              )}
            >
              {item.title}
            </h2>
          </div>

          {/* 내용 */}
          <div className={cn("space-y-1", detailCls)}>
            <span className="text-[11px] font-medium text-zinc-400">내용</span>
            <p
              className={cn(
                "text-[13.5px] leading-relaxed text-zinc-600 break-keep",
                layout === "focus" ? "line-clamp-4" : "line-clamp-3"
              )}
            >
              {item.content}
            </p>
          </div>

          {/* 요약 */}
          <div className="rounded-xl border border-zinc-200/75 bg-zinc-50/80 px-4 py-3">
            <div className="mb-1 text-[11px] font-semibold text-zinc-400">요약</div>
            <p className="text-[13.5px] font-medium leading-relaxed text-zinc-800 break-keep">
              {item.summary}
            </p>
          </div>

          {/* Clef Multi-Factor Signals + Reelroom Grounded Evidence */}
          {clef && (clef.originality || clef.effort || clef.best_format || clef.noise || clef.fit_reason || clef.evidence_quote) && (
            <div className={cn("space-y-2", detailCls)}>
              {(clef.fit_reason || clef.evidence_quote) && (
                <div className="space-y-1 rounded-xl border border-zinc-200/70 bg-white px-3.5 py-2.5 text-xs">
                  {clef.fit_reason && (
                    <div className="flex flex-wrap items-center gap-1.5 text-zinc-700">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10.5px] font-semibold",
                          clef.fit_reason_code === "low_evidence"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-zinc-100 text-zinc-600"
                        )}
                      >
                        {clef.fit_reason_code === "low_evidence" ? "근거 부족" : "판정 근거"}
                      </span>
                      <span>{clef.fit_reason}</span>
                    </div>
                  )}
                  {clef.evidence_quote && (
                    <p className="border-l-2 border-zinc-300 pl-2.5 text-[11.5px] text-zinc-500">
                      “{clef.evidence_quote}”
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                {clef.originality && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium",
                      clef.originality_code === "fresh"
                        ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-700"
                        : clef.originality_code === "cliche"
                        ? "border-zinc-200 bg-zinc-100/80 text-zinc-400"
                        : "border-zinc-200/80 bg-white text-zinc-600"
                    )}
                  >
                    <span className="text-zinc-400 font-normal">신선도</span>
                    {clef.originality}
                  </span>
                )}
                {clef.effort && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium",
                      clef.effort_code === "quick"
                        ? "border-sky-200/80 bg-sky-50/70 text-sky-700"
                        : clef.effort_code === "high"
                        ? "border-amber-200/80 bg-amber-50/70 text-amber-700"
                        : "border-zinc-200/80 bg-white text-zinc-600"
                    )}
                  >
                    <span className="text-zinc-400 font-normal">제작</span>
                    {clef.effort}
                  </span>
                )}
                {clef.best_format && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 font-medium text-zinc-700">
                    <span className="text-zinc-400 font-normal">추천포맷</span>
                    {clef.best_format}
                  </span>
                )}
                {clef.click && clef.click_code !== "unclear" && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 text-zinc-600">
                    <span className="text-zinc-400 font-normal">클릭</span>
                    {clef.click}
                  </span>
                )}
                {clef.risk && clef.risk_code && clef.risk_code !== "none" && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50/70 px-2 py-0.5 font-medium text-amber-800">
                    이탈: {clef.risk}
                  </span>
                )}
                {clef.noise_code === "bait" && (
                  <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                    홍보·미끼 주의
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 특징 & 카테고리 */}
          <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-0.5", detailCls)}>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-zinc-400">카테고리</span>
              <button
                type="button"
                onClick={() => onFilterCategory(item.category)}
                className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50"
              >
                {item.category}
              </button>
              <Badge variant="outline" className="rounded-md font-normal text-zinc-500">
                {item.format}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-zinc-400">특징</span>
              {traits.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center rounded-md bg-zinc-100/90 px-2 py-0.5 text-xs text-zinc-600"
                >
                  {t}
                </span>
              ))}
              {clef?.hook && !traits.includes(clef.hook) && (
                <span className="inline-flex items-center rounded-md bg-violet-50 px-2 py-0.5 text-xs text-violet-700">
                  {clef.hook}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-expanded={detailOpen}
            onClick={() => setDetailOpen((v) => !v)}
            className="-my-2 inline-flex h-11 items-center gap-1 text-xs font-medium text-zinc-500 md:hidden"
          >
            {detailOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {detailOpen ? "접기" : "내용 · 판정 근거 · 특징"}
          </button>

          {/* Saved Memo Preview or Inline Editor */}
          {(memoOpen || item.memo) && (
            <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3">
              {memoOpen ? (
                <>
                  <textarea
                    value={memoDraft}
                    onChange={(e) => setMemoDraft(e.target.value)}
                    rows={2}
                    placeholder="이 소재를 어떤 각도로 변형할지 메모를 남기세요..."
                    className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs leading-relaxed text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setMemoDraft(item.memo || "");
                        setMemoOpen(false);
                      }}
                    >
                      취소
                    </Button>
                    <Button
                      size="xs"
                      disabled={isBusy}
                      onClick={() => {
                        onSaveMemo(item, memoDraft.trim());
                        setMemoOpen(false);
                      }}
                    >
                      메모 저장
                    </Button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setMemoOpen(true)}
                  className="flex w-full items-start gap-2 text-left text-xs leading-relaxed text-zinc-700 hover:text-zinc-950"
                >
                  <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{item.memo}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bottom Action Dock: 채택 / 보류 / 패스 + Utilities */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4">
          <div className="grid w-full grid-cols-4 gap-1.5 md:flex md:w-auto md:items-center">
            <Button
              size="sm"
              className="h-11 lg:h-8"
              disabled={isBusy}
              variant={item.triage_status === "채택" ? "adoptActive" : "adopt"}
              onClick={() =>
                onTriage(item, item.triage_status === "채택" ? "미판별" : "채택")
              }
            >
              <Check className="h-3.5 w-3.5" />
              채택
            </Button>
            <Button
              size="sm"
              className="h-11 lg:h-8"
              disabled={isBusy}
              variant={item.triage_status === "보류" ? "holdActive" : "hold"}
              onClick={() =>
                onTriage(item, item.triage_status === "보류" ? "미판별" : "보류")
              }
            >
              <Clock className="h-3.5 w-3.5" />
              보류
            </Button>
            <Button
              size="sm"
              className="h-11 lg:h-8"
              disabled={isBusy}
              variant={item.triage_status === "패스" ? "passActive" : "pass"}
              onClick={() =>
                onTriage(item, item.triage_status === "패스" ? "미판별" : "패스")
              }
            >
              <X className="h-3.5 w-3.5" />
              패스
            </Button>
            <Button
              size="sm"
              className="h-11 lg:h-8"
              disabled={isBusy}
              variant={item.triage_status === "제외" ? "excludeActive" : "exclude"}
              onClick={() =>
                onTriage(item, item.triage_status === "제외" ? "미판별" : "제외")
              }
              title="다른 주제로 저장한 항목 제외 (Clef 학습 미반영)"
            >
              <EyeOff className="h-3.5 w-3.5" />
              제외
            </Button>
          </div>

          <div role="group" aria-label="용도" className="flex w-full items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5 md:w-auto">
            {USE_TAGS.map((tag) => {
              const active = (item.use_tag || "소재") === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  disabled={isBusy}
                  aria-pressed={active}
                  onClick={() => !active && onUseTag(item, tag)}
                  className={cn(
                    "h-10 flex-1 rounded-md px-2 text-xs font-medium transition disabled:opacity-50 md:flex-none lg:h-auto lg:py-1 lg:text-[11px]",
                    active ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500 hover:text-zinc-900"
                  )}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          <UsageToggle item={item} disabled={isBusy} onChange={onUsage} className="w-full md:w-auto" />

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setMemoOpen((v) => !v)}
              className="h-10 text-zinc-500 lg:h-7"
            >
              <StickyNote className="h-3.5 w-3.5" />
              메모
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onCopy(item)}
              className="h-10 text-zinc-500 lg:h-7"
            >
              <Copy className="h-3.5 w-3.5" />
              복사
            </Button>
            {(item.triage_status === "채택" || isYouTube) && (
              <Button variant="ghost" size="xs" asChild className="h-10 text-zinc-600 hover:text-zinc-950 lg:h-7">
                <a href={reelRoomUrl} target="_blank" rel="noopener noreferrer" title="릴룸에서 대본·영상 제작">
                  <Clapperboard className="h-3.5 w-3.5" />
                  릴룸
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              </Button>
            )}
            {item.notion_url && (
              <Button variant="ghost" size="xs" asChild className="h-10 text-zinc-500 lg:h-7">
                <a href={item.notion_url} target="_blank" rel="noopener noreferrer">
                  Notion
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});
