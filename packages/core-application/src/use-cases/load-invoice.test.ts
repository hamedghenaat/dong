import { describe, it, expect } from "vitest";
import { resolveProviderByUrl, snappfoodFixtures } from "@snappdong/providers";
import { loadInvoice, type LoadInvoiceDeps } from "./load-invoice.js";
import type { RequestExecutor, SessionContextProvider } from "../ports.js";

const session: SessionContextProvider = {
  get: async () => ({ token: "t", query: {}, basketId: "test-basket" }),
};

const estimateStorage = JSON.stringify({
  baskets: JSON.stringify({
    "7jrx8m": {
      vendor: { vendorCode: "7jrx8m" },
      updatedAt: 2,
      products: [
        { id: 31425111, count: 1, price: 999999, productTitle: "Local Estimate", toppings: [] },
      ],
    },
  }),
});

function depsWith(executor: RequestExecutor): LoadInvoiceDeps {
  return { resolveProvider: resolveProviderByUrl, session, executor };
}

describe("loadInvoice", () => {
  it("returns unsupported-site for non-SnappFood URLs", async () => {
    const result = await loadInvoice(
      depsWith({ execute: async () => ({}) }),
      "https://example.com",
    );
    expect(result.status).toBe("unsupported-site");
  });

  it("returns not-authenticated when there is no token", async () => {
    const deps = { ...depsWith({ execute: async () => ({}) }), session: { get: async () => null } };
    const result = await loadInvoice(deps, "https://snappfood.ir/checkout");
    expect(result.status).toBe("not-authenticated");
  });

  it("skips the GET-only basket lookup without an ID and still checks pending orders", async () => {
    const urls: string[] = [];
    const result = await loadInvoice(
      {
        ...depsWith({
          execute: async (spec) => {
            urls.push(spec.url);
            if (spec.url.includes("/basket/")) throw new Error("HTTP 405");
            return snappfoodFixtures.pendingEmptySample;
          },
        }),
        session: { get: async () => ({ token: "t", query: {} }) },
      },
      "https://snappfood.ir/",
    );
    expect(result.status).toBe("no-active-order");
    expect(urls).toEqual([expect.stringContaining("/userPendingOrders")]);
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

  it("shows an empty state when a removed basket returns 400 and no orders are pending", async () => {
    const deps = depsWith({
      execute: async ({ url }) => {
        if (url.includes("/basket/")) throw new Error("HTTP 400");
        return snappfoodFixtures.pendingEmptySample;
      },
    });
    expect(await loadInvoice(deps, "https://snappfood.ir/basket/")).toEqual({
      status: "no-active-order",
    });
  });

  it("still shows a pending order after the last basket was removed", async () => {
    const deps = depsWith({
      execute: async ({ url }) => {
        if (url.includes("/basket/")) throw new Error("HTTP 400");
        return url.includes("userPendingOrders")
          ? snappfoodFixtures.pendingActiveSample
          : snappfoodFixtures.orderDetailSample;
      },
    });
    expect(await loadInvoice(deps, "https://snappfood.ir/")).toMatchObject({
      status: "snapshot-ready",
      source: "pending",
    });
  });

  it.each(["basket", "pending"])("preserves unrelated %s errors", async (source) => {
    const deps = depsWith({
      execute: async ({ url }) => {
        if (url.includes("/basket/"))
          throw new Error(source === "basket" ? "HTTP 500" : "HTTP 400");
        if (source === "pending") throw new Error("HTTP 400");
        return snappfoodFixtures.pendingEmptySample;
      },
    });
    expect(await loadInvoice(deps, "https://snappfood.ir/")).toEqual({
      status: "error",
      message: source === "basket" ? "HTTP 500" : "HTTP 400",
    });
  });

  it("computes the local (localStorage) basket first, without any network", async () => {
    const persist = JSON.stringify({
      baskets: JSON.stringify({
        "7jrx8m": {
          vendor: { vendorCode: "7jrx8m" },
          basketType: "normal",
          addressId: 1,
          expeditionType: "DELIVERY",
          updatedAt: 2,
          products: [
            {
              id: 31425111,
              count: 1,
              price: 1500000,
              productTitle: "Sample Item",
              toppings: [{ id: 1, count: 1, price: 11500 }],
            },
          ],
        },
      }),
    });
    const executor: RequestExecutor = {
      execute: async () => {
        throw new Error("should not fetch when a local basket exists");
      },
    };
    const deps: LoadInvoiceDeps = {
      resolveProvider: resolveProviderByUrl,
      // vendorInfo supplies the VAT rate + delivery for the local compute.
      session: {
        get: async () => ({
          token: "t",
          query: {},
          vendorInfo: { "7jrx8m": { id: 443818, tax: 10, deliveryFee: 0 } },
        }),
      },
      executor,
      localStorage: { read: async () => persist },
    };
    const result = await loadInvoice(deps, "https://snappfood.ir/restaurant/menu/x");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    expect(result.source).toBe("basket");
    // gross 1,511,500; coupon none; VAT 10% = 151,150 -> 1,662,650 estimate
    expect(result.computed.subtotalGross).toBe(1511500);
    expect(result.computed.vatTotal).toBe(151150);
  });

  it("uses the server basket (exact) over the local estimate when serverBasketActive", async () => {
    const deps: LoadInvoiceDeps = {
      resolveProvider: resolveProviderByUrl,
      session: {
        get: async () => ({
          token: "t",
          query: {},
          serverBasketActive: true,
          basketId: "test-basket",
          vendorInfo: { "7jrx8m": { id: 443818, tax: 10 } },
        }),
      },
      executor: {
        execute: async (spec) => {
          if (spec.url.includes("/mobile/v2/basket/")) return snappfoodFixtures.basketRichSample;
          throw new Error("unexpected request");
        },
      },
      localStorage: { read: async () => estimateStorage },
    };
    const result = await loadInvoice(deps, "https://snappfood.ir/restaurant/menu/x");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    expect(result.source).toBe("basket");
    // The exact server basket reconciles to 1,579,517 (not the local estimate).
    expect(result.computed.payableTotal).toBe(1579517);
    expect(result.computed.reconciled).toBe(true);
  });

  it("keeps the local estimate without serverBasketActive and makes no basket call", async () => {
    const deps: LoadInvoiceDeps = {
      resolveProvider: resolveProviderByUrl,
      session: {
        get: async () => ({
          token: "t",
          query: {},
          vendorInfo: { "7jrx8m": { id: 443818, tax: 10 } },
        }),
      },
      executor: {
        execute: async () => {
          throw new Error("should not fetch when a local basket exists");
        },
      },
      localStorage: { read: async () => estimateStorage },
    };
    const result = await loadInvoice(deps, "https://snappfood.ir/restaurant/menu/x");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    expect(result.source).toBe("basket");
    expect(result.computed.subtotalGross).toBe(999999);
  });

  it("returns multiple-pending when there is more than one active order", async () => {
    const pendingTwo = {
      status: true,
      data: {
        orders: [
          { orderId: 1, code: "aaa", vendor: "V1", isDelivered: false },
          { orderId: 2, code: "bbb", vendor: "V2", isDelivered: false },
        ],
      },
    };
    const detailFor = (code: string) => ({
      order: { orderId: code === "aaa" ? 1 : 2, orderCode: code },
      vendor: { name: code === "aaa" ? "V1" : "V2" },
      prices: { totalPrice: 100000, vatAmount: 0 },
      products: [
        { productVariationId: 9, title: "p", price: 100000, quantity: 1, productDiscount: 0 },
      ],
    });
    const executor: RequestExecutor = {
      execute: async (spec) => {
        if (spec.url.includes("userPendingOrders")) return pendingTwo;
        if (spec.url.includes("orderCode=aaa")) return detailFor("aaa");
        if (spec.url.includes("orderCode=bbb")) return detailFor("bbb");
        return { status: true, data: { basket: { prices: [], products: [] } } };
      },
    };
    const result = await loadInvoice(depsWith(executor), "https://snappfood.ir/orders/");
    expect(result.status).toBe("multiple-pending");
    if (result.status !== "multiple-pending") return;
    expect(result.orders).toHaveLength(2);
    expect(result.orders.map((o) => o.snapshot.orderCode).sort()).toEqual(["aaa", "bbb"]);
  });

  it("enriches the flat server basket with product titles from localStorage", async () => {
    const localPersist = JSON.stringify({
      baskets: JSON.stringify({
        "7jrx8m": {
          vendor: { vendorCode: "7jrx8m" },
          updatedAt: 2,
          products: [
            {
              id: 38451359,
              count: 1,
              price: 659500,
              productTitle: "Burger",
              toppings: [],
            },
          ],
        },
      }),
    });
    const deps: LoadInvoiceDeps = {
      resolveProvider: resolveProviderByUrl,
      session: {
        get: async () => ({
          token: "t",
          query: {},
          serverBasketActive: true,
          basketId: "test-basket",
        }),
      },
      executor: {
        execute: async (spec) => {
          if (spec.url.includes("/mobile/v2/basket/")) return snappfoodFixtures.basketFlatGetSample;
          throw new Error("unexpected request");
        },
      },
      localStorage: { read: async () => localPersist },
    };
    const result = await loadInvoice(deps, "https://snappfood.ir/checkout");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    // Golden: flat basket total reconciles to 572487 with service fee
    expect(result.computed.payableTotal).toBe(572487);
    expect(result.computed.reconciled).toBe(true);
    // The line now has the title from localStorage
    const line = result.snapshot.lines[0]!;
    expect(line.title).toBe("Burger");
  });

  it("resolves an active pending order via its detail (pending list -> getOrderDetailData)", async () => {
    const executor: RequestExecutor = {
      execute: async (spec) => {
        if (spec.url.includes("userPendingOrders")) return snappfoodFixtures.pendingActiveSample;
        if (spec.url.includes("getOrderDetailData")) {
          expect(spec.url).toContain("orderCode=smplcode");
          return snappfoodFixtures.orderDetailSample;
        }
        // basket GET: no active server basket
        return { status: true, data: { basket: { prices: [], products: [] } } };
      },
    };
    const result = await loadInvoice(depsWith(executor), "https://snappfood.ir/orders/");
    expect(result.status).toBe("snapshot-ready");
    if (result.status !== "snapshot-ready") return;
    expect(result.source).toBe("pending");
    expect(result.computed.payableTotal).toBe(451700);
    expect(result.computed.reconciled).toBe(true);
  });

  it("returns not-authenticated with no token and no local basket, without fetching", async () => {
    const executor: RequestExecutor = {
      execute: async () => {
        throw new Error("should not fetch");
      },
    };
    const deps: LoadInvoiceDeps = {
      resolveProvider: resolveProviderByUrl,
      session: { get: async () => null }, // no token
      executor,
    };
    const result = await loadInvoice(deps, "https://snappfood.ir/restaurant/menu/x");
    expect(result.status).toBe("not-authenticated");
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

  function basketDeps(execute: RequestExecutor["execute"]): LoadInvoiceDeps {
    return {
      ...depsWith({ execute }),
      session: { get: async () => ({ token: "t", query: {}, basketId: "test-123" }) },
      localStorage: { read: async () => estimateStorage },
    };
  }

  it.each([
    ["/basket", 1, 229800, 1003200],
    ["/basket/?ref=menu", 3, 500000, 3031000],
  ] as const)(
    "uses the server's hunt discount on %s without a tab activity flag",
    async (path, count, discount, total) => {
      const deps = basketDeps(async () => ({
        status: true,
        data: {
          products: [{ id: 31425111, price: 1149000, count, discount: 0, toppings: [] }],
          prices: [
            { alias: "TOTAL_PRICE", value: 1149000 * count },
            { alias: "VAT_PRICE", value: 0 },
            { alias: "DELIVERY_PRICE", value: 84000 },
            {
              alias: "TOTAL_DISCOUNT_PRICE",
              value: discount,
              details: [{ alias: "GEM_BENEFIT", value: discount }],
            },
          ],
          total,
        },
      }));
      const result = await loadInvoice(deps, "https://snappfood.ir" + path);
      expect(result).toMatchObject({
        status: "snapshot-ready",
        computed: {
          reconciled: true,
          payableTotal: total,
          couponDiscountTotal: discount,
          sharedCharges: [{ kind: "delivery", amount: 84000 }],
        },
      });
    },
  );

  it.each([
    ["/basket/", 1],
    ["/restaurant/menu/x", 0],
  ] as const)(
    "retains a local estimate on %s when the server is unavailable",
    async (path, expectedCalls) => {
      let calls = 0;
      const deps = basketDeps(async () => {
        calls++;
        throw new Error("offline");
      });
      const result = await loadInvoice(deps, "https://snappfood.ir" + path);
      expect(calls).toBe(expectedCalls);
      expect(result).toMatchObject({
        status: "snapshot-ready",
        computed: { subtotalGross: 999999 },
      });
    },
  );
});

describe("multiple restaurant baskets", () => {
  const stored = JSON.stringify({
    baskets: JSON.stringify({
      older: {
        vendor: { id: 443818, name: "First", vendorCode: "older" },
        updatedAt: 1,
        products: [{ id: "38451359-normal", count: 1, price: 659500, title: "First item" }],
      },
      newer: {
        vendor: { id: 222, name: "Second", vendorCode: "newer" },
        updatedAt: 2,
        products: [{ id: 2, count: 1, price: 470000, title: "Second item" }],
      },
    }),
  });
  const deps: LoadInvoiceDeps = {
    ...depsWith({ execute: async () => snappfoodFixtures.basketFlatGetSample }),
    session: {
      get: async () => ({
        token: "header.eyJ1c2VySWQiOiIxMDAwMDAwMCJ9.sig",
        query: {},
        basketId: "user-10000000222",
        serverBasketActive: true,
      }),
    },
    localStorage: { read: async () => stored },
  };
  it("uses the restaurant from the URL for the GET and product names after switching tabs", async () => {
    let path = "";
    const result = await loadInvoice(
      {
        ...deps,
        executor: {
          execute: async (spec) => {
            path = new URL(spec.url).pathname;
            return snappfoodFixtures.basketFlatGetSample;
          },
        },
      },
      "https://snappfood.ir/basket/?code=older",
    );
    expect(path).toBe("/mobile/v2/basket/user-10000000443818");
    expect(result).toMatchObject({
      status: "snapshot-ready",
      computed: { payableTotal: 572487, lines: [{ title: "First item" }] },
    });
  });
  it("rejects a response for another vendor and estimates only the selected basket", async () => {
    const result = await loadInvoice(deps, "https://snappfood.ir/basket/?code=newer");
    expect(result).toMatchObject({
      status: "snapshot-ready",
      computed: { payableTotal: 470000, lines: [{ title: "Second item", approximate: true }] },
    });
  });
  it("uses the requested restaurant on a menu even without a session", async () => {
    const result = await loadInvoice(
      { ...deps, session: { get: async () => null } },
      "https://snappfood.ir/restaurant/menu/sample-r-older/",
    );
    expect(result).toMatchObject({
      status: "snapshot-ready",
      computed: { lines: [{ title: "First item" }] },
    });
  });
});
