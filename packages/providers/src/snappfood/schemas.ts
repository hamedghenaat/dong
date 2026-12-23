/**
 * Zod schemas for the SnappFood payloads we read. They validate only the fields
 * the adapter consumes and tolerate unknown/extra fields via `.passthrough()`,
 * so SnappFood adding fields never breaks parsing. Redacted sample values
 * (e.g. "<VENDOR_NAME>") remain valid strings.
 */

import { z } from "zod";

/**
 * Optional number that SnappFood may also send as `null` (e.g. couponDiscountAmount
 * on an order with no coupon). Normalized to `undefined` so the adapter's
 * `?? 0` and `!== undefined` checks behave correctly.
 */
const optNum = z
  .number()
  .nullable()
  .optional()
  .transform((v) => v ?? undefined);

const priceEntry = z
  .object({
    alias: z.string(),
    value: z.number(),
    details: z
      .array(z.object({ alias: z.string(), value: z.number() }).passthrough())
      .nullable()
      .optional(),
  })
  .passthrough();

// GET `/mobile/v2/basket/{id}` reports toppings as just `{id, count}` (no price).
// The adapter reconciles the missing topping value against TOTAL_PRICE.
const basketTopping = z
  .object({
    id: z.number(),
    title: z.string().optional(),
    count: z.number(),
    price: optNum,
    discount: optNum,
    vat: optNum,
  })
  .passthrough();

const basketProduct = z
  .object({
    id: z.number(),
    count: z.number(),
    price: z.number(),
    title: z.string().optional(),
    productTitle: z.string().optional(),
    discount: optNum,
    vat: optNum,
    containerPrice: optNum,
    dealProjectCode: z.string().nullable().optional(),
    isSpecial: z.boolean().optional(),
    toppings: z.array(basketTopping).optional(),
  })
  .passthrough();

const couponEntry = z
  .object({
    id: z.number().optional(),
    is_selected: z.boolean().optional(),
    is_auto_selected: z.boolean().optional(),
    // Real responses send `null` for "no basket discount" (e.g. a free-delivery
    // coupon has `basketDiscount: null`), so both levels accept null.
    reward_packet: z
      .object({
        basketDiscount: z
          .object({
            type: z.string().optional(),
            value: z.number().optional(),
            maxDiscount: z.number().optional(),
          })
          .passthrough()
          .nullable()
          .optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

const basketObject = z
  .object({
    id: z.string().optional(),
    isBasketValid: z.boolean().optional(),
    isSpecial: z.boolean().optional(),
    prices: z.array(priceEntry).nullable().optional(),
    total: optNum,
    coupon_list: z.array(couponEntry).nullable().optional(),
    products: z.array(basketProduct).nullable().optional(),
    vendor: z
      .object({ id: z.union([z.number(), z.string()]), name: z.string() })
      .passthrough()
      .nullable()
      .optional(),
  })
  .passthrough();

export type BasketObject = z.infer<typeof basketObject>;

// Two shapes carry the same basket object: the captured PUT response wraps it as
// `data.basket`, while GET `/mobile/v2/basket/{id}?fullResponse=true` returns it
// flat as `data`. The wrapped form is tried first.
export const basketResponseSchema = z
  .object({
    status: z.boolean().optional(),
    data: z.union([z.object({ basket: basketObject }).passthrough(), basketObject]),
  })
  .passthrough();

export type BasketResponse = z.infer<typeof basketResponseSchema>;

const reorderTopping = z
  .object({
    id: z.number(),
    count: z.number(),
    title: z.string().optional(),
    productTitle: z.string().optional(),
    price: z.number(),
    discount: optNum,
    vat: optNum,
  })
  .passthrough();

const reorderProduct = z
  .object({
    id: z.number(),
    orderProductId: z.number().optional(),
    rootOrderProductId: z.union([z.string(), z.number()]).nullable().optional(),
    count: z.number(),
    title: z.string().optional(),
    price: z.number(),
    discount: optNum,
    containerPrice: optNum,
    vat: optNum,
    usedToppings: z.array(reorderTopping).optional(),
  })
  .passthrough();

const reorderOrder = z
  .object({
    orderId: z.number().optional(),
    orderCode: z.string().optional(),
    vendorTitle: z.string().optional(),
    // Reorder-history orders carry a top-level totalPrice; live *pending* orders
    // (same array shape) may not. Keep it optional and reconcile when present.
    totalPrice: optNum,
    vatAmount: optNum,
    subTotalDiscount: optNum,
    couponDiscountAmount: optNum,
    sumAllDiscount: optNum,
    deliveryFee: optNum,
    serviceFee: optNum,
    containerPrice: optNum,
    grossDeliveryFee: optNum,
    products: z.array(reorderProduct).optional(),
  })
  .passthrough();

export const reorderResponseSchema = z
  .object({
    status: z.boolean().optional(),
    data: z
      .object({
        count: z.number().optional(),
        orders: z.array(reorderOrder).optional(),
      })
      .passthrough(),
  })
  .passthrough();

export type ReorderResponse = z.infer<typeof reorderResponseSchema>;
export type ReorderOrder = z.infer<typeof reorderOrder>;

// A live pending order (userPendingOrders) is a tracking record: it carries the
// order's identity and status but NO line items or prices. To build an invoice
// we read its `code` and fetch the full order detail separately.
const pendingTrackingOrder = z
  .object({
    orderId: z.number(),
    code: z.string().optional(),
    status: z.string().optional(),
    vendor: z.string().optional(),
    vendorCode: z.string().optional(),
    vendorId: z.union([z.string(), z.number()]).optional(),
    isDelivered: z.boolean().optional(),
  })
  .passthrough();

export const pendingOrdersResponseSchema = z
  .object({
    status: z.boolean().optional(),
    data: z
      .object({
        orders: z.array(pendingTrackingOrder).optional(),
        last_not_reviewed_order: z
          .object({ orderCode: z.string().optional(), orderId: z.number().optional() })
          .passthrough()
          .nullable()
          .optional(),
      })
      .passthrough(),
  })
  .passthrough();

export type PendingOrdersResponse = z.infer<typeof pendingOrdersResponseSchema>;

// --- Order detail (getOrderDetailData) ----------------------------------
// Full detail for a single order (used for the active pending order). Unlike the
// pending list, this DOES carry products + an aggregate prices block.

const orderDetailTopping = z
  .object({
    productVariationId: z.number().optional(),
    title: z.string().optional(),
    price: z.number(),
    totalPrice: optNum,
    quantity: z.number(),
    productDiscount: optNum,
  })
  .passthrough();

const orderDetailProduct = z
  .object({
    productVariationId: z.number(),
    productId: z.number().nullable().optional(),
    title: z.string().optional(),
    productTitle: z.string().optional(),
    price: z.number(),
    totalPrice: optNum,
    quantity: z.number(),
    productDiscount: optNum,
    toppings: z.array(orderDetailTopping).optional(),
  })
  .passthrough();

const orderDetailPrices = z
  .object({
    totalPrice: optNum,
    vatAmount: optNum,
    couponDiscountAmount: optNum,
    subTotalDiscount: optNum,
    deliveryFee: optNum,
    serviceFee: optNum,
  })
  .passthrough();

export const orderDetailResponseSchema = z
  .object({
    order: z
      .object({ orderId: z.number().optional(), orderCode: z.string().optional() })
      .passthrough()
      .optional(),
    vendor: z
      .object({
        name: z.string().optional(),
        vendorId: z.union([z.number(), z.string()]).optional(),
        vendorCode: z.string().optional(),
      })
      .passthrough()
      .optional(),
    prices: orderDetailPrices.optional(),
    products: z.array(orderDetailProduct).optional(),
  })
  .passthrough();

export type OrderDetailResponse = z.infer<typeof orderDetailResponseSchema>;
