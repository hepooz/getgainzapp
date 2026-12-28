// Sign-in is optional: without these two variables the app runs exactly as before,
// with data in this browser only, and every sign-in control stays hidden.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const authEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export function requireEnv() {
  if (!authEnabled) {
    throw new Error("Supabase isn't configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return { url: SUPABASE_URL, key: SUPABASE_ANON_KEY };
}
