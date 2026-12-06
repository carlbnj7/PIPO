"use client";

import * as React from "react";
import { Pipo, type PipoAction, type PipoMood } from "./pipo";
import { SpeechBubble } from "./speech-bubble";
import { randomCheer } from "./messages";
import { cn } from "@/lib/utils";

/**
 * Tap / click PIPO for a playful reaction and a motivational message.
 * `message` is the contextual message shown by default.
 */
export function InteractivePipo({
  mood = "happy",
  initialAction = "idle",
  message,
  size = 140,
  holdingCoin,
  className,
  bubbleSide = "top",
  autoHideMs = 4200,
}: {
  mood?: PipoMood;
  initialAction?: PipoAction;
  message?: string | null;
  size?: number;
  holdingCoin?: boolean;
  className?: string;
  bubbleSide?: "top" | "right";
  autoHideMs?: number | null;
}) {
  const [action, setAction] = React.useState<PipoAction>(initialAction);
  const [playKey, setPlayKey] = React.useState(0);
  const [bubble, setBubble] = React.useState<string | null>(message ?? null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    setBubble(message ?? null);
  }, [message]);

  React.useEffect(() => {
    if (initialAction === "wave") {
      const t = setTimeout(() => setAction("idle"), 4200);
      return () => clearTimeout(t);
    }
  }, [initialAction]);

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const onTap = () => {
    setAction("boop");
    setPlayKey((k) => k + 1);
    setBubble((prev) => randomCheer(prev ?? undefined));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setAction("idle");
      if (autoHideMs !== null) setBubble(message ?? null);
    }, autoHideMs ?? 4200);
  };

  return (
    <div className={cn("flex items-center gap-2", bubbleSide === "top" ? "flex-col" : "flex-row", className)}>
      {bubbleSide === "top" && <SpeechBubble message={bubble} className="max-w-[260px] text-center" side="top" />}
      <button
        type="button"
        onClick={onTap}
        className="shrink-0 rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
        aria-label="Tap PIPO for a motivational message"
      >
        <Pipo mood={mood} action={action} playKey={playKey} size={size} holdingCoin={holdingCoin} />
      </button>
      {bubbleSide === "right" && <SpeechBubble message={bubble} className="max-w-[240px]" side="right" />}
    </div>
  );
}
