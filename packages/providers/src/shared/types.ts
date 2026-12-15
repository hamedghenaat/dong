/**
 * Shared provider contracts. A provider knows how to (a) recognize its own
 * URLs, (b) describe the HTTP requests needed to read a basket/pending/reorder,
 * and (c) adapt raw responses into the normalized `InvoiceSnapshot`.
 *
 * Crucially, a provider does NOT perform any I/O. The platform layer executes
 * the `RequestSpec` (with the in-memory Bearer token) and feeds the raw JSON
 * back to the provider's adapter. This keeps providers pure and testable.
 */

import type { InvoiceSnapshot } from "@snappdong/core-domain";

/**
 * Transient session context captured from the live page. Holds the Bearer token
 * and the query parameters SnappFood requires. NEVER persisted to storage.
 */
export interface SessionContext {
  /** Bearer token value (without the "Bearer " prefix). */
  token: string;
  /** Extra query parameters observed on real requests (lat, long, UDID, X_ABT, ...). */
  query: Record<string, string>;
  /** Known basket id, when the page exposes one (e.g. "user-10000000443818"). */
  basketId?: string;
  /** Numeric vendor id observed on the page, used to derive the basket id. */
  vendorId?: number;
  /** Map of vendorCode -> numeric vendor id, harvested from vendor-list responses. */
  vendorMap?: Record<string, number>;
  /** Map of vendorCode -> vendor attributes (id, VAT, delivery) for local compute. */
  vendorInfo?: Record<string, VendorInfo>;
  /** Set by the platform when SnappFood's own basket call was seen on this tab: the
   *  server basket is current, so an authenticated GET is exact and beats the local estimate. */
  serverBasketActive?: boolean;
}

/** Order-history parameters. Dates are Gregorian YYYY-MM-DD values. */
export interface HistoryFilters {
  vendorSuperTypeId?: string;
  addressId?: string;
  dateFrom?: string;
  dateTo?: string;
}

/** A declarative HTTP request the platform layer will execute. */
export interface RequestSpec {
  url: string;
  method: "GET" | "POST" | "PUT";
  headers: Record<string, string>;
  body?: string;
}

/** A topping selection inside a local-basket product. */
export interface LocalBasketTopping {
  id: number;
  count: number;
  /** Unit price (rials/toman per the page), present when read from localStorage. */
  price?: number;
  title?: string;
}

/** A product inside the SnappFood frontend basket (read from localStorage). */
export interface LocalBasketProduct {
  id: number;
  count: number;
  toppings: LocalBasketTopping[];
  /** Unit price. */
  price?: number;
  title?: string;
  /** Per-unit item discount amount (localStorage `discount.amount`). */
  unitDiscount?: number;
  isSpecial?: boolean;
  dealProjectCode?: string | null;
}

/** A basket-wide coupon as stored in the frontend basket. */
export interface LocalBasketCoupon {
  id?: number;
  /** Discount as a fraction (e.g. 0.05 for 5%). */
  percent?: number;
  /** Absolute discount amount, when the coupon is a fixed amount. */
  amount?: number;
  maxDiscount?: number;
}

/**
 * The live basket as the SnappFood PWA keeps it in localStorage BEFORE syncing
 * to the server. We rebuild the server "sync" request (the same PUT the app
 * sends) from this, and can also compute the invoice directly from it when the
 * server has no basket yet (pre-checkout).
 */
export interface LocalBasket {
  vendorId?: number;
  vendorCode: string;
  vendorName?: string;
  basketType?: string;
  addressId?: number;
  expeditionType?: string;
  couponId?: number;
  coupon?: LocalBasketCoupon;
  source?: string;
  products: LocalBasketProduct[];
}

/** Vendor attributes captured from vendor-list/detail responses, keyed by code. */
export interface VendorInfo {
  id: number;
  /** VAT percent (e.g. 10). */
  tax?: number;
  /** Delivery fee the user pays (after any pro/coupon discount). */
  deliveryFee?: number;
}

export type InvoiceSource = "basket" | "pending" | "reorder";

/**
 * Identity of the active pending (paid, in-progress) order, parsed from the
 * pending-orders list. Its `orderCode` is used to fetch the full order detail
 * (which carries the line items needed to build a splittable invoice).
 */
export interface PendingOrderRef {
  orderId: number;
  orderCode?: string;
  vendorCode?: string;
  vendorName?: string;
}

/**
 * Result of adapting a raw payload: either a usable snapshot, or an explicit
 * "empty" signal (e.g. no active basket / no pending order) so the use-case can
 * fall through to the next source.
 */
export type AdaptResult =
  | { kind: "snapshot"; snapshot: InvoiceSnapshot }
  | { kind: "empty"; source: InvoiceSource };

export interface Provider {
  id: string;
  /** True when this provider handles the given page URL. */
  matchesUrl(url: string): boolean;
  /** True when a known server basket should take priority over a local estimate. */
  isBasketPage?(url: string): boolean;
  basketVendorCode?(url: string): string | undefined;
  /** Build the read request, or return null if no specific basket is known. */
  basketRequest(ctx: SessionContext): RequestSpec | null;
  /** A lookup for a previously known basket can fail after it is removed. */
  isMissingBasketError?(error: unknown): boolean;
  /**
   * Build the request that syncs a local (frontend) basket to the server and
   * returns the computed basket — the same PUT the PWA sends on cart-open.
   * Optional: providers without a frontend basket cache omit this.
   */
  basketSyncRequest?(ctx: SessionContext, basket: LocalBasket): RequestSpec;
  /** Build the request to read pending orders. */
  pendingRequest(ctx: SessionContext): RequestSpec;
  /**
   * Build the request to read a single order's full detail by its order code.
   * Used to fetch line items for the active pending order (the pending list has
   * none). Optional: providers without a separate detail endpoint omit it.
   */
  orderDetailRequest?(ctx: SessionContext, orderCode: string): RequestSpec;
  /** Build the request to read reorder/history data (paginated, 0-based page). */
  reorderRequest(ctx: SessionContext, page?: number, filters?: HistoryFilters): RequestSpec;
  historyAddressesRequest?(ctx: SessionContext): RequestSpec;
  historyAddresses?(raw: unknown): { id: string; label: string }[];
  /** Adapt a raw response for the given source into the normalized model. */
  adapt(source: InvoiceSource, raw: unknown): AdaptResult;
  /**
   * Parse the pending-orders list into the active order's identity, or null when
   * there is no active order. Optional.
   */
  parsePendingOrder?(raw: unknown): PendingOrderRef | null;
  /** Parse ALL active (in-progress) orders from the pending list. Optional. */
  parsePendingOrders?(raw: unknown): PendingOrderRef[];
  /** Adapt a full order-detail response into a snapshot. Optional. */
  adaptOrderDetail?(raw: unknown): AdaptResult;
  /** Adapt a reorder/history response into a list of past-order snapshots. */
  adaptReorderList(raw: unknown): InvoiceSnapshot[];
  /**
   * localStorage key holding the provider's frontend basket, if it keeps one.
   * The platform reads this key from the page and passes the value to
   * `parseLocalBasket`.
   */
  localBasketStorageKey?: string;
  /** Parse the raw localStorage value into a normalized local basket, or null. */
  parseLocalBasket?(raw: string | null, vendorCode?: string): LocalBasket | null;
  /** Compute an invoice snapshot directly from the local basket (pre-checkout). */
  adaptLocalBasket?(basket: LocalBasket, vendor?: VendorInfo): AdaptResult;
}
