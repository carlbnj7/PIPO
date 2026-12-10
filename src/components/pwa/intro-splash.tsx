"use client";

import * as React from "react";
import { Pipo } from "@/components/pipo/pipo";

const SESSION_KEY = "pipo:intro";
/** Shortest time the intro stays up, counted from when the page started loading. */
const MIN_MS = 1500;
const MIN_MS_REDUCED_MOTION = 600;
const FADE_MS = 450;

/**
 * Runs before first paint (inlined in <head>). The intro shows once each time PIPO is opened:
 * the first page load of a session. Reloads and later pages skip it with no flash.
 */
export const INTRO_BOOT_SCRIPT = `(function(){var d=document.documentElement;try{var s=sessionStorage;if(s.getItem('${SESSION_KEY}')){d.classList.add('intro-done')}else{s.setItem('${SESSION_KEY}','1')}}catch(e){d.classList.add('intro-done')}})();`;

/**
 * PIPO's intro screen. It is part of the server HTML, so it covers the page from the first
 * frame while the app loads, then fades out once the app is ready (at least MIN_MS after
 * opening). A CSS fallback hides it after 6 seconds no matter what.
 */
export function IntroSplash() {
  const [phase, setPhase] = React.useState<"show" | "leaving" | "gone">("show");

  React.useEffect(() => {
    const html = document.documentElement;
    if (html.classList.contains("intro-done")) {
      setPhase("gone");
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = Math.max(0, (reduced ? MIN_MS_REDUCED_MOTION : MIN_MS) - performance.now());
    let fade: number | undefined;
    const leave = window.setTimeout(() => {
      setPhase("leaving");
      fade = window.setTimeout(() => {
        html.classList.add("intro-done");
        setPhase("gone");
      }, reduced ? 0 : FADE_MS);
    }, wait);
    return () => {
      window.clearTimeout(leave);
      if (fade !== undefined) window.clearTimeout(fade);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div className="pipo-intro" data-leaving={phase === "leaving" ? "" : undefined} data-testid="intro" role="status" aria-live="polite">
      <div className="pipo-intro-content">
        <div className="pipo-intro-mascot">
          <Pipo action="wave" size={140} title="PIPO waving hello" />
        </div>
        <p className="pipo-intro-name">PIPO</p>
        <p className="pipo-intro-tagline">Save Smart. Spend Wisely. Live Better.</p>
        <div className="pipo-intro-bar" aria-hidden>
          <span />
        </div>
        <span className="sr-only">Opening PIPO…</span>
      </div>
    </div>
  );
}
