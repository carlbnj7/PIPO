import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-redirect";

/** OAuth/PKCE code exchange for email confirmation and password recovery links. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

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
      return NextResponse.redirect(`${origin}/login?error=reset_other_browser`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=link_invalid`);
}
