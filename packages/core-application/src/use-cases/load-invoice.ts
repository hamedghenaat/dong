/**
 * Load-invoice use-case.
 *
 * Orchestrates: pick provider by URL -> get session -> try sources in this order:
 *   1. server basket (exact) — when the worker saw a basket call on this tab,
 *                       or the basket page has a known server basket ID.
 *   2. local basket   — the frontend cart kept in the page's localStorage
 *                       (where it lives BEFORE checkout). An estimate.
 *   3. server basket  — an authenticated GET (exists during/after checkout), when
 *                       step 1 did not already try it.
 *   4. pending order  — a paid, in-progress order. The pending list has no line
 *                       items, so we read the active order's code and fetch its
 *                       full detail (getOrderDetailData) to build the invoice.
 * Every server response is fetched by the worker. No page-captured bodies are used.
 * Each result is adapted and run through the pure billing engine, then returned
 * as a discriminated result the UI maps directly onto its state machine.
 *
 * Reorder is intentionally NOT part of the automatic fallback (it is history,
 * not an active order); it is exposed separately for the history picker.
 */

import { computeInvoice, type ComputedInvoice, type InvoiceSnapshot } from "@snappdong/core-domain";
import type { InvoiceSource, LocalBasket, Provider, SessionContext } from "@snappdong/providers";
import type {
  ProviderResolver,
  RequestExecutor,
  SessionContextProvider,
  PageLocalStorageReader,
} from "../ports.js";

export interface LoadInvoiceDeps {
  resolveProvider: ProviderResolver;
  session: SessionContextProvider;
  executor: RequestExecutor;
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

  let ctx: SessionContext | null;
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
  let missingBasket = false;
  let gotData = false; // fetched a raw payload for at least one source
  // Multiple restaurants can have baskets at once. The most recent network
  // observation may belong to another tab, so bind both sources to the URL.
  const code = provider.basketVendorCode?.(pageUrl);
  const local = await readLocalBasket(provider, deps, code);
  const checkout = provider.isBasketPage?.(pageUrl);
  const vendorId = code ? (local?.vendorId ?? ctx?.vendorMap?.[code]) : undefined;
  const orderPage = isOrderPage(pageUrl);
  const pendingBeforeBasket =
    orderPage && ctx && token ? await loadPendingOrders(provider, deps, ctx, token) : undefined;
  if (pendingBeforeBasket?.entries.length === 1) {
    return ready("pending", pendingBeforeBasket.entries[0]!.snapshot);
  }
  if (pendingBeforeBasket?.entries.length && pendingBeforeBasket.entries.length > 1) {
    return { status: "multiple-pending", orders: pendingBeforeBasket.entries };
  }
  const estimate = () => {
    if (!local?.products.length || !provider.adaptLocalBasket) return null;
    const result = provider.adaptLocalBasket(local, ctx?.vendorInfo?.[local.vendorCode]);
    return result.kind === "snapshot" ? ready("basket", result.snapshot) : null;
  };
  const preferServer = ctx?.serverBasketActive || (checkout && (ctx?.basketId || vendorId));
  if (!preferServer) {
    const fallback = estimate();
    if (fallback) return fallback;
  }

  if (ctx && token) {
    try {
      // Derive the target using the signed-in user's existing provider logic
      // when a restaurant was selected, ignoring any stale captured basket id.
      const target = vendorId ? { ...ctx, basketId: undefined, vendorId } : ctx;
      const request = provider.basketRequest(target);
      if (request) {
        const raw = await deps.executor.execute(request);
        gotData = true;
        const result = provider.adapt("basket", raw);
        if (
          result.kind === "snapshot" &&
          (!vendorId || String(result.snapshot.vendor.id) === String(vendorId))
        ) {
          return ready("basket", withLocalTitles(result.snapshot, local));
        }
      }
    } catch (err) {
      lastError = errorMessage(err);
      missingBasket = !local?.products.length && !!provider.isMissingBasketError?.(err);
    }
  }
  if (preferServer) {
    const fallback = estimate();
    if (fallback) return fallback;
  }

  // 4. Pending (paid, in-progress) orders -> fetch each one's full detail. One
  //    active order shows directly; several show a picker.
  const pending = pendingBeforeBasket ?? (await loadPendingOrders(provider, deps, ctx, token));
  if (pending.entries.length === 1) return ready("pending", pending.entries[0]!.snapshot);
  if (pending.entries.length > 1) return { status: "multiple-pending", orders: pending.entries };
  if (pending.gotData) {
    gotData = true;
    // A deleted basket is an empty state only after the pending lookup succeeds.
    // Preserve network failures and errors from the pending endpoint itself.
    lastError = pending.error ?? (missingBasket ? undefined : lastError);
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
 * Resolve every active pending order's invoice: read the pending list, then fetch
 * each active order's full detail. Returns whether any data was seen and any error.
 */
async function loadPendingOrders(
  provider: Provider,
  deps: LoadInvoiceDeps,
  ctx: SessionContext | null,
  token: string | undefined,
): Promise<{ entries: OrderEntry[]; gotData: boolean; error?: string }> {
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

/** Read and parse the frontend (localStorage) basket. Null when unavailable. */
async function readLocalBasket(provider: Provider, deps: LoadInvoiceDeps, code?: string) {
  if (!deps.localStorage || !provider.parseLocalBasket) return null;
  if (!provider.localBasketStorageKey) return null;
  let raw: string | null;
  try {
    raw = await deps.localStorage.read(provider.localBasketStorageKey);
    return provider.parseLocalBasket(raw, code);
  } catch {
    return null;
  }
}

/**
 * The server basket carries no product names, but the local basket the page
 * keeps does. Copy each title across by product id. Amounts are never touched.
 * Any failure returns the snapshot unchanged.
 */
function withLocalTitles(snapshot: InvoiceSnapshot, local: LocalBasket | null): InvoiceSnapshot {
  if (!local) return snapshot;
  const titles = new Map(local.products.map((p) => [String(p.id), p.title]));
  return {
    ...snapshot,
    lines: snapshot.lines.map((line) => {
      const title = titles.get(String(line.productId));
      return line.title || !title ? line : { ...line, title };
    }),
  };
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isOrderPage(pageUrl: string): boolean {
  return /\/orders?(?:\/|$)/i.test(pageUrl);
}
