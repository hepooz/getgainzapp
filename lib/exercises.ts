import type { Demo, Pose } from "./demo.ts";
import type { PlannedExercise, Station } from "./types.ts";

// The exercise library. Adding an exercise anywhere in the app picks from this
// list, so names stay consistent and imported history lines up.
// The how-to text is written for this app; the demos are drawn by lib/demo.ts.

export interface ExerciseInfo {
  name: string;
  /** Main muscles worked, most important first. */
  muscles: string[];
  station: Station;
  measure: "reps" | "seconds";
  /** Short numbered steps. */
  steps: string[];
  /** The one cue that matters most. */
  tip: string;
  demo: Demo;
}

// ---------- Pose helpers ----------

const FEET = { joint: "ankle", x: 96, y: 137 } as const;
const stand = (o: Partial<Pose> = {}): Pose => ({ torso: 0, thigh: 180, shin: 180, upper: 180, fore: 180, anchor: FEET, ...o });
/** Hands holding a bar across the upper back, for a given torso lean. */
const backBar = (torso: number) => ({ upper: 215 + torso, fore: 35 + torso });
const seat = (x: number, y = 104) => ({ joint: "hip", x, y }) as const;
const seated = (o: Partial<Pose> = {}): Pose => ({ torso: 0, thigh: 90, shin: 180, upper: 180, fore: 180, anchor: seat(96), ...o });
const FLAT_BENCH = { kind: "bench", x1: 40, x2: 140, y: 112 } as const;
const lying = (o: Partial<Pose> = {}): Pose => ({ torso: -90, thigh: 90, shin: 180, upper: 0, fore: 0, anchor: seat(115), ...o });
const INCLINE = { kind: "bench", x1: 112, x2: 150, y: 111, back: { x: 74, y: 73 } } as const;
const reclined = (o: Partial<Pose> = {}): Pose => ({ torso: -45, thigh: 90, shin: 180, upper: 0, fore: 0, anchor: seat(118, 105), ...o });
const BAR = (y = -14) => ({ kind: "bar", x: 100, y }) as const;
const hanging = (o: Partial<Pose> = {}): Pose => ({ torso: 0, thigh: 175, shin: 215, upper: 0, fore: 0, anchor: { joint: "hand", x: 100, y: -14 }, ...o });
const front = (o: Partial<Pose> = {}): Pose => ({ torso: 0, thigh: 174, shin: 180, foot: 120, upper: 176, fore: 178, anchor: { joint: "ankle", x: 104, y: 137 }, ...o });

const curl = (prop: Demo["props"]): Demo => ({
  poses: [stand({ upper: 182, fore: 182 }), stand({ upper: 178, fore: 30 })],
  props: prop,
});

// ---------- The library ----------

export const EXERCISES: ExerciseInfo[] = [
  // ----- Legs -----
  {
    name: "Squat (Barbell)",
    muscles: ["Quads", "Glutes", "Adductors"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set the bar at upper-chest height. Step under it so it rests across your upper back, hands just outside your shoulders.",
      "Stand up to unrack, take two small steps back and set your feet about shoulder width, toes turned out slightly.",
      "Brace your stomach, then sit down and back, pushing your knees out over your toes.",
      "Go down until your hip crease is level with or below your knees, keeping your chest up.",
      "Drive up through your whole foot to standing.",
    ],
    tip: "Knees track over your toes; don't let them cave in on the way up.",
    demo: {
      poses: [stand(backBar(0)), stand({ torso: 38, thigh: 96, shin: 205, ...backBar(38) })],
      props: [{ kind: "barbell" }],
      tempo: 3,
    },
  },
  {
    name: "Goblet Squat (Dumbbell)",
    muscles: ["Quads", "Glutes"],
    station: "bench",
    measure: "reps",
    steps: [
      "Hold one dumbbell upright against your chest with both hands cupping the top end.",
      "Stand with feet a little wider than shoulder width, toes turned out slightly.",
      "Sit straight down between your heels, keeping the dumbbell close and your chest tall.",
      "Push your knees out with your elbows at the bottom, then stand back up.",
    ],
    tip: "The weight in front lets you stay upright; use it to sit deeper.",
    demo: {
      poses: [stand({ upper: 160, fore: 30 }), stand({ torso: 25, thigh: 96, shin: 210, upper: 185, fore: 55 })],
      props: [{ kind: "goblet" }],
      tempo: 3,
    },
  },
  {
    name: "Romanian Deadlift (Barbell)",
    muscles: ["Hamstrings", "Glutes", "Lower back"],
    station: "rack",
    measure: "reps",
    steps: [
      "Stand tall holding the bar at your thighs, hands just outside your legs, feet hip width.",
      "Soften your knees slightly and keep them there for the whole set.",
      "Push your hips back and let the bar slide down your thighs, keeping your back flat.",
      "Stop when you feel a strong stretch in your hamstrings, usually just below the knee.",
      "Squeeze your glutes and drive your hips forward to stand back up.",
    ],
    tip: "It's a hip hinge, not a squat: hips go back, the knees barely bend.",
    demo: {
      poses: [stand({ upper: 176, fore: 180 }), stand({ torso: 78, thigh: 166, shin: 186, upper: 182, fore: 180 })],
      props: [{ kind: "barbell" }],
      tempo: 3.2,
    },
  },
  {
    name: "Deadlift (Barbell)",
    muscles: ["Glutes", "Hamstrings", "Back"],
    station: "rack",
    measure: "reps",
    steps: [
      "Stand with the bar over the middle of your feet, feet hip width.",
      "Hinge down and grip the bar just outside your legs.",
      "Drop your hips until your shins touch the bar, chest up and back flat.",
      "Push the floor away and stand up, keeping the bar against your legs.",
      "Lower it the same way: hips back first, then bend your knees once it passes them.",
    ],
    tip: "Pull the slack out of the bar before it leaves the floor; no jerking.",
    demo: {
      poses: [stand({ torso: 58, thigh: 112, shin: 200, upper: 176, fore: 180 }), stand({ upper: 176, fore: 180 })],
      props: [{ kind: "barbell" }],
      tempo: 3.2,
    },
  },
  {
    name: "Bulgarian Split Squat (Dumbbell)",
    muscles: ["Quads", "Glutes"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand about a stride in front of a bench, facing away from it, a dumbbell in each hand.",
      "Reach one foot back and rest the top of it on the bench.",
      "Lower straight down until your front thigh is about level with the floor.",
      "Push through your front heel to stand back up. Finish all reps, then switch legs.",
    ],
    tip: "Most of your weight stays on the front leg; the back foot is just for balance.",
    demo: {
      poses: [
        { torso: 5, thigh: 162, shin: 182, thigh2: 205, shin2: 268, foot2: 250, upper: 180, fore: 180, anchor: { joint: "ankle", x: 118, y: 137 } },
        { torso: 12, thigh: 102, shin: 192, thigh2: 180, shin2: 280, foot2: 250, upper: 182, fore: 182, anchor: { joint: "ankle", x: 118, y: 137 } },
      ],
      props: [{ kind: "dumbbell" }],
      scenery: [{ kind: "step", x1: 24, x2: 62, y: 108 }],
      tempo: 3,
    },
  },
  {
    name: "Lunge (Dumbbell)",
    muscles: ["Quads", "Glutes"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand tall with a dumbbell in each hand at your sides.",
      "Take a long step forward and lower until both knees are bent about 90 degrees.",
      "Keep your front knee over your foot and your back knee just off the floor.",
      "Push off the front foot to step back to standing, then switch legs.",
    ],
    tip: "Take a long enough step that your front heel stays down.",
    demo: {
      poses: [
        { torso: 0, thigh: 168, shin: 185, thigh2: 196, shin2: 222, foot2: 125, upper: 180, fore: 180, anchor: { joint: "ankle", x: 125, y: 137 } },
        { torso: 4, thigh: 100, shin: 188, thigh2: 176, shin2: 256, foot2: 122, upper: 182, fore: 182, anchor: { joint: "ankle", x: 125, y: 137 } },
      ],
      props: [{ kind: "dumbbell" }],
      tempo: 3,
    },
  },
  {
    name: "Hip Thrust (Barbell)",
    muscles: ["Glutes", "Hamstrings"],
    station: "rack",
    measure: "reps",
    steps: [
      "Sit on the floor with your upper back against the long side of a bench and a padded bar over your hips.",
      "Plant your feet flat, hip width, so your shins are vertical at the top.",
      "Tuck your chin, brace, and drive your hips up until your body is flat from shoulders to knees.",
      "Squeeze your glutes for a second, then lower under control.",
    ],
    tip: "Keep your ribs down at the top; the movement comes from the hips, not the lower back.",
    demo: {
      poses: [
        { torso: -52, thigh: 62, shin: 162, upper: 130, fore: 165, anchor: { joint: "shoulder", x: 60, y: 101 } },
        { torso: -88, thigh: 96, shin: 182, upper: 160, fore: 150, anchor: { joint: "shoulder", x: 60, y: 101 } },
      ],
      props: [{ kind: "barbell" }],
      scenery: [{ kind: "bench", x1: 14, x2: 60, y: 108 }],
      tempo: 2.8,
    },
  },
  {
    name: "Lying Leg Curl (Machine)",
    muscles: ["Hamstrings"],
    station: "bench",
    measure: "reps",
    steps: [
      "Lie face down with the pad just above your heels (or a dumbbell held between your feet on a bench).",
      "Hold the handles or the bench and keep your hips pressed down.",
      "Curl your heels toward your glutes as far as you can.",
      "Lower slowly until your legs are almost straight.",
    ],
    tip: "Don't let your hips lift off the pad to finish the rep.",
    demo: {
      poses: [
        { torso: 90, head: 75, thigh: 270, shin: 272, foot: 180, upper: 180, fore: 150, anchor: seat(100, 104) },
        { torso: 90, head: 75, thigh: 266, shin: 355, foot: 270, upper: 180, fore: 150, anchor: seat(100, 104) },
      ],
      props: [{ kind: "ankle" }],
      scenery: [{ kind: "bench", x1: 44, x2: 160, y: 111 }],
    },
  },
  {
    name: "Standing Calf Raise (Barbell)",
    muscles: ["Calves"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set up with the bar on your upper back as for a squat. Stand with the balls of your feet on a plate if you have one.",
      "Let your heels drop as low as they go.",
      "Rise onto the balls of your feet as high as you can and pause for a second.",
      "Lower slowly back into the stretch.",
    ],
    tip: "Pause at the top and the bottom; bouncing does most of the work for you.",
    demo: {
      poses: [
        stand({ ...backBar(0), foot: 90, anchor: { joint: "toe", x: 107, y: 137 } }),
        stand({ ...backBar(0), foot: 125, anchor: { joint: "toe", x: 107, y: 137 } }),
      ],
      props: [{ kind: "barbell" }],
      tempo: 2,
    },
  },

  // ----- Chest -----
  {
    name: "Bench Press (Barbell)",
    muscles: ["Chest", "Triceps", "Front delts"],
    station: "rack",
    measure: "reps",
    steps: [
      "Lie on the bench with your eyes under the bar and feet flat on the floor.",
      "Grip the bar a little wider than shoulder width and squeeze your shoulder blades together.",
      "Unrack and hold the bar over your shoulders with straight arms.",
      "Lower it to your mid-chest with elbows at about 45 degrees from your body.",
      "Press back up to straight arms.",
    ],
    tip: "Keep your shoulder blades pinched and your feet planted for every rep.",
    demo: {
      poses: [lying(), lying({ upper: 168, fore: 8 })],
      props: [{ kind: "barbell" }],
      scenery: [FLAT_BENCH],
    },
  },
  {
    name: "Bench Press (Dumbbell)",
    muscles: ["Chest", "Triceps", "Front delts"],
    station: "bench",
    measure: "reps",
    steps: [
      "Sit on the bench with the dumbbells on your thighs, then lie back and bring them over your chest.",
      "Plant your feet and pull your shoulder blades back and down.",
      "Lower the dumbbells to the sides of your chest, elbows about 45 degrees from your body.",
      "Press them back up until your arms are straight.",
    ],
    tip: "Let the dumbbells go a little deeper than a bar would, but stay in control.",
    demo: {
      poses: [lying(), lying({ upper: 165, fore: 4 })],
      props: [{ kind: "dumbbell" }],
      scenery: [FLAT_BENCH],
    },
  },
  {
    name: "Incline Bench Press (Barbell)",
    muscles: ["Upper chest", "Front delts", "Triceps"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set the bench to about 30 degrees and lie back with your eyes under the bar.",
      "Grip a little wider than shoulder width and pinch your shoulder blades together.",
      "Unrack and lower the bar to your upper chest, just below the collarbones.",
      "Press it back up over your shoulders.",
    ],
    tip: "A lower incline (around 30 degrees) keeps the work on your chest, not your shoulders.",
    demo: {
      poses: [reclined({ upper: 12, fore: 12 }), reclined({ upper: 212, fore: 52 })],
      props: [{ kind: "barbell" }],
      scenery: [INCLINE],
    },
  },
  {
    name: "Incline Bench Press (Dumbbell)",
    muscles: ["Upper chest", "Front delts", "Triceps"],
    station: "bench",
    measure: "reps",
    steps: [
      "Set the bench to about 30 degrees, sit back and bring the dumbbells up over your shoulders.",
      "Pinch your shoulder blades together and plant your feet.",
      "Lower the dumbbells to the sides of your upper chest.",
      "Press them back up until your arms are straight.",
    ],
    tip: "Keep your wrists stacked over your elbows at the bottom.",
    demo: {
      poses: [reclined({ upper: 12, fore: 12 }), reclined({ upper: 212, fore: 52 })],
      props: [{ kind: "dumbbell" }],
      scenery: [INCLINE],
    },
  },
  {
    name: "Decline Bench Press (Dumbbell)",
    muscles: ["Lower chest", "Triceps"],
    station: "bench",
    measure: "reps",
    steps: [
      "Set the bench to a slight decline and hook your legs under the pads.",
      "Lie back with the dumbbells over your lower chest, arms straight.",
      "Lower them to the sides of your lower chest.",
      "Press back up until your arms are straight.",
    ],
    tip: "Get a spotter or sit up carefully with the dumbbells on your chest at the end of the set.",
    demo: {
      poses: [
        { torso: -108, thigh: 62, shin: 150, upper: -6, fore: -6, anchor: seat(120, 92) },
        { torso: -108, thigh: 62, shin: 150, upper: 150, fore: -12, anchor: seat(120, 92) },
      ],
      props: [{ kind: "dumbbell" }],
      scenery: [{ kind: "pad", x1: 40, y1: 113, x2: 140, y2: 90 }, { kind: "step", x1: 80, x2: 100, y: 103 }],
    },
  },
  {
    name: "Push Up",
    muscles: ["Chest", "Triceps", "Front delts"],
    station: "bench",
    measure: "reps",
    steps: [
      "Set your hands slightly wider than your shoulders, arms straight, body in a straight line from head to heels.",
      "Brace your stomach and glutes.",
      "Lower your chest to just above the floor, elbows about 45 degrees from your body.",
      "Push back up to straight arms.",
    ],
    tip: "Hips move with your shoulders; don't let them sag or pike.",
    demo: {
      poses: [
        { torso: -68, thigh: 112, shin: 112, foot: 150, upper: 180, fore: 180, anchor: { joint: "hand", x: 52, y: 137 } },
        { torso: -76, thigh: 104, shin: 104, foot: 160, upper: 110, fore: 215, anchor: { joint: "hand", x: 52, y: 137 } },
      ],
    },
  },
  {
    name: "Triceps Dip",
    muscles: ["Triceps", "Chest"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hold the parallel bars with straight arms, shoulders down away from your ears.",
      "Bend your knees and cross your ankles behind you.",
      "Lower until your upper arms are about level with the floor.",
      "Press back up to straight arms.",
    ],
    tip: "Stay fairly upright to keep it on your triceps; leaning forward shifts it to your chest.",
    demo: {
      poses: [
        { torso: 6, thigh: 170, shin: 245, upper: 180, fore: 180, anchor: { joint: "hand", x: 100, y: 50 } },
        { torso: 14, thigh: 165, shin: 245, upper: 275, fore: 178, anchor: { joint: "hand", x: 100, y: 50 } },
      ],
      scenery: [{ kind: "bar", x: 100, y: 50 }],
    },
  },

  // ----- Back -----
  {
    name: "Pull Up",
    muscles: ["Lats", "Upper back", "Biceps"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hang from the bar with an overhand grip a little wider than your shoulders.",
      "Pull your shoulders down and back to start the rep.",
      "Pull until your chin is over the bar, driving your elbows down to your sides.",
      "Lower all the way to straight arms.",
    ],
    tip: "Start every rep from a dead hang so each one counts.",
    demo: {
      poses: [hanging(), hanging({ upper: 170, fore: 352, torso: -6 })],
      scenery: [BAR()],
      tempo: 2.8,
    },
  },
  {
    name: "Chin Up",
    muscles: ["Lats", "Biceps"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hang from the bar with an underhand grip about shoulder width.",
      "Pull your shoulders down, then pull until your chin clears the bar.",
      "Keep your legs still; no swinging.",
      "Lower all the way to straight arms.",
    ],
    tip: "Think about pulling your elbows into your back pockets.",
    demo: {
      poses: [hanging(), hanging({ upper: 172, fore: 354, torso: -4 })],
      scenery: [BAR()],
      tempo: 2.8,
    },
  },
  {
    name: "Lat Pulldown (Cable)",
    muscles: ["Lats", "Upper back", "Biceps"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set the pulley high and sit facing it with your thighs locked under the pad.",
      "Grip the bar a little wider than your shoulders.",
      "Lean back slightly and pull the bar to your upper chest, elbows driving down.",
      "Let it rise until your arms are straight and you feel a stretch in your lats.",
    ],
    tip: "Pull with your elbows, not your hands; your grip is just a hook.",
    demo: {
      poses: [seated({ torso: -8, upper: 8, fore: 8 }), seated({ torso: -14, upper: 168, fore: 18 })],
      props: [{ kind: "cable", x: 108, y: 10 }],
      scenery: [{ kind: "bench", x1: 76, x2: 114, y: 111 }],
    },
  },
  {
    name: "Single Arm Lat Pulldown",
    muscles: ["Lats"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set a single handle on the high pulley and kneel or sit facing it.",
      "Reach up with one arm and let the weight stretch your lat.",
      "Pull your elbow down to your side, keeping your torso still.",
      "Let your arm rise slowly back to the stretch. Finish all reps, then switch arms.",
    ],
    tip: "Let your shoulder rise at the top for a full stretch, then pull it down first.",
    demo: {
      poses: [seated({ torso: -4, upper: 6, fore: 6 }), seated({ torso: -8, upper: 175, fore: 15 })],
      props: [{ kind: "cable", x: 104, y: 10 }],
      scenery: [{ kind: "bench", x1: 76, x2: 114, y: 111 }],
    },
  },
  {
    name: "Seated Cable Row - V Grip (Cable)",
    muscles: ["Mid back", "Lats", "Biceps"],
    station: "rack",
    measure: "reps",
    steps: [
      "Attach the V handle to the low pulley and sit with your feet on the platform, knees slightly bent.",
      "Hold the handle with arms straight and your back tall.",
      "Pull the handle to your belly, driving your elbows back past your body.",
      "Squeeze your shoulder blades together, then let your arms straighten slowly.",
    ],
    tip: "Keep your torso nearly still; it's a row, not a rowing machine.",
    demo: {
      poses: [
        { torso: 14, thigh: 78, shin: 104, foot: 0, upper: 92, fore: 92, anchor: seat(64, 113) },
        { torso: -6, thigh: 78, shin: 104, foot: 0, upper: 205, fore: 92, anchor: seat(64, 113) },
      ],
      props: [{ kind: "cable", x: 178, y: 112 }],
      scenery: [{ kind: "bench", x1: 30, x2: 90, y: 120 }, { kind: "pad", x1: 148, y1: 98, x2: 148, y2: 132 }],
    },
  },
  {
    name: "Bent Over Row (Barbell)",
    muscles: ["Mid back", "Lats", "Rear delts"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hold the bar with an overhand grip just outside your legs.",
      "Hinge forward until your torso is about 45 degrees or lower, knees slightly bent, back flat.",
      "Row the bar to your lower ribs, squeezing your shoulder blades together.",
      "Lower it until your arms are straight.",
    ],
    tip: "Hold your torso angle; if you're standing up to move the bar, it's too heavy.",
    demo: {
      poses: [stand({ torso: 68, thigh: 162, shin: 192 }), stand({ torso: 68, thigh: 162, shin: 192, upper: 252, fore: 172 })],
      props: [{ kind: "barbell" }],
    },
  },
  {
    name: "Bent Over Row (Dumbbell)",
    muscles: ["Mid back", "Lats", "Rear delts"],
    station: "bench",
    measure: "reps",
    steps: [
      "Hold a dumbbell in each hand and hinge forward with a flat back, knees slightly bent.",
      "Let the dumbbells hang under your shoulders.",
      "Row them to your hips, elbows close to your body.",
      "Lower until your arms are straight.",
    ],
    tip: "Pull toward your hips, not your chest, to hit your lats.",
    demo: {
      poses: [stand({ torso: 68, thigh: 162, shin: 192 }), stand({ torso: 68, thigh: 162, shin: 192, upper: 252, fore: 172 })],
      props: [{ kind: "dumbbell" }],
    },
  },
  {
    name: "Incline Row (Dumbbell)",
    muscles: ["Mid back", "Rear delts", "Lats"],
    station: "bench",
    measure: "reps",
    steps: [
      "Set the bench to about 30 to 45 degrees and lie face down on it with your chest on the pad.",
      "Let a dumbbell hang straight down from each hand.",
      "Row them up until your elbows pass your back, squeezing your shoulder blades.",
      "Lower until your arms are straight.",
    ],
    tip: "The bench takes your lower back out of it, so you can focus on the squeeze.",
    demo: {
      poses: [
        { torso: 52, thigh: 170, shin: 190, upper: 180, fore: 180, anchor: { joint: "ankle", x: 62, y: 137 } },
        { torso: 52, thigh: 170, shin: 190, upper: 262, fore: 180, anchor: { joint: "ankle", x: 62, y: 137 } },
      ],
      props: [{ kind: "dumbbell" }],
      scenery: [{ kind: "pad", x1: 68, y1: 78, x2: 108, y2: 47 }, { kind: "pad", x1: 82, y1: 70, x2: 82, y2: 140 }],
    },
  },
  {
    name: "Face Pull (Cable)",
    muscles: ["Rear delts", "Upper back"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set a rope on the pulley at about face height and step back until your arms are straight.",
      "Hold the rope with thumbs pointing back toward you.",
      "Pull the rope toward your face, splitting the ends apart and driving your elbows high and back.",
      "Finish with your hands beside your ears, then return slowly.",
    ],
    tip: "Elbows stay high; if they drop it turns into a row.",
    demo: {
      poses: [stand({ torso: -6, upper: 82, fore: 82 }), stand({ torso: -6, upper: 262, fore: 40 })],
      props: [{ kind: "cable", x: 178, y: 50, rope: true }],
      scenery: [{ kind: "tower", x: 184 }],
    },
  },

  // ----- Shoulders -----
  {
    name: "Overhead Press (Barbell)",
    muscles: ["Front delts", "Triceps", "Upper chest"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hold the bar on the front of your shoulders, hands just outside shoulder width.",
      "Squeeze your glutes and brace your stomach.",
      "Press the bar straight up, moving your head back so it clears your chin.",
      "Lock out overhead with the bar over your mid-foot, then lower to your shoulders.",
    ],
    tip: "Push your head through your arms at the top so the bar ends up over your feet.",
    demo: {
      poses: [stand({ upper: 158, fore: 12 }), stand({ upper: 2, fore: 0 })],
      props: [{ kind: "barbell" }],
    },
  },
  {
    name: "Shoulder Press (Dumbbell)",
    muscles: ["Front delts", "Side delts", "Triceps"],
    station: "bench",
    measure: "reps",
    steps: [
      "Set the bench upright and sit back with a dumbbell at each shoulder, palms facing forward.",
      "Brace and keep your back against the pad.",
      "Press the dumbbells up until your arms are straight over your shoulders.",
      "Lower them back to about ear height.",
    ],
    tip: "Stop at ear height at the bottom so the weight stays on your shoulders, not your joints.",
    demo: {
      poses: [seated({ torso: -4, upper: 178, fore: 2 }), seated({ torso: -4, upper: 2, fore: 2 })],
      props: [{ kind: "dumbbell" }],
      scenery: [{ kind: "bench", x1: 84, x2: 120, y: 111, back: { x: 82, y: 58 } }],
    },
  },
  {
    name: "Lateral Raise (Dumbbell)",
    muscles: ["Side delts"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand with a dumbbell in each hand at your sides, a slight bend in your elbows.",
      "Lean forward a touch from the hips.",
      "Raise the dumbbells out to your sides until your arms are level with your shoulders.",
      "Lower slowly. Don't swing them up.",
    ],
    tip: "Lead with your elbows and think of pushing the weights out, not up.",
    demo: {
      poses: [front(), front({ upper: 96, fore: 102 })],
      props: [{ kind: "dumbbell", both: true }],
      mirror: true,
    },
  },
  {
    name: "Single Arm Lateral Raise (Cable)",
    muscles: ["Side delts"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set a handle on the low pulley and stand side-on to the stack.",
      "Hold the handle in the hand furthest from the stack so the cable runs across your body.",
      "Raise your arm out to the side until it's level with your shoulder.",
      "Lower slowly. Finish all reps, then switch sides.",
    ],
    tip: "The cable keeps tension at the bottom, so start every rep from a dead stop.",
    demo: {
      poses: [front({ upper: 186, fore: 190, upper2: -150, fore2: -160 }), front({ upper: 96, fore: 100, upper2: -150, fore2: -160 })],
      props: [{ kind: "cable", x: 58, y: 132 }],
      scenery: [{ kind: "tower", x: 52 }],
      mirror: true,
    },
  },
  {
    name: "Front Raise (Dumbbell)",
    muscles: ["Front delts"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand with a dumbbell in each hand in front of your thighs.",
      "Raise them straight in front of you to shoulder height, elbows slightly soft.",
      "Pause, then lower slowly.",
    ],
    tip: "Keep your torso still; leaning back means the weight is too heavy.",
    demo: {
      poses: [stand({ upper: 172, fore: 168 }), stand({ upper: 88, fore: 86 })],
      props: [{ kind: "dumbbell" }],
    },
  },
  {
    name: "Rear Delt Reverse Fly (Dumbbell)",
    muscles: ["Rear delts", "Upper back"],
    station: "bench",
    measure: "reps",
    steps: [
      "Hold light dumbbells and hinge forward until your chest is nearly parallel to the floor.",
      "Let them hang under your chest, palms facing each other, elbows slightly bent.",
      "Raise them out to your sides until your arms are level with your back.",
      "Lower slowly.",
    ],
    tip: "Keep your shoulder blades from pinching hard; let the rear delts move the weight.",
    demo: {
      poses: [front({ torsoLen: 0.55, thigh: 172, shin: 186, upper: 182, fore: 178 }), front({ torsoLen: 0.55, thigh: 172, shin: 186, upper: 100, fore: 108 })],
      props: [{ kind: "dumbbell", both: true }],
      mirror: true,
    },
  },
  {
    name: "Shrug (Dumbbell)",
    muscles: ["Traps"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand with a heavy dumbbell in each hand at your sides.",
      "Lift your shoulders straight up toward your ears.",
      "Hold for a second at the top, then lower all the way.",
    ],
    tip: "Straight up and down; rolling your shoulders adds nothing.",
    demo: {
      poses: [front({ torsoLen: 0.95 }), front({ torsoLen: 1.07 })],
      props: [{ kind: "dumbbell", both: true }],
      mirror: true,
      tempo: 2,
    },
  },

  // ----- Arms -----
  {
    name: "Bicep Curl (Dumbbell)",
    muscles: ["Biceps"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand with a dumbbell in each hand, palms facing forward.",
      "Keep your elbows pinned at your sides.",
      "Curl the weights up toward your shoulders, squeezing at the top.",
      "Lower slowly until your arms are straight.",
    ],
    tip: "Your elbows stay put; if they drift forward, the shoulders are helping.",
    demo: curl([{ kind: "dumbbell" }]),
  },
  {
    name: "Bicep Curl (Barbell)",
    muscles: ["Biceps"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hold the bar with an underhand grip at shoulder width.",
      "Keep your elbows at your sides and your torso still.",
      "Curl the bar up to your upper chest.",
      "Lower slowly until your arms are straight.",
    ],
    tip: "No swinging; lower the bar slower than you lift it.",
    demo: curl([{ kind: "barbell" }]),
  },
  {
    name: "Hammer Curl (Dumbbell)",
    muscles: ["Biceps", "Brachialis", "Forearms"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand with a dumbbell in each hand, palms facing your body.",
      "Keep your elbows at your sides.",
      "Curl the weights up with your palms still facing in.",
      "Lower slowly until your arms are straight.",
    ],
    tip: "Keep your thumbs up the whole way; that's what makes it a hammer curl.",
    demo: curl([{ kind: "dumbbell" }]),
  },
  {
    name: "Zottman Curl (Dumbbell)",
    muscles: ["Biceps", "Forearms"],
    station: "bench",
    measure: "reps",
    steps: [
      "Stand with a dumbbell in each hand, palms facing forward.",
      "Curl them up as for a normal curl.",
      "At the top, turn your palms to face down.",
      "Lower slowly with palms down, then turn them back up at the bottom.",
    ],
    tip: "The slow palms-down lowering is the point; take three seconds.",
    demo: curl([{ kind: "dumbbell" }]),
  },
  {
    name: "Reverse Curl (Barbell)",
    muscles: ["Forearms", "Brachialis"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hold the bar with an overhand grip, palms facing down, at shoulder width.",
      "Keep your elbows at your sides.",
      "Curl the bar up to your upper chest, keeping your wrists straight.",
      "Lower slowly.",
    ],
    tip: "Go lighter than a normal curl; your forearms are the weak link here.",
    demo: curl([{ kind: "barbell" }]),
  },
  {
    name: "Preacher Curl (Dumbbell)",
    muscles: ["Biceps"],
    station: "bench",
    measure: "reps",
    steps: [
      "Set up behind a preacher pad (or an incline bench back) with the back of your upper arm flat on it.",
      "Hold the dumbbell with your arm almost straight.",
      "Curl the weight up until your forearm is near vertical.",
      "Lower slowly until your arm is almost straight. Finish all reps, then switch arms.",
    ],
    tip: "Don't let the weight drop at the bottom; that's where elbows get hurt.",
    demo: {
      poses: [seated({ torso: 18, upper: 140, fore: 150, anchor: seat(78) }), seated({ torso: 18, upper: 140, fore: 22, anchor: seat(78) })],
      props: [{ kind: "dumbbell" }],
      scenery: [{ kind: "bench", x1: 60, x2: 96, y: 111 }, { kind: "pad", x1: 104, y1: 66, x2: 126, y2: 92 }],
    },
  },
  {
    name: "Seated Incline Curl (Dumbbell)",
    muscles: ["Biceps (long head)"],
    station: "bench",
    measure: "reps",
    steps: [
      "Set the bench to about 45 to 60 degrees and sit back with a dumbbell in each hand.",
      "Let your arms hang straight down behind your body.",
      "Curl the weights up without letting your elbows move forward.",
      "Lower slowly to a full stretch.",
    ],
    tip: "The stretch at the bottom is the point; don't cut it short.",
    demo: {
      poses: [reclined({ upper: 180, fore: 180 }), reclined({ upper: 178, fore: 30 })],
      props: [{ kind: "dumbbell" }],
      scenery: [INCLINE],
    },
  },
  {
    name: "Behind body cable curls",
    muscles: ["Biceps (long head)"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set a handle on the low pulley and stand facing away from the stack, one step out.",
      "Let the cable pull your arm slightly behind your body.",
      "Curl the handle up while keeping your upper arm behind you.",
      "Lower slowly to the stretch. Finish all reps, then switch arms.",
    ],
    tip: "Keep the elbow back; that's what stretches the long head of the biceps.",
    demo: {
      poses: [stand({ torso: 8, upper: 198, fore: 200 }), stand({ torso: 8, upper: 196, fore: 40 })],
      props: [{ kind: "cable", x: 30, y: 132 }],
      scenery: [{ kind: "tower", x: 24 }],
    },
  },
  {
    name: "Seated Palms Up Wrist Curl (Dumbbell)",
    muscles: ["Forearms"],
    station: "bench",
    measure: "reps",
    steps: [
      "Sit on a bench and rest your forearms on your thighs, palms up, wrists just past your knees.",
      "Let the dumbbells roll down toward your fingertips.",
      "Curl your wrists up as high as they go.",
      "Lower slowly.",
    ],
    tip: "Only your wrists move; your forearms stay on your thighs.",
    demo: {
      poses: [seated({ torso: 50, upper: 215, fore: 92, palm: 160, anchor: seat(70) }), seated({ torso: 50, upper: 215, fore: 92, palm: 50, anchor: seat(70) })],
      props: [{ kind: "dumbbell" }],
      scenery: [{ kind: "bench", x1: 50, x2: 90, y: 111 }],
      tempo: 2,
    },
  },
  {
    name: "Triceps Extension (Cable)",
    muscles: ["Triceps"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set a bar or rope on the high pulley and stand close, elbows at your sides.",
      "Start with your forearms about level with the floor.",
      "Push down until your arms are straight, squeezing your triceps.",
      "Let your hands rise back to the start without your elbows moving.",
    ],
    tip: "Pin your elbows to your sides; only your forearms move.",
    demo: {
      poses: [stand({ torso: 8, upper: 172, fore: 62 }), stand({ torso: 8, upper: 174, fore: 178 })],
      props: [{ kind: "cable", x: 132, y: 12 }],
      scenery: [{ kind: "tower", x: 138 }],
      tempo: 2.2,
    },
  },
  {
    name: "Overhead Triceps Extension (Rope)",
    muscles: ["Triceps (long head)"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set a rope on the low pulley. Hold it behind your head and step forward so you're facing away from the stack.",
      "Stagger your feet and lean forward slightly, elbows pointing forward beside your head.",
      "Straighten your arms forward and up, splitting the rope at the end.",
      "Let your hands come back behind your head slowly.",
    ],
    tip: "Keep your elbows high and still; the stretch behind your head is what builds the long head.",
    demo: {
      poses: [
        stand({ torso: 26, thigh: 165, thigh2: 200, shin2: 190, upper: 12, fore: 200 }),
        stand({ torso: 26, thigh: 165, thigh2: 200, shin2: 190, upper: 30, fore: 34 }),
      ],
      props: [{ kind: "cable", x: 36, y: 128, rope: true }],
      scenery: [{ kind: "tower", x: 30 }],
    },
  },
  {
    name: "Single Arm Tricep Extension (Dumbbell)",
    muscles: ["Triceps (long head)"],
    station: "bench",
    measure: "reps",
    steps: [
      "Sit or stand tall and hold a dumbbell overhead with one arm straight.",
      "Keep your upper arm beside your head, pointing up.",
      "Bend your elbow to lower the dumbbell behind your head.",
      "Straighten your arm to lift it back up. Finish all reps, then switch arms.",
    ],
    tip: "Your elbow points at the ceiling the whole time.",
    demo: {
      poses: [seated({ upper: 4, fore: 4 }), seated({ upper: 6, fore: 196 })],
      props: [{ kind: "dumbbell" }],
      scenery: [{ kind: "bench", x1: 76, x2: 116, y: 111 }],
    },
  },
  {
    name: "Skullcrusher (Barbell)",
    muscles: ["Triceps"],
    station: "bench",
    measure: "reps",
    steps: [
      "Lie on a flat bench holding the bar over your chest with straight arms, hands about shoulder width.",
      "Tilt your arms back slightly toward your head.",
      "Bend your elbows to lower the bar toward your forehead.",
      "Straighten your arms to press it back up.",
    ],
    tip: "Keep your elbows pointing at the ceiling, not flaring out.",
    demo: {
      poses: [lying({ upper: -14, fore: -14 }), lying({ upper: -14, fore: -110 })],
      props: [{ kind: "barbell" }],
      scenery: [FLAT_BENCH],
    },
  },

  // ----- Core -----
  {
    name: "Cable Crunch",
    muscles: ["Abs"],
    station: "rack",
    measure: "reps",
    steps: [
      "Set a rope on the high pulley and kneel facing the stack.",
      "Hold the rope beside your head and lock your hips in place.",
      "Crunch down, bringing your elbows toward your thighs by rounding your spine.",
      "Uncurl slowly back to the start.",
    ],
    tip: "Your hips stay still; curl your ribs toward your hips instead of sitting back.",
    demo: {
      poses: [
        { torso: 18, thigh: 178, shin: 270, foot: 180, upper: 126, fore: -30, anchor: { joint: "knee", x: 96, y: 135 } },
        { torso: 100, thigh: 172, shin: 270, foot: 180, upper: 208, fore: 52, anchor: { joint: "knee", x: 96, y: 135 } },
      ],
      props: [{ kind: "cable", x: 156, y: 14, rope: true }],
      scenery: [{ kind: "tower", x: 162 }],
    },
  },
  {
    name: "Crunch",
    muscles: ["Abs"],
    station: "bench",
    measure: "reps",
    steps: [
      "Lie on your back with your knees bent and feet flat.",
      "Rest your fingertips beside your head.",
      "Curl your shoulders off the floor by squeezing your abs.",
      "Lower slowly.",
    ],
    tip: "Don't pull on your neck; your hands just rest there.",
    demo: {
      poses: [
        { torso: -90, thigh: 42, shin: 150, upper: 225, fore: 330, anchor: seat(104, 134) },
        { torso: -58, thigh: 42, shin: 150, upper: 257, fore: 2, anchor: seat(104, 134) },
      ],
      tempo: 2.2,
    },
  },
  {
    name: "Hanging Leg Raise",
    muscles: ["Abs", "Hip flexors"],
    station: "rack",
    measure: "reps",
    steps: [
      "Hang from the pull-up bar with straight arms.",
      "Brace so your body doesn't swing.",
      "Raise your knees (or straight legs when you're stronger) up toward your chest.",
      "Lower slowly to a dead hang.",
    ],
    tip: "Curl your pelvis up at the top; just lifting the legs mostly works the hip flexors.",
    demo: {
      poses: [hanging({ thigh: 178, shin: 196 }), hanging({ torso: -8, thigh: 72, shin: 170 })],
      scenery: [BAR()],
    },
  },
  {
    name: "Plank",
    muscles: ["Abs", "Core"],
    station: "bench",
    measure: "seconds",
    steps: [
      "Rest on your forearms with elbows under your shoulders.",
      "Step your feet back so your body is straight from head to heels.",
      "Squeeze your glutes and brace your stomach.",
      "Hold the position, breathing steadily.",
    ],
    tip: "Squeeze your glutes; most planks sag because the glutes switch off.",
    demo: {
      poses: [
        { torso: -82, thigh: 98, shin: 98, foot: 160, upper: 180, fore: -90, anchor: { joint: "toe", x: 162, y: 137 } },
        { torso: -80, thigh: 100, shin: 98, foot: 160, upper: 180, fore: -90, anchor: { joint: "toe", x: 162, y: 137 } },
      ],
      hold: true,
    },
  },
  {
    name: "Side Plank",
    muscles: ["Obliques", "Core"],
    station: "bench",
    measure: "seconds",
    steps: [
      "Lie on your side with your elbow under your shoulder and legs stacked.",
      "Lift your hips so your body is straight from head to feet.",
      "Hold, keeping your hips high and pushed forward.",
      "Switch sides and repeat.",
    ],
    tip: "Push the floor away with your elbow to keep your shoulder from sinking.",
    demo: {
      poses: [
        { torso: -76, thigh: 104, shin: 104, foot: 180, upper: 180, fore: -90, upper2: 0, fore2: 0, anchor: { joint: "ankle", x: 160, y: 136 } },
        { torso: -74, thigh: 106, shin: 104, foot: 180, upper: 180, fore: -90, upper2: 0, fore2: 0, anchor: { joint: "ankle", x: 160, y: 136 } },
      ],
      hold: true,
    },
  },
];

const BY_NAME = new Map(EXERCISES.map((e) => [e.name.toLowerCase(), e]));

/** The library entry for a name, ignoring case. */
export function findExercise(name: string): ExerciseInfo | undefined {
  return BY_NAME.get(name.trim().toLowerCase());
}

export const EXERCISE_NAMES = EXERCISES.map((e) => e.name);

/**
 * Every name the user can add: the library plus names already in their history
 * or routines (e.g. from an imported CSV), so nothing they've logged is lost.
 */
export function knownExerciseNames(extra: Iterable<string> = []): string[] {
  const out = new Map(EXERCISES.map((e) => [e.name.toLowerCase(), e.name]));
  for (const n of extra) {
    const k = n.trim().toLowerCase();
    if (k && !out.has(k)) out.set(k, n.trim());
  }
  return [...out.values()].sort((a, b) => a.localeCompare(b));
}

/** Lowercase words for searching, so "db lat raise" finds "Lateral Raise (Dumbbell)". */
const SYNONYMS: Record<string, string> = { db: "dumbbell", bb: "barbell", lat: "lateral", rdl: "romanian deadlift", ohp: "overhead press", tri: "triceps" };

export function searchExercises(names: string[], query: string): string[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (SYNONYMS[w] ?? w).split(" "));
  if (!words.length) return names;
  return names.filter((n) => {
    const info = findExercise(n);
    const hay = `${n} ${info?.muscles.join(" ") ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w) || (w === "lateral" && hay.includes("lat ")));
  });
}

/** A planned entry for an exercise added on the day, using the library's station and measure. */
export function adHocExercise(name: string, id: string): PlannedExercise {
  const info = findExercise(name);
  const seconds = info?.measure === "seconds";
  return {
    id,
    name,
    station: info?.station ?? "bench",
    sets: 3,
    repMin: seconds ? 30 : 8,
    repMax: seconds ? 60 : 12,
    measure: info?.measure ?? "reps",
  };
}
