import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authEnabled } from "@/lib/supabase/env";
import { safeNext } from "@/lib/safe-next";

// The emailed sign-in link lands here (via Supabase). Swap its one-time code for a session cookie.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  if (authEnabled && (code || tokenHash)) {
    const supabase = await createClient();
    // `code` is the default (PKCE) link; `token_hash` is for an email template that links here directly,
    // which also works when the link opens in a different browser from the one that asked for it.
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type === "signup" ? "signup" : "email" });
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  return NextResponse.redirect(new URL("/login?error=1", origin));
}
