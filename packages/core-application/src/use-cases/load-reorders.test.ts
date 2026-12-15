import { describe, it, expect } from "vitest";
import { resolveProviderByUrl, snappfoodFixtures } from "@snappdong/providers";
import { loadReorders } from "./load-reorders.js";
import type { LoadInvoiceDeps } from "./load-invoice.js";
import type { RequestExecutor, SessionContextProvider } from "../ports.js";

const session: SessionContextProvider = { get: async () => ({ token: "t", query: {} }) };

function depsWith(executor: RequestExecutor): LoadInvoiceDeps {
  return { resolveProvider: resolveProviderByUrl, session, executor };
}

// Reorder history endpoint returns the sample; the pending endpoint says "none
// active" unless a test overrides it.
function reorderExecutor(pending: unknown = snappfoodFixtures.pendingEmptySample): RequestExecutor {
  return {
    execute: async (spec) =>
      spec.url.includes("userPendingOrders") ? pending : snappfoodFixtures.reorderSample,
  };
}

describe("loadReorders", () => {
  it("returns a page of computed past orders with hasMore", async () => {
    const result = await loadReorders(
      depsWith(reorderExecutor()),
      "https://snappfood.ir/orders/",
      0,
    );
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.orders).toHaveLength(1);
    expect(result.page).toBe(0);
    expect(result.hasMore).toBe(true);
  });

  it("excludes an order that is currently active (in the pending list)", async () => {
    // reorderSample's only order has orderId 900000002; mark it active.
    const pendingWithActive = {
      status: true,
      data: { orders: [{ orderId: 900000002, code: "x", isDelivered: false }] },
    };
    const result = await loadReorders(
      depsWith(reorderExecutor(pendingWithActive)),
      "https://snappfood.ir/orders/",
      0,
    );
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.orders).toHaveLength(0); // the active order is hidden from history
    expect(result.hasMore).toBe(true);
  });

  it("requests the right 0-based page", async () => {
    const seen: string[] = [];
    const executor: RequestExecutor = {
      execute: async (spec) => {
        seen.push(spec.url);
        return snappfoodFixtures.reorderSample;
      },
    };
    await loadReorders(depsWith(executor), "https://snappfood.ir/orders/", 2);
    expect(seen[0]).toContain("page=2");
  });

  it("signals empty on the first page when there is no history", async () => {
    const executor: RequestExecutor = {
      execute: async () => ({ status: true, data: { orders: [] } }),
    };
    const result = await loadReorders(depsWith(executor), "https://snappfood.ir/orders/", 0);
    expect(result.status).toBe("empty");
  });

  it("reports hasMore=false on a later empty page (end of history)", async () => {
    const executor: RequestExecutor = {
      execute: async () => ({ status: true, data: { orders: [] } }),
    };
    const result = await loadReorders(depsWith(executor), "https://snappfood.ir/orders/", 3);
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.orders).toHaveLength(0);
    expect(result.hasMore).toBe(false);
  });
});

it("sends selected category, address and dates to every history page, excluding pending requests", async () => {
  const filters = {
    vendorSuperTypeId: "2",
    addressId: "5",
    dateFrom: "2026-03-01",
    dateTo: "2026-03-23",
  };
  const seen: URL[] = [];
  const deps = depsWith({
    execute: async (spec) => {
      const url = new URL(spec.url);
      seen.push(url);
      return url.pathname.endsWith("/reorder")
        ? snappfoodFixtures.reorderSample
        : snappfoodFixtures.pendingEmptySample;
    },
  });
  for (const page of [0, 1])
    await loadReorders(deps, "https://snappfood.ir/orders/", page, filters);
  expect(seen).toHaveLength(4);
  for (const url of seen) {
    for (const [key, value] of Object.entries(filters)) {
      expect(url.searchParams.get(key)).toBe(url.pathname.endsWith("/reorder") ? value : null);
    }
  }
});
