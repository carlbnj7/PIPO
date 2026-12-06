import { Pipo } from "./pipo";

export function PipoLoader({ label = "Counting your coins…", size = 96 }: { label?: string; size?: number }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10" role="status" aria-live="polite">
      <Pipo action="loading" size={size} title="PIPO is loading" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
