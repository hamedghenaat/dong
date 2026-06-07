/**
 * Group equivalent invoice lines into one. Two lines merge only when their
 * `groupingKey` is identical — the adapter builds that key from product id,
 * title, selected toppings, special/deal state and unit-pricing inputs, per the
 * product spec. Differing options therefore stay on separate lines.
 */

import type { InvoiceLine } from "./invoice.js";

export function groupLines(lines: readonly InvoiceLine[]): InvoiceLine[] {
  const byKey = new Map<string, InvoiceLine>();
  for (const line of lines) {
    const existing = byKey.get(line.groupingKey);
    if (!existing) {
      // Clone so we never mutate the caller's input.
      byKey.set(line.groupingKey, { ...line });
      continue;
    }
    existing.count += line.count;
    existing.grossLineTotal += line.grossLineTotal;
    if (existing.itemDiscount !== undefined || line.itemDiscount !== undefined) {
      existing.itemDiscount = (existing.itemDiscount ?? 0) + (line.itemDiscount ?? 0);
    }
    existing.approximate = existing.approximate || line.approximate;
  }
  return [...byKey.values()];
}
