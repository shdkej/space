import * as React from "react";
import { Check, Maximize2 } from "lucide-react";
import { EmbedStage } from "@/components/EmbedStage";
import { FIT_DOT, Fact, ItemHead } from "@/components/ItemDetails";
import { TriageButtons } from "@/components/TriageControls";
import { fitText, formatCount, itemTexts, platformName, ratioText, youTubeId } from "@/lib/itemView";
import { cn } from "@/lib/utils";
import type { SnsItem, TriageStatus } from "@/types";

/** 앱 줄 56 + 메뉴 줄 52. 이보다 위는 가려져 보이지 않는다. */
const TOOLBAR_BOTTOM = 108;

interface ListItemProps {
  item: SnsItem;
  isSeen: boolean;
  onOpen: (item: SnsItem) => void;
  onTriage: (item: SnsItem, status: TriageStatus) => void;
}

interface MobileCardProps extends ListItemProps {
  position: string;
  onInspect: (item: SnsItem) => void;
  /** 전체 정보와 도구 (ItemDetails) */
  children: React.ReactNode;
}

/** 1열 카드. 판별 버튼을 콘텐츠와 정보 사이에 두어 어느 쪽을 보고 있어도 바로 누를 수 있다. */
export function MobileCard({ item, isSeen, position, onOpen, onInspect, onTriage, children }: MobileCardProps) {
  const isMeta = item.platform !== "youtube" && item.oembed_ok && !!item.oembed_html;
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [embed, setEmbed] = React.useState({ ready: false, overflowing: false });

  React.useEffect(() => {
    const box = boxRef.current;
    const content = box?.firstElementChild;
    if (!isMeta || !content) return;
    // 임베드는 늦게 불러와지고 스스로 높이를 바꾼다. 그 전까지는 자리를 미리 잡아 둔다.
    const measure = () => {
      const frame = content.querySelector("iframe");
      const ready = !!frame && frame.offsetHeight > 80;
      const overflowing = ready && content.scrollHeight > content.clientHeight + 4;
      setEmbed((prev) => (prev.ready === ready && prev.overflowing === overflowing ? prev : { ready, overflowing }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    const mo = new MutationObserver(measure);
    mo.observe(content, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "height"] });
    measure();
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [isMeta]);

  React.useEffect(() => {
    const box = boxRef.current;
    if (!isMeta || !box) return;
    // 이미 지나간 임베드의 높이가 바뀌면 보고 있던 판별 버튼이 손가락 밑에서 움직인다. 바뀐 만큼 스크롤을 되돌린다.
    let prev = box.offsetHeight;
    const ro = new ResizeObserver(() => {
      const height = box.offsetHeight;
      if (prev && height && height !== prev && box.getBoundingClientRect().top + prev <= TOOLBAR_BOTTOM) {
        window.scrollBy({ top: height - prev, behavior: "instant" });
      }
      prev = height;
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [isMeta]);

  return (
    <article data-id={item.id} className="scroll-mt-[108px] bg-white pb-3 pt-2">
      <ItemHead item={item} isSeen={isSeen} position={position} onOpen={onOpen} onInspect={onInspect} />

      <div ref={boxRef} className="relative mt-2.5">
        <EmbedStage item={item} bare maxHeightClass={isMeta ? (embed.ready ? "max-h-[360px]" : "h-[360px]") : ""} />
        {embed.overflowing && (
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="absolute inset-x-0 -bottom-px flex h-16 items-end justify-center bg-gradient-to-t from-white via-white/85 to-transparent pb-1 text-xs font-semibold text-zinc-800"
          >
            <span className="inline-flex items-center gap-1.5">
              <Maximize2 className="h-3.5 w-3.5" />
              전체 보기
            </span>
          </button>
        )}
      </div>

      <TriageButtons item={item} onTriage={onTriage} className="mt-2 px-3" />
      <div className="mt-3">{children}</div>
    </article>
  );
}

function Source({ item, isSeen, position }: { item: SnsItem; isSeen: boolean; position?: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs leading-4 text-zinc-600">
      <span className="shrink-0 font-semibold text-zinc-900">{platformName(item)}</span>
      <span className="min-w-0 truncate">{itemTexts(item).author}</span>
      {isSeen && <Check aria-label="확인함" className="h-3 w-3 shrink-0" />}
      {item.triage_status === "채택" && item.use_state === "사용함" && (
        <span className="shrink-0 font-semibold text-zinc-900">사용함</span>
      )}
      {position && <span className="ml-auto shrink-0 pl-1 tabular-nums">{position}</span>}
    </span>
  );
}

function Verdict({ item, short = false }: { item: SnsItem; short?: boolean }) {
  if (!item.clef) return <span className="text-zinc-600">판정 전</span>;
  return (
    <>
      <span className="inline-flex items-center gap-1.5">
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", FIT_DOT[item.clef.fit] || "bg-zinc-400")} />
        <Fact name={short ? undefined : "적합"}>{fitText(item)}</Fact>
      </span>
      {item.clef.suggest && <Fact name="추천">{item.clef.suggest}</Fact>}
    </>
  );
}

function Reach({ item }: { item: SnsItem }) {
  const ratio = ratioText(item);
  return (
    <>
      {item.views ? (
        <Fact name="조회">{formatCount(item.views)}</Fact>
      ) : (
        item.likes && <Fact name="좋아요">{formatCount(item.likes)}</Fact>
      )}
      {ratio && <Fact className={(item.outlier_ratio ?? 0) >= 3 ? "font-semibold text-amber-800" : undefined}>{ratio}</Fact>}
    </>
  );
}

function Thumb({ item, className }: { item: SnsItem; className?: string }) {
  return (
    <img
      src={`https://i.ytimg.com/vi/${youTubeId(item)}/mqdefault.jpg`}
      alt=""
      loading="lazy"
      className={cn("aspect-video bg-zinc-200 object-cover", className)}
    />
  );
}

/** 목록 보기의 한 줄. 여러 소재를 글로 빠르게 비교한다. */
export function MobileRow({ item, isSeen, position, onOpen, onTriage }: ListItemProps & { position: string }) {
  const texts = itemTexts(item);
  return (
    <article data-id={item.id} className="scroll-mt-[108px] border-b border-zinc-200 bg-white px-3 py-2.5">
      <button type="button" onClick={() => onOpen(item)} className="block w-full text-left">
        <span className="flex gap-3">
          <span className="min-w-0 flex-1">
            <Source item={item} isSeen={isSeen} position={position} />
            <span className="mt-1 line-clamp-2 break-keep text-[15px] font-semibold leading-5 text-zinc-950 [overflow-wrap:anywhere]">
              {texts.title}
            </span>
            {(texts.summary || texts.content) && (
              <span className="mt-0.5 line-clamp-2 break-keep text-[13px] leading-[18px] text-zinc-700 [overflow-wrap:anywhere]">
                {texts.summary || texts.content}
              </span>
            )}
          </span>
          {item.platform === "youtube" && <Thumb item={item} className="mt-5 h-[54px] w-24 shrink-0 rounded-md" />}
        </span>
        <span className="mt-1 flex h-[18px] flex-wrap gap-x-3 overflow-hidden text-xs leading-[18px] text-zinc-900">
          <Verdict item={item} />
          {item.clef?.topic && <Fact>{item.clef.topic}</Fact>}
          <Reach item={item} />
        </span>
      </button>
      <TriageButtons item={item} onTriage={onTriage} className="mt-2" />
    </article>
  );
}

/** 2열 칸. 높이를 고정해 좌우 칸의 제목과 버튼이 같은 줄에 온다. */
export function MobileTile({ item, isSeen, onOpen, onTriage }: ListItemProps) {
  const texts = itemTexts(item);
  const body = item.content || item.summary;
  const showEmbed = item.platform === "instagram" && item.oembed_ok && !!item.oembed_html;
  return (
    <article data-id={item.id} className="relative min-w-0 scroll-mt-[116px] overflow-hidden rounded-lg bg-white pb-0.5">
      <div className="px-2 py-2">
        <Source item={item} isSeen={isSeen} />
      </div>
      <div className="h-[204px] overflow-hidden" inert>
        {showEmbed ? (
          <EmbedStage item={item} tile maxHeightClass="h-[204px]" />
        ) : item.platform === "youtube" ? (
          <>
            <Thumb item={item} className="w-full" />
            <p className="mx-2 mt-2 line-clamp-5 min-[480px]:line-clamp-2 text-xs leading-4 text-zinc-700 [overflow-wrap:anywhere]">{body}</p>
          </>
        ) : (
          <p className="mx-2 line-clamp-[10] whitespace-pre-line text-[13px] leading-[19px] text-zinc-800 [overflow-wrap:anywhere]">
            {body}
          </p>
        )}
      </div>
      <div className="px-2 pb-2 pt-2 text-xs leading-[18px] text-zinc-900">
        <h2 className="mb-1 line-clamp-2 h-[38px] break-keep text-sm font-semibold leading-[19px] text-zinc-950 [overflow-wrap:anywhere]">
          {texts.title}
        </h2>
        <p className="flex h-[18px] flex-wrap gap-x-2 overflow-hidden">
          <Verdict item={item} short />
        </p>
        <p className="flex h-[18px] flex-wrap gap-x-2 overflow-hidden">
          <Reach item={item} />
        </p>
      </div>
      {/* 임베드가 탭을 가져가지 않도록 버튼 위쪽 전체를 덮는다 */}
      <button
        type="button"
        aria-label={`${texts.title} 1건으로 보기`}
        onClick={() => onOpen(item)}
        className="absolute inset-x-0 bottom-[96px] top-0 min-[375px]:bottom-[48px]"
      />
      <TriageButtons item={item} onTriage={onTriage} narrow className="px-0.5" />
    </article>
  );
}
