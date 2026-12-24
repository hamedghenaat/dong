/**
 * Background service worker.
 *
 * Responsibilities:
 *  - EXECUTE_REQUEST: perform the authenticated fetch. Only read-only HTTPS GET
 *    requests to snappfood.ir are allowed, and only from extension pages.
 *    `credentials: 'omit'` guarantees NO cookies are ever sent. Raw payloads are
 *    returned to the popup and never persisted or logged.
 *  - Token capture: the Bearer token comes from `chrome.webRequest`
 *    (observe-only `onSendHeaders`) on SnappFood's own `/mobile/` requests. It is
 *    kept per tab in RAM and mirrored to `chrome.storage.session` (RAM-only). It is
 *    dropped on logout, tab close and CLEAR_CACHE. The page and the content script
 *    never see it.
 *  - Observed API calls: `chrome.webRequest.onCompleted` tells the worker when
 *    SnappFood's own basket or pending call succeeds on a tab. The worker then
 *    refreshes the toolbar badge with its OWN GET and tells the popup to reload.
 *    No response body from the page is ever used.
 *  - GET_SESSION: build the session from the captured auth for the active tab plus
 *    non-secret extras (vendor ids and info) from the content script. The token is
 *    never cached in the extras cache. Only non-sensitive extras (query params,
 *    basket and vendor ids) are kept in RAM so they survive page navigations.
 *  - CLEAR_CACHE: drops the captured auth, the in-memory extras and the persisted
 *    popup view.
 *
 * Every privileged message is checked against its sender. Extension pages may
 * use the data and fetch messages.
 */

import type {
  RuntimeMessage,
  ExecuteResponse,
  SessionResponse,
  LocalStorageResponse,
  ExtrasResponse,
  SessionExtras,
  UpdateResponse,
} from "@snappdong/platform";
import { getTargetTab, getTargetTabId, SNAPPFOOD_ORIGIN } from "@snappdong/platform";
import { snappfoodProvider, type RequestSpec, type SessionContext } from "@snappdong/providers";
import { assertAllowedRequest } from "./request-guard.js";
import { classifyApiCall, isOwnRequest, parseAuthObservation } from "./token-capture.js";
import { clearAll, forgetTab, getAuth, markBasketSeen, recordObservation } from "./auth-store.js";
import { badgeFromBasket, badgeFromPending } from "./badge.js";
import { VIEW_KEY } from "../shared/storage-keys.js";

/** Origin of this extension. Requests it makes itself must be ignored (no loops). */
const EXTENSION_ORIGIN = chrome.runtime.getURL("").replace(/\/$/, "");

/** Debounce window: SnappFood often fires several calls for one change. */
const REFRESH_DEBOUNCE_MS = 1500;
/** Pending debounced refresh per tab. */
const refreshTimers = new Map<number, ReturnType<typeof setTimeout>>();
const UPDATE_METADATA_URL = "https://raw.githubusercontent.com/hamedghenaat/dong/main/package.json";
const UPDATE_REPOSITORY_URL = "https://github.com/hamedghenaat/dong";
const UPDATE_CACHE_MS = 24 * 60 * 60 * 1000;
let updateCache: { checkedAt: number; response: UpdateResponse } | undefined;

// --- Top-level listener setup (MV3 requires synchronous registration) ----
// A native permission prompt can destroy the popup. Keep the one-time refresh
// here so granting access also works when the popup is no longer alive.
const recoveryDeadlines = new Map<number, number>();

async function startRecovery(tab: chrome.tabs.Tab, retry = false): Promise<void> {
  const id = tab.id;
  if (id === undefined || !tab.url?.startsWith("https://snappfood.ir/")) return;
  const previous = recoveryDeadlines.get(id);
  // One automatic attempt per tab. Concurrent popup opens share the same wait.
  if (previous !== undefined && (!retry || previous > Date.now())) return;
  recoveryDeadlines.set(id, Date.now() + 10_000);
  try {
    await chrome.tabs.reload(id);
  } catch {
    recoveryDeadlines.delete(id);
  }
}

chrome.permissions.onAdded.addListener(({ origins }) => {
  if (!origins?.includes(SNAPPFOOD_ORIGIN)) return;
  void getTargetTab()
    .then((tab) => tab && startRecovery(tab, true))
    .catch(() => undefined);
});

try {
  chrome.webRequest.onSendHeaders.addListener(
    (details) => {
      if (isOwnRequest(details.initiator, EXTENSION_ORIGIN)) return;
      const obs = parseAuthObservation(details.url, details.requestHeaders);
      if (obs) void recordObservation(details.tabId, obs);
    },
    { urls: ["https://snappfood.ir/mobile/*"] },
    ["requestHeaders", "extraHeaders"],
  );
} catch {
  // Fallback if extraHeaders is not supported
  try {
    chrome.webRequest.onSendHeaders.addListener(
      (details) => {
        if (isOwnRequest(details.initiator, EXTENSION_ORIGIN)) return;
        const obs = parseAuthObservation(details.url, details.requestHeaders);
        if (obs) void recordObservation(details.tabId, obs);
      },
      { urls: ["https://snappfood.ir/mobile/*"] },
      ["requestHeaders"],
    );
  } catch {
    /* webRequest not available */
  }
}

try {
  chrome.webRequest.onCompleted.addListener(
    (details) => {
      if (isOwnRequest(details.initiator, EXTENSION_ORIGIN)) return;
      if (details.statusCode < 200 || details.statusCode >= 300) return;
      const kind = classifyApiCall(details.url);
      if (!kind) return;
      if (kind === "basket") void markBasketSeen(details.tabId);
      scheduleRefresh(details.tabId, kind);
    },
    { urls: ["https://snappfood.ir/mobile/*"] },
  );
} catch {
  /* webRequest not available */
}

chrome.tabs.onRemoved.addListener((tabId) => {
  const timer = refreshTimers.get(tabId);
  if (timer !== undefined) clearTimeout(timer);
  refreshTimers.delete(tabId);
  recoveryDeadlines.delete(tabId);
  void forgetTab(tabId);
});

/**
 * Non-sensitive session extras, kept in service-worker RAM only (never disk).
 * They survive page navigations: the content script's capture is per-page, so
 * the basketId/vendorId seen on the menu page would be lost when the user
 * navigates. The token is deliberately not part of this cache.
 */
let extrasCache: Omit<SessionContext, "token"> = { query: {} };

function mergeSession(fresh: SessionContext): SessionContext {
  const vendorMap = { ...(extrasCache.vendorMap ?? {}), ...(fresh.vendorMap ?? {}) };
  const vendorInfo = { ...(extrasCache.vendorInfo ?? {}), ...(fresh.vendorInfo ?? {}) };
  const basketId = fresh.basketId ?? extrasCache.basketId;
  const vendorId = fresh.vendorId ?? extrasCache.vendorId;
  extrasCache = {
    query: { ...extrasCache.query, ...fresh.query },
    // Keep a previously-seen basketId/vendorId if this page didn't surface one.
    ...(basketId ? { basketId } : {}),
    ...(vendorId !== undefined ? { vendorId } : {}),
    ...(Object.keys(vendorMap).length > 0 ? { vendorMap } : {}),
    ...(Object.keys(vendorInfo).length > 0 ? { vendorInfo } : {}),
  };
  // The token comes only from `fresh`, which is built from the webRequest capture in this call.
  return { token: fresh.token, ...extrasCache };
}

/** True only for pages shipped inside this extension (popup, pop-out, options). */
function isExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  return (
    sender.id === chrome.runtime.id &&
    typeof sender.url === "string" &&
    sender.url.startsWith(chrome.runtime.getURL(""))
  );
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, sendResponse) => {
  switch (message.type) {
    case "EXECUTE_REQUEST":
      if (!isExtensionPage(sender)) {
        sendResponse({ ok: false, error: "forbidden" } satisfies ExecuteResponse);
        return false;
      }
      executeRequest(message.spec)
        .then((data) => sendResponse({ ok: true, data } satisfies ExecuteResponse))
        .catch((err: unknown) =>
          sendResponse({ ok: false, error: errorMessage(err) } satisfies ExecuteResponse),
        );
      return true; // async response

    case "GET_SESSION":
      if (!isExtensionPage(sender)) return false;
      readActiveTabSession(message.retry)
        .then((session) => sendResponse({ session } satisfies SessionResponse))
        .catch(() => sendResponse({ session: null } satisfies SessionResponse));
      return true;

    case "GET_LOCAL_STORAGE":
      if (!isExtensionPage(sender)) return false;
      readActiveTabLocalStorage(message.key)
        .then((value) => sendResponse({ value } satisfies LocalStorageResponse))
        .catch(() => sendResponse({ value: null } satisfies LocalStorageResponse));
      return true;

    case "CLEAR_CACHE":
      if (!isExtensionPage(sender)) return false;
      extrasCache = { query: {} };
      void clearAll()
        .catch(() => undefined)
        .then(() => chrome.storage.session.remove(VIEW_KEY))
        .catch(() => undefined)
        .then(() => sendResponse({ ok: true }));
      return true; // async response

    case "CHECK_FOR_UPDATE":
      if (!isExtensionPage(sender)) return false;
      checkForUpdate()
        .then((response) => sendResponse(response))
        .catch(() =>
          sendResponse({
            currentVersion: chrome.runtime.getManifest().version,
            updateAvailable: false,
            repositoryUrl: UPDATE_REPOSITORY_URL,
            error: "update-check-failed",
          } satisfies UpdateResponse),
        );
      return true;

    default:
      return false;
  }
});

async function checkForUpdate(): Promise<UpdateResponse> {
  const currentVersion = chrome.runtime.getManifest().version;
  if (updateCache && Date.now() - updateCache.checkedAt < UPDATE_CACHE_MS) {
    return { ...updateCache.response, currentVersion };
  }
  const response = await fetch(UPDATE_METADATA_URL, { cache: "no-store" });
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
  const metadata = (await response.json()) as { version?: unknown };
  const latestVersion = typeof metadata.version === "string" ? metadata.version : undefined;
  const result: UpdateResponse = {
    currentVersion,
    ...(latestVersion ? { latestVersion } : {}),
    updateAvailable: latestVersion ? compareVersions(latestVersion, currentVersion) > 0 : false,
    repositoryUrl: UPDATE_REPOSITORY_URL,
  };
  updateCache = { checkedAt: Date.now(), response: result };
  return result;
}

function compareVersions(left: string, right: string): number {
  const parse = (value: string) => value.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

async function executeRequest(spec: RequestSpec): Promise<unknown> {
  assertAllowedRequest(spec);
  const response = await fetch(spec.url, {
    method: spec.method,
    headers: spec.headers,
    ...(spec.body !== undefined ? { body: spec.body } : {}),
    credentials: "omit", // Bearer-only auth; never send cookies.
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

/**
 * Debounce per tab, then tell the popup (if open) to reload and refresh the
 * toolbar badge for that tab.
 */
function scheduleRefresh(tabId: number, kind: "basket" | "pending"): void {
  const pending = refreshTimers.get(tabId);
  if (pending !== undefined) clearTimeout(pending);
  refreshTimers.set(
    tabId,
    setTimeout(() => {
      refreshTimers.delete(tabId);
      try {
        chrome.runtime.sendMessage(
          { type: "PAYLOAD_UPDATED", kind },
          () => void chrome.runtime.lastError,
        );
      } catch {
        /* popup closed: no receiver */
      }
      if (tabId >= 0) void refreshBadge(tabId);
    }, REFRESH_DEBOUNCE_MS),
  );
}

/**
 * Set the badge from the worker's own GET: the basket when one is known, else
 * the pending list. Any error leaves the badge unchanged.
 */
async function refreshBadge(tabId: number): Promise<void> {
  try {
    const auth = await getAuth(tabId);
    if (!auth) return;
    const ctx: SessionContext = {
      token: auth.token,
      query: auth.query,
      ...(auth.basketId ? { basketId: auth.basketId } : {}),
    };
    let text = "";
    const request = snappfoodProvider.basketRequest(ctx);
    if (request) {
      try {
        text = badgeFromBasket(await executeRequest(request));
      } catch (error) {
        if (!snappfoodProvider.isMissingBasketError?.(error)) throw error;
        // Continue to pending orders instead of leaving the deleted count visible.
      }
    }
    if (text === "") {
      text = badgeFromPending(await executeRequest(snappfoodProvider.pendingRequest(ctx)));
    }
    await chrome.action.setBadgeBackgroundColor({ color: "#bb5050", tabId });
    await chrome.action.setBadgeText({ tabId, text });
  } catch {
    /* leave the badge unchanged */
  }
}

async function readExtras(tabId: number): Promise<SessionExtras | null | undefined> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      type: "READ_SESSION",
    })) as ExtrasResponse;
    // A connected content script can legitimately report null extras.
    return response?.extras;
  } catch {
    return undefined;
  }
}

/**
 * Build the session for the active tab. The token comes only from the
 * webRequest capture for that tab (never from the page or the content script).
 * Non-secret extras (vendor ids and info) come from the content script when it
 * is present on the page. `serverBasketActive` is set when SnappFood's own
 * basket call was seen on the tab. Returns null when nothing is captured.
 */
async function readActiveTabSession(retry = false): Promise<SessionResponse["session"]> {
  const tab = await getTargetTab();
  if (tab?.id === undefined || !tab.url?.startsWith("https://snappfood.ir/")) return null;
  const tabId = tab.id;
  let auth = await getAuth(tabId);
  if (!auth) {
    // Reloading an unpacked extension disconnects existing content scripts
    // without firing permissions.onAdded. Leave a connected, signed-out page
    // alone unless the user explicitly asks us to retry.
    if (retry || (tab.status !== "loading" && (await readExtras(tabId)) === undefined)) {
      await startRecovery(tab, retry);
    }
    const deadline =
      recoveryDeadlines.get(tabId) ?? (tab.status === "loading" ? Date.now() + 10_000 : 0);
    while (!auth && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      auth = await getAuth(tabId);
    }
  }
  if (!auth) return null;
  recoveryDeadlines.delete(tabId);
  const extras = await readExtras(tabId);

  const fresh: SessionContext = {
    token: auth.token,
    query: auth.query,
    ...(auth.basketId ? { basketId: auth.basketId } : {}),
    ...(extras?.vendorId !== undefined ? { vendorId: extras.vendorId } : {}),
    ...(extras?.vendorMap ? { vendorMap: extras.vendorMap } : {}),
    ...(extras?.vendorInfo ? { vendorInfo: extras.vendorInfo } : {}),
  };
  // Not stored in extrasCache: it describes the tab's current state, not a constant.
  return {
    ...mergeSession(fresh),
    ...(auth.basketSeen ? { serverBasketActive: true } : {}),
  };
}

async function readActiveTabLocalStorage(key: string): Promise<string | null> {
  const tabId = await getTargetTabId();
  if (tabId === undefined) return null;
  // Read the page's own localStorage directly. This is more robust than relying
  // on the content script being injected and responsive.
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      args: [key],
      func: (k: string) => {
        try {
          return window.localStorage.getItem(k);
        } catch {
          return null;
        }
      },
    });
    return (results[0]?.result as string | null | undefined) ?? null;
  } catch {
    // Fallback to the content-script path.
    try {
      const res = (await chrome.tabs.sendMessage(tabId, {
        type: "READ_LOCAL_STORAGE",
        key,
      })) as LocalStorageResponse;
      return res?.value ?? null;
    } catch {
      return null;
    }
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
