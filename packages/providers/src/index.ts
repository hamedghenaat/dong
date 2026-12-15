/** Public surface of the providers package. */

export type {
  Provider,
  HistoryFilters,
  SessionContext,
  RequestSpec,
  AdaptResult,
  InvoiceSource,
  LocalBasket,
  LocalBasketProduct,
  LocalBasketTopping,
  LocalBasketCoupon,
  VendorInfo,
  PendingOrderRef,
} from "./shared/types.js";
export { makeGroupingKey } from "./shared/grouping-key.js";
export { resolveProviderByUrl, getProviderById, listProviders } from "./registry.js";
export { snappfoodProvider } from "./snappfood/provider.js";
export {
  adaptBasket,
  adaptPending,
  adaptOrderDetail,
  parsePendingOrder,
  parsePendingOrders,
  adaptReorder,
  adaptReorderList,
  adaptLocalBasket,
} from "./snappfood/adapter.js";
export { parseLocalBasket } from "./snappfood/local-basket.js";
export * as snappfoodFixtures from "./snappfood/fixtures.js";
export { historyCategories } from "./snappfood/history.js";
