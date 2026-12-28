import { MUSCLES } from "./types.ts";

// The propose_routine and propose_priorities tools, shared by both coach providers (Claude and OpenRouter).

export const PROPOSE_ROUTINE_NAME = "propose_routine";

export const PROPOSE_ROUTINE_DESCRIPTION =
  "Show the user a complete training plan as saveable routine cards. Include every training day. Call again with the full revised plan when they ask for changes.";

const nullable = (t: string) => ({ type: [t, "null"] });

export const PROPOSE_ROUTINE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "routines"],
  properties: {
    summary: { type: "string", description: "One or two sentences on what the plan targets." },
    routines: {
      type: "array",
      description: "One routine per training day, in weekly order.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "subtitle", "exercises"],
        properties: {
          name: { type: "string", description: 'Short day name, e.g. "Monday" or "Upper A".' },
          subtitle: { ...nullable("string"), description: "Focus of the day, or null." },
          exercises: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "station", "sets", "repMin", "repMax", "measure", "superset", "notes"],
              properties: {
                name: { type: "string", description: "Exact name from the exercise list in the context." },
                station: { type: "string", enum: ["rack", "bench"] },
                sets: { type: "integer" },
                repMin: { type: "integer" },
                repMax: { ...nullable("integer"), description: "null means as many as possible." },
                measure: { type: "string", enum: ["reps", "seconds"] },
                superset: { ...nullable("string"), description: "Superset letter, or null." },
                notes: nullable("string"),
              },
            },
          },
        },
      },
    },
  },
} as const;

export const PROPOSE_PRIORITIES_NAME = "propose_priorities";

export const PROPOSE_PRIORITIES_DESCRIPTION =
  "Offer to change which muscles the user most wants to grow. The app shows a confirm card; nothing changes until they tap it. Send the complete new list (it replaces the old one); an empty list means no priorities.";

export const PROPOSE_PRIORITIES_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["muscles", "reason"],
  properties: {
    muscles: {
      type: "array",
      description: "The full new list of priority muscles. 3-4 is typical.",
      items: { type: "string", enum: [...MUSCLES] },
    },
    reason: { type: "string", description: "One short sentence on why, shown on the card." },
  },
} as const;

export const PROPOSE_CHANGES_NAME = "propose_workout_changes";

export const PROPOSE_CHANGES_DESCRIPTION =
  "Offer changes to the workout the user is doing now: swap, take out, reorder, add or adjust exercises. The app shows a card where they choose to change just today or their saved routine too; nothing changes until they tap it. Changes apply in order.";

export const PROPOSE_CHANGES_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reason", "scope", "changes"],
  properties: {
    reason: { type: "string", description: "One short sentence on why, shown on the card." },
    scope: {
      type: "string",
      enum: ["today", "routine"],
      description: '"today" unless the user clearly wants the change to last, e.g. "remove it from my routine".',
    },
    changes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["action", "exercise", "replacement", "position", "sets", "repMin", "repMax"],
        properties: {
          action: {
            type: "string",
            enum: ["replace", "remove", "move", "add", "adjust"],
            description: "adjust changes the sets or reps of an exercise that stays.",
          },
          exercise: { type: "string", description: "Exact name from today's workout, or for add, from the exercise list." },
          replacement: { ...nullable("string"), description: "For replace: exact name from the exercise list. Otherwise null." },
          position: { ...nullable("integer"), description: "For move and add: its new number in today's order, or null for last. Otherwise null." },
          sets: { ...nullable("integer"), description: "New number of sets, or null to keep it." },
          repMin: { ...nullable("integer"), description: "New lowest reps (or seconds), or null to keep it." },
          repMax: { ...nullable("integer"), description: "New highest reps (or seconds), or null to keep it." },
        },
      },
    },
  },
} as const;
