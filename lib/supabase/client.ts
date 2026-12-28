"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./env";

let client: SupabaseClient | null = null;

/** The browser's Supabase client (one per tab). Throws if Supabase isn't configured; check `authEnabled` first. */
export function createClient(): SupabaseClient {
  if (client) return client;
  const { url, key } = requireEnv();
  client = createBrowserClient(url, key);
  return client;
}
