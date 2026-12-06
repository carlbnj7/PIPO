"use client";

import { Lock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { Achievement } from "@/lib/finance/achievements";
import { cn } from "@/lib/utils";

export function BadgeGrid({ achievements }: { achievements: Achievement[] }) {
  const unlocked = achievements.filter((a) => a.unlocked).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Achievement badges</CardTitle>
        <CardDescription>
          {unlocked} of {achievements.length} unlocked
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {achievements.map((a) => {
            const Icon = a.icon;
            return (
              <li key={a.id} className={cn("flex flex-col items-center rounded-2xl border p-4 text-center", a.unlocked ? "bg-gradient-to-b from-primary/10 to-transparent" : "opacity-70")}>
                <span
                  className={cn(
                    "relative grid h-12 w-12 place-items-center rounded-full",
                    a.unlocked ? "bg-primary text-primary-foreground shadow-soft" : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="h-6 w-6" aria-hidden />
                  {!a.unlocked && (
                    <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border bg-card">
                      <Lock className="h-3 w-3" aria-hidden />
                    </span>
                  )}
                </span>
                <p className="mt-2 text-sm font-semibold">{a.title}</p>
                <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{a.description}</p>
                {!a.unlocked && <Progress value={a.progress} className="mt-2 h-1.5" aria-label={`${a.title} progress`} />}
                <span className="sr-only">{a.unlocked ? "Unlocked" : `Locked, ${a.progress}%`}</span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
