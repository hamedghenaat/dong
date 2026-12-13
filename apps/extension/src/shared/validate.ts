/**
 * Pure validators for data received from the page-world hook. The page can be
 * hostile, so every field is checked before it is kept. Invalid input is
 * dropped, never repaired.
 */

import type { InvoiceSource, VendorInfo } from "@snappdong/providers";

const MAX_TOKEN_LENGTH = 4096;
const TOKEN_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/;
const BASKET_ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const MAX_QUERY_ENTRIES = 40;
const QUERY_KEY_RE = /^[A-Za-z0-9_]{1,40}$/;
const MAX_QUERY_VALUE_LENGTH = 256;
const VENDOR_CODE_RE = /^[A-Za-z0-9_-]{1,32}$/;

/** A JWT-shaped Bearer token of at most 4096 characters. */
export function isValidToken(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_TOKEN_LENGTH && TOKEN_RE.test(value);
}

/** A basket id made only of letters, digits and hyphens (1 to 64 characters). */
export function isValidBasketId(value: unknown): value is string {
  return typeof value === "string" && BASKET_ID_RE.test(value);
}

/** Keep at most 40 well-formed string entries of a captured query string. */
export function sanitizeQuery(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  let kept = 0;
  for (const [key, val] of Object.entries(value)) {
    if (kept >= MAX_QUERY_ENTRIES) break;
    if (!QUERY_KEY_RE.test(key)) continue;
    if (typeof val !== "string" || val.length > MAX_QUERY_VALUE_LENGTH) continue;
    out[key] = val;
    kept += 1;
  }
  return out;
}

/** A positive safe integer vendor id. */
export function isValidVendorId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/** Keep only entries whose vendorCode is well-formed and whose id is valid. */
export function sanitizeVendorInfos(value: unknown): Record<string, VendorInfo> {
  const out: Record<string, VendorInfo> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [code, info] of Object.entries(value)) {
    if (!VENDOR_CODE_RE.test(code)) continue;
    if (!info || typeof info !== "object") continue;
    const raw = info as Record<string, unknown>;
    if (!isValidVendorId(raw.id)) continue;
    const clean: VendorInfo = { id: raw.id };
    if (isNonNegativeFinite(raw.tax)) clean.tax = raw.tax;
    if (isNonNegativeFinite(raw.deliveryFee)) clean.deliveryFee = raw.deliveryFee;
    out[code] = clean;
  }
  return out;
}

/** The invoice sources the popup understands. */
export function isInvoiceSource(value: unknown): value is InvoiceSource {
  return value === "basket" || value === "pending" || value === "reorder";
}
