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
import type { InvoiceSource, Provider, SessionContext } from "@snappdong/providers";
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
  let gotData = false; // fetched a raw payload for at least one source
  let basketTried = false;

  // 1. Server basket, exact. The worker sets `serverBasketActive` when SnappFood's
  //    own basket call was seen on this tab, so the basket is current. Also try when
  //    we have a basketId and are on the checkout (/basket) page. Its GET reconciles,
  //    so it beats the local estimate. (Service worker calls may lack tab id.)
  if (
    ctx &&
    token &&
    (ctx.serverBasketActive || (ctx.basketId && provider.isBasketPage?.(pageUrl)))
  ) {
    basketTried = true;
    try {
      const raw = await deps.executor.execute(provider.basketRequest(ctx));
      gotData = true;
      const result = provider.adapt("basket", raw);
      if (result.kind === "snapshot")
        return ready("basket", await withLocalTitles(result.snapshot, provider, deps));
      lastError = undefined; // empty: basket was cleared, keep going
    } catch (err) {
      lastError = errorMessage(err);
    }
  }

  // 2. Local basket (the frontend cart in localStorage). It is an estimate, but it
  //    needs no network.
  const local = await computeLocalBasket(provider, deps, ctx);
  if (local) return ready("basket", local);

  // 3. Server basket GET fallback (authenticated), unless step 1 already tried it.
  if (ctx && token && !basketTried) {
    try {
      const raw = await deps.executor.execute(provider.basketRequest(ctx));
      gotData = true;
      const result = provider.adapt("basket", raw);
      if (result.kind === "snapshot")
        return ready("basket", await withLocalTitles(result.snapshot, provider, deps));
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
    // Keep an earlier basket error; a clean pending response must not erase it.
    lastError = pending.error ?? lastError;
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
  if (!provider.adaptLocalBasket) return null;
  const basket = await readLocalBasket(provider, deps);
  if (!basket || basket.products.length === 0) return null;
  const vendor = ctx?.vendorInfo?.[basket.vendorCode];
  const result = provider.adaptLocalBasket(basket, vendor);
  return result.kind === "snapshot" ? result.snapshot : null;
}

/** Read and parse the frontend (localStorage) basket. Null when unavailable. */
async function readLocalBasket(provider: Provider, deps: LoadInvoiceDeps) {
  if (!deps.localStorage || !provider.parseLocalBasket) return null;
  if (!provider.localBasketStorageKey) return null;
  let raw: string | null;
  try {
    raw = await deps.localStorage.read(provider.localBasketStorageKey);
  } catch {
    return null;
  }
  return provider.parseLocalBasket(raw);
}

/**
 * The server basket carries no product names, but the local basket the page
 * keeps does. Copy each title across by product id. Amounts are never touched.
 * Any failure returns the snapshot unchanged.
 */
async function withLocalTitles(
  snapshot: InvoiceSnapshot,
  provider: Provider,
  deps: LoadInvoiceDeps,
): Promise<InvoiceSnapshot> {
  try {
    const local = await readLocalBasket(provider, deps);
    if (!local) return snapshot;
    const titles = new Map<string | number, string>();
    for (const p of local.products) if (p.title) titles.set(p.id, p.title);
    if (titles.size === 0) return snapshot;
    return {
      ...snapshot,
      lines: snapshot.lines.map((line) => {
        if (line.title) return line;
        const title = line.productId !== undefined ? titles.get(line.productId) : undefined;
        return title ? { ...line, title } : line;
      }),
    };
  } catch {
    return snapshot;
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
