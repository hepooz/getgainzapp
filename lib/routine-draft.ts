import type { PlannedExercise, Routine, Station } from "./types.ts";

/** "3 x 8-12", "3 x max", "3 x 30-60 s". */
export function target(e: PlannedExercise): string {
  const unit = e.measure === "seconds" ? " s" : "";
  if (e.repMax === null) return `${e.sets} x max`;
  return e.repMin === e.repMax ? `${e.sets} x ${e.repMin}${unit}` : `${e.sets} x ${e.repMin}-${e.repMax}${unit}`;
}

/** An exercise while it's being edited: number fields stay as typed until save. */
export interface DraftExercise {
  id: string;
  name: string;
  station: Station;
  measure: "reps" | "seconds";
  sets: string;
  repMin: string;
  /** Blank means "as many as possible". */
  repMax: string;
  targetRpe: string;
  superset: string;
  notes: string;
}

export function toDraft(e: PlannedExercise): DraftExercise {
  return {
    id: e.id,
    name: e.name,
    station: e.station,
    measure: e.measure,
    sets: String(e.sets),
    repMin: String(e.repMin),
    repMax: e.repMax === null ? "" : String(e.repMax),
    targetRpe: e.targetRpe ? String(e.targetRpe) : "",
    superset: e.superset ?? "",
    notes: e.notes ?? "",
  };
}

const int = (s: string, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(s));
  return s.trim() && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Turns the draft into a planned exercise, clamping numbers to sensible ranges. */
export function fromDraft(d: DraftExercise): PlannedExercise {
  const repMin = int(d.repMin, 1, 600, d.measure === "seconds" ? 30 : 8);
  const repMax = d.repMax.trim() ? Math.max(repMin, int(d.repMax, 1, 600, repMin)) : null;
  const rpe = Number(d.targetRpe);
  return {
    id: d.id,
    name: d.name,
    station: d.station,
    measure: d.measure,
    sets: int(d.sets, 1, 20, 3),
    repMin,
    repMax,
    targetRpe: d.targetRpe.trim() && rpe >= 5 && rpe <= 10 ? Math.round(rpe * 2) / 2 : undefined,
    superset: d.superset || undefined,
    notes: d.notes.trim() || undefined,
  };
}

/** The message that hands a half-built routine to the coach. */
export function coachAsk(r: Routine): string {
  const day = r.subtitle ? ` (${r.subtitle})` : "";
  if (!r.exercises.length) {
    return `Help me build my routine "${r.name}"${day}. Pick the exercises, sets and reps, and propose it as one routine.`;
  }
  const picked = r.exercises.map((e) => `${e.name} ${target(e)}`).join("; ");
  return `Help me finish my routine "${r.name}"${day}. So far I've picked: ${picked}. Keep my picks unless something is off, fill any gaps, and propose it as one routine.`;
}
