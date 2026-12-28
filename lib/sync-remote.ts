// Reads and writes a user's rows in Supabase. Row level security limits every
// query to the signed-in user's own rows.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { RemoteData, SyncOps } from "./sync-merge.ts";

const PAGE = 1000; // Supabase's default row limit per request
const CHUNK = 500;

async function fetchAll<T>(sb: SupabaseClient, table: string, order: string[]): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select("*");
    for (const col of order) q = q.order(col);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data as T[]));
    if (data.length < PAGE) return out;
  }
}

export async function fetchRemote(sb: SupabaseClient): Promise<RemoteData> {
  const [profile, routines, workouts, sets] = await Promise.all([
    sb.from("profiles").select("*").maybeSingle(),
    fetchAll<RemoteData["routines"][number]>(sb, "routines", ["id"]),
    fetchAll<RemoteData["workouts"][number]>(sb, "workouts", ["id"]),
    fetchAll<RemoteData["sets"][number]>(sb, "workout_sets", ["workout_id", "id"]),
  ]);
  if (profile.error) throw profile.error;
  return { profile: profile.data, routines, workouts, sets };
}

const chunks = <T>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));

async function check(p: PromiseLike<{ error: unknown }>) {
  const { error } = await p;
  if (error) throw error;
}

export async function applyOps(sb: SupabaseClient, userId: string, ops: SyncOps) {
  if (ops.profile) {
    await check(sb.from("profiles").upsert({ user_id: userId, ...ops.profile }, { onConflict: "user_id" }));
  }
  for (const c of chunks(ops.upsertRoutines)) {
    await check(sb.from("routines").upsert(c, { onConflict: "user_id,id" }));
  }
  for (const c of chunks(ops.deleteRoutines)) {
    await check(sb.from("routines").delete().eq("user_id", userId).in("id", c));
  }
  // Workouts before their sets (foreign key); deleting a workout removes its sets.
  for (const c of chunks(ops.upsertWorkouts)) {
    await check(sb.from("workouts").upsert(c, { onConflict: "user_id,id" }));
  }
  for (const c of chunks(ops.deleteWorkouts)) {
    await check(sb.from("workouts").delete().eq("user_id", userId).in("id", c));
  }
  for (const c of chunks(ops.upsertSets)) {
    await check(sb.from("workout_sets").upsert(c, { onConflict: "user_id,workout_id,id" }));
  }
  for (const { workoutId, ids } of ops.deleteSets) {
    for (const c of chunks(ids)) {
      await check(sb.from("workout_sets").delete().eq("user_id", userId).eq("workout_id", workoutId).in("id", c));
    }
  }
}
