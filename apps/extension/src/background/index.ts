/**
 * Background service worker.
 *
 * Responsibilities:
 *  - EXECUTE_REQUEST: perform the authenticated fetch. Auth is the Bearer token
 *    carried in the request headers; `credentials: 'omit'` guarantees NO cookies
 *    are ever sent. Raw payloads are returned to the popup and never persisted
 *    or logged.
 *  - GET_SESSION: ask the active tab's content script for the captured session
 *    (Bearer token + query params). Held only in the content script's memory.
 *  - CLEAR_CACHE: nothing is cached on disk; this is a no-op placeholder kept for
 *    an explicit privacy control.
 */

import type {
  RuntimeMessage,
  ExecuteResponse,
  SessionResponse,
  PayloadsResponse,
  LocalStorageResponse,
} from "@snappdong/platform";
import type { RequestSpec, SessionContext } from "@snappdong/providers";

/**
 * In-memory cache (service-worker RAM only, never disk) that survives page
 * navigations. The content script's capture is per-page, so the basketId/vendorId
 * seen on the menu page would be lost when the user navigates; we remember them
 * here so the basket can still be synced from any page.
 */
let sessionCache: SessionContext | null = null;

function mergeSession(fresh: SessionContext | null): SessionContext | null {
  if (fresh?.token) {
    const vendorMap = { ...(sessionCache?.vendorMap ?? {}), ...(fresh.vendorMap ?? {}) };
    const vendorInfo = { ...(sessionCache?.vendorInfo ?? {}), ...(fresh.vendorInfo ?? {}) };
    sessionCache = {
      token: fresh.token,
      query: { ...(sessionCache?.query ?? {}), ...fresh.query },
      // Keep a previously-seen basketId/vendorId if this page didn't surface one.
      ...((fresh.basketId ?? sessionCache?.basketId)
        ? { basketId: fresh.basketId ?? sessionCache?.basketId }
        : {}),
      ...((fresh.vendorId ?? sessionCache?.vendorId) !== undefined
        ? { vendorId: fresh.vendorId ?? sessionCache?.vendorId }
        : {}),
      ...(Object.keys(vendorMap).length > 0 ? { vendorMap } : {}),
      ...(Object.keys(vendorInfo).length > 0 ? { vendorInfo } : {}),
    };
  }
  return sessionCache;
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, sendResponse) => {
  switch (message.type) {
    case "EXECUTE_REQUEST":
      executeRequest(message.spec)
        .then((data) => sendResponse({ ok: true, data } satisfies ExecuteResponse))
        .catch((err: unknown) =>
          sendResponse({ ok: false, error: errorMessage(err) } satisfies ExecuteResponse),
        );
      return true; // async response

    case "GET_SESSION":
      readActiveTabSession()
        .then((session) => sendResponse({ session } satisfies SessionResponse))
        .catch(() => sendResponse({ session: null } satisfies SessionResponse));
      return true;

    case "GET_PAYLOADS":
      readActiveTabPayloads()
        .then((payloads) => sendResponse({ payloads } satisfies PayloadsResponse))
        .catch(() => sendResponse({ payloads: {} } satisfies PayloadsResponse));
      return true;

    case "GET_LOCAL_STORAGE":
      readActiveTabLocalStorage(message.key)
        .then((value) => sendResponse({ value } satisfies LocalStorageResponse))
        .catch(() => sendResponse({ value: null } satisfies LocalStorageResponse));
      return true;

    case "SET_BADGE": {
      const tabId = sender.tab?.id;
      if (tabId !== undefined) {
        void chrome.action.setBadgeBackgroundColor({ color: "#e6123d", tabId });
        void chrome.action.setBadgeText({ tabId, text: message.text });
      }
      return false;
    }

    case "CLEAR_CACHE":
      sessionCache = null;
      sendResponse({ ok: true });
      return false;

    default:
      return false;
  }
});

async function executeRequest(spec: RequestSpec): Promise<unknown> {
  let path = spec.url;
  try {
    path = new URL(spec.url).pathname;
  } catch {
    /* keep raw url */
  }
  const response = await fetch(spec.url, {
    method: spec.method,
    headers: spec.headers,
    ...(spec.body !== undefined ? { body: spec.body } : {}),
    credentials: "omit", // Bearer-only auth; never send cookies.
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${path}`);
  }
  return response.json();
}

async function readActiveTabSession(): Promise<SessionResponse["session"]> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;
  try {
    const res = (await chrome.tabs.sendMessage(tab.id, { type: "READ_SESSION" })) as SessionResponse;
    return mergeSession(res?.session ?? null);
  } catch {
    // Content script not present; fall back to whatever we cached earlier.
    return sessionCache;
  }
}

async function readActiveTabPayloads(): Promise<PayloadsResponse["payloads"]> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return {};
  try {
    const res = (await chrome.tabs.sendMessage(tab.id, { type: "READ_PAYLOADS" })) as PayloadsResponse;
    return res?.payloads ?? {};
  } catch {
    return {};
  }
}

async function readActiveTabLocalStorage(key: string): Promise<string | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;
  // Read the page's own localStorage directly. This is more robust than relying
  // on the content script being injected and responsive.
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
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
      const res = (await chrome.tabs.sendMessage(tab.id, {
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
