/**
 * Sanitized SnappFood payload fixtures used by the adapter tests. All values are
 * placeholders; no real tokens, names, or personal data.
 *
 * Note: the reorder sample's `products` array is intentionally partial, so it does
 * NOT reconcile to `totalPrice`. Reconciliation is proven separately in
 * core-domain's billing tests with a complete synthetic order.
 */

export const basketSample = {
  status: true,
  data: {
    basket: {
      id: "user-1000000066442",
      isBasketValid: true,
      isSpecial: true,
      prices: [
        { alias: "TOTAL_PRICE", value: 774000 },
        { alias: "VAT_PRICE", value: 0 },
        {
          alias: "DELIVERY_PRICE",
          value: 0,
          deliveryPriceBeforeProDiscount: 21300,
          proDeliveryDiscount: 21300,
        },
        {
          alias: "TOTAL_DISCOUNT_PRICE",
          value: 131800,
          details: [
            { alias: "TOTAL_PRODUCT_DISCOUNT", value: 98000 },
            { alias: "COUPON_DISCOUNT", value: 33800 },
            { alias: "PRO_DISCOUNT", value: 33800 },
          ],
        },
      ],
      total: 642200,
      coupon_list: [
        {
          id: 3372716,
          is_auto_selected: true,
          is_selected: true,
          reward_packet: { basketDiscount: { type: "percent", value: 5, maxDiscount: 1000000 } },
        },
      ],
      products: [
        { id: 29422913, count: 1, price: 250000, dealProjectCode: null },
        { id: 7083695, count: 1, price: 490000, dealProjectCode: "0jggoq", isSpecial: true },
      ],
      vendor: { id: 66442, name: "<VENDOR_NAME>" },
      ruleInput: "superType:RESTAURANT|productTotalPrice:774000",
    },
  },
} as const;

// Real "rich" basket response (PUT /mobile/v2/basket/<id>): products carry
// title, per-line VAT and toppings. Reconciles: TOTAL_PRICE 1511500
// + VAT 143592 − discount 75575 + delivery 0 = total 1579517.
export const basketRichSample = {
  status: true,
  data: {
    basket: {
      id: "user-10000000443818",
      isBasketValid: true,
      isSpecial: false,
      prices: [
        { alias: "TOTAL_PRICE", value: 1511500 },
        { alias: "VAT_PRICE", value: 143592 },
        { alias: "DELIVERY_PRICE", value: 0, tag: "delivery" },
        {
          alias: "TOTAL_DISCOUNT_PRICE",
          value: 75575,
          details: [
            { alias: "COUPON_DISCOUNT", value: 75575 },
            { alias: "PRO_DISCOUNT", value: 75575 },
          ],
        },
      ],
      total: 1579517,
      coupon_list: [
        {
          id: 3768942,
          is_auto_selected: true,
          is_selected: true,
          reward_packet: {
            basketDiscount: { type: "percent", value: 5, cashBack: false, maxDiscount: 1000000 },
          },
        },
      ],
      products: [
        {
          id: 31425111,
          isSpecial: false,
          count: 1,
          title: "Sample Item A",
          price: 1500000,
          containerPrice: 0,
          discount: 0,
          vat: 10,
          toppings: [{ id: 31425765, title: " نان", count: 1, price: 11500 }],
          dealProjectCode: null,
        },
      ],
      vendor: { id: 443818, name: "Sample Vendor" },
      ruleInput: "superType:RESTAURANT|productTotalPrice:1511500",
    },
  },
} as const;

// Real flat GET `/mobile/v2/basket/<id>?fullResponse=true`: the basket object is
// `data` itself (no `data.basket`). Products carry no title or VAT. Reconciles:
// TOTAL_PRICE 659500 − discount 164875 + VAT 51362 + delivery 19000 + service 7500
// = total 572487.
export const basketFlatGetSample = {
  status: true,
  data: {
    id: "user-1000000066442",
    isBasketValid: true,
    isSpecial: true,
    prices: [
      { alias: "TOTAL_PRICE", value: 659500 },
      { alias: "VAT_PRICE", value: 51362 },
      { alias: "DELIVERY_PRICE", value: 19000 },
      { alias: "FOOD_PRO_SUBSCRIPTION", value: 0 },
      { alias: "SERVICE_FEE", value: 7500 },
      {
        alias: "TOTAL_DISCOUNT_PRICE",
        value: 164875,
        details: [{ alias: "TOTAL_PRODUCT_DISCOUNT", value: 164875 }],
      },
    ],
    total: 572487,
    coupon_list: [],
    products: [
      { id: 38451359, isSpecial: true, count: 1, price: 659500, discount: 164875, toppings: [] },
    ],
    vendor: { id: 443818, name: "Sample Vendor" },
  },
} as const;

export const reorderSample = {
  status: true,
  data: {
    count: 630,
    orders: [
      {
        orderId: 900000002,
        orderCode: "ordcode1",
        vendorTitle: "<VENDOR_NAME>",
        totalPrice: 11938980,
        vatAmount: 1085280,
        subTotalDiscount: 0,
        couponDiscountAmount: 571200,
        sumAllDiscount: 571200,
        deliveryFee: 900,
        grossDeliveryFee: 45900,
        serviceFee: 0,
        products: [
          {
            id: 4212413,
            orderProductId: 1885131424,
            rootOrderProductId: null,
            count: 18,
            title: "<PRODUCT_TITLE>",
            price: 550000,
            discount: 0,
            containerPrice: 0,
            vat: 10,
            usedToppings: [
              {
                id: 6586076,
                rootOrderProductId: "1885131424",
                count: 18,
                title: "<TOPPING_TITLE>",
                price: 10000,
                discount: 0,
                vat: 10,
              },
            ],
          },
          {
            id: 23012496,
            rootOrderProductId: "1885131424",
            count: 18,
            title: "<TOPPING_TITLE>",
            price: 15000,
            discount: 0,
            vat: 10,
          },
        ],
      },
    ],
  },
} as const;

// Mirrors the real `userPendingOrders` response when the user has no active
// order: `data.orders` is empty, with extra fields the schema must tolerate via
// passthrough (vendorTitle, pub_sub_token, show_butler_fab).
export const pendingEmptySample = {
  status: true,
  data: {
    orders: [],
    last_not_reviewed_order: {
      orderCode: "ordcode1",
      vendorTitle: "Sample Vendor B",
      orderId: 900000002,
    },
    pub_sub_token: "redacted.pub.sub",
    show_butler_fab: true,
  },
} as const;

// Real `userPendingOrders` with an active (paid, in-progress) order: a tracking
// record with the order's identity/status but NO line items. We read `code` to
// fetch the full detail.
export const pendingActiveSample = {
  status: true,
  data: {
    orders: [
      {
        orderId: 900000001,
        status: "Sample status",
        code: "smplcode",
        vendor: "Sample Vendor",
        vendorCode: "smplvc",
        vendorId: "458947",
        isDelivered: false,
      },
    ],
    last_not_reviewed_order: {
      orderCode: "smplcode",
      vendorTitle: "Sample Vendor",
      orderId: 900000001,
    },
    pub_sub_token: "redacted.pub.sub",
    show_butler_fab: true,
  },
} as const;

// Real `getOrderDetailData` response: full detail for one order. Reconciles:
// gross 454000 − itemDiscount 21750 − coupon 21613 + VAT 41063 + delivery 0
// = total 451700.
export const orderDetailSample = {
  orderState: "19",
  primaryState: 4,
  secondaryState: 19,
  order: { orderId: 900000001, orderCode: "smplcode" },
  vendor: { name: "Sample Vendor", vendorId: 458947, vendorCode: "smplvc", type: "RESTAURANT" },
  prices: {
    containerPrice: 0,
    deliveryFee: 0,
    grossDeliveryFee: 39600,
    vatAmount: 41063,
    totalPrice: 451700,
    subTotalDiscount: 21750,
    couponDiscountAmount: 21613,
    sumAllDiscount: 43363,
    serviceFee: 0,
  },
  products: [
    {
      productVariationId: 33367659,
      productId: null,
      title: "Sample Item A",
      price: 435000,
      totalPrice: 413250,
      quantity: 1,
      productDiscount: 21750,
      toppings: [
        {
          productVariationId: 33434309,
          productId: null,
          title: "Sample Topping",
          price: 19000,
          totalPrice: 19000,
          quantity: 1,
          productDiscount: 0,
        },
      ],
    },
  ],
} as const;

// Real flat GET `/mobile/v2/basket/<id>?fullResponse=true` for a product with a
// required topping (packaging fee). Toppings carry only {id, count}: no price.
// The topping value is the gap between TOTAL_PRICE and the product price.
// Reconciles: TOTAL_PRICE 970000 + VAT 97000 + delivery 57000 = total 1124000.
export const basketToppingGetSample = {
  status: true,
  data: {
    id: "user-REDACTED",
    prices: [
      { alias: "TOTAL_PRICE", value: 970000 },
      { alias: "VAT_PRICE", value: 97000 },
      { alias: "DELIVERY_PRICE", value: 57000 },
      { alias: "FOOD_PRO_SUBSCRIPTION", value: 0 },
    ],
    total: 1124000,
    coupon_list: [
      {
        id: 1,
        title: "ارسال رایگان",
        is_selected: false,
        is_auto_selected: false,
        reward_packet: {
          deliveryDiscount: { type: "percent", value: 100, maxDiscount: 50000 },
          basketDiscount: null,
          packagingDiscount: null,
          taxDiscount: null,
        },
      },
    ],
    products: [
      {
        id: 38893005,
        isSpecial: false,
        count: 1,
        price: 920000,
        discount: 0,
        toppings: [{ id: 38895119, count: 1 }],
      },
    ],
    vendor: { id: 68781, name: "Test vendor" },
  },
} as const;
