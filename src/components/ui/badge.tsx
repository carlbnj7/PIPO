import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors [&_svg]:size-3", {
  variants: {
    variant: {
      default: "bg-primary/10 text-primary dark:bg-primary/15",
      secondary: "bg-muted text-muted-foreground",
      success: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
      warning: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
      destructive: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400",
      outline: "border text-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
