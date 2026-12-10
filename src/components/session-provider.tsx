"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatMoney, HIDDEN_AMOUNT, currencySymbol } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { friendlyError } from "@/lib/utils";
import type { Money, Profile, UserPreferences } from "@/lib/types";

interface SessionValue {
  userId: string;
  email: string;
  profile: Profile;
  prefs: UserPreferences;
  updatePrefs: (patch: Partial<UserPreferences>) => Promise<void>;
  updateProfile: (patch: Partial<Pick<Profile, "full_name" | "avatar_url" | "monthly_income" | "username" | "discoverable">>) => Promise<void>;
}

const SessionContext = React.createContext<SessionValue | null>(null);

export function SessionProvider({
  userId,
  email,
  initialProfile,
  initialPrefs,
  children,
}: {
  userId: string;
  email: string;
  initialProfile: Profile;
  initialPrefs: UserPreferences;
  children: React.ReactNode;
}) {
  const qc = useQueryClient();
  const supabase = createClient();
  const { setTheme } = useTheme();

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    initialData: initialProfile,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
      if (error) throw error;
      return data as Profile;
    },
  });

  const { data: prefs } = useQuery({
    queryKey: ["prefs"],
    initialData: initialPrefs,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_preferences").select("*").eq("user_id", userId).single();
      if (error) throw error;
      return data as UserPreferences;
    },
  });

  // Keep next-themes in sync with the stored preference
  const storedTheme = prefs.theme;
  React.useEffect(() => {
    setTheme(storedTheme);
  }, [storedTheme, setTheme]);

  const prefsMutation = useMutation({
    mutationFn: async (patch: Partial<UserPreferences>) => {
      const { error } = await supabase.from("user_preferences").update(patch).eq("user_id", userId);
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ["prefs"] });
      const previous = qc.getQueryData<UserPreferences>(["prefs"]);
      qc.setQueryData<UserPreferences>(["prefs"], (old) => (old ? { ...old, ...patch } : old));
      return { previous };
    },
    onError: (err, _patch, ctx) => {
      if (ctx?.previous) qc.setQueryData(["prefs"], ctx.previous);
      toast.error(friendlyError(err));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["prefs"] }),
  });

  const profileMutation = useMutation({
    mutationFn: async (patch: Partial<Profile>) => {
      const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }),
    onError: (err) => toast.error(friendlyError(err)),
  });

  const value = React.useMemo<SessionValue>(
    () => ({
      userId,
      email,
      profile,
      prefs,
      updatePrefs: (patch) => prefsMutation.mutateAsync(patch),
      updateProfile: (patch) => profileMutation.mutateAsync(patch),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, email, profile, prefs],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = React.useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}

/** Currency formatting that honours the privacy toggle and preferred currency. */
export function useMoney() {
  const { prefs, updatePrefs } = useSession();
  const hidden = prefs.hide_amounts;
  const currency = prefs.currency;
  return React.useMemo(
    () => ({
      hidden,
      currency,
      symbol: currencySymbol(currency),
      format: (v: Money | null | undefined, opts?: { compact?: boolean; signed?: boolean }) =>
        hidden ? `${currencySymbol(currency)}${HIDDEN_AMOUNT}` : formatMoney(v, currency, opts),
      /** For chart axes. */
      axis: (v: number) => (hidden ? "•••" : formatMoney(v, currency, { compact: true })),
      toggleHidden: () => updatePrefs({ hide_amounts: !hidden }),
    }),
    [hidden, currency, updatePrefs],
  );
}

export function useDateFormat() {
  const { prefs } = useSession();
  return React.useCallback((v: string | Date | null | undefined) => formatDate(v, prefs.date_format), [prefs.date_format]);
}
