import type { AppData } from "./types";

/**
 * Routines with origin "plan" are the owner's own Mon/Wed/Fri plan (lib/seed.ts).
 * Older versions of the app put a copy in every browser, so it could reach other
 * people's accounts. Sync strips them from any account that isn't an admin's.
 */
export function withoutOwnerPlan(d: AppData): AppData {
  const routines = d.routines.filter((r) => r.origin !== "plan");
  // Workouts logged from those routines stay; their routineId just points nowhere.
  return routines.length === d.routines.length ? d : { ...d, routines };
}
