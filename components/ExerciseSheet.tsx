"use client";

import { useEffect } from "react";
import { findExercise } from "@/lib/exercises";
import { ExerciseDemo } from "./ExerciseDemo";
import { Icon } from "./Icon";
import { equipment, shortName } from "./RoutineBlocks";

/** Bottom sheet with a dimmed backdrop. Closes on backdrop tap or Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden="true" />
        <button className="ghost icon sheet-close" aria-label="Close" onClick={onClose}>
          <Icon name="x" size={20} />
        </button>
        {children}
      </div>
    </div>
  );
}

/** How to do an exercise: animated demo, muscles, steps and the key cue. */
export function ExerciseHowTo({ name }: { name: string }) {
  const info = findExercise(name);
  return (
    <div>
      <h2 className="sheet-title">{shortName(name)}</h2>
      <div className="chips" style={{ marginTop: 6 }}>
        {equipment(name) && <span className="pill accent">{equipment(name)}</span>}
        {info?.muscles.map((m) => <span key={m} className="pill">{m}</span>)}
      </div>
      {info ? (
        <>
          <div className="demo-frame">
            <ExerciseDemo demo={info.demo} label={name} />
          </div>
          <ol className="steps">
            {info.steps.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
          <p className="tip"><b>Key cue</b> {info.tip}</p>
        </>
      ) : (
        <p className="muted" style={{ marginTop: 16 }}>
          This one came from your logged history, so there&apos;s no demo for it yet.
        </p>
      )}
    </div>
  );
}

export function ExerciseSheet({ name, onClose }: { name: string; onClose: () => void }) {
  return (
    <Sheet title={name} onClose={onClose}>
      <ExerciseHowTo name={name} />
    </Sheet>
  );
}
