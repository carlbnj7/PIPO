"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { useMoney } from "@/components/session-provider";
import { cn } from "@/lib/utils";

/** Money input with currency prefix and a numeric keypad on phones. */
export const AmountInput = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">>(
  ({ className, ...props }, ref) => {
    const { symbol } = useMoney();
    return (
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">{symbol}</span>
        <Input
          ref={ref}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          className={cn("tabular font-semibold", symbol.length > 1 ? "pl-12" : "pl-8", className)}
          {...props}
        />
      </div>
    );
  },
);
AmountInput.displayName = "AmountInput";
