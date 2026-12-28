"use client";

import { useEffect, useRef, useState } from "react";
import type { Demo } from "@/lib/demo";
import { drawDemo, type Ink, type Shape } from "@/lib/demo-draw";
import { VIEW } from "@/lib/demo";

const INK: Record<Ink, string> = {
  body: "var(--text)",
  far: "var(--text-3)",
  gear: "var(--accent)",
  kit: "var(--surface-3)",
  floor: "var(--border)",
};

function Shapes({ shapes }: { shapes: Shape[] }) {
  return (
    <>
      {shapes.map((s, i) => {
        if (s.t === "line")
          return <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={INK[s.c]} strokeWidth={s.w} strokeLinecap="round" />;
        if (s.t === "poly")
          return (
            <polyline
              key={i}
              points={s.pts.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke={INK[s.c]}
              strokeWidth={s.w}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        return s.fill ? (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={INK[s.c]} />
        ) : (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="none" stroke={INK[s.c]} strokeWidth={s.w ?? 2} />
        );
      })}
    </>
  );
}

/**
 * The animated demo for one exercise. It only animates while on screen, and
 * shows the two end positions side by side for people who prefer reduced motion.
 */
export function ExerciseDemo({ demo, label }: { demo: Demo; label: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [time, setTime] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(reduce.matches);
    const onChange = () => setStill(reduce.matches);
    reduce.addEventListener("change", onChange);
    return () => reduce.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (still || !ref.current) return;
    let frame = 0;
    let visible = true;
    const start = performance.now();
    const tick = (now: number) => {
      if (visible) setTime((now - start) / 1000);
      frame = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(ref.current);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
    };
  }, [still]);

  const box = `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`;
  if (still) {
    return (
      <div className="demo still" role="img" aria-label={`${label}: start and end positions`}>
        <svg viewBox={box} aria-hidden="true"><Shapes shapes={drawDemo(demo, "start")} /></svg>
        <svg viewBox={box} aria-hidden="true"><Shapes shapes={drawDemo(demo, "end")} /></svg>
      </div>
    );
  }
  return (
    <svg ref={ref} className="demo" viewBox={box} role="img" aria-label={`Animated demo of ${label}`}>
      <Shapes shapes={drawDemo(demo, time)} />
    </svg>
  );
}

/** A still thumbnail of the end position, cropped to the figure, for lists and exercise cards. */
export function ExerciseThumb({ demo }: { demo: Demo }) {
  const shapes = drawDemo(demo, "end").filter((s) => s.c !== "floor" && s.c !== "kit");
  const xs: number[] = [];
  const ys: number[] = [];
  for (const s of shapes) {
    if (s.t === "line") {
      xs.push(s.x1 - s.w / 2, s.x2 + s.w / 2, s.x1 + s.w / 2, s.x2 - s.w / 2);
      ys.push(s.y1 - s.w / 2, s.y2 + s.w / 2, s.y1 + s.w / 2, s.y2 - s.w / 2);
    } else if (s.t === "poly") {
      for (const [x, y] of s.pts) xs.push(x - s.w / 2, x + s.w / 2), ys.push(y - s.w / 2, y + s.w / 2);
    } else {
      xs.push(s.x - s.r, s.x + s.r);
      ys.push(s.y - s.r, s.y + s.r);
    }
  }
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0) + 12;
  const box = `${(x0 + x1 - size) / 2} ${(y0 + y1 - size) / 2} ${size} ${size}`;
  return (
    <svg className="thumb" viewBox={box} aria-hidden="true">
      <Shapes shapes={shapes} />
    </svg>
  );
}
