"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { actions, useAppData } from "@/lib/store";
import { Icon } from "@/components/Icon";
import { AccountButton } from "@/components/AccountButton";
import { shortName } from "@/components/RoutineBlocks";
import { Welcome } from "@/components/Welcome";
import { InsightsCard } from "@/components/InsightsCard";
import { PriorityPicker, priorityHint } from "@/components/PriorityPicker";
import { insightFlags } from "@/lib/insights";
import type { AppData, Muscle, Routine } from "@/lib/types";

/** First run of the smart layer: which muscles to grow. Shown once; skipping is fine. */
function FirstRunPriorities() {
  const [picked, setPicked] = useState<Muscle[]>([]);
  return (
    <div className="card stack first-run">
      <div>
        <span className="eyebrow">Training goals</span>
        <h2 style={{ margin: "4px 0 2px" }}>Which muscles do you most want to grow?</h2>
        <p className="muted small">
          Weekly set targets follow from this. Picking 3–4 works well. You can change it any time in Goals, or ask the coach.
        </p>
      </div>
      <PriorityPicker value={picked} onChange={setPicked} />
      <p className="muted small">{priorityHint(picked.length)}</p>
      <div className="row">
        <button className="primary grow" onClick={() => actions.setPriorities(picked)}>
          {picked.length ? "Save" : "No priorities"}
        </button>
        <button className="ghost" onClick={() => actions.setPriorities([])}>
          Skip
        </button>
      </div>
    </div>
  );
}

function startOfWeek(d = new Date()): Date {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); // Monday
  return s;
}

/** The routine after the one trained most recently, in list order. */
function upNext(data: AppData): Routine | undefined {
  const done = data.workouts
    .filter((w) => w.finishedAt && w.routineId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const i = done ? data.routines.findIndex((r) => r.id === done.routineId) : -1;
  return data.routines[(i + 1) % Math.max(data.routines.length, 1)];
}

export default function Home() {
  const data = useAppData();
  const router = useRouter();
  if (!data) return null;
  if (!data.settings.welcomeSeen) return <Welcome onStart={() => actions.updateSettings({ welcomeSeen: true })} />;
  const active = data.workouts.find((w) => w.id === data.activeWorkoutId);
  const finished = data.workouts.filter((w) => w.finishedAt || w.source === "import");
  const week = startOfWeek().toISOString();
  const thisWeek = finished.filter((w) => w.startedAt >= week);
  const weekSets = thisWeek.reduce((n, w) => n + w.sets.length, 0);
  const weekVolume = thisWeek.reduce((n, w) => n + w.sets.reduce((m, s) => m + s.weightKg * (s.reps ?? 0), 0), 0);
  const next = upNext(data);
  const { flags } = insightFlags(data.workouts, data.settings);
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="stack">
      <div className="row between" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="eyebrow">{today}</div>
          <h1>Let&apos;s train</h1>
        </div>
        <div className="row">
          <AccountButton />
          <Link href="/settings" className="button icon ghost" aria-label="Training goals and settings">
            <Icon name="sliders" />
          </Link>
        </div>
      </div>

      {!data.settings.prioritiesAsked && <FirstRunPriorities />}

      <div className="eyebrow" style={{ marginTop: 18 }}>This week</div>
      <div className="stats" style={{ marginTop: 8 }}>
        <div className="stat">
          <b>{thisWeek.length}</b>
          <span>workouts</span>
        </div>
        <div className="stat">
          <b>{weekSets}</b>
          <span>sets</span>
        </div>
        <div className="stat">
          <b>{weekVolume >= 1000 ? `${(weekVolume / 1000).toFixed(1)}t` : `${Math.round(weekVolume)}`}</b>
          <span>{weekVolume >= 1000 ? "lifted" : "kg lifted"}</span>
        </div>
      </div>

      {active ? (
        <div className="card hero">
          <div className="row" style={{ gap: 8 }}>
            <span className="pulse" style={{ background: "#fff" }} />
            <span className="eyebrow">In progress</span>
          </div>
          <h2>{active.name}</h2>
          <p className="small">{active.sets.length} sets logged so far</p>
          <Link className="button block" style={{ marginTop: 14 }} href={`/workout/${active.id}`}>
            <Icon name="play" size={18} /> Resume workout
          </Link>
        </div>
      ) : (
        next && next.exercises.length > 0 && (
          <div className="card hero">
            <span className="eyebrow">Up next</span>
            <h2>{next.name}</h2>
            <p className="small">
              {next.subtitle ? `${next.subtitle} · ` : ""}
              {next.exercises.length} exercises · {next.exercises.reduce((n, e) => n + e.sets, 0)} sets
            </p>
            <button
              className="button block"
              style={{ marginTop: 14 }}
              onClick={() => router.push(`/workout/${actions.startWorkout(next)}`)}
            >
              <Icon name="play" size={18} /> Start workout
            </button>
          </div>
        )
      )}

      {data.workouts.length > 0 && <InsightsCard flags={flags.slice(0, 3)} total={flags.length} />}

      <h2>Routines</h2>
      {data.routines.length === 0 && (
        <p className="muted small">No routines yet. Build one yourself from the exercise list, or ask the coach to plan one around your goals.</p>
      )}
      {data.routines.map((r) => {
        const sets = r.exercises.reduce((n, e) => n + e.sets, 0);
        const shown = r.exercises.slice(0, 4);
        return (
          <Link className="card link" key={r.id} href={`/routines/${r.id}`}>
            <div className="row between">
              <h3>{r.name}</h3>
              <span className="row" style={{ gap: 6, color: "var(--text-3)" }}>
                {r.origin === "coach" && <span className="pill accent">Coach</span>}
                {r.origin === "custom" && <span className="pill">Yours</span>}
                <Icon name="chevron" size={18} />
              </span>
            </div>
            <p className="muted small">
              {r.subtitle ? `${r.subtitle} · ` : ""}
              {r.exercises.length} exercises · {sets} sets
            </p>
            <div className="chips">
              {shown.map((e) => (
                <span className="pill" key={e.id}>{shortName(e.name)}</span>
              ))}
              {r.exercises.length > shown.length && <span className="pill">+{r.exercises.length - shown.length}</span>}
            </div>
          </Link>
        );
      })}

      <Link className="card link" href="/routines/new" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div className="ex-avatar"><Icon name="plus" size={20} /></div>
        <div className="grow">
          <h3>Build your own routine</h3>
          <div className="muted small">Pick exercises from the list and set your sets and reps</div>
        </div>
        <Icon name="chevron" size={18} />
      </Link>
      <Link className="card link" href="/coach" style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 10 }}>
        <div className="ex-avatar"><Icon name="spark" size={20} /></div>
        <div className="grow">
          <h3>Build with the coach</h3>
          <div className="muted small">Ask the coach to plan around your goals</div>
        </div>
        <Icon name="chevron" size={18} />
      </Link>
    </div>
  );
}
