import type { LoggedSet, Muscle, PlannedExercise, Range, Settings, Workout } from "./types.ts";
import { MUSCLES } from "./types.ts";
import { musclesFor, weightJump } from "./muscles.ts";

// The smart layer: pure functions that turn logged sets into next-session
// suggestions, plateau flags and weekly volume flags. No UI or storage here.
// Warm-up sets are left out of every calculation.

const DAY = 24 * 3600 * 1000;
const round1 = (n: number) => Math.round(n * 10) / 10;

export const working = (sets: LoggedSet[]) => sets.filter((s) => !s.isWarmup);

// ---------------------------------------------------------------------------
// e1RM that uses RPE

/**
 * %1RM by total reps to failure (reps done + reps in reserve), from the
 * commonly used RPE chart (1 rep = 100%, 12 reps ≈ 68%). Past 12 reps it
 * keeps falling about 2.4% a rep, with a floor of 40%.
 */
const PCT = [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0];

export function percentOf1rm(repsToFailure: number): number {
  const n = Math.max(1, repsToFailure);
  if (n >= PCT.length) return Math.max(40, PCT[PCT.length - 1] - 2.4 * (n - PCT.length));
  const lo = Math.floor(n);
  const frac = n - lo;
  const a = PCT[lo - 1];
  const b = PCT[lo] ?? a;
  return a + (b - a) * frac;
}

/** Estimated 1-rep max. Uses RPE when logged (RIR = 10 − RPE), otherwise Epley. */
export function estimate1rm(weightKg: number, reps: number, rpe?: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (rpe !== undefined && rpe >= 5 && rpe <= 10) {
    const rir = 10 - rpe;
    return (weightKg * 100) / percentOf1rm(reps + rir);
  }
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export type Metric = "e1rm" | "reps" | "seconds";

export function metricOf(sets: LoggedSet[]): Metric {
  if (sets.some((s) => s.weightKg > 0 && (s.reps ?? 0) > 0)) return "e1rm";
  if (sets.some((s) => (s.reps ?? 0) > 0)) return "reps";
  return "seconds";
}

export function setScore(s: LoggedSet, metric: Metric): number {
  if (metric === "e1rm") return estimate1rm(s.weightKg, s.reps ?? 0, s.rpe);
  if (metric === "reps") return s.reps ?? 0;
  return s.seconds ?? 0;
}

// ---------------------------------------------------------------------------
// Sessions of one exercise

export interface Session {
  workoutId: string;
  date: string;
  /** Working sets only, in set order. */
  sets: LoggedSet[];
  /** Best e1RM (or reps / seconds) of the session's working sets. */
  best: number;
}

/** One entry per workout that has working sets of the exercise, oldest first. */
export function sessionsOf(workouts: Workout[], exercise: string, excludeWorkoutId?: string): { metric: Metric; sessions: Session[] } {
  const relevant = workouts.filter((w) => w.id !== excludeWorkoutId);
  const metric = metricOf(working(relevant.flatMap((w) => w.sets.filter((s) => s.exercise === exercise))));
  const sessions: Session[] = [];
  for (const w of [...relevant].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const sets = working(w.sets.filter((s) => s.exercise === exercise)).sort((a, b) => a.setOrder - b.setOrder);
    if (!sets.length) continue;
    const best = Math.max(...sets.map((s) => setScore(s, metric)));
    if (best > 0) sessions.push({ workoutId: w.id, date: w.startedAt, sets, best: round1(best) });
  }
  return { metric, sessions };
}

// ---------------------------------------------------------------------------
// Progression rule (double progression with an RPE limit)

export type SuggestionKind = "start" | "add-weight" | "add-rep" | "repeat" | "deload";

export interface Suggestion {
  kind: SuggestionKind;
  weightKg: number;
  /** Reps, or seconds for timed exercises. */
  count: number;
  reason: string;
}

/** The target RPE for a routine exercise: its own, else the compound / isolation default. */
export function targetRpeFor(ex: Pick<PlannedExercise, "name" | "targetRpe">, settings: Settings): number {
  if (ex.targetRpe) return ex.targetRpe;
  const info = musclesFor(ex.name, settings);
  return info && !info.compound ? settings.targetRpe.isolation : settings.targetRpe.compound;
}

const kg = (n: number) => `${round1(n)} kg`;

/** The heaviest working weight of a session, and the sets done at it. */
function topSets(sets: LoggedSet[]): { weight: number; sets: LoggedSet[] } {
  const weight = Math.max(...sets.map((s) => s.weightKg));
  return { weight, sets: sets.filter((s) => s.weightKg === weight) };
}

const countOf = (s: LoggedSet, seconds: boolean) => (seconds ? s.seconds : s.reps) ?? 0;

/** Missing the bottom of the range by this many reps means the weight is too heavy, not just a hard day. */
export const FAR_SHORT_REPS = 3;

/**
 * The weight that should allow `goal` reps at the same effort as `reps` with
 * `weightKg`, rounded down to a multiple of `jump`. 0 when no such weight exists.
 */
function weightForReps(weightKg: number, reps: number, goal: number, jump: number): number {
  const estimate = (weightKg * percentOf1rm(goal)) / percentOf1rm(reps);
  return Math.max(0, round1(Math.floor(estimate / jump) * jump));
}

/**
 * What to do next session, checked against the last session of the exercise:
 * - every working set at the top of the range, at or below target RPE: add the smallest jump
 * - 3 or more reps below the range: drop to a weight that should allow the bottom of the range
 * - below the range for two sessions in a row without lowering the weight: drop about 7.5%
 * - any set at RPE 9.5+ or just below the range: same weight and reps
 * - otherwise (within range, RPE fine): same weight, one more rep
 * Bodyweight and timed exercises progress by reps or seconds instead of load.
 */
export function suggestNext(
  ex: Pick<PlannedExercise, "name" | "repMin" | "repMax" | "measure" | "targetRpe">,
  sessions: Session[],
  settings: Settings,
): Suggestion | null {
  const last = sessions.at(-1);
  if (!last) return null;
  const seconds = ex.measure === "seconds";
  const unit = seconds ? "s" : "";
  const target = targetRpeFor(ex, settings);
  const { weight, sets } = topSets(last.sets);
  const counts = sets.map((s) => countOf(s, seconds));
  const low = Math.min(...counts);
  const loaded = weight > 0;
  const jump = weightJump(ex.name, settings);
  const rpes = sets.map((s) => s.rpe).filter((r): r is number => r !== undefined);
  const maxRpe = rpes.length ? Math.max(...rpes) : undefined;
  const rpeOk = maxRpe === undefined || maxRpe <= target;
  const rpeText = maxRpe !== undefined ? ` at RPE ${maxRpe}` : "";
  const belowRange = (s: Session) => {
    const top = topSets(s.sets);
    return top.sets.some((x) => countOf(x, seconds) < ex.repMin);
  };

  // As many as possible (repMax null): beat last time by one.
  if (ex.repMax === null) {
    const best = Math.max(...counts);
    return {
      kind: "add-rep",
      weightKg: weight,
      count: best + 1,
      reason: `Best set ${best}${unit}${loaded ? ` with ${kg(weight)}` : ""} → aim for ${best + 1}${unit}`,
    };
  }

  // A session at a heavier weight doesn't count towards two in a row: the drop
  // since then deserves a fair try first.
  const prev = sessions.at(-2);
  const twice = belowRange(last) && !!prev && belowRange(prev) && topSets(prev.sets).weight <= weight;
  let next = Math.round((weight * 0.925) / jump) * jump;
  if (next > weight - jump) next = weight - jump;
  next = Math.max(0, round1(next));

  if (loaded && !seconds && ex.repMin - low >= FAR_SHORT_REPS) {
    const reachable = weightForReps(weight, low, ex.repMin, jump);
    const lighter = twice ? Math.min(reachable, next) : reachable;
    // No lighter weight to drop to: fall through to the rules below.
    if (lighter > 0) {
      return {
        kind: "deload",
        weightKg: lighter,
        count: ex.repMin,
        reason: `${low} is well under the ${ex.repMin} target → drop to ${kg(lighter)} × ${ex.repMin}`,
      };
    }
  }

  if (twice && (!loaded || next > 0)) {
    if (loaded) {
      return {
        kind: "deload",
        weightKg: next,
        count: ex.repMin,
        reason: `Under ${ex.repMin}${unit} two sessions running → drop to ${kg(next)}`,
      };
    }
    return {
      kind: "repeat",
      weightKg: 0,
      count: ex.repMin,
      reason: `Under ${ex.repMin}${unit} two sessions running → aim for ${ex.repMin}${unit} with good form`,
    };
  }

  if ((maxRpe !== undefined && maxRpe >= 9.5) || low < ex.repMin) {
    const why = low < ex.repMin ? `${low}${unit} is under the ${ex.repMin}${unit} target` : `Hit RPE ${maxRpe}`;
    return {
      kind: "repeat",
      weightKg: weight,
      count: low,
      reason: `${why} → repeat ${loaded ? `${kg(weight)} × ` : ""}${low}${unit}`,
    };
  }

  if (low >= ex.repMax && rpeOk) {
    if (loaded) {
      return {
        kind: "add-weight",
        weightKg: round1(weight + jump),
        count: ex.repMin,
        reason: `Hit ${ex.repMax}s${rpeText} → +${round1(jump)} kg`,
      };
    }
    const step = seconds ? 5 : 1;
    return {
      kind: "add-rep",
      weightKg: 0,
      count: low + step,
      reason: `Top of the range${rpeText} → ${low + step}${unit}${seconds ? "" : ", or add a little load"}`,
    };
  }

  if (!rpeOk) {
    return {
      kind: "repeat",
      weightKg: weight,
      count: low,
      reason: `RPE ${maxRpe} is above your ${target} target → repeat ${loaded ? `${kg(weight)} × ` : ""}${low}${unit}`,
    };
  }

  const step = seconds ? 5 : 1;
  const more = Math.min(ex.repMax, low + step);
  return {
    kind: "add-rep",
    weightKg: weight,
    count: more,
    reason: `${low}${unit}${rpeText} → ${loaded ? `${kg(weight)} × ` : ""}${more}${unit}`,
  };
}

// ---------------------------------------------------------------------------
// Plateaus and regressions

export interface Trend {
  status: "progressing" | "plateau" | "regression";
  /** Indexes of sessions that set a new best. */
  bests: number[];
  best: number;
  latest: number;
  /** For a plateau or regression: from the last best to the latest session. */
  since?: string;
  until?: string;
  sessionsSinceBest: number;
}

export const PLATEAU_SESSIONS = 3;
export const PLATEAU_DAYS = 21;
export const MIN_SESSIONS = 4;

/**
 * Plateau: no new best in the last 3 sessions, and at least 3 weeks since the best.
 * Regression: a plateau whose latest session is more than 5% below the best.
 * Only exercises with 4 or more sessions are checked.
 */
export function trendOf(sessions: Session[]): Trend | null {
  if (!sessions.length) return null;
  const bests: number[] = [];
  let best = -Infinity;
  let bestIdx = 0;
  sessions.forEach((s, i) => {
    if (s.best > best) {
      best = s.best;
      bestIdx = i;
      bests.push(i);
    }
  });
  const latest = sessions.at(-1)!.best;
  const sessionsSinceBest = sessions.length - 1 - bestIdx;
  const days = (new Date(sessions.at(-1)!.date).getTime() - new Date(sessions[bestIdx].date).getTime()) / DAY;
  const base = { bests, best, latest, sessionsSinceBest };
  if (sessions.length < MIN_SESSIONS || sessionsSinceBest < PLATEAU_SESSIONS || days < PLATEAU_DAYS) {
    return { status: "progressing", ...base };
  }
  return {
    status: latest < best * 0.95 ? "regression" : "plateau",
    ...base,
    since: sessions[bestIdx].date,
    until: sessions.at(-1)!.date,
  };
}

// ---------------------------------------------------------------------------
// Weekly volume per muscle

/** Monday 00:00 local time of the ISO week containing the date. */
export function weekStart(d: Date | string): Date {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}

/** A hard set: not a warm-up, and RPE 7 or higher (or no RPE logged). */
export const isHardSet = (s: LoggedSet) => !s.isWarmup && (s.rpe === undefined || s.rpe >= 7);

export type Volume = Record<Muscle, number>;

const zero = (): Volume => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Volume;

/**
 * Hard sets per muscle in the ISO week starting at `start`. Primary muscles
 * count 1 per set, secondary 0.5. Exercises with no known muscles are skipped.
 */
export function weeklyVolume(workouts: Workout[], start: Date, settings: Settings): Volume {
  const from = start.getTime();
  const to = from + 7 * DAY;
  const v = zero();
  for (const w of workouts) {
    const t = new Date(w.startedAt).getTime();
    if (t < from || t >= to) continue;
    for (const s of w.sets) {
      if (!isHardSet(s)) continue;
      const info = musclesFor(s.exercise, settings);
      if (!info) continue;
      for (const m of info.primary) v[m] += 1;
      for (const m of info.secondary) if (!info.primary.includes(m)) v[m] += 0.5;
    }
  }
  return v;
}

// ---------------------------------------------------------------------------
// Targets from priority muscles

export type Tier = "priority" | "standard" | "maintenance" | "custom";

export const TIERS: Record<Exclude<Tier, "custom">, Range> = {
  priority: { min: 14, max: 22 },
  standard: { min: 10, max: 16 },
  maintenance: { min: 6, max: 10 },
};

export interface Target extends Range {
  tier: Tier;
  priority: boolean;
}

/** Weekly hard-set target for a muscle, from the user's priorities and custom ranges. */
export function targetsFor(muscle: Muscle, settings: Settings): Target {
  const priority = settings.priorityMuscles.includes(muscle);
  const custom = settings.customRanges[muscle];
  if (custom) return { ...custom, tier: "custom", priority };
  const tier = priority ? "priority" : settings.priorityMuscles.length ? "maintenance" : "standard";
  return { ...TIERS[tier], tier, priority };
}

// ---------------------------------------------------------------------------
// Flags

export type FlagKind = "below" | "above" | "imbalance" | "plateau" | "regression";

export interface Flag {
  id: string;
  kind: FlagKind;
  title: string;
  detail: string;
  /** Lower ranks first. */
  rank: number;
  exercise?: string;
  muscle?: Muscle;
}

const PUSH: Muscle[] = ["Chest", "Triceps"];
const PULL: Muscle[] = ["Back", "Biceps"];
export const IMBALANCE_RATIO = 1.5;
/** Ignore imbalance until the bigger side has this many sets, so a light week isn't flagged. */
export const IMBALANCE_MIN_SETS = 6;

const sum = (v: Volume, ms: Muscle[]) => ms.reduce((n, m) => n + v[m], 0);
const fmtSets = (n: number) => `${round1(n)} set${n === 1 ? "" : "s"}`;

export function volumeFlags(volume: Volume, settings: Settings): Flag[] {
  const flags: Flag[] = [];
  for (const m of MUSCLES) {
    const t = targetsFor(m, settings);
    const v = volume[m];
    if (v < t.min) {
      flags.push({
        id: `below-${m}`,
        kind: "below",
        muscle: m,
        title: `${m}: ${fmtSets(v)}, below target`,
        detail: `${t.priority ? "Priority muscle. " : ""}Aim for ${t.min}–${t.max} hard sets a week.`,
        // Priority muscles below target rank first; the bigger the gap, the higher.
        rank: (t.priority ? 0 : t.tier === "maintenance" ? 40 : 30) + Math.max(0, 9 - (t.min - v)),
      });
    } else if (v > t.max) {
      // A maintenance muscle above target isn't a problem worth showing.
      if (t.tier === "maintenance") continue;
      flags.push({
        id: `above-${m}`,
        kind: "above",
        muscle: m,
        title: `${m}: ${fmtSets(v)}, above target`,
        detail: `More than ${t.max} hard sets can eat into recovery.`,
        rank: 50,
      });
    }
  }
  const pairs: [string, Muscle[], Muscle[]][] = [
    ["push and pull", PUSH, PULL],
    ["quads and hamstrings", ["Quads"], ["Hamstrings"]],
  ];
  for (const [label, a, b] of pairs) {
    const va = sum(volume, a);
    const vb = sum(volume, b);
    const big = Math.max(va, vb);
    const small = Math.min(va, vb);
    if (big < IMBALANCE_MIN_SETS || big < small * IMBALANCE_RATIO) continue;
    const [heavy, light] = va >= vb ? [a, b] : [b, a];
    flags.push({
      id: `imbalance-${label}`,
      kind: "imbalance",
      muscle: light[0],
      title: `Imbalance between ${label}`,
      detail: `${heavy.join(" + ")} ${fmtSets(big)} vs ${light.join(" + ")} ${fmtSets(small)}.`,
      rank: 20,
    });
  }
  return flags;
}

export function trendFlags(workouts: Workout[], settings: Settings, exercises?: string[]): Flag[] {
  const names = exercises ?? [...new Set(workouts.flatMap((w) => working(w.sets).map((s) => s.exercise)))];
  const flags: Flag[] = [];
  for (const name of names) {
    const { metric, sessions } = sessionsOf(workouts, name);
    const t = trendOf(sessions);
    if (!t || t.status === "progressing") continue;
    const weeks = Math.round((new Date(t.until!).getTime() - new Date(t.since!).getTime()) / (7 * DAY));
    const info = musclesFor(name, settings);
    const priority = info?.primary.some((m) => settings.priorityMuscles.includes(m)) ?? false;
    const unit = metric === "e1rm" ? " kg" : metric === "seconds" ? "s" : " reps";
    if (t.status === "regression") {
      const pct = Math.round((1 - t.latest / t.best) * 100);
      flags.push({
        id: `regression-${name}`,
        kind: "regression",
        exercise: name,
        title: `${name}: down ${pct}% from best`,
        detail: `Best ${round1(t.best)}${unit}, now ${round1(t.latest)}${unit}. Check sleep, food and recovery, or take a lighter week.`,
        rank: priority ? 5 : 10,
      });
    } else {
      flags.push({
        id: `plateau-${name}`,
        kind: "plateau",
        exercise: name,
        title: `${name}: no new best in ${weeks} weeks`,
        detail: `${t.sessionsSinceBest} sessions since your best of ${round1(t.best)}${unit}. Try a new rep range or a variation.`,
        rank: priority ? 8 : 15,
      });
    }
  }
  return flags;
}

/** Every flag, worst first. */
export function rankFlags(flags: Flag[]): Flag[] {
  return [...flags].sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
}

/** Exercise names in history that have no muscle mapping yet. */
export function unmappedExercises(workouts: Workout[], settings: Settings): string[] {
  const names = new Set(workouts.flatMap((w) => w.sets.map((s) => s.exercise)));
  return [...names].filter((n) => !musclesFor(n, settings)).sort();
}

/**
 * The flags shown on Insights. Volume is judged on the last complete ISO week
 * (a part-done week would flag everything on a Monday), and only when that
 * week had any training.
 */
export function insightFlags(workouts: Workout[], settings: Settings, now = new Date()): { flags: Flag[]; week: Date } {
  const week = weekStart(now);
  week.setDate(week.getDate() - 7);
  const end = week.getTime() + 7 * DAY;
  const trained = workouts.some((w) => {
    const t = new Date(w.startedAt).getTime();
    return t >= week.getTime() && t < end && w.sets.length > 0;
  });
  const flags = [...trendFlags(workouts, settings), ...(trained ? volumeFlags(weeklyVolume(workouts, week, settings), settings) : [])];
  return { flags: rankFlags(flags), week };
}

/** Muscles in display order: priorities first, then the rest in the standard order. */
export function musclesInOrder(settings: Settings): Muscle[] {
  return [...settings.priorityMuscles, ...MUSCLES.filter((m) => !settings.priorityMuscles.includes(m))];
}
