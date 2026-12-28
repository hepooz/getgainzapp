"use client";

import { useEffect, useRef, useState } from "react";
import { niceTicks } from "@/lib/chart-ticks";

export interface Point {
  date: string;
  value: number;
  detail?: string;
}

const H = 220;
const PAD = { top: 16, right: 16, bottom: 28, left: 44 };

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export interface Band {
  from: string;
  to: string;
  label: string;
}

/**
 * One series over time, with a crosshair tooltip. Pair it with a table view.
 * `bests` marks points that set a new best; `band` shades a stretch such as a plateau.
 */
export function LineChart({
  points,
  unit,
  label,
  bests = [],
  band,
}: {
  points: Point[];
  unit: string;
  label: string;
  bests?: number[];
  band?: Band;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length === 0) return <p className="muted">No sets logged for this exercise yet.</p>;

  const times = points.map((p) => new Date(p.date).getTime());
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const iw = width - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (t1 === t0 ? iw / 2 : ((t - t0) / (t1 - t0)) * iw);
  const y = (v: number) => PAD.top + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
  const xs = times.map(x);
  const path = points.map((p, i) => `${i ? "L" : "M"}${xs[i].toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const xTickIdx = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = (e.target as SVGRectElement).ownerSVGElement!.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    xs.forEach((xx, i) => {
      if (Math.abs(xx - px) < Math.abs(xs[best] - px)) best = i;
    });
    setHover(best);
  }

  const hp = hover !== null ? points[hover] : null;
  const isBest = new Set(bests);
  const bx0 = band ? x(new Date(band.from).getTime()) : 0;
  const bx1 = band ? x(new Date(band.to).getTime()) : 0;

  return (
    <div ref={wrap} style={{ position: "relative" }}>
      <svg width={width} height={H} role="img" aria-label={`${label} over time`} style={{ display: "block" }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-2)">
              {t}
            </text>
          </g>
        ))}
        {xTickIdx.map((i) => (
          <text
            key={i}
            x={xs[i]}
            y={H - 8}
            fontSize={11}
            fill="var(--text-2)"
            textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
          >
            {fmtDate(points[i].date)}
          </text>
        ))}
        {band && (
          <g>
            <rect x={bx0} y={PAD.top} width={Math.max(2, bx1 - bx0)} height={ih} fill="var(--text-3)" opacity={0.16} />
            <text x={(bx0 + bx1) / 2} y={PAD.top + 12} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--text-2)">
              {band.label}
            </text>
          </g>
        )}
        <defs>
          <linearGradient id="lc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        {points.length > 1 && (
          <path d={`${path}L${xs.at(-1)!.toFixed(1)},${PAD.top + ih}L${xs[0].toFixed(1)},${PAD.top + ih}Z`} fill="url(#lc-fill)" />
        )}
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {points.length <= 40 &&
          points.map((p, i) =>
            isBest.has(i) ? null : (
              <circle key={i} cx={xs[i]} cy={y(p.value)} r={3} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
            ),
          )}
        {points.map((p, i) =>
          isBest.has(i) ? (
            <g key={`b${i}`} aria-hidden="true">
              <circle cx={xs[i]} cy={y(p.value)} r={6} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.5} />
              <circle cx={xs[i]} cy={y(p.value)} r={2.5} fill="var(--accent)" />
            </g>
          ) : null,
        )}
        {hp && hover !== null && (
          <g pointerEvents="none">
            <line x1={xs[hover]} x2={xs[hover]} y1={PAD.top} y2={PAD.top + ih} stroke="var(--text-2)" strokeWidth={1} />
            <circle cx={xs[hover]} cy={y(hp.value)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={iw}
          height={ih}
          fill="transparent"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hp && hover !== null && (
        <div
          className="card"
          style={{
            position: "absolute",
            top: 0,
            left: Math.min(Math.max(xs[hover] - 80, 0), width - 160),
            width: 160,
            padding: "6px 10px",
            pointerEvents: "none",
            fontSize: ".85rem",
          }}
        >
          <strong>
            {hp.value} {unit}
          </strong>
          <div className="muted small">{fmtDate(hp.date)}</div>
          {hp.detail && <div className="muted small">{hp.detail}</div>}
          {isBest.has(hover) && <div className="small" style={{ color: "var(--accent)", fontWeight: 700 }}>New best</div>}
        </div>
      )}
    </div>
  );
}
