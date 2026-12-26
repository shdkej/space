import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  dot?: string;
  count?: number;
}

interface SelectProps {
  label: string;
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  className?: string;
  /** 버튼 안에 선택값 대신 보여줄 내용. 선택값은 label에 넣어 읽어 준다. */
  children?: React.ReactNode;
}

/** shadcn Select를 이 화면에서 쓰는 한 가지 형태로 묶은 것 */
export function Select({ label, value, options, onValueChange, className, children }: SelectProps) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        aria-label={label}
        className={cn(
          "inline-flex h-10 min-w-0 shrink-0 items-center justify-between gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-2.5 text-[13px] font-medium text-zinc-800 transition-colors",
          "hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-zinc-400 lg:h-8 lg:px-2.5 lg:text-xs",
          className
        )}
      >
        {children ?? (
          <>
            <SelectPrimitive.Value />
            <SelectPrimitive.Icon asChild>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            </SelectPrimitive.Icon>
          </>
        )}
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="z-[60] min-w-[max(var(--radix-select-trigger-width),10rem)] overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.25)]"
        >
          <SelectPrimitive.Viewport className="max-h-[var(--radix-select-content-available-height)] p-1">
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className="relative flex h-11 cursor-default select-none items-center rounded-lg pl-3 pr-9 text-sm outline-none data-[highlighted]:bg-zinc-100 data-[state=checked]:font-semibold lg:h-8 lg:text-xs"
              >
                <SelectPrimitive.ItemText>
                  <span className="inline-flex items-center gap-2">
                    {o.dot && <span className={cn("h-1.5 w-1.5 rounded-full", o.dot)} />}
                    {o.label}
                    {o.count !== undefined && <span className="font-normal tabular-nums text-zinc-500">{o.count}</span>}
                  </span>
                </SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-3">
                  <Check className="h-4 w-4" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
