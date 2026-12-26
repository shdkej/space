import * as React from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TRIAGE_ACTIONS } from "@/components/MobileDeck";
import type { SnsItem, TriageStatus } from "@/types";

interface CompactRowProps {
  item: SnsItem;
  isSeen: boolean;
  onOpen: (item: SnsItem) => void;
  onTriage: (item: SnsItem, status: TriageStatus) => void;
}

/** 모바일 목록 한 줄. 내용을 누르면 그 소재부터 한 장씩 보기로 열린다. */
export const CompactRow = React.memo(function CompactRow({ item, isSeen, onOpen, onTriage }: CompactRowProps) {
  const platform = item.platform === "threads" ? "Threads" : item.platform === "youtube" ? "YouTube" : "Instagram";
  return (
    <article data-id={item.id} className="border-b border-zinc-200/80 bg-white px-3 pb-2 pt-2.5">
      <button type="button" onClick={() => onOpen(item)} className="flex w-full items-start gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[11px] text-zinc-500">
            <span className="shrink-0 font-semibold text-zinc-700">{platform}</span>
            <span className="min-w-0 truncate">{item.author}</span>
            {item.clef && <span className="shrink-0">적합 {item.clef.fit_label}</span>}
            {isSeen && <span className="shrink-0">확인함</span>}
          </span>
          <span className="mt-0.5 block truncate text-[15px] font-semibold leading-snug text-zinc-950">{item.title}</span>
          <span className="line-clamp-2 break-keep text-[13px] leading-snug text-zinc-600">{item.summary}</span>
        </span>
        {item.platform === "youtube" && item.video_id && (
          <span className="relative mt-0.5 block h-[60px] w-[106px] shrink-0 overflow-hidden rounded-lg bg-zinc-100">
            <img
              src={`https://i.ytimg.com/vi/${item.video_id}/mqdefault.jpg`}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <Play className="absolute bottom-1 right-1 h-3.5 w-3.5 fill-white text-white drop-shadow" />
          </span>
        )}
      </button>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {TRIAGE_ACTIONS.map(({ status, icon: Icon, on, off }) => {
          const active = item.triage_status === status;
          return (
            <Button
              key={status}
              size="sm"
              className="h-10"
              variant={active ? on : off}
              aria-pressed={active}
              onClick={() => onTriage(item, active ? "미판별" : status)}
            >
              <Icon className="h-3.5 w-3.5" />
              {status}
            </Button>
          );
        })}
      </div>
    </article>
  );
});
