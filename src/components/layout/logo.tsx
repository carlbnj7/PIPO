import Link from "next/link";
import { Pipo } from "@/components/pipo/pipo";
import { cn } from "@/lib/utils";

export function Logo({ collapsed, href = "/dashboard", className }: { collapsed?: boolean; href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)} aria-label="PIPO home">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/70 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_2px_6px_-2px_rgba(6,78,59,0.25)] dark:bg-white/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
        <Pipo still size={32} title="PIPO logo" />
      </span>
      {!collapsed && (
        <span className="flex flex-col leading-none">
          <span className="text-lg font-extrabold tracking-tight text-foreground">PIPO</span>
          <span className="text-[10px] font-medium text-muted-foreground">Save Smart</span>
        </span>
      )}
    </Link>
  );
}
