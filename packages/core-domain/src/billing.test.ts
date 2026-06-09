import { describe, it, expect } from "vitest";
import { computeInvoice } from "./billing.js";
import { allocate, sum } from "./money.js";
import type { InvoiceSnapshot } from "./invoice.js";

const vendor = { id: 66442, name: "Test Vendor" };

describe("computeInvoice — basket path (aggregate discounts, VAT=0)", () => {
  // Mirrors sample #1: TOTAL_PRICE 774000, product discount 98000, coupon 33800,
  // delivery 0, VAT 0 => total 642200. Per-line gross is the proportional
  // distribution of TOTAL_PRICE the adapter produces (toppings not itemized).
  const gross = allocate(774000, [490000, 250000]); // [512514, 261486]
  const snapshot: InvoiceSnapshot = {
    provider: "snappfood",
    source: "basket",
    vendor,
    currency: "IRT",
    lines: [
      {
        id: "L1",
        productId: 7083695,
        count: 1,
        grossLineTotal: gross[0]!,
        taxable: true,
        groupingKey: "k1",
        approximate: true,
      },
      {
        id: "L2",
        productId: 29422913,
        count: 1,
        grossLineTotal: gross[1]!,
        taxable: true,
        groupingKey: "k2",
        approximate: true,
      },
    ],
    sharedCharges: [{ kind: "delivery", label: "پیک", amount: 0, vatFree: true }],
    coupon: { id: 3372716, percent: 0.05, maxDiscount: 1000000 },
    aggregates: { productDiscountTotal: 98000, couponDiscountTotal: 33800, vatTotal: 0 },
    reportedTotal: 642200,
  };

  it("reconciles exactly to the basket total", () => {
    const result = computeInvoice(snapshot);
    expect(result.payableTotal).toBe(642200);
    expect(result.reconciled).toBe(true);
    expect(result.reconciliationDelta).toBe(0);
  });

  it("conserves money: line payables + shared == total", () => {
    const result = computeInvoice(snapshot);
    const lineSum = sum(result.lines.map((l) => l.payable));
    expect(lineSum + result.sharedTotal).toBe(642200);
  });

  it("allocates discounts proportionally and exactly", () => {
    const result = computeInvoice(snapshot);
    expect(result.itemDiscountTotal).toBe(98000);
    expect(result.couponDiscountTotal).toBe(33800);
    expect(result.vatTotal).toBe(0);
  });
});

describe("computeInvoice — reorder path (aggregate VAT after discount)", () => {
  // Mirrors sample #6 aggregates: totalPrice 11,938,980 = postDiscountTaxable
  // 10,852,800 + VAT 1,085,280 + delivery 900; gross sums to 11,424,000.
  const snapshot: InvoiceSnapshot = {
    provider: "snappfood",
    source: "reorder",
    vendor,
    currency: "IRT",
    lines: [
      {
        id: "L1",
        productId: 4212413,
        title: "محصول",
        count: 18,
        grossLineTotal: 9_900_000,
        itemDiscount: 0,
        vatRate: 0.1,
        taxable: true,
        groupingKey: "k1",
      },
      {
        id: "L2",
        productId: 23012496,
        title: "افزودنی",
        count: 18,
        grossLineTotal: 1_524_000,
        itemDiscount: 0,
        vatRate: 0.1,
        taxable: true,
        groupingKey: "k2",
      },
    ],
    sharedCharges: [{ kind: "delivery", label: "پیک", amount: 900, vatFree: true }],
    aggregates: { couponDiscountTotal: 571_200, vatTotal: 1_085_280 },
    reportedTotal: 11_938_980,
  };

  it("computes VAT on the discounted base and reconciles to the order total", () => {
    const result = computeInvoice(snapshot);
    expect(result.netBeforeVatTotal).toBe(10_852_800);
    expect(result.vatTotal).toBe(1_085_280);
    expect(result.payableTotal).toBe(11_938_980);
    expect(result.reconciled).toBe(true);
  });
});

describe("computeInvoice — grouping & VAT-free lines", () => {
  it("merges identical configurations into one line", () => {
    const snapshot: InvoiceSnapshot = {
      provider: "snappfood",
      source: "basket",
      vendor,
      currency: "IRT",
      lines: [
        {
          id: "A",
          productId: 1,
          count: 1,
          grossLineTotal: 100000,
          taxable: true,
          groupingKey: "same",
        },
        {
          id: "B",
          productId: 1,
          count: 2,
          grossLineTotal: 200000,
          taxable: true,
          groupingKey: "same",
        },
      ],
      sharedCharges: [],
      aggregates: {},
    };
    const result = computeInvoice(snapshot);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]!.count).toBe(3);
    expect(result.lines[0]!.gross).toBe(300000);
  });

  it("excludes VAT-free lines from the VAT base", () => {
    const snapshot: InvoiceSnapshot = {
      provider: "snappfood",
      source: "reorder",
      vendor,
      currency: "IRT",
      lines: [
        {
          id: "T",
          productId: 1,
          count: 1,
          grossLineTotal: 100000,
          vatRate: 0.1,
          taxable: true,
          groupingKey: "t",
        },
        {
          id: "F",
          productId: 2,
          count: 1,
          grossLineTotal: 50000,
          taxable: false,
          groupingKey: "f",
        },
      ],
      sharedCharges: [],
      aggregates: {},
    };
    const result = computeInvoice(snapshot);
    expect(result.lines.find((l) => l.lineId === "F")!.vat).toBe(0);
    expect(result.lines.find((l) => l.lineId === "T")!.vat).toBe(10000);
  });
});
