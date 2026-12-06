import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSessionData } from "@/lib/supabase/session";
import { OnboardingWizard } from "./wizard";

export const metadata: Metadata = { title: "Welcome" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const { user, profile } = await getSessionData();
  if (profile.onboarded) redirect("/dashboard");
  return <OnboardingWizard userId={user.id} defaultName={profile.full_name} />;
}
