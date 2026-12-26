import * as React from "react";
import { ArrowUpRight, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmbedStage } from "@/components/EmbedStage";
import { TRIAGE_ACTIONS } from "@/components/MobileDeck";
import type { SnsItem, TriageStatus } from "@/types";

interface MobileCardProps {
  item: SnsItem;
  onOpen: (item: SnsItem) => void;
  onTriage: (item: SnsItem, status: TriageStatus) => void;
}

/**
 * 모바일 목록 카드. 고르는 데 필요한 제목·요약·콘텐츠·판별 버튼만 둔다.
 * 본문, 판정 근거, 용도, 메모는 제목을 눌러 여는 한 장씩 보기에 있다.
 */
export const MobileCard = React.memo(function MobileCard({ item, onOpen, onTriage }: MobileCardProps) {
  const isYouTube = item.platform === "youtube";
  const clipped = !isYouTube && item.oembed_ok && !!item.oembed_html;
  // "Threads의 이름(@계정)님"은 임베드에 있는 작성자를 되풀이할 뿐이다
  const autoTitle = /^Threads의 .+님$/.test(item.title.trim()) && !!item.summary;
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = React.useState(false);

  React.useEffect(() => {
    const box = boxRef.current;
    const content = box?.firstElementChild;
    if (!clipped || !box || !content) return;
    // 임베드는 늦게 불러와지고 스스로 높이를 바꾼다
    const measure = () => setOverflowing(content.scrollHeight > content.clientHeight + 4);
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    const mo = new MutationObserver(measure);
    mo.observe(content, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "height"] });
    measure();
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [clipped]);

  return (
    <article data-id={item.id} className="bg-white pb-3 pt-3">
      <div className="flex items-start gap-1 pl-4 pr-1">
        <button type="button" onClick={() => onOpen(item)} className="min-w-0 flex-1 pb-2.5 text-left">
          <span className="line-clamp-2 break-keep text-base font-semibold leading-snug text-zinc-950">{autoTitle ? item.summary : item.title}</span>
          {!autoTitle && (
            <span className="mt-0.5 line-clamp-2 break-keep text-[13px] leading-snug text-zinc-600">{item.summary}</span>
          )}
        </button>
        <a
          href={item.canonical_url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="원문 열기"
          className="-mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center text-zinc-500"
        >
          <ArrowUpRight className="h-4 w-4" />
        </a>
      </div>

      <div ref={boxRef} className="relative">
        <EmbedStage item={item} bare maxHeightClass={clipped ? "max-h-[400px]" : ""} />
        {overflowing && (
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="absolute inset-x-0 bottom-0 flex h-16 items-end justify-center bg-gradient-to-t from-white via-white/85 to-transparent pb-1 text-xs font-semibold text-zinc-800"
          >
            <span className="inline-flex items-center gap-1.5">
              <Maximize2 className="h-3.5 w-3.5" />
              전체 보기
            </span>
          </button>
        )}
      </div>

      <div className="mt-2.5 grid grid-cols-4 gap-1.5 px-3">
        {TRIAGE_ACTIONS.map(({ status, icon: Icon, on, off }) => {
          const active = item.triage_status === status;
          return (
            <Button
              key={status}
              className="h-11 gap-1 px-0 text-[13px] font-semibold"
              variant={active ? on : off}
              aria-pressed={active}
              onClick={() => onTriage(item, active ? "미판별" : status)}
            >
              <Icon className="h-4 w-4" />
              {status}
            </Button>
          );
        })}
      </div>
    </article>
  );
});
