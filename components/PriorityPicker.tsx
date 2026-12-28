"use client";

import { MUSCLES, type Muscle } from "@/lib/types";
import { Icon } from "./Icon";

/** A chip per muscle. Picking none is allowed; 3-4 is the suggestion, not a limit. */
export function PriorityPicker({ value, onChange }: { value: Muscle[]; onChange: (next: Muscle[]) => void }) {
  return (
    <div className="chips" role="group" aria-label="Priority muscles">
      {MUSCLES.map((m) => {
        const on = value.includes(m);
        return (
          <button
            key={m}
            type="button"
            className={`chip${on ? " on" : ""}`}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== m) : [...value, m])}
          >
            {on && <Icon name="check" size={14} stroke={3} />}
            {m}
          </button>
        );
      })}
    </div>
  );
}

export function priorityHint(count: number): string {
  if (count === 0) return "None picked: every muscle gets a standard 10–16 sets a week.";
  if (count > 5) return `${count} picked. Most people grow best focusing on 3–4 at a time.`;
  return `${count} picked: 14–22 sets a week for these, 6–10 to maintain the rest.`;
}
