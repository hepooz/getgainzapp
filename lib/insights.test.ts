import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estimate1rm,
  insightFlags,
  percentOf1rm,
  rankFlags,
  sessionsOf,
  suggestNext,
  targetsFor,
  trendFlags,
  trendOf,
  volumeFlags,
  weekStart,
  weeklyVolume,
  type Session,
} from "./insights.ts";
import { DEFAULT_SETTINGS, migrate, normalizeSettings } from "./settings.ts";
import { KNOWN_EXERCISES, musclesFor, weightJump } from "./muscles.ts";
import { SEED_ROUTINES } from "./seed.ts";
import type { AppData, LoggedSet, Muscle, PlannedExercise, Settings, Workout } from "./types.ts";

const S = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...patch });

let n = 0;
function set(exercise: string, weightKg: number, reps: number, rpe?: number, extra: Partial<LoggedSet> = {}): LoggedSet {
  return { id: `s${n++}`, exercise, setOrder: n, weightKg, reps, rpe, ...extra };
}
function workout(date: string | Date, sets: LoggedSet[]): Workout {
  const startedAt = typeof date === "string" ? new Date(date).toISOString() : date.toISOString();
  return { id: `w${n++}`, name: "W", startedAt, finishedAt: startedAt, sets, source: "app" };
}
function session(date: string, best: number, sets: LoggedSet[] = []): Session {
  return { workoutId: `w${n++}`, date: new Date(date).toISOString(), sets, best };
}

const BENCH: PlannedExercise = {
  id: "b",
  name: "Bench Press (Barbell)",
  station: "rack",
  sets: 3,
  repMin: 6,
  repMax: 10,
  measure: "reps",
};
const CURL: PlannedExercise = { ...BENCH, id: "c", name: "Preacher Curl (Dumbbell)", repMin: 10, repMax: 15 };

/** Sessions of one exercise from lists of [kg, reps, rpe?] per session. */
function history(name: string, ...days: [number, number, number?][][]): Session[] {
  const ws = days.map((sets, i) => workout(`2026-11-${String(2 + i * 7).padStart(2, "0")}T18:00:00`, sets.map(([k, r, p]) => set(name, k, r, p))));
  return sessionsOf(ws, name).sessions;
}

// --- e1RM ------------------------------------------------------------------

test("e1RM uses RPE when logged and Epley when not", () => {
  assert.equal(percentOf1rm(1), 100);
  assert.equal(estimate1rm(100, 1, 10), 100);
  // 5 reps at RPE 8 = 7 reps to failure = 81.1%.
  assert.equal(Math.round(estimate1rm(81.1, 5, 8) * 10) / 10, 100);
  // Half RPE steps interpolate.
  assert.ok(estimate1rm(100, 5, 8.5) < estimate1rm(100, 5, 8));
  // No RPE: Epley.
  assert.equal(estimate1rm(60, 10), 60 * (1 + 10 / 30));
  assert.equal(estimate1rm(0, 10, 8), 0);
});

// --- Progression rule --------------------------------------------------------

test("top of the range at or below target RPE adds the smallest jump", () => {
  const s = suggestNext(BENCH, history(BENCH.name, [[60, 10, 7.5], [60, 10, 8], [60, 10, 8]]), S())!;
  assert.equal(s.kind, "add-weight");
  assert.equal(s.weightKg, 62.5);
  assert.equal(s.count, 6);
  assert.match(s.reason, /Hit 10s at RPE 8 → \+2.5 kg/);
});

test("isolation lifts use the isolation target RPE and their own jump", () => {
  // RPE 9 is fine for isolation (target 9) but over the compound target (8).
  const s = suggestNext(CURL, history(CURL.name, [[12, 15, 9], [12, 15, 9]]), S())!;
  assert.equal(s.kind, "add-weight");
  assert.equal(s.weightKg, 14);
  const b = suggestNext(BENCH, history(BENCH.name, [[60, 10, 9], [60, 10, 9]]), S())!;
  assert.equal(b.kind, "repeat");
});

test("within the range at or below target RPE adds one rep", () => {
  const s = suggestNext(BENCH, history(BENCH.name, [[60, 8, 7], [60, 7, 8]]), S())!;
  assert.equal(s.kind, "add-rep");
  assert.equal(s.weightKg, 60);
  assert.equal(s.count, 8);
});

test("RPE 9.5 or a set under the range repeats weight and reps", () => {
  const hard = suggestNext(BENCH, history(BENCH.name, [[60, 8, 8], [60, 8, 9.5]]), S())!;
  assert.equal(hard.kind, "repeat");
  assert.equal(hard.weightKg, 60);
  assert.equal(hard.count, 8);
  const short = suggestNext(BENCH, history(BENCH.name, [[60, 8, 8], [60, 5, 9]]), S())!;
  assert.equal(short.kind, "repeat");
  assert.equal(short.count, 5);
});

test("under the range two sessions running drops 5-10%", () => {
  const s = suggestNext(BENCH, history(BENCH.name, [[60, 5, 9]], [[60, 4, 9.5]]), S())!;
  assert.equal(s.kind, "deload");
  assert.ok(s.weightKg >= 54 && s.weightKg <= 57.5, String(s.weightKg));
  assert.equal(s.weightKg % 2.5, 0);
  assert.equal(s.count, 6);
  // Only once in a row: repeat instead.
  const once = suggestNext(BENCH, history(BENCH.name, [[60, 8, 8]], [[60, 4, 9.5]]), S())!;
  assert.equal(once.kind, "repeat");
});

test("3 or more reps under the range drops to a weight that allows the target", () => {
  const wrist: PlannedExercise = { ...BENCH, name: "Seated Palms Up Wrist Curl (Dumbbell)", repMin: 12, repMax: 20 };
  const s = suggestNext(wrist, history(wrist.name, [[12, 9], [12, 8], [12, 7]]), S())!;
  assert.equal(s.kind, "deload");
  assert.equal(s.weightKg, 10);
  assert.equal(s.count, 12);
  assert.equal(s.reason, "7 is well under the 12 target → drop to 10 kg × 12");

  // A miss of 2 is close enough to try again; 3 is not.
  assert.equal(suggestNext(wrist, history(wrist.name, [[12, 10]]), S())!.kind, "repeat");
  assert.equal(suggestNext(wrist, history(wrist.name, [[12, 9]]), S())!.kind, "deload");

  // A bigger miss means a bigger drop.
  const far = suggestNext({ ...BENCH, repMin: 10, repMax: 12 }, history(BENCH.name, [[60, 3, 10]]), S())!;
  assert.equal(far.weightKg, 47.5);

  // Far short twice in a row never drops less than the two-session rule.
  const twice = suggestNext(wrist, history(wrist.name, [[40, 9]], [[40, 9]]), S())!;
  assert.ok(twice.weightKg <= 36, String(twice.weightKg));
});

test("no lighter weight to drop to repeats instead of suggesting 0 kg", () => {
  const raise: PlannedExercise = { ...BENCH, name: "Lateral Raise (Dumbbell)", repMin: 12, repMax: 20 };
  const s = suggestNext(raise, history(raise.name, [[2, 7]]), S())!;
  assert.equal(s.kind, "repeat");
  assert.equal(s.weightKg, 2);
  const twice = suggestNext(raise, history(raise.name, [[2, 7]], [[2, 7]]), S())!;
  assert.equal(twice.kind, "repeat");
  assert.equal(twice.weightKg, 2);
});

test("a small miss just after lowering the weight repeats instead of dropping again", () => {
  const wrist: PlannedExercise = { ...BENCH, name: "Seated Palms Up Wrist Curl (Dumbbell)", repMin: 12, repMax: 20 };
  const s = suggestNext(wrist, history(wrist.name, [[12, 7]], [[10, 11]]), S())!;
  assert.equal(s.kind, "repeat");
  assert.equal(s.weightKg, 10);
});

test("missing RPE counts as at or below target", () => {
  const s = suggestNext(BENCH, history(BENCH.name, [[60, 10], [60, 10], [60, 10]]), S())!;
  assert.equal(s.kind, "add-weight");
  assert.doesNotMatch(s.reason, /RPE/);
});

test("bodyweight and timed exercises progress by reps or seconds", () => {
  const dip: PlannedExercise = { ...BENCH, name: "Chest Dip", repMin: 8, repMax: 12 };
  const bw = suggestNext(dip, history(dip.name, [[0, 12, 8], [0, 12, 8]]), S())!;
  assert.equal(bw.kind, "add-rep");
  assert.equal(bw.weightKg, 0);
  assert.equal(bw.count, 13);

  const plank: PlannedExercise = { ...BENCH, name: "Side Plank", repMin: 45, repMax: 60, measure: "seconds" };
  const ws = [workout("2026-12-01", [set(plank.name, 0, 0, undefined, { reps: undefined, seconds: 50 })])];
  const t = suggestNext(plank, sessionsOf(ws, plank.name).sessions, S())!;
  assert.equal(t.kind, "add-rep");
  assert.equal(t.count, 55);
  assert.match(t.reason, /55s/);

  const pull: PlannedExercise = { ...BENCH, name: "Pull Up", repMin: 1, repMax: null };
  const p = suggestNext(pull, history(pull.name, [[0, 9], [0, 7]]), S())!;
  assert.equal(p.count, 10);
});

test("a single session gives a suggestion; no sessions gives none", () => {
  assert.equal(suggestNext(BENCH, [], S()), null);
  assert.ok(suggestNext(BENCH, history(BENCH.name, [[60, 8, 8]]), S()));
});

test("warm-up sets are ignored by suggestions", () => {
  const ws = [
    workout("2026-12-01", [
      set(BENCH.name, 40, 5, 5, { isWarmup: true }),
      set(BENCH.name, 60, 10, 8),
      set(BENCH.name, 60, 10, 8),
    ]),
  ];
  const s = suggestNext(BENCH, sessionsOf(ws, BENCH.name).sessions, S())!;
  assert.equal(s.kind, "add-weight");
  assert.equal(s.weightKg, 62.5);
});

test("Lying Leg Curl uses the dumbbell jump; user-mapped exercises use theirs", () => {
  assert.equal(weightJump("Lying Leg Curl (Machine)", S()), 2);
  assert.deepEqual(musclesFor("Lying Leg Curl (Machine)")?.primary, ["Hamstrings"]);
  const own = S({ exerciseMuscles: { "Sled Push": { primary: ["Quads"], secondary: [], equipment: "machine", compound: true } } });
  assert.equal(weightJump("Sled Push", own), 5);
  assert.equal(musclesFor("Sled Push", S()), null);
});

test("every seeded routine exercise has a muscle mapping", () => {
  const missing = SEED_ROUTINES.flatMap((r) => r.exercises.map((e) => e.name)).filter((name) => !musclesFor(name));
  assert.deepEqual(missing, []);
  assert.ok(KNOWN_EXERCISES.length >= 30);
});

// --- Plateaus ------------------------------------------------------------------

test("plateau needs 4+ sessions, 3 without a best, and 3 weeks since the best", () => {
  // Best on 1 Nov, then exactly 3 sessions without a new best, 21 days later.
  const flat = [
    session("2026-10-25", 90),
    session("2026-11-01", 100),
    session("2026-11-08", 98),
    session("2026-11-15", 99),
    session("2026-11-22", 97),
  ];
  const t = trendOf(flat)!;
  assert.equal(t.status, "plateau");
  assert.equal(t.sessionsSinceBest, 3);
  assert.deepEqual(t.bests, [0, 1]);

  // Under 3 weeks since the best.
  const quick = [session("2026-11-01", 90), session("2026-11-02", 100), session("2026-11-09", 98), session("2026-11-16", 99), session("2026-11-22", 97)];
  assert.equal(trendOf(quick)!.status, "progressing");

  // Fewer than 4 sessions.
  assert.equal(trendOf([session("2026-10-01", 100), session("2026-10-22", 98), session("2026-11-12", 97)])!.status, "progressing");

  // Only 2 sessions since the best.
  assert.equal(trendOf(flat.slice(0, 4))!.status, "progressing");
});

test("regression is a plateau more than 5% under the best", () => {
  const t = trendOf([
    session("2026-10-25", 90),
    session("2026-11-01", 100),
    session("2026-11-08", 98),
    session("2026-11-15", 96),
    session("2026-11-22", 94),
  ])!;
  assert.equal(t.status, "regression");
  const flags = trendFlags(
    [100, 90, 89, 88, 86].map((kgs, i) => workout(new Date(2026, 9, 1 + i * 8), [set(BENCH.name, kgs, 5)])),
    S(),
  );
  assert.equal(flags[0].kind, "regression");
  assert.equal(flags[0].exercise, BENCH.name);
});

// --- Weekly volume ---------------------------------------------------------------

test("volume counts primary as 1 and secondary as 0.5, skipping warm-ups and easy sets", () => {
  const wk = weekStart(new Date(2026, 11, 16));
  const ws = [
    workout(new Date(2026, 11, 14, 18), [
      set("Bench Press (Barbell)", 60, 8, 8),
      set("Bench Press (Barbell)", 60, 8), // no RPE counts
      set("Bench Press (Barbell)", 40, 8, 5, { isWarmup: true }),
      set("Bench Press (Barbell)", 50, 8, 6), // RPE under 7 doesn't count
      set("Unknown Thing", 50, 8, 8),
    ]),
  ];
  const v = weeklyVolume(ws, wk, S());
  assert.equal(v.Chest, 2);
  assert.equal(v.Triceps, 1);
  assert.equal(v.Shoulders, 1);
  assert.equal(v.Back, 0);
});

test("weeks run Monday to Sunday in local time", () => {
  const sunday = new Date(2026, 11, 13, 23, 30);
  const monday = new Date(2026, 11, 14, 0, 30);
  assert.equal(weekStart(sunday).getDate(), 7);
  assert.equal(weekStart(monday).getDate(), 14);
  const ws = [workout(sunday, [set("Squat (Barbell)", 80, 8, 8)]), workout(monday, [set("Squat (Barbell)", 80, 8, 8)])];
  assert.equal(weeklyVolume(ws, weekStart(monday), S()).Quads, 1);
  assert.equal(weeklyVolume(ws, weekStart(sunday), S()).Quads, 1);
});

// --- Targets -------------------------------------------------------------------

test("no priorities: every muscle gets the standard target", () => {
  const t = targetsFor("Chest", S());
  assert.deepEqual([t.tier, t.min, t.max], ["standard", 10, 16]);
});

test("priorities: picked muscles 14-22, the rest maintenance 6-10", () => {
  const s = S({ priorityMuscles: ["Shoulders", "Biceps"] });
  assert.equal(targetsFor("Shoulders", s).tier, "priority");
  assert.equal(targetsFor("Shoulders", s).min, 14);
  assert.equal(targetsFor("Chest", s).tier, "maintenance");
  assert.equal(targetsFor("Chest", s).max, 10);
});

test("every muscle a priority: no maintenance tier", () => {
  const all: Muscle[] = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Forearms", "Quads", "Hamstrings", "Glutes", "Calves", "Abs"];
  const s = S({ priorityMuscles: all });
  assert.ok(all.every((m) => targetsFor(m, s).tier === "priority"));
});

test("a custom range overrides the tier", () => {
  const s = S({ priorityMuscles: ["Shoulders"], customRanges: { Shoulders: { min: 18, max: 26 }, Calves: { min: 0, max: 4 } } });
  assert.deepEqual([targetsFor("Shoulders", s).min, targetsFor("Shoulders", s).priority], [18, true]);
  assert.equal(targetsFor("Calves", s).tier, "custom");
});

test("changing priorities mid-week changes flags, not the logged volume", () => {
  const wk = weekStart(new Date(2026, 11, 16));
  const ws = [workout(new Date(2026, 11, 14, 18), Array.from({ length: 12 }, () => set("Lateral Raise (Dumbbell)", 10, 15, 8)))];
  const before = S();
  const after = S({ priorityMuscles: ["Shoulders"] });
  const v1 = weeklyVolume(ws, wk, before);
  const v2 = weeklyVolume(ws, wk, after);
  assert.deepEqual(v1, v2);
  assert.ok(!volumeFlags(v1, before).some((f) => f.id === "below-Shoulders"));
  const f = volumeFlags(v2, after).find((x) => x.id === "below-Shoulders");
  assert.ok(f);
  // A priority muscle below target ranks ahead of everything else.
  assert.equal(rankFlags(volumeFlags(v2, after))[0].muscle, "Shoulders");
});

test("maintenance muscles above target are hidden; imbalance is flagged", () => {
  const s = S({ priorityMuscles: ["Shoulders"] });
  const v = { Chest: 14, Back: 4, Shoulders: 20, Biceps: 2, Triceps: 8, Forearms: 6, Quads: 8, Hamstrings: 8, Glutes: 6, Calves: 6, Abs: 6 } as const;
  const flags = volumeFlags({ ...v }, s);
  assert.ok(!flags.some((f) => f.id === "above-Chest"));
  assert.ok(flags.some((f) => f.id === "imbalance-push and pull"));
  assert.ok(!flags.some((f) => f.id === "imbalance-quads and hamstrings"));
});

// --- Migration --------------------------------------------------------------------

test("version 1 data migrates with default settings and keeps everything else", () => {
  const v1 = {
    version: 1,
    routines: SEED_ROUTINES,
    workouts: [workout("2026-12-01", [set("Squat (Barbell)", 80, 8, 8)])],
    profile: "Wants bigger shoulders",
  };
  const fallback = (): AppData => ({ version: 2, settings: DEFAULT_SETTINGS, routines: [], workouts: [] });
  const out = migrate(JSON.parse(JSON.stringify(v1)), fallback);
  assert.equal(out.version, 2);
  assert.deepEqual(out.settings, DEFAULT_SETTINGS);
  assert.equal(out.workouts[0].sets[0].isWarmup, undefined);
  assert.equal(out.profile, "Wants bigger shoulders");
  assert.equal(out.routines.length, SEED_ROUTINES.length);
  // Garbage falls back.
  assert.equal(migrate("nope", fallback).routines.length, 0);
});

test("partial or bad settings are repaired", () => {
  const s = normalizeSettings({
    priorityMuscles: ["Shoulders", "Wings", "Shoulders"],
    weightJumps: { barbell: 1.25, dumbbell: -1 },
    customRanges: { Chest: { min: 12, max: 8 }, Back: { min: 10, max: 20 } },
  });
  assert.deepEqual(s.priorityMuscles, ["Shoulders"]);
  assert.equal(s.weightJumps.barbell, 1.25);
  assert.equal(s.weightJumps.dumbbell, 2);
  assert.deepEqual(Object.keys(s.customRanges), ["Back"]);
  assert.equal(s.prioritiesAsked, false);
});

test("every exercise in the library has a muscle mapping", async () => {
  const { EXERCISE_NAMES } = await import("./exercises.ts");
  const missing = (EXERCISE_NAMES as string[]).filter((name) => !musclesFor(name));
  assert.deepEqual(missing, []);
});

test("insight flags judge volume on the last full week, and skip it when nothing was logged", () => {
  const now = new Date(2026, 11, 16, 12); // Wednesday
  const lastWeek = [workout(new Date(2026, 11, 9, 18), [set("Squat (Barbell)", 80, 8, 8)])];
  const { flags, week } = insightFlags(lastWeek, S({ priorityMuscles: ["Quads"] }), now);
  assert.equal(week.getDate(), 7);
  assert.equal(flags[0].id, "below-Quads");
  const thisWeekOnly = [workout(new Date(2026, 11, 15, 18), [set("Squat (Barbell)", 80, 8, 8)])];
  assert.deepEqual(insightFlags(thisWeekOnly, S(), now).flags, []);
});
