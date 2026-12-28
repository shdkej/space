import * as React from "react";
import { cn } from "@/lib/utils";

interface ViewMenuProps<T extends string> {
  value: T;
  options: { value: T; label: React.ReactNode }[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

/** 보기 전환 메뉴. 칸 너비가 같아 무엇을 골라도 자리가 움직이지 않는다. */
export function ViewMenu<T extends string>({ value, options, onChange, ariaLabel = "보기", className }: ViewMenuProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      className={cn("grid h-11 rounded-lg bg-zinc-950/[0.06] p-0.5 lg:h-8", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-7 lg:text-xs",
            value === o.value ? "bg-white font-semibold text-zinc-950 shadow-sm" : "font-medium text-zinc-700 hover:text-zinc-950"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
