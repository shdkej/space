import * as React from "react";
import { ArrowUpRight, Lock, Play } from "lucide-react";
import { youTubeId } from "@/lib/itemView";
import type { SnsItem } from "@/types";

declare global {
  interface Window {
    instgrm?: {
      Embeds?: {
        process?: () => void;
      };
    };
  }
}

const loadedScripts: Record<string, boolean> = {};
let processTimer: number | undefined;

export function ensureEmbedScript(platform: "instagram" | "threads") {
  if (!loadedScripts[platform]) {
    loadedScripts[platform] = true;
    const s = document.createElement("script");
    s.async = true;
    s.src =
      platform === "instagram"
        ? "https://www.instagram.com/embed.js"
        : "https://www.threads.com/embed.js";
    s.onload = () => scheduleProcess();
    document.body.appendChild(s);
  }
  scheduleProcess();
}

function scheduleProcess() {
  window.clearTimeout(processTimer);
  processTimer = window.setTimeout(() => {
    window.instgrm?.Embeds?.process?.();
  }, 90);
}

interface EmbedStageProps {
  item: SnsItem;
  eager?: boolean;
  /** 화면에 들어오기 전에 Meta 임베드를 불러온다 (YouTube는 썸네일 유지) */
  preload?: boolean;
  /** 주면 이 높이에 들어오도록 줄인다. 글자를 읽을 수 있는 크기까지만 줄인다. */
  fitHeight?: number;
  /** 영상 설명과 조회수 줄을 빼고 콘텐츠만 보여준다 */
  bare?: boolean;
  /** 2열 칸처럼 좁은 자리에 여백 없이 칸 너비에 맞춘다 */
  tile?: boolean;
  maxHeightClass?: string;
}

export const EmbedStage = React.memo(function EmbedStage({
  item,
  eager = false,
  preload = false,
  fitHeight,
  bare = false,
  tile = false,
  maxHeightClass = "h-[430px]",
}: EmbedStageProps) {
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const scalerRef = React.useRef<HTMLDivElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [hydrated, setHydrated] = React.useState(eager || preload);
  const [ytPlaying, setYtPlaying] = React.useState(eager);

  // 객체가 새로 만들어지면 React가 innerHTML을 다시 써서 임베드가 새로고침된다
  const embedHtml = React.useMemo(() => ({ __html: item.oembed_html }), [item.oembed_html]);

  const isYouTube = item.platform === "youtube";
  const ytId = isYouTube ? youTubeId(item) : "";

  // Lazy mount when approaching viewport (Meta platforms)
  React.useEffect(() => {
    if (isYouTube || hydrated || !item.oembed_ok) return;
    const el = viewportRef.current;
    if (!el || !("IntersectionObserver" in window)) {
      setHydrated(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHydrated(true);
          io.disconnect();
        }
      },
      { rootMargin: "360px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [isYouTube, hydrated, item.oembed_ok]);

  // Trigger Meta script hydration
  React.useEffect(() => {
    if (isYouTube || !hydrated || !item.oembed_ok || !item.oembed_html) return;
    ensureEmbedScript(item.platform as "instagram" | "threads");
  }, [isYouTube, hydrated, item.oembed_ok, item.oembed_html, item.platform]);

  // Keep Meta embed scaled cleanly only when narrower than native width
  React.useEffect(() => {
    if (isYouTube || !hydrated || !item.oembed_ok) return;
    const vp = viewportRef.current;
    const sc = scalerRef.current;
    const wr = wrapRef.current;
    if (!vp || !sc || !wr) return;

    const recalc = () => {
      const naturalW = item.platform === "instagram" ? 328 : 316;
      const availW = tile ? vp.clientWidth : Math.max(200, vp.clientWidth - 20);
      if (availW <= 0) return;
      if (fitHeight !== undefined) {
        const w = Math.max(naturalW, Math.min(availW, 400));
        const full = Math.min(1, availW / w);
        sc.style.width = `${w}px`;
        const fullH = sc.scrollHeight || 400;
        const min = item.platform === "instagram" ? 0.6 : 0.85;
        const scale = Math.min(full, Math.max(min, (fitHeight - 20) / fullH));
        sc.style.transform = `scale(${scale.toFixed(4)})`;
        wr.style.width = `${Math.floor(w * scale)}px`;
        wr.style.margin = "0 auto";
        wr.style.height = `${Math.ceil(fullH * scale)}px`;
        return;
      }
      const ratio = availW < naturalW ? availW / naturalW : 1;
      sc.style.width = ratio < 1 ? `${naturalW}px` : "100%";
      sc.style.transform = ratio < 1 ? `scale(${ratio.toFixed(4)})` : "none";
      const h = sc.scrollHeight || 400;
      wr.style.height = `${Math.ceil(h * ratio)}px`;
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(vp);
    ro.observe(sc);
    return () => ro.disconnect();
  }, [isYouTube, hydrated, item.oembed_ok, item.platform, fitHeight, tile]);

  // YouTube fast thumbnail facade -> live nocookie iframe on click
  if (isYouTube && ytId) {
    return (
      <div className={`flex flex-col justify-between ${bare ? "px-3" : "bg-zinc-50/70 p-3.5"} ${maxHeightClass}`}>
        <div className="relative w-full overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-950 aspect-video">
          {ytPlaying ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0&autoplay=${eager ? 0 : 1}`}
              title={item.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : (
            <button
              type="button"
              onClick={() => setYtPlaying(true)}
              className="group relative block h-full w-full text-left"
              aria-label="YouTube 영상 재생"
            >
              <img
                src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`}
                alt={item.title}
                loading="lazy"
                className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/35">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition group-hover:scale-105">
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                </span>
              </div>
              <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
                {item.format}
              </span>
            </button>
          )}
        </div>

        {!bare && (
        <>
        <div className="mt-3 flex-1 overflow-y-auto thin-scroll rounded-xl border border-zinc-200/70 bg-white/90 p-3">
          <div className="mb-1 text-[10.5px] font-semibold text-zinc-400">
            {item.captions ? "첫 30초 자막" : "영상 설명"}
          </div>
          <p className="text-xs leading-relaxed text-zinc-600 whitespace-pre-line line-clamp-6">
            {item.captions || item.content}
          </p>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400">
          <span>{item.views ? `조회수 ${item.views}` : "YouTube"}</span>
          <a
            href={item.canonical_url}
            target="_blank"
            rel="noopener noreferrer"
            className="-my-2 inline-flex h-10 items-center gap-0.5 font-medium text-zinc-700 hover:text-zinc-950 lg:my-0 lg:h-auto"
          >
            YouTube에서 보기
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
        </>
        )}
      </div>
    );
  }

  if (bare && (!item.oembed_ok || !item.oembed_html)) {
    return (
      <div className="mx-4 flex h-11 items-center justify-between text-[13px] text-zinc-600">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5" />
          임베드 비공개
        </span>
        <a
          href={item.canonical_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-1 font-medium text-zinc-900"
        >
          원문에서 확인
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    );
  }

  if (!item.oembed_ok || !item.oembed_html) {
    return (
      <div className={`flex flex-col justify-between p-5 ${maxHeightClass} bg-zinc-50/70`}>
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-zinc-200/70 px-2.5 py-1 text-[11px] font-medium text-zinc-600">
            <Lock className="h-3 w-3" />
            임베드 비공개 · 제한 게시물
          </div>
          <p className="text-sm leading-relaxed text-zinc-600 line-clamp-7">{item.content}</p>
        </div>
        <div className="flex items-center justify-between border-t border-zinc-200/70 pt-3">
          <span className="text-xs text-zinc-400">{item.format}</span>
          <a
            href={item.canonical_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-900 hover:underline"
          >
            원문에서 확인
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={viewportRef}
      data-hydrated={hydrated ? "true" : "false"}
      className={`embed-viewport thin-scroll relative overflow-x-hidden overflow-y-hidden ${tile ? "" : "p-2.5"} ${bare || tile ? "" : "md:overflow-y-auto"} ${maxHeightClass}`}
    >
      {hydrated ? (
        <div ref={wrapRef} className="relative w-full">
          <div
            ref={scalerRef}
            className="embed-scaler"
            dangerouslySetInnerHTML={embedHtml}
          />
        </div>
      ) : (
        <div className="flex h-full flex-col justify-between rounded-xl border border-zinc-200/70 bg-white p-4">
          <div className="space-y-2.5">
            <div className="h-3 w-28 animate-pulse rounded bg-zinc-100" />
            <p className="text-xs leading-relaxed text-zinc-500 line-clamp-6">{item.content}</p>
          </div>
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>{item.author}</span>
            <span>임베드 대기 중</span>
          </div>
        </div>
      )}
    </div>
  );
});
