/**
 * Money & deterministic integer allocation.
 *
 * All currency is represented as an integer number of minor units (for SnappFood
 * we treat the raw API integers as Toman). We never use floating-point math for
 * money: every distribution goes through `allocate`, which uses the
 * largest-remainder method so the parts ALWAYS sum exactly back to the input.
 */

/** Integer minor-unit amount. Kept as `number` for ergonomics, but must be an integer. */
export type Money = number;

export function assertInteger(value: number, label = "value"): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${label} must be an integer, got ${value}`);
  }
}

/** Sum a list of integer amounts. */
export function sum(values: readonly number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}

/**
 * Split `total` into `count` integer parts that are as equal as possible and
 * sum exactly to `total`. The first `remainder` parts receive one extra unit, so
 * the result is fully deterministic.
 */
export function allocateEqual(total: Money, count: number): Money[] {
  assertInteger(total, "total");
  if (count <= 0) return [];
  const base = Math.trunc(total / count);
  let remainder = total - base * count; // sign matches `total`
  const step = remainder >= 0 ? 1 : -1;
  remainder = Math.abs(remainder);
  const parts = new Array<number>(count).fill(base);
  for (let i = 0; i < remainder; i++) parts[i]! += step;
  return parts;
}

/**
 * Distribute `total` across buckets proportionally to `weights`, returning
 * integer parts that sum exactly to `total` (largest-remainder method).
 *
 * - If all weights are zero (or empty weights but buckets exist), falls back to
 *   an equal split so a total is never silently dropped.
 * - Works for non-negative `total`. Discounts/VAT/fees are always non-negative
 *   amounts to distribute, so that is all we need.
 */
export function allocate(total: Money, weights: readonly number[]): Money[] {
  assertInteger(total, "total");
  const n = weights.length;
  if (n === 0) return [];
  for (const w of weights) {
    if (w < 0) throw new Error(`weights must be non-negative, got ${w}`);
  }
  const weightSum = sum(weights);
  if (weightSum === 0) return allocateEqual(total, n);

  const floors = new Array<number>(n);
  const remainders = new Array<{ index: number; frac: number }>(n);
  let allocated = 0;
  for (let i = 0; i < n; i++) {
    const exact = (total * weights[i]!) / weightSum;
    const floor = Math.floor(exact);
    floors[i] = floor;
    allocated += floor;
    remainders[i] = { index: i, frac: exact - floor };
  }

  const leftover = total - allocated; // 0 <= leftover < n for non-negative total
  // Give the leftover units to the buckets with the largest fractional parts.
  // Ties broken by lower index for determinism.
  remainders.sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (let k = 0; k < leftover; k++) {
    floors[remainders[k]!.index]! += 1;
  }
  return floors;
}
