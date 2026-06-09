/**
 * Isolated-world content script. Receives the captured session from the
 * page-world hook and keeps the latest copy in memory ONLY (never stored).
 * Answers the background worker's READ_SESSION requests.
 */

import type {
  CapturedPayloads,
  SessionResponse,
  PayloadsResponse,
  LocalStorageResponse,
} from "@snappdong/platform";
import type { SessionContext, InvoiceSource, VendorInfo } from "@snappdong/providers";

/** Loose shape of the postMessage payloads from the page-world hook. */
interface HookMessage {
  source?: string;
  token?: string;
  query?: Record<string, string>;
  basketId?: string;
  vendorId?: number;
  infos?: Record<string, VendorInfo>;
  kind?: InvoiceSource;
  payload?: unknown;
}

let latestSession: SessionContext | null = null;
let latestVendorId: number | undefined;
// vendorCode -> {id, tax, deliveryFee}, accumulated across (paginated) calls.
const vendorInfo: Record<string, VendorInfo> = {};
const payloads: CapturedPayloads = {};

function vendorMapFromInfo(): Record<string, number> {
  const m: Record<string, number> = {};
  for (const [code, info] of Object.entries(vendorInfo)) m[code] = info.id;
  return m;
}

function applySessionExtras(): void {
  if (!latestSession) return;
  const hasInfo = Object.keys(vendorInfo).length > 0;
  latestSession = {
    ...latestSession,
    ...(latestVendorId !== undefined ? { vendorId: latestVendorId } : {}),
    ...(hasInfo ? { vendorMap: vendorMapFromInfo(), vendorInfo: { ...vendorInfo } } : {}),
  };
}

window.addEventListener("message", (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as HookMessage | undefined;

  if (data?.source === "snappdong-vendors" && data.infos) {
    // Accumulate (vendors-list is paginated and arrives across several calls).
    let changed = false;
    for (const [code, info] of Object.entries(data.infos)) {
      if (info && typeof info.id === "number") {
        const prev = vendorInfo[code];
        // Merge so a later call with tax/delivery enriches an id-only entry.
        vendorInfo[code] = { ...prev, ...info };
        if (!prev || prev.tax !== info.tax || prev.deliveryFee !== info.deliveryFee) changed = true;
      }
    }
    if (changed) applySessionExtras();
  }

  if (data?.source === "snappdong-hook") {
    if (typeof data.vendorId === "number") latestVendorId = data.vendorId;

    if (typeof data.token === "string" && data.token) {
      // Merge rather than replace: different /mobile/ calls carry different bits
      // (only the basket call has a basketId; all carry the common query params).
      const mergedQuery = { ...(latestSession?.query ?? {}), ...(data.query ?? {}) };
      const basketId = data.basketId ?? latestSession?.basketId;
      latestSession = {
        token: data.token,
        query: mergedQuery,
        ...(basketId ? { basketId } : {}),
      };
    }

    applySessionExtras();
  }

  if (data?.source === "snappdong-payload" && data.kind && data.payload !== undefined) {
    payloads[data.kind] = data.payload;
    updateBadge(data.kind, data.payload);
    notifyPayloadUpdated(data.kind);
  }

  // Frontend basket (localStorage) changed without an API call — refresh live.
  if (data?.source === "snappdong-localbasket") {
    notifyPayloadUpdated("basket");
  }
});

/** Tell the popup (if open) that fresh data is available, so it re-loads live. */
function notifyPayloadUpdated(kind: InvoiceSource): void {
  try {
    chrome.runtime.sendMessage(
      { type: "PAYLOAD_UPDATED", kind },
      () => void chrome.runtime.lastError,
    );
  } catch {
    /* no receiver when the popup is closed */
  }
}

/**
 * Reflect an active basket/order on the toolbar badge. We only badge live items
 * (basket item count, or a dot for a pending order) — not reorder history.
 */
function updateBadge(kind: InvoiceSource, payload: unknown): void {
  let text = "";
  try {
    const data = (payload as { data?: any })?.data;
    if (kind === "basket") {
      const products: any[] = data?.basket?.products ?? [];
      const items = products.reduce((acc, p) => acc + (Number(p?.count) || 0), 0);
      if (items > 0) text = items > 99 ? "99+" : String(items);
    } else if (kind === "pending") {
      // getOrderDetailData carries top-level products (real item count); the
      // userPendingOrders list only tells us an order exists (show a dot).
      const detailProducts: any[] = (payload as { products?: any[] })?.products ?? [];
      if (detailProducts.length > 0) {
        const items = detailProducts.reduce((acc, p) => acc + (Number(p?.quantity) || 0), 0);
        if (items > 0) text = items > 99 ? "99+" : String(items);
      } else if ((data?.orders ?? []).length > 0) {
        text = "•";
      }
    } else {
      return; // reorder history doesn't badge
    }
  } catch {
    return;
  }
  void chrome.runtime.sendMessage({ type: "SET_BADGE", text });
}

chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, sendResponse) => {
  if (message?.type === "READ_SESSION") {
    sendResponse({ session: latestSession } satisfies SessionResponse);
    return true;
  }
  if (message?.type === "READ_PAYLOADS") {
    sendResponse({ payloads } satisfies PayloadsResponse);
    return true;
  }
  if (message?.type === "READ_LOCAL_STORAGE") {
    let value: string | null = null;
    try {
      value = window.localStorage.getItem((message as { key: string }).key);
    } catch {
      value = null;
    }
    sendResponse({ value } satisfies LocalStorageResponse);
    return true;
  }
  return false;
});
