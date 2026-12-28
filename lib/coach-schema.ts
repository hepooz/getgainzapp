import { z } from "zod";
import { MUSCLES } from "./types.ts";

// Shared between the coach API route and the chat page.

export const proposedExercise = z.object({
  name: z.string().min(1),
  station: z.enum(["rack", "bench"]),
  sets: z.number().int().min(1).max(10),
  repMin: z.number().int().min(1),
  repMax: z.number().int().min(1).nullable(),
  measure: z.enum(["reps", "seconds"]),
  superset: z.string().nullable(),
  notes: z.string().nullable(),
});

export const proposedRoutine = z.object({
  summary: z.string(),
  routines: z
    .array(
      z.object({
        name: z.string().min(1),
        subtitle: z.string().nullable(),
        exercises: z.array(proposedExercise).min(1),
      }),
    )
    .min(1)
    .max(7),
});

export type ProposedRoutine = z.infer<typeof proposedRoutine>;

export const proposedPriorities = z.object({
  muscles: z.array(z.enum(MUSCLES)).max(MUSCLES.length),
  reason: z.string(),
});

export type ProposedPriorities = z.infer<typeof proposedPriorities>;

/** One change to the workout under way. Fields that don't apply to the action are null. */
export const workoutChange = z.object({
  action: z.enum(["replace", "remove", "move", "add", "adjust"]),
  exercise: z.string().min(1),
  replacement: z.string().nullable(),
  /** Place in today's order, from 1. Null means last (or, for "add", with the others at its station). */
  position: z.number().int().min(1).nullable(),
  sets: z.number().int().min(1).max(10).nullable(),
  repMin: z.number().int().min(1).nullable(),
  repMax: z.number().int().min(1).nullable(),
});

export type WorkoutChange = z.infer<typeof workoutChange>;

export const proposedChanges = z.object({
  reason: z.string(),
  /** What the user seems to want: only this session, or the saved routine as well. They choose on the card. */
  scope: z.enum(["today", "routine"]),
  changes: z.array(workoutChange).min(1).max(12),
});

export type ProposedChanges = z.infer<typeof proposedChanges>;

/** Streamed from /api/coach as newline-delimited JSON. */
export type CoachEvent =
  | { type: "text"; text: string }
  | {
      type: "done";
      content: unknown[];
      proposal: ProposedRoutine | null;
      proposalError?: string;
      priorities?: ProposedPriorities | null;
      /** Changes to the workout under way, when asked from the workout screen. */
      changes?: ProposedChanges | null;
    }
  | { type: "error"; message: string; status?: number };
