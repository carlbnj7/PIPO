import { getCategory } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function CategoryIcon({ category, type = "expense", size = "md", className }: { category: string; type?: "income" | "expense"; size?: "sm" | "md" | "lg"; className?: string }) {
  const def = getCategory(category, type);
  const Icon = def.icon;
  const box = size === "sm" ? "h-8 w-8 rounded-lg" : size === "lg" ? "h-12 w-12 rounded-2xl" : "h-10 w-10 rounded-xl";
  const icon = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-6 w-6" : "h-5 w-5";
  return (
    <span className={cn("grid shrink-0 place-items-center", box, className)} style={{ backgroundColor: `${def.color}1A`, color: def.color }} aria-hidden>
      <Icon className={icon} />
    </span>
  );
}
