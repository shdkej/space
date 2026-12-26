import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        default: "bg-zinc-900 text-zinc-50 hover:bg-zinc-800 shadow-sm",
        secondary: "bg-zinc-100 text-zinc-900 hover:bg-zinc-200/80",
        outline: "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 hover:border-zinc-300",
        ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950",
        adopt: "border border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/80",
        adoptActive: "bg-emerald-700 text-white border border-emerald-700 hover:bg-emerald-800 shadow-sm",
        hold: "border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100/80",
        holdActive: "bg-amber-400 text-zinc-950 border border-amber-400 hover:bg-amber-500 shadow-sm",
        pass: "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
        passActive: "bg-zinc-800 text-white border border-zinc-800 hover:bg-zinc-900 shadow-sm",
        exclude: "border border-slate-200/90 bg-slate-50/60 text-slate-500 hover:bg-slate-100 hover:text-slate-800",
        excludeActive: "bg-slate-600 text-white border border-slate-600 hover:bg-slate-700 shadow-sm",
        clef: "border border-violet-200 bg-violet-50/70 text-violet-700 hover:bg-violet-100/80",
      },
      size: {
        default: "h-9 px-3.5 text-sm",
        sm: "h-8 px-2.5 text-xs",
        xs: "h-7 px-2 text-xs",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";
