import { describe, it, expect } from "vitest";
import { resolveProviderByUrl, snappfoodFixtures } from "@snappdong/providers";
import { loadInvoice, type LoadInvoiceDeps } from "./load-invoice.js";
import type { RequestExecutor, SessionContextProvider } from "../ports.js";

const session: SessionContextProvider = { get: async () => ({ token: "t", query: {} }) };

function depsWith(executor: RequestExecutor): LoadInvoiceDeps {
  return { resolveProvider: resolveProviderByUrl, session, executor };
}

describe("loadInvoice", () => {
  it("returns unsupported-site for non-SnappFood URLs", async () => {
    const result = await loadInvoice(depsWith({ execute: async () => ({}) }), "https://example.com");
    expect(result.status).toBe("unsupported-site");
  });

  it("returns not-authenticated when there is no token", async () => {
    const deps = { ...depsWith({ execute: async () => ({}) }), session: { get: async () => null } };
    const result = await loadInvoice(deps, "https://snappfood.ir/checkout");
    expect(result.status).toBe("not-authenticated");
  });

  it("loads and computes the basket when one is active", async () => {
    const executor: RequestExecutor = { execute: async () => snappfoodFixtures.basketSample };
    const result = await loadInvoice(depsWith(executor), "https://snappfood.ir/checkout");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    expect(result.source).toBe("basket");
    expect(result.computed.payableTotal).toBe(642200);
  });

  it("falls through basket -> pending and reports no-active-order when both empty", async () => {
    const emptyBasket = { status: true, data: { basket: { prices: [], products: [] } } };
    const executor: RequestExecutor = {
      execute: async (spec) =>
        spec.url.includes("userPendingOrders") ? snappfoodFixtures.pendingEmptySample : emptyBasket,
    };
    const result = await loadInvoice(depsWith(executor), "https://snappfood.ir/restaurant/menu/x");
    expect(result.status).toBe("no-active-order");
  });

  it("auto-syncs the localStorage basket via PUT and computes it", async () => {
    const persist = JSON.stringify({
      baskets: JSON.stringify({
        "7jrx8m": {
          vendor: { vendorCode: "7jrx8m" },
          basketType: "normal",
          addressId: 1,
          expeditionType: "DELIVERY",
          updatedAt: 2,
          products: [{ id: 31425111, count: 1, toppings: [] }],
        },
      }),
    });
    const calls: { method: string; body?: string }[] = [];
    const executor: RequestExecutor = {
      execute: async (spec) => {
        calls.push({ method: spec.method, ...(spec.body ? { body: spec.body } : {}) });
        return snappfoodFixtures.basketRichSample;
      },
    };
    const deps: LoadInvoiceDeps = {
      resolveProvider: resolveProviderByUrl,
      session,
      executor,
      localStorage: { read: async () => persist },
    };
    const result = await loadInvoice(deps, "https://snappfood.ir/restaurant/menu/x");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    expect(result.source).toBe("basket");
    expect(result.computed.payableTotal).toBe(1579517);
    // The sync request is a PUT carrying the actions body.
    expect(calls[0]!.method).toBe("PUT");
    expect(calls[0]!.body).toContain("clearProducts");
    expect(calls[0]!.body).toContain("31425111");
  });

  it("uses a captured basket payload (no token, no fetch needed)", async () => {
    const executor: RequestExecutor = {
      execute: async () => {
        throw new Error("should not fetch");
      },
    };
    const deps: LoadInvoiceDeps = {
      resolveProvider: resolveProviderByUrl,
      session: { get: async () => null }, // no token
      executor,
      payloads: { get: async (s) => (s === "basket" ? snappfoodFixtures.basketSample : null) },
    };
    const result = await loadInvoice(deps, "https://snappfood.ir/restaurant/menu/x");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    expect(result.source).toBe("basket");
    expect(result.computed.payableTotal).toBe(642200);
  });

  it("surfaces executor errors as an error result", async () => {
    const executor: RequestExecutor = {
      execute: async () => {
        throw new Error("network down");
      },
    };
    const result = await loadInvoice(depsWith(executor), "https://snappfood.ir/checkout");
    expect(result).toEqual({ status: "error", message: "network down" });
  });
});
