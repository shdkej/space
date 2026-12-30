import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowUpRight, ChevronLeft, ChevronRight, ImagePlus, Search, X } from "lucide-react";
import { PhotoTools } from "@/components/PhotoTools";
import { ViewMenu } from "@/components/ViewMenu";
import { platformName, youTubeId } from "@/lib/itemView";
import { useBackToClose, useMediaQuery } from "@/lib/mobile";
import { shrinkPhoto } from "@/lib/photo";
import { ownerFetch } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  LATER_KINDS,
  type ClassificationEntry,
  type LaterKind,
  type ReferencePayload,
  type ReferencePolarity,
  type SnsItem,
  type UseTag,
} from "@/types";

const IMAGE_ORIGIN = "https://img.shdkej.com/";
const PAGE_SIZE = 60;
const ALL = "전체";
const UNSORTED = "미분류";
const SUGGEST_BATCH = 20;
const DEFAULT_CATEGORIES = ["웹·앱", "카드뉴스·영상", "공간", "제품·굿즈", "그래픽·브랜드"];

type Source = "all" | "sns" | "image";
type PolarityFilter = "all" | ReferencePolarity;

const SOURCES: { value: Source; label: string }[] = [
  { value: "all", label: "모두" },
  { value: "sns", label: "SNS" },
  { value: "image", label: "사진" },
];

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

function resolveEntries(data: ReferencePayload | null): Record<string, ClassificationEntry> {
  if (!data) return {};
  if (data.entries) return data.entries;
  const out: Record<string, ClassificationEntry> = {};
  for (const [id, value] of Object.entries(data.items || {})) {
    if (!value) continue;
    if (value === "기록" || value === "아카이브") {
      out[id] = { use: "나중에", later_kind: "아카이브" };
    } else if ((LATER_KINDS as string[]).includes(value)) {
      out[id] = { use: "나중에", later_kind: value as LaterKind };
    } else {
      out[id] = { use: "레퍼런스", category: value, polarity: "참고 사례" };
    }
  }
  return out;
}

function memoPlaceholderFor(entry: ClassificationEntry | undefined): string {
  if (!entry) return "기억해 둘 내용을 적어 두세요.";
  if (entry.use === "레퍼런스") {
    return entry.polarity === "반례" ? "무엇이 아쉬웠는지 적어 두세요." : "어떤 점을 참고할지 적어 두세요.";
  }
  if (entry.later_kind === "보류 정보") return "언제 다시 찾아볼지 적어 두세요.";
  if (entry.later_kind === "영감") return "어떤 생각이 떠올랐는지 적어 두세요.";
  if (entry.later_kind === "아카이브") return "날짜나 한 줄 맥락을 적어 두세요.";
  return "기억해 둘 내용을 적어 두세요.";
}

function Picture({
  reference,
  large,
  hasTopBadge,
}: {
  reference: Reference;
  large?: boolean;
  hasTopBadge?: boolean;
}) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [reference.image]);

  if (failed) {
    if (reference.item) {
      const item = reference.item;
      if (large) {
        return (
          <div className="flex max-h-full w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-xl border border-zinc-200/80 bg-white p-6 text-left shadow-sm">
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                {platformName(item)}
              </span>
              <span className="truncate font-medium text-zinc-700">{item.author}</span>
              {reference.date && <span className="ml-auto shrink-0 tabular-nums">{reference.date}</span>}
            </div>
            <p className="break-keep text-base font-semibold leading-snug text-zinc-950">{item.title}</p>
            {item.summary && item.summary !== item.title && (
              <p className="break-keep text-sm leading-relaxed text-zinc-600">{item.summary}</p>
            )}
            {item.content && item.content !== item.summary && (
              <p className="line-clamp-6 whitespace-pre-line break-keep text-xs leading-relaxed text-zinc-500">
                {item.content}
              </p>
            )}
          </div>
        );
      }
      return (
        <span
          className={cn(
            "flex min-h-32 w-full flex-col gap-1.5 bg-white p-3.5 text-left",
            hasTopBadge && "pt-8"
          )}
        >
          <span className="inline-flex w-fit items-center rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700">
            {platformName(item)}
          </span>
          <span className="line-clamp-3 break-keep text-[13px] font-medium leading-snug text-zinc-950">
            {item.title}
          </span>
          {item.summary && item.summary !== item.title && (
            <span className="line-clamp-2 break-keep text-xs leading-relaxed text-zinc-500">{item.summary}</span>
          )}
        </span>
      );
    }
    return (
      <span
        className={cn(
          "flex items-center bg-zinc-100 p-4 text-left text-sm font-medium leading-relaxed text-zinc-900",
          large ? "min-h-48 w-full justify-center rounded-xl" : "min-h-32"
        )}
      >
        사진을 불러오지 못했어요.
      </span>
    );
  }

  return (
    <>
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
        className={
          large
            ? "max-h-full max-w-full rounded-lg object-contain shadow-[0_16px_40px_-16px_rgb(24_24_27/0.5)]"
            : "block min-h-16 w-full"
        }
      />
      {!large && reference.item && (
        // Threads 그림에는 이미 로고가 있어 글을 가리지 않게 이름을 숨긴다
        <span
          className={
            reference.item.platform === "threads"
              ? "sr-only"
              : "absolute bottom-1.5 left-1.5 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-900"
          }
        >
          {platformName(reference.item)}
        </span>
      )}
    </>
  );
}

export interface ReferenceBoardProps {
  mode: "reference" | "later";
  items: SnsItem[];
  itemsLoading: boolean;
  data: ReferencePayload | null;
  error: boolean;
  onReload: () => void;
  onDataChange: React.Dispatch<React.SetStateAction<ReferencePayload | null>>;
  canSave: boolean;
  onRequirePin: () => void;
  /** 글을 소재함과 Notion 원본에서 지운다. 실패하면 안내 문구를 담아 던진다. */
  onDeleteItem: (item: SnsItem) => Promise<void>;
  /** SNS 글의 용도(use_tag)를 변경해 Notion + items.json에 동기화한다. */
  onChangeUseTag: (item: SnsItem, nextUseTag: UseTag) => Promise<boolean>;
  showToast: (msg: string) => void;
}

export function ReferenceBoard({
  mode,
  items,
  itemsLoading,
  data,
  error,
  onReload,
  onDataChange,
  canSave,
  onRequirePin,
  onDeleteItem,
  onChangeUseTag,
  showToast,
}: ReferenceBoardProps) {
  const isLater = mode === "later";
  const [category, setCategory] = React.useState(ALL);
  const [polarity, setPolarity] = React.useState<PolarityFilter>("all");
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
  // 모달 1차 용도 선택(제자리 전환용)
  const [modalUse, setModalUse] = React.useState<UseTag>(isLater ? "나중에" : "레퍼런스");
  // 원본까지 지울지 묻고 있는 글
  const [confirmId, setConfirmId] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);

  const isWide = useMediaQuery("(min-width: 1280px)");
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const isTablet = useMediaQuery("(min-width: 640px)");
  const columnCount = isWide ? 6 : isDesktop ? 5 : isTablet ? 3 : 2;

  const stored = React.useMemo(() => resolveEntries(data), [data]);
  // SNS 글은 용도(use_tag)가 '레퍼런스'·'나중에'면 그 값이 우선이다. 어긋난 옛 분류는 지우지 않고 가린다.
  const entries = React.useMemo(() => {
    const next = { ...stored };
    for (const item of items) {
      const tag = item.use_tag;
      const id = `sns:${item.id}`;
      if ((tag === "레퍼런스" || tag === "나중에") && next[id]?.use !== tag) next[id] = { use: tag };
    }
    return next;
  }, [stored, items]);
  const categories = data?.categories?.length ? data.categories : DEFAULT_CATEGORIES;
  const laterKinds = data?.later_kinds?.length ? data.later_kinds : LATER_KINDS;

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

  // 사진은 분류가 없으면 두 탭의 미분류에 모두 보인다. SNS 글은 분류나 용도가 있어야 보인다.
  const inBoard = (r: Reference) => {
    const use = entries[r.id]?.use;
    const boardUse = isLater ? "나중에" : "레퍼런스";
    return r.item ? use === boardUse : !use || use === boardUse;
  };

  const marked = (r: Reference) => (isLater ? r.item?.use_tag === "나중에" : r.item?.use_tag === "레퍼런스");

  const inSource = references.filter(
    (r) =>
      inBoard(r) &&
      (source === "all" || (source === "sns") === !!r.item) &&
      words.every((w) => r.search.includes(w))
  );

  const matchesPolarity = (r: Reference, pol: PolarityFilter) => {
    if (pol === "all") return true;
    const entry = entries[r.id];
    if (entry?.use !== "레퍼런스") return false;
    return (entry.polarity || "참고 사례") === pol;
  };

  const subTabs = isLater ? laterKinds : categories;
  const tabs = [ALL, ...subTabs, UNSORTED];

  // 극성 필터 전 그룹 (극성 ViewMenu 건수 계산용)
  const baseGroups: Record<string, Reference[]> = {};
  if (isLater) {
    baseGroups[ALL] = inSource.filter((r) => entries[r.id]?.use === "나중에" || marked(r));
    baseGroups[UNSORTED] = inSource
      .filter((r) => !(entries[r.id]?.use === "나중에" && entries[r.id]?.later_kind))
      .sort((a, b) => Number(marked(b)) - Number(marked(a)));
    for (const kind of laterKinds) {
      baseGroups[kind] = inSource.filter((r) => entries[r.id]?.use === "나중에" && entries[r.id]?.later_kind === kind);
    }
  } else {
    baseGroups[ALL] = inSource.filter((r) => entries[r.id]?.use === "레퍼런스" || marked(r));
    baseGroups[UNSORTED] = inSource
      .filter((r) => !(entries[r.id]?.use === "레퍼런스" && entries[r.id]?.category))
      .sort((a, b) => Number(marked(b)) - Number(marked(a)));
    for (const name of categories) {
      baseGroups[name] = inSource.filter((r) => entries[r.id]?.use === "레퍼런스" && entries[r.id]?.category === name);
    }
  }

  const groups: Record<string, Reference[]> = {};
  for (const name of tabs) {
    groups[name] = isLater ? baseGroups[name] : baseGroups[name].filter((r) => matchesPolarity(r, polarity));
  }

  const polarityBase = baseGroups[category] || [];
  const polarityCounts = {
    all: polarityBase.length,
    "참고 사례": polarityBase.filter((r) => matchesPolarity(r, "참고 사례")).length,
    반례: polarityBase.filter((r) => matchesPolarity(r, "반례")).length,
  };

  const visible = groups[category] || [];
  const shown = visible.slice(0, limit);
  const columns = Array.from({ length: columnCount }, (_, c) => shown.filter((_, i) => i % columnCount === c));

  const select = (next: { category?: string; source?: Source; polarity?: PolarityFilter }) => {
    if (next.category) setCategory(next.category);
    if (next.source) setSource(next.source);
    if (next.polarity) setPolarity(next.polarity);
    setLimit(PAGE_SIZE);
    window.scrollTo({ top: 0 });
  };

  const current = open ? byId.get(open.ids[open.index]) : undefined;
  const currentEntry = current ? entries[current.id] : undefined;

  const move = (step: number) =>
    setOpen((o) => (o && o.ids[o.index + step] ? { ...o, index: o.index + step } : o));

  React.useEffect(() => {
    setConfirmId("");
    if (!current) return;
    const entry = entries[current.id];
    if (entry?.use) setModalUse(entry.use);
    else if (current.item?.use_tag) setModalUse(current.item.use_tag);
    else setModalUse(isLater ? "나중에" : "레퍼런스");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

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

  const applyEntry = (id: string, next: ClassificationEntry | undefined) =>
    onDataChange((d) => {
      if (!d) return d;
      const nextEntries = { ...resolveEntries(d) };
      const nextItems = { ...d.items };
      if (next) {
        nextEntries[id] = next;
        if (next.use === "레퍼런스") {
          if (next.category) nextItems[id] = next.category;
          else delete nextItems[id];
        } else if (next.later_kind) {
          nextItems[id] = next.later_kind;
        } else {
          delete nextItems[id];
        }
      } else {
        delete nextEntries[id];
        delete nextItems[id];
      }
      return { ...d, entries: nextEntries, items: nextItems };
    });

  const entryFromResponse = (row: {
    use?: string;
    category?: string;
    polarity?: string;
    later_kind?: string;
  }): ClassificationEntry | undefined => {
    if (row.use === "레퍼런스") {
      return {
        use: "레퍼런스",
        category: row.category || "",
        polarity: (row.polarity === "반례" ? "반례" : "참고 사례") as ReferencePolarity,
      };
    }
    if (row.use === "나중에") {
      return {
        use: "나중에",
        later_kind: (row.later_kind || undefined) as LaterKind | undefined,
      };
    }
    return undefined;
  };

  const saveClassification = async (
    reference: Reference,
    payload: Record<string, string>,
    optimistic: ClassificationEntry | undefined,
    successMsg: string
  ) => {
    if (requirePin()) return false;
    const before = stored[reference.id];
    applyEntry(reference.id, optimistic);
    try {
      const row = await post("", { id: reference.id, ...payload });
      applyEntry(reference.id, entryFromResponse(row));
      if (successMsg) showToast(successMsg);
      return true;
    } catch (err) {
      applyEntry(reference.id, before);
      showToast(`저장하지 못했어요. ${reason(err)}`.trim());
      return false;
    }
  };

  const classifyReferenceCategory = async (reference: Reference, nextCat: string) => {
    const before = entries[reference.id];
    const keepPol: ReferencePolarity =
      before?.use === "레퍼런스" ? before.polarity || "참고 사례" : "참고 사례";
    const optimistic: ClassificationEntry = { use: "레퍼런스", category: nextCat, polarity: keepPol };
    await saveClassification(
      reference,
      { use: "레퍼런스", category: nextCat },
      optimistic,
      nextCat ? `'${nextCat}'에 넣었어요.` : "대상 분류를 뺐어요."
    );
  };

  const togglePolarity = async (reference: Reference, nextPol: ReferencePolarity) => {
    const before = entries[reference.id];
    const keepCat = before?.use === "레퍼런스" ? before.category || "" : "";
    const optimistic: ClassificationEntry = { use: "레퍼런스", category: keepCat, polarity: nextPol };
    // category 키를 생략해 서버가 기존 대상을 유지하게 한다
    await saveClassification(
      reference,
      { use: "레퍼런스", polarity: nextPol },
      optimistic,
      nextPol === "반례" ? "반례로 표시했어요." : "참고 사례로 바꿨어요."
    );
  };

  const classifyLaterKind = async (reference: Reference, nextKind: LaterKind | "") => {
    const optimistic: ClassificationEntry = { use: "나중에", later_kind: nextKind || undefined };
    await saveClassification(
      reference,
      { use: "나중에", later_kind: nextKind },
      optimistic,
      nextKind ? `'${nextKind}'에 담았어요.` : "구분을 뺐어요."
    );
  };

  const clearClassification = async (reference: Reference) => {
    await saveClassification(reference, { use: "", category: "" }, undefined, "분류에서 뺐어요.");
  };

  const switchModalUse = async (reference: Reference, nextUse: UseTag) => {
    if (nextUse === modalUse) return;
    if (reference.item) {
      if (requirePin()) return;
      const previous = modalUse;
      setModalUse(nextUse);
      const ok = await onChangeUseTag(reference.item, nextUse);
      if (!ok) {
        setModalUse(previous);
        return;
      }
      if (nextUse === "소재") {
        if (stored[reference.id]) {
          await saveClassification(reference, { use: "", category: "" }, undefined, "");
        }
        showToast("소재함으로 옮겼어요.");
      } else {
        showToast(`'${nextUse}'로 옮겼어요.`);
      }
      return;
    }
    // 사진은 용도를 누르는 즉시 저장한다. 하위 구분은 나중에 골라도 된다.
    if (nextUse === "소재" || requirePin()) return;
    const previous = modalUse;
    setModalUse(nextUse);
    const ok = await saveClassification(
      reference,
      { use: nextUse },
      nextUse === "레퍼런스" ? { use: nextUse, category: "", polarity: "참고 사례" } : { use: nextUse },
      `'${nextUse}'로 옮겼어요.`
    );
    if (!ok) setModalUse(previous);
  };

  /** 이전·다음 목록에서 빼고, 남은 것이 없으면 상세 창을 닫는다. */
  const dropFromOpen = (id: string) =>
    setOpen((o) => {
      const ids = o?.ids.filter((v) => v !== id) || [];
      return o && ids.length ? { ids, index: Math.min(o.index, ids.length - 1) } : null;
    });

  /** 용도가 '레퍼런스'인 글은 소재함과 Notion 원본에서도 지운다. */
  const deleteItem = async (reference: Reference) => {
    if (!reference.item || requirePin()) return;
    setDeleting(true);
    try {
      await onDeleteItem(reference.item);
      applyEntry(reference.id, undefined);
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
    const isSpecificRef = !isLater && categories.includes(category);
    const isSpecificLater = isLater && laterKinds.includes(category as LaterKind);
    const targetLabel = isSpecificRef || isSpecificLater ? category : "";
    const uploadFields: Record<string, string> = isSpecificRef
      ? { use: "레퍼런스", category, polarity: polarity === "반례" ? "반례" : "참고 사례" }
      : isSpecificLater
      ? { use: "나중에", later_kind: category }
      : {};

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
        const row = await post("/photo", { image, ...uploadFields });
        const addedEntry = entryFromResponse(row);
        onDataChange((d) => {
          if (!d) return d;
          const nextEntries = { ...resolveEntries(d) };
          const nextItems = { ...d.items };
          const refId = `img:${row.key}`;
          if (addedEntry) {
            nextEntries[refId] = addedEntry;
            if (addedEntry.use === "레퍼런스" && addedEntry.category) nextItems[refId] = addedEntry.category;
            else if (addedEntry.use === "나중에" && addedEntry.later_kind) nextItems[refId] = addedEntry.later_kind;
          }
          return {
            ...d,
            images: [{ key: row.key, uploaded: row.uploaded }, ...d.images],
            entries: nextEntries,
            items: nextItems,
          };
        });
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
      if (!targetLabel) setCategory(UNSORTED);
    }
    const result = done ? `${done}장을 '${targetLabel || UNSORTED}'에 올렸어요.` : "";
    showToast([result, failure && `${files.length - done}장은 올리지 못했어요. ${failure}`].filter(Boolean).join(" "));
  };

  const candidates = (baseGroups[UNSORTED] || []).filter((r) => !unsure.has(r.id));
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
            applyEntry(next.id, entryFromResponse(row));
            sorted += 1;
          } else {
            setUnsure((set) => new Set(set).add(next.id));
          }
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
      onDataChange((d) => d && { ...d, photos: { ...d.photos, [key]: { ...d.photos?.[key], note } } });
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
    onDataChange((d) => {
      if (!d) return d;
      const nextEntries = { ...resolveEntries(d) };
      const nextItems = { ...d.items };
      delete nextEntries[id];
      delete nextItems[id];
      return {
        ...d,
        entries: nextEntries,
        items: nextItems,
        images: d.images.filter((row) => row.key !== key),
      };
    });
    showToast("사진을 지웠어요.");
    return "ok" as const;
  };

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-24 text-center text-sm text-zinc-800">
        <p>{isLater ? "나중에 볼 항목을 불러오지 못했어요." : "레퍼런스를 불러오지 못했어요."}</p>
        <button type="button" onClick={onReload} className="h-11 rounded-lg bg-zinc-900 px-4 font-semibold text-white">
          다시 불러오기
        </button>
      </div>
    );
  }

  const footerButton =
    "inline-flex h-11 items-center justify-center gap-1 rounded-lg text-sm font-semibold text-zinc-950 transition hover:bg-zinc-950/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30";

  const emptyMessage = words.length
    ? "검색 결과가 없어요."
    : category === UNSORTED
    ? "미분류 항목을 모두 정리했어요."
    : isLater
    ? category === ALL
      ? "나중에 볼 항목이 아직 없어요."
      : `'${category}'에 담아 둔 항목이 아직 없어요.`
    : polarity === "반례"
    ? "아직 모아 둔 반례가 없어요."
    : category === ALL
    ? "여기에는 아직 레퍼런스가 없어요."
    : `'${category}'에 모아 둔 레퍼런스가 아직 없어요.`;

  const activePolarity: ReferencePolarity =
    currentEntry?.use === "레퍼런스" ? currentEntry.polarity || "참고 사례" : "참고 사례";

  const useSegments: UseTag[] = current?.item ? ["소재", "레퍼런스", "나중에"] : ["레퍼런스", "나중에"];

  return (
    <main className="px-2 pb-16 pt-2 lg:px-4">
      <div className={cn("mb-3 flex flex-col gap-2", isLater && "xl:flex-row xl:items-center xl:justify-between")}>
        <div role="group" aria-label={isLater ? "나중에 구분" : "레퍼런스 대상"} className="no-scrollbar -mx-2 flex gap-1 overflow-x-auto px-2 lg:mx-0 lg:px-0">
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

        <div className={cn("flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:shrink-0 lg:flex-nowrap", !isLater && "lg:justify-between")}>
          {!isLater && (
            <ViewMenu
              ariaLabel="극성 필터"
              value={polarity}
              onChange={(v) => select({ polarity: v })}
              className="w-full shrink-0 sm:w-[236px]"
              options={[
                {
                  value: "all",
                  label: (
                    <>
                      <span>모두</span>
                      {data && !itemsLoading && <span className="text-[11px] text-zinc-500 tabular-nums">{polarityCounts.all}</span>}
                    </>
                  ),
                },
                {
                  value: "참고 사례",
                  label: (
                    <>
                      <span>참고 사례</span>
                      {data && !itemsLoading && (
                        <span className="text-[11px] text-zinc-500 tabular-nums">{polarityCounts["참고 사례"]}</span>
                      )}
                    </>
                  ),
                },
                {
                  value: "반례",
                  label: (
                    <>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#ECDBA6] ring-1 ring-black/25" aria-hidden="true" />
                      <span>반례</span>
                      {data && !itemsLoading && <span className="text-[11px] text-zinc-500 tabular-nums">{polarityCounts["반례"]}</span>}
                    </>
                  ),
                },
              ]}
            />
          )}

          <div className="flex flex-col gap-2 sm:flex-1 sm:flex-row sm:items-center sm:justify-end lg:flex-none">
            {/* 데스크톱/태블릿 출처 ViewMenu */}
            <ViewMenu
              ariaLabel="출처 필터"
              value={source}
              options={SOURCES}
              onChange={(v) => select({ source: v })}
              className="hidden w-40 shrink-0 sm:grid"
            />

            <div className="flex items-center gap-1.5 sm:flex-1 lg:flex-none">
              {/* 모바일(<640px)에서는 컴팩트 select로 상단 높이 유지 */}
              <select
                aria-label="출처"
                value={source}
                onChange={(e) => select({ source: e.target.value as Source })}
                className="h-11 shrink-0 rounded-lg border border-zinc-950/10 bg-white px-2.5 text-sm font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none sm:hidden"
              >
                {SOURCES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label className="relative min-w-0 flex-1 lg:w-44 lg:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" aria-hidden="true" />
                <input
                  type="search"
                  aria-label={isLater ? "나중에 항목 검색" : "레퍼런스 검색"}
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
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-[13px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60 sm:px-3.5 lg:h-8"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span role="status">{uploading || "사진 올리기"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {category === UNSORTED && data && !itemsLoading && (candidates.length > 0 || suggesting) && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-zinc-950/[0.04] py-1.5 pl-3.5 pr-1.5">
          <p className="text-[13px] leading-5 text-zinc-800">
            미분류 항목 {candidates.length}개를 Clef로 먼저 나눠 볼 수 있어요.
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
          {isLater ? "나중에 볼 항목을 불러오는 중이에요." : "레퍼런스를 불러오는 중이에요."}
        </p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-24 text-center text-sm text-zinc-800">
          <p>{emptyMessage}</p>
          {category !== UNSORTED && !words.length && (
            <button
              type="button"
              onClick={() => select({ category: UNSORTED, polarity: "all" })}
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
                {column.map((r) => {
                  const entry = entries[r.id];
                  const showCounterBadge = !isLater && entry?.use === "레퍼런스" && entry.polarity === "반례";
                  const showLaterChip = isLater && category === ALL && entry?.use === "나중에" && !!entry.later_kind;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={(e) => {
                        openerRef.current = e.currentTarget;
                        setOpen({ ids: visible.map((v) => v.id), index: visible.indexOf(r) });
                      }}
                      className="relative block w-full overflow-hidden rounded-xl border border-zinc-950/[0.08] bg-zinc-100 text-left transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <Picture reference={r} hasTopBadge={showCounterBadge || showLaterChip} />
                      {showCounterBadge && (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md border border-black/15 bg-[#ECDBA6]/95 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-zinc-950 backdrop-blur-sm">
                          <X className="h-3 w-3" aria-hidden="true" />
                          반례
                        </span>
                      )}
                      {showLaterChip && (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center rounded-md border border-black/10 bg-white/90 px-1.5 py-0.5 text-[11px] font-medium leading-none text-zinc-900 backdrop-blur-sm">
                          {entry.later_kind}
                        </span>
                      )}
                    </button>
                  );
                })}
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
                <div className="max-h-[55dvh] space-y-2.5 overflow-y-auto px-3 pb-2.5 lg:px-5">
                  <div className="flex min-h-11 flex-wrap items-center justify-end gap-x-3">
                    <div className="flex min-w-0 flex-1 basis-40 items-center gap-2">
                      <DialogPrimitive.Title className="line-clamp-2 min-w-0 text-sm font-semibold text-zinc-950">
                        {current.title}
                      </DialogPrimitive.Title>
                      {currentEntry?.use === "레퍼런스" && currentEntry.polarity === "반례" && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-black/15 bg-[#ECDBA6] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-zinc-950">
                          <X className="h-3 w-3" aria-hidden="true" />
                          반례
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center">
                      {stored[current.id] && (
                        <button
                          type="button"
                          onClick={() => clearClassification(current)}
                          className="inline-flex h-11 items-center rounded-lg px-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-950/[0.07] hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          분류에서 빼기
                        </button>
                      )}
                      {current.item && current.item.use_tag === "레퍼런스" && (
                        <button
                          type="button"
                          onClick={() => !requirePin() && setConfirmId(current.id)}
                          className="inline-flex h-11 items-center rounded-lg px-2 text-[13px] font-semibold text-red-700 hover:bg-zinc-950/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          삭제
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
                      placeholder={memoPlaceholderFor(currentEntry)}
                      onSaveNote={(note) => saveNote(current.id.slice(4), note)}
                      onDelete={(code) => removePhoto(current.id.slice(4), code)}
                    />
                  )}

                  {/* 컨트롤 1행: 1차 용도 세그먼트 + (레퍼런스일 때) 극성 토글 */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="group"
                      aria-label="용도 바꾸기"
                      style={{ gridTemplateColumns: `repeat(${useSegments.length}, minmax(0, 1fr))` }}
                      className="grid h-11 min-w-[168px] flex-1 rounded-lg bg-zinc-950/[0.06] p-0.5 sm:max-w-[240px] lg:h-9"
                    >
                      {useSegments.map((u) => {
                        const on = modalUse === u;
                        return (
                          <button
                            key={u}
                            type="button"
                            aria-pressed={on}
                            onClick={() => switchModalUse(current, u)}
                            className={cn(
                              "h-10 rounded-md px-2 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-8 lg:text-xs",
                              on ? "bg-white font-semibold text-zinc-950 shadow-sm" : "font-medium text-zinc-700 hover:text-zinc-950"
                            )}
                          >
                            {u}
                          </button>
                        );
                      })}
                    </div>

                    {modalUse === "레퍼런스" && (
                      <div
                        role="group"
                        aria-label="참고 사례 또는 반례"
                        className="grid h-11 grid-cols-2 rounded-lg bg-zinc-950/[0.06] p-0.5 sm:w-[196px] lg:h-9"
                      >
                        <button
                          type="button"
                          aria-pressed={activePolarity === "참고 사례"}
                          onClick={() => activePolarity !== "참고 사례" && togglePolarity(current, "참고 사례")}
                          className={cn(
                            "inline-flex h-10 items-center justify-center rounded-md px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-8 lg:text-xs",
                            activePolarity === "참고 사례"
                              ? "bg-zinc-900 font-semibold text-white"
                              : "font-medium text-zinc-700 hover:text-zinc-950"
                          )}
                        >
                          참고 사례
                        </button>
                        <button
                          type="button"
                          aria-pressed={activePolarity === "반례"}
                          onClick={() => activePolarity !== "반례" && togglePolarity(current, "반례")}
                          className={cn(
                            "inline-flex h-10 items-center justify-center gap-1 rounded-md px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-8 lg:text-xs",
                            activePolarity === "반례"
                              ? "bg-[#ECDBA6] font-semibold text-zinc-950 ring-1 ring-inset ring-black/20"
                              : "font-medium text-zinc-700 hover:text-zinc-950"
                          )}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          반례
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 컨트롤 2행: 용도별 하위 분류 */}
                  {modalUse === "레퍼런스" ? (
                    <div role="group" aria-label="레퍼런스 대상 바꾸기" className="grid grid-cols-3 gap-1.5 lg:grid-cols-5">
                      {categories.map((name) => {
                        const on = currentEntry?.use === "레퍼런스" && currentEntry.category === name;
                        return (
                          <button
                            key={name}
                            type="button"
                            aria-pressed={on}
                            title={on ? "다시 누르면 빼요" : undefined}
                            onClick={() => classifyReferenceCategory(current, on ? "" : name)}
                            className={cn(
                              "h-11 whitespace-nowrap rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-9",
                              on
                                ? "bg-zinc-900 font-semibold text-white"
                                : "bg-zinc-950/[0.05] font-medium text-zinc-800 hover:bg-zinc-950/[0.1]"
                            )}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>
                  ) : modalUse === "나중에" ? (
                    <div role="group" aria-label="나중에 구분 바꾸기" className="grid grid-cols-3 gap-1.5">
                      {laterKinds.map((kind) => {
                        const on = currentEntry?.use === "나중에" && currentEntry.later_kind === kind;
                        return (
                          <button
                            key={kind}
                            type="button"
                            aria-pressed={on}
                            title={on ? "다시 누르면 빼요" : undefined}
                            onClick={() => classifyLaterKind(current, on ? "" : kind)}
                            className={cn(
                              "h-11 whitespace-nowrap rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-9",
                              on
                                ? "bg-zinc-900 font-semibold text-white"
                                : "bg-zinc-950/[0.05] font-medium text-zinc-800 hover:bg-zinc-950/[0.1]"
                            )}
                          >
                            {kind}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="rounded-lg bg-zinc-950/[0.04] px-3 py-2.5 text-xs text-zinc-700">
                      소재함으로 옮겼어요. 닫으면 목록에서 빠져요.
                    </p>
                  )}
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
