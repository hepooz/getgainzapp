import { after } from "next/server";
import { z } from "zod";
import { COACH_SYSTEM_PROMPT, WORKOUT_SYSTEM_PROMPT, contextBlock } from "@/lib/coach-prompt";
import { knownExerciseNames } from "@/lib/exercises";
import type { CoachEvent } from "@/lib/coach-schema";
import { runAnthropic } from "./anthropic";
import { runOpenRouter } from "./openrouter";
import type { CoachRun, CoachUsage } from "./types";
import { finishCoachUsage, startCoachUsage } from "./usage";
import { authEnabled } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Picks the coach's model provider from the environment:
 * OPENROUTER_API_KEY set -> OpenRouter (free model by default), otherwise
 * ANTHROPIC_API_KEY -> Claude. Remove OPENROUTER_API_KEY to switch back to Claude.
 */
function pickProvider(): CoachRun | null {
  if (process.env.OPENROUTER_API_KEY?.trim()) return runOpenRouter;
  if (process.env.ANTHROPIC_API_KEY?.trim()) return runAnthropic;
  return null;
}

// The browser sends the conversation back each turn, including the model's own
// content blocks (Claude's thinking blocks must be returned unchanged), so only
// the overall shape is checked here.
const requestBody = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.union([z.string().max(20_000), z.array(z.record(z.string(), z.unknown())).max(50)]),
      }),
    )
    .min(1)
    .max(80),
  context: z
    .object({
      /** The workout under way, when asking from the workout screen. */
      workout: z.object({ text: z.string().max(20_000), exercises: z.array(z.string().max(200)).max(100) }).optional(),
      profile: z.string().max(10_000).optional(),
      routines: z.string().max(20_000).optional(),
      history: z.string().max(20_000).optional(),
      insights: z.string().max(10_000).optional(),
      exerciseNames: z.array(z.string().max(200)).max(2000).optional(),
    })
    .default({}),
});

export async function POST(req: Request) {
  // Only signed-in users can use the coach, so strangers can't spend the AI quota.
  // proxy.ts already refuses signed-out requests; this checks again with Supabase.
  const supabase = authEnabled ? await createClient() : null;
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return Response.json({ error: "signed_out" }, { status: 401 });
  }

  const parsed = requestBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { messages, context } = parsed.data;

  const run = pickProvider();
  const encoder = new TextEncoder();
  const headers = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" };

  const usage: CoachUsage = { model: null, requests: 0, promptTokens: 0, completionTokens: 0 };
  let outcome: "ok" | "error" | "stopped" = "stopped";
  let finished = () => {};
  if (supabase && run) {
    const start = await startCoachUsage(supabase);
    if (!start.allowed) {
      const message = start.limit
        ? `You've used your ${start.limit} coach message${start.limit === 1 ? "" : "s"} for today. You can send more after midnight UTC.`
        : "The coach is switched off at the moment.";
      const event: CoachEvent = { type: "error", status: 429, message };
      return new Response(JSON.stringify(event) + "\n", { headers });
    }
    const { id } = start;
    if (id !== null) {
      const done = new Promise<void>((resolve) => (finished = resolve));
      // Runs once the reply has ended, even if the person closed the page part way.
      after(async () => {
        await done;
        await finishCoachUsage(supabase, id, outcome, usage);
      });
    }
  }

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: CoachEvent) => {
        controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        if (e.type === "done") outcome = "ok";
        else if (e.type === "error") outcome = "error";
      };
      try {
        if (!run) {
          send({ type: "error", status: 401, message: "The coach isn't set up: add OPENROUTER_API_KEY (or ANTHROPIC_API_KEY) on the server." });
          return;
        }
        const knownExercises = knownExerciseNames(context.exerciseNames ?? []);
        await run({
          system: context.workout ? WORKOUT_SYSTEM_PROMPT : COACH_SYSTEM_PROMPT,
          context: contextBlock({ ...context, workout: context.workout?.text, exercises: knownExercises }),
          knownExercises,
          messages,
          workout: context.workout?.exercises,
          signal: req.signal,
          usage,
          send,
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          // Client went away.
        } else {
          console.error("coach error", err);
          send({ type: "error", message: "Something went wrong talking to the coach." });
        }
      } finally {
        finished();
        controller.close();
      }
    },
  });

  return new Response(body, { headers });
}
