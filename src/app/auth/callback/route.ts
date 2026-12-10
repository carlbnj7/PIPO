import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** OAuth/PKCE code exchange for email confirmation and password recovery links. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/dashboard";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    // A code only arrives after Supabase verified the email link. If it can't be exchanged here,
    // the link was opened in a different browser than the one used to sign up (common on phones).
    if (next === "/onboarding") {
      return NextResponse.redirect(`${origin}/login?notice=confirmed&next=/onboarding`);
    }
    if (next === "/reset-password") {
      return NextResponse.redirect(
        `${origin}/login?error=${encodeURIComponent("Open the reset link in the same browser where you asked for it, or request a new one.")}`,
      );
    }
  }

  const errorDescription = searchParams.get("error_description") ?? "That link is invalid or has expired. Please try again.";
  return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(errorDescription)}`);
}
