import type { WorkoutChange } from "./coach-schema.ts";
import { findExercise, adHocExercise } from "./exercises.ts";
import { newId } from "./id.ts";
import { musclesFor } from "./muscles.ts";
import { target } from "./routine-draft.ts";
import type { PlannedExercise, Routine, Settings, Station, Workout } from "./types.ts";

// Changing the exercises of a workout that's under way: skip, swap, reorder.
// A change is made to today's list only, or to today's list and the saved routine.

/** Rack block first, then bench, keeping plan order inside each. Routines are always shown this way. */
export function rackFirst(list: PlannedExercise[]): PlannedExercise[] {
  return [...list.filter((e) => e.station === "rack"), ...list.filter((e) => e.station === "bench")];
}

/** Splits today's list into stretches at one station, in the order they'll be done. */
export function stationRuns(list: PlannedExercise[]): { station: Station; items: PlannedExercise[] }[] {
  const runs: { station: Station; items: PlannedExercise[] }[] = [];
  for (const e of list) {
    const last = runs.at(-1);
    if (last?.station === e.station) last.items.push(e);
    else runs.push({ station: e.station, items: [e] });
  }
  return runs;
}

/** Adds an exercise after the others at its station, so the station isn't visited twice. */
export function insertAtStation(list: PlannedExercise[], e: PlannedExercise): PlannedExercise[] {
  const last = list.findLastIndex((x) => x.station === e.station);
  if (last >= 0) return list.toSpliced(last + 1, 0, e);
  return e.station === "rack" ? [e, ...list] : [...list, e];
}

/**
 * Today's exercises: the changed list if there is one, else the routine's, plus
 * anything logged that is in neither.
 */
export function todaysExercises(workout: Workout, routine: Routine | undefined, changed: PlannedExercise[] | null): PlannedExercise[] {
  let list = changed ?? rackFirst(routine?.exercises ?? []);
  for (const name of new Set(workout.sets.map((s) => s.exercise))) {
    if (!list.some((e) => e.name === name)) list = insertAtStation(list, adHocExercise(name, `adhoc-${name}`));
  }
  return list;
}

/** Puts `e` where `at` was, or at the nearest edge of its own station's block when the station differs. */
function insertNear(list: PlannedExercise[], at: number, e: PlannedExercise): PlannedExercise[] {
  let nearest = -1;
  list.forEach((x, i) => {
    // Items from `at` on sit after the gap, so they are one step further away than their index says.
    const gap = (j: number) => (j < at ? at - 1 - j : j - at);
    if (x.station === e.station && (nearest < 0 || gap(i) < gap(nearest))) nearest = i;
  });
  if (nearest < 0) return insertAtStation(list, e);
  return list.toSpliced(nearest < at ? nearest + 1 : nearest, 0, e);
}

/** The new exercise takes over the old one's sets and reps, unless one is timed and the other isn't. */
function swapFor(old: PlannedExercise, name: string, change: WorkoutChange): PlannedExercise {
  const base = adHocExercise(name, newId("x"));
  const sameMeasure = base.measure === old.measure;
  return withTargets(
    {
      ...base,
      sets: old.sets,
      repMin: sameMeasure ? old.repMin : base.repMin,
      repMax: sameMeasure ? old.repMax : base.repMax,
      superset: base.station === old.station ? old.superset : undefined,
    },
    change,
  );
}

function withTargets(e: PlannedExercise, c: WorkoutChange): PlannedExercise {
  const repMin = c.repMin ?? e.repMin;
  const repMax = c.repMax ?? e.repMax;
  return { ...e, sets: c.sets ?? e.sets, repMin, repMax: repMax === null ? null : Math.max(repMin, repMax) };
}

/** A superset letter left on one exercise means nothing, so drop it. */
function dropLoneSupersets(list: PlannedExercise[]): PlannedExercise[] {
  return list.map((e) =>
    e.superset && !list.some((x) => x !== e && x.superset === e.superset && x.station === e.station) ? { ...e, superset: undefined } : e,
  );
}

/**
 * Today's list with the changes made. Changes that don't fit the list (e.g. the
 * exercise has gone) are ignored. An exercise with sets already logged keeps
 * those: it stays, cut down to the sets done, and its replacement gets the rest.
 */
export function changeToday(list: PlannedExercise[], changes: WorkoutChange[], workout: Pick<Workout, "sets">): PlannedExercise[] {
  let out = list;
  for (const c of changes) {
    const i = out.findIndex((e) => e.name === c.exercise);
    const old = out[i];
    if (c.action === "add") {
      if (old) continue;
      const e = withTargets(adHocExercise(c.exercise, newId("x")), c);
      out = c.position === null ? insertAtStation(out, e) : out.toSpliced(c.position - 1, 0, e);
      continue;
    }
    if (!old) continue;
    const rest = out.toSpliced(i, 1);
    const logged = workout.sets.filter((s) => s.exercise === old.name);
    const done = logged.filter((s) => !s.isWarmup).length;
    const kept = logged.length ? { ...old, sets: Math.max(1, Math.min(done, old.sets)) } : null;
    if (c.action === "remove") {
      out = kept ? out.with(i, kept) : rest;
    } else if (c.action === "replace") {
      if (!c.replacement || out.some((e) => e.name === c.replacement)) continue;
      const e = swapFor({ ...old, sets: Math.max(1, old.sets - done) }, c.replacement, c);
      out = kept ? insertNear(out.with(i, kept), i + 1, e) : insertNear(rest, i, e);
    } else if (c.action === "move") {
      out = rest.toSpliced(c.position === null ? rest.length : c.position - 1, 0, old);
    } else {
      out = out.with(i, withTargets(old, c));
    }
  }
  return dropLoneSupersets(out);
}

/** Moves `name` in the routine to sit in the same place relative to the others as in `today`. */
function placeLikeToday(list: PlannedExercise[], e: PlannedExercise, today: PlannedExercise[]): PlannedExercise[] {
  const at = today.findIndex((x) => x.name === e.name);
  const next = today.slice(at + 1).find((x) => list.some((y) => y.name === x.name));
  return next ? list.toSpliced(list.findIndex((y) => y.name === next.name), 0, e) : [...list, e];
}

/**
 * The saved routine's exercises with the changes made. `today` is today's list
 * after the same changes; it decides where moved and added exercises go, since
 * the two lists can differ.
 */
export function changeRoutine(list: PlannedExercise[], changes: WorkoutChange[], today: PlannedExercise[]): PlannedExercise[] {
  let out = rackFirst(list);
  for (const c of changes) {
    const i = out.findIndex((e) => e.name === c.exercise);
    const old = out[i];
    if (c.action === "add") {
      if (!old) out = placeLikeToday(out, withTargets(adHocExercise(c.exercise, newId("x")), c), today);
      continue;
    }
    if (!old) continue;
    const rest = out.toSpliced(i, 1);
    if (c.action === "remove") out = rest;
    else if (c.action === "replace") {
      if (c.replacement && !out.some((e) => e.name === c.replacement)) out = insertNear(rest, i, swapFor(old, c.replacement, c));
    } else if (c.action === "move") out = placeLikeToday(rest, old, today);
    else out = out.with(i, withTargets(old, c));
  }
  return rackFirst(dropLoneSupersets(out));
}

/** True when two lists would look the same to the user. Ids are ignored. */
export function sameExercises(a: PlannedExercise[], b: PlannedExercise[]): boolean {
  const key = (list: PlannedExercise[]) => JSON.stringify(list.map((e) => [e.name, e.sets, e.repMin, e.repMax]));
  return key(a) === key(b);
}

/** One change in words, e.g. "Swap Squat (Barbell) for Goblet Squat (Dumbbell)". */
export function describeChange(c: WorkoutChange): string {
  const targets = [
    c.sets ? `${c.sets} set${c.sets === 1 ? "" : "s"}` : "",
    c.repMin ? `${c.repMin}${c.repMax && c.repMax !== c.repMin ? `-${c.repMax}` : ""} ${findExercise(c.replacement ?? c.exercise)?.measure === "seconds" ? "seconds" : "reps"}` : "",
  ]
    .filter(Boolean)
    .join(" of ");
  switch (c.action) {
    case "replace":
      return `Swap ${c.exercise} for ${c.replacement}${targets ? `, ${targets}` : ""}`;
    case "remove":
      return `Take out ${c.exercise}`;
    case "add":
      return `Add ${c.exercise}, ${targets || target(adHocExercise(c.exercise, ""))}`;
    case "move":
      return c.position === null ? `Do ${c.exercise} last` : c.position === 1 ? `Do ${c.exercise} first` : `Move ${c.exercise} to number ${c.position}`;
    case "adjust":
      return `${c.exercise}: ${targets}`;
  }
}

/** A change with only the fields that matter filled in. */
export function change(action: WorkoutChange["action"], exercise: string, rest: Partial<WorkoutChange> = {}): WorkoutChange {
  return { action, exercise, replacement: null, position: null, sets: null, repMin: null, repMax: null, ...rest };
}

/**
 * Exercises that train the same main muscles, closest match first. Ones the user
 * has logged before rank a little higher.
 */
export function similarExercises(
  name: string,
  { names, exclude, logged, settings, limit = 5 }: { names: string[]; exclude: string[]; logged: Set<string>; settings: Settings; limit?: number },
): string[] {
  const own = musclesFor(name, settings);
  if (!own) return [];
  const measure = findExercise(name)?.measure;
  const share = (a: string[], b: string[]) => (a.length ? a.filter((m) => b.includes(m)).length / a.length : 0);
  return names
    .filter((n) => n !== name && !exclude.includes(n))
    .flatMap((n) => {
      const m = musclesFor(n, settings);
      const main = m ? share(own.primary, m.primary) : 0;
      if (!m || !main) return [];
      const score =
        main * 3 +
        share(own.secondary, [...m.primary, ...m.secondary]) +
        (m.compound === own.compound ? 1.5 : 0) +
        (findExercise(n)?.measure === measure ? 0.5 : 0) +
        (logged.has(n) ? 0.5 : 0);
      return [{ n, score }];
    })
    .sort((a, b) => b.score - a.score || a.n.localeCompare(b.n))
    .slice(0, limit)
    .map((x) => x.n);
}
