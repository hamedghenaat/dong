/**
 * Taxation helpers. VAT is always computed on the AFTER-discount taxable base,
 * and VAT-free shared charges are excluded from that base.
 */

import type { Money } from "./money.js";

/** Convert a percentage (e.g. 10) into a fraction (0.1). */
export function vatRateFromPercent(percent: number): number {
  return percent / 100;
}

/** VAT amount for a single discounted taxable base, rounded to the nearest integer. */
export function vatOnBase(base: Money, rate: number): Money {
  return Math.round(base * rate);
}
