import { describe, it, expect } from "vitest";
import { computeInvoice } from "@snappdong/core-domain";
import {
  adaptBasket,
  adaptReorder,
  adaptReorderList,
  adaptPending,
  adaptOrderDetail,
  parsePendingOrder,
  parsePendingOrders,
  adaptLocalBasket,
} from "./adapter.js";
import { snappfoodProvider } from "./provider.js";
import {
  basketSample,
  basketRichSample,
  basketFlatGetSample,
  basketToppingGetSample,
  reorderSample,
  pendingEmptySample,
  pendingActiveSample,
  orderDetailSample,
} from "./fixtures.js";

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
    expect(result.snapshot.coupon).toMatchObject({
      id: 3372716,
      percent: 0.05,
      maxDiscount: 1000000,
    });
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

describe("adaptBasket (flat GET shape, live capture)", () => {
  it("reads the flat basket object and reconciles to the server total (golden)", () => {
    const result = adaptBasket(basketFlatGetSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");

    const computed = computeInvoice(result.snapshot);
    expect(computed.subtotalGross).toBe(659500);
    expect(computed.itemDiscountTotal).toBe(164875);
    expect(computed.vatTotal).toBe(51362);
    expect(computed.payableTotal).toBe(572487);
    expect(computed.reconciled).toBe(true);
  });

  it("adds the service fee as a shared charge alongside delivery", () => {
    const result = adaptBasket(basketFlatGetSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.sharedCharges).toEqual([
      { kind: "delivery", label: "هزینه ارسال", amount: 19000, vatFree: true },
      { kind: "service", label: "هزینه خدمات", amount: 7500, vatFree: true },
    ]);
    expect(result.snapshot.reportedTotal).toBe(572487);
  });
});

describe("adaptBasket (GET with an unpriced required topping)", () => {
  it("spreads the topping value over the line so line gross equals TOTAL_PRICE", () => {
    const result = adaptBasket(basketToppingGetSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");

    expect(result.snapshot.lines).toHaveLength(1);
    expect(result.snapshot.lines[0]!.grossLineTotal).toBe(970000);
    expect(result.snapshot.lines[0]!.approximate).toBeUndefined();
  });

  it("reconciles to the server total: payableTotal 1124000", () => {
    const result = adaptBasket(basketToppingGetSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");

    const computed = computeInvoice(result.snapshot);
    expect(computed.payableTotal).toBe(1124000);
    expect(computed.reconciled).toBe(true);
    expect(computed.reconciliationDelta).toBe(0);
  });

  it("accepts a coupon with basketDiscount: null and yields no coupon", () => {
    const result = adaptBasket(basketToppingGetSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.coupon).toBeUndefined();
  });

  it("accepts a coupon with reward_packet: null and yields no coupon", () => {
    const raw = structuredClone(basketToppingGetSample) as unknown as {
      data: { coupon_list: Array<{ reward_packet: unknown }> };
    };
    raw.data.coupon_list[0]!.reward_packet = null;
    const result = adaptBasket(raw);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.coupon).toBeUndefined();
    expect(computeInvoice(result.snapshot).payableTotal).toBe(1124000);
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
    expect(snapshot.sharedCharges).toEqual([
      { kind: "delivery", label: "هزینه ارسال", amount: 900, vatFree: true },
    ]);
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
        {
          id: 31425111,
          count: 1,
          price: 1500000,
          title: "Sample Item",
          toppings: [{ id: 1, count: 1, price: 11500 }],
        },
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
    expect(adaptLocalBasket({ vendorCode: "x", products: [] })).toEqual({
      kind: "empty",
      source: "basket",
    });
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
              {
                id: 9,
                count: 1,
                title: "p",
                price: 100000,
                discount: null,
                vat: 10,
                containerPrice: null,
              },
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

  it("reconciles store/cafe orders that report discounts at the order level", () => {
    // These orders report the product discount via order-level `subTotalDiscount`
    // (per-line `discount` is 0) and packaging via order-level `containerPrice` —
    // both must be applied for the per-item total to match SnappFood's totalPrice.
    const raw = {
      status: true,
      data: {
        orders: [
          {
            orderId: 900000003,
            orderCode: "ordcode4",
            vendorTitle: "کافه کتاب",
            totalPrice: 137800,
            vatAmount: 0,
            subTotalDiscount: 150000, // discount lives here, NOT on the line
            couponDiscountAmount: 22500,
            deliveryFee: 7300,
            serviceFee: 3000,
            containerPrice: 0,
            products: [
              {
                id: 31982005,
                rootOrderProductId: null,
                count: 1,
                price: 300000,
                discount: 0,
                vat: 0,
              },
            ],
          },
          {
            orderId: 900000004,
            orderCode: "ordcode3",
            vendorTitle: "بربری",
            totalPrice: 92100,
            vatAmount: 0,
            subTotalDiscount: 0,
            couponDiscountAmount: null,
            deliveryFee: 35100,
            serviceFee: 10000,
            containerPrice: 7000, // packaging lives at the order level
            products: [
              {
                id: 29916582,
                rootOrderProductId: null,
                count: 2,
                price: 20000,
                discount: 0,
                vat: 0,
              },
            ],
          },
        ],
      },
    };
    const snapshots = adaptReorderList(raw);
    expect(snapshots).toHaveLength(2);
    for (const s of snapshots) {
      const computed = computeInvoice(s);
      expect(computed.reconciled).toBe(true);
      expect(computed.payableTotal).toBe(s.reportedTotal);
    }
  });
});

describe("adaptPending", () => {
  it("signals empty for the pending list (no line items to compute from)", () => {
    expect(adaptPending(pendingEmptySample)).toEqual({ kind: "empty", source: "pending" });
    expect(adaptPending(pendingActiveSample)).toEqual({ kind: "empty", source: "pending" });
  });

  it("adapts a captured order-detail payload directly", () => {
    const result = adaptPending(orderDetailSample);
    expect(result.kind).toBe("snapshot");
    if (result.kind !== "snapshot") return;
    expect(result.snapshot.source).toBe("pending");
  });
});

describe("parsePendingOrder", () => {
  it("reads the active order's code/vendor from the pending list", () => {
    expect(parsePendingOrder(pendingActiveSample)).toEqual({
      orderId: 900000001,
      orderCode: "smplcode",
      vendorCode: "smplvc",
      vendorName: "Sample Vendor",
    });
  });

  it("returns null when there is no active order", () => {
    expect(parsePendingOrder(pendingEmptySample)).toBeNull();
  });

  it("parsePendingOrders returns every active order", () => {
    const raw = {
      status: true,
      data: {
        orders: [
          { orderId: 1, code: "a", isDelivered: false },
          { orderId: 2, code: "b", isDelivered: false },
          { orderId: 3, code: "c", isDelivered: true },
        ],
      },
    };
    expect(parsePendingOrders(raw).map((r) => r.orderId)).toEqual([1, 2]);
    expect(parsePendingOrders(pendingEmptySample)).toEqual([]);
  });

  it("skips a delivered order", () => {
    const raw = { status: true, data: { orders: [{ orderId: 1, code: "x", isDelivered: true }] } };
    // the only order is delivered -> falls back to it (still returned), but a
    // mix prefers the active one
    const mixed = {
      status: true,
      data: {
        orders: [
          { orderId: 1, code: "delivered", isDelivered: true },
          { orderId: 2, code: "active", isDelivered: false },
        ],
      },
    };
    expect(parsePendingOrder(raw)?.orderId).toBe(1);
    expect(parsePendingOrder(mixed)?.orderId).toBe(2);
  });
});

describe("adaptOrderDetail (getOrderDetailData)", () => {
  it("combines the human product title with its variant when both are present", () => {
    const result = adaptOrderDetail({
      ...orderDetailSample,
      products: [
        {
          ...orderDetailSample.products[0],
          productTitle: "مرغ ۲ تکه سوخاری",
          title: "نرمال",
        },
      ],
    });
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.lines[0]!.title).toBe("مرغ ۲ تکه سوخاری - نرمال");
  });

  it("computes per-item final payable and reconciles to the order total", () => {
    const result = adaptOrderDetail(orderDetailSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");

    const line = result.snapshot.lines[0]!;
    expect(line.title).toBe("Sample Item A");
    // gross = 1×435000 + 1×19000 topping
    expect(line.grossLineTotal).toBe(454000);
    expect(line.itemDiscount).toBe(21750);

    const computed = computeInvoice(result.snapshot);
    expect(computed.subtotalGross).toBe(454000);
    expect(computed.itemDiscountTotal).toBe(21750);
    expect(computed.couponDiscountTotal).toBe(21613);
    expect(computed.vatTotal).toBe(41063);
    expect(computed.payableTotal).toBe(451700);
    expect(computed.reconciled).toBe(true);
  });

  it("tags the snapshot with the order id and code", () => {
    const result = adaptOrderDetail(orderDetailSample);
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.orderId).toBe(900000001);
    expect(result.snapshot.orderCode).toBe("smplcode");
  });

  it("signals empty when the order detail has no products", () => {
    expect(adaptOrderDetail({ prices: { totalPrice: 0 }, products: [] })).toEqual({
      kind: "empty",
      source: "pending",
    });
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
    const ctx = {
      token: "THE_TOKEN",
      query: { lat: "1", long: "2", UDID: "u" },
      basketId: "user-1",
    };
    const req = snappfoodProvider.basketRequest(ctx)!;
    expect(req.method).toBe("GET");
    expect(req.url).toContain("/mobile/v2/basket/user-1");
    expect(req.url).toContain("lat=1");
    expect(req.headers.authorization).toBe("Bearer THE_TOKEN");
  });
});

it("applies per-unit product discounts before allocating the hunt benefit by net price", () => {
  const result = adaptBasket({
    status: true,
    data: {
      products: [
        { id: 1, count: 1, price: 696000, discount: 69600, toppings: [] },
        { id: 2, count: 2, price: 849000, discount: 84900, toppings: [] },
      ],
      prices: [
        { alias: "TOTAL_PRICE", value: 2394000 },
        { alias: "DELIVERY_PRICE", value: 84000 },
        { alias: "VAT_PRICE", value: 0 },
        {
          alias: "TOTAL_DISCOUNT_PRICE",
          value: 670320,
          details: [
            { alias: "TOTAL_PRODUCT_DISCOUNT", value: 239400 },
            { alias: "GEM_BENEFIT", value: 430920 },
          ],
        },
      ],
      total: 1807680,
    },
  });
  if (result.kind !== "snapshot") throw new Error("expected snapshot");
  expect(computeInvoice(result.snapshot)).toMatchObject({
    lines: [
      { itemDiscount: 69600, couponDiscount: 125280, payable: 501120 },
      { itemDiscount: 169800, couponDiscount: 305640, payable: 1222560 },
    ],
    payableTotal: 1807680,
    reconciled: true,
  });
});
