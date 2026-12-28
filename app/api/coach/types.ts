import type { CoachEvent } from "@/lib/coach-schema";

export type ApiMessage = { role: "user" | "assistant"; content: string | Record<string, unknown>[] };

/** What one coach message used. Providers add to it as they go, so it is right even if they fail part way. */
export type CoachUsage = { model: string | null; requests: number; promptTokens: number; completionTokens: number };

export type CoachRun = (args: {
  system: string;
  context: string;
  /** Exercise names a plan may use: the library plus the user's own history. */
  knownExercises: string[];
  messages: ApiMessage[];
  /** Set when the user is mid-workout: today's exercise names, in order. The coach then offers changes to it instead of plans. */
  workout?: string[];
  signal: AbortSignal;
  usage: CoachUsage;
  send: (e: CoachEvent) => void;
}) => Promise<void>;
