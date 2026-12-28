import type { PlannedExercise, Routine, Station } from "./types";

// The Mon/Wed/Fri plan from the December 2026 routine review. Older versions of the
// app gave every browser these routines; now they only belong to the owner's account
// and are used here to spot untouched copies (lib/sync-seed.ts) and in tests.
// Names match lib/exercises.ts so imported history lines up with them.

type Row = [
  name: string,
  sets: number,
  repMin: number,
  repMax: number | null,
  notes?: string,
  superset?: string,
  measure?: "reps" | "seconds",
];

function block(routineId: string, station: Station, rows: Row[]): PlannedExercise[] {
  return rows.map(([name, sets, repMin, repMax, notes, superset, measure], i) => ({
    id: `${routineId}-${station}-${i}`,
    name,
    station,
    sets,
    repMin,
    repMax,
    measure: measure ?? "reps",
    notes,
    superset,
  }));
}

function routine(id: string, name: string, subtitle: string, rack: Row[], bench: Row[]): Routine {
  return {
    id,
    name,
    subtitle,
    origin: "plan",
    createdAt: "2026-12-13T00:00:00.000Z",
    exercises: [...block(id, "rack", rack), ...block(id, "bench", bench)],
  };
}

export const SEED_ROUTINES: Routine[] = [
  routine(
    "plan-monday",
    "Monday",
    "Full body A",
    [
      ["Incline Bench Press (Barbell)", 3, 8, 12, "Replaces incline dumbbell press, capped at 24 kg"],
      ["Romanian Deadlift (Barbell)", 3, 8, 10, "Your only RDL day; start at 55 kg"],
      ["Single Arm Lat Pulldown", 3, 10, 15],
      ["Overhead Triceps Extension (Rope)", 3, 10, 15, "Stretches the long head of the triceps"],
      ["Cable Crunch", 3, 10, 15, "Kneel facing the rack; add weight like any other lift", "A"],
      ["Standing Calf Raise (Barbell)", 3, 12, 15, undefined, "A"],
    ],
    [
      ["Lateral Raise (Dumbbell)", 4, 12, 20, undefined, "B"],
      ["Rear Delt Reverse Fly (Dumbbell)", 2, 12, 15, undefined, "B"],
      ["Hammer Curl (Dumbbell)", 3, 8, 12, "Also builds forearms"],
    ],
  ),
  routine(
    "plan-wednesday",
    "Wednesday",
    "Full body B",
    [
      ["Squat (Barbell)", 3, 8, 10, "Build back past 52.5 kg"],
      ["Bench Press (Barbell)", 3, 6, 10, "Replaces dumbbell bench"],
      ["Seated Cable Row - V Grip (Cable)", 3, 10, 12],
      ["Triceps Extension (Cable)", 3, 10, 15],
      ["Behind body cable curls", 3, 10, 15],
    ],
    [
      ["Shoulder Press (Dumbbell)", 3, 8, 12, "Drop to 18 kg and earn 3 x 12 before 20 kg"],
      ["Lateral Raise (Dumbbell)", 3, 12, 20, undefined, "B"],
      ["Seated Palms Up Wrist Curl (Dumbbell)", 3, 12, 20, "Forearms", "B"],
      [
        "Lying Leg Curl (Machine)",
        3,
        10,
        15,
        "Dumbbell between the feet, face down on a low incline bench (logged under the machine name)",
      ],
    ],
  ),
  routine(
    "plan-friday",
    "Friday",
    "Full body C",
    [
      ["Pull Up", 3, 1, null, "Once all three sets reach 10, hold a dumbbell between your feet"],
      ["Single Arm Lateral Raise (Cable)", 3, 12, 20, "One weight until you hit 20 reps", "A"],
      ["Hanging Leg Raise", 3, 10, 15, "Bent knees to start", "A"],
      ["Reverse Curl (Barbell)", 2, 12, 15, "Or Zottman curl in the bench block"],
    ],
    [
      ["Bulgarian Split Squat (Dumbbell)", 3, 8, 12],
      ["Decline Bench Press (Dumbbell)", 3, 10, 15],
      ["Incline Row (Dumbbell)", 3, 10, 12],
      ["Preacher Curl (Dumbbell)", 3, 10, 15, "Drop to 10 kg, stop one rep short of failure", "B"],
      ["Single Arm Tricep Extension (Dumbbell)", 3, 10, 12, undefined, "B"],
    ],
  ),
  routine(
    "plan-optional",
    "Optional day 4",
    "Weekend extra; first to cut on a busy week",
    [],
    [
      ["Lateral Raise (Dumbbell)", 4, 12, 20],
      ["Seated Incline Curl (Dumbbell)", 3, 10, 15],
      ["Single Arm Tricep Extension (Dumbbell)", 3, 10, 12],
      ["Side Plank", 3, 45, 60, undefined, undefined, "seconds"],
    ],
  ),
];
