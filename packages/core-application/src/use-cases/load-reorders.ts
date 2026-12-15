/**
 * Load-reorders use-case.
 *
 * Reads the user's recent past orders (the "reorder" / history endpoint) and
 * returns a LIST of computed invoices. The popup shows these as a picker so the
 * user can choose a past order to view its per-item breakdown and split it.
 *
 * This is separate from `loadInvoice` (which detects the single ACTIVE basket /
 * pending order); reorder is intentionally a user-initiated browse of history.
 */

import { computeInvoice, type ComputedInvoice, type InvoiceSnapshot } from "@snappdong/core-domain";
import type { HistoryFilters, Provider, SessionContext } from "@snappdong/providers";
import type { LoadInvoiceDeps } from "./load-invoice.js";

export interface ReorderEntry {
  snapshot: InvoiceSnapshot;
  computed: ComputedInvoice;
}

export type LoadReordersResult =
  | { status: "unsupported-site" }
  | { status: "not-authenticated" }
  | { status: "empty" }
  | { status: "ready"; orders: ReorderEntry[]; page: number; hasMore: boolean }
  | { status: "error"; message: string };

/**
 * Loads one page of past orders (0-based). The popup accumulates pages for an
 * paginated list. `hasMore` is true while a page comes back non-empty;
 * the first empty page signals the end of history.
 */
export async function loadReorders(
  deps: LoadInvoiceDeps,
  pageUrl: string,
  page = 0,
  filters: HistoryFilters = {},
): Promise<LoadReordersResult> {
  const provider = deps.resolveProvider(pageUrl);
  if (!provider) return { status: "unsupported-site" };

  let ctx;
  try {
    ctx = await deps.session.get();
  } catch (err) {
    return { status: "error", message: errorMessage(err) };
  }
  if (!ctx || !ctx.token) return { status: "not-authenticated" };

  try {
    const spec = provider.reorderRequest(ctx, page, filters);
    const raw = await deps.executor.execute(spec);
    const snapshots = provider.adaptReorderList(raw);
    if (snapshots.length === 0) {
      // No history at all on the first page; on later pages, just "no more".
      return page === 0
        ? { status: "empty" }
        : { status: "ready", orders: [], page, hasMore: false };
    }
    // Previous-orders must exclude orders that are still active (in progress):
    // those belong to the "current order(s)" view, not history.
    const activeIds = await activeOrderIds(provider, deps, ctx);
    const orders = snapshots
      .filter((s) => !activeIds.has(String(s.orderId ?? "")))
      .map((snapshot) => ({ snapshot, computed: computeInvoice(snapshot) }));
    return {
      status: "ready",
      orders,
      page,
      // hasMore reflects the server page (a full page may be fully filtered).
      hasMore: snapshots.length > 0,
    };
  } catch (err) {
    return { status: "error", message: errorMessage(err) };
  }
}

/** Order ids that are currently active (in-progress), to exclude from history. */
async function activeOrderIds(
  provider: Provider,
  deps: LoadInvoiceDeps,
  ctx: SessionContext,
): Promise<Set<string>> {
  if (!provider.parsePendingOrders) return new Set();
  try {
    const raw = await deps.executor.execute(provider.pendingRequest(ctx));
    return new Set(provider.parsePendingOrders(raw).map((r) => String(r.orderId)));
  } catch {
    return new Set(); // if we can't tell, don't hide anything
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
