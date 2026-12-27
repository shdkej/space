import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowUpRight, ChevronLeft, ChevronRight, ImagePlus, Search } from "lucide-react";
import { PhotoTools } from "@/components/PhotoTools";
import { ViewMenu } from "@/components/ViewMenu";
import { platformName, youTubeId } from "@/lib/itemView";
import { useBackToClose, useMediaQuery } from "@/lib/mobile";
import { shrinkPhoto } from "@/lib/photo";
import { ownerFetch } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { SnsItem } from "@/types";

const IMAGE_ORIGIN = "https://img.shdkej.com/";
const PAGE_SIZE = 60;
const ALL = "전체";
const UNSORTED = "미분류";
const SUGGEST_BATCH = 20;

type Source = "all" | "sns" | "image";
const SOURCES: { value: Source; label: string }[] = [
  { value: "all", label: "모두" },
  { value: "sns", label: "SNS" },
  { value: "image", label: "이미지" },
];

interface Photo {
  note?: string;
  // 이미지 아카이브에서 옮겨 온 옛 주제와 태그. 검색에만 쓴다.
  topic?: string;
  tags?: string[];
}

interface ReferencePayload {
  categories: string[];
  record_category?: string;
  photos?: Record<string, Photo>;
  items: Record<string, string>;
  images: { key: string; uploaded: string }[];
  archive_ok: boolean;
}

/** SNS 글과 올린 사진을 같은 모양으로 다룬다. */
interface Reference {
  id: string;
  image: string;
  title: string;
  date: string;
  search: string;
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
    search: [item.title, item.summary, item.traits, item.memo, item.author].filter(Boolean).join(" ").toLowerCase(),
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
      className={large ? "max-h-full max-w-full rounded-lg object-contain shadow-[0_16px_40px_-16px_rgb(24_24_27/0.5)]" : "block min-h-16 w-full"}
    />
  );
}

interface ReferenceBoardProps {
  items: SnsItem[];
  itemsLoading: boolean;
  canSave: boolean;
  onRequirePin: () => void;
  /** 글을 소재함과 Notion 원본에서 지운다. 실패하면 안내 문구를 담아 던진다. */
  onDeleteItem: (item: SnsItem) => Promise<void>;
  showToast: (msg: string) => void;
}

export function ReferenceBoard({ items, itemsLoading, canSave, onRequirePin, onDeleteItem, showToast }: ReferenceBoardProps) {
  const [data, setData] = React.useState<ReferencePayload | null>(null);
  const [error, setError] = React.useState(false);
  const [category, setCategory] = React.useState(ALL);
  const [source, setSource] = React.useState<Source>("all");
  const [limit, setLimit] = React.useState(PAGE_SIZE);
  const [query, setQuery] = React.useState("");
  const [uploading, setUploading] = React.useState("");
  const [suggesting, setSuggesting] = React.useState("");
  // Clef가 확신하지 못한 것은 다시 눌러도 같은 답이라 이번 접속에서는 건너뛴다
  const [unsure, setUnsure] = React.useState<Set<string>>(new Set());
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  // 열어 둔 동안에는 분류를 바꿔도 이전·다음 순서가 바뀌지 않게 목록을 고정한다
  const [open, setOpen] = React.useState<{ ids: string[]; index: number } | null>(null);
  const openerRef = React.useRef<HTMLElement | null>(null);
  // 원본까지 지울지 묻고 있는 글
  const [confirmId, setConfirmId] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);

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
    const images: Reference[] = (data?.images || []).map((row) => {
      const photo = data?.photos?.[row.key] || {};
      return {
        id: `img:${row.key}`,
        image: IMAGE_ORIGIN + row.key,
        title: photo.topic || "올린 사진",
        date: row.uploaded,
        search: [photo.topic, photo.note, ...(photo.tags || [])].filter(Boolean).join(" ").toLowerCase(),
      };
    });
    return [...items.map(fromItem), ...images].sort((a, b) => b.date.localeCompare(a.date));
  }, [data, items]);
  const byId = React.useMemo(() => new Map(references.map((r) => [r.id, r])), [references]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const saved = data?.items || {};
  // 소재함에서 용도를 '레퍼런스'로 정한 글은 분류 전이라도 전체에 나온다
  const marked = (r: Reference) => r.item?.use_tag === "레퍼런스";
  // SNS 글은 용도가 '레퍼런스'이거나 분류한 것만 레퍼런스다. 둘 다 없애면 이 화면에서 빠진다
  const isReference = (r: Reference) => !r.item || marked(r) || !!saved[r.id];
  const inSource = references.filter(
    (r) =>
      isReference(r) &&
      (source === "all" || (source === "sns") === !!r.item) &&
      words.every((w) => r.search.includes(w))
  );
  // 기록은 디자인 레퍼런스가 아니므로 전체에 섞지 않는다
  const record = data?.record_category;
  const groups: Record<string, Reference[]> = {
    [ALL]: inSource.filter((r) => (saved[r.id] ? saved[r.id] !== record : marked(r))),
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
  React.useEffect(() => setConfirmId(""), [current?.id]);
  useBackToClose(!isDesktop && !!current, () => setOpen(null));

  const requirePin = () => {
    if (canSave) return false;
    setOpen(null);
    onRequirePin();
    showToast("저장하려면 로그인해 주세요.");
    return true;
  };

  /** 저장 요청. 실패하면 서버가 준 안내 문구와 상태 코드를 담아 던진다. */
  const post = async (path: string, body: Record<string, string>) => {
    const res = await ownerFetch(`/api/references${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error || ""), { status: res.status });
    return json;
  };
  const reason = (err: unknown) => (err instanceof Error && !(err instanceof TypeError) ? err.message : "");

  const applyCategory = (id: string, value: string) =>
    setData((d) => {
      if (!d) return d;
      const rest = { ...d.items };
      if (value) rest[id] = value;
      else delete rest[id];
      return { ...d, items: rest };
    });

  const classify = async (reference: Reference, next: string) => {
    if (requirePin()) return;
    const before = saved[reference.id] || "";
    applyCategory(reference.id, next);
    try {
      await post("", { id: reference.id, category: next });
      showToast(next ? `'${next}'에 넣었어요.` : "분류에서 뺐어요.");
    } catch (err) {
      applyCategory(reference.id, before);
      showToast(`저장하지 못했어요. ${reason(err)}`.trim());
    }
  };

  /** 이전·다음 목록에서 빼고, 남은 것이 없으면 상세 창을 닫는다. */
  const dropFromOpen = (id: string) =>
    setOpen((o) => {
      const ids = o?.ids.filter((v) => v !== id) || [];
      return o && ids.length ? { ids, index: Math.min(o.index, ids.length - 1) } : null;
    });

  /** 소재로 쓰는 글은 분류만 지운다. 글은 소재함에 그대로 남는다. */
  const removeItem = async (reference: Reference) => {
    if (requirePin()) return;
    const before = saved[reference.id];
    applyCategory(reference.id, "");
    try {
      await post("", { id: reference.id, category: "" });
    } catch (err) {
      applyCategory(reference.id, before);
      showToast(`빼지 못했어요. ${reason(err)}`.trim());
      return;
    }
    dropFromOpen(reference.id);
    showToast("레퍼런스에서 뺐어요. 글은 소재함에 남아 있어요.");
  };

  /** 용도가 '레퍼런스'인 글은 소재함과 Notion 원본에서도 지운다. */
  const deleteItem = async (reference: Reference) => {
    if (!reference.item || requirePin()) return;
    setDeleting(true);
    try {
      await onDeleteItem(reference.item);
      applyCategory(reference.id, "");
      dropFromOpen(reference.id);
      showToast("글을 지웠어요. Notion 휴지통에서 되살릴 수 있어요.");
    } catch (err) {
      showToast(`지우지 못했어요. ${reason(err)}`.trim());
    } finally {
      setDeleting(false);
    }
  };

  const upload = async (files: File[]) => {
    if (!files.length || requirePin()) return;
    const target = data?.categories.includes(category) ? category : "";
    let done = 0;
    let failure = "";
    for (const [i, file] of files.entries()) {
      setUploading(`${i + 1}/${files.length} 올리는 중`);
      let image: string;
      try {
        image = await shrinkPhoto(file);
      } catch {
        failure = "읽을 수 없는 사진 형식이 있어요.";
        continue;
      }
      try {
        const row = await post("/photo", { image, category: target });
        setData((d) =>
          d && {
            ...d,
            images: [{ key: row.key, uploaded: row.uploaded }, ...d.images],
            items: row.category ? { ...d.items, [`img:${row.key}`]: row.category } : d.items,
          }
        );
        done += 1;
      } catch (err) {
        failure = reason(err) || "연결을 확인해 주세요.";
        break;
      }
    }
    setUploading("");
    if (done) {
      setQuery("");
      if (source === "sns") setSource("all");
      if (!target) setCategory(UNSORTED);
    }
    const result = done ? `${done}장을 '${target || UNSORTED}'에 올렸어요.` : "";
    showToast([result, failure && `${files.length - done}장은 올리지 못했어요. ${failure}`].filter(Boolean).join(" "));
  };

  const candidates = groups[UNSORTED].filter((r) => !unsure.has(r.id));
  const suggest = async () => {
    if (requirePin()) return;
    const queue = candidates.slice(0, SUGGEST_BATCH);
    const total = queue.length;
    let done = 0;
    let sorted = 0;
    let failure = "";
    setSuggesting(`0/${total} 분류 중`);
    const worker = async () => {
      while (queue.length && !failure) {
        const next = queue.shift()!;
        try {
          const row = await post("/suggest", { id: next.id });
          if (row.sure) {
            applyCategory(next.id, row.category);
            sorted += 1;
          } else setUnsure((set) => new Set(set).add(next.id));
        } catch (err) {
          const status = (err as { status?: number }).status;
          // 그림이 없거나 읽을 수 없는 것은 그 하나만 건너뛴다
          if (status === 422 || status === 404) setUnsure((set) => new Set(set).add(next.id));
          else failure = reason(err) || "연결을 확인해 주세요.";
        }
        done += 1;
        setSuggesting(`${done}/${total} 분류 중`);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setSuggesting("");
    showToast(
      failure
        ? `${sorted}개를 분류하고 멈췄어요. ${failure}`
        : `${sorted}개를 분류했어요.${total > sorted ? ` ${total - sorted}개는 직접 골라 주세요.` : ""}`
    );
  };

  const saveNote = async (key: string, note: string) => {
    if (requirePin()) return false;
    try {
      await post("/note", { id: `img:${key}`, note });
      setData((d) => d && { ...d, photos: { ...d.photos, [key]: { ...d.photos?.[key], note } } });
      showToast(note ? "메모를 저장했어요." : "메모를 지웠어요.");
      return true;
    } catch (err) {
      showToast(`메모를 저장하지 못했어요. ${reason(err)}`.trim());
      return false;
    }
  };

  const removePhoto = async (key: string, code: string) => {
    if (requirePin()) return "error" as const;
    const id = `img:${key}`;
    try {
      await post("/delete", { id, code });
    } catch (err) {
      if ((err as { status?: number }).status === 403) return "code" as const;
      showToast(`지우지 못했어요. ${reason(err)}`.trim());
      return "error" as const;
    }
    dropFromOpen(id);
    setData((d) => d && { ...d, images: d.images.filter((row) => row.key !== key) });
    showToast("사진을 지웠어요.");
    return "ok" as const;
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
      <div className="mb-3 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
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
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
          <ViewMenu
            value={source}
            options={SOURCES}
            onChange={(v) => select({ source: v })}
            className="w-full shrink-0 sm:w-48"
          />
          <label className="relative min-w-0 flex-1 lg:w-44 lg:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" aria-hidden="true" />
            <input
              type="search"
              aria-label="레퍼런스 검색"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              placeholder="제목·메모 검색"
              className="h-11 w-full rounded-lg border border-zinc-950/10 bg-white pl-9 pr-2 text-base text-zinc-950 placeholder:text-zinc-600 focus:border-zinc-900 focus:outline-none lg:h-8 lg:text-[13px]"
            />
          </label>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              upload(files);
            }}
          />
          <button
            type="button"
            disabled={!data || !!uploading}
            onClick={() => !requirePin() && fileRef.current?.click()}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-[13px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60 lg:h-8"
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            <span role="status">{uploading || "사진 올리기"}</span>
          </button>
        </div>
      </div>

      {category === UNSORTED && data && !itemsLoading && (candidates.length > 0 || suggesting) && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-zinc-950/[0.04] py-1.5 pl-3.5 pr-1.5">
          <p className="text-[13px] leading-5 text-zinc-800">
            사진과 레퍼런스로 표시한 글 {candidates.length}개를 Clef가 분류할 수 있어요.
          </p>
          <button
            type="button"
            disabled={!!suggesting}
            onClick={suggest}
            className="h-11 shrink-0 whitespace-nowrap rounded-lg bg-white px-3.5 text-[13px] font-semibold text-zinc-950 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 lg:h-9"
          >
            <span role="status">{suggesting || `Clef로 ${Math.min(SUGGEST_BATCH, candidates.length)}개 분류`}</span>
          </button>
        </div>
      )}

      {data && !data.archive_ok && (
        <p role="status" className="mb-3 text-[13px] text-zinc-700">
          사진 저장소에 연결하지 못해, 이미 분류한 사진만 보여 드려요.
        </p>
      )}

      {!data || itemsLoading ? (
        <p role="status" className="py-24 text-center text-sm text-zinc-700">
          레퍼런스를 불러오는 중이에요.
        </p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-24 text-center text-sm text-zinc-800">
          <p>{words.length ? "검색 결과가 없어요." : "여기에는 아직 레퍼런스가 없어요."}</p>
          {category !== UNSORTED && !words.length && (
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
                if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
                if (e.key === "ArrowLeft") move(-1);
                if (e.key === "ArrowRight") move(1);
              }}
              className="glass-dialog fixed inset-x-0 bottom-0 z-50 flex h-[94dvh] flex-col overflow-hidden rounded-t-2xl focus:outline-none lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:h-[calc(100dvh-3rem)] lg:w-[min(920px,calc(100vw-4rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-2xl"
            >
              {/* 사진은 반투명한 바닥에 두고, 조작부는 그 위로 올라온 흰 판에 모은다 */}
              <div className="flex min-h-0 flex-1 items-center justify-center bg-zinc-950/[0.08] p-4 lg:p-6">
                <Picture reference={current} large />
              </div>
              <div className="relative shrink-0 rounded-t-2xl bg-white pt-1 shadow-[0_-1px_0_rgb(24_24_27/0.05),0_-12px_32px_-12px_rgb(24_24_27/0.25)]">
                <div className="space-y-2 px-3 pb-2 lg:px-5">
                  <div className="flex min-h-11 flex-wrap items-center justify-end gap-x-3">
                    <DialogPrimitive.Title className="line-clamp-2 min-w-0 flex-1 basis-40 text-sm font-semibold text-zinc-950">
                      {current.title}
                    </DialogPrimitive.Title>
                    <div className="flex shrink-0 items-center">
                      {current.item && isReference(current) && (
                        <button
                          type="button"
                          onClick={() => (marked(current) ? !requirePin() && setConfirmId(current.id) : removeItem(current))}
                          className="inline-flex h-11 items-center rounded-lg px-2 text-[13px] font-semibold text-red-700 hover:bg-zinc-950/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {marked(current) ? "삭제" : "레퍼런스에서 빼기"}
                        </button>
                      )}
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
                  </div>
                  {confirmId === current.id && (
                    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 rounded-xl bg-zinc-950/[0.04] py-1.5 pl-3.5 pr-1.5">
                      <p role="alert" className="min-w-0 flex-1 basis-56 py-1 text-sm text-zinc-950">
                        이 글을 지울까요? 소재함과 Notion 원본에서도 지워져요.
                      </p>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => setConfirmId("")}
                          className="h-11 rounded-lg px-3 text-[13px] font-semibold text-zinc-950 hover:bg-zinc-950/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => deleteItem(current)}
                          className="h-11 rounded-lg bg-red-700 px-4 text-[13px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-40"
                        >
                          {deleting ? "지우는 중" : "글 지우기"}
                        </button>
                      </div>
                    </div>
                  )}
                  {!current.item && (
                    <PhotoTools
                      key={current.id}
                      note={data?.photos?.[current.id.slice(4)]?.note || ""}
                      onSaveNote={(note) => saveNote(current.id.slice(4), note)}
                      onDelete={(code) => removePhoto(current.id.slice(4), code)}
                    />
                  )}
                  {/* 고른 분류를 다시 누르면 빠진다 */}
                  <div role="group" aria-label="분류 바꾸기" className="grid grid-cols-3 gap-1.5 lg:grid-cols-6">
                    {data?.categories.map((name) => {
                      const on = saved[current.id] === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={on}
                          title={on ? "다시 누르면 빼요" : undefined}
                          onClick={() => classify(current, on ? "" : name)}
                          className={cn(
                            "h-11 whitespace-nowrap rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            on ? "bg-zinc-900 font-semibold text-white" : "bg-zinc-950/[0.05] font-medium text-zinc-800 hover:bg-zinc-950/[0.1]"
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
              </div>
            </DialogPrimitive.Content>
          )}
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </main>
  );
}
