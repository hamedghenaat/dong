/**
 * Page-world (MAIN) hook. Runs at document_start inside the page context so it
 * can observe the SnappFood PWA's OWN API calls. It does two things, and NEVER
 * modifies requests:
 *  1. reads the Bearer token from the `Authorization` header (for re-fetching
 *     pending/reorder, which are GETs);
 *  2. captures the RESPONSE body of the basket/pending/reorder calls and
 *     forwards it, so the extension can use exactly what the page already
 *     received. This is essential for the basket, which the PWA reads via a PUT
 *     with an actions body that we must not replay.
 *
 * Everything is forwarded to the isolated content script via same-origin
 * `postMessage`; nothing is sent to the network and no token is stored.
 */

const API_RE = /\/mobile\//;

/** Classify an API URL into the payload kind we care about, or null. */
function classifyPayload(url: string): "basket" | "pending" | "reorder" | null {
  try {
    const p = new URL(url, location.origin).pathname;
    if (/\/basket\//.test(p)) return "basket";
    // userPendingOrders is the pending list; getOrderDetailData is a single
    // order's full detail (line items) — both feed the "pending" source.
    if (/userPendingOrders|getOrderDetailData/.test(p)) return "pending";
    if (/order\/reorder/.test(p)) return "reorder";
  } catch {
    /* ignore */
  }
  return null;
}

function publishPayload(kind: string, payload: unknown): void {
  try {
    window.postMessage({ source: "snappdong-payload", kind, payload }, location.origin);
    publishVendorFrom(payload);
  } catch {
    /* ignore */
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
        window.postMessage({ source: "snappdong-localbasket" }, location.origin);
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
    try {
      window.postMessage({ source: "snappdong-vendors", infos }, location.origin);
    } catch {
      /* ignore */
    }
  }
  const single = findSingleVendorId(payload);
  if (single !== undefined) {
    try {
      window.postMessage({ source: "snappdong-hook", vendorId: single }, location.origin);
    } catch {
      /* ignore */
    }
  }
}

/**
 * URLs whose response is worth scanning for vendor ids. Includes the search
 * vendors-list endpoint (`/search/api/...`), which is NOT under `/mobile/`.
 */
const VENDOR_RE = /(vendors-list|\/restaurant|\/vendor|\/basket)/;

function publish(token: string, url: string): void {
  try {
    const u = new URL(url, location.origin);
    const query: Record<string, string> = {};
    u.searchParams.forEach((value, key) => {
      query[key] = value;
    });
    const basketMatch = u.pathname.match(/\/basket\/([^/?]+)/);
    window.postMessage(
      {
        source: "snappdong-hook",
        token,
        query,
        ...(basketMatch ? { basketId: basketMatch[1] } : {}),
      },
      location.origin,
    );
  } catch {
    /* ignore malformed URLs */
  }
}

function stripBearer(value: string): string {
  return value.replace(/^Bearer\s+/i, "").trim();
}

function extractAuth(
  headers: HeadersInit | undefined,
  input: RequestInfo | URL,
): string | undefined {
  let raw: string | null | undefined;
  if (headers instanceof Headers) raw = headers.get("authorization");
  else if (Array.isArray(headers))
    raw = headers.find((h) => h[0]?.toLowerCase() === "authorization")?.[1];
  else if (headers && typeof headers === "object") {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === "authorization") {
        raw = (headers as Record<string, string>)[key];
        break;
      }
    }
  }
  if (!raw && input instanceof Request) raw = input.headers.get("authorization");
  return raw ? stripBearer(raw) : undefined;
}

// --- fetch hook ---------------------------------------------------------
const originalFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  let url = "";
  try {
    url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url && API_RE.test(url)) {
      const token = extractAuth(init?.headers, input);
      if (token) publish(token, url);
    }
  } catch {
    /* never break the page */
  }
  const promise = originalFetch(input, init);
  try {
    const kind = url ? classifyPayload(url) : null;
    if (kind) {
      void promise
        .then((res) => res.clone().json())
        .then((payload) => publishPayload(kind, payload))
        .catch(() => undefined);
    } else if (url && VENDOR_RE.test(url)) {
      // Not a basket/order payload, but a vendor/restaurant/vendors-list call
      // (possibly under /search/api/, not /mobile/) — scan it for vendorCode->id
      // pairs so we can derive the basket id.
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
  __sdAuth?: string;
}

const originalOpen = XMLHttpRequest.prototype.open;
const originalSetHeader = XMLHttpRequest.prototype.setRequestHeader;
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

XMLHttpRequest.prototype.setRequestHeader = function (
  this: TaggedXHR,
  ...args: Parameters<XMLHttpRequest["setRequestHeader"]>
) {
  if (args[0]?.toLowerCase() === "authorization") this.__sdAuth = args[1];
  return originalSetHeader.apply(this, args);
};

XMLHttpRequest.prototype.send = function (
  this: TaggedXHR,
  ...args: Parameters<XMLHttpRequest["send"]>
) {
  try {
    if (this.__sdUrl && API_RE.test(this.__sdUrl) && this.__sdAuth) {
      publish(stripBearer(this.__sdAuth), this.__sdUrl);
    }
    const kind = this.__sdUrl ? classifyPayload(this.__sdUrl) : null;
    const scanVendor = !kind && !!this.__sdUrl && VENDOR_RE.test(this.__sdUrl);
    if (kind || scanVendor) {
      this.addEventListener("load", () => {
        try {
          const payload = JSON.parse(this.responseText);
          if (kind) publishPayload(kind, payload);
          else publishVendorFrom(payload);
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
