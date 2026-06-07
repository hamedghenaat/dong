/**
 * Load-invoice use-case.
 *
 * Orchestrates: pick provider by URL -> get session -> try sources in priority
 * order (basket -> pending order) -> adapt -> run the pure billing engine.
 * Returns a discriminated result the UI maps directly onto its state machine.
 *
 * Reorder is intentionally NOT part of the automatic fallback (it is history,
 * not an active order); it is exposed separately for future history features.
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

export type LoadInvoiceResult =
  | { status: "unsupported-site" }
  | { status: "not-authenticated" }
  | { status: "no-active-order" }
  | { status: "snapshot-ready"; source: InvoiceSource; snapshot: InvoiceSnapshot; computed: ComputedInvoice }
  | { status: "error"; message: string };

/** Sources tried automatically, in priority order. */
const AUTO_SOURCES: readonly InvoiceSource[] = ["basket", "pending"];

export async function loadInvoice(deps: LoadInvoiceDeps, pageUrl: string): Promise<LoadInvoiceResult> {
  const provider = deps.resolveProvider(pageUrl);
  if (!provider) return { status: "unsupported-site" };

  let ctx;
  try {
    ctx = await deps.session.get();
  } catch (err) {
    return { status: "error", message: errorMessage(err) };
  }
  const token = ctx?.token;

  // Try each source in priority order. For each, prefer a payload captured
  // passively from the page (essential for the basket, read by the PWA via a
  // PUT we must not replay); otherwise fall back to an authenticated GET.
  // A failure on one source (e.g. basket GET returning 405 with no active
  // basket) must NOT abort the flow — fall through to the next source.
  let lastError: string | undefined;
  let gotData = false; // captured or fetched a raw payload for at least one source
  for (const source of AUTO_SOURCES) {
    let raw: unknown = null;

    // Most accurate for the basket: sync the frontend (localStorage) basket to
    // the server and read the result, so adding/removing items is reflected
    // without the user reopening the cart or refreshing the page.
    if (source === "basket" && ctx && token) {
      try {
        raw = await syncBasket(provider, deps, ctx);
      } catch (err) {
        lastError = errorMessage(err);
        raw = null;
      }
    }

    if (raw == null && deps.payloads) {
      try {
        raw = await deps.payloads.get(source);
      } catch {
        raw = null;
      }
    }

    if (raw == null) {
      if (!ctx || !token) continue; // no captured payload and no token to fetch with
      try {
        const spec =
          source === "basket" ? provider.basketRequest(ctx) : provider.pendingRequest(ctx);
        raw = await deps.executor.execute(spec);
      } catch (err) {
        lastError = errorMessage(err);
        continue;
      }
    }

    gotData = true;
    try {
      const result = provider.adapt(source, raw);
      if (result.kind === "snapshot") {
        return {
          status: "snapshot-ready",
          source,
          snapshot: result.snapshot,
          computed: computeInvoice(result.snapshot),
        };
      }
      // kind === "empty": no active order for this source; clear any prior error.
      lastError = undefined;
    } catch (err) {
      lastError = errorMessage(err);
    }
  }

  // The server has no basket before checkout (it's kept only in the page's
  // localStorage). If items are sitting in the local basket, compute the invoice
  // from it directly — same data the SnappFood cart preview uses.
  const local = await computeLocalBasket(provider, deps, ctx);
  if (local) {
    return { status: "snapshot-ready", source: "basket", snapshot: local, computed: computeInvoice(local) };
  }

  if (lastError !== undefined) return { status: "error", message: lastError };
  // Couldn't even attempt anything (no token, nothing captured) -> not authenticated.
  if (!token && !gotData) return { status: "not-authenticated" };
  return { status: "no-active-order" };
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

/**
 * Read the provider's frontend basket from localStorage and sync it to the
 * server, returning the raw basket response. Returns null when there is no
 * local basket, or the provider/reader doesn't support syncing.
 */
async function syncBasket(
  provider: Provider,
  deps: LoadInvoiceDeps,
  ctx: SessionContext,
): Promise<unknown | null> {
  if (!deps.localStorage || !provider.parseLocalBasket || !provider.basketSyncRequest) return null;
  if (!provider.localBasketStorageKey) return null;
  const rawStore = await deps.localStorage.read(provider.localBasketStorageKey);
  const localBasket = provider.parseLocalBasket(rawStore);
  if (!localBasket || localBasket.products.length === 0) return null;
  const spec = provider.basketSyncRequest(ctx, localBasket);
  return deps.executor.execute(spec);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
