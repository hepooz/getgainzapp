// Plate maths for the plate calculator. All weights are in kg.

/** Every plate size the calculator knows, heaviest first. */
export const PLATE_SIZES = [25, 20, 15, 10, 5, 2.5, 1.25, 1, 0.5, 0.25] as const;

/** Bars offered as one-tap choices. Any other weight can be typed in. */
export const BAR_SIZES = [20, 15, 10, 7.5] as const;

/** Heaviest load per side the calculator will work out. */
const MAX_PER_SIDE = 500;
// Every plate is a whole number of quarter kilos, so the search runs on integers.
const UNIT = 0.25;

const round = (kg: number) => Math.round(kg * 100) / 100;

/** What the bar weighs with the same plates on both sides. */
export function loadedWeight(barKg: number, perSide: number[]): number {
  return round(barKg + 2 * perSide.reduce((n, p) => n + p, 0));
}

/** Heaviest plate first, the order they go on the bar. */
export function sortPlates(perSide: number[]): number[] {
  return [...perSide].sort((a, b) => b - a);
}

/**
 * The plates for each side that get closest to `targetKg` without going over,
 * using as few plates as possible. Assumes you own enough of each size.
 * Empty when the target is at or below the bar.
 */
export function platesFor(targetKg: number, barKg: number, sizes: readonly number[]): number[] {
  const side = Math.min((targetKg - barKg) / 2, MAX_PER_SIDE);
  if (!Number.isFinite(side) || side <= 0) return [];
  const goal = Math.floor(side / UNIT + 1e-6);
  const plates = sortPlates([...sizes]).map((kg) => ({ kg, units: Math.round(kg / UNIT) }));

  // fewest[u] is the smallest number of plates adding up to exactly u units. Taking the
  // heaviest plate that fits isn't enough: 20 kg from 15s and 10s is 10 + 10, not 15.
  const fewest = new Array<number>(goal + 1).fill(Infinity);
  const last = new Array<number>(goal + 1).fill(-1);
  fewest[0] = 0;
  for (let u = 1; u <= goal; u++) {
    plates.forEach((p, i) => {
      if (p.units <= u && fewest[u - p.units] + 1 < fewest[u]) {
        fewest[u] = fewest[u - p.units] + 1;
        last[u] = i;
      }
    });
  }

  let u = goal;
  while (fewest[u] === Infinity) u--;
  const out: number[] = [];
  while (u > 0) {
    const p = plates[last[u]];
    out.push(p.kg);
    u -= p.units;
  }
  return sortPlates(out);
}
