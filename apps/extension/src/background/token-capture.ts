/**
 * Pure parser for the observe-only `chrome.webRequest` events. It turns one
 * outgoing SnappFood `/mobile/` request into an observation. It has no Chrome
 * APIs, so it can be unit tested. The token is never logged.
 */

import { isValidBasketId, isValidToken, sanitizeQuery } from "../shared/validate.js";

export interface CapturedAuth {
  token: string;
  query: Record<string, string>;
  basketId?: string;
  /** SnappFood's own basket call was seen on this tab (the server basket is current). */
  basketSeen?: boolean;
}

export type AuthObservation =
  | { kind: "auth"; auth: CapturedAuth }
  | { kind: "no-auth" } // a /mobile/ call without a usable Bearer header (e.g. logged out)
  | null; // not a request we care about

const BASKET_PATH_RE = /\/basket\/([^/?]+)/;

/** Classify one outgoing request by its URL and request headers. */
export function parseAuthObservation(
  url: string,
  headers: { name: string; value?: string }[] | undefined,
): AuthObservation {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (u.hostname !== "snappfood.ir") return null;
  if (!u.pathname.includes("/mobile/")) return null;

  const header = headers?.find((h) => h.name.toLowerCase() === "authorization");
  const token = header?.value?.replace(/^Bearer\s+/i, "").trim();
  if (!token || !isValidToken(token)) return { kind: "no-auth" };

  const query = sanitizeQuery(Object.fromEntries(u.searchParams));
  const match = u.pathname.match(BASKET_PATH_RE);
  const basketId = match && isValidBasketId(match[1]) ? match[1] : undefined;

  return {
    kind: "auth",
    auth: { token, query, ...(basketId ? { basketId } : {}) },
  };
}

/** Which SnappFood API call a URL is, for the calls we react to. */
export function classifyApiCall(url: string): "basket" | "pending" | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (u.hostname !== "snappfood.ir") return null;
  if (!u.pathname.includes("/mobile/")) return null;
  if (/\/basket\//.test(u.pathname)) return "basket";
  if (/userPendingOrders|getOrderDetailData/.test(u.pathname)) return "pending";
  return null;
}

/** True for requests this extension made itself (must be ignored to avoid loops). */
export function isOwnRequest(initiator: string | undefined, extensionOrigin: string): boolean {
  return initiator === extensionOrigin;
}
