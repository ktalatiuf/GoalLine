import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground",
        outline: "text-foreground",
        rising:
          "border-rose-400/20 bg-rose-400/10 text-rose-400",
        falling:
          "border-emerald-400/20 bg-emerald-400/10 text-emerald-400",
        stable:
          "border-brand-400/20 bg-brand-400/10 text-brand-400",
        volatile:
          "border-gold-400/20 bg-gold-400/10 text-gold-400",
        buy:
          "border-emerald-400/20 bg-emerald-400/10 text-emerald-400",
        wait:
          "border-rose-400/20 bg-rose-400/10 text-rose-400",
        monitor:
          "border-gold-400/20 bg-gold-400/10 text-gold-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
