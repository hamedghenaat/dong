/**
 * Pure toolbar-badge text, derived from SnappFood's own basket and pending
 * responses that the worker fetched with its own GET. It never throws.
 */

/** Item count of a basket response: "" when empty, "99+" above 99. */
export function badgeFromBasket(raw: unknown): string {
  try {
    const data = (raw as { data?: { products?: unknown; basket?: { products?: unknown } } })?.data;
    const products = data?.basket?.products ?? data?.products;
    if (!Array.isArray(products)) return "";
    const items = products.reduce(
      (acc: number, p: unknown) => acc + (Number((p as { count?: unknown })?.count) || 0),
      0,
    );
    if (items <= 0) return "";
    return items > 99 ? "99+" : String(items);
  } catch {
    return "";
  }
}

/** A dot when the pending list holds at least one active order, else "". */
export function badgeFromPending(raw: unknown): string {
  try {
    const orders = (raw as { data?: { orders?: unknown } })?.data?.orders;
    return Array.isArray(orders) && orders.length > 0 ? "•" : "";
  } catch {
    return "";
  }
}
