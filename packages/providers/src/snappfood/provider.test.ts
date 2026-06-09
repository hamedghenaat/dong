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
