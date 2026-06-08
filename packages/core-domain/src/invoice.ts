/**
 * Provider-agnostic normalized invoice model.
 *
 * Every provider adapter (SnappFood today, others later) must transform its raw
 * payload into an `InvoiceSnapshot`. The billing engine consumes ONLY this model
 * and never sees raw provider data.
 */

import type { Money } from "./money.js";

/** Display currency. SnappFood integers are treated as Toman. */
export type Currency = "IRT";

export interface VendorRef {
  id: number | string;
  name: string;
}

/**
 * A single invoice line. For SnappFood this is one product (with its toppings
 * folded in). `count` quantities of an identical configuration are represented
 * as ONE line and can be expanded into individual units during a split.
 */
export interface InvoiceLine {
  /** Stable identifier for this line within the snapshot. */
  id: string;
  productId: number | string;
  /** Human title; may be absent (e.g. the thin basket response). */
  title?: string;
  count: number;
  /** Gross total for the whole line (all units, toppings included), before any discount. */
  grossLineTotal: Money;
  /**
   * Per-line discount when the provider itemizes it (e.g. reorder). When this is
   * `undefined` on every line, the engine instead allocates
   * `aggregates.productDiscountTotal` proportionally. Set to a number (possibly 0)
   * to opt a snapshot into the per-line path.
   */
  itemDiscount?: Money;
  /** VAT rate as a fraction (e.g. 0.1). Used only as a fallback when no aggregate VAT is provided. */
  vatRate?: number;
  /** Whether this line is part of the VAT base. */
  taxable: boolean;
  /** Equality key: identical config groups into one line. */
  groupingKey: string;
  /** True when the line gross is an approximation (e.g. basket toppings not itemized). */
  approximate?: boolean;
}

export type SharedChargeKind = "delivery" | "service" | "packaging" | "other";

/** A charge shared by everyone on the order (delivery, service fee, ...). */
export interface SharedCharge {
  kind: SharedChargeKind;
  /** Farsi/display label. */
  label: string;
  amount: Money;
  /** Delivery and most service fees are VAT-free. */
  vatFree: boolean;
}

/**
 * Basket coupon. The adapter resolves to an explicit `amount` whenever the
 * provider reports one; `percent`/`maxDiscount` are kept for transparency and as
 * a compute fallback.
 */
export interface CouponInfo {
  id?: number | string;
  amount?: Money;
  percent?: number;
  maxDiscount?: Money;
}

/**
 * Provider-reported aggregate totals, used when per-line data is missing (the
 * thin basket response). Each is optional.
 */
export interface InvoiceAggregates {
  productDiscountTotal?: Money;
  couponDiscountTotal?: Money;
  vatTotal?: Money;
}

export interface InvoiceSnapshot {
  provider: string;
  source: "basket" | "pending" | "reorder";
  vendor: VendorRef;
  currency: Currency;
  lines: InvoiceLine[];
  sharedCharges: SharedCharge[];
  coupon?: CouponInfo;
  aggregates: InvoiceAggregates;
  /** Provider's stated final payable total, used for reconciliation when present. */
  reportedTotal?: Money;
  /** Order identity (reorder/pending snapshots). Used to de-dupe active vs history. */
  orderId?: number | string;
  orderCode?: string;
}
