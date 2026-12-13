/**
 * Pure guard for the background worker's EXECUTE_REQUEST. Only read-only HTTPS
 * requests to exactly snappfood.ir are allowed, so the worker cannot be used as
 * a general-purpose fetcher.
 */

import type { RequestSpec } from "@snappdong/providers";

const ALLOWED_HOSTNAME = "snappfood.ir";

/** Throws unless the request is an HTTPS GET to exactly snappfood.ir. */
export function assertAllowedRequest(spec: RequestSpec): void {
  let url: URL;
  try {
    url = new URL(spec.url);
  } catch {
    throw new Error("forbidden request: invalid url");
  }
  if (url.protocol !== "https:") throw new Error("forbidden request: protocol");
  if (url.hostname !== ALLOWED_HOSTNAME) throw new Error("forbidden request: host");
  if (spec.method !== "GET") throw new Error("forbidden request: method");
}
