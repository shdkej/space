import { cn } from "@/lib/utils";
import { USAGE_STATES, type SnsItem, type UsageState } from "@/types";

/** 채택한 소재의 사용 여부. 채택을 풀면 숨기기만 하고 값은 남긴다. */
export function UsageToggle({
  item,
  disabled,
  onChange,
  className,
}: {
  item: SnsItem;
  disabled?: boolean;
  onChange: (item: SnsItem, state: UsageState) => void;
  className?: string;
}) {
  if (item.triage_status !== "채택") return null;
  return (
    <div className={cn("flex items-center justify-between gap-2", className)}>
      <span className="text-xs font-medium text-zinc-600">사용 여부</span>
      <div role="group" aria-label="사용 여부" className="flex items-center gap-0.5 rounded-lg bg-zinc-100 p-0.5">
        {USAGE_STATES.map((state) => {
          const on = (item.use_state || "사용 전") === state;
          return (
            <button
              key={state}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              title={state === "사용함" ? "이 소재로 콘텐츠를 만들었으면 선택하세요" : undefined}
              onClick={() => !on && onChange(item, state)}
              className={cn(
                "h-10 min-w-16 rounded-md px-2 text-xs transition disabled:opacity-50 lg:h-auto lg:min-w-0 lg:py-1 lg:text-[11px]",
                on ? "bg-white font-semibold text-zinc-950 shadow-sm" : "font-medium text-zinc-600 hover:text-zinc-900"
              )}
            >
              {state}
            </button>
          );
        })}
      </div>
    </div>
  );
}
