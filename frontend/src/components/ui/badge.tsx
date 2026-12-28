import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-sky-500/15 text-sky-300 border-sky-500/30",
        bull: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
        bear: "bg-rose-500/15 text-rose-300 border-rose-500/30",
        warn: "bg-amber-500/15 text-amber-300 border-amber-500/30",
        neutral: "bg-slate-500/15 text-slate-300 border-slate-500/30",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

