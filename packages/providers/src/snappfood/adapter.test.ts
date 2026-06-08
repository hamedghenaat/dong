import { describe, it, expect } from "vitest";
import { computeInvoice } from "@snappdong/core-domain";
import { adaptBasket, adaptReorder, adaptReorderList, adaptPending, adaptLocalBasket } from "./adapter.js";
import { snappfoodProvider } from "./provider.js";
import { basketSample, basketRichSample, reorderSample, pendingEmptySample } from "./fixtures.js";

describe("adaptBasket (sample #1)", () => {
  it("normalizes and reconciles end-to-end to the basket total", () => {
    const result = adaptBasket(basketSample);
    expect(result.kind).toBe("snapshot");
    if (result.kind !== "snapshot") return;

    const computed = computeInvoice(result.snapshot);
    expect(computed.subtotalGross).toBe(774000);
    expect(computed.itemDiscountTotal).toBe(98000);
    expect(computed.couponDiscountTotal).toBe(33800);
    expect(computed.vatTotal).toBe(0);
    expect(computed.payableTotal).toBe(642200);
    expect(computed.reconciled).toBe(true);
  });

  it("marks basket lines approximate (toppings not itemized)", () => {
    const result = adaptBasket(basketSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.lines.every((l) => l.approximate)).toBe(true);
    expect(result.snapshot.lines).toHaveLength(2);
  });

  it("extracts the coupon percent and cap", () => {
    const result = adaptBasket(basketSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.coupon).toMatchObject({ id: 3372716, percent: 0.05, maxDiscount: 1000000 });
  });

  it("signals empty when there are no products", () => {
    const empty = { status: true, data: { basket: { prices: [], products: [] } } };
    expect(adaptBasket(empty)).toEqual({ kind: "empty", source: "basket" });
  });
});

describe("adaptBasket (rich real payload)", () => {
  it("uses real titles + per-line VAT and reconciles to basket.total", () => {
    const result = adaptBasket(basketRichSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");

    const line = result.snapshot.lines[0]!;
    expect(line.title).toBe("Sample Item A");
    expect(line.vatRate).toBe(0.1);
    expect(line.taxable).toBe(true);
    expect(line.approximate).toBeUndefined();
    // gross = 1×1500000 + 1×11500 topping
    expect(line.grossLineTotal).toBe(1511500);

    const computed = computeInvoice(result.snapshot);
    expect(computed.subtotalGross).toBe(1511500);
    expect(computed.couponDiscountTotal).toBe(75575);
    expect(computed.vatTotal).toBe(143592);
    expect(computed.payableTotal).toBe(1579517);
    expect(computed.reconciled).toBe(true);
  });
});

describe("adaptReorder (sample #6)", () => {
  it("maps rich per-line VAT, discount and folds toppings into the parent line", () => {
    const result = adaptReorder(reorderSample);
    expect(result.kind).toBe("snapshot");
    if (result.kind !== "snapshot") return;

    const { snapshot } = result;
    // One root product; the topping rows fold into it.
    expect(snapshot.lines).toHaveLength(1);
    const line = snapshot.lines[0]!;
    expect(line.vatRate).toBe(0.1);
    expect(line.taxable).toBe(true);
    // gross = 18×550000 + 18×10000 (usedTopping) + 18×15000 (attached add-on)
    expect(line.grossLineTotal).toBe(18 * 550000 + 18 * 10000 + 18 * 15000);
    expect(snapshot.aggregates.vatTotal).toBe(1085280);
    expect(snapshot.aggregates.couponDiscountTotal).toBe(571200);
    expect(snapshot.sharedCharges).toEqual([{ kind: "delivery", label: "هزینه ارسال", amount: 900, vatFree: true }]);
    expect(snapshot.reportedTotal).toBe(11938980);
  });
});

describe("adaptLocalBasket (computed from localStorage, pre-checkout)", () => {
  it("computes per-item final payable from local data + vendor VAT/delivery", () => {
    const basket = {
      vendorCode: "7jrx8m",
      vendorName: "Sample Vendor",
      coupon: { id: 1, percent: 0.05, maxDiscount: 1000000 },
      products: [
        // چلوکباب: 1 × 1,500,000 + نان topping 11,500, no item discount
        { id: 31425111, count: 1, price: 1500000, title: "Sample Item", toppings: [{ id: 1, count: 1, price: 11500 }] },
      ],
    };
    const result = adaptLocalBasket(basket, { id: 443818, tax: 10, deliveryFee: 0 });
    if (result.kind !== "snapshot") throw new Error("expected snapshot");

    const computed = computeInvoice(result.snapshot);
    // gross 1,511,500; coupon 5% = 75,575; taxable base 1,435,925; VAT 10% = 143,592 (rounded)
    expect(computed.subtotalGross).toBe(1511500);
    expect(computed.couponDiscountTotal).toBe(75575);
    expect(computed.vatTotal).toBe(143593); // round(1435925 * 0.10)
    // payable = 1,511,500 - 75,575 + 143,593 = 1,579,518 (±1 of the server's 1,579,517)
    expect(computed.payableTotal).toBe(1579518);
    expect(computed.lines[0]!.title).toBe("Sample Item");
    expect(computed.lines[0]!.approximate).toBe(true);
  });

  it("signals empty when the local basket has no products", () => {
    expect(adaptLocalBasket({ vendorCode: "x", products: [] })).toEqual({ kind: "empty", source: "basket" });
  });
});

describe("adaptReorderList", () => {
  it("returns one snapshot per past order, each tagged source=reorder", () => {
    const snapshots = adaptReorderList(reorderSample);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]!.source).toBe("reorder");
    expect(snapshots[0]!.reportedTotal).toBe(11938980);
  });

  it("returns an empty list when there is no history", () => {
    expect(adaptReorderList({ status: true, data: { orders: [] } })).toEqual([]);
  });

  it("tolerates null numeric fields (couponDiscountAmount, fees, discounts)", () => {
    const raw = {
      status: true,
      data: {
        orders: [
          {
            orderId: 1,
            vendorTitle: "x",
            totalPrice: 110000,
            vatAmount: 10000,
            couponDiscountAmount: null,
            subTotalDiscount: null,
            deliveryFee: null,
            serviceFee: null,
            products: [
              { id: 9, count: 1, title: "p", price: 100000, discount: null, vat: 10, containerPrice: null },
            ],
          },
        ],
      },
    };
    const snapshots = adaptReorderList(raw);
    expect(snapshots).toHaveLength(1);
    // null coupon -> not present in aggregates; null fees -> no shared charges.
    expect(snapshots[0]!.aggregates.couponDiscountTotal).toBeUndefined();
    expect(snapshots[0]!.sharedCharges).toEqual([]);
  });
});

describe("adaptPending (sample #5)", () => {
  it("signals empty when there is no active pending order", () => {
    expect(adaptPending(pendingEmptySample)).toEqual({ kind: "empty", source: "pending" });
  });

  it("tolerates a live pending order with no top-level totalPrice", () => {
    const raw = {
      status: true,
      data: {
        orders: [
          {
            orderId: 7,
            vendorTitle: "Sample Vendor",
            // no totalPrice — live pending orders don't carry it
            vatAmount: 10000,
            products: [{ id: 9, count: 1, title: "p", price: 100000, vat: 10 }],
          },
        ],
      },
    };
    const result = adaptPending(raw);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.reportedTotal).toBeUndefined();
    expect(result.snapshot.lines).toHaveLength(1);
  });

  it("signals empty when the pending order has no line items", () => {
    const raw = {
      status: true,
      data: { orders: [{ orderId: 7, vendorTitle: "Sample Vendor", products: [] }] },
    };
    expect(adaptPending(raw)).toEqual({ kind: "empty", source: "pending" });
  });
});

describe("snappfoodProvider", () => {
  it("matches snappfood.ir URLs only", () => {
    expect(snappfoodProvider.matchesUrl("https://snappfood.ir/restaurant/menu/x")).toBe(true);
    expect(snappfoodProvider.matchesUrl("https://www.snappfood.ir/checkout")).toBe(true);
    expect(snappfoodProvider.matchesUrl("https://example.com")).toBe(false);
    expect(snappfoodProvider.matchesUrl("not a url")).toBe(false);
  });

  it("builds Bearer-authenticated request specs", () => {
    const ctx = { token: "THE_TOKEN", query: { lat: "1", long: "2", UDID: "u" }, basketId: "user-1" };
    const req = snappfoodProvider.basketRequest(ctx);
    expect(req.method).toBe("GET");
    expect(req.url).toContain("/mobile/v2/basket/user-1");
    expect(req.url).toContain("lat=1");
    expect(req.headers.authorization).toBe("Bearer THE_TOKEN");
  });
});
