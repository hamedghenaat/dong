import { describe, it, expect } from "vitest";
import { decodeUserId, resolveBasketId, snappfoodProvider } from "./provider.js";

// JWT with payload {"userId":"10000000"} (signature irrelevant; we never verify).
const TOKEN = "header.eyJ1c2VySWQiOiIxMDAwMDAwMCJ9.sig";

describe("decodeUserId", () => {
  it("reads the userId claim from a JWT", () => {
    expect(decodeUserId(TOKEN)).toBe("10000000");
  });
  it("returns undefined for a malformed token", () => {
    expect(decodeUserId("not-a-jwt")).toBeUndefined();
  });
});

describe("resolveBasketId", () => {
  it("prefers a captured basketId", () => {
    expect(resolveBasketId({ token: TOKEN, query: {}, basketId: "user-xyz" })).toBe("user-xyz");
  });
  it("derives user-{userId}{vendorId} from token + vendorId", () => {
    expect(resolveBasketId({ token: TOKEN, query: {}, vendorId: 443818 })).toBe(
      "user-10000000443818",
    );
  });
  it("resolves the vendor id from the vendorMap by vendorCode", () => {
    const ctx = { token: TOKEN, query: {}, vendorMap: { "7jrx8m": 443818 } };
    expect(resolveBasketId(ctx, "7jrx8m")).toBe("user-10000000443818");
  });
  it("returns undefined when neither basketId nor vendorId is known", () => {
    expect(resolveBasketId({ token: TOKEN, query: {} })).toBeUndefined();
  });
});

describe("reorderRequest", () => {
  it("requests the history list (page/page_size) without an orderCode", () => {
    const spec = snappfoodProvider.reorderRequest!({ token: TOKEN, query: {} });
    expect(spec.url).toContain("/mobile/v1/order/reorder");
    expect(spec.url).toContain("page=0");
    expect(spec.url).toContain("page_size=10");
    expect(spec.url).not.toContain("orderCode");
  });

  it("drops a stale orderCode leaked from the page's captured query", () => {
    // Clicking "reorder" on one order makes the page call reorder with an
    // orderCode; the page hook captures it into ctx.query. It must NOT poison
    // our list request (which would collapse the history to a single order).
    const ctx = {
      token: TOKEN,
      query: { orderCode: "ordcode2", lat: "35.70000", long: "51.40000", page: "3" },
    };
    const spec = snappfoodProvider.reorderRequest!(ctx, 0);
    expect(spec.url).not.toContain("orderCode");
    // Session/location params still pass through…
    expect(spec.url).toContain("lat=35.70000");
    expect(spec.url).toContain("long=51.40000");
    // …and our explicit page wins over the leaked one.
    expect(spec.url).toContain("page=0");
    expect(spec.url).not.toContain("page=3");
  });
});

describe("basket id validation", () => {
  it("ignores a captured basketId that does not match the basket-id pattern", () => {
    const spec = snappfoodProvider.basketRequest!({
      token: TOKEN,
      query: {},
      basketId: "../../x",
    });
    expect(spec).toBeNull();
  });
});

describe("basketSyncRequest", () => {
  it("targets the derived basket id with a PUT actions body", () => {
    const spec = snappfoodProvider.basketSyncRequest!(
      { token: TOKEN, query: {}, vendorId: 443818 },
      { vendorCode: "7jrx8m", products: [{ id: 1, count: 2, toppings: [{ id: 9, count: 1 }] }] },
    );
    expect(spec.method).toBe("PUT");
    expect(spec.url).toContain("/mobile/v2/basket/user-10000000443818");
    expect(spec.body).toContain("clearProducts");
    expect(spec.body).toContain('"vendor_code":"7jrx8m"');
  });
});

describe("previous order filters", () => {
  const filters = {
    addressId: "54",
    vendorSuperTypeId: "2",
    dateFrom: "2026-03-21",
    dateTo: "2026-04-04",
  };
  const ctx = { token: TOKEN, query: { ...filters, superTypeId: "7", lat: "35.7" } };
  it("uses only explicitly selected history parameters and clears captured ones", () => {
    for (const request of [
      snappfoodProvider.pendingRequest(ctx),
      snappfoodProvider.reorderRequest(ctx),
      snappfoodProvider.historyAddressesRequest!(ctx),
    ]) {
      const params = new URL(request.url).searchParams;
      for (const field of [...Object.keys(filters), "superTypeId"])
        expect(params.has(field)).toBe(false);
      expect(params.get("lat")).toBe("35.7");
    }
    const params = new URL(snappfoodProvider.reorderRequest(ctx, 3, { vendorSuperTypeId: "1" }).url)
      .searchParams;
    expect(params.get("page")).toBe("3");
    expect(params.get("vendorSuperTypeId")).toBe("1");
    expect(params.has("addressId")).toBe(false);
  });
  it("requests saved addresses read-only and returns only labels and filter values", () => {
    const spec = snappfoodProvider.historyAddressesRequest!(ctx);
    expect(spec.method).toBe("GET");
    expect(new URL(spec.url).pathname).toBe("/mobile/v4/user/user-addresses");
    expect(
      snappfoodProvider.historyAddresses!({
        data: {
          addresses: [
            { id: 34, label: "خانه", address: "private street", lat: 30 },
            { id: 35, label: null, address: "دفتر" },
            { id: 36, label: "", addressExtra: "دانشگاه" },
          ],
        },
      }),
    ).toEqual([
      { id: "34", label: "خانه" },
      { id: "35", label: "دفتر" },
      { id: "36", label: "دانشگاه" },
    ]);
  });
});
