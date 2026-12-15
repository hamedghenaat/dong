/** Public surface of the application layer. */

export type {
  RequestExecutor,
  SessionContextProvider,
  PageLocalStorageReader,
  KeyValueStore,
  ProviderResolver,
} from "./ports.js";
export {
  loadInvoice,
  type LoadInvoiceDeps,
  type LoadInvoiceResult,
  type OrderEntry,
} from "./use-cases/load-invoice.js";
export {
  loadReorders,
  type LoadReordersResult,
  type ReorderEntry,
} from "./use-cases/load-reorders.js";
export {
  LocalDataService,
  DEFAULT_PREFERENCES,
  THEME_KEY,
  type Preferences,
  type SavedSplitSession,
} from "./services/local-data.js";

// Re-export the pure split engine so the UI imports splitting from one place.
export { computeSplit, splitLineEqually } from "@snappdong/core-domain";
export type {
  Person,
  LineSplit,
  PersonShare,
  SharedAllocationMode,
  SplitInput,
  SplitResult,
  PersonBreakdown,
  ComputedInvoice,
  LinePayable,
  InvoiceSnapshot,
} from "@snappdong/core-domain";

export type { HistoryFilters } from "@snappdong/providers";
