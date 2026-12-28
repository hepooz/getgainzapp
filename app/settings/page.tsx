"use client";

import Link from "next/link";
import { actions, useAppData } from "@/lib/store";
import { Icon } from "@/components/Icon";
import { PriorityPicker, priorityHint } from "@/components/PriorityPicker";
import { TIERS, targetsFor, unmappedExercises } from "@/lib/insights";
import { guessEquipment } from "@/lib/muscles";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { MUSCLES, type Muscle, type Range, type Settings } from "@/lib/types";

const JUMP_LABELS: Record<keyof Settings["weightJumps"], string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbell",
  cable: "Cable",
  machine: "Machine",
};

function NumberField({
  label,
  value,
  step,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  min: number;
  max?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="field">
      <span className="muted small">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        defaultValue={value}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v >= min && (max === undefined || v <= max)) onChange(v);
          else e.target.value = String(value);
        }}
      />
    </label>
  );
}

function RangeRow({ muscle, settings }: { muscle: Muscle; settings: Settings }) {
  const custom = settings.customRanges[muscle];
  const t = targetsFor(muscle, settings);
  const setRange = (r: Range | undefined) => {
    const next = { ...settings.customRanges };
    if (r) next[muscle] = r;
    else delete next[muscle];
    actions.updateSettings({ customRanges: next });
  };
  return (
    <div className="range-row">
      <span className="grow">
        {muscle}
        <span className="muted small">{custom ? "custom" : t.tier}</span>
      </span>
      <input
        key={`${muscle}-min-${t.min}`}
        type="number"
        inputMode="numeric"
        min={0}
        aria-label={`${muscle} minimum sets`}
        defaultValue={t.min}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v >= 0 && v !== t.min) setRange({ min: v, max: Math.max(v, t.max) });
        }}
      />
      <span className="muted">–</span>
      <input
        key={`${muscle}-max-${t.max}`}
        type="number"
        inputMode="numeric"
        min={0}
        aria-label={`${muscle} maximum sets`}
        defaultValue={t.max}
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v >= 0 && v !== t.max) setRange({ min: Math.min(v, t.min), max: v });
        }}
      />
      {custom ? (
        <button className="ghost small" onClick={() => setRange(undefined)} aria-label={`Reset ${muscle} to its tier`}>
          Reset
        </button>
      ) : (
        <span style={{ width: 58 }} />
      )}
    </div>
  );
}

export default function SettingsPage() {
  const data = useAppData();
  if (!data) return null;
  const s = data.settings;
  const unmapped = unmappedExercises(data.workouts, s);

  return (
    <div className="stack">
      <Link href="/" className="back">
        <Icon name="back" size={18} /> Train
      </Link>
      <h1>Training goals</h1>
      <Link href="/welcome" className="muted small">
        New here? See how Get Gainz works
      </Link>

      <section className="card stack">
        <div>
          <h3>Priority muscles</h3>
          <p className="muted small">
            The muscles you most want to grow. Flags and the weekly chart update straight away; past workouts aren&apos;t
            changed.
          </p>
        </div>
        <PriorityPicker value={s.priorityMuscles} onChange={(m) => actions.setPriorities(m)} />
        <p className="muted small">{priorityHint(s.priorityMuscles.length)}</p>
      </section>

      <section className="card stack">
        <div>
          <h3>Weekly hard sets</h3>
          <p className="muted small">
            Priority {TIERS.priority.min}–{TIERS.priority.max}, standard {TIERS.standard.min}–{TIERS.standard.max},
            maintenance {TIERS.maintenance.min}–{TIERS.maintenance.max}. Change a number to set your own range for that
            muscle.
          </p>
        </div>
        {[...s.priorityMuscles, ...MUSCLES.filter((m) => !s.priorityMuscles.includes(m))].map((m) => (
          <RangeRow key={m} muscle={m} settings={s} />
        ))}
      </section>

      <section className="card stack">
        <div>
          <h3>Target RPE</h3>
          <p className="muted small">
            The hardest a working set should feel. Used when a routine exercise doesn&apos;t set its own.
          </p>
        </div>
        <div className="row">
          <NumberField
            label="Compound lifts"
            value={s.targetRpe.compound}
            step={0.5}
            min={5}
            max={10}
            onChange={(v) => actions.updateSettings({ targetRpe: { ...s.targetRpe, compound: v } })}
          />
          <NumberField
            label="Isolation lifts"
            value={s.targetRpe.isolation}
            step={0.5}
            min={5}
            max={10}
            onChange={(v) => actions.updateSettings({ targetRpe: { ...s.targetRpe, isolation: v } })}
          />
        </div>
      </section>

      <section className="card stack">
        <div>
          <h3>Smallest weight jumps</h3>
          <p className="muted small">What suggestions add when you top out a rep range, in kg.</p>
        </div>
        <div className="row wrap">
          {(Object.keys(JUMP_LABELS) as (keyof Settings["weightJumps"])[]).map((k) => (
            <NumberField
              key={k}
              label={JUMP_LABELS[k]}
              value={s.weightJumps[k]}
              step={0.25}
              min={0.25}
              onChange={(v) => actions.updateSettings({ weightJumps: { ...s.weightJumps, [k]: v } })}
            />
          ))}
        </div>
        <button
          className="ghost small"
          onClick={() =>
            actions.updateSettings({ weightJumps: DEFAULT_SETTINGS.weightJumps, targetRpe: DEFAULT_SETTINGS.targetRpe })
          }
        >
          Reset RPE and jumps to defaults
        </button>
      </section>

      {unmapped.length > 0 && (
        <section className="card stack">
          <div>
            <h3>Exercises without muscles</h3>
            <p className="muted small">
              These don&apos;t count towards weekly volume until you say which muscle they mainly work.
            </p>
          </div>
          {unmapped.map((name) => (
            <label key={name} className="range-row">
              <span className="grow">{name}</span>
              <select
                defaultValue=""
                onChange={(e) => {
                  const m = e.target.value as Muscle;
                  if (!m) return;
                  actions.updateSettings({
                    exerciseMuscles: {
                      ...s.exerciseMuscles,
                      [name]: { primary: [m], secondary: [], equipment: guessEquipment(name), compound: false },
                    },
                  });
                }}
              >
                <option value="">Pick one</option>
                {MUSCLES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ))}
        </section>
      )}
    </div>
  );
}
