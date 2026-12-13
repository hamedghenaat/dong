import type { RequestSpec } from "@snappdong/providers";
import { describe, it, expect } from "vitest";
import { assertAllowedRequest } from "./request-guard.js";

function spec(overrides: Partial<RequestSpec> = {}): RequestSpec {
  return {
    url: "https://snappfood.ir/mobile/v1/order/userPendingOrders?client=PWA",
    method: "GET",
    headers: {},
    ...overrides,
  };
}

describe("assertAllowedRequest", () => {
  it("allows an HTTPS GET to snappfood.ir", () => {
    expect(() => assertAllowedRequest(spec())).not.toThrow();
  });

  it("rejects look-alike hosts", () => {
    expect(() =>
      assertAllowedRequest(spec({ url: "https://snappfood.ir.evil.com/mobile/v1/x" })),
    ).toThrow();
    expect(() =>
      assertAllowedRequest(spec({ url: "https://evilsnappfood.ir/mobile/v1/x" })),
    ).toThrow();
  });

  it("rejects plain http", () => {
    expect(() => assertAllowedRequest(spec({ url: "http://snappfood.ir/mobile/v1/x" }))).toThrow();
  });

  it("rejects methods other than GET", () => {
    expect(() => assertAllowedRequest(spec({ method: "PUT" }))).toThrow();
    expect(() => assertAllowedRequest(spec({ method: "POST" }))).toThrow();
  });

  it("rejects an unparseable url", () => {
    expect(() => assertAllowedRequest(spec({ url: "not a url" }))).toThrow();
  });
});
