import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-zinc-900 text-zinc-50",
        secondary: "border-transparent bg-zinc-100 text-zinc-700",
        outline: "border-zinc-200 bg-white text-zinc-600",
        emerald: "border-emerald-200/80 bg-emerald-50 text-emerald-700",
        amber: "border-amber-200/80 bg-amber-50 text-amber-700",
        violet: "border-violet-200/80 bg-violet-50 text-violet-700",
        rose: "border-rose-200/80 bg-rose-50 text-rose-700",
        sky: "border-sky-200/80 bg-sky-50 text-sky-700",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
