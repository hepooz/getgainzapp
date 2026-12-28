"use client";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { actions, useAppData } from "@/lib/store";
import { RoutineBlocks } from "@/components/RoutineBlocks";
import { Icon } from "@/components/Icon";

export default function RoutinePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const data = useAppData();
  if (!data) return null;
  const routine = data.routines.find((r) => r.id === id);
  if (!routine) return <p>Routine not found. <Link href="/">Back</Link></p>;
  const active = data.workouts.find((w) => w.id === data.activeWorkoutId);
  const sets = routine.exercises.reduce((n, e) => n + e.sets, 0);
  // Rough session length: ~2.5 min per set including rest.
  const minutes = Math.round((sets * 2.5) / 5) * 5;

  return (
    <div>
      <div className="row between">
        <Link href="/" className="back"><Icon name="back" size={18} /> Train</Link>
        <div className="row" style={{ gap: 4 }}>
          <Link href={`/routines/${routine.id}/edit`} className="button ghost small">
            <Icon name="edit" size={18} /> Edit
          </Link>
          <button
            className="ghost icon danger"
            aria-label={`Delete ${routine.name}`}
            onClick={() => {
              if (confirm(`Delete ${routine.name}? Past workouts stay in your history.`)) {
                actions.deleteRoutine(routine.id);
                router.push("/");
              }
            }}
          >
            <Icon name="trash" size={20} />
          </button>
        </div>
      </div>
      <h1>{routine.name}</h1>
      {routine.subtitle && <p className="muted">{routine.subtitle}</p>}
      <div className="row wrap" style={{ marginTop: 10 }}>
        <span className="pill">{routine.exercises.length} exercises</span>
        <span className="pill">{sets} sets</span>
        <span className="pill"><Icon name="timer" size={14} /> ~{minutes} min</span>
        {routine.origin === "coach" && <span className="pill accent">From coach</span>}
        {routine.origin === "custom" && <span className="pill">Built by you</span>}
      </div>
      <div style={{ marginTop: 16 }}>
        {active ? (
          <Link className="button primary block" href={`/workout/${active.id}`}>
            <Icon name="play" size={18} /> Resume {active.name}
          </Link>
        ) : (
          <button className="primary block" disabled={!routine.exercises.length} onClick={() => router.push(`/workout/${actions.startWorkout(routine)}`)}>
            <Icon name="play" size={18} /> Start workout
          </button>
        )}
      </div>
      {routine.exercises.length ? (
        <RoutineBlocks exercises={routine.exercises} />
      ) : (
        <p className="muted" style={{ marginTop: 16 }}>
          No exercises yet. <Link href={`/routines/${routine.id}/edit`}>Add some</Link>.
        </p>
      )}
    </div>
  );
}
