/**
 * chrome.storage.session keys shared by the popup and the background worker.
 * Kept in one module so the writer and the clearer cannot drift apart.
 */

/** Persisted popup view (RAM-only session storage). */
export const VIEW_KEY = "dd:view";

/**
 * Per-tab captured auth (token and non-secret query), RAM-only session storage.
 * Written only by the background worker so it survives worker suspension.
 */
export const AUTH_KEY = "dd:auth";
