"use client";

import { useEffect, useRef } from "react";
import { describeRpe, RPE_VALUES } from "@/lib/rpe";
import { Icon } from "./Icon";

/** Marks the fields that the keypad's arrows step through, in page order. */
export const SET_FIELD = { "data-set-field": "" };

/** Keypad docked to the bottom of the screen for the RPE field, in place of the phone's keyboard. */
export function RpeKeypad({
  field,
  setNumber,
  value,
  seconds,
  canLog,
  onChange,
  onLog,
  onAddSet,
  onClose,
}: {
  /** The RPE field being filled in. */
  field: React.RefObject<HTMLButtonElement | null>;
  setNumber: number;
  value: string;
  seconds: boolean;
  /** Sets are logged in order, so only the next one can be ticked off. */
  canLog: boolean;
  onChange: (rpe: string) => void;
  onLog: () => void;
  onAddSet: () => void;
  onClose: () => void;
}) {
  const pad = useRef<HTMLDivElement>(null);

  // Taking focus also puts away the phone's keyboard if the kg or reps field had it open.
  useEffect(() => {
    if (!pad.current || !field.current) return;
    pad.current.focus({ preventScroll: true });
    const hidden = field.current.getBoundingClientRect().bottom + 16 - (window.innerHeight - pad.current.offsetHeight);
    if (hidden > 0) window.scrollBy({ top: hidden, behavior: "smooth" });
  }, [field, setNumber]);

  function step(by: 1 | -1) {
    const fields = [...document.querySelectorAll<HTMLElement>("[data-set-field]")];
    const to = field.current ? fields[fields.indexOf(field.current) + by] : undefined;
    // The neighbours are always kg or reps inputs, and focusing one closes this keypad.
    if (to) to.focus();
    else close();
  }

  function close() {
    field.current?.focus({ preventScroll: true });
    onClose();
  }

  return (
    <div
      className="rpe-pad"
      ref={pad}
      tabIndex={-1}
      role="group"
      aria-label={`RPE for set ${setNumber}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
        if (e.key === "Backspace") onChange("");
      }}
    >
      <div className="rpe-keys">
        <button type="button" className="rpe-add" onClick={onAddSet}>
          <Icon name="plus" size={16} /> Add set
        </button>
        <div className="rpe-prompt" aria-live="polite">
          {value ? describeRpe(Number(value), seconds) : "How hard was this set?"}
        </div>
        <button type="button" className="rpe-log" disabled={!canLog} aria-label={`Log set ${setNumber}`} onClick={onLog}>
          <Icon name="check" size={26} stroke={3} />
        </button>
        <div className="rpe-values">
          {RPE_VALUES.map((r) => (
            <button type="button" key={r} aria-pressed={value === String(r)} onClick={() => onChange(String(r))}>
              {r}
            </button>
          ))}
          <button type="button" className="rpe-clear" aria-label="Clear RPE" onClick={() => onChange("")}>
            <Icon name="backspace" size={24} />
          </button>
        </div>
        <div className="rpe-side">
          <button type="button" aria-label="Previous field" onClick={() => step(-1)}>
            <Icon name="back" />
          </button>
          <button type="button" aria-label="Next field" onClick={() => step(1)}>
            <Icon name="chevron" />
          </button>
          <button type="button" aria-label="Hide keypad" onClick={close}>
            <Icon name="keyboardHide" size={24} />
          </button>
        </div>
      </div>
    </div>
  );
}
