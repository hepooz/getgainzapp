import { PLATE_SIZES } from "./plates.ts";
import { MUSCLES, type AppData, type Muscle, type Settings, type Workout } from "./types.ts";

export const DEFAULT_SETTINGS: Settings = {
  priorityMuscles: [],
  prioritiesAsked: false,
  welcomeSeen: false,
  customRanges: {},
  weightJumps: { barbell: 2.5, dumbbell: 2, cable: 2.5, machine: 5 },
  targetRpe: { compound: 8, isolation: 9 },
  exerciseMuscles: {},
  barKg: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isMuscle = (v: unknown): v is Muscle => MUSCLES.includes(v as Muscle);

/** Fills in any missing or malformed settings with defaults. */
export function normalizeSettings(raw: unknown): Settings {
  const s = isObj(raw) ? raw : {};
  const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback);
  const jumps = isObj(s.weightJumps) ? s.weightJumps : {};
  const rpe = isObj(s.targetRpe) ? s.targetRpe : {};
  const d = DEFAULT_SETTINGS;
  return {
    priorityMuscles: Array.isArray(s.priorityMuscles) ? [...new Set(s.priorityMuscles.filter(isMuscle))] : [],
    prioritiesAsked: s.prioritiesAsked === true,
    welcomeSeen: s.welcomeSeen === true,
    customRanges: isObj(s.customRanges)
      ? Object.fromEntries(
          Object.entries(s.customRanges).filter(
            ([m, r]) => isMuscle(m) && isObj(r) && typeof r.min === "number" && typeof r.max === "number" && r.min <= r.max,
          ),
        )
      : {},
    weightJumps: {
      barbell: num(jumps.barbell, d.weightJumps.barbell),
      dumbbell: num(jumps.dumbbell, d.weightJumps.dumbbell),
      cable: num(jumps.cable, d.weightJumps.cable),
      machine: num(jumps.machine, d.weightJumps.machine),
    },
    targetRpe: {
      compound: num(rpe.compound, d.targetRpe.compound),
      isolation: num(rpe.isolation, d.targetRpe.isolation),
    },
    exerciseMuscles: isObj(s.exerciseMuscles) ? (s.exerciseMuscles as Settings["exerciseMuscles"]) : {},
    barKg: num(s.barKg, d.barKg),
    plates: Array.isArray(s.plates) ? PLATE_SIZES.filter((p) => (s.plates as unknown[]).includes(p)) : d.plates,
  };
}

/** Anything not logged in the app was imported; older data labels imports differently. */
export function normalizeSource(source: unknown): Workout["source"] {
  return source === "app" ? "app" : "import";
}

/**
 * Brings saved data from any earlier version up to the current shape.
 * Version 1 had no settings; everything else carries over unchanged.
 */
export function migrate(raw: unknown, fallback: () => AppData): AppData {
  if (!isObj(raw) || !Array.isArray(raw.routines) || !Array.isArray(raw.workouts)) return fallback();
  return {
    ...(raw as unknown as AppData),
    version: 2,
    settings: normalizeSettings(raw.settings),
    workouts: (raw.workouts as Workout[]).map((w) => ({ ...w, source: normalizeSource(w.source) })),
  };
}
