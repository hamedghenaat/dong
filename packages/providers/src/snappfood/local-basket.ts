/**
 * Parse the SnappFood PWA's frontend basket out of its `localStorage`
 * (`persist:root`). The store is doubly-encoded: `persist:root` is a JSON object
 * whose `baskets` value is ITSELF a JSON string keyed by vendor code. We pick
 * the most-recently-updated vendor basket that has products and normalize it
 * into a `LocalBasket` the provider can turn into a sync request.
 */

import type { LocalBasket, LocalBasketProduct, LocalBasketCoupon } from "../shared/types.js";

interface RawTopping {
  id?: number;
  count?: number;
  price?: number;
  title?: string;
  selected?: boolean;
}

interface RawProduct {
  id?: number | string;
  count?: number;
  price?: number;
  title?: string;
  productTitle?: string;
  isSpecial?: boolean;
  dealProjectCode?: string | null;
  discount?: { amount?: number; ratio?: number } | null;
  toppings?: RawTopping[];
}

interface RawCoupon {
  id?: number;
  rewardPacket?: {
    basketDiscount?: { type?: string; value?: number; maxDiscount?: number } | null;
  } | null;
}

interface RawVendorBasket {
  vendor?: { id?: number; vendorCode?: string; name?: string };
  basketType?: string;
  addressId?: number;
  expeditionType?: string;
  source?: string;
  selectedCoupon?: RawCoupon | null;
  updatedAt?: number;
  products?: RawProduct[];
}

// The PWA appends the basket type (e.g. "123-normal") to the numeric GET id.
function normalizeProductId(id: RawProduct["id"]): number | null {
  const value = typeof id === "string" ? Number(/^(\d+)(?:-\w+)?$/.exec(id)?.[1]) : id;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function normalizeProduct(p: RawProduct): LocalBasketProduct | null {
  const normalizedId = normalizeProductId(p.id);
  if (normalizedId === null) return null;
  const count = Number(p.count) || 0;
  if (count <= 0) return null;
  const toppings = (p.toppings ?? [])
    // localStorage toppings carry full menu options; only `selected` ones are
    // actually in the basket.
    .filter((t) => t.id !== undefined && t.selected !== false)
    .map((t) => ({
      id: t.id as number,
      count: Number(t.count) || 1,
      ...(typeof t.price === "number" ? { price: t.price } : {}),
      ...(t.title ? { title: t.title } : {}),
    }));
  // `productTitle` is the main product name the user sees (e.g. "خوراک جوجه کباب");
  // `title` is the variant/size (e.g. "ران (350 گرمی)"). Prefer the product name
  // and append the variant when it adds detail.
  const product = typeof p.productTitle === "string" ? p.productTitle.trim() : "";
  const variant = typeof p.title === "string" ? p.title.trim() : "";
  const title =
    product && variant && !variant.startsWith(product)
      ? product + " - " + variant
      : variant || product;
  return {
    id: normalizedId,
    count,
    toppings,
    ...(typeof p.price === "number" ? { price: p.price } : {}),
    ...(title ? { title } : {}),
    ...(typeof p.discount?.amount === "number" ? { unitDiscount: p.discount.amount } : {}),
    ...(typeof p.isSpecial === "boolean" ? { isSpecial: p.isSpecial } : {}),
    ...(p.dealProjectCode !== undefined ? { dealProjectCode: p.dealProjectCode } : {}),
  };
}

function normalizeCoupon(raw: RawCoupon | null | undefined): LocalBasketCoupon | undefined {
  if (!raw) return undefined;
  const bd = raw.rewardPacket?.basketDiscount;
  const coupon: LocalBasketCoupon = {};
  if (raw.id !== undefined) coupon.id = raw.id;
  if (bd) {
    if (bd.type === "percent" && typeof bd.value === "number") coupon.percent = bd.value / 100;
    else if (typeof bd.value === "number") coupon.amount = bd.value;
    if (typeof bd.maxDiscount === "number") coupon.maxDiscount = bd.maxDiscount;
  }
  return coupon.id !== undefined || coupon.percent !== undefined || coupon.amount !== undefined
    ? coupon
    : undefined;
}

function toLocalBasket(vendorCode: string, raw: RawVendorBasket): LocalBasket | null {
  const products = (raw.products ?? [])
    .map(normalizeProduct)
    .filter((p): p is LocalBasketProduct => p !== null);
  if (products.length === 0) return null;
  const coupon = normalizeCoupon(raw.selectedCoupon);
  return {
    vendorCode,
    ...(typeof raw.vendor?.id === "number" &&
    Number.isSafeInteger(raw.vendor.id) &&
    raw.vendor.id > 0
      ? { vendorId: raw.vendor.id }
      : {}),
    ...(raw.vendor?.name ? { vendorName: raw.vendor.name } : {}),
    ...(raw.basketType ? { basketType: raw.basketType } : {}),
    ...(raw.addressId !== undefined ? { addressId: raw.addressId } : {}),
    ...(raw.expeditionType ? { expeditionType: raw.expeditionType } : {}),
    ...(raw.source ? { source: raw.source } : {}),
    ...(raw.selectedCoupon?.id !== undefined ? { couponId: raw.selectedCoupon.id } : {}),
    ...(coupon ? { coupon } : {}),
    products,
  };
}

/**
 * Given the raw `persist:root` string, return the requested vendor basket (otherwise the most
 * recently updated vendor basket that has products), or null if none.
 */
export function parseLocalBasket(
  persistRoot: string | null | undefined,
  requestedCode?: string,
): LocalBasket | null {
  if (!persistRoot) return null;
  let root: { baskets?: string };
  try {
    root = JSON.parse(persistRoot);
  } catch {
    return null;
  }
  if (!root.baskets) return null;

  let baskets: Record<string, RawVendorBasket>;
  try {
    baskets = JSON.parse(root.baskets);
  } catch {
    return null;
  }

  let best: LocalBasket | null = null;
  let bestUpdatedAt = -1;
  for (const [vendorCode, raw] of Object.entries(baskets)) {
    const code = raw?.vendor?.vendorCode ?? vendorCode;
    if (requestedCode && code !== requestedCode) continue;
    const candidate = toLocalBasket(code, raw);
    if (!candidate) continue;
    const updatedAt = Number(raw?.updatedAt) || 0;
    if (updatedAt >= bestUpdatedAt) {
      best = candidate;
      bestUpdatedAt = updatedAt;
    }
  }
  return best;
}
