"use client";

import { useState } from "react";
import type { Muscle } from "@/lib/types";
import type { Target, Volume } from "@/lib/insights";

export interface VolumeRow {
  muscle: Muscle;
  sets: number;
  target: Target;
}

const status = (r: VolumeRow) => (r.sets < r.target.min ? "below" : r.sets > r.target.max ? "above" : "on");
const STATUS_TEXT = { below: "Below", above: "Above", on: "On target" } as const;

export function volumeRows(volume: Volume, order: Muscle[], targetOf: (m: Muscle) => Target): VolumeRow[] {
  return order.map((m) => ({ muscle: m, sets: volume[m], target: targetOf(m) }));
}

/**
 * Hard sets per muscle as horizontal bars, each over its own shaded target band.
 * The status is written out next to the number, so it never relies on colour alone.
 */
export function VolumeChart({ rows, highlight }: { rows: VolumeRow[]; highlight?: Muscle }) {
  const [hover, setHover] = useState<Muscle | null>(null);
  const max = Math.max(24, ...rows.map((r) => Math.max(r.sets, r.target.max))) * 1.05;
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <div className="vol" role="img" aria-label="Hard sets per muscle this week, against each muscle's target range">
      {rows.map((r) => {
        const s = status(r);
        const on = hover === r.muscle || highlight === r.muscle;
        return (
          <div
            key={r.muscle}
            className={`vol-row${on ? " hl" : ""}`}
            onPointerEnter={() => setHover(r.muscle)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="vol-label">
              {r.muscle}
              {r.target.priority && <span className="pri" title="Priority muscle">★</span>}
            </span>
            <span className="vol-track">
              <span className="vol-band" style={{ left: pct(r.target.min), width: pct(r.target.max - r.target.min) }} />
              {r.sets > 0 && <span className={`vol-bar ${s}`} style={{ width: pct(r.sets) }} />}
              {on && (
                <span className="vol-tip">
                  <strong>{r.sets} hard sets</strong> · target {r.target.min}–{r.target.max} ({r.target.tier})
                </span>
              )}
            </span>
            <span className={`vol-num ${s}`}>
              {r.sets}
              <span className="vol-status">{STATUS_TEXT[s]}</span>
            </span>
          </div>
        );
      })}
      <div className="vol-legend muted small">
        <span><span className="key band" /> target range</span>
        <span><span className="key bar" /> hard sets (RPE 7+, no warm-ups)</span>
        <span>★ priority</span>
      </div>
    </div>
  );
}

export function VolumeTable({ rows }: { rows: VolumeRow[] }) {
  return (
    <table className="data">
      <thead>
        <tr>
          <th>Muscle</th>
          <th>Sets</th>
          <th>Target</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.muscle}>
            <td>
              {r.muscle}
              {r.target.priority ? " ★" : ""}
            </td>
            <td>{r.sets}</td>
            <td>
              {r.target.min}–{r.target.max}
            </td>
            <td>{STATUS_TEXT[status(r)]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
