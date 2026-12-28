export type Station = "rack" | "bench";

export const STATION_LABELS: Record<Station, string> = {
  rack: "Rack and cables",
  bench: "Bench and dumbbells",
};

/** One exercise as planned in a routine. */
export interface PlannedExercise {
  id: string;
  /** Uses the exercise library's naming, e.g. "Squat (Barbell)", so history lines up. */
  name: string;
  station: Station;
  sets: number;
  /** Rep (or seconds) target. repMax null means "as many as possible". */
  repMin: number;
  repMax: number | null;
  measure: "reps" | "seconds";
  /** Exercises sharing a letter are done as a superset. */
  superset?: string;
  notes?: string;
  /** Hardest RPE a working set should reach. Unset uses the compound/isolation default in settings. */
  targetRpe?: number;
}

export interface Routine {
  id: string;
  name: string;
  /** Free text shown under the title, e.g. "Monday". */
  subtitle?: string;
  exercises: PlannedExercise[];
  origin: "plan" | "coach" | "custom";
  createdAt: string;
}

export interface LoggedSet {
  id: string;
  exercise: string;
  setOrder: number;
  weightKg: number;
  reps?: number;
  seconds?: number;
  rpe?: number;
  supersetId?: string;
  notes?: string;
  /** Warm-up sets are left out of suggestions, e1RM, plateaus and weekly volume. */
  isWarmup?: boolean;
}

export interface Workout {
  id: string;
  name: string;
  routineId?: string;
  startedAt: string;
  finishedAt?: string;
  sets: LoggedSet[];
  /** "import" means it came from a CSV file. */
  source: "app" | "import";
}

export const MUSCLES = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Forearms",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Abs",
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = ["barbell", "dumbbell", "cable", "machine", "bodyweight"] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** Which muscles an exercise trains. Primary counts as 1 set, each secondary as 0.5. */
export interface ExerciseMuscles {
  primary: Muscle[];
  secondary: Muscle[];
  equipment: Equipment;
  compound: boolean;
}

export interface Range {
  min: number;
  max: number;
}

export interface Settings {
  /** Muscles the user most wants to grow. Empty means every muscle gets the standard target. */
  priorityMuscles: Muscle[];
  /** True once the user has answered (or skipped) the first-run priority question. */
  prioritiesAsked: boolean;
  /** True once the user has seen the welcome screen and tapped through it. */
  welcomeSeen: boolean;
  /** Weekly hard-set range per muscle that overrides its tier. */
  customRanges: Partial<Record<Muscle, Range>>;
  /** Smallest weight jump in kg. Bodyweight exercises with added load use the dumbbell jump. */
  weightJumps: Record<Exclude<Equipment, "bodyweight">, number>;
  /** Default target RPE when a routine exercise doesn't set one. */
  targetRpe: { compound: number; isolation: number };
  /** Muscles the user picked for exercises the built-in map doesn't know. */
  exerciseMuscles: Record<string, ExerciseMuscles>;
  /** Weight of the bar the plate calculator loads, in kg. */
  barKg: number;
  /** Plate sizes the user has, in kg, heaviest first. */
  plates: number[];
}

export interface AppData {
  version: 2;
  settings: Settings;
  routines: Routine[];
  workouts: Workout[];
  activeWorkoutId?: string;
  /** Free text the coach reads: goals, body stats, equipment, preferences. */
  profile?: string;
}
