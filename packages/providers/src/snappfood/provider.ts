/**
 * The SnappFood provider. Recognizes snappfood.ir URLs, builds the read
 * requests (Bearer token only — the platform layer fetches with
 * `credentials: 'omit'` so no cookies are sent), and delegates adaptation to the
 * pure adapter functions.
 */

import type {
  Provider,
  HistoryFilters,
  RequestSpec,
  SessionContext,
  InvoiceSource,
  AdaptResult,
  LocalBasket,
  PendingOrderRef,
  VendorInfo,
} from "../shared/types.js";
import type { InvoiceSnapshot } from "@snappdong/core-domain";
import {
  adaptBasket,
  adaptPending,
  adaptOrderDetail,
  adaptReorder,
  adaptReorderList,
  adaptLocalBasket,
  parsePendingOrder,
  parsePendingOrders,
} from "./adapter.js";
import { historyAddresses } from "./history.js";
import { parseLocalBasket } from "./local-basket.js";

const ORIGIN = "https://snappfood.ir";

/** Basket ids are letters, digits and hyphens only. Anything else is ignored. */
const BASKET_ID_RE = /^[A-Za-z0-9-]{1,64}$/;

/** Default query params SnappFood expects; real per-session params override these. */
const DEFAULT_QUERY: Record<string, string> = {
  optionalClient: "PWA",
  client: "PWA",
  deviceType: "PWA",
  appVersion: "6.0.0",
  Bonyan: "true",
};

/**
 * Query params that belong to a SPECIFIC request the page happened to make
 * (e.g. clicking "reorder" on one order sends `orderCode`, a paged list sends
 * `page`/`page_size`). The page hook captures the whole query string of every
 * observed request, so these leak into `ctx.query`. If we let them through, a
 * stale `orderCode` would turn our reorder *list* request into a single-order
 * one (count: 0) — the "سفارشات قبلی" page would collapse to one order. Each
 * request supplies its own values via `extra`, so we always drop these from the
 * captured session query.
 */
const ENDPOINT_PARAMS = new Set([
  "orderCode",
  "vendorSuperTypeId",
  "superTypeId",
  "addressId",
  "dateFrom",
  "dateTo",
  "page",
  "page_size",
  "split_page",
  "reOrderNewVersion",
  "fullResponse",
  "code",
  "vendorCode",
]);

function buildUrl(path: string, ctx: SessionContext, extra: Record<string, string> = {}): string {
  const sessionQuery = Object.fromEntries(
    Object.entries(ctx.query ?? {}).filter(([key]) => !ENDPOINT_PARAMS.has(key)),
  );
  const params = new URLSearchParams({ ...DEFAULT_QUERY, ...sessionQuery, ...extra });
  return `${ORIGIN}${path}?${params.toString()}`;
}

function baseHeaders(ctx: SessionContext): Record<string, string> {
  return {
    accept: "application/json, text/plain, */*",
    authorization: `Bearer ${ctx.token}`,
    "x-is-bonyan": "true",
  };
}

/** Decode the `userId` claim from a JWT without verifying it (read-only use). */
export function decodeUserId(token: string): string | undefined {
  try {
    const payload = token.split(".")[1];
    if (!payload) return undefined;
    const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as { userId?: string | number };
    return json.userId !== undefined ? String(json.userId) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resolve the basket-id path segment. Prefer one captured from the page; else
 * derive it deterministically as `user-{userId}{vendorId}` (the same scheme the
 * SnappFood PWA uses). The vendor id is taken from (in order): the vendorMap
 * entry for the given vendorCode, then the single observed vendorId. Returns
 * undefined when it can't be determined.
 */
export function resolveBasketId(ctx: SessionContext, vendorCode?: string): string | undefined {
  if (ctx.basketId && BASKET_ID_RE.test(ctx.basketId)) return ctx.basketId;
  const userId = decodeUserId(ctx.token);
  if (!userId) return undefined;
  const vendorId =
    (vendorCode !== undefined ? ctx.vendorMap?.[vendorCode] : undefined) ?? ctx.vendorId;
  if (vendorId !== undefined) return `user-${userId}${vendorId}`;
  return undefined;
}

export const snappfoodProvider: Provider = {
  id: "snappfood",

  matchesUrl(url: string): boolean {
    try {
      return new URL(url).hostname.endsWith("snappfood.ir");
    } catch {
      return false;
    }
  },

  isBasketPage(url: string): boolean {
    const { pathname } = new URL(url);
    return pathname === "/basket" || pathname === "/basket/";
  },

  basketVendorCode(url: string) {
    const page = new URL(url);
    if (this.isBasketPage?.(url)) return page.searchParams.get("code") || undefined;
    return page.pathname.match(/\/menu\/[^/]+-r-([a-z0-9]+)\/?$/i)?.[1];
  },

  isMissingBasketError(error: unknown): boolean {
    // SnappFood rejects reads of a removed basket with 400. Only callers
    // handling an individual basket GET should use this classification.
    return error instanceof Error && error.message === "HTTP 400";
  },

  basketRequest(ctx: SessionContext): RequestSpec | null {
    const id = resolveBasketId(ctx);
    // The collection endpoint rejects GET (405). Only individual baskets are readable.
    if (!id) return null;
    const path = `/mobile/v2/basket/${encodeURIComponent(id)}`;
    return {
      url: buildUrl(path, ctx, { fullResponse: "true" }),
      method: "GET",
      headers: baseHeaders(ctx),
    };
  },

  basketSyncRequest(ctx: SessionContext, basket: LocalBasket): RequestSpec {
    const id = resolveBasketId(ctx, basket.vendorCode);
    const path = id ? `/mobile/v2/basket/${encodeURIComponent(id)}` : "/mobile/v2/basket/";
    // Same action sequence the PWA sends when you open your cart. clearProducts
    // then setProducts makes the server basket exactly match the local one.
    const actions: Array<{ action: string; argument: unknown }> = [
      { action: "clearProducts", argument: null },
    ];
    for (const p of basket.products) {
      actions.push({
        action: "setProducts",
        argument: {
          id: p.id,
          count: p.count,
          toppings: p.toppings.map((t) => ({ id: t.id, count: t.count })),
        },
      });
    }
    if (basket.expeditionType) {
      actions.push({
        action: "setExpeditionType",
        argument: { expedition_type: basket.expeditionType },
      });
    }
    actions.push({ action: "setVendor", argument: { vendor_code: basket.vendorCode } });
    actions.push({ action: "setSource", argument: { source: basket.source ?? "PWA" } });
    if (basket.addressId !== undefined) {
      actions.push({ action: "setAddress", argument: { address_id: basket.addressId } });
    }
    if (basket.couponId !== undefined) {
      actions.push({ action: "setCoupon", argument: { coupon_id: basket.couponId } });
    }
    actions.push({ action: "setType", argument: { type: basket.basketType ?? "normal" } });

    return {
      url: buildUrl(path, ctx, { fullResponse: "true" }),
      method: "PUT",
      headers: { ...baseHeaders(ctx), "content-type": "application/json" },
      body: JSON.stringify({ actions }),
    };
  },

  pendingRequest(ctx: SessionContext): RequestSpec {
    return {
      url: buildUrl("/mobile/v1/order/userPendingOrders", ctx, {
        reOrderNewVersion: "true",
        split_page: "0",
      }),
      method: "GET",
      headers: baseHeaders(ctx),
    };
  },

  orderDetailRequest(ctx: SessionContext, orderCode: string): RequestSpec {
    return {
      url: buildUrl("/mobile/v3/order/getOrderDetailData", ctx, { orderCode }),
      method: "GET",
      headers: baseHeaders(ctx),
    };
  },

  historyAddresses,
  historyAddressesRequest(ctx: SessionContext): RequestSpec {
    return {
      url: buildUrl("/mobile/v4/user/user-addresses", ctx),
      method: "GET",
      headers: baseHeaders(ctx),
    };
  },

  reorderRequest(ctx: SessionContext, page = 0, filters: HistoryFilters = {}): RequestSpec {
    return {
      url: buildUrl("/mobile/v1/order/reorder", ctx, {
        ...(filters.vendorSuperTypeId && { vendorSuperTypeId: filters.vendorSuperTypeId }),
        ...(filters.addressId && { addressId: filters.addressId }),
        ...(filters.dateFrom && { dateFrom: filters.dateFrom }),
        ...(filters.dateTo && { dateTo: filters.dateTo }),
        reOrderNewVersion: "true",
        split_page: "0",
        page: String(page),
        page_size: "10",
      }),
      method: "GET",
      headers: baseHeaders(ctx),
    };
  },

  adapt(source: InvoiceSource, raw: unknown): AdaptResult {
    switch (source) {
      case "basket":
        return adaptBasket(raw);
      case "pending":
        return adaptPending(raw);
      case "reorder":
        return adaptReorder(raw);
    }
  },

  parsePendingOrder(raw: unknown): PendingOrderRef | null {
    return parsePendingOrder(raw);
  },

  parsePendingOrders(raw: unknown): PendingOrderRef[] {
    return parsePendingOrders(raw);
  },

  adaptOrderDetail(raw: unknown): AdaptResult {
    return adaptOrderDetail(raw);
  },

  adaptReorderList(raw: unknown): InvoiceSnapshot[] {
    return adaptReorderList(raw);
  },

  localBasketStorageKey: "persist:root",

  parseLocalBasket,

  adaptLocalBasket(basket: LocalBasket, vendor?: VendorInfo): AdaptResult {
    return adaptLocalBasket(basket, vendor);
  },
};
