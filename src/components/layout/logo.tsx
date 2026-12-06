import Link from "next/link";
import { Pipo } from "@/components/pipo/pipo";
import { cn } from "@/lib/utils";

export function Logo({ collapsed, href = "/dashboard", className }: { collapsed?: boolean; href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)} aria-label="IPON home">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10">
        <Pipo still size={32} title="IPON logo" />
      </span>
      {!collapsed && (
        <span className="flex flex-col leading-none">
          <span className="text-lg font-extrabold tracking-tight text-foreground">IPON</span>
          <span className="text-[10px] font-medium text-muted-foreground">Save Smart</span>
        </span>
      )}
    </Link>
  );
}
