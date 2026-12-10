import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, initials } from "@/lib/utils";
import type { PersonBasics } from "@/lib/types";

export function PersonAvatar({ person, className }: { person: Pick<PersonBasics, "full_name" | "avatar_url">; className?: string }) {
  return (
    <Avatar className={cn("h-10 w-10", className)}>
      {person.avatar_url && <AvatarImage src={person.avatar_url} alt="" />}
      <AvatarFallback className="bg-emerald-100 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{initials(person.full_name)}</AvatarFallback>
    </Avatar>
  );
}

/** Overlapping avatars with a "+N" chip, e.g. on shared goal cards. */
export function AvatarStack({ people, max = 4, className }: { people: Pick<PersonBasics, "full_name" | "avatar_url">[]; max?: number; className?: string }) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className={cn("flex -space-x-2", className)}>
      {shown.map((p, i) => (
        <PersonAvatar key={i} person={p} className="h-7 w-7 text-[10px] ring-2 ring-card" />
      ))}
      {extra > 0 && (
        <span className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground ring-2 ring-card">+{extra}</span>
      )}
    </div>
  );
}

/** "Ana Santos" + "@anasantos1234" on two lines, truncating. */
export function PersonName({ person, suffix, className }: { person: Pick<PersonBasics, "full_name" | "username">; suffix?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="truncate text-sm font-semibold">
        {person.full_name || `@${person.username}`}
        {suffix}
      </p>
      <p className="truncate text-xs text-muted-foreground">@{person.username}</p>
    </div>
  );
}
