/**
 * Per-person split.
 *
 * Each grouped line's quantity can be divided among people. A share's `qty` is a
 * portion of the line — it need NOT be a whole number, so a single item can be
 * split between several people (e.g. one pizza shared by two ⇒ qty 0.5 each).
 * Any quantity left over is reported as "unassigned" so the UI can show what is
 * not yet split. Shared VAT-free charges (delivery, ...) are allocated among
 * people using a selectable strategy — equal (default), proportional to each
 * person's items, or manual weights.
 *
 * Pure: money is integer throughout (only the share *weights* may be fractional;
 * `allocate` turns them into exact integer parts), and the sum of all person
 * totals plus any unassigned amount always equals the computed invoice's
 * `payableTotal`.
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

/** Build a LineSplit that divides a whole line equally among the given people. */
export function splitLineEqually(
  lineId: string,
  peopleIds: readonly string[],
  count: number,
): LineSplit {
  if (peopleIds.length === 0) return { lineId, shares: [] };
  const qty = count / peopleIds.length;
  return { lineId, shares: peopleIds.map((personId) => ({ personId, qty })) };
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
  const { computed, people, lineSplits } = input;
  const knownIds = new Set(people.map((p) => p.id));
  const splitByLine = new Map(lineSplits.map((s) => [s.lineId, s]));

  const itemsByPerson = new Map<string, Money>(people.map((p) => [p.id, 0]));
  let unassignedPayable = 0;

  for (const line of computed.lines) {
    const split = splitByLine.get(line.lineId);
    const shares = (split?.shares ?? []).filter((s) => knownIds.has(s.personId) && s.qty > 0);
    const assignedQty = sum(shares.map((s) => s.qty));
    // Shares are relative weights, so over-assignment just means the whole line
    // is divided among the assignees; the leftover (if any) stays unassigned.
    const unassignedQty = Math.max(0, line.count - assignedQty);

    const weights = [...shares.map((s) => s.qty), unassignedQty];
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
    return {
      personId: p.id,
      name: p.name,
      itemsPayable: items,
      sharedPayable: shared,
      total: items + shared,
    };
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
