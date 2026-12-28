import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireEnv } from "./env";

/** A Supabase client for route handlers and server components. Make a new one per request. */
export async function createClient() {
  const { url, key } = requireEnv();
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(toSet) {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a server component, which can't set cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}
