import { Pipo, type PipoMood } from "@/components/pipo/pipo";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  mood = "happy",
  className,
  compact,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  mood?: PipoMood;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 text-center", compact ? "py-6" : "py-12", className)}>
      <Pipo mood={mood} action="idle" size={compact ? 84 : 120} />
      <h3 className={cn("mt-3 font-semibold", compact ? "text-sm" : "text-base")}>{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
