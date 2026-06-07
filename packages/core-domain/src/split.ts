/**
 * Per-person split.
 *
 * Each grouped line's quantity can be divided among people. Any quantity left
 * over is reported as "unassigned" so the UI can show what is not yet split.
 * Shared VAT-free charges (delivery, ...) are allocated among people using a
 * selectable strategy — equal (default), proportional to each person's items, or
 * manual weights — matching the spec's shared-fee allocation modes.
 *
 * Pure: integer math throughout, and the sum of all person totals plus any
 * unassigned amount always equals the computed invoice's `payableTotal`.
 */

import type { ComputedInvoice } from "./billing.js";
import { allocate, sum, type Money } from "./money.js";

export interface Person {
  id: string;
  name: string;
}

export interface PersonShare {
  personId: string;
  qty: number;
}

/** How a single line's quantity is divided among people. */
export interface LineSplit {
  lineId: string;
  shares: PersonShare[];
}

export type SharedAllocationMode = "equal" | "proportional" | "manual";

export interface SplitInput {
  computed: ComputedInvoice;
  people: Person[];
  lineSplits: readonly LineSplit[];
  sharedMode: SharedAllocationMode;
  /** personId -> weight, used only when sharedMode === "manual". */
  manualSharedWeights?: Record<string, number>;
}

export interface PersonBreakdown {
  personId: string;
  name: string;
  itemsPayable: Money;
  sharedPayable: Money;
  total: Money;
}

export interface SplitResult {
  people: PersonBreakdown[];
  unassignedPayable: Money;
  assignedItemsTotal: Money;
  sharedTotal: Money;
  grandTotal: Money;
  /** grandTotal === computed.payableTotal. */
  reconciled: boolean;
}

export function computeSplit(input: SplitInput): SplitResult {
  const { computed, people, lineSplits, sharedMode } = input;
  const knownIds = new Set(people.map((p) => p.id));
  const splitByLine = new Map(lineSplits.map((s) => [s.lineId, s]));

  const itemsByPerson = new Map<string, Money>(people.map((p) => [p.id, 0]));
  let unassignedPayable = 0;

  for (const line of computed.lines) {
    const split = splitByLine.get(line.lineId);
    const shares = (split?.shares ?? []).filter((s) => knownIds.has(s.personId) && s.qty > 0);
    const assignedQty = sum(shares.map((s) => s.qty));
    const cappedAssigned = Math.min(assignedQty, line.count);
    const unassignedQty = line.count - cappedAssigned;

    // Weights: one per share (clamped so the total never exceeds the line count),
    // plus a trailing bucket for the unassigned quantity.
    const shareQtys = clampShares(shares.map((s) => s.qty), line.count);
    const weights = [...shareQtys, unassignedQty];
    const parts = allocate(line.payable, weights);

    shares.forEach((share, i) => {
      itemsByPerson.set(share.personId, (itemsByPerson.get(share.personId) ?? 0) + parts[i]!);
    });
    unassignedPayable += parts[parts.length - 1]!;
  }

  // Shared VAT-free charges, allocated among people by the chosen mode.
  const sharedTotal = computed.sharedTotal;
  const sharedWeights = sharedAllocationWeights(input, itemsByPerson);
  const sharedParts = people.length > 0 ? allocate(sharedTotal, sharedWeights) : [];

  const breakdowns: PersonBreakdown[] = people.map((p, i) => {
    const items = itemsByPerson.get(p.id) ?? 0;
    const shared = sharedParts[i] ?? 0;
    return { personId: p.id, name: p.name, itemsPayable: items, sharedPayable: shared, total: items + shared };
  });

  const assignedItemsTotal = sum([...itemsByPerson.values()]);
  // When there are no people, shared charges remain unassigned too.
  const unassigned = unassignedPayable + (people.length === 0 ? sharedTotal : 0);
  const grandTotal = sum(breakdowns.map((b) => b.total)) + unassigned;

  return {
    people: breakdowns,
    unassignedPayable: unassigned,
    assignedItemsTotal,
    sharedTotal,
    grandTotal,
    reconciled: grandTotal === computed.payableTotal,
  };
}

/** Clamp share quantities so their sum never exceeds the available count. */
function clampShares(qtys: number[], count: number): number[] {
  let remaining = count;
  return qtys.map((q) => {
    const take = Math.max(0, Math.min(q, remaining));
    remaining -= take;
    return take;
  });
}

function sharedAllocationWeights(input: SplitInput, itemsByPerson: Map<string, Money>): number[] {
  const { people, sharedMode, manualSharedWeights } = input;
  switch (sharedMode) {
    case "equal":
      return people.map(() => 1);
    case "proportional": {
      const weights = people.map((p) => itemsByPerson.get(p.id) ?? 0);
      return sum(weights) > 0 ? weights : people.map(() => 1);
    }
    case "manual": {
      const weights = people.map((p) => Math.max(0, manualSharedWeights?.[p.id] ?? 0));
      return sum(weights) > 0 ? weights : people.map(() => 1);
    }
  }
}
