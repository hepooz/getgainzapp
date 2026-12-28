"use client";

import { useState } from "react";
import { BAR_SIZES, PLATE_SIZES, loadedWeight, platesFor, sortPlates } from "@/lib/plates";
import { actions } from "@/lib/store";
import type { Settings } from "@/lib/types";
import { Sheet } from "./ExerciseSheet";
import { Icon } from "./Icon";

/** Drawn height in px and CSS class for each plate size. */
const LOOK: Record<number, { height: number; color: string }> = {
  25: { height: 132, color: "red" },
  20: { height: 132, color: "blue" },
  15: { height: 116, color: "yellow" },
  10: { height: 100, color: "green" },
  5: { height: 82, color: "white" },
  2.5: { height: 68, color: "red" },
  1.25: { height: 58, color: "grey" },
  1: { height: 54, color: "green" },
  0.5: { height: 48, color: "white" },
  0.25: { height: 44, color: "grey" },
};

function Side({ plates, side, onRemove }: { plates: number[]; side: "left" | "right"; onRemove: (index: number) => void }) {
  const order = plates.map((kg, i) => ({ kg, i }));
  if (side === "left") order.reverse();
  // Both sides always match, so screen readers and the keyboard only get one of them.
  const mirror = side === "right";
  return (
    <div className={`bar-side ${side}${plates.length > 4 ? " tight" : ""}`} aria-hidden={mirror || undefined}>
      {order.map(({ kg, i }) => (
        <button
          key={i}
          type="button"
          className={`plate ${LOOK[kg].color}`}
          style={{ height: LOOK[kg].height }}
          tabIndex={mirror ? -1 : undefined}
          aria-label={`Remove a ${kg} kg plate from each side`}
          onClick={() => onRemove(i)}
        >
          <span>{kg}</span>
        </button>
      ))}
    </div>
  );
}

function Equipment({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Pick<Settings, "barKg" | "plates">>) => void }) {
  const [other, setOther] = useState(BAR_SIZES.some((b) => b === settings.barKg) ? "" : String(settings.barKg));
  return (
    <div className="plate-setup">
      <div className="muted small">Bar (kg)</div>
      <div className="chips">
        {BAR_SIZES.map((kg) => (
          <button
            key={kg}
            type="button"
            className={`chip${settings.barKg === kg ? " on" : ""}`}
            aria-pressed={settings.barKg === kg}
            onClick={() => {
              setOther("");
              onChange({ barKg: kg });
            }}
          >
            {kg}
          </button>
        ))}
        <input
          type="number"
          inputMode="decimal"
          step="0.25"
          min="0"
          placeholder="Other"
          aria-label="Other bar weight in kg"
          value={other}
          onChange={(e) => {
            setOther(e.target.value);
            const kg = Number(e.target.value);
            if (kg > 0 && kg <= 100) onChange({ barKg: kg });
          }}
        />
      </div>
      <div className="muted small" style={{ marginTop: 14 }}>Plates you have (kg)</div>
      <div className="chips">
        {PLATE_SIZES.map((kg) => {
          const on = settings.plates.includes(kg);
          return (
            <button
              key={kg}
              type="button"
              className={`chip${on ? " on" : ""}`}
              aria-pressed={on}
              onClick={() =>
                onChange({ plates: on ? settings.plates.filter((p) => p !== kg) : sortPlates([...settings.plates, kg]) })
              }
            >
              {kg}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Works out which plates to put on the bar, and fills the chosen set with the result. */
export function PlateCalculator({
  initialKg,
  setNumber,
  settings,
  onUse,
  onClose,
}: {
  /** Weight to start from. Zero or less starts with an empty bar. */
  initialKg: number;
  /** The set the weight goes into. */
  setNumber: number;
  settings: Settings;
  onUse: (kg: number) => void;
  onClose: () => void;
}) {
  const { barKg, plates: sizes } = settings;
  const [target, setTarget] = useState(String(initialKg > 0 ? initialKg : barKg));
  const [perSide, setPerSide] = useState(() => platesFor(initialKg, barKg, sizes));
  const [setup, setSetup] = useState(false);

  const targetKg = Number(target);
  const loaded = loadedWeight(barKg, perSide);

  function load(next: number[]) {
    setPerSide(sortPlates(next));
    setTarget(String(loadedWeight(barKg, next)));
  }

  function hint(): string {
    if (target === "") return "Type a weight, or add plates below";
    if (targetKg === loaded) return perSide.length ? "Loads exactly" : "Just the bar";
    if (targetKg < barKg) return `The bar alone is ${barKg} kg`;
    return `Closest without going over: ${loaded}\u00a0kg`;
  }

  return (
    <Sheet title="Plate calculator" onClose={onClose}>
      <div className="row plate-head">
        <h2 className="sheet-title">Plate calculator</h2>
        <button
          type="button"
          className={`ghost icon${setup ? " on" : ""}`}
          aria-label="Choose your bar and plates"
          aria-expanded={setup}
          onClick={() => setSetup(!setup)}
        >
          <Icon name="sliders" size={20} />
        </button>
      </div>

      {setup && (
        <Equipment
          settings={settings}
          onChange={(patch) => {
            const next = { barKg, plates: sizes, ...patch };
            actions.updateSettings(patch);
            setPerSide(platesFor(targetKg, next.barKg, next.plates));
          }}
        />
      )}

      <div className="row plate-target">
        <label className="field">
          <span>Target (kg)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.25"
            min="0"
            value={target}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setTarget(e.target.value);
              setPerSide(platesFor(Number(e.target.value), barKg, sizes));
            }}
          />
        </label>
        <span className="muted grow" aria-live="polite">{hint()}</span>
      </div>

      <div className="barbell" role="group" aria-label={`${barKg} kg bar with ${perSide.join(", ") || "no plates"} on each side`}>
        <Side plates={perSide} side="left" onRemove={(i) => load(perSide.filter((_, x) => x !== i))} />
        <div className="bar-shaft">{barKg}</div>
        <Side plates={perSide} side="right" onRemove={(i) => load(perSide.filter((_, x) => x !== i))} />
      </div>

      <div className="row between">
        <span className="muted small">Add per side (kg)</span>
        <button type="button" className="ghost small" disabled={!perSide.length} onClick={() => load([])}>
          Clear
        </button>
      </div>
      <div className="plate-adds">
        {sizes.map((kg) => (
          <button key={kg} type="button" className="chip" aria-label={`Add a ${kg} kg plate to each side`} onClick={() => load([...perSide, kg])}>
            +{kg}
          </button>
        ))}
      </div>
      <p className="muted small">Tap a plate on the bar to remove it.</p>

      <button type="button" className="primary block" style={{ marginTop: 14 }} onClick={() => onUse(loaded)}>
        Use {loaded} kg for set {setNumber}
      </button>
    </Sheet>
  );
}
