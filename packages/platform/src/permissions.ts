/**
 * Optional host-permission helpers. We never request all-sites access; only the
 * specific supported origin, and only on first use.
 */

export const SNAPPFOOD_ORIGIN = "https://snappfood.ir/*";

export async function hasHostPermission(origin: string = SNAPPFOOD_ORIGIN): Promise<boolean> {
  return chrome.permissions.contains({ origins: [origin] });
}

/** Must be called from a user gesture (e.g. a button click in the popup). */
export async function requestHostPermission(origin: string = SNAPPFOOD_ORIGIN): Promise<boolean> {
  return chrome.permissions.request({ origins: [origin] });
}

export async function removeHostPermission(origin: string = SNAPPFOOD_ORIGIN): Promise<boolean> {
  return chrome.permissions.remove({ origins: [origin] });
}
