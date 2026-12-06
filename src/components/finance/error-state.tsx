"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pipo } from "@/components/pipo/pipo";
import { friendlyError } from "@/lib/utils";

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center" role="alert">
      <Pipo mood="worried" size={96} still />
      <h3 className="mt-3 font-semibold">Couldn&apos;t load this</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{friendlyError(error)}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw /> Try again
        </Button>
      )}
    </div>
  );
}
