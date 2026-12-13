/**
 * Page-world (MAIN) hook. Runs at document_start inside the page context so it
 * can observe the SnappFood PWA's OWN API calls. It NEVER modifies requests and
 * never reads request headers or tokens. The background worker reads the token
 * via chrome.webRequest instead.
 *
 * It forwards only vendor info (vendorCode -> id, VAT, delivery) harvested from
 * vendor-bearing responses, the vendorId, and a data-free localStorage ping. It
 * NEVER forwards response bodies of basket or order calls, and never headers.
 * Server basket and order data are fetched by the background worker itself.
 *
 * All data goes to the isolated content script over a private MessageChannel.
 * The port is handed over once through a handshake that carries no data. Nothing
 * is sent to the network and nothing is stored.
 */

/** The one channel that carries captured data to the content script. */
const channel = new MessageChannel();

/** Send a data message over the private port. Never throws into the page. */
function send(msg: object): void {
  try {
    channel.port1.postMessage(msg);
  } catch {
    /* ignore */
  }
}

/** True for snappfood.ir itself and any of its subdomains. */
function isSnappfoodUrl(url: string): boolean {
  try {
    const host = new URL(url, location.origin).hostname;
    return host === "snappfood.ir" || host.endsWith(".snappfood.ir");
  } catch {
    return false;
  }
}

// Notify when the frontend basket (localStorage `persist:root`) changes, so the
// popup can live-update even when no basket API call fires (pre-checkout edits
// are written straight to localStorage).
try {
  const originalSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
    const result = originalSetItem.call(this, key, value);
    try {
      if (key === "persist:root") {
        send({ source: "snappdong-localbasket" });
      }
    } catch {
      /* never break the page */
    }
    return result;
  };
} catch {
  /* ignore */
}

function isVendorId(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

interface VendorInfoLite {
  id: number;
  tax?: number;
  deliveryFee?: number;
}

/**
 * Collect vendorCode -> {id, tax, deliveryFee} from any vendor-bearing payload:
 * the single-vendor shapes (basket/restaurant detail) and the vendor LIST shape
 * (`data.finalResult[].data` with type VENDOR), which is paginated and may
 * arrive across several calls. tax (VAT%) and the user-paid delivery fee let us
 * compute the invoice locally before checkout.
 */
function findVendorInfos(payload: unknown): Record<string, VendorInfoLite> {
  const out: Record<string, VendorInfoLite> = {};
  const data = (payload as { data?: any })?.data;
  if (!data) return out;

  const add = (v: any) => {
    if (!v || typeof v.vendorCode !== "string" || !isVendorId(v.id)) return;
    const info: VendorInfoLite = { id: v.id };
    if (typeof v.tax === "number") info.tax = v.tax;
    const fee =
      typeof v.deliveryFeeAfterDiscount === "number" ? v.deliveryFeeAfterDiscount : v.deliveryFee;
    if (typeof fee === "number") info.deliveryFee = fee;
    out[v.vendorCode] = info;
  };
  add(data.basket?.vendor);
  add(data.vendor);
  add(data.restaurant);
  add(data); // some detail endpoints put {id, vendorCode} at data root

  const list = data.finalResult ?? data.vendors ?? data.items;
  if (Array.isArray(list)) {
    for (const el of list) add(el?.data ?? el);
  }
  return out;
}

/**
 * Pull a SINGLE numeric vendor id from a single-vendor payload (basket / menu /
 * restaurant detail). Correct on a restaurant page, which is about one vendor.
 * Returns undefined for list payloads (where a lone id would be ambiguous).
 */
function findSingleVendorId(payload: unknown): number | undefined {
  const data = (payload as { data?: any })?.data;
  if (!data) return undefined;
  if (Array.isArray(data.finalResult ?? data.vendors ?? data.items)) return undefined; // a list
  const candidates = [
    data.basket?.vendor?.id,
    data.vendor?.id,
    data.restaurant?.id,
    data.vendorId,
    data.id,
  ];
  for (const c of candidates) {
    if (isVendorId(c)) return c;
  }
  return undefined;
}

function publishVendorFrom(payload: unknown): void {
  const infos = findVendorInfos(payload);
  if (Object.keys(infos).length > 0) {
    send({ source: "snappdong-vendors", infos });
  }
  const single = findSingleVendorId(payload);
  if (single !== undefined) {
    send({ source: "snappdong-hook", vendorId: single });
  }
}

/**
 * URLs whose response is worth scanning for vendor ids. Includes the search
 * vendors-list endpoint (`/search/api/...`), which is NOT under `/mobile/`.
 */
const VENDOR_RE = /(vendors-list|\/restaurant|\/vendor|\/basket)/;

// --- handshake ----------------------------------------------------------
// The content script may load before or after this hook, so both sides
// announce themselves with messages that carry no data. The first `ready`
// from the content script (window-origin only) receives port2 exactly once.
// Data is queued on port1 until the content script starts its end.
function onHandshakeReady(event: MessageEvent): void {
  if (event.source !== window) return;
  const data = event.data as { source?: unknown } | undefined;
  if (data?.source !== "snappdong-ready") return;
  window.removeEventListener("message", onHandshakeReady);
  try {
    window.postMessage({ source: "snappdong-port" }, location.origin, [channel.port2]);
  } catch {
    /* ignore */
  }
}

try {
  window.addEventListener("message", onHandshakeReady);
  window.postMessage({ source: "snappdong-offer" }, location.origin);
} catch {
  /* ignore */
}

// --- fetch hook ---------------------------------------------------------
const originalFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  let url = "";
  try {
    url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  } catch {
    /* never break the page */
  }
  const promise = originalFetch(input, init);
  try {
    if (url && isSnappfoodUrl(url) && VENDOR_RE.test(url)) {
      // A vendor/restaurant/vendors-list/basket call (possibly under /search/api/,
      // not /mobile/): scan it for vendorCode->id pairs so we can derive the
      // basket id. The response body is only read here, never forwarded.
      void promise
        .then((res) => res.clone().json())
        .then((payload) => publishVendorFrom(payload))
        .catch(() => undefined);
    }
  } catch {
    /* never break the page */
  }
  return promise;
};

// --- XMLHttpRequest hook ------------------------------------------------
interface TaggedXHR extends XMLHttpRequest {
  __sdUrl?: string;
}

const originalOpen = XMLHttpRequest.prototype.open;
const originalSend = XMLHttpRequest.prototype.send;

XMLHttpRequest.prototype.open = function (
  this: TaggedXHR,
  method: string,
  url: string | URL,
  ...rest: unknown[]
) {
  this.__sdUrl = typeof url === "string" ? url : url.href;
  return (originalOpen as (...a: unknown[]) => void).apply(this, [method, url, ...rest]);
};

XMLHttpRequest.prototype.send = function (
  this: TaggedXHR,
  ...args: Parameters<XMLHttpRequest["send"]>
) {
  try {
    if (this.__sdUrl && isSnappfoodUrl(this.__sdUrl) && VENDOR_RE.test(this.__sdUrl)) {
      this.addEventListener("load", () => {
        try {
          publishVendorFrom(JSON.parse(this.responseText));
        } catch {
          /* non-JSON or parse error — ignore */
        }
      });
    }
  } catch {
    /* never break the page */
  }
  return originalSend.apply(this, args);
};
