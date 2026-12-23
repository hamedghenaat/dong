/**
 * SnappFood adapter: raw payload -> normalized `InvoiceSnapshot`.
 *
 * Two shapes, two strategies:
 *  - Basket (thin): per-line data is only id/count/price (toppings NOT itemized),
 *    so we distribute the reported TOTAL_PRICE across lines by listed price and
 *    mark the lines `approximate`. Discounts/coupon/VAT come from the aggregate
 *    `prices[]` entries.
 *  - Reorder / pending (rich): per-line title, vat%, discount and toppings are
 *    present, so lines carry real per-line values; aggregates (vatAmount,
 *    couponDiscountAmount, deliveryFee) drive shared charges and reconciliation.
 *
 * Raw provider data never leaks past this module.
 */

import {
  allocate,
  sum,
  type InvoiceSnapshot,
  type InvoiceLine,
  type CouponInfo,
  type SharedCharge,
} from "@snappdong/core-domain";
import { makeGroupingKey } from "../shared/grouping-key.js";
import type {
  AdaptResult,
  InvoiceSource,
  LocalBasket,
  PendingOrderRef,
  VendorInfo,
} from "../shared/types.js";
import {
  basketResponseSchema,
  reorderResponseSchema,
  pendingOrdersResponseSchema,
  orderDetailResponseSchema,
  type BasketObject,
  type BasketResponse,
  type ReorderOrder,
} from "./schemas.js";

const FALLBACK_VENDOR_NAME = "فروشنده";

function productTitle(product: { productTitle?: string; title?: string }): string | undefined {
  const main = product.productTitle?.trim();
  const variant = product.title?.trim();
  if (main && variant && !variant.startsWith(main)) return `${main} - ${variant}`;
  return main || variant || undefined;
}

// --- Basket -------------------------------------------------------------

/** The basket object, whether SnappFood wrapped it in `data.basket` or sent it flat. */
function unwrapBasket(data: BasketResponse["data"]): BasketObject {
  if ("basket" in data && data.basket) return data.basket as BasketObject;
  return data as BasketObject;
}

export function adaptBasket(raw: unknown): AdaptResult {
  const basket = unwrapBasket(basketResponseSchema.parse(raw).data);
  const prices = basket.prices ?? [];
  const priceOf = (alias: string) => prices.find((p) => p.alias === alias);
  const detailOf = (alias: string) =>
    priceOf("TOTAL_DISCOUNT_PRICE")?.details?.find((d) => d.alias === alias)?.value ?? 0;

  const products = basket.products ?? [];
  if (products.length === 0) return { kind: "empty", source: "basket" };

  const totalPrice = priceOf("TOTAL_PRICE")?.value ?? 0;
  const vatTotal = priceOf("VAT_PRICE")?.value ?? 0;
  const delivery = priceOf("DELIVERY_PRICE")?.value ?? 0;
  const totalDiscount = priceOf("TOTAL_DISCOUNT_PRICE")?.value ?? 0;
  const productDiscount = detailOf("TOTAL_PRODUCT_DISCOUNT");

  // The real basket response carries per-product title, VAT and toppings; the
  // older "thin" shape carries none of that (just id/count/price + aggregates).
  // Detect which we're dealing with and build lines accordingly.
  const isRich = products.some(
    (p) => p.title !== undefined || p.vat !== undefined || p.toppings !== undefined,
  );

  let lines: InvoiceLine[];
  let aggregates: InvoiceSnapshot["aggregates"];

  if (isRich) {
    // Count of unpriced topping units per product (GET basket toppings carry no price).
    const unpricedUnits = products.map((p) =>
      (p.toppings ?? []).reduce((acc, t) => acc + (t.price === undefined ? t.count : 0), 0),
    );
    lines = products.map((p, i) => {
      const title = productTitle(p);
      const toppings = p.toppings ?? [];
      let gross = p.count * p.price;
      // GET reports the product discount per unit, including on hunt baskets.
      let discount = (p.discount ?? 0) * p.count;
      for (const t of toppings) {
        gross += t.count * (t.price ?? 0);
        discount += t.discount ?? 0;
      }
      const vatPercent = p.vat ?? 0;
      return {
        id: `sf-basket-${p.id}-${i}`,
        productId: p.id,
        ...(title ? { title } : {}),
        count: p.count,
        grossLineTotal: gross,
        itemDiscount: discount,
        vatRate: vatPercent / 100,
        // GET omits per-line VAT. Keep these products eligible for weighted
        // discounts and aggregate VAT even when no individual rate is known.
        taxable: p.vat === undefined || vatPercent > 0,
        groupingKey: makeGroupingKey({
          productId: p.id,
          ...(title ? { title } : {}),
          toppings: toppings.map((t) => ({ id: t.id, count: t.count })),
          isSpecial: p.isSpecial ?? false,
          dealProjectCode: p.dealProjectCode ?? null,
          unitPrice: p.price,
        }),
      };
    });
    // Unpriced toppings are missing from the line gross. TOTAL_PRICE is the server's
    // figure for the whole basket, so the shortfall is the unpriced toppings' value.
    // Spread it over the lines that carry them (by units x line count). Never subtract.
    const knownGross = sum(lines.map((l) => l.grossLineTotal));
    const shortfall = totalPrice - knownGross;
    const gapWeights = products.map((p, i) => unpricedUnits[i]! * p.count);
    if (shortfall > 0 && gapWeights.some((w) => w > 0)) {
      const extra = allocate(shortfall, gapWeights);
      lines = lines.map((l, i) =>
        extra[i]! > 0 ? { ...l, grossLineTotal: l.grossLineTotal + extra[i]! } : l,
      );
    }

    // TOTAL_DISCOUNT_PRICE is the authoritative total discount. Per-line product
    // discounts are already on the lines; the remainder is the basket-wide coupon.
    const sumItemDiscount = lines.reduce((acc, l) => acc + (l.itemDiscount ?? 0), 0);
    const couponTotal = Math.max(0, totalDiscount - sumItemDiscount);
    aggregates = { couponDiscountTotal: couponTotal, vatTotal };
  } else {
    // Thin fallback: distribute TOTAL_PRICE across lines by listed base price so
    // line gross sums exactly to TOTAL_PRICE; discounts/VAT come from aggregates.
    const weights = products.map((p) => Math.max(0, p.price * p.count));
    const gross = allocate(totalPrice, weights);
    lines = products.map((p, i) => ({
      id: `sf-basket-${p.id}-${i}`,
      productId: p.id,
      count: p.count,
      grossLineTotal: gross[i]!,
      taxable: true,
      approximate: true,
      groupingKey: makeGroupingKey({
        productId: p.id,
        isSpecial: p.isSpecial ?? false,
        dealProjectCode: p.dealProjectCode ?? null,
        unitPrice: p.price,
      }),
    }));
    aggregates = {
      productDiscountTotal: productDiscount,
      couponDiscountTotal: Math.max(0, totalDiscount - productDiscount),
      vatTotal,
    };
  }

  const sharedCharges: SharedCharge[] =
    delivery > 0 || prices.some((p) => p.alias === "DELIVERY_PRICE")
      ? [{ kind: "delivery", label: "هزینه ارسال", amount: delivery, vatFree: true }]
      : [];
  const serviceFee = priceOf("SERVICE_FEE")?.value ?? 0;
  if (serviceFee > 0) {
    sharedCharges.push({
      kind: "service",
      label: "هزینه خدمات",
      amount: serviceFee,
      vatFree: true,
    });
  }

  const snapshot: InvoiceSnapshot = {
    provider: "snappfood",
    source: "basket",
    vendor: basket.vendor
      ? { id: basket.vendor.id, name: basket.vendor.name || FALLBACK_VENDOR_NAME }
      : { id: 0, name: FALLBACK_VENDOR_NAME },
    currency: "IRT",
    lines,
    sharedCharges,
    aggregates,
    ...(basket.total !== undefined ? { reportedTotal: basket.total } : {}),
    ...(resolveCoupon(basket.coupon_list) ? { coupon: resolveCoupon(basket.coupon_list)! } : {}),
  };
  return { kind: "snapshot", snapshot };
}

function resolveCoupon(couponList: BasketObject["coupon_list"]): CouponInfo | undefined {
  const selected = couponList?.find((c) => c.is_selected || c.is_auto_selected) ?? couponList?.[0];
  const discount = selected?.reward_packet?.basketDiscount;
  if (!selected || !discount) return undefined;
  const coupon: CouponInfo = {};
  if (selected.id !== undefined) coupon.id = selected.id;
  if (discount.type === "percent" && discount.value !== undefined)
    coupon.percent = discount.value / 100;
  if (discount.maxDiscount !== undefined) coupon.maxDiscount = discount.maxDiscount;
  return coupon;
}

// --- Reorder / pending (shared order shape) -----------------------------

function adaptOrder(order: ReorderOrder, source: InvoiceSource): InvoiceSnapshot {
  const products = order.products ?? [];
  const roots = products.filter(
    (p) => p.rootOrderProductId === null || p.rootOrderProductId === undefined,
  );
  const attachedByRoot = new Map<string, typeof products>();
  for (const p of products) {
    if (p.rootOrderProductId === null || p.rootOrderProductId === undefined) continue;
    const key = String(p.rootOrderProductId);
    const list = attachedByRoot.get(key) ?? [];
    list.push(p);
    attachedByRoot.set(key, list);
  }

  // `subTotalDiscount` is the authoritative order-level product-discount total.
  // SnappFood's per-line `discount` fields are per-UNIT components that don't
  // always sum to it (store/cafe orders report 0 per line yet a non-zero
  // subTotalDiscount), so when the aggregate is present we prefer it and let the
  // engine allocate; otherwise we fall back to per-line discounts (× count).
  const useAggregateDiscount = order.subTotalDiscount !== undefined;

  const lines: InvoiceLine[] = roots.map((root, i) => {
    const title = productTitle(root);
    const rootKey = String(root.orderProductId ?? root.id);
    const toppings = root.usedToppings ?? [];
    const addons = attachedByRoot.get(rootKey) ?? [];

    let gross = root.count * root.price;
    let discount = (root.discount ?? 0) * root.count;
    for (const t of toppings) {
      gross += t.count * t.price;
      discount += (t.discount ?? 0) * t.count;
    }
    for (const a of addons) {
      gross += a.count * a.price;
      discount += (a.discount ?? 0) * a.count;
    }

    const vatPercent = root.vat ?? 0;
    return {
      id: `sf-${source}-${rootKey}-${i}`,
      productId: root.id,
      ...(title ? { title } : {}),
      count: root.count,
      grossLineTotal: gross,
      ...(useAggregateDiscount ? {} : { itemDiscount: discount }),
      vatRate: vatPercent / 100,
      taxable: vatPercent > 0,
      groupingKey: makeGroupingKey({
        productId: root.id,
        ...(title ? { title } : {}),
        toppings: [...toppings, ...addons].map((t) => ({ id: t.id, count: t.count })),
        unitPrice: root.price,
      }),
    };
  });

  const sharedCharges: SharedCharge[] = [];
  if ((order.deliveryFee ?? 0) > 0) {
    sharedCharges.push({
      kind: "delivery",
      label: "هزینه ارسال",
      amount: order.deliveryFee!,
      vatFree: true,
    });
  }
  if ((order.serviceFee ?? 0) > 0) {
    sharedCharges.push({
      kind: "service",
      label: "هزینه خدمات",
      amount: order.serviceFee!,
      vatFree: true,
    });
  }
  if ((order.containerPrice ?? 0) > 0) {
    sharedCharges.push({
      kind: "packaging",
      label: "هزینه بسته‌بندی",
      amount: order.containerPrice!,
      vatFree: true,
    });
  }

  return {
    provider: "snappfood",
    source,
    vendor: { id: order.orderId ?? 0, name: order.vendorTitle || FALLBACK_VENDOR_NAME },
    currency: "IRT",
    lines,
    sharedCharges,
    aggregates: {
      ...(order.vatAmount !== undefined ? { vatTotal: order.vatAmount } : {}),
      ...(order.couponDiscountAmount !== undefined
        ? { couponDiscountTotal: order.couponDiscountAmount }
        : {}),
      ...(useAggregateDiscount ? { productDiscountTotal: order.subTotalDiscount } : {}),
    },
    ...(order.totalPrice !== undefined ? { reportedTotal: order.totalPrice } : {}),
    ...(order.orderId !== undefined ? { orderId: order.orderId } : {}),
    ...(order.orderCode ? { orderCode: order.orderCode } : {}),
  };
}

export function adaptReorder(raw: unknown): AdaptResult {
  const orders = reorderResponseSchema.parse(raw).data.orders ?? [];
  if (orders.length === 0) return { kind: "empty", source: "reorder" };
  return { kind: "snapshot", snapshot: adaptOrder(orders[0]!, "reorder") };
}

/**
 * Adapt a reorder/history response into a LIST of past-order snapshots (the
 * reorder page is a list the user picks from). Order is preserved (most recent
 * first, as the API returns them).
 */
export function adaptReorderList(raw: unknown): InvoiceSnapshot[] {
  const orders = reorderResponseSchema.parse(raw).data.orders ?? [];
  return orders.map((o) => adaptOrder(o, "reorder"));
}

// --- Local basket (computed client-side, pre-checkout) ------------------

/**
 * Build an invoice snapshot directly from the frontend (localStorage) basket,
 * for when the server has no basket yet (pre-checkout). This mirrors what the
 * SnappFood PWA computes client-side for its cart preview. Per-line values are
 * real (price, item discount, toppings); VAT rate and delivery come from the
 * captured vendor info. There is no server-reported total, so the result is an
 * estimate (every line is marked `approximate`).
 */
export function adaptLocalBasket(basket: LocalBasket, vendor?: VendorInfo): AdaptResult {
  if (basket.products.length === 0) return { kind: "empty", source: "basket" };

  const vatPercent = vendor?.tax ?? 0;
  const vatRate = vatPercent / 100;

  const lines: InvoiceLine[] = basket.products.map((p, i) => {
    const unitPrice = p.price ?? 0;
    const toppingUnit = (p.toppings ?? []).reduce(
      (acc, t) => acc + (t.price ?? 0) * (t.count || 1),
      0,
    );
    const gross = p.count * (unitPrice + toppingUnit);
    const itemDiscount = p.count * (p.unitDiscount ?? 0);
    return {
      id: `sf-local-${p.id}-${i}`,
      productId: p.id,
      ...(p.title ? { title: p.title } : {}),
      count: p.count,
      grossLineTotal: gross,
      itemDiscount,
      vatRate,
      taxable: vatPercent > 0,
      approximate: true,
      groupingKey: makeGroupingKey({
        productId: p.id,
        ...(p.title ? { title: p.title } : {}),
        toppings: (p.toppings ?? []).map((t) => ({ id: t.id, count: t.count })),
        isSpecial: p.isSpecial ?? false,
        dealProjectCode: p.dealProjectCode ?? null,
        unitPrice,
      }),
    };
  });

  const sharedCharges: SharedCharge[] = [];
  if ((vendor?.deliveryFee ?? 0) > 0) {
    sharedCharges.push({
      kind: "delivery",
      label: "هزینه ارسال",
      amount: vendor!.deliveryFee!,
      vatFree: true,
    });
  }

  let coupon: CouponInfo | undefined;
  if (basket.coupon) {
    coupon = {};
    if (basket.coupon.id !== undefined) coupon.id = basket.coupon.id;
    if (basket.coupon.percent !== undefined) coupon.percent = basket.coupon.percent;
    if (basket.coupon.amount !== undefined) coupon.amount = basket.coupon.amount;
    if (basket.coupon.maxDiscount !== undefined) coupon.maxDiscount = basket.coupon.maxDiscount;
  }

  const snapshot: InvoiceSnapshot = {
    provider: "snappfood",
    source: "basket",
    vendor: { id: vendor?.id ?? 0, name: basket.vendorName || FALLBACK_VENDOR_NAME },
    currency: "IRT",
    lines,
    sharedCharges,
    aggregates: {},
    ...(coupon ? { coupon } : {}),
  };
  return { kind: "snapshot", snapshot };
}

/**
 * Adapt a "pending" payload. The userPendingOrders list carries no line items,
 * so on its own it yields empty (the use-case then fetches the order detail).
 * But the order-follow page fetches getOrderDetailData, which DOES have line
 * items — if we captured that, adapt it directly here.
 */
export function adaptPending(raw: unknown): AdaptResult {
  if (looksLikeOrderDetail(raw)) return adaptOrderDetail(raw);
  return { kind: "empty", source: "pending" };
}

function looksLikeOrderDetail(raw: unknown): boolean {
  return typeof raw === "object" && raw !== null && "products" in raw && "prices" in raw;
}

function toPendingRef(o: {
  orderId: number;
  code?: string;
  vendorCode?: string;
  vendor?: string;
}): PendingOrderRef {
  const ref: PendingOrderRef = { orderId: o.orderId };
  if (o.code) ref.orderCode = o.code;
  if (o.vendorCode) ref.vendorCode = o.vendorCode;
  if (o.vendor) ref.vendorName = o.vendor;
  return ref;
}

/** Read ALL active (not-yet-delivered) orders from the pending list. */
export function parsePendingOrders(raw: unknown): PendingOrderRef[] {
  const orders = pendingOrdersResponseSchema.parse(raw).data.orders ?? [];
  const active = orders.filter((o) => o.isDelivered !== true);
  // If none are explicitly active but orders exist, treat them all as active.
  return (active.length > 0 ? active : orders).map(toPendingRef);
}

/** Read the first active order's identity from the pending list, or null. */
export function parsePendingOrder(raw: unknown): PendingOrderRef | null {
  return parsePendingOrders(raw)[0] ?? null;
}

/**
 * Adapt a full order-detail (getOrderDetailData) response into a snapshot. The
 * detail has per-line price/quantity/discount + toppings, plus an aggregate
 * `prices` block (vatAmount, couponDiscountAmount, fees). VAT is an aggregate
 * here (no per-line rate), so the engine allocates it proportionally; the order
 * total reconciles exactly.
 */
export function adaptOrderDetail(raw: unknown): AdaptResult {
  const detail = orderDetailResponseSchema.parse(raw);
  const products = detail.products ?? [];
  if (products.length === 0) return { kind: "empty", source: "pending" };
  const prices = detail.prices;

  const lines: InvoiceLine[] = products.map((p, i) => {
    const title = productTitle(p);
    const toppings = p.toppings ?? [];
    let gross = p.quantity * p.price;
    let discount = p.productDiscount ?? 0;
    for (const t of toppings) {
      gross += t.quantity * t.price;
      discount += t.productDiscount ?? 0;
    }
    return {
      id: `sf-pending-${p.productVariationId}-${i}`,
      productId: p.productVariationId,
      ...(title ? { title } : {}),
      count: p.quantity,
      grossLineTotal: gross,
      itemDiscount: discount,
      // VAT comes from the aggregate prices.vatAmount, allocated by the engine.
      taxable: true,
      groupingKey: makeGroupingKey({
        productId: p.productVariationId,
        ...(title ? { title } : {}),
        toppings: toppings.map((t) => ({ id: t.productVariationId ?? 0, count: t.quantity })),
        unitPrice: p.price,
      }),
    };
  });

  const sharedCharges: SharedCharge[] = [];
  if ((prices?.deliveryFee ?? 0) > 0) {
    sharedCharges.push({
      kind: "delivery",
      label: "هزینه ارسال",
      amount: prices!.deliveryFee!,
      vatFree: true,
    });
  }
  if ((prices?.serviceFee ?? 0) > 0) {
    sharedCharges.push({
      kind: "service",
      label: "هزینه خدمات",
      amount: prices!.serviceFee!,
      vatFree: true,
    });
  }

  const snapshot: InvoiceSnapshot = {
    provider: "snappfood",
    source: "pending",
    vendor: { id: detail.vendor?.vendorId ?? 0, name: detail.vendor?.name || FALLBACK_VENDOR_NAME },
    currency: "IRT",
    lines,
    sharedCharges,
    aggregates: {
      ...(prices?.vatAmount !== undefined ? { vatTotal: prices.vatAmount } : {}),
      ...(prices?.couponDiscountAmount !== undefined
        ? { couponDiscountTotal: prices.couponDiscountAmount }
        : {}),
    },
    ...(prices?.totalPrice !== undefined ? { reportedTotal: prices.totalPrice } : {}),
    ...(detail.order?.orderId !== undefined ? { orderId: detail.order.orderId } : {}),
    ...(detail.order?.orderCode ? { orderCode: detail.order.orderCode } : {}),
  };
  return { kind: "snapshot", snapshot };
}
