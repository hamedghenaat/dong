import { describe, it, expect } from "vitest";
import { resolveProviderByUrl, snappfoodFixtures } from "@snappdong/providers";
import { loadReorders } from "./load-reorders.js";
import type { LoadInvoiceDeps } from "./load-invoice.js";
import type { RequestExecutor, SessionContextProvider } from "../ports.js";

const session: SessionContextProvider = { get: async () => ({ token: "t", query: {} }) };

function depsWith(executor: RequestExecutor): LoadInvoiceDeps {
  return { resolveProvider: resolveProviderByUrl, session, executor };
}

describe("loadReorders", () => {
  it("returns a page of computed past orders with hasMore", async () => {
    const executor: RequestExecutor = { execute: async () => snappfoodFixtures.reorderSample };
    const result = await loadReorders(depsWith(executor), "https://snappfood.ir/orders/", 0);
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.orders).toHaveLength(1);
    expect(result.page).toBe(0);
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
    const executor: RequestExecutor = { execute: async () => ({ status: true, data: { orders: [] } }) };
    const result = await loadReorders(depsWith(executor), "https://snappfood.ir/orders/", 0);
    expect(result.status).toBe("empty");
  });

  it("reports hasMore=false on a later empty page (end of history)", async () => {
    const executor: RequestExecutor = { execute: async () => ({ status: true, data: { orders: [] } }) };
    const result = await loadReorders(depsWith(executor), "https://snappfood.ir/orders/", 3);
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.orders).toHaveLength(0);
    expect(result.hasMore).toBe(false);
  });
});
