import { Check, Clock, EyeOff, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SnsItem, TriageStatus } from "@/types";

export const TRIAGE_ACTIONS = [
  { status: "채택", icon: Check, on: "adoptActive", off: "adopt" },
  { status: "보류", icon: Clock, on: "holdActive", off: "hold" },
  { status: "패스", icon: X, on: "passActive", off: "pass" },
  { status: "제외", icon: EyeOff, on: "excludeActive", off: "exclude" },
] as const;

/** 카드가 바뀐 직후의 두 번째 탭이 다음 소재까지 판별하지 않게 막는 시간 */
export const TAP_GUARD_MS = 250;

export interface UndoEntry<T extends string = TriageStatus> {
  id: string;
  kind?: "status" | "use_tag";
  from: T;
  to: T;
  label?: string;
}

interface TriageButtonsProps {
  item: SnsItem;
  /** 2열 칸처럼 좁은 자리에서는 아이콘 아래에 글자를 둔다 */
  narrow?: boolean;
  className?: string;
  onTriage: (item: SnsItem, status: TriageStatus) => void;
}

export function TriageButtons({ item, narrow = false, className, onTriage }: TriageButtonsProps) {
  return (
    <div
      className={cn(
        "grid",
        narrow ? "grid-cols-2 gap-1 min-[375px]:grid-cols-4 min-[375px]:gap-0.5" : "grid-cols-4 gap-1.5",
        className
      )}
    >
      {TRIAGE_ACTIONS.map(({ status, icon: Icon, on, off }) => {
        const active = item.triage_status === status;
        return (
          <Button
            key={status}
            className={cn(
              "h-11 px-0 font-semibold",
              narrow ? "gap-1 text-[11px] min-[375px]:flex-col min-[375px]:gap-0" : "gap-1 text-[13px]"
            )}
            variant={active ? on : off}
            aria-pressed={active}
            onClick={() => onTriage(item, status)}
          >
            <Icon className="h-4 w-4" />
            {status}
          </Button>
        );
      })}
    </div>
  );
}

export function UndoBar<T extends string = TriageStatus>({
  entry,
  synced,
  className,
  onUndo,
}: {
  entry: UndoEntry<T>;
  synced: boolean;
  className?: string;
  onUndo: () => void;
}) {
  return (
    <div
      role="status"
      className={cn(
        "mx-auto flex h-11 max-w-sm items-center justify-between rounded-xl bg-zinc-900 pl-4 pr-1 text-xs font-medium text-white shadow-lg",
        className
      )}
    >
      <span className="min-w-0 truncate">
        {entry.label || entry.to}
        {!synced && <span className="text-zinc-300"> · Notion 미저장 (로그인 필요)</span>}
      </span>
      <button type="button" onClick={onUndo} className="inline-flex h-11 shrink-0 items-center gap-1 px-3 font-semibold">
        <Undo2 className="h-3.5 w-3.5" />
        되돌리기
      </button>
    </div>
  );
}
