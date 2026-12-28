import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmbedStage } from "@/components/EmbedStage";
import { ItemHead } from "@/components/ItemDetails";
import { TAP_GUARD_MS, TRIAGE_ACTIONS, UndoBar, type UndoEntry } from "@/components/TriageControls";
import { cn } from "@/lib/utils";
import type { SnsItem, TriageStatus } from "@/types";

interface MobileDeckProps {
  /** 처음 열 때의 순서를 고정한다. 판별한 소재도 이전 버튼으로 되돌아볼 수 있다. */
  initialIds: string[];
  startId?: string;
  /** 보고 있는 용도. 다른 용도로 바꾼 소재는 바로 빠지고 다음 소재가 나온다. */
  useTag: string;
  /** 적용 중인 사용 여부 필터. 채택 탭 밖에서는 "all" */
  usageFilter: string;
  items: SnsItem[];
  synced: boolean;
  isSeen: (id: string) => boolean;
  /** 전체 정보와 도구 (ItemDetails) */
  renderDetails: (item: SnsItem) => React.ReactNode;
  /** ids는 지금 소재부터 끝까지의 순서 */
  onPosition: (ids: string[], index: number, total: number) => void;
  onSeen: (id: string) => void;
  onTriage: (item: SnsItem, status: TriageStatus) => void;
  onInspect: (item: SnsItem) => void;
  onShowList: () => void;
}

export function MobileDeck({
  initialIds,
  startId,
  useTag,
  usageFilter,
  items,
  synced,
  isSeen,
  renderDetails,
  onPosition,
  onSeen,
  onTriage,
  onInspect,
  onShowList,
}: MobileDeckProps) {
  const [order] = React.useState(initialIds);
  const [index, setIndex] = React.useState(() => Math.max(0, startId ? initialIds.indexOf(startId) : 0));
  const [undo, setUndo] = React.useState<UndoEntry | null>(null);
  const lastMoveRef = React.useRef(0);

  const byId = React.useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const ids = React.useMemo(
    () =>
      order.filter((id) => {
        const item = byId.get(id);
        return (
          item &&
          (useTag === "all" || (item.use_tag || "소재") === useTag) &&
          (usageFilter === "all" || (item.use_state || "사용 전") === usageFilter)
        );
      }),
    [order, byId, useTag, usageFilter]
  );
  const current = byId.get(ids[index]);

  React.useLayoutEffect(() => {
    onPosition(ids.slice(index), index, ids.length);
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
    if (ids.includes(undo.id)) goTo(ids.indexOf(undo.id));
    setUndo(null);
  };

  // 앞뒤 소재를 미리 불러와 누르자마자 보이게 한다
  const windowIds = ids.slice(Math.max(0, index - 1), index + 3);

  return (
    <section
      aria-label="한 장씩 판별"
      // 사파리 주소창은 100vh 안쪽을 덮는다. 보이는 화면 아래에 직접 붙인다.
      className="fixed inset-x-0 inset-y-0 z-20 mx-auto flex max-w-[600px] flex-col bg-white"
    >
      {/* 카드는 화면 전체를 쓰고, 위아래 메뉴는 그 위에 떠 있다 */}
      <div className="relative min-h-0 flex-1">
        {windowIds.map((id) => {
          const item = byId.get(id);
          return item ? (
            <DeckSlide
              key={id}
              item={item}
              active={id === ids[index]}
              isSeen={isSeen(id)}
              position={`${ids.indexOf(id) + 1}/${ids.length}`}
              onInspect={onInspect}
            >
              {renderDetails(item)}
            </DeckSlide>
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
          <UndoBar entry={undo} synced={synced} onUndo={handleUndo} className="absolute inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10" />
        )}
      </div>

      <div className="float-panel absolute inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 grid grid-cols-[36px_repeat(4,minmax(0,1fr))_36px] gap-1.5 rounded-2xl p-1.5">
        <Button variant="ghost" className="h-14 px-0" aria-label="이전 소재" disabled={index === 0} onClick={() => goTo(index - 1)}>
          <ChevronLeft className="h-6 w-6" />
        </Button>
        {TRIAGE_ACTIONS.map(({ status, icon: Icon, on, off }) => {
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
  position: string;
  item: SnsItem;
  active: boolean;
  isSeen: boolean;
  onInspect: (item: SnsItem) => void;
  children: React.ReactNode;
}

/** 콘텐츠 아래로 이만큼은 비워, 정보가 더 있다는 것이 보이게 한다 */
const INFO_PEEK = 40;
/** 떠 있는 위 메뉴(108px)와 판별 버튼 줄(76px)이 가리는 높이 */
const MENU_INSET = 108 + 76;

function DeckSlide({ item, active, isSeen, position, onInspect, children }: DeckSlideProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const headRef = React.useRef<HTMLDivElement>(null);
  const [fitHeight, setFitHeight] = React.useState(0);

  React.useLayoutEffect(() => {
    const box = scrollRef.current;
    const head = headRef.current;
    if (!box || !head) return;
    const measure = () => setFitHeight(box.clientHeight - head.offsetHeight - INFO_PEEK - MENU_INSET);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(head);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={scrollRef}
      data-deck-id={item.id}
      inert={!active}
      className={cn(
        "absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-white pt-[108px]",
        !active && "invisible"
      )}
    >
      <div ref={headRef} className="pb-1.5 pt-1">
        <ItemHead item={item} isSeen={isSeen} position={position} wrapAuthor onInspect={onInspect} />
      </div>
      <EmbedStage item={item} preload fitHeight={fitHeight} bare maxHeightClass="" />
      <div className="pb-36 pt-3">{children}</div>
    </div>
  );
}
