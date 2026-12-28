import { blend, GROUND, LIMB, phase, skeleton, VIEW, type Demo, type Scenery } from "./demo.ts";

// Turns a demo at a moment in time into plain shapes, so React and the
// screenshot script draw exactly the same picture.

export type Shape =
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; w: number; c: Ink }
  | { t: "poly"; pts: [number, number][]; w: number; c: Ink }
  | { t: "circle"; x: number; y: number; r: number; c: Ink; fill?: boolean; w?: number };

/** Colour roles; the component maps them to theme colours. */
export type Ink = "body" | "far" | "gear" | "kit" | "floor";

const r1 = (n: number) => Math.round(n * 10) / 10;

function scenery(s: Scenery): Shape[] {
  switch (s.kind) {
    case "bench": {
      const out: Shape[] = [
        { t: "line", x1: s.x1, y1: s.y, x2: s.x2, y2: s.y, w: 6, c: "kit" },
        { t: "line", x1: s.x1 + 6, y1: s.y, x2: s.x1 + 6, y2: GROUND, w: 3, c: "kit" },
        { t: "line", x1: s.x2 - 6, y1: s.y, x2: s.x2 - 6, y2: GROUND, w: 3, c: "kit" },
      ];
      if (s.back) out.push({ t: "line", x1: s.x1, y1: s.y, x2: s.back.x, y2: s.back.y, w: 6, c: "kit" });
      return out;
    }
    case "pad":
      return [{ t: "line", x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, w: 6, c: "kit" }];
    case "step":
      return [
        { t: "line", x1: s.x1, y1: s.y, x2: s.x2, y2: s.y, w: 5, c: "kit" },
        { t: "line", x1: (s.x1 + s.x2) / 2, y1: s.y, x2: (s.x1 + s.x2) / 2, y2: GROUND, w: 3, c: "kit" },
      ];
    case "bar":
      return [
        { t: "line", x1: s.x - 30, y1: s.y, x2: s.x + 30, y2: s.y, w: 3, c: "kit" },
        { t: "circle", x: s.x, y: s.y, r: 3.5, c: "kit", fill: true },
      ];
    case "tower":
      return [{ t: "line", x1: s.x, y1: 8, x2: s.x, y2: GROUND, w: 5, c: "kit" }];
  }
}

export function drawDemo(demo: Demo, seconds: number | "start" | "end"): Shape[] {
  const t = seconds === "start" ? 0 : seconds === "end" ? 1 : phase(seconds, demo.tempo);
  const pose = demo.hold
    ? blend(demo.poses[0], demo.poses[1], 0.5 - Math.cos(((typeof seconds === "number" ? seconds : 0) / 3) * Math.PI * 2) / 2)
    : blend(demo.poses[0], demo.poses[1], t);
  const k = skeleton(pose, demo.mirror);
  const farInk: Ink = demo.mirror ? "body" : "far";
  const shapes: Shape[] = [{ t: "line", x1: 6, y1: GROUND + 2, x2: VIEW.w - 6, y2: GROUND + 2, w: 2, c: "floor" }];
  for (const s of demo.scenery ?? []) shapes.push(...scenery(s));

  const props = demo.props ?? [];
  // Cables and far-side gear go behind the body.
  for (const p of props) {
    if (p.kind === "cable") {
      const h = p.far ? k.grip2 : k.grip;
      shapes.push({ t: "circle", x: p.x, y: p.y, r: 4, c: "kit", fill: true });
      shapes.push({ t: "line", x1: p.x, y1: p.y, x2: h[0], y2: h[1], w: 1.5, c: "gear" });
      if (p.rope) shapes.push({ t: "circle", x: h[0], y: h[1], r: 3.5, c: "gear", fill: true });
    }
    if (p.kind === "dumbbell" && (p.both || p.far)) dumbbell(shapes, k.grip2);
  }

  const seg = (a: [number, number], b: [number, number], w: number, c: Ink) =>
    shapes.push({ t: "line", x1: a[0], y1: a[1], x2: b[0], y2: b[1], w, c });
  const chain = (pts: [number, number][], w: number, c: Ink) => shapes.push({ t: "poly", pts, w, c });

  if (k.farLeg) chain([k.hip, k.knee2, k.ankle2, k.toe2], LIMB.leg, farInk);
  if (k.farArm) chain([k.shoulder, k.elbow2, k.hand2, k.grip2], LIMB.arm, farInk);
  chain([k.hip, k.knee, k.ankle, k.toe], LIMB.leg, "body");
  seg(k.hip, k.shoulder, LIMB.torso, "body");
  shapes.push({ t: "circle", x: k.head[0], y: k.head[1], r: 8.5, c: "body", fill: true });
  chain([k.shoulder, k.elbow, k.hand, k.grip], LIMB.arm, "body");

  for (const p of props) {
    if (p.kind === "barbell") {
      shapes.push({ t: "circle", x: k.hand[0], y: k.hand[1], r: 11, c: "gear", w: 3.5 });
      shapes.push({ t: "circle", x: k.hand[0], y: k.hand[1], r: 3, c: "gear", fill: true });
    }
    if (p.kind === "dumbbell" && !p.far) dumbbell(shapes, k.grip);
    if (p.kind === "goblet") shapes.push({ t: "circle", x: k.grip[0], y: k.grip[1], r: 6.5, c: "gear", fill: true });
    if (p.kind === "ankle") shapes.push({ t: "circle", x: k.ankle[0], y: k.ankle[1], r: 5.5, c: "gear", w: 3 });
  }

  return shapes.map(round);
}

function dumbbell(shapes: Shape[], h: [number, number]) {
  shapes.push({ t: "circle", x: h[0], y: h[1], r: 6, c: "gear", w: 3 });
}

function round(s: Shape): Shape {
  if (s.t === "line") return { ...s, x1: r1(s.x1), y1: r1(s.y1), x2: r1(s.x2), y2: r1(s.y2) };
  if (s.t === "circle") return { ...s, x: r1(s.x), y: r1(s.y) };
  return { ...s, pts: s.pts.map(([x, y]) => [r1(x), r1(y)] as [number, number]) };
}

/** Standalone SVG markup, for screenshots and tests. */
export function demoSvg(demo: Demo, seconds: number | "start" | "end", colors: Record<Ink, string>): string {
  const body = drawDemo(demo, seconds)
    .map((s) => {
      if (s.t === "line")
        return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${colors[s.c]}" stroke-width="${s.w}" stroke-linecap="round"/>`;
      if (s.t === "poly")
        return `<polyline points="${s.pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${colors[s.c]}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      return `<circle cx="${s.x}" cy="${s.y}" r="${s.r}" ${s.fill ? `fill="${colors[s.c]}"` : `fill="none" stroke="${colors[s.c]}" stroke-width="${s.w ?? 2}"`}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}">${body}</svg>`;
}
