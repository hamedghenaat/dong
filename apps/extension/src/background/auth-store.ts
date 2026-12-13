/**
 * Per-tab store for the auth captured by `chrome.webRequest`. The Bearer token
 * lives in RAM and is mirrored to `chrome.storage.session`, which Chrome keeps in
 * RAM and never writes to disk. That mirror lets the token survive when the MV3
 * worker is suspended. The token is removed on logout, tab close and Clear data.
 * It is never logged.
 */

import { AUTH_KEY } from "../shared/storage-keys.js";
import { isValidBasketId, isValidToken, sanitizeQuery } from "../shared/validate.js";
import type { AuthObservation, CapturedAuth } from "./token-capture.js";

/** Key for requests made by SnappFood's own service worker (no tab). */
const NO_TAB_KEY = -1;

const auths = new Map<number, CapturedAuth>();
let hydrated: Promise<void> | null = null;
let writeChain: Promise<void> = Promise.resolve();

// Session storage is RAM-only, but by default only trusted extension contexts
// can read it. Make sure content scripts cannot read the token from it.
void chrome.storage.session
  .setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })
  .catch(() => undefined);

/** Re-validate every stored entry and drop anything malformed. */
function sanitizeStored(value: unknown): Record<string, CapturedAuth> {
  const out: Record<string, CapturedAuth> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [key, entry] of Object.entries(value)) {
    if (!/^-?\d+$/.test(key) || !entry || typeof entry !== "object") continue;
    const raw = entry as Record<string, unknown>;
    if (!isValidToken(raw.token)) continue;
    const auth: CapturedAuth = { token: raw.token, query: sanitizeQuery(raw.query) };
    if (isValidBasketId(raw.basketId)) auth.basketId = raw.basketId;
    if (raw.basketSeen === true) auth.basketSeen = true;
    out[key] = auth;
  }
  return out;
}

/** Load the mirror once per worker lifetime. Entries already in RAM win. */
function ensureHydrated(): Promise<void> {
  hydrated ??= (async () => {
    try {
      const stored = await chrome.storage.session.get(AUTH_KEY);
      const clean = sanitizeStored(stored[AUTH_KEY]);
      for (const [key, auth] of Object.entries(clean)) {
        const tabId = Number(key);
        if (!auths.has(tabId)) auths.set(tabId, auth);
      }
    } catch {
      /* storage unavailable: start empty */
    }
  })();
  return hydrated;
}

/** Write the whole map to the mirror. Writes run one after another. */
function persist(): Promise<void> {
  const snapshot: Record<string, CapturedAuth> = {};
  for (const [tabId, auth] of auths) snapshot[String(tabId)] = auth;
  writeChain = writeChain
    .then(() =>
      auths.size === 0
        ? chrome.storage.session.remove(AUTH_KEY)
        : chrome.storage.session.set({ [AUTH_KEY]: snapshot }),
    )
    .catch(() => undefined);
  return writeChain;
}

/**
 * Apply one observation from the webRequest listener. An `auth` observation
 * stores the entry. A `no-auth` observation (e.g. logged out) drops that tab's
 * entry. `null` is ignored.
 */
export async function recordObservation(
  tabId: number,
  obs: Exclude<AuthObservation, null>,
): Promise<void> {
  await ensureHydrated();
  const key = tabId < 0 ? NO_TAB_KEY : tabId;
  if (obs.kind === "no-auth") {
    auths.delete(key);
  } else {
    const prev = auths.get(key);
    const basketId = obs.auth.basketId ?? prev?.basketId;
    auths.set(key, {
      token: obs.auth.token,
      query: sanitizeQuery({ ...prev?.query, ...obs.auth.query }),
      ...(basketId ? { basketId } : {}),
      ...(prev?.basketSeen ? { basketSeen: true } : {}),
    });
  }
  await persist();
}

/**
 * The auth for a tab. Falls back to the no-tab entry when the tab has none.
 * Returns null when nothing has been captured.
 *
 * Note: SnappFood's service worker makes some calls (e.g. /mobile/v2/basket/{id}/tree-tags)
 * that are intercepted by webRequest with tabId=-1 (NO_TAB_KEY). If the tab itself has no
 * basketId yet but the no-tab entry does, we borrow it here so the caller can use it.
 */
export async function getAuth(tabId: number | undefined): Promise<CapturedAuth | null> {
  await ensureHydrated();
  const direct = tabId === undefined ? undefined : auths.get(tabId);
  const noTab = auths.get(NO_TAB_KEY);
  if (direct) {
    // If the tab entry exists but lacks basketId, try borrowing from no-tab.
    if (!direct.basketId && noTab?.basketId) {
      return { ...direct, basketId: noTab.basketId };
    }
    return direct;
  }
  return noTab ?? null;
}

/** Remember that SnappFood's own basket call was seen on this tab. */
export async function markBasketSeen(tabId: number): Promise<void> {
  await ensureHydrated();
  const prev = tabId >= 0 ? auths.get(tabId) : undefined;
  if (!prev || prev.basketSeen) return;
  auths.set(tabId, { ...prev, basketSeen: true });
  await persist();
}

/** Drop one tab's auth (tab closed). */
export async function forgetTab(tabId: number): Promise<void> {
  await ensureHydrated();
  if (auths.delete(tabId)) await persist();
}

/** Drop every captured auth (Clear data). */
export async function clearAll(): Promise<void> {
  await ensureHydrated();
  auths.clear();
  await persist();
}
