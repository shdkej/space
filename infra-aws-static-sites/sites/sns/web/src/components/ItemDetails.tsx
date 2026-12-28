import * as React from "react";
import {
  ArrowUpRight,
  Check,
  Clapperboard,
  Copy,
  Maximize2,
  NotebookText,
  RefreshCw,
  Sparkles,
  StickyNote,
  TrendingUp,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { REEL_ROOM_URL, fitText, formatCount, itemTexts, platformName, ratioText } from "@/lib/itemView";
import { UsageToggle } from "@/components/UsageToggle";
import { cn } from "@/lib/utils";
import { USE_TAGS, type SnsItem, type UsageState, type UseTag } from "@/types";

export const FIT_DOT: Record<string, string> = {
  high: "bg-emerald-500",
  medium: "bg-amber-400",
  low: "bg-zinc-400",
};

const ICON_BUTTON = "inline-flex h-11 w-11 items-center justify-center text-zinc-600";

/** 본문에서 판정에 쓰인 문장을 칠해 보여준다 */
function Marked({ text, quote }: { text: string; quote: string }) {
  const at = quote ? text.indexOf(quote) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-[#ECDBA6]/50 text-inherit">{quote}</mark>
      {text.slice(at + quote.length)}
    </>
  );
}

/** 이름은 흐리게, 값은 진하게. 값 단위로만 줄이 바뀐다. */
export function Fact({ name, children, className }: { name?: string; children: React.ReactNode; className?: string }) {
  return (
    <span className="whitespace-nowrap">
      {name && <span className="text-zinc-500">{name} </span>}
      <span className={cn("font-medium tabular-nums", className)}>{children}</span>
    </span>
  );
}

interface ItemHeadProps {
  /** 몇 건 중 몇 번째인지 (예: 3/72) */
  position: string;
  item: SnsItem;
  isSeen: boolean;
  /** 작성자 이름이 길면 자르지 않고 줄을 바꾼다 */
  wrapAuthor?: boolean;
  onOpen?: (item: SnsItem) => void;
  onInspect: (item: SnsItem) => void;
}

export function ItemHead({ item, isSeen, position, wrapAuthor = false, onOpen, onInspect }: ItemHeadProps) {
  const texts = itemTexts(item);
  // 본문을 따로 보여주지 않는 소재는 제목이나 요약이 곧 본문이므로 여기에 칠한다
  const quote = !texts.content && texts.quoteKind === "mark" ? texts.quote : "";
  const body = (
    <>
      <span
        role="heading"
        aria-level={2}
        className="block break-keep text-[17px] font-semibold leading-[23px] text-zinc-950 [overflow-wrap:anywhere]"
      >
        <Marked text={texts.title} quote={texts.summary ? "" : quote} />
      </span>
      {texts.summary && (
        <span className="mt-0.5 block break-keep text-sm leading-5 text-zinc-700 [overflow-wrap:anywhere]">
          <Marked text={texts.summary} quote={quote} />
        </span>
      )}
    </>
  );
  return (
    <div className="px-4">
      <div className="flex min-h-10 items-center gap-1.5 text-xs text-zinc-600">
        <span className="shrink-0 font-semibold text-zinc-900">{platformName(item)}</span>
        <span className={cn("min-w-0", wrapAuthor ? "[overflow-wrap:anywhere]" : "truncate")}>{texts.author}</span>
        {isSeen && <Check aria-label="확인함" className="h-3 w-3 shrink-0" />}
        <span className="-my-0.5 -mr-3 ml-auto flex shrink-0 items-center">
          <span className="tabular-nums text-zinc-600">{position}</span>
          <button type="button" onClick={() => onInspect(item)} aria-label="크게 보기" className={ICON_BUTTON}>
            <Maximize2 className="h-4 w-4" />
          </button>
          <a href={item.canonical_url} target="_blank" rel="noopener noreferrer" aria-label="원문 열기" className={ICON_BUTTON}>
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </span>
      </div>
      {onOpen ? (
        <button type="button" onClick={() => onOpen(item)} className="block w-full text-left">
          {body}
        </button>
      ) : (
        body
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-2">
      <dt className="text-xs leading-5 text-zinc-500">{label}</dt>
      <dd className="flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-[13px] leading-5 text-zinc-900">{children}</dd>
    </div>
  );
}

function FilterChip({ name, value, on, onClick }: { name?: string; value: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "relative inline-flex h-9 max-w-full items-center gap-1 rounded-full border px-3 text-xs before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']",
        on ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-900"
      )}
    >
      <span className="truncate">
        {name && <span className={on ? "text-zinc-300" : "text-zinc-500"}>{name} </span>}
        <span className="font-medium">{value}</span>
      </span>
      {on && <X className="h-3 w-3 shrink-0" />}
    </button>
  );
}

export interface ItemDetailsProps {
  item: SnsItem;
  affinityBonus: number;
  isClefRunning: boolean;
  topic: string;
  category: string;
  sourceOrigin: string;
  onRunClef: (item: SnsItem) => void;
  onUseTag: (item: SnsItem, useTag: UseTag) => void;
  onUsage: (item: SnsItem, state: UsageState) => void;
  onSaveMemo: (item: SnsItem, memo: string) => void;
  onCopy: (item: SnsItem) => void;
  onFilterTopic: (item: SnsItem, topic: string) => void;
  onFilterCategory: (item: SnsItem, category: string) => void;
  onFilterSource: (item: SnsItem, source: "에이전트" | "수동저장") => void;
}

/** 1열 카드와 1건 보기가 함께 쓰는 전체 정보와 도구 */
export function ItemDetails({
  item,
  affinityBonus,
  isClefRunning,
  topic,
  category,
  sourceOrigin,
  onRunClef,
  onUseTag,
  onUsage,
  onSaveMemo,
  onCopy,
  onFilterTopic,
  onFilterCategory,
  onFilterSource,
}: ItemDetailsProps) {
  const [memoOpen, setMemoOpen] = React.useState(false);
  const [draft, setDraft] = React.useState(item.memo || "");
  React.useEffect(() => setDraft(item.memo || ""), [item.memo]);

  const { clef } = item;
  const texts = itemTexts(item);
  const isYouTube = item.platform === "youtube";
  const traits = (item.traits || "").split("·").map((t) => t.trim()).filter(Boolean);
  const hook = clef?.hook && !traits.includes(clef.hook) ? clef.hook : "";
  const ratio = ratioText(item);
  const source = item.source_origin === "에이전트" ? "에이전트" : "수동저장";
  const hasReason = !!clef && (!!clef.fit_reason || texts.quoteKind !== "none");
  const click = clef?.click && clef.click_code !== "unclear" ? clef.click : "";
  const risk = clef?.risk && clef.risk_code && clef.risk_code !== "none" ? clef.risk : "";
  const isBait = clef?.noise_code === "bait";
  const hasMaking = !!clef && !!(clef.originality || clef.effort || clef.best_format || click || risk || isBait);

  return (
    <div className="px-4">
      <dl className="space-y-2">
        <div className="relative">
          <Row label="판정">
            {clef ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", FIT_DOT[clef.fit] || "bg-zinc-400")} />
                  <Fact name="적합">{fitText(item)}</Fact>
                </span>
                {clef.suggest && <Fact name="추천">{clef.suggest}</Fact>}
                {affinityBonus > 0 && item.triage_status === "미판별" && (
                  <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-medium text-emerald-700">
                    <TrendingUp className="h-3 w-3" />
                    취향 유사
                  </span>
                )}
                <button
                  type="button"
                  disabled={isClefRunning}
                  onClick={() => onRunClef(item)}
                  aria-label="Clef 다시 판정"
                  className="-my-3 -mr-3 ml-auto inline-flex h-11 w-11 items-center justify-center text-zinc-600 disabled:opacity-40"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", isClefRunning && "animate-spin")} />
                </button>
              </>
            ) : (
              <Button variant="clef" className="h-11" disabled={isClefRunning} onClick={() => onRunClef(item)}>
                <Sparkles className={cn("h-3.5 w-3.5", isClefRunning && "animate-spin")} />
                {isClefRunning ? "Clef 판정 중..." : "Clef 판정"}
              </Button>
            )}
          </Row>
        </div>

        <Row label="수치">
          {item.views && <Fact name="조회">{formatCount(item.views)}</Fact>}
          {item.followers && <Fact name={isYouTube ? "구독" : "팔로워"}>{formatCount(item.followers)}</Fact>}
          {ratio && (
            <Fact className={(item.outlier_ratio ?? 0) >= 3 ? "font-semibold text-amber-800" : undefined}>{ratio}</Fact>
          )}
          {item.likes && <Fact name="좋아요">{formatCount(item.likes)}</Fact>}
          {item.comments && <Fact name="댓글">{formatCount(item.comments)}</Fact>}
          <Fact name="저장">{item.saved_date}</Fact>
        </Row>

        {(texts.content || item.captions) && (
          <div>
            <dt className="sr-only">내용</dt>
            <dd className="space-y-2 whitespace-pre-line py-0.5 text-sm leading-[22px] text-zinc-800 [overflow-wrap:anywhere]">
              {texts.content && (
                <p>
                  <Marked text={texts.content} quote={texts.quoteKind === "mark" ? texts.quote : ""} />
                </p>
              )}
              {item.captions && (
                <p>
                  <span className="block text-xs text-zinc-500">첫 30초 자막</span>
                  {item.captions}
                </p>
              )}
            </dd>
          </div>
        )}

        {hasReason && (
          <Row label="근거">
            <span>
              {clef?.fit_reason_code === "low_evidence" && <span className="font-semibold text-amber-800">근거 부족 </span>}
              {clef?.fit_reason && <>{clef.fit_reason} </>}
              {texts.quoteKind === "mark" && <mark className="whitespace-nowrap bg-[#ECDBA6]/50 px-1 text-xs leading-5 text-zinc-700">본문 표시</mark>}
              {texts.quoteKind === "full" && <span className="text-zinc-600">본문 전체 인용</span>}
            </span>
            {texts.quoteKind === "separate" && <span className="basis-full text-zinc-700">“{texts.quote}”</span>}
          </Row>
        )}

        {hasMaking && (
          <Row label="제작">
            {clef?.originality && <Fact name="신선도">{clef.originality}</Fact>}
            {clef?.effort && <Fact name="제작">{clef.effort}</Fact>}
            {clef?.best_format && <Fact name="추천포맷">{clef.best_format}</Fact>}
            {click && <Fact name="클릭">{click}</Fact>}
            {risk && <Fact name="이탈" className="text-amber-800">{risk}</Fact>}
            {isBait && <Fact className="font-semibold text-rose-700">홍보·미끼 주의</Fact>}
          </Row>
        )}

        {(traits.length > 0 || hook || item.format) && (
          <Row label="특징">
            {traits.map((t) => (
              <span key={t}>{t}</span>
            ))}
            {hook && <Fact name="훅">{hook}</Fact>}
            {item.format && <Fact name="형식">{item.format}</Fact>}
          </Row>
        )}

        {item.memo && !memoOpen && (
          <Row label="메모">
            <button
              type="button"
              onClick={() => setMemoOpen(true)}
              className="-my-3 min-h-11 w-full whitespace-pre-line py-3 text-left [overflow-wrap:anywhere]"
            >
              {item.memo}
            </button>
          </Row>
        )}
      </dl>

      <div className="mt-3 flex flex-wrap gap-x-1.5 gap-y-2" role="group" aria-label="이 값으로 모아 보기">
        {clef?.topic && (
          <FilterChip name="주제" value={clef.topic} on={topic === clef.topic} onClick={() => onFilterTopic(item, clef.topic)} />
        )}
        {item.category && (
          <FilterChip
            name="분류"
            value={item.category}
            on={category === item.category}
            onClick={() => onFilterCategory(item, item.category)}
          />
        )}
        <FilterChip
          value={source === "에이전트" ? "자동수집" : "내 저장"}
          on={sourceOrigin === source}
          onClick={() => onFilterSource(item, source)}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-y-1 min-[375px]:flex-nowrap">
        <div
          role="group"
          aria-label="용도"
          className="grid h-11 w-full grid-cols-[48fr_64fr_48fr] rounded-lg bg-zinc-100 p-0.5 min-[375px]:w-[164px]"
        >
          {USE_TAGS.map((tag) => {
            const on = (item.use_tag || "소재") === tag;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => !on && onUseTag(item, tag)}
                className={cn(
                  "h-10 rounded-md text-xs",
                  on ? "bg-white font-semibold text-zinc-950 shadow-sm" : "font-medium text-zinc-600"
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>
        <div className="-mr-2 flex">
          <Tool icon={StickyNote} label="메모" pressed={memoOpen} onClick={() => setMemoOpen((v) => !v)} />
          <Tool icon={Copy} label="복사" onClick={() => onCopy(item)} />
          {(item.triage_status === "채택" || isYouTube) && <Tool icon={Clapperboard} label="릴룸" href={REEL_ROOM_URL} />}
          {item.notion_url && <Tool icon={NotebookText} label="Notion" href={item.notion_url} />}
        </div>
      </div>

      <UsageToggle item={item} onChange={onUsage} className="mt-2" />

      {memoOpen && (
        <div className="mt-2 space-y-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            autoFocus
            aria-label="메모"
            placeholder="이 소재를 어떤 각도로 변형할지 남겨 두세요"
            className="w-full resize-none rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              className="h-11"
              onClick={() => {
                setDraft(item.memo || "");
                setMemoOpen(false);
              }}
            >
              취소
            </Button>
            <Button
              className="h-11"
              onClick={() => {
                onSaveMemo(item, draft.trim());
                setMemoOpen(false);
              }}
            >
              메모 저장
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Tool({
  icon: Icon,
  label,
  href,
  pressed,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  href?: string;
  pressed?: boolean;
  onClick?: () => void;
}) {
  const className = cn(
    "inline-flex h-11 w-11 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] leading-none text-zinc-700",
    pressed && "bg-zinc-100"
  );
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      <Icon className="h-4 w-4" />
      {label}
    </a>
  ) : (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={className}>
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}
