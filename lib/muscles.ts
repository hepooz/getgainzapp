import type { Equipment, ExerciseMuscles, Muscle, Settings } from "./types.ts";

// Which muscles each exercise trains, keyed by the library's exercise names so imported
// history lines up. Muscle groups are deliberately coarse: they drive weekly
// volume counting, not anatomy lessons. How-to content lives in lib/exercises.ts.

type Row = [primary: Muscle[], secondary: Muscle[], equipment: Equipment, compound: boolean];

const MAP: Record<string, Row> = {
  // Chest
  "Bench Press (Barbell)": [["Chest"], ["Shoulders", "Triceps"], "barbell", true],
  "Bench Press (Dumbbell)": [["Chest"], ["Shoulders", "Triceps"], "dumbbell", true],
  "Incline Bench Press (Barbell)": [["Chest"], ["Shoulders", "Triceps"], "barbell", true],
  "Incline Bench Press (Dumbbell)": [["Chest"], ["Shoulders", "Triceps"], "dumbbell", true],
  "Decline Bench Press (Dumbbell)": [["Chest"], ["Triceps", "Shoulders"], "dumbbell", true],
  "Decline Bench Press (Barbell)": [["Chest"], ["Triceps", "Shoulders"], "barbell", true],
  "Chest Fly (Dumbbell)": [["Chest"], [], "dumbbell", false],
  "Incline Chest Fly (Dumbbell)": [["Chest"], ["Shoulders"], "dumbbell", false],
  "Cable Fly Crossovers": [["Chest"], [], "cable", false],
  "Chest Fly (Cable)": [["Chest"], [], "cable", false],
  "Push Up": [["Chest"], ["Triceps", "Shoulders"], "bodyweight", true],
  "Chest Dip": [["Chest"], ["Triceps", "Shoulders"], "bodyweight", true],
  // Back
  "Pull Up": [["Back"], ["Biceps"], "bodyweight", true],
  "Chin Up": [["Back"], ["Biceps"], "bodyweight", true],
  "Lat Pulldown (Cable)": [["Back"], ["Biceps"], "cable", true],
  "Single Arm Lat Pulldown": [["Back"], ["Biceps"], "cable", true],
  "Seated Cable Row - V Grip (Cable)": [["Back"], ["Biceps"], "cable", true],
  "Seated Cable Row - Bar Grip": [["Back"], ["Biceps"], "cable", true],
  "Bent Over Row (Barbell)": [["Back"], ["Biceps"], "barbell", true],
  "Bent Over Row (Dumbbell)": [["Back"], ["Biceps"], "dumbbell", true],
  "Incline Row (Dumbbell)": [["Back"], ["Biceps"], "dumbbell", true],
  "Single Arm Row (Dumbbell)": [["Back"], ["Biceps"], "dumbbell", true],
  "Dumbbell Row": [["Back"], ["Biceps"], "dumbbell", true],
  "Face Pull": [["Shoulders"], ["Back"], "cable", false],
  "Face Pull (Cable)": [["Shoulders"], ["Back"], "cable", false],
  "Straight Arm Pulldown (Cable)": [["Back"], [], "cable", false],
  "Shrug (Dumbbell)": [["Back"], [], "dumbbell", false],
  "Shrug (Barbell)": [["Back"], [], "barbell", false],
  // Shoulders
  "Shoulder Press (Dumbbell)": [["Shoulders"], ["Triceps"], "dumbbell", true],
  "Overhead Press (Barbell)": [["Shoulders"], ["Triceps"], "barbell", true],
  "Seated Overhead Press (Barbell)": [["Shoulders"], ["Triceps"], "barbell", true],
  "Arnold Press (Dumbbell)": [["Shoulders"], ["Triceps"], "dumbbell", true],
  "Lateral Raise (Dumbbell)": [["Shoulders"], [], "dumbbell", false],
  "Lateral Raise (Cable)": [["Shoulders"], [], "cable", false],
  "Single Arm Lateral Raise (Cable)": [["Shoulders"], [], "cable", false],
  "Front Raise (Dumbbell)": [["Shoulders"], [], "dumbbell", false],
  "Rear Delt Reverse Fly (Dumbbell)": [["Shoulders"], ["Back"], "dumbbell", false],
  "Rear Delt Reverse Fly (Cable)": [["Shoulders"], ["Back"], "cable", false],
  "Upright Row (Cable)": [["Shoulders"], ["Back"], "cable", false],
  // Biceps
  "Bicep Curl (Dumbbell)": [["Biceps"], ["Forearms"], "dumbbell", false],
  "Bicep Curl (Barbell)": [["Biceps"], ["Forearms"], "barbell", false],
  "Bicep Curl (Cable)": [["Biceps"], ["Forearms"], "cable", false],
  "Hammer Curl (Dumbbell)": [["Biceps"], ["Forearms"], "dumbbell", false],
  "Preacher Curl (Dumbbell)": [["Biceps"], [], "dumbbell", false],
  "Preacher Curl (Barbell)": [["Biceps"], [], "barbell", false],
  "Seated Incline Curl (Dumbbell)": [["Biceps"], [], "dumbbell", false],
  "Concentration Curl": [["Biceps"], [], "dumbbell", false],
  "Behind body cable curls": [["Biceps"], [], "cable", false],
  "Zottman Curl (Dumbbell)": [["Biceps"], ["Forearms"], "dumbbell", false],
  // Triceps
  "Triceps Extension (Cable)": [["Triceps"], [], "cable", false],
  "Triceps Pushdown": [["Triceps"], [], "cable", false],
  "Triceps Rope Pushdown": [["Triceps"], [], "cable", false],
  "Overhead Triceps Extension (Rope)": [["Triceps"], [], "cable", false],
  "Overhead Triceps Extension (Dumbbell)": [["Triceps"], [], "dumbbell", false],
  "Single Arm Tricep Extension (Dumbbell)": [["Triceps"], [], "dumbbell", false],
  "Skullcrusher (Barbell)": [["Triceps"], [], "barbell", false],
  "Skullcrusher (Dumbbell)": [["Triceps"], [], "dumbbell", false],
  "Close Grip Bench Press (Barbell)": [["Triceps"], ["Chest", "Shoulders"], "barbell", true],
  "Triceps Dip": [["Triceps"], ["Chest", "Shoulders"], "bodyweight", true],
  // Forearms
  "Reverse Curl (Barbell)": [["Forearms"], ["Biceps"], "barbell", false],
  "Reverse Curl (Dumbbell)": [["Forearms"], ["Biceps"], "dumbbell", false],
  "Seated Palms Up Wrist Curl (Dumbbell)": [["Forearms"], [], "dumbbell", false],
  "Wrist Curl (Barbell)": [["Forearms"], [], "barbell", false],
  "Farmers Walk": [["Forearms"], ["Back"], "dumbbell", true],
  // Legs
  "Squat (Barbell)": [["Quads"], ["Glutes"], "barbell", true],
  "Front Squat (Barbell)": [["Quads"], ["Glutes"], "barbell", true],
  "Goblet Squat (Dumbbell)": [["Quads"], ["Glutes"], "dumbbell", true],
  "Bulgarian Split Squat (Dumbbell)": [["Quads"], ["Glutes"], "dumbbell", true],
  "Lunge (Dumbbell)": [["Quads"], ["Glutes"], "dumbbell", true],
  "Walking Lunge (Dumbbell)": [["Quads"], ["Glutes"], "dumbbell", true],
  "Step Up (Dumbbell)": [["Quads"], ["Glutes"], "dumbbell", true],
  "Leg Press (Machine)": [["Quads"], ["Glutes"], "machine", true],
  "Leg Extension (Machine)": [["Quads"], [], "machine", false],
  "Romanian Deadlift (Barbell)": [["Hamstrings"], ["Glutes", "Back"], "barbell", true],
  "Romanian Deadlift (Dumbbell)": [["Hamstrings"], ["Glutes", "Back"], "dumbbell", true],
  "Deadlift (Barbell)": [["Hamstrings"], ["Glutes", "Back", "Quads"], "barbell", true],
  "Good Morning (Barbell)": [["Hamstrings"], ["Glutes", "Back"], "barbell", true],
  // Named after the machine version, but it's done with a dumbbell between the feet.
  "Lying Leg Curl (Machine)": [["Hamstrings"], [], "dumbbell", false],
  "Seated Leg Curl (Machine)": [["Hamstrings"], [], "machine", false],
  "Hip Thrust (Barbell)": [["Glutes"], ["Hamstrings"], "barbell", true],
  "Glute Bridge": [["Glutes"], ["Hamstrings"], "bodyweight", false],
  "Standing Calf Raise (Barbell)": [["Calves"], [], "barbell", false],
  "Standing Calf Raise (Dumbbell)": [["Calves"], [], "dumbbell", false],
  "Seated Calf Raise": [["Calves"], [], "machine", false],
  // Abs
  "Cable Crunch": [["Abs"], [], "cable", false],
  "Crunch": [["Abs"], [], "bodyweight", false],
  "Hanging Leg Raise": [["Abs"], [], "bodyweight", false],
  "Lying Leg Raise": [["Abs"], [], "bodyweight", false],
  "Plank": [["Abs"], [], "bodyweight", false],
  "Side Plank": [["Abs"], [], "bodyweight", false],
  "Ab Wheel": [["Abs"], [], "bodyweight", false],
  "Russian Twist": [["Abs"], [], "bodyweight", false],
};

/** Every exercise name the built-in map knows. */
export const KNOWN_EXERCISES = Object.keys(MAP);

const fromRow = ([primary, secondary, equipment, compound]: Row): ExerciseMuscles => ({
  primary,
  secondary,
  equipment,
  compound,
});

/**
 * Muscles for an exercise: the user's own pick first, then the built-in map.
 * Returns null for names neither knows, so the app can ask the user once.
 */
export function musclesFor(name: string, settings?: Pick<Settings, "exerciseMuscles">): ExerciseMuscles | null {
  const own = settings?.exerciseMuscles[name];
  if (own) return own;
  const row = MAP[name];
  return row ? fromRow(row) : null;
}

/** Equipment from the name's brackets, e.g. "Curl (Cable)" -> cable. Used for unknown names. */
export function guessEquipment(name: string): Equipment {
  const tag = name.match(/\(([^)]*)\)\s*$/)?.[1]?.toLowerCase() ?? "";
  if (tag.includes("barbell") || tag.includes("ez bar")) return "barbell";
  if (tag.includes("dumbbell")) return "dumbbell";
  if (tag.includes("cable") || tag.includes("rope")) return "cable";
  if (tag.includes("machine") || tag.includes("smith")) return "machine";
  return /cable/i.test(name) ? "cable" : "bodyweight";
}

export function equipmentFor(name: string, settings?: Pick<Settings, "exerciseMuscles">): Equipment {
  return musclesFor(name, settings)?.equipment ?? guessEquipment(name);
}

/** Smallest weight jump for an exercise, in kg. */
export function weightJump(name: string, settings: Pick<Settings, "exerciseMuscles" | "weightJumps">): number {
  const eq = equipmentFor(name, settings);
  return settings.weightJumps[eq === "bodyweight" ? "dumbbell" : eq];
}
