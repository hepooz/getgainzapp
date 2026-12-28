import {
  proposedChanges,
  proposedPriorities,
  proposedRoutine,
  type ProposedChanges,
  type ProposedPriorities,
  type ProposedRoutine,
} from "./coach-schema.ts";
import { MUSCLES, type Muscle } from "./types.ts";

// Smaller models get the propose_routine arguments nearly right but not quite:
// numbers as strings, "8-12" in one field, "Rack" instead of "rack", missing
// nullable fields, or the whole thing as a JSON string. This tidies the common
// slips before the strict zod check, so a plan isn't thrown away over formatting.

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function str(v: unknown): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number") return String(v);
  return null;
}

function int(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  if (typeof v === "string") {
    const m = v.match(/\d+/);
    if (m) return parseInt(m[0], 10);
  }
  return null;
}

const AMRAP = /amrap|max|as many|failure/i;

/** Parses "8-12", "8 to 12", "10", "AMRAP" into a rep range. */
function range(v: unknown): { min: number; max: number | null } | null {
  if (typeof v === "number") return { min: Math.round(v), max: Math.round(v) };
  if (typeof v !== "string") return null;
  const nums = v.match(/\d+/g)?.map((n) => parseInt(n, 10)) ?? [];
  if (nums.length >= 2) return { min: nums[0], max: nums[1] };
  if (nums.length === 1) return { min: nums[0], max: AMRAP.test(v) ? null : nums[0] };
  return null;
}

const RACK_WORDS = /barbell|cable|rack|pull[- ]?up|chin[- ]?up|smith|lat pulldown|pulley/i;

function station(v: unknown, exerciseName: string): "rack" | "bench" {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  if (s.includes("bench") || s.includes("dumbbell")) return "bench";
  if (s && RACK_WORDS.test(s)) return "rack";
  return RACK_WORDS.test(exerciseName) ? "rack" : "bench";
}

function measure(v: unknown): "reps" | "seconds" {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  return /sec|time|hold|duration/.test(s) ? "seconds" : "reps";
}

function exercise(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  const name = str(raw.name ?? raw.exercise) ?? "";
  const reps = range(raw.reps ?? raw.repRange);
  let repMin = int(raw.repMin ?? raw.rep_min ?? raw.minReps) ?? reps?.min ?? null;
  let repMax: number | null;
  const rawMax = raw.repMax ?? raw.rep_max ?? raw.maxReps;
  if (rawMax === null || (typeof rawMax === "string" && AMRAP.test(rawMax))) repMax = null;
  else repMax = int(rawMax) ?? (reps ? reps.max : repMin);
  if (repMin !== null && repMax !== null && repMax < repMin) [repMin, repMax] = [repMax, repMin];
  const sets = int(raw.sets);
  const superset = str(raw.superset);
  return {
    name,
    station: station(raw.station, name),
    sets: sets === null ? sets : Math.min(10, Math.max(1, sets)),
    repMin,
    repMax,
    measure: measure(raw.measure ?? raw.unit),
    superset: superset && !/^(none|null|no|-)$/i.test(superset) ? superset.toUpperCase() : null,
    notes: str(raw.notes ?? raw.note),
  };
}

function routine(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  const exercises = raw.exercises ?? raw.exercise_list;
  return {
    name: str(raw.name ?? raw.day) ?? "",
    subtitle: str(raw.subtitle ?? raw.focus),
    exercises: Array.isArray(exercises) ? exercises.map(exercise) : exercises,
  };
}

/** Parses a JSON string, tolerating a surrounding ```json fence. */
function parseJsonLoose(s: string): unknown {
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  try {
    return JSON.parse((fenced ? fenced[1] : s).trim());
  } catch {
    return undefined;
  }
}

export type NormalizeResult = { ok: true; proposal: ProposedRoutine } | { ok: false; error: string };

/**
 * Snaps exercise names to the app's list (ignoring case and spacing) and reports
 * any that aren't on it, so a plan can only use exercises the app knows.
 */
export function checkExerciseNames(proposal: ProposedRoutine, known: string[]): NormalizeResult {
  const key = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();
  const byKey = new Map(known.map((n) => [key(n), n]));
  const unknown = new Set<string>();
  const routines = proposal.routines.map((r) => ({
    ...r,
    exercises: r.exercises.map((e) => {
      const name = byKey.get(key(e.name));
      if (!name) unknown.add(e.name);
      return { ...e, name: name ?? e.name };
    }),
  }));
  if (unknown.size) {
    return { ok: false, error: `Not in the exercise list: ${[...unknown].map((n) => `"${n}"`).join(", ")}. Use only exact names from the list in the context.` };
  }
  return { ok: true, proposal: { ...proposal, routines } };
}

/** Tidies and validates propose_routine arguments from any model; with `known`, names must be on that list. */
export function normalizeProposal(input: unknown, known?: string[]): NormalizeResult {
  let v = typeof input === "string" ? parseJsonLoose(input) : input;
  if (Array.isArray(v)) v = { routines: v };
  if (!isObj(v)) return { ok: false, error: "The arguments were not a JSON object." };
  // Some models wrap the arguments one level deep.
  if (!("routines" in v)) {
    const inner = Object.values(v).find((x) => isObj(x) && "routines" in x);
    if (inner) v = inner;
  }
  const o = v as Obj;
  const routines = o.routines ?? o.days ?? o.plan;
  const tidy = {
    summary: str(o.summary) ?? "",
    routines: Array.isArray(routines) ? routines.map(routine) : routines,
  };
  const check = proposedRoutine.safeParse(tidy);
  if (check.success) return known ? checkExerciseNames(check.data, known) : { ok: true, proposal: check.data };
  const issues = check.error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
  return { ok: false, error: issues };
}

/** The JSON object written in a message, with its code fence if it has one. */
function findJson(text: string): string | null {
  const fence = text.match(/```(?:json)?\s*\{[\s\S]*?\}\s*```/i);
  if (fence) return fence[0];
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start < 0 || end <= start ? null : text.slice(start, end + 1);
}

/**
 * Fallback for when a model writes the plan as JSON in its message instead of
 * calling the tool. Returns the plan and the message with the JSON removed.
 */
export function extractPlanFromText(text: string, known?: string[]): { proposal: ProposedRoutine; text: string } | null {
  if (!text.includes("routines")) return null;
  const jsonPart = findJson(text);
  if (!jsonPart) return null;
  const result = normalizeProposal(jsonPart, known);
  if (!result.ok) return null;
  return { proposal: result.proposal, text: text.replace(jsonPart, "").trim() };
}

const MUSCLE_ALIASES: Record<string, Muscle[]> = {
  delts: ["Shoulders"],
  shoulder: ["Shoulders"],
  "side delts": ["Shoulders"],
  "rear delts": ["Shoulders"],
  pecs: ["Chest"],
  lats: ["Back"],
  traps: ["Back"],
  "upper back": ["Back"],
  bicep: ["Biceps"],
  tricep: ["Triceps"],
  arms: ["Biceps", "Triceps"],
  forearm: ["Forearms"],
  quad: ["Quads"],
  quadriceps: ["Quads"],
  hamstring: ["Hamstrings"],
  hams: ["Hamstrings"],
  glute: ["Glutes"],
  calf: ["Calves"],
  core: ["Abs"],
  abdominals: ["Abs"],
};

export type PrioritiesResult = { ok: true; priorities: ProposedPriorities } | { ok: false; error: string };

/** Tidies and validates propose_priorities arguments: case, plurals and common nicknames. */
export function normalizePriorities(input: unknown): PrioritiesResult {
  const v = typeof input === "string" ? parseJsonLoose(input) : input;
  if (!isObj(v)) return { ok: false, error: "The arguments were not a JSON object." };
  const raw = Array.isArray(v.muscles) ? v.muscles : typeof v.muscles === "string" ? v.muscles.split(/,|\band\b/) : v.muscles;
  if (!Array.isArray(raw)) return { ok: false, error: "muscles must be a list." };
  const muscles: Muscle[] = [];
  for (const item of raw) {
    const key = String(item).trim().toLowerCase();
    if (!key) continue;
    const exact = MUSCLES.find((m) => m.toLowerCase() === key);
    const found = exact ? [exact] : MUSCLE_ALIASES[key];
    if (!found) return { ok: false, error: `Unknown muscle "${item}". Use: ${MUSCLES.join(", ")}.` };
    for (const m of found) if (!muscles.includes(m)) muscles.push(m);
  }
  const check = proposedPriorities.safeParse({ muscles, reason: str(v.reason) ?? "" });
  return check.success ? { ok: true, priorities: check.data } : { ok: false, error: check.error.issues[0]?.message ?? "Invalid." };
}

export type ChangesResult = { ok: true; changes: ProposedChanges } | { ok: false; error: string };

const nameKey = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();
const bareKey = (n: string) => nameKey(n.replace(/\s*\([^)]*\)\s*$/, ""));

/** Finds a name in a list, ignoring case. "Squat" finds "Squat (Barbell)" if nothing else is a Squat. */
function findName(name: string, list: string[]): string | undefined {
  const exact = list.find((n) => nameKey(n) === nameKey(name));
  if (exact) return exact;
  const bare = list.filter((n) => bareKey(n) === nameKey(name));
  return bare.length === 1 ? bare[0] : undefined;
}

const ACTIONS: [RegExp, string][] = [
  [/replace|swap|substitute/, "replace"],
  [/remove|delete|skip|drop/, "remove"],
  [/move|reorder/, "move"],
  [/add|insert/, "add"],
  [/adjust|update|change|sets|reps/, "adjust"],
];

/**
 * Tidies and validates propose_workout_changes arguments. `today` is today's
 * exercises in order; each change is checked against the list as the earlier
 * changes leave it.
 */
export function normalizeChanges(input: unknown, today: string[], known: string[]): ChangesResult {
  let v = typeof input === "string" ? parseJsonLoose(input) : input;
  if (Array.isArray(v)) v = { changes: v };
  if (!isObj(v)) return { ok: false, error: "The arguments were not a JSON object." };
  const raw = v.changes ?? (v.action ? [v] : undefined);
  if (!Array.isArray(raw)) return { ok: false, error: "changes must be a list." };

  const names = [...today];
  const changes: unknown[] = [];
  for (const item of raw) {
    if (!isObj(item)) return { ok: false, error: "Each change must be an object." };
    const word = String(item.action ?? "").toLowerCase();
    const action = ACTIONS.find(([re]) => re.test(word))?.[1];
    if (!action) return { ok: false, error: `Unknown action "${word}". Use replace, remove, move, add or adjust.` };

    const given = str(item.exercise ?? item.name) ?? "";
    const exercise = findName(given, action === "add" ? known : names);
    if (!exercise) {
      return {
        ok: false,
        error: action === "add" ? `"${given}" is not in the exercise list.` : `"${given}" is not in today's workout, which has: ${names.join(", ")}.`,
      };
    }
    let replacement: string | null = null;
    if (action === "replace") {
      const wanted = str(item.replacement ?? item.with) ?? "";
      replacement = findName(wanted, known) ?? null;
      if (!replacement) return { ok: false, error: `The replacement "${wanted}" is not in the exercise list.` };
    }
    const added = action === "add" ? exercise : replacement;
    if (added && names.includes(added)) return { ok: false, error: `"${added}" is already in today's workout.` };

    const position = action === "move" || action === "add" ? int(item.position) : null;
    const sets = int(item.sets);
    let repMin = int(item.repMin);
    let repMax = int(item.repMax);
    if (repMin !== null && repMax !== null && repMax < repMin) [repMin, repMax] = [repMax, repMin];
    const targets = action === "remove" || action === "move" ? { sets: null, repMin: null, repMax: null } : { sets: sets && Math.min(10, sets), repMin, repMax };
    if (action === "adjust" && !targets.sets && !repMin && !repMax) return { ok: false, error: `Say the new sets or reps for "${exercise}".` };

    changes.push({ action, exercise, replacement, position: position === null ? null : Math.max(1, position), ...targets });
    if (action === "add") names.push(exercise);
    else if (action === "remove") names.splice(names.indexOf(exercise), 1);
    else if (replacement) names[names.indexOf(exercise)] = replacement;
  }
  const check = proposedChanges.safeParse({
    reason: str(v.reason) ?? "",
    scope: /routine/i.test(String(v.scope ?? "")) ? "routine" : "today",
    changes,
  });
  if (check.success) return { ok: true, changes: check.data };
  const issue = check.error.issues[0];
  return { ok: false, error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid." };
}

/** Like extractPlanFromText, for workout changes written as JSON in the message. */
export function extractChangesFromText(text: string, today: string[], known: string[]): { changes: ProposedChanges; text: string } | null {
  const json = /"(changes|action)"/.test(text) ? findJson(text) : null;
  const result = json && normalizeChanges(json, today, known);
  return json && result && result.ok ? { changes: result.changes, text: text.replace(json, "").trim() } : null;
}
