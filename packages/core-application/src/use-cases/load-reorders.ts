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
 * infinite-scroll list. `hasMore` is true while a page comes back non-empty;
 * the first empty page signals the end of history.
 */
export async function loadReorders(
  deps: LoadInvoiceDeps,
  pageUrl: string,
  page = 0,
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
    const spec = provider.reorderRequest(ctx, page);
    const raw = await deps.executor.execute(spec);
    const snapshots = provider.adaptReorderList(raw);
    if (snapshots.length === 0) {
      // No history at all on the first page; on later pages, just "no more".
      return page === 0 ? { status: "empty" } : { status: "ready", orders: [], page, hasMore: false };
    }
    return {
      status: "ready",
      orders: snapshots.map((snapshot) => ({ snapshot, computed: computeInvoice(snapshot) })),
      page,
      hasMore: snapshots.length > 0,
    };
  } catch (err) {
    return { status: "error", message: errorMessage(err) };
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
