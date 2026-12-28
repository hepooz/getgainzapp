"use client";

import { useSyncExternalStore } from "react";
import type { AppData, LoggedSet, Routine, Settings, Workout } from "./types";
import { newId } from "./id";
import { importKey } from "./workout-csv";
import { DEFAULT_SETTINGS, migrate } from "./settings";

// All data lives in this browser's localStorage. When the user is signed in,
// lib/sync.ts mirrors it to Supabase using getData, replaceData and subscribeData.

const KEY = "get-gainz:v1";
const listeners = new Set<() => void>();
let cache: AppData | null = null;

/** A brand-new account starts empty: no routines, no workouts. */
export function initial(): AppData {
  return { version: 2, settings: DEFAULT_SETTINGS, routines: [], workouts: [] };
}

function read(): AppData {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? migrate(JSON.parse(raw), initial) : initial();
  } catch {
    cache = initial();
  }
  return cache;
}

function write(next: AppData) {
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function update(fn: (d: AppData) => AppData) {
  write(fn(read()));
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** The current data, for code outside React (sync). */
export function getData(): AppData {
  return read();
}

/** Replaces everything, e.g. with data merged from the server. */
export function replaceData(next: AppData) {
  write(next);
}

/** Calls `l` after every change, including changes from other tabs. Returns an unsubscribe function. */
export function subscribeData(l: () => void): () => void {
  return subscribe(l);
}

/** Returns null during server render and the first client paint. */
export function useAppData(): AppData | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

export const actions = {
  saveProfile(profile: string) {
    update((d) => ({ ...d, profile }));
  },
  updateSettings(patch: Partial<Settings>) {
    update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  },
  /** Sets the priority muscles and marks the first-run question as answered. */
  setPriorities(priorityMuscles: Settings["priorityMuscles"]) {
    update((d) => ({ ...d, settings: { ...d.settings, priorityMuscles, prioritiesAsked: true } }));
  },
  saveRoutine(r: Routine) {
    update((d) => {
      const exists = d.routines.some((x) => x.id === r.id);
      return { ...d, routines: exists ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r] };
    });
  },
  deleteRoutine(id: string) {
    update((d) => ({ ...d, routines: d.routines.filter((r) => r.id !== id) }));
  },

  startWorkout(routine: Routine): string {
    const w: Workout = {
      id: newId("w"),
      name: routine.name,
      routineId: routine.id,
      startedAt: new Date().toISOString(),
      sets: [],
      source: "app",
    };
    update((d) => ({ ...d, workouts: [...d.workouts, w], activeWorkoutId: w.id }));
    return w.id;
  },
  logSet(workoutId: string, set: Omit<LoggedSet, "id">) {
    update((d) => ({
      ...d,
      workouts: d.workouts.map((w) =>
        w.id === workoutId ? { ...w, sets: [...w.sets, { ...set, id: newId("s") }] } : w,
      ),
    }));
  },
  removeSet(workoutId: string, setId: string) {
    update((d) => ({
      ...d,
      workouts: d.workouts.map((w) =>
        w.id === workoutId ? { ...w, sets: w.sets.filter((s) => s.id !== setId) } : w,
      ),
    }));
  },
  updateSet(workoutId: string, setId: string, patch: Partial<Omit<LoggedSet, "id">>) {
    update((d) => ({
      ...d,
      workouts: d.workouts.map((w) =>
        w.id === workoutId ? { ...w, sets: w.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) } : w,
      ),
    }));
  },
  finishWorkout(workoutId: string) {
    update((d) => ({
      ...d,
      activeWorkoutId: d.activeWorkoutId === workoutId ? undefined : d.activeWorkoutId,
      workouts: d.workouts.map((w) => (w.id === workoutId ? { ...w, finishedAt: new Date().toISOString() } : w)),
    }));
  },
  discardWorkout(workoutId: string) {
    update((d) => ({
      ...d,
      activeWorkoutId: d.activeWorkoutId === workoutId ? undefined : d.activeWorkoutId,
      workouts: d.workouts.filter((w) => w.id !== workoutId),
    }));
  },

  /** Adds imported workouts, skipping ones already present. Returns how many were new. */
  importWorkouts(incoming: Workout[]): number {
    let added = 0;
    update((d) => {
      const have = new Set(d.workouts.map((w) => importKey(w.id)));
      const fresh = incoming.filter((w) => !have.has(importKey(w.id)));
      added = fresh.length;
      return { ...d, workouts: [...d.workouts, ...fresh] };
    });
    return added;
  },
};
