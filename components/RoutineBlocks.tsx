import type { PlannedExercise, Station } from "@/lib/types";
import { STATION_LABELS } from "@/lib/types";
import { ExerciseTile } from "./ExerciseAvatar";

import { target } from "@/lib/routine-draft";

export { target };

/** "Squat (Barbell)" -> "Squat", for compact chips. */
export function shortName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, "");
}

/** Equipment in brackets, e.g. "Barbell", or undefined. */
export function equipment(name: string): string | undefined {
  return name.match(/\(([^)]*)\)\s*$/)?.[1];
}

/** Two-letter monogram for an exercise tile. */
export function monogram(name: string): string {
  const words = shortName(name).split(/[\s-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase();
}

/** Splits a routine into station blocks, rack first, keeping plan order. */
export function byStation(exercises: PlannedExercise[]): { station: Station; label: string; items: PlannedExercise[] }[] {
  return (["rack", "bench"] as Station[])
    .map((station) => ({ station, label: STATION_LABELS[station], items: exercises.filter((e) => e.station === station) }))
    .filter((b) => b.items.length > 0);
}

export function RoutineBlocks({ exercises }: { exercises: PlannedExercise[] }) {
  return (
    <>
      {byStation(exercises).map((b) => (
        <section key={b.station}>
          <div className="station-title">{b.label}</div>
          <div className="card">
            {b.items.map((e) => (
              <div className="list-row" key={e.id}>
                <ExerciseTile name={e.name} />
                <div className="grow">
                  <h3>
                    {e.superset && <span className="badge">{e.superset}</span>}
                    {shortName(e.name)}
                  </h3>
                  <div className="muted small">
                    {[equipment(e.name), target(e)].filter(Boolean).join(" · ")}
                  </div>
                  {e.notes && <div className="muted small" style={{ marginTop: 2, color: "var(--text-3)" }}>{e.notes}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      {exercises.some((e) => e.superset) && (
        <p className="muted small" style={{ marginTop: 12 }}>
          Exercises with the same letter are a superset.
        </p>
      )}
    </>
  );
}
