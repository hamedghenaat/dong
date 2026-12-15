import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { computeInvoice } from "@snappdong/core-domain";
import { adaptReorderList, snappfoodFixtures } from "@snappdong/providers";
import { fa } from "../farsi/strings.js";
import { ReorderList } from "./ReorderList.js";

it("keeps history identifiers out of the visible and accessible markup", () => {
  const snapshot = adaptReorderList(snappfoodFixtures.reorderSample)[0]!;
  snapshot.orderCode = "PRIVATE-CODE";
  snapshot.orderId = 987654321;
  snapshot.vendor.name = "کافه بهار";
  const html = renderToStaticMarkup(
    createElement(ReorderList, {
      orders: [{ snapshot, computed: computeInvoice(snapshot) }],
      hasMore: false,
      loadingMore: false,
      onSelect: () => undefined,
      onBack: () => undefined,
      onLoadMore: () => undefined,
      onApplyFilters: () => undefined,
    }),
  );
  expect(html).toContain(snapshot.vendor.name);
  expect(html).toContain(fa.reorder.filters);
  expect(html).not.toMatch(/PRIVATE-CODE|987654321|۹۸۷۶۵۴۳۲۱/);
});
