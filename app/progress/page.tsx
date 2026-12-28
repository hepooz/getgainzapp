"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { actions, useAppData } from "@/lib/store";
import { parseWorkoutCsv, toWorkoutCsv } from "@/lib/workout-csv";
import { exerciseNames, formatSet, progressFor, type ProgressMetric } from "@/lib/progress";
import { LineChart } from "@/components/LineChart";
import { VolumeChart, VolumeTable, volumeRows } from "@/components/VolumeChart";
import { Icon } from "@/components/Icon";
import { musclesInOrder, sessionsOf, targetsFor, trendOf, weekStart, weeklyVolume } from "@/lib/insights";
import type { Muscle } from "@/lib/types";

const METRIC: Record<ProgressMetric, { label: string; unit: string }> = {
  e1rm: { label: "Estimated 1-rep max", unit: "kg" },
  reps: { label: "Best set, reps", unit: "reps" },
  seconds: { label: "Best set, seconds", unit: "s" },
};

export default function ProgressPage() {
  const data = useAppData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [picked, setPicked] = useState<string>("");
  const [showTable, setShowTable] = useState(false);
  const [showVolTable, setShowVolTable] = useState(false);
  const [lastWeek, setLastWeek] = useState(false);
  const [muscle, setMuscle] = useState<Muscle | undefined>();
  const workouts = data?.workouts ?? [];
  const names = useMemo(() => exerciseNames(workouts), [workouts]);
  const exercise = picked || names[0] || "";
  const { metric, points } = useMemo(() => progressFor(workouts, exercise), [workouts, exercise]);
  const trend = useMemo(() => trendOf(sessionsOf(workouts, exercise).sessions), [workouts, exercise]);

  // Insights link here with ?exercise= or ?muscle=.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const ex = q.get("exercise");
    if (ex) setPicked(ex);
    const m = q.get("muscle");
    if (m) setMuscle(m as Muscle);
    if (location.hash === "#volume") document.getElementById("volume")?.scrollIntoView();
  }, []);

  if (!data) return null;
  const settings = data.settings;
  const week = weekStart(new Date());
  if (lastWeek) week.setDate(week.getDate() - 7);
  const rows = volumeRows(weeklyVolume(workouts, week, settings), musclesInOrder(settings), (m) => targetsFor(m, settings));
  const finished = workouts.filter((w) => w.finishedAt || w.source === "import");
  const recent = [...finished].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5);

  async function onImport(file: File) {
    try {
      const parsed = parseWorkoutCsv(await file.text());
      const added = actions.importWorkouts(parsed);
      setMessage({ text: `Imported ${added} new workout${added === 1 ? "" : "s"} (${parsed.length - added} already here).` });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "Couldn't read that file.", error: true });
    }
  }

  function onExport() {
    const blob = new Blob([toWorkoutCsv(finished)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `get-gainz-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const first = points[0];
  const last = points.at(-1);
  const change = first && last && first.value > 0 ? Math.round(((last.value - first.value) / first.value) * 100) : null;

  return (
    <div className="stack">
      <h1>Progress</h1>
      <div className="stats">
        <div className="stat">
          <b>{finished.length}</b>
          <span>workouts</span>
        </div>
        <div className="stat">
          <b>{finished.reduce((n, w) => n + w.sets.length, 0)}</b>
          <span>sets logged</span>
        </div>
        <div className="stat">
          <b>{names.length}</b>
          <span>exercises</span>
        </div>
      </div>

      <div className="row">
        <button className="small grow" onClick={() => fileRef.current?.click()}>Import CSV</button>
        <button className="small grow" onClick={onExport} disabled={!finished.length}>Export CSV</button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImport(f);
            e.target.value = "";
          }}
        />
      </div>
      {message && <p className={message.error ? "error" : "muted"}>{message.text}</p>}

      {names.length > 0 && (
        <div className="card stack">
          <select value={exercise} onChange={(e) => setPicked(e.target.value)} aria-label="Exercise">
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <div className="row between" style={{ alignItems: "flex-end" }}>
            <div>
              <div className="eyebrow">{METRIC[metric].label}</div>
              {last && (
                <div style={{ fontSize: "1.8rem", fontWeight: 800, letterSpacing: "-0.02em" }} className="num">
                  {last.value} <span className="muted">{METRIC[metric].unit}</span>
                </div>
              )}
            </div>
            {change !== null && points.length > 1 && (
              <span className={`pill ${change >= 0 ? "good" : ""}`}>
                {change >= 0 ? "+" : ""}
                {change}% since {new Date(first!.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </span>
            )}
          </div>
          <LineChart
            label={`${exercise} ${METRIC[metric].label}`}
            unit={METRIC[metric].unit}
            points={points.map((p) => ({ date: p.date, value: p.value, detail: `Best set ${formatSet(p.bestSet)}` }))}
            bests={trend?.bests}
            band={
              trend && trend.status !== "progressing"
                ? { from: trend.since!, to: trend.until!, label: trend.status === "regression" ? "Regression" : "Plateau" }
                : undefined
            }
          />
          {trend && trend.status !== "progressing" && (
            <p className="muted small">
              No new best in {trend.sessionsSinceBest} sessions
              {trend.status === "regression" ? `, and the latest is ${Math.round((1 - trend.latest / trend.best) * 100)}% under it` : ""}.
              Rings mark new bests.
            </p>
          )}
          <button className="ghost small" onClick={() => setShowTable(!showTable)}>
            {showTable ? "Hide table" : "Show as table"}
          </button>
          {showTable && (
            <table className="data">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Best set</th>
                  <th>{METRIC[metric].unit}</th>
                </tr>
              </thead>
              <tbody>
                {[...points].reverse().map((p) => (
                  <tr key={p.date}>
                    <td>{new Date(p.date).toLocaleDateString()}</td>
                    <td>{formatSet(p.bestSet)}</td>
                    <td>{p.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="row between" id="volume" style={{ marginTop: 10 }}>
        <h2 style={{ margin: 0 }}>Weekly sets per muscle</h2>
        <Link href="/settings" className="button small ghost" aria-label="Training goals">
          <Icon name="sliders" size={18} /> Goals
        </Link>
      </div>
      <div className="card stack">
        <div className="segmented" role="group" aria-label="Week">
          <button aria-pressed={!lastWeek} onClick={() => setLastWeek(false)}>This week</button>
          <button aria-pressed={lastWeek} onClick={() => setLastWeek(true)}>Last week</button>
        </div>
        <VolumeChart rows={rows} highlight={muscle} />
        <button className="ghost small" onClick={() => setShowVolTable(!showVolTable)}>
          {showVolTable ? "Hide table" : "Show as table"}
        </button>
        {showVolTable && <VolumeTable rows={rows} />}
      </div>

      {recent.length > 0 && (
        <>
          <h2>Recent workouts</h2>
          <div className="card">
            {recent.map((w) => {
              const d = new Date(w.startedAt);
              return (
                <div className="list-row" key={w.id}>
                  <div className="ex-avatar" style={{ flexDirection: "column", lineHeight: 1, gap: 2 }}>
                    <span style={{ fontSize: ".6rem", fontWeight: 700 }}>{d.toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</span>
                    <span>{d.getDate()}</span>
                  </div>
                  <div className="grow">
                    <h3>{w.name}</h3>
                    <div className="muted small">
                      {w.sets.length} sets · {new Set(w.sets.map((s) => s.exercise)).size} exercises
                      {w.source === "import" ? " · imported" : ""}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {names.length === 0 && (
        <p className="muted">
          Nothing logged yet. Import a workout CSV to see your history, or start a workout from Routines.
        </p>
      )}
    </div>
  );
}
