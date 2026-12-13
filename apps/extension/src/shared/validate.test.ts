import { describe, it, expect } from "vitest";
import {
  isInvoiceSource,
  isValidBasketId,
  isValidToken,
  isValidVendorId,
  sanitizeQuery,
  sanitizeVendorInfos,
} from "./validate.js";

describe("isValidToken", () => {
  it("accepts a JWT-shaped token", () => {
    expect(isValidToken("header.eyJ1c2VySWQiOiIxMDAwMDAwMCJ9.sig")).toBe(true);
  });
  it("rejects strings that are not JWT-shaped", () => {
    expect(isValidToken("not-a-jwt")).toBe(false);
    expect(isValidToken("a.b")).toBe(false);
    expect(isValidToken("a.b.c d")).toBe(false);
    expect(isValidToken("")).toBe(false);
    expect(isValidToken(42)).toBe(false);
  });
  it("rejects tokens longer than 4096 characters", () => {
    const long = `a.b.${"c".repeat(4094)}`;
    expect(long.length).toBeGreaterThan(4096);
    expect(isValidToken(long)).toBe(false);
  });
});

describe("isValidBasketId", () => {
  it("accepts a derived basket id", () => {
    expect(isValidBasketId("user-10000000443818")).toBe(true);
  });
  it("rejects path-like or oversized ids", () => {
    expect(isValidBasketId("../../x")).toBe(false);
    expect(isValidBasketId("a/b")).toBe(false);
    expect(isValidBasketId("")).toBe(false);
    expect(isValidBasketId("a".repeat(65))).toBe(false);
  });
});

describe("sanitizeQuery", () => {
  it("keeps well-formed string entries", () => {
    expect(sanitizeQuery({ lat: "35.7", long: "51.3" })).toEqual({ lat: "35.7", long: "51.3" });
  });
  it("drops bad keys, non-string values and over-long values", () => {
    const out = sanitizeQuery({
      "bad-key": "x",
      n: 3,
      long: "v".repeat(257),
      ok: "1",
    });
    expect(out).toEqual({ ok: "1" });
  });
  it("keeps at most 40 entries", () => {
    const input: Record<string, string> = {};
    for (let i = 0; i < 60; i++) input[`k${i}`] = "v";
    expect(Object.keys(sanitizeQuery(input))).toHaveLength(40);
  });
  it("returns {} for anything that is not an object", () => {
    expect(sanitizeQuery(null)).toEqual({});
    expect(sanitizeQuery("x")).toEqual({});
    expect(sanitizeQuery([1, 2])).toEqual({});
  });
});

describe("isValidVendorId", () => {
  it("accepts positive safe integers only", () => {
    expect(isValidVendorId(443818)).toBe(true);
    expect(isValidVendorId(0)).toBe(false);
    expect(isValidVendorId(-1)).toBe(false);
    expect(isValidVendorId(1.5)).toBe(false);
    expect(isValidVendorId(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
    expect(isValidVendorId("443818")).toBe(false);
  });
});

describe("sanitizeVendorInfos", () => {
  it("keeps valid entries with tax and deliveryFee", () => {
    expect(sanitizeVendorInfos({ "7jrx8m": { id: 443818, tax: 10, deliveryFee: 0 } })).toEqual({
      "7jrx8m": { id: 443818, tax: 10, deliveryFee: 0 },
    });
  });
  it("drops entries with a bad vendorCode or id", () => {
    const out = sanitizeVendorInfos({
      "bad code!": { id: 1 },
      ok: { id: 2 },
      broken: { id: "3" },
    });
    expect(out).toEqual({ ok: { id: 2 } });
  });
  it("drops tax and deliveryFee that are negative or not finite", () => {
    expect(
      sanitizeVendorInfos({ v1: { id: 5, tax: -1, deliveryFee: Number.POSITIVE_INFINITY } }),
    ).toEqual({ v1: { id: 5 } });
  });
  it("returns {} for non-object input", () => {
    expect(sanitizeVendorInfos(undefined)).toEqual({});
    expect(sanitizeVendorInfos([{ id: 1 }])).toEqual({});
  });
});

describe("isInvoiceSource", () => {
  it("accepts only the three known sources", () => {
    expect(isInvoiceSource("basket")).toBe(true);
    expect(isInvoiceSource("pending")).toBe(true);
    expect(isInvoiceSource("reorder")).toBe(true);
    expect(isInvoiceSource("admin")).toBe(false);
    expect(isInvoiceSource(undefined)).toBe(false);
  });
});
