import * as React from "react";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Maximize2,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmbedStage } from "@/components/EmbedStage";
import { cn } from "@/lib/utils";
import { USE_TAGS, type SnsItem, type TriageStatus, type UseTag } from "@/types";

const ACTIONS = [
  { status: "채택", icon: Check, on: "adoptActive", off: "adopt" },
  { status: "보류", icon: Clock, on: "holdActive", off: "hold" },
  { status: "패스", icon: X, on: "passActive", off: "pass" },
  { status: "제외", icon: EyeOff, on: "excludeActive", off: "exclude" },
] as const;

/** 카드가 바뀐 직후의 두 번째 탭이 다음 소재까지 판별하지 않게 막는 시간 */
const TAP_GUARD_MS = 250;

interface MobileDeckProps {
  /** 처음 열 때의 순서를 고정한다. 판별한 소재도 이전 버튼으로 되돌아볼 수 있다. */
  initialIds: string[];
  startId?: string;
  items: SnsItem[];
  synced: boolean;
  toolbar: React.ReactNode;
  onPosition: (id: string) => void;
  onSeen: (id: string) => void;
  onTriage: (item: SnsItem, status: TriageStatus) => void;
  onUseTag: (item: SnsItem, useTag: UseTag) => void;
  onSaveMemo: (item: SnsItem, memo: string) => void;
  onInspect: (item: SnsItem) => void;
  onShowList: () => void;
}

export function MobileDeck({
  initialIds,
  startId,
  items,
  synced,
  toolbar,
  onPosition,
  onSeen,
  onTriage,
  onUseTag,
  onSaveMemo,
  onInspect,
  onShowList,
}: MobileDeckProps) {
  const [ids] = React.useState(initialIds);
  const [index, setIndex] = React.useState(() => Math.max(0, startId ? initialIds.indexOf(startId) : 0));
  const [undo, setUndo] = React.useState<{ id: string; from: TriageStatus; to: TriageStatus } | null>(null);
  const lastMoveRef = React.useRef(0);

  const byId = React.useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const current = byId.get(ids[index]);

  React.useEffect(() => {
    if (ids[index]) onPosition(ids[index]);
  }, [ids, index, onPosition]);

  React.useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 4000);
    return () => window.clearTimeout(t);
  }, [undo]);

  const goTo = (next: number) => {
    lastMoveRef.current = Date.now();
    setIndex(Math.min(ids.length, Math.max(0, next)));
  };

  const judge = (status: TriageStatus) => {
    if (!current || Date.now() - lastMoveRef.current < TAP_GUARD_MS) return;
    if (current.triage_status === status) {
      setUndo(null);
      onTriage(current, "미판별");
      return;
    }
    setUndo({ id: current.id, from: current.triage_status, to: status });
    onTriage(current, status);
    goTo(index + 1);
  };

  const handleUndo = () => {
    const target = undo && byId.get(undo.id);
    if (!undo || !target) return;
    onTriage(target, undo.from);
    goTo(ids.indexOf(undo.id));
    setUndo(null);
  };

  // 앞뒤 소재를 미리 불러와 누르자마자 보이게 한다
  const windowIds = ids.slice(Math.max(0, index - 1), index + 3);

  return (
    <section
      aria-label="한 장씩 판별"
      className="mx-auto flex h-[calc(100vh-3.5rem)] h-[calc(100dvh-3.5rem)] w-full max-w-[600px] flex-col bg-white"
    >
      <div className="flex shrink-0 items-center gap-1.5 border-b border-zinc-100 px-3 py-1">
        {toolbar}
        <span className="ml-auto shrink-0 text-xs font-medium tabular-nums text-zinc-600" aria-live="polite">
          {Math.min(index + 1, ids.length)} / {ids.length}
        </span>
      </div>

      <div className="relative min-h-0 flex-1">
        {windowIds.map((id) => {
          const item = byId.get(id);
          return item ? (
            <DeckSlide
              key={id}
              item={item}
              active={id === ids[index]}
              onUseTag={onUseTag}
              onSaveMemo={onSaveMemo}
              onInspect={onInspect}
            />
          ) : null;
        })}

        {index >= ids.length && (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-base font-semibold text-zinc-900">마지막 소재까지 봤습니다.</p>
            <div className="flex gap-2">
              <Button variant="outline" className="h-11" onClick={() => goTo(0)}>
                처음부터 보기
              </Button>
              <Button className="h-11" onClick={onShowList}>
                목록으로 보기
              </Button>
            </div>
          </div>
        )}

        {undo && (
          <div
            role="status"
            className="absolute inset-x-3 bottom-2 z-10 mx-auto flex h-11 max-w-sm items-center justify-between rounded-xl bg-zinc-900 pl-4 pr-1 text-xs font-medium text-white shadow-lg"
          >
            <span>
              {undo.to}
              {!synced && <span className="text-zinc-300"> · PIN 연동 전이라 Notion에 저장되지 않음</span>}
            </span>
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex h-11 shrink-0 items-center gap-1 px-3 font-semibold"
            >
              <Undo2 className="h-3.5 w-3.5" />
              되돌리기
            </button>
          </div>
        )}
      </div>

      <div className="grid shrink-0 grid-cols-[40px_repeat(4,minmax(0,1fr))_40px] gap-1.5 border-t border-zinc-200 bg-white px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <Button variant="ghost" className="h-14 px-0" aria-label="이전 소재" disabled={index === 0} onClick={() => goTo(index - 1)}>
          <ChevronLeft className="h-6 w-6" />
        </Button>
        {ACTIONS.map(({ status, icon: Icon, on, off }) => {
          const active = current?.triage_status === status;
          return (
            <Button
              key={status}
              variant={active ? on : off}
              className="h-14 flex-col gap-0.5 px-0 text-[13px] font-semibold"
              aria-pressed={active}
              disabled={!current}
              onClick={() => judge(status)}
            >
              <Icon className="h-5 w-5" />
              {status}
            </Button>
          );
        })}
        <Button
          variant="ghost"
          className="h-14 px-0"
          aria-label="다음 소재"
          disabled={index >= ids.length}
          onClick={() => {
            if (current) onSeen(current.id);
            goTo(index + 1);
          }}
        >
          <ChevronRight className="h-6 w-6" />
        </Button>
      </div>
    </section>
  );
}

interface DeckSlideProps {
  item: SnsItem;
  active: boolean;
  onUseTag: (item: SnsItem, useTag: UseTag) => void;
  onSaveMemo: (item: SnsItem, memo: string) => void;
  onInspect: (item: SnsItem) => void;
}

function DeckSlide({ item, active, onUseTag, onSaveMemo, onInspect }: DeckSlideProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const headRef = React.useRef<HTMLDivElement>(null);
  const [fitHeight, setFitHeight] = React.useState(0);
  const [memo, setMemo] = React.useState(item.memo || "");

  React.useEffect(() => setMemo(item.memo || ""), [item.memo]);

  React.useLayoutEffect(() => {
    const box = scrollRef.current;
    const head = headRef.current;
    if (!box || !head) return;
    const measure = () => setFitHeight(box.clientHeight - head.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(head);
    return () => ro.disconnect();
  }, []);

  const platform = item.platform === "threads" ? "Threads" : item.platform === "youtube" ? "YouTube" : "Instagram";

  return (
    <div
      ref={scrollRef}
      data-deck-id={item.id}
      inert={!active}
      className={cn(
        "absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-white",
        !active && "invisible"
      )}
    >
      <div ref={headRef} className="px-4 pb-1.5 pt-1">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="shrink-0 font-semibold text-zinc-900">{platform}</span>
          <span className="min-w-0 truncate">{item.author}</span>
          {item.clef && <span className="shrink-0">적합 {item.clef.fit_label}</span>}
          <span className="-mr-3 ml-auto flex shrink-0">
            <button
              type="button"
              onClick={() => onInspect(item)}
              aria-label="크게 보기"
              className="inline-flex h-10 w-10 items-center justify-center text-zinc-500"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <a
              href={item.canonical_url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="원문 열기"
              className="inline-flex h-10 w-10 items-center justify-center text-zinc-500"
            >
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </span>
        </div>
        <h2 className="line-clamp-2 break-keep text-base font-semibold leading-snug text-zinc-950">{item.title}</h2>
        <p className="mt-0.5 line-clamp-2 break-keep text-[13px] leading-snug text-zinc-600">{item.summary}</p>
      </div>

      <EmbedStage item={item} preload fitHeight={fitHeight} maxHeightClass="bg-zinc-50" />

      <div className="space-y-4 border-t border-zinc-100 px-4 pb-16 pt-4">
        <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-700">{item.content}</p>
        {item.clef?.fit_reason && <p className="text-xs text-zinc-500">판정 근거: {item.clef.fit_reason}</p>}
        <div role="group" aria-label="용도" className="flex gap-0.5 rounded-lg bg-zinc-100 p-0.5">
          {USE_TAGS.map((tag) => {
            const on = (item.use_tag || "소재") === tag;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => !on && onUseTag(item, tag)}
                className={cn(
                  "h-10 flex-1 rounded-md text-xs font-medium",
                  on ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600"
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>
        <div className="space-y-2">
          <textarea
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            rows={2}
            aria-label="메모"
            placeholder="메모"
            className="w-full resize-none rounded-lg border border-zinc-200 px-3 py-2 text-zinc-800 focus:border-zinc-900 focus:outline-none"
          />
          {memo.trim() !== (item.memo || "") && (
            <Button className="h-11 w-full" onClick={() => onSaveMemo(item, memo.trim())}>
              메모 저장
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
