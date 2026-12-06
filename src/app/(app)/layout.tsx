import { redirect } from "next/navigation";
import { getSessionData } from "@/lib/supabase/session";
import { SessionProvider } from "@/components/session-provider";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, prefs } = await getSessionData();
  if (!profile.onboarded) redirect("/onboarding");

  return (
    <SessionProvider userId={user.id} email={user.email} initialProfile={profile} initialPrefs={prefs}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
