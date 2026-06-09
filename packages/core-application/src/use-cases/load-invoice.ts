/**
 * Load-invoice use-case.
 *
 * Orchestrates: pick provider by URL -> get session -> try sources in the order
 * the "current order" actually lives in the SnappFood lifecycle:
 *   1. local basket   — the frontend cart kept in the page's localStorage
 *                       (where it lives BEFORE checkout)
 *   2. server basket  — a basket payload captured from the page, else an
 *                       authenticated GET (exists during/after checkout)
 *   3. pending order  — a paid, in-progress order. The pending list has no line
 *                       items, so we read the active order's code and fetch its
 *                       full detail (getOrderDetailData) to build the invoice.
 * Each result is adapted and run through the pure billing engine, then returned
 * as a discriminated result the UI maps directly onto its state machine.
 *
 * Reorder is intentionally NOT part of the automatic fallback (it is history,
 * not an active order); it is exposed separately for the history picker.
 */

import { computeInvoice, type ComputedInvoice, type InvoiceSnapshot } from "@snappdong/core-domain";
import type { InvoiceSource, Provider, SessionContext } from "@snappdong/providers";
import type {
  ProviderResolver,
  RequestExecutor,
  SessionContextProvider,
  CapturedPayloadProvider,
  PageLocalStorageReader,
} from "../ports.js";

export interface LoadInvoiceDeps {
  resolveProvider: ProviderResolver;
  session: SessionContextProvider;
  executor: RequestExecutor;
  /** Optional source of payloads captured passively from the page (basket PUT). */
  payloads?: CapturedPayloadProvider;
  /** Optional reader for the page's own localStorage (the frontend basket). */
  localStorage?: PageLocalStorageReader;
}

/** A resolved order (snapshot + its computed invoice). */
export interface OrderEntry {
  snapshot: InvoiceSnapshot;
  computed: ComputedInvoice;
}

export type LoadInvoiceResult =
  | { status: "unsupported-site" }
  | { status: "not-authenticated" }
  | { status: "no-active-order" }
  | {
      status: "snapshot-ready";
      source: InvoiceSource;
      snapshot: InvoiceSnapshot;
      computed: ComputedInvoice;
    }
  // More than one active (paid, in-progress) order — the UI shows a picker.
  | { status: "multiple-pending"; orders: OrderEntry[] }
  | { status: "error"; message: string };

export async function loadInvoice(
  deps: LoadInvoiceDeps,
  pageUrl: string,
): Promise<LoadInvoiceResult> {
  const provider = deps.resolveProvider(pageUrl);
  if (!provider) return { status: "unsupported-site" };

  let ctx;
  try {
    ctx = await deps.session.get();
  } catch (err) {
    return { status: "error", message: errorMessage(err) };
  }
  const token = ctx?.token;

  const ready = (source: InvoiceSource, snapshot: InvoiceSnapshot): LoadInvoiceResult => ({
    status: "snapshot-ready",
    source,
    snapshot,
    computed: computeInvoice(snapshot),
  });

  // A failure on one source must NOT abort the flow — fall through to the next.
  let lastError: string | undefined;
  let gotData = false; // captured or fetched a raw payload for at least one source

  // 1. Server basket captured passively from the page — the response to the
  //    PWA's own basket call (the PUT it fires on every add-to-cart, status 200).
  //    This is the exact, reconciling basket, so it wins over the local estimate.
  if (deps.payloads) {
    let raw: unknown = null;
    try {
      raw = await deps.payloads.get("basket");
    } catch {
      raw = null;
    }
    if (raw != null) {
      gotData = true;
      try {
        const result = provider.adapt("basket", raw);
        if (result.kind === "snapshot") return ready("basket", result.snapshot);
        lastError = undefined; // empty: basket was cleared, keep going
      } catch (err) {
        lastError = errorMessage(err);
      }
    }
  }

  // 2. Local basket (the frontend cart in localStorage). Used when we haven't yet
  //    captured a server basket response; it's an estimate but needs no network.
  const local = await computeLocalBasket(provider, deps, ctx);
  if (local) return ready("basket", local);

  // 3. Server basket GET fallback (authenticated).
  if (ctx && token) {
    try {
      const raw = await deps.executor.execute(provider.basketRequest(ctx));
      gotData = true;
      const result = provider.adapt("basket", raw);
      if (result.kind === "snapshot") return ready("basket", result.snapshot);
      lastError = undefined;
    } catch (err) {
      lastError = errorMessage(err);
    }
  }

  // 4. Pending (paid, in-progress) orders -> fetch each one's full detail. One
  //    active order shows directly; several show a picker.
  const pending = await loadPendingOrders(provider, deps, ctx, token);
  if (pending.entries.length === 1) return ready("pending", pending.entries[0]!.snapshot);
  if (pending.entries.length > 1) return { status: "multiple-pending", orders: pending.entries };
  if (pending.gotData) {
    gotData = true;
    lastError = pending.error;
  }

  if (lastError !== undefined) return { status: "error", message: lastError };
  // Couldn't even attempt anything (no token, nothing captured) -> not authenticated.
  if (!token && !gotData) return { status: "not-authenticated" };
  return { status: "no-active-order" };
}

function toEntry(snapshot: InvoiceSnapshot): OrderEntry {
  return { snapshot, computed: computeInvoice(snapshot) };
}

/**
 * Resolve every active pending order's invoice: take a captured order-detail
 * payload if present, otherwise read the pending list and fetch each active
 * order's full detail. Returns whether any data was seen and any error.
 */
async function loadPendingOrders(
  provider: Provider,
  deps: LoadInvoiceDeps,
  ctx: SessionContext | null,
  token: string | undefined,
): Promise<{ entries: OrderEntry[]; gotData: boolean; error?: string }> {
  // The order-follow page fetches getOrderDetailData; if we captured it, use it.
  if (deps.payloads) {
    let raw: unknown = null;
    try {
      raw = await deps.payloads.get("pending");
    } catch {
      raw = null;
    }
    if (raw != null) {
      try {
        const result = provider.adapt("pending", raw);
        if (result.kind === "snapshot")
          return { entries: [toEntry(result.snapshot)], gotData: true };
      } catch {
        // not an order-detail payload; fall through to a live fetch
      }
    }
  }

  if (!ctx || !token) return { entries: [], gotData: false };
  if (!provider.parsePendingOrders || !provider.orderDetailRequest || !provider.adaptOrderDetail) {
    return { entries: [], gotData: false };
  }

  let pendingRaw: unknown;
  try {
    pendingRaw = await deps.executor.execute(provider.pendingRequest(ctx));
  } catch (err) {
    return { entries: [], gotData: true, error: errorMessage(err) };
  }

  let refs;
  try {
    refs = provider.parsePendingOrders(pendingRaw).filter((r) => r.orderCode);
  } catch (err) {
    return { entries: [], gotData: true, error: errorMessage(err) };
  }
  if (refs.length === 0) return { entries: [], gotData: true };

  const detailRequest = provider.orderDetailRequest;
  const adaptDetail = provider.adaptOrderDetail;
  const resolved = await Promise.all(
    refs.map(async (ref) => {
      try {
        const detailRaw = await deps.executor.execute(detailRequest(ctx, ref.orderCode!));
        const result = adaptDetail(detailRaw);
        return result.kind === "snapshot" ? toEntry(result.snapshot) : null;
      } catch {
        return null;
      }
    }),
  );
  return { entries: resolved.filter((e): e is OrderEntry => e !== null), gotData: true };
}

/**
 * Compute an invoice from the frontend (localStorage) basket, for when the
 * server has no basket yet. Returns null when there is no local basket or the
 * provider can't compute one.
 */
async function computeLocalBasket(
  provider: Provider,
  deps: LoadInvoiceDeps,
  ctx: SessionContext | null,
): Promise<InvoiceSnapshot | null> {
  if (!deps.localStorage || !provider.parseLocalBasket || !provider.adaptLocalBasket) return null;
  if (!provider.localBasketStorageKey) return null;
  let raw: string | null;
  try {
    raw = await deps.localStorage.read(provider.localBasketStorageKey);
  } catch {
    return null;
  }
  const basket = provider.parseLocalBasket(raw);
  if (!basket || basket.products.length === 0) return null;
  const vendor = ctx?.vendorInfo?.[basket.vendorCode];
  const result = provider.adaptLocalBasket(basket, vendor);
  return result.kind === "snapshot" ? result.snapshot : null;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
