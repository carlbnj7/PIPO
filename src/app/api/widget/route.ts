import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/env";
import { formatWidgetSummary, type WidgetRaw } from "@/lib/widgets/summary";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

/**
 * Data for home-screen / lock-screen widgets. The widget sends its widget key as
 * "Authorization: Bearer pw_…"; the database checks it (public.widget_summary) and
 * returns only that person's summary. Uses the public anon key, never the service key.
 */
export async function GET(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!/^pw_[0-9a-f]{64}$/.test(token)) {
    return NextResponse.json({ error: "invalid_key", message: "This widget isn't connected. Set it up again in PIPO → Widgets." }, { status: 401, headers: NO_STORE });
  }

  const { url, anonKey } = getSupabaseEnv();
  const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("widget_summary", { p_token: token });
  if (error) {
    const invalid = error.code === "28000" || /invalid widget key/i.test(error.message);
    return NextResponse.json(
      invalid
        ? { error: "invalid_key", message: "This widget was removed. Set it up again in PIPO → Widgets." }
        : { error: "unavailable", message: "PIPO couldn't load your data. It will try again soon." },
      { status: invalid ? 401 : 502, headers: NO_STORE },
    );
  }
  const origin = new URL(request.url).origin;
  return NextResponse.json(formatWidgetSummary(data as WidgetRaw, origin), { headers: NO_STORE });
}
