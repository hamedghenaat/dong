import { describe, it, expect } from "vitest";
import { parseLocalBasket } from "./local-basket.js";

// Real persist:root shape: a JSON object whose `baskets` is itself a JSON string.
function persistRoot(baskets: unknown): string {
  return JSON.stringify({
    baskets: JSON.stringify(baskets),
    _persist: { version: -1, rehydrated: true },
  });
}

describe("parseLocalBasket", () => {
  it("returns null when there is no basket / no products", () => {
    expect(parseLocalBasket(null)).toBeNull();
    expect(parseLocalBasket(persistRoot({}))).toBeNull();
    expect(
      parseLocalBasket(
        persistRoot({ "7jrx8m": { vendor: { vendorCode: "7jrx8m" }, products: [] } }),
      ),
    ).toBeNull();
  });

  it("parses products, selected toppings, vendor, address and coupon", () => {
    const root = persistRoot({
      "7jrx8m": {
        basketType: "normal",
        addressId: 60535938,
        expeditionType: "DELIVERY",
        source: "menu",
        selectedCoupon: { id: 3768942 },
        updatedAt: 1780839911754,
        vendor: { vendorCode: "7jrx8m", name: "x" },
        products: [
          {
            id: 31425114,
            count: 1,
            toppings: [
              { id: 31425764, title: "پک", price: 8000, selected: true },
              { id: 31425765, title: "نان", price: 11500, selected: false },
            ],
          },
        ],
      },
    });
    const basket = parseLocalBasket(root);
    expect(basket).not.toBeNull();
    expect(basket!.vendorCode).toBe("7jrx8m");
    expect(basket!.addressId).toBe(60535938);
    expect(basket!.expeditionType).toBe("DELIVERY");
    expect(basket!.couponId).toBe(3768942);
    expect(basket!.products).toHaveLength(1);
    expect(basket!.products[0]).toEqual({
      id: 31425114,
      count: 1,
      toppings: [{ id: 31425764, count: 1, price: 8000, title: "پک" }],
    });
  });

  it("picks the most recently updated vendor basket", () => {
    const root = persistRoot({
      old: { vendor: { vendorCode: "old" }, updatedAt: 1, products: [{ id: 1, count: 1 }] },
      new: { vendor: { vendorCode: "new" }, updatedAt: 2, products: [{ id: 2, count: 3 }] },
    });
    const basket = parseLocalBasket(root);
    expect(basket!.vendorCode).toBe("new");
    expect(basket!.products[0]!.id).toBe(2);
  });

  it("matches PWA product ids to server ids and avoids duplicate titles", () => {
    const basket = parseLocalBasket(
      persistRoot({
        vendor: {
          products: [
            { id: "123-normal", count: 1, productTitle: " Pizza ", title: "Pizza" },
            { id: "456", count: 1, productTitle: "Pizza", title: " Large " },
            { id: "invalid-id", count: 1 },
            { id: "9007199254740993-normal", count: 1 },
          ],
        },
      }),
    );
    expect(basket?.products).toMatchObject([
      { id: 123, title: "Pizza" },
      { id: 456, title: "Pizza - Large" },
    ]);
  });
});
