import * as React from "react";
import { ArrowUpRight, Lock } from "lucide-react";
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
  maxHeightClass?: string;
}

export const EmbedStage = React.memo(function EmbedStage({
  item,
  eager = false,
  maxHeightClass = "h-[430px]",
}: EmbedStageProps) {
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const scalerRef = React.useRef<HTMLDivElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [hydrated, setHydrated] = React.useState(eager);

  // Lazy mount when approaching viewport
  React.useEffect(() => {
    if (hydrated || !item.oembed_ok) return;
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
  }, [hydrated, item.oembed_ok]);

  // Trigger Meta script hydration
  React.useEffect(() => {
    if (!hydrated || !item.oembed_ok || !item.oembed_html) return;
    ensureEmbedScript(item.platform);
  }, [hydrated, item.oembed_ok, item.oembed_html, item.platform]);

  // Keep embed scaled cleanly only when narrower than native width
  React.useEffect(() => {
    if (!hydrated || !item.oembed_ok) return;
    const vp = viewportRef.current;
    const sc = scalerRef.current;
    const wr = wrapRef.current;
    if (!vp || !sc || !wr) return;

    const recalc = () => {
      const naturalW = item.platform === "instagram" ? 328 : 316;
      const availW = Math.max(200, vp.clientWidth - 20);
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
  }, [hydrated, item.oembed_ok, item.platform]);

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
      className={`embed-viewport thin-scroll relative overflow-y-auto overflow-x-hidden p-2.5 ${maxHeightClass}`}
    >
      {hydrated ? (
        <div ref={wrapRef} className="relative w-full">
          <div
            ref={scalerRef}
            className="embed-scaler"
            dangerouslySetInnerHTML={{ __html: item.oembed_html }}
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
