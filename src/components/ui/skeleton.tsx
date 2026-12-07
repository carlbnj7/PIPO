import { cn } from "@/lib/utils";

/** A <span> (display: block) so it is valid inside text elements such as <p> while loading. */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("block animate-pulse rounded-xl bg-foreground/[0.06]", className)} aria-hidden {...props} />;
}

export { Skeleton };
