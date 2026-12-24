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

/** popup -> background: execute an authenticated request via the active tab session. */
export interface ExecuteRequestMessage {
  type: "EXECUTE_REQUEST";
  spec: RequestSpec;
}

/** popup -> background: read the session context captured on the active tab. */
export interface GetSessionMessage {
  type: "GET_SESSION";
  /** Explicit retry may refresh a connected page with no observed session. */
  retry?: boolean;
}

/** popup -> background: read a localStorage key from the active tab's page. */
export interface GetLocalStorageMessage {
  type: "GET_LOCAL_STORAGE";
  key: string;
}

/** popup/options -> background: drop the captured auth and cached session extras. */
export interface ClearCacheMessage {
  type: "CLEAR_CACHE";
}

/** extension page -> background: check the public repository version. */
export interface CheckForUpdateMessage {
  type: "CHECK_FOR_UPDATE";
}

/**
 * background/content -> popup: SnappFood data changed; re-load. Sent after the
 * worker sees a basket or pending call complete, and on a local-basket change.
 */
export interface PayloadUpdatedMessage {
  type: "PAYLOAD_UPDATED";
  kind: InvoiceSource;
}

/** background -> content (isolated world): please report non-secret session extras (never the token). */
export interface ReadSessionMessage {
  type: "READ_SESSION";
}

/** background -> content (isolated world): read a localStorage key from the page. */
export interface ReadLocalStorageMessage {
  type: "READ_LOCAL_STORAGE";
  key: string;
}

export type RuntimeMessage =
  | ExecuteRequestMessage
  | GetSessionMessage
  | GetLocalStorageMessage
  | ClearCacheMessage
  | CheckForUpdateMessage
  | PayloadUpdatedMessage
  | ReadSessionMessage
  | ReadLocalStorageMessage;

export type ExecuteResponse = { ok: true; data: unknown } | { ok: false; error: string };
export type SessionResponse = { session: SessionContext | null };
/** Non-secret session details the content script observed (never the token). */
export type SessionExtras = Pick<SessionContext, "vendorId" | "vendorMap" | "vendorInfo">;
export type ExtrasResponse = { extras: SessionExtras | null };
export type LocalStorageResponse = { value: string | null };
export interface UpdateResponse {
  currentVersion: string;
  latestVersion?: string;
  updateAvailable: boolean;
  repositoryUrl: string;
  error?: string;
}
