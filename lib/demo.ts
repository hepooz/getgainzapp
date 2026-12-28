// A tiny side-view figure rig for the exercise demos. Every demo is drawn by the
// app itself (no third-party images), so there is nothing to license and every
// exercise in the library gets one.
//
// Angles are in degrees, measured clockwise from straight up: 0 points up,
// 90 points forward (right), 180 points down, -90 (or 270) points backward.
// All angles are absolute (world) angles, not relative to the parent limb.

export interface Pose {
  torso: number;
  head?: number;
  thigh: number;
  shin: number;
  foot?: number;
  upper: number;
  fore: number;
  /** Far-side limbs, when they differ from the near side (split squat, single arm work). */
  thigh2?: number;
  shin2?: number;
  foot2?: number;
  upper2?: number;
  fore2?: number;
  /** Hand angle, for wrist work. Leave out to draw no hand. */
  palm?: number;
  /** Shortens the torso, to fake a forward lean seen from the front. Default 1. */
  torsoLen?: number;
  /** Which joint stays put, and where it sits (the floor is at y=140). */
  anchor: Anchor;
}

export type Joint = "hip" | "shoulder" | "hand" | "ankle" | "toe" | "knee" | "ankle2" | "toe2" | "hand2" | "elbow" | "knee2";
export interface Anchor {
  joint: Joint;
  x: number;
  y: number;
}

export type Prop =
  /** A barbell seen end-on: a plate held in the hands. */
  | { kind: "barbell" }
  /** A dumbbell in the near hand (and far hand if `both`). */
  | { kind: "dumbbell"; both?: boolean; far?: boolean }
  /** A cable from a fixed pulley to the hand; `rope` draws a rope handle. */
  | { kind: "cable"; x: number; y: number; rope?: boolean; far?: boolean }
  /** A weight held against the chest, e.g. a goblet squat. */
  | { kind: "goblet" }
  /** A pad or weight at the ankles, e.g. a leg curl. */
  | { kind: "ankle" };

/** Fixed scenery, drawn behind the figure. */
export type Scenery =
  | { kind: "bench"; x1: number; x2: number; y: number; back?: { x: number; y: number } }
  | { kind: "bar"; x: number; y: number }
  | { kind: "tower"; x: number }
  | { kind: "pad"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "step"; x1: number; x2: number; y: number };

export interface Demo {
  /** Start and end positions; the figure moves between them and back. */
  poses: [Pose, Pose];
  props?: Prop[];
  scenery?: Scenery[];
  /** Seconds for one full rep (there and back). Default 2.6. */
  tempo?: number;
  /** Front view: the far-side limbs mirror the near side (lateral raises). */
  mirror?: boolean;
  /** Holds like the plank barely move, so they breathe instead. */
  hold?: boolean;
}

export const GROUND = 140;
/** The SVG viewBox. Standing figures reach above y=0, so it starts higher. */
export const VIEW = { x: 0, y: -24, w: 200, h: 170 };

const LEN = { torso: 44, neck: 7, head: 8.5, upper: 25, fore: 23, thigh: 37, shin: 35, foot: 11, palm: 7 };

type Pt = [number, number];

function dir(deg: number, len: number): Pt {
  const r = (deg * Math.PI) / 180;
  return [Math.sin(r) * len, -Math.cos(r) * len];
}
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];

export interface Skeleton {
  hip: Pt;
  shoulder: Pt;
  head: Pt;
  elbow: Pt;
  hand: Pt;
  knee: Pt;
  ankle: Pt;
  toe: Pt;
  elbow2: Pt;
  hand2: Pt;
  knee2: Pt;
  ankle2: Pt;
  toe2: Pt;
  /** Where the weight sits: the end of the palm if drawn, else the hand. */
  grip: Pt;
  grip2: Pt;
  /** True when the far limbs differ from the near ones and should be drawn. */
  farArm: boolean;
  farLeg: boolean;
}

/** Forward kinematics: joint positions for a pose, shifted so the anchor joint sits where asked. */
export function skeleton(p: Pose, mirror = false): Skeleton {
  const hip: Pt = [0, 0];
  const shoulder = add(hip, dir(p.torso, LEN.torso * (p.torsoLen ?? 1)));
  const m = (near: number, far: number | undefined) => far ?? (mirror ? -near : near);
  const head = add(shoulder, dir(p.head ?? p.torso, LEN.neck + LEN.head));
  const limbsArm = (u: number, f: number) => {
    const elbow = add(shoulder, dir(u, LEN.upper));
    return [elbow, add(elbow, dir(f, LEN.fore))] as const;
  };
  const limbsLeg = (t: number, s: number, f: number) => {
    const knee = add(hip, dir(t, LEN.thigh));
    const ankle = add(knee, dir(s, LEN.shin));
    return [knee, ankle, add(ankle, dir(f, LEN.foot))] as const;
  };
  const [elbow, hand] = limbsArm(p.upper, p.fore);
  const [elbow2, hand2] = limbsArm(m(p.upper, p.upper2), m(p.fore, p.fore2));
  const [knee, ankle, toe] = limbsLeg(p.thigh, p.shin, p.foot ?? 90);
  const [knee2, ankle2, toe2] = limbsLeg(m(p.thigh, p.thigh2), m(p.shin, p.shin2), m(p.foot ?? 90, p.foot2));
  const grip = p.palm === undefined ? hand : add(hand, dir(p.palm, LEN.palm));
  const grip2 = p.palm === undefined ? hand2 : add(hand2, dir(mirror ? -p.palm : p.palm, LEN.palm));
  const s: Skeleton = {
    hip, shoulder, head, elbow, hand, knee, ankle, toe, elbow2, hand2, knee2, ankle2, toe2, grip, grip2,
    farArm: mirror || p.upper2 !== undefined || p.fore2 !== undefined,
    farLeg: mirror || p.thigh2 !== undefined || p.shin2 !== undefined || p.foot2 !== undefined,
  };
  const a = s[p.anchor.joint];
  const dx = p.anchor.x - a[0];
  const dy = p.anchor.y - a[1];
  for (const k of Object.keys(s) as (keyof Skeleton)[]) {
    const v = s[k];
    if (Array.isArray(v)) (s as unknown as Record<string, Pt>)[k] = [v[0] + dx, v[1] + dy];
  }
  return s;
}

/** Shortest-path angle interpolation. */
function lerpAngle(a: number, b: number, t: number): number {
  let d = ((b - a) % 360 + 540) % 360 - 180;
  return a + d * t;
}

const ANGLES = ["torso", "head", "thigh", "shin", "foot", "upper", "fore", "thigh2", "shin2", "foot2", "upper2", "fore2", "palm"] as const;

/** Blends two poses. Both must share an anchor joint. */
export function blend(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = {
    ...a,
    anchor: { joint: a.anchor.joint, x: a.anchor.x + (b.anchor.x - a.anchor.x) * t, y: a.anchor.y + (b.anchor.y - a.anchor.y) * t },
  };
  for (const k of ANGLES) {
    const va = a[k] ?? (k === "head" ? a.torso : undefined);
    const vb = b[k] ?? (k === "head" ? b.torso : undefined);
    if (va === undefined && vb === undefined) continue;
    const fa = va ?? fallback(a, k);
    const fb = vb ?? fallback(b, k);
    out[k] = lerpAngle(fa, fb, t);
  }
  if (a.torsoLen !== undefined || b.torsoLen !== undefined) out.torsoLen = (a.torsoLen ?? 1) + ((b.torsoLen ?? 1) - (a.torsoLen ?? 1)) * t;
  return out;
}

function fallback(p: Pose, k: (typeof ANGLES)[number]): number {
  if (k.endsWith("2")) return (p[k.slice(0, -1) as keyof Pose] as number | undefined) ?? 90;
  return k === "foot" ? 90 : 0;
}

/**
 * Where in the rep cycle we are, 0..1 (start..end position), for a time in seconds.
 * Pauses briefly at each end and eases in between, like a controlled rep.
 */
export function phase(seconds: number, tempo = 2.6): number {
  const t = (seconds % tempo) / tempo;
  const hold = 0.12;
  const move = 0.5 - hold;
  let x: number;
  if (t < hold) x = 0;
  else if (t < 0.5) x = (t - hold) / move;
  else if (t < 0.5 + hold) x = 1;
  else x = 1 - (t - 0.5 - hold) / move;
  return 0.5 - Math.cos(Math.PI * x) / 2;
}

export const LIMB = { torso: 9, arm: 6, leg: 7.5 };
export { LEN as SEGMENT_LENGTHS };
