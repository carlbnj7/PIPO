"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock, Loader2, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PersonAvatar } from "./person-avatar";
import { usePeopleSearch } from "@/lib/queries/social";
import { supabase, unwrap } from "@/lib/queries/core";
import { useFinanceAction } from "@/lib/queries/mutation";
import { useDebounce } from "@/lib/use-debounce";
import { cn } from "@/lib/utils";
import type { PersonSearchResult } from "@/lib/types";

/** Bolds the part of `text` that matches what was typed. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-[3px] bg-primary/15 text-inherit">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/** Search box with a live dropdown of people as you type their name or @username. */
export function PeopleSearch({ autoFocus }: { autoFocus?: boolean }) {
  const [text, setText] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const query = useDebounce(text, 250);
  const ready = query.trim().replace(/^@/, "").length >= 2;
  const { data: results = [], isFetching, error } = usePeopleSearch(query);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listId = React.useId();

  React.useEffect(() => {
    function onDown(e: MouseEvent | TouchEvent) {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, []);

  const add = useFinanceAction(
    async (p: PersonSearchResult) => unwrap(await supabase().rpc("send_friend_request", { p_user_id: p.id })) as string,
    {
      success: (r, p) => {
        const first = p.full_name.split(" ")[0] || `@${p.username}`;
        return r === "friend" ? `You and ${first} are now friends!` : `Friend request sent to ${first}`;
      },
    },
  );

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      boxRef.current?.querySelector<HTMLButtonElement>("[data-result-action]")?.focus();
    }
  }

  function onListKeyDown(e: React.KeyboardEvent<HTMLUListElement>) {
    const items = [...(boxRef.current?.querySelectorAll<HTMLButtonElement>("[data-result-action]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[Math.min(items.length - 1, i + 1)]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (i <= 0) inputRef.current?.focus();
      else items[i - 1]?.focus();
    } else if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.focus();
    }
  }

  const showList = open && text.trim().length > 0;
  const pendingId = add.isPending ? add.variables?.id : null;

  return (
    <div ref={boxRef} className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        ref={inputRef}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search by name or @username"
        aria-label="Search people by name or username"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        className="h-12 rounded-2xl pl-11 pr-10 text-base [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          onClick={() => {
            setText("");
            inputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5"
          aria-label="Clear search"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <AnimatePresence>
        {showList && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="glass-strong absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl p-1.5"
          >
            <div aria-live="polite" className="sr-only">
              {ready && !isFetching ? `${results.length} ${results.length === 1 ? "person" : "people"} found` : ""}
            </div>
            {!ready ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">Keep typing: at least 2 letters.</p>
            ) : error ? (
              <p className="px-3 py-3 text-sm text-destructive">Search isn&apos;t available right now. Please try again.</p>
            ) : results.length === 0 ? (
              isFetching ? (
                <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Searching…
                </p>
              ) : (
                <p className="px-3 py-3 text-sm text-muted-foreground">No one found. Check the spelling, or ask for their @username.</p>
              )
            ) : (
              <ul id={listId} aria-label="People" onKeyDown={onListKeyDown} className={cn("grid max-h-[min(360px,50dvh)] gap-0.5 overflow-y-auto", isFetching && "opacity-70")}>
                {results.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-foreground/[0.04]">
                    <PersonAvatar person={p} className="h-10 w-10" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        <Highlight text={p.full_name || `@${p.username}`} query={query} />
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        @<Highlight text={p.username} query={query} />
                      </p>
                    </div>
                    {p.relation === "friend" ? (
                      <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                        <Check className="h-3.5 w-3.5" /> Friends
                      </span>
                    ) : p.relation === "requested" ? (
                      <span className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" /> Requested
                      </span>
                    ) : (
                      <Button data-result-action size="sm" loading={pendingId === p.id} disabled={!!pendingId} onClick={() => add.mutate(p)} className="h-9 rounded-full px-3.5">
                        {p.relation === "incoming" ? (
                          <>
                            <Check /> Accept
                          </>
                        ) : (
                          <>
                            <UserPlus /> Add
                          </>
                        )}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
