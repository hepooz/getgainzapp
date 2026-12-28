import type { LoggedSet, Workout } from "./types";

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

const REQUIRED = ["Date", "Workout Name", "Exercise Name", "Set Order", "Weight", "Reps"];

function num(v: string | undefined): number | undefined {
  if (v === undefined || v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function toKg(weight: number, unit: string | undefined): number {
  return unit?.trim().toLowerCase() === "lbs" || unit?.trim().toLowerCase() === "lb"
    ? Math.round(weight * 0.45359237 * 100) / 100
    : weight;
}

/** Dates in the file look like "2026-12-12 11:28:34" (local time). */
function toIso(date: string): string {
  const d = new Date(date.trim().replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? date : d.toISOString();
}

/** The "Set Type" column: "Normal", "Warmup", "Drop Set", "Failure"... */
function isWarmupType(v: string | undefined): boolean {
  return /^warm[\s-]?up$/i.test(v?.trim() ?? "");
}

/**
 * Turns a workout CSV into workouts. Each workout's id is derived from its
 * start time and name, so importing the same file twice doesn't duplicate it.
 */
export function parseWorkoutCsv(text: string): Workout[] {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error("The file is empty.");
  const col = new Map(header.map((h, i) => [h.trim(), i]));
  const missing = REQUIRED.filter((h) => !col.has(h));
  if (missing.length) throw new Error(`This doesn't look like a workout CSV: missing ${missing.join(", ")} columns.`);
  const get = (r: string[], h: string) => {
    const i = col.get(h);
    return i === undefined ? undefined : r[i];
  };

  const workouts = new Map<string, Workout>();
  rows.forEach((r, idx) => {
    const date = get(r, "Date")!.trim();
    const name = get(r, "Workout Name")!.trim();
    const key = `import:${date}|${name}`;
    let w = workouts.get(key);
    if (!w) {
      const startedAt = toIso(date);
      const duration = num(get(r, "Workout Duration"));
      w = {
        id: key,
        name,
        startedAt,
        finishedAt: duration
          ? new Date(new Date(startedAt).getTime() + duration * 1000).toISOString()
          : undefined,
        sets: [],
        source: "import",
      };
      workouts.set(key, w);
    }
    const set: LoggedSet = {
      id: `${key}#${idx}`,
      exercise: get(r, "Exercise Name")!.trim(),
      setOrder: num(get(r, "Set Order")) ?? w.sets.length + 1,
      weightKg: toKg(num(get(r, "Weight")) ?? 0, get(r, "Weight Unit")),
      reps: num(get(r, "Reps")),
      seconds: num(get(r, "Seconds")),
      rpe: num(get(r, "RPE")),
      supersetId: get(r, "Superset ID")?.trim() || undefined,
      notes: get(r, "Notes")?.trim() || undefined,
      isWarmup: isWarmupType(get(r, "Set Type")) || undefined,
    };
    w.sets.push(set);
  });
  return [...workouts.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/**
 * The part of an imported workout's id that identifies it: start time and name.
 * The prefix is ignored because older imports used a different one.
 */
export function importKey(id: string): string {
  return id.replace(/^[a-z]+:/, "");
}

/** Exports workouts in the same CSV layout that parseWorkoutCsv reads. */
export function toWorkoutCsv(workouts: Workout[]): string {
  const header = [
    "Date", "Workout Name", "Exercise Name", "Superset ID", "Set Order", "Set Type",
    "Weight", "Weight Unit", "Reps", "Seconds", "Distance", "Distance Unit", "RPE",
    "Notes", "Workout Duration", "Workout Notes",
  ];
  const esc = (v: unknown) => {
    const s = v === undefined || v === null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  const lines = [header.join(",")];
  for (const w of workouts) {
    const duration = w.finishedAt
      ? Math.round((new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) / 1000)
      : "";
    for (const s of w.sets) {
      lines.push(
        [fmt(w.startedAt), w.name, s.exercise, s.supersetId, s.setOrder, s.isWarmup ? "Warmup" : "Normal", s.weightKg, "kg",
          s.reps, s.seconds, "", "", s.rpe, s.notes, duration, ""].map(esc).join(","),
      );
    }
  }
  return lines.join("\n") + "\n";
}
