import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-sky-600 text-white hover:bg-sky-500 border border-sky-500/50",
        secondary: "bg-[#141f38] text-slate-200 hover:bg-[#1c2b4d] border border-[#243456]",
        outline: "border border-[#243456] bg-transparent text-slate-200 hover:bg-[#141f38]",
        ghost: "text-slate-300 hover:bg-[#141f38] hover:text-white",
        destructive: "bg-rose-600/20 text-rose-300 border border-rose-500/40 hover:bg-rose-600/30",
        bull: "bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/30",
      },
      size: {
        default: "h-8 px-3 py-1.5",
        sm: "h-7 px-2.5 text-[11px]",
        lg: "h-9 px-4 text-sm",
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
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";

