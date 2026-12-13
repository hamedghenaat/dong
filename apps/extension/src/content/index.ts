/**
 * Isolated-world content script. Receives vendor info and vendorId captures
 * from the page-world hook over a private MessageChannel. It keeps the latest
 * captures in memory ONLY (never stored). Answers the background worker's
 * READ_SESSION requests with non-secret extras (never the token, which the
 * background worker reads from webRequest). It also reports a data-free
 * localStorage ping so the popup can reload when the local basket changes.
 *
 * It holds no basket or order data. The background worker fetches that itself.
 *
 * Data is never read from window messages. The only window message accepted is
 * the one-time `snappdong-port` handoff, and every field received over the port
 * is validated before use.
 */

import type { LocalStorageResponse, ExtrasResponse, SessionExtras } from "@snappdong/platform";
import type { InvoiceSource, VendorInfo } from "@snappdong/providers";
import { isValidVendorId, sanitizeVendorInfos } from "../shared/validate.js";

/** Loose shape of the messages received from the page-world hook. */
interface HookMessage {
  source?: string;
  vendorId?: number;
  infos?: Record<string, VendorInfo>;
}

let latestVendorId: number | undefined;
// vendorCode -> {id, tax, deliveryFee}, accumulated across (paginated) calls.
const vendorInfo: Record<string, VendorInfo> = {};
let portConnected = false;

function vendorMapFromInfo(): Record<string, number> {
  const m: Record<string, number> = {};
  for (const [code, info] of Object.entries(vendorInfo)) m[code] = info.id;
  return m;
}

function currentExtras(): SessionExtras | null {
  if (latestVendorId === undefined && Object.keys(vendorInfo).length === 0) return null;
  return {
    ...(latestVendorId !== undefined ? { vendorId: latestVendorId } : {}),
    ...(Object.keys(vendorInfo).length > 0
      ? { vendorMap: vendorMapFromInfo(), vendorInfo: { ...vendorInfo } }
      : {}),
  };
}

/** Handle one (untrusted) message that arrived over the private port. */
function handleHookMessage(data: unknown): void {
  if (!data || typeof data !== "object") return;
  const msg = data as HookMessage;

  if (msg.source === "snappdong-vendors") {
    // Accumulate (vendors-list is paginated and arrives across several calls).
    for (const [code, info] of Object.entries(sanitizeVendorInfos(msg.infos))) {
      const prev = vendorInfo[code];
      // Merge so a later call with tax/delivery enriches an id-only entry.
      vendorInfo[code] = { ...prev, ...info };
    }
  }

  if (msg.source === "snappdong-hook") {
    if (isValidVendorId(msg.vendorId)) latestVendorId = msg.vendorId;
  }

  // Frontend basket (localStorage) changed without an API call — refresh live.
  if (msg.source === "snappdong-localbasket") {
    notifyPayloadUpdated("basket");
  }
}

/** Announce this content script to the page hook. Safe to repeat. */
function postReady(): void {
  try {
    window.postMessage({ source: "snappdong-ready" }, location.origin);
  } catch {
    /* ignore */
  }
}

// Only the handshake is read from window messages. Data comes over the port.
window.addEventListener("message", (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as { source?: unknown } | undefined;

  if (data?.source === "snappdong-offer") {
    postReady();
    return;
  }

  if (data?.source === "snappdong-port" && !portConnected) {
    const port = event.ports[0];
    if (!port) return;
    portConnected = true;
    port.onmessage = (e: MessageEvent) => handleHookMessage(e.data);
    port.start();
  }
});

postReady();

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

chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, sendResponse) => {
  if (message?.type === "READ_SESSION") {
    sendResponse({ extras: currentExtras() } satisfies ExtrasResponse);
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
