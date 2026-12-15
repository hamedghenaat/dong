import { describe, it, expect } from "vitest";
import { badgeFromBasket, badgeFromPending } from "./badge.js";

const basket = (products: unknown) => ({ status: true, data: { basket: { products } } });

describe("badgeFromBasket", () => {
  it("sums the counts of every product", () => {
    expect(badgeFromBasket(basket([{ count: 2 }, { count: 3 }]))).toBe("5");
  });

  it("reads a flat basket GET before and after removing the last item", () => {
    expect(badgeFromBasket({ data: { products: [{ count: 2 }] } })).toBe("2");
    expect(badgeFromBasket({ data: { products: [] } })).toBe("");
  });

  it("shows 99+ above 99 items", () => {
    expect(badgeFromBasket(basket([{ count: 60 }, { count: 40 }]))).toBe("99+");
    expect(badgeFromBasket(basket([{ count: 99 }]))).toBe("99");
  });

  it("is empty for an empty or zero basket", () => {
    expect(badgeFromBasket(basket([]))).toBe("");
    expect(badgeFromBasket(basket([{ count: 0 }]))).toBe("");
  });

  it("treats malformed counts as zero", () => {
    expect(badgeFromBasket(basket([{ count: "x" }, { count: null }, {}, null]))).toBe("");
    expect(badgeFromBasket(basket([{ count: "2" }]))).toBe("2");
  });

  it("returns empty for malformed input without throwing", () => {
    expect(badgeFromBasket(null)).toBe("");
    expect(badgeFromBasket(undefined)).toBe("");
    expect(badgeFromBasket("nope")).toBe("");
    expect(badgeFromBasket({})).toBe("");
    expect(badgeFromBasket({ data: { basket: { products: "x" } } })).toBe("");
  });
});

describe("badgeFromPending", () => {
  it("shows a dot when there is an active order", () => {
    expect(badgeFromPending({ data: { orders: [{ orderId: 1 }] } })).toBe("•");
  });

  it("is empty when there are no orders", () => {
    expect(badgeFromPending({ data: { orders: [] } })).toBe("");
    expect(badgeFromPending({ data: {} })).toBe("");
  });

  it("returns empty for malformed input without throwing", () => {
    expect(badgeFromPending(null)).toBe("");
    expect(badgeFromPending({ data: { orders: "x" } })).toBe("");
    expect(badgeFromPending(42)).toBe("");
  });
});
