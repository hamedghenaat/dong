import { describe, it, expect } from "vitest";
import { computeSplit, splitLineEqually } from "./split.js";
import type { ComputedInvoice } from "./billing.js";

function computed(over: Partial<ComputedInvoice> = {}): ComputedInvoice {
  return {
    provider: "snappfood",
    source: "basket",
    vendor: { id: 1, name: "V" },
    currency: "IRT",
    lines: [
      {
        lineId: "L1",
        productId: 1,
        count: 2,
        taxable: true,
        approximate: false,
        gross: 200000,
        itemDiscount: 0,
        couponDiscount: 0,
        netBeforeVat: 200000,
        vat: 0,
        payable: 200000,
      },
      {
        lineId: "L2",
        productId: 2,
        count: 1,
        taxable: true,
        approximate: false,
        gross: 100000,
        itemDiscount: 0,
        couponDiscount: 0,
        netBeforeVat: 100000,
        vat: 0,
        payable: 100000,
      },
    ],
    sharedCharges: [{ kind: "delivery", label: "پیک", amount: 30000, vatFree: true }],
    subtotalGross: 300000,
    itemDiscountTotal: 0,
    couponDiscountTotal: 0,
    netBeforeVatTotal: 300000,
    vatTotal: 0,
    sharedTotal: 30000,
    payableTotal: 330000,
    reconciled: true,
    reconciliationDelta: 0,
    ...over,
  };
}

const ali = { id: "p1", name: "علی" };
const sara = { id: "p2", name: "سارا" };

describe("computeSplit", () => {
  it("splits a line by quantity and shares delivery equally by default", () => {
    const result = computeSplit({
      computed: computed(),
      people: [ali, sara],
      lineSplits: [
        {
          lineId: "L1",
          shares: [
            { personId: "p1", qty: 1 },
            { personId: "p2", qty: 1 },
          ],
        },
        { lineId: "L2", shares: [{ personId: "p1", qty: 1 }] },
      ],
      sharedMode: "equal",
    });
    const a = result.people.find((p) => p.personId === "p1")!;
    const s = result.people.find((p) => p.personId === "p2")!;
    expect(a.itemsPayable).toBe(200000); // 1×100000 of L1 + 100000 of L2
    expect(s.itemsPayable).toBe(100000); // 1×100000 of L1
    expect(a.sharedPayable).toBe(15000);
    expect(s.sharedPayable).toBe(15000);
    expect(result.unassignedPayable).toBe(0);
    expect(result.reconciled).toBe(true);
  });

  it("reports unassigned quantity as unassigned payable", () => {
    const result = computeSplit({
      computed: computed(),
      people: [ali],
      lineSplits: [{ lineId: "L1", shares: [{ personId: "p1", qty: 1 }] }],
      sharedMode: "equal",
    });
    // L1 has 1 of 2 unassigned (100000); L2 fully unassigned (100000).
    expect(result.unassignedPayable).toBe(200000);
    expect(result.people[0]!.itemsPayable).toBe(100000);
    expect(result.reconciled).toBe(true);
  });

  it("allocates shared charges proportionally to items", () => {
    const result = computeSplit({
      computed: computed(),
      people: [ali, sara],
      lineSplits: [
        { lineId: "L1", shares: [{ personId: "p1", qty: 2 }] },
        { lineId: "L2", shares: [{ personId: "p2", qty: 1 }] },
      ],
      sharedMode: "proportional",
    });
    const a = result.people.find((p) => p.personId === "p1")!; // items 200000
    const s = result.people.find((p) => p.personId === "p2")!; // items 100000
    expect(a.sharedPayable).toBe(20000); // 2/3 of 30000
    expect(s.sharedPayable).toBe(10000); // 1/3 of 30000
    expect(a.total + s.total).toBe(330000);
  });

  it("splits a single item between two people (fractional shares)", () => {
    const result = computeSplit({
      computed: computed(),
      people: [ali, sara],
      lineSplits: [
        // L2 is a single item shared 50/50; L1 (2 items) untouched -> unassigned.
        {
          lineId: "L2",
          shares: [
            { personId: "p1", qty: 0.5 },
            { personId: "p2", qty: 0.5 },
          ],
        },
      ],
      sharedMode: "equal",
    });
    const a = result.people.find((p) => p.personId === "p1")!;
    const s = result.people.find((p) => p.personId === "p2")!;
    expect(a.itemsPayable).toBe(50000); // half of L2's 100000
    expect(s.itemsPayable).toBe(50000);
    expect(result.unassignedPayable).toBe(200000); // all of L1
    expect(result.reconciled).toBe(true);
  });

  it("splits an item three ways with exact integer reconciliation", () => {
    // L2 payable 100000 split equally among three -> 33334/33333/33333.
    const result = computeSplit({
      computed: computed(),
      people: [ali, sara, { id: "p3", name: "رضا" }],
      lineSplits: [splitLineEqually("L2", ["p1", "p2", "p3"], 1)],
      sharedMode: "equal",
    });
    const parts = result.people.map((p) => p.itemsPayable).sort((a, b) => b - a);
    expect(parts).toEqual([33334, 33333, 33333]);
    expect(parts.reduce((x, y) => x + y, 0)).toBe(100000);
    expect(result.reconciled).toBe(true);
  });

  it("splitLineEqually divides the whole line among the given people", () => {
    expect(splitLineEqually("L1", ["p1", "p2"], 2)).toEqual({
      lineId: "L1",
      shares: [
        { personId: "p1", qty: 1 },
        { personId: "p2", qty: 1 },
      ],
    });
  });

  it("honors manual shared weights", () => {
    const result = computeSplit({
      computed: computed(),
      people: [ali, sara],
      lineSplits: [],
      sharedMode: "manual",
      manualSharedWeights: { p1: 3, p2: 1 },
    });
    expect(result.people[0]!.sharedPayable).toBe(22500);
    expect(result.people[1]!.sharedPayable).toBe(7500);
  });
});
