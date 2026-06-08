/**
 * Typed message protocol shared by the popup, background service worker and
 * content scripts. Keeping it in one place prevents drift between senders and
 * handlers.
 */

import type { RequestSpec, SessionContext, InvoiceSource } from "@snappdong/providers";

export const SNAPPDONG_PORT = "snappdong";

/** Sent by the page-world hook to the content script when it captures a session. */
export interface CapturedSessionMessage {
  source: "snappdong-hook";
  token: string;
  query: Record<string, string>;
  basketId?: string;
}

/** Sent by the page-world hook with a captured API RESPONSE body. */
export interface CapturedPayloadMessage {
  source: "snappdong-payload";
  kind: InvoiceSource;
  payload: unknown;
}

/** Raw payloads captured from the page, by source. */
export type CapturedPayloads = Partial<Record<InvoiceSource, unknown>>;

/** popup -> background: execute an authenticated request via the active tab session. */
export interface ExecuteRequestMessage {
  type: "EXECUTE_REQUEST";
  spec: RequestSpec;
}

/** popup -> background: read the session context captured on the active tab. */
export interface GetSessionMessage {
  type: "GET_SESSION";
}

/** popup -> background: read API response payloads captured on the active tab. */
export interface GetPayloadsMessage {
  type: "GET_PAYLOADS";
}

/** popup -> background: read a localStorage key from the active tab's page. */
export interface GetLocalStorageMessage {
  type: "GET_LOCAL_STORAGE";
  key: string;
}

/** popup/options -> background: drop any in-memory cached session/payloads. */
export interface ClearCacheMessage {
  type: "CLEAR_CACHE";
}

/**
 * content -> background: set the toolbar badge for the sender's tab. Sent when an
 * active basket/order is captured so the icon shows there's something to split.
 * Empty text clears the badge.
 */
export interface SetBadgeMessage {
  type: "SET_BADGE";
  text: string;
}

/**
 * content -> popup: a fresh API payload was captured (e.g. the basket changed
 * after an add-to-cart). The popup, if open, re-loads so totals update live.
 */
export interface PayloadUpdatedMessage {
  type: "PAYLOAD_UPDATED";
  kind: InvoiceSource;
}

/** background -> content (isolated world): please report the latest session. */
export interface ReadSessionMessage {
  type: "READ_SESSION";
}

/** background -> content (isolated world): please report captured payloads. */
export interface ReadPayloadsMessage {
  type: "READ_PAYLOADS";
}

/** background -> content (isolated world): read a localStorage key from the page. */
export interface ReadLocalStorageMessage {
  type: "READ_LOCAL_STORAGE";
  key: string;
}

export type RuntimeMessage =
  | ExecuteRequestMessage
  | GetSessionMessage
  | GetPayloadsMessage
  | GetLocalStorageMessage
  | ClearCacheMessage
  | SetBadgeMessage
  | PayloadUpdatedMessage
  | ReadSessionMessage
  | ReadPayloadsMessage
  | ReadLocalStorageMessage;

export type ExecuteResponse = { ok: true; data: unknown } | { ok: false; error: string };
export type SessionResponse = { session: SessionContext | null };
export type PayloadsResponse = { payloads: CapturedPayloads };
export type LocalStorageResponse = { value: string | null };
