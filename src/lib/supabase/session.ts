import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./server";
import type { Profile, UserPreferences } from "@/lib/types";

/** Loads the signed-in user with profile + preferences (creating rows if missing). */
export async function getSessionData() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  // Safety net for accounts created before the sign-up trigger existed.
  if (!profile) {
    const res = await supabase
      .from("profiles")
      .upsert({ id: user.id, full_name: (user.user_metadata?.full_name as string | undefined) ?? "" })
      .select("*")
      .single();
    profile = res.data;
  }
  if (!prefs) {
    const res = await supabase.from("user_preferences").upsert({ user_id: user.id }).select("*").single();
    prefs = res.data;
  }
  if (!profile || !prefs) {
    throw new Error("Could not load your profile. Make sure the database migration has been applied.");
  }

  return { user: { id: user.id, email: user.email ?? "" }, profile: profile as Profile, prefs: prefs as UserPreferences };
}
