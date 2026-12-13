import { describe, it, expect } from "vitest";
import { classifyApiCall, isOwnRequest, parseAuthObservation } from "./token-capture.js";

const TOKEN = "aaa.bbb.ccc";
const bearer = (value: string) => [{ name: "Authorization", value }];

describe("parseAuthObservation", () => {
  it("captures the token, query and basket id from a valid /mobile/ request", () => {
    const obs = parseAuthObservation(
      "https://snappfood.ir/mobile/v2/basket/user-123?lat=1&long=2",
      bearer(`Bearer ${TOKEN}`),
    );
    expect(obs).toEqual({
      kind: "auth",
      auth: { token: TOKEN, query: { lat: "1", long: "2" }, basketId: "user-123" },
    });
  });

  it("accepts a lowercase authorization header name", () => {
    const obs = parseAuthObservation("https://snappfood.ir/mobile/v2/x", [
      { name: "authorization", value: `bearer ${TOKEN}` },
    ]);
    expect(obs).toEqual({ kind: "auth", auth: { token: TOKEN, query: {} } });
  });

  it("returns no-auth when the header is missing", () => {
    expect(parseAuthObservation("https://snappfood.ir/mobile/v2/x", [])).toEqual({
      kind: "no-auth",
    });
    expect(parseAuthObservation("https://snappfood.ir/mobile/v2/x", undefined)).toEqual({
      kind: "no-auth",
    });
  });

  it("returns no-auth when the value is not JWT-shaped", () => {
    expect(
      parseAuthObservation("https://snappfood.ir/mobile/v2/x", bearer("Bearer not-a-jwt")),
    ).toEqual({ kind: "no-auth" });
  });

  it("returns null for plain http", () => {
    expect(
      parseAuthObservation("http://snappfood.ir/mobile/v2/x", bearer(`Bearer ${TOKEN}`)),
    ).toBeNull();
  });

  it("returns null for a lookalike host", () => {
    expect(
      parseAuthObservation("https://snappfood.ir.evil.com/mobile/v2/x", bearer(`Bearer ${TOKEN}`)),
    ).toBeNull();
  });

  it("returns null for a subdomain", () => {
    expect(
      parseAuthObservation("https://api.snappfood.ir/mobile/v2/x", bearer(`Bearer ${TOKEN}`)),
    ).toBeNull();
  });

  it("returns null for a path without /mobile/", () => {
    expect(
      parseAuthObservation("https://snappfood.ir/search/api/x", bearer(`Bearer ${TOKEN}`)),
    ).toBeNull();
  });

  it("omits a basket id that is invalid or path-like", () => {
    const obs = parseAuthObservation(
      "https://snappfood.ir/mobile/v2/basket/..%2F..?lat=1",
      bearer(`Bearer ${TOKEN}`),
    );
    expect(obs).toEqual({ kind: "auth", auth: { token: TOKEN, query: { lat: "1" } } });
  });

  it("returns null for a malformed url", () => {
    expect(parseAuthObservation("not a url", bearer(`Bearer ${TOKEN}`))).toBeNull();
  });
});

describe("classifyApiCall", () => {
  it("classifies basket and pending calls on snappfood.ir /mobile/", () => {
    expect(classifyApiCall("https://snappfood.ir/mobile/v2/basket/user-1?lat=1")).toBe("basket");
    expect(classifyApiCall("https://snappfood.ir/mobile/v2/basket/")).toBe("basket");
    expect(classifyApiCall("https://snappfood.ir/mobile/v1/order/userPendingOrders?x=1")).toBe(
      "pending",
    );
    expect(
      classifyApiCall("https://snappfood.ir/mobile/v3/order/getOrderDetailData?orderCode=a"),
    ).toBe("pending");
  });

  it("returns null for other snappfood.ir calls", () => {
    expect(classifyApiCall("https://snappfood.ir/mobile/v1/order/reorder")).toBeNull();
    expect(classifyApiCall("https://snappfood.ir/search/api/vendors-list")).toBeNull();
  });

  it("returns null for plain http", () => {
    expect(classifyApiCall("http://snappfood.ir/mobile/v2/basket/x")).toBeNull();
  });

  it("returns null for look-alike and subdomain hosts", () => {
    expect(classifyApiCall("https://snappfood.ir.evil.com/mobile/v2/basket/x")).toBeNull();
    expect(classifyApiCall("https://api.snappfood.ir/mobile/v2/basket/x")).toBeNull();
  });

  it("returns null for a path without /mobile/", () => {
    expect(classifyApiCall("https://snappfood.ir/v2/basket/x")).toBeNull();
  });

  it("returns null for a malformed url", () => {
    expect(classifyApiCall("not a url")).toBeNull();
  });
});

describe("isOwnRequest", () => {
  const ORIGIN = "chrome-extension://abcdefghijklmnop";

  it("is true for requests initiated by this extension", () => {
    expect(isOwnRequest(ORIGIN, ORIGIN)).toBe(true);
  });

  it("is false for requests initiated by the SnappFood page", () => {
    expect(isOwnRequest("https://snappfood.ir", ORIGIN)).toBe(false);
    expect(isOwnRequest(undefined, ORIGIN)).toBe(false);
  });
});
