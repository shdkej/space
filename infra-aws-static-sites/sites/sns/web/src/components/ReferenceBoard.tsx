import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { ViewMenu } from "@/components/ViewMenu";
import { platformName, youTubeId } from "@/lib/itemView";
import { useBackToClose, useMediaQuery } from "@/lib/mobile";
import { cn } from "@/lib/utils";
import type { SnsItem } from "@/types";

const IMAGE_ORIGIN = "https://img.shdkej.com/";
const PAGE_SIZE = 60;
const ALL = "전체";
const UNSORTED = "미분류";

type Source = "all" | "sns" | "image";
const SOURCES: { value: Source; label: string }[] = [
  { value: "all", label: "모두" },
  { value: "sns", label: "SNS" },
  { value: "image", label: "이미지" },
];

interface ReferencePayload {
  categories: string[];
  items: Record<string, string>;
  images: { key: string; uploaded: string }[];
  archive_ok: boolean;
}

/** SNS 글과 아카이브 사진을 같은 모양으로 다룬다. */
interface Reference {
  id: string;
  image: string;
  title: string;
  date: string;
  item?: SnsItem;
}

function fromItem(item: SnsItem): Reference {
  return {
    id: `sns:${item.id}`,
    image:
      item.platform === "youtube"
        ? `https://i.ytimg.com/vi/${youTubeId(item)}/mqdefault.jpg`
        : `/data/ref-thumbs/${item.id}`,
    title: item.title,
    date: item.saved_date || "",
    item,
  };
}

function Picture({ reference, large }: { reference: Reference; large?: boolean }) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [reference.image]);
  if (failed) {
    return (
      <span className={cn("flex items-center bg-zinc-100 p-4 text-left text-sm font-medium leading-relaxed text-zinc-900", large ? "min-h-48 w-full justify-center" : "min-h-32")}>
        {reference.item ? reference.title : "사진을 불러오지 못했어요."}
      </span>
    );
  }
  return (
    <img
      src={reference.image}
      alt={reference.title}
      loading={large ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
      onLoad={(e) => {
        // 유튜브는 없는 영상에 120px 폭의 회색 그림을 준다
        if (reference.item?.platform === "youtube" && e.currentTarget.naturalWidth <= 120) setFailed(true);
      }}
      className={large ? "max-h-full max-w-full rounded-lg object-contain" : "block min-h-16 w-full"}
    />
  );
}

interface ReferenceBoardProps {
  items: SnsItem[];
  itemsLoading: boolean;
  ownerPin: string;
  onRequirePin: () => void;
  showToast: (msg: string) => void;
}

export function ReferenceBoard({ items, itemsLoading, ownerPin, onRequirePin, showToast }: ReferenceBoardProps) {
  const [data, setData] = React.useState<ReferencePayload | null>(null);
  const [error, setError] = React.useState(false);
  const [category, setCategory] = React.useState(ALL);
  const [source, setSource] = React.useState<Source>("all");
  const [limit, setLimit] = React.useState(PAGE_SIZE);
  // 열어 둔 동안에는 분류를 바꿔도 이전·다음 순서가 바뀌지 않게 목록을 고정한다
  const [open, setOpen] = React.useState<{ ids: string[]; index: number } | null>(null);
  const openerRef = React.useRef<HTMLElement | null>(null);

  const isWide = useMediaQuery("(min-width: 1280px)");
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const isTablet = useMediaQuery("(min-width: 640px)");
  const columnCount = isWide ? 6 : isDesktop ? 5 : isTablet ? 3 : 2;

  const load = React.useCallback(async () => {
    setError(false);
    try {
      const res = await fetch("/api/references", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setError(true);
    }
  }, []);
  React.useEffect(() => {
    load();
  }, [load]);

  const references = React.useMemo(() => {
    const images: Reference[] = (data?.images || []).map((row) => ({
      id: `img:${row.key}`,
      image: IMAGE_ORIGIN + row.key,
      title: "이미지 아카이브 사진",
      date: row.uploaded,
    }));
    return [...items.map(fromItem), ...images].sort((a, b) => b.date.localeCompare(a.date));
  }, [data, items]);
  const byId = React.useMemo(() => new Map(references.map((r) => [r.id, r])), [references]);

  const inSource = references.filter((r) => source === "all" || (source === "sns") === !!r.item);
  const saved = data?.items || {};
  // 소재함에서 용도를 '레퍼런스'로 정한 글은 분류 전이라도 전체에 나온다
  const marked = (r: Reference) => r.item?.use_tag === "레퍼런스";
  const groups: Record<string, Reference[]> = {
    [ALL]: inSource.filter((r) => saved[r.id] || marked(r)),
    [UNSORTED]: inSource.filter((r) => !saved[r.id]).sort((a, b) => Number(marked(b)) - Number(marked(a))),
  };
  for (const name of data?.categories || []) groups[name] = inSource.filter((r) => saved[r.id] === name);
  const tabs = [ALL, ...(data?.categories || []), UNSORTED];
  const visible = groups[category] || [];
  const shown = visible.slice(0, limit);
  const columns = Array.from({ length: columnCount }, (_, c) => shown.filter((_, i) => i % columnCount === c));

  const select = (next: { category?: string; source?: Source }) => {
    if (next.category) setCategory(next.category);
    if (next.source) setSource(next.source);
    setLimit(PAGE_SIZE);
    window.scrollTo({ top: 0 });
  };

  const current = open ? byId.get(open.ids[open.index]) : undefined;
  const move = (step: number) =>
    setOpen((o) => (o && o.ids[o.index + step] ? { ...o, index: o.index + step } : o));
  useBackToClose(!isDesktop && !!current, () => setOpen(null));

  const classify = async (reference: Reference, next: string) => {
    if (!ownerPin) {
      setOpen(null);
      onRequirePin();
      showToast("분류를 저장하려면 오너 PIN을 입력해 주세요.");
      return;
    }
    const before = saved[reference.id] || "";
    const apply = (value: string) =>
      setData((d) => {
        if (!d) return d;
        const rest = { ...d.items };
        if (value) rest[reference.id] = value;
        else delete rest[reference.id];
        return { ...d, items: rest };
      });
    apply(next);
    try {
      const res = await fetch("/api/references", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Owner-Pin": ownerPin },
        body: JSON.stringify({ id: reference.id, category: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "");
      showToast(next ? `'${next}'에 넣었어요.` : "레퍼런스에서 뺐어요.");
    } catch (err) {
      apply(before);
      showToast(`저장하지 못했어요. ${err instanceof Error ? err.message : ""}`.trim());
    }
  };

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-24 text-center text-sm text-zinc-800">
        <p>레퍼런스를 불러오지 못했어요.</p>
        <button type="button" onClick={load} className="h-11 rounded-lg bg-zinc-900 px-4 font-semibold text-white">
          다시 불러오기
        </button>
      </div>
    );
  }

  const footerButton =
    "inline-flex h-11 items-center justify-center gap-1 rounded-lg text-sm font-semibold text-zinc-950 transition hover:bg-zinc-950/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30";

  return (
    <main className="px-2 pb-16 pt-2 lg:px-4">
      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="분류" className="no-scrollbar -mx-2 flex gap-1 overflow-x-auto px-2 lg:mx-0 lg:px-0">
          {tabs.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={category === name}
              onClick={() => select({ category: name })}
              className={cn(
                "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:h-9",
                category === name ? "bg-zinc-900 font-semibold text-white" : "font-medium text-zinc-700 hover:bg-zinc-950/[0.06]"
              )}
            >
              {name}
              {data && !itemsLoading && <span className="text-[11px] tabular-nums">{groups[name].length}</span>}
            </button>
          ))}
        </div>
        <ViewMenu
          value={source}
          options={SOURCES}
          onChange={(v) => select({ source: v })}
          className="w-full shrink-0 sm:w-56"
        />
      </div>

      {data && !data.archive_ok && (
        <p role="status" className="mb-3 text-[13px] text-zinc-700">
          이미지 아카이브에 연결하지 못해, 이미 분류한 사진만 보여 드려요.
        </p>
      )}

      {!data || itemsLoading ? (
        <p role="status" className="py-24 text-center text-sm text-zinc-700">
          레퍼런스를 불러오는 중이에요.
        </p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-24 text-center text-sm text-zinc-800">
          <p>여기에는 아직 레퍼런스가 없어요.</p>
          {category !== UNSORTED && (
            <button
              type="button"
              onClick={() => select({ category: UNSORTED })}
              className="h-11 rounded-lg bg-zinc-900 px-4 font-semibold text-white"
            >
              미분류에서 고르기
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2 lg:gap-3">
            {columns.map((column, c) => (
              <div key={c} className="flex min-w-0 flex-1 flex-col gap-2 lg:gap-3">
                {column.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={(e) => {
                      openerRef.current = e.currentTarget;
                      setOpen({ ids: visible.map((v) => v.id), index: visible.indexOf(r) });
                    }}
                    className="relative block w-full overflow-hidden rounded-xl border border-zinc-950/[0.08] bg-zinc-100 text-left transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Picture reference={r} />
                    {r.item && (
                      // Threads 그림에는 이미 로고가 있어 글을 가리지 않게 이름을 숨긴다
                      <span
                        className={
                          r.item.platform === "threads"
                            ? "sr-only"
                            : "absolute bottom-1.5 left-1.5 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-900"
                        }
                      >
                        {platformName(r.item)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
          {visible.length > limit && (
            <div className="flex justify-center pt-6">
              <button
                type="button"
                onClick={() => setLimit((n) => n + PAGE_SIZE)}
                className="h-11 rounded-lg bg-zinc-950/[0.06] px-5 text-sm font-semibold text-zinc-950 hover:bg-zinc-950/[0.1]"
              >
                {visible.length - limit}개 더 보기
              </button>
            </div>
          )}
        </>
      )}

      <DialogPrimitive.Root open={!!current} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-white/40 backdrop-blur-[5px]" />
          {current && open && (
            <DialogPrimitive.Content
              aria-describedby={undefined}
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                openerRef.current?.focus({ preventScroll: true });
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") move(-1);
                if (e.key === "ArrowRight") move(1);
              }}
              className="glass-dialog fixed inset-x-0 bottom-0 z-50 flex h-[94dvh] flex-col rounded-t-2xl focus:outline-none lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:h-[calc(100dvh-3rem)] lg:w-[min(920px,calc(100vw-4rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-2xl"
            >
              <div className="flex min-h-0 flex-1 items-center justify-center p-3 lg:p-5">
                <Picture reference={current} large />
              </div>
              <div className="shrink-0 space-y-2 px-3 pb-2 lg:px-5">
                <div className="flex min-h-11 items-center justify-between gap-3">
                  <DialogPrimitive.Title className="line-clamp-2 text-sm font-semibold text-zinc-950">
                    {current.title}
                  </DialogPrimitive.Title>
                  <a
                    href={current.item ? current.item.canonical_url || current.item.original_url : current.image}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-zinc-950 hover:bg-zinc-950/[0.07]"
                  >
                    {current.item ? `${platformName(current.item)}에서 보기` : "원본 보기"}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
                {/* 고른 분류를 다시 누르면 레퍼런스에서 빠진다 */}
                <div role="group" aria-label="분류 바꾸기" className="grid grid-cols-6 gap-1.5 lg:grid-cols-5">
                  {data?.categories.map((name, i) => {
                    const on = saved[current.id] === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={on}
                        title={on ? "다시 누르면 빼요" : undefined}
                        onClick={() => classify(current, on ? "" : name)}
                        className={cn(
                          "h-11 whitespace-nowrap rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:col-span-1",
                          i < 3 ? "col-span-2" : "col-span-3",
                          on ? "bg-zinc-900 font-semibold text-white" : "bg-white/80 font-medium text-zinc-900 hover:bg-white"
                        )}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="mx-auto grid w-full max-w-sm shrink-0 grid-cols-3 gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button type="button" className={footerButton} disabled={open.index === 0} onClick={() => move(-1)}>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  이전
                </button>
                <DialogPrimitive.Close className={footerButton}>닫기</DialogPrimitive.Close>
                <button
                  type="button"
                  className={footerButton}
                  disabled={open.index >= open.ids.length - 1}
                  onClick={() => move(1)}
                >
                  다음
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </DialogPrimitive.Content>
          )}
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </main>
  );
}
