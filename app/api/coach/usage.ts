import type { createClient } from "@/lib/supabase/server";
import type { CoachUsage } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** `id` is null when the message couldn't be recorded. */
export type CoachStart = { allowed: true; id: number | null } | { allowed: false; limit: number };

/**
 * Counts this message against the signed-in user's daily limit. If the database can't
 * answer (for example the coach_usage migration hasn't been run), the message is let
 * through unrecorded rather than taking the coach down.
 */
export async function startCoachUsage(sb: Supabase): Promise<CoachStart> {
  const { data, error } = await sb.rpc("coach_start").single<{ usage_id: number | null; daily_limit: number }>();
  if (error) {
    console.error("coach usage not recorded", error.message);
    return { allowed: true, id: null };
  }
  return data.usage_id === null ? { allowed: false, limit: data.daily_limit } : { allowed: true, id: data.usage_id };
}

export async function finishCoachUsage(sb: Supabase, id: number, outcome: "ok" | "error" | "stopped", usage: CoachUsage) {
  const { error } = await sb.rpc("coach_finish", {
    usage_id: id,
    outcome,
    model: usage.model,
    requests: usage.requests,
    prompt_tokens: usage.promptTokens,
    completion_tokens: usage.completionTokens,
  });
  if (error) console.error("coach usage not finished", error.message);
}
