import { cn } from "@/lib/utils";

interface ViewMenuProps<T extends string> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** 보기 전환 메뉴. 칸 너비가 같아 무엇을 골라도 자리가 움직이지 않는다. */
export function ViewMenu<T extends string>({ value, options, onChange, className }: ViewMenuProps<T>) {
  return (
    <div
      role="group"
      aria-label="보기"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      className={cn("grid h-11 rounded-lg bg-zinc-300/60 p-0.5 lg:bg-white/10 lg:h-8", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-10 whitespace-nowrap rounded-md text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-7 lg:text-xs",
            value === o.value ? "bg-white font-semibold text-zinc-950 shadow-sm" : "font-medium text-zinc-700 hover:text-zinc-950 lg:text-zinc-300 lg:hover:text-white"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
