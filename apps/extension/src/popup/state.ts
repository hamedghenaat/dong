/**
 * Popup state machine (Zustand). One explicit `status` drives which screen
 * renders — no scattered booleans. Split state (people, per-line shares, shared
 * mode) is kept here and the pure `computeSplit` engine is re-run on every edit.
 */

import { create } from "zustand";
import {
  loadInvoice,
  loadReorders,
  computeSplit,
  splitLineEqually as buildEqualLineSplit,
  LocalDataService,
  type LoadInvoiceDeps,
  type ComputedInvoice,
  type InvoiceSnapshot,
  type ReorderEntry,
  type HistoryFilters,
  type OrderEntry,
  type Person,
  type LineSplit,
  type SharedAllocationMode,
  type SplitResult,
} from "@snappdong/core-application";
import { resolveProviderByUrl, type InvoiceSource } from "@snappdong/providers";
import {
  ChromeRequestExecutor,
  ChromeSessionContextProvider,
  ChromePageLocalStorageReader,
  ChromeKeyValueStore,
  getActiveTabUrl,
  getTargetTab,
  hasHostPermission,
  requestHostPermission,
} from "@snappdong/platform";
import { VIEW_KEY } from "../shared/storage-keys.js";

export type PopupStatus =
  | "init"
  | "unsupported-site"
  | "permission-required"
  | "not-authenticated"
  | "loading"
  | "snapshot-ready"
  | "no-active-order"
  | "pending-list"
  | "reorder-list"
  | "split-editing"
  | "error";

const deps: LoadInvoiceDeps = {
  resolveProvider: resolveProviderByUrl,
  session: new ChromeSessionContextProvider(),
  executor: new ChromeRequestExecutor(),
  localStorage: new ChromePageLocalStorageReader(),
};

const localData = new LocalDataService(new ChromeKeyValueStore());

interface PopupState {
  status: PopupStatus;
  url?: string;
  source?: InvoiceSource;
  snapshot?: InvoiceSnapshot;
  computed?: ComputedInvoice;
  errorMessage?: string;

  people: Person[];
  lineSplits: LineSplit[];
  sharedMode: SharedAllocationMode;
  cardNumber: string;
  splitResult?: SplitResult;
  /** When viewing a picked order, the list status to return to (reorder/pending). */
  summaryReturn?: PopupStatus;

  pendingOrders: OrderEntry[];

  reorders: ReorderEntry[];
  filters: HistoryFilters;
  filterLoading: boolean;
  filterError?: string;
  addresses: { id: string; label: string }[];
  addressStatus: "idle" | "loading" | "ready" | "error";
  loadAddresses: () => Promise<void>;
  reorderPage: number;
  reorderHasMore: boolean;
  reorderLoadingMore: boolean;

  init: () => Promise<void>;
  grantPermission: () => Promise<void>;
  reload: (silent?: boolean) => Promise<void>;
  liveReload: () => void;
  backFromSummary: () => void;
  showReorders: (filters?: HistoryFilters) => Promise<void>;
  loadMoreReorders: () => Promise<void>;
  selectReorder: (index: number) => Promise<void>;
  selectPendingOrder: (index: number) => Promise<void>;
  backFromReorders: () => void;
  startSplit: () => void;
  backToSummary: () => void;
  addPerson: (name: string) => void;
  removePerson: (id: string) => void;
  setShare: (lineId: string, personId: string, qty: number) => void;
  assignLineEqually: (lineId: string, personIds: string[]) => void;
  splitAllEqually: () => void;
  setSharedMode: (mode: SharedAllocationMode) => void;
  setCardNumber: (cardNumber: string) => void;
}

function recompute(
  state: Pick<PopupState, "computed" | "people" | "lineSplits" | "sharedMode">,
): SplitResult | undefined {
  if (!state.computed) return undefined;
  return computeSplit({
    computed: state.computed,
    people: state.people,
    lineSplits: state.lineSplits,
    sharedMode: state.sharedMode,
  });
}

export const usePopupStore = create<PopupState>((set, get) => ({
  status: "init",
  people: [],
  lineSplits: [],
  sharedMode: "equal",
  cardNumber: "",
  pendingOrders: [],
  reorders: [],
  filters: {},
  filterLoading: false,
  addresses: [],
  addressStatus: "idle",
  reorderPage: 0,
  reorderHasMore: false,
  reorderLoadingMore: false,

  async init() {
    const url = await getActiveTabUrl();
    set({ url });
    if (!url || !resolveProviderByUrl(url)) {
      set({ status: "unsupported-site" });
      return;
    }
    if (!(await hasHostPermission())) {
      set({ status: "permission-required" });
      return;
    }
    // Restore the view from a previous popup session (the popup is destroyed on
    // blur), so reopening lands on the same page instead of resetting to the top.
    const restored = await restoreView(url);
    if (restored) {
      set(restored);
      // Refresh live data silently for the basket/empty views (keeps the page,
      // updates totals); leave picked orders and an in-progress split untouched.
      if (restored.status === "snapshot-ready" && restored.source === "basket")
        void get().reload(true);
      else if (restored.status === "no-active-order") void get().reload(true);
      return;
    }
    await get().reload();
  },

  async grantPermission() {
    const granted = await requestHostPermission();
    if (!granted) {
      set({ status: "permission-required" });
      return;
    }
    // The worker handles the permission event even if Brave closes this popup.
    await get().reload();
  },

  async reload(silent = false) {
    const { url } = get();
    if (!url) return;
    const initialStatus = get().status;
    const retry = !silent && get().status === "not-authenticated";
    if (!silent) set({ status: "loading", errorMessage: undefined });
    const result = await loadInvoice(
      retry ? { ...deps, session: new ChromeSessionContextProvider(true) } : deps,
      url,
    );
    if (silent && get().status !== initialStatus) return;
    switch (result.status) {
      case "snapshot-ready": {
        const prefs = await localData.getPreferences();
        const people = await localData.getPeople();
        if (silent && get().status !== initialStatus) return;
        const base = {
          status: "snapshot-ready" as const,
          source: result.source,
          snapshot: result.snapshot,
          computed: result.computed,
          people,
          // A silent refresh keeps the user's current split; a full load resets it.
          lineSplits: silent ? get().lineSplits : [],
          sharedMode: silent ? get().sharedMode : prefs.sharedMode,
          cardNumber: silent ? get().cardNumber : prefs.cardNumber,
          summaryReturn: undefined,
        };
        set({ ...base, splitResult: recompute(base) });
        // Reflect the actual item count on the toolbar badge (covers the local
        // basket + pending order detail, which the page-hook can't badge).
        void setBadgeForActiveTab(itemCount(result.computed));
        break;
      }
      case "multiple-pending": {
        const items = result.orders.reduce(
          (acc, o) => acc + o.computed.lines.reduce((a, l) => a + l.count, 0),
          0,
        );
        set({ status: "pending-list", pendingOrders: result.orders });
        void setBadgeForActiveTab(items > 0 ? (items > 99 ? "99+" : String(items)) : "");
        break;
      }
      case "unsupported-site":
        set({ status: "unsupported-site" });
        break;
      case "not-authenticated":
        set({ status: "not-authenticated" });
        break;
      case "no-active-order":
        set({
          status: "no-active-order",
          source: undefined,
          snapshot: undefined,
          computed: undefined,
          lineSplits: [],
          splitResult: undefined,
          summaryReturn: undefined,
        });
        void setBadgeForActiveTab("");
        break;
      case "error":
        set({ status: "error", errorMessage: result.message });
        break;
    }
  },

  liveReload() {
    // Only auto-refresh the live-basket views, so we don't yank the user out of
    // an in-progress split or the reorder picker when a new payload arrives.
    const st = get().status;
    // Silent so the view doesn't flash to "loading" and an open split is kept.
    if (
      st === "snapshot-ready" ||
      st === "no-active-order" ||
      st === "pending-list" ||
      st === "not-authenticated"
    )
      void get().reload(true);
  },

  backFromSummary() {
    const back = get().summaryReturn;
    if (back === "reorder-list" || back === "pending-list") set({ status: back });
    else void get().reload();
  },

  async loadAddresses() {
    const { url, addressStatus } = get();
    if (!url || addressStatus === "loading" || addressStatus === "ready") return;
    set({ addressStatus: "loading" });
    try {
      const provider = deps.resolveProvider(url);
      const ctx = await deps.session.get();
      if (!ctx || !provider?.historyAddressesRequest || !provider.historyAddresses) {
        if (get().addressStatus === "loading") set({ addressStatus: "error" });
        return;
      }
      const raw = await deps.executor.execute(provider.historyAddressesRequest(ctx));
      if (get().addressStatus === "loading")
        set({ addresses: provider.historyAddresses(raw), addressStatus: "ready" });
    } catch {
      if (get().addressStatus === "loading") set({ addressStatus: "error" });
    }
  },

  async showReorders(requested = {}) {
    const { url, status } = get();
    if (!url) return;
    const filtering = status === "reorder-list";
    // Each search owns a fresh object, so late responses from another search
    // or a previous page cannot replace newer results.
    const filters = { ...requested };
    set({
      status: filtering ? "reorder-list" : "loading",
      filters,
      filterLoading: true,
      summaryReturn: undefined,
      filterError: undefined,
      errorMessage: undefined,
      reorders: [],
      reorderPage: 0,
      reorderHasMore: false,
      reorderLoadingMore: false,
    });
    const result = await loadReorders(deps, url, 0, filters);
    if (get().filters !== filters || get().status !== (filtering ? "reorder-list" : "loading"))
      return;
    switch (result.status) {
      case "ready":
        set({
          status: "reorder-list",
          filterLoading: false,
          reorders: result.orders,
          reorderHasMore: result.hasMore,
        });
        break;
      case "empty":
        set({ status: "reorder-list", filterLoading: false });
        break;
      case "not-authenticated":
      case "unsupported-site":
        set({ status: result.status, filterLoading: false });
        break;
      case "error":
        set(
          filtering
            ? { filterError: result.message, filterLoading: false }
            : { status: "error", errorMessage: result.message, filterLoading: false },
        );
        break;
    }
  },

  async loadMoreReorders() {
    const { url, reorderHasMore, reorderLoadingMore, reorderPage, reorders, status, filters } =
      get();
    if (!url || !reorderHasMore || reorderLoadingMore || status !== "reorder-list") return;
    set({ reorderLoadingMore: true });
    const result = await loadReorders(deps, url, reorderPage + 1, filters);
    if (get().filters !== filters) return;
    if (result.status === "ready") {
      set({
        reorders: [...reorders, ...result.orders],
        reorderPage: result.page,
        reorderHasMore: result.hasMore,
        reorderLoadingMore: false,
      });
    } else {
      set({ reorderLoadingMore: false, reorderHasMore: result.status === "error" });
    }
  },

  async selectReorder(index) {
    const entry = get().reorders[index];
    if (!entry) return;
    const prefs = await localData.getPreferences();
    const people = await localData.getPeople();
    const base = {
      status: "snapshot-ready" as const,
      source: "reorder" as const,
      snapshot: entry.snapshot,
      computed: entry.computed,
      people,
      lineSplits: [],
      sharedMode: prefs.sharedMode,
      cardNumber: prefs.cardNumber,
      summaryReturn: "reorder-list" as const,
    };
    set({ ...base, splitResult: recompute(base) });
  },

  async selectPendingOrder(index) {
    const entry = get().pendingOrders[index];
    if (!entry) return;
    const prefs = await localData.getPreferences();
    const people = await localData.getPeople();
    const base = {
      status: "snapshot-ready" as const,
      source: "pending" as const,
      snapshot: entry.snapshot,
      computed: entry.computed,
      people,
      lineSplits: [],
      sharedMode: prefs.sharedMode,
      cardNumber: prefs.cardNumber,
      summaryReturn: "pending-list" as const,
    };
    set({ ...base, splitResult: recompute(base) });
  },

  backFromReorders() {
    // Re-fetch the main current order/basket. (Selecting an order overwrote
    // `computed` with that order's, so we can't just flip status back to it.)
    set({
      status: "loading",
      filters: {},
      filterLoading: false,
      filterError: undefined,
      addresses: [],
      addressStatus: "idle",
    });
    void get().reload();
  },

  startSplit() {
    if (get().computed) set({ status: "split-editing" });
  },

  backToSummary() {
    if (get().computed) set({ status: "snapshot-ready" });
  },

  addPerson(name) {
    const people = [...get().people, { id: crypto.randomUUID(), name }];
    localData.savePeople(people).catch(() => undefined);
    set((s) => ({ people, splitResult: recompute({ ...s, people }) }));
  },

  removePerson(id) {
    const people = get().people.filter((p) => p.id !== id);
    const lineSplits = get()
      .lineSplits.map((ls) => ({ ...ls, shares: ls.shares.filter((sh) => sh.personId !== id) }))
      .filter((ls) => ls.shares.length > 0);
    localData.savePeople(people).catch(() => undefined);
    set((s) => ({ people, lineSplits, splitResult: recompute({ ...s, people, lineSplits }) }));
  },

  setShare(lineId, personId, qty) {
    const lineSplits = upsertShare(get().lineSplits, lineId, personId, qty);
    set((s) => ({ lineSplits, splitResult: recompute({ ...s, lineSplits }) }));
  },

  assignLineEqually(lineId, personIds) {
    const { people, computed } = get();
    const line = computed?.lines.find((l) => l.lineId === lineId);
    const recipients = people.filter((person) => personIds.includes(person.id)).map((p) => p.id);
    if (!line) return;
    const lineSplits = get().lineSplits.filter((split) => split.lineId !== lineId);
    if (recipients.length > 0) lineSplits.push(buildEqualLineSplit(lineId, recipients, line.count));
    set((s) => ({ lineSplits, splitResult: recompute({ ...s, lineSplits }) }));
  },

  splitAllEqually() {
    const { people, computed } = get();
    if (!computed || people.length === 0) return;
    const ids = people.map((p) => p.id);
    const lineSplits = computed.lines.map((l) => buildEqualLineSplit(l.lineId, ids, l.count));
    set((s) => ({ lineSplits, splitResult: recompute({ ...s, lineSplits }) }));
  },

  setSharedMode(mode) {
    set((s) => ({ sharedMode: mode, splitResult: recompute({ ...s, sharedMode: mode }) }));
  },

  setCardNumber(cardNumber) {
    const digits = cardNumber.replace(/[^0-9۰-۹]/g, "").slice(0, 16);
    const normalized = digits.match(/.{1,4}/g)?.join(" ") ?? "";
    localData
      .savePreferences({ sharedMode: get().sharedMode, cardNumber: normalized })
      .catch(() => undefined);
    set({ cardNumber: normalized });
  },
}));

// Persist the current view so reopening the popup lands where the user left off.
usePopupStore.subscribe((s) => scheduleSave(s));

function upsertShare(
  lineSplits: LineSplit[],
  lineId: string,
  personId: string,
  qty: number,
): LineSplit[] {
  const next = lineSplits.map((ls) => ({ ...ls, shares: [...ls.shares] }));
  let line = next.find((ls) => ls.lineId === lineId);
  if (!line) {
    line = { lineId, shares: [] };
    next.push(line);
  }
  const index = line.shares.findIndex((share) => share.personId === personId);
  if (qty <= 0) {
    if (index !== -1) line.shares.splice(index, 1);
  } else if (index !== -1) {
    line.shares[index] = { personId, qty };
  } else {
    line.shares.push({ personId, qty });
  }
  return next.filter((ls) => ls.shares.length > 0);
}

// --- View persistence (survive the popup closing on blur) ----------------
// Stored in chrome.storage.session: RAM-only, cleared when the browser closes,
// never written to disk (keeps order data off-disk, matching the privacy model).

const RESTORABLE: PopupStatus[] = [
  "snapshot-ready",
  "split-editing",
  "reorder-list",
  "pending-list",
  "no-active-order",
];

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleSave(s: PopupState): void {
  if (!RESTORABLE.includes(s.status) || s.filterLoading || s.filterError) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const view = {
      url: s.url,
      status: s.status,
      source: s.source,
      snapshot: s.snapshot,
      computed: s.computed,
      people: s.people,
      lineSplits: s.lineSplits,
      sharedMode: s.sharedMode,
      cardNumber: s.cardNumber,
      summaryReturn: s.summaryReturn,
      reorders: s.reorders,
      filters: s.filters,
      reorderPage: s.reorderPage,
      reorderHasMore: s.reorderHasMore,
      pendingOrders: s.pendingOrders,
    };
    try {
      void chrome.storage.session.set({ [VIEW_KEY]: view });
    } catch {
      /* best-effort */
    }
  }, 150);
}

async function restoreView(url: string): Promise<Partial<PopupState> | null> {
  let saved: Record<string, unknown> | undefined;
  try {
    const got = await chrome.storage.session.get(VIEW_KEY);
    saved = got[VIEW_KEY] as Record<string, unknown> | undefined;
  } catch {
    return null;
  }
  if (!saved || saved.url !== url || !RESTORABLE.includes(saved.status as PopupStatus)) return null;
  const people = (saved.people as Person[]) ?? [];
  const lineSplits = (saved.lineSplits as LineSplit[]) ?? [];
  const sharedMode = (saved.sharedMode as SharedAllocationMode) ?? "equal";
  const cardNumber = (saved.cardNumber as string) ?? "";
  const computed = saved.computed as ComputedInvoice | undefined;
  return {
    status: saved.status as PopupStatus,
    source: saved.source as InvoiceSource | undefined,
    snapshot: saved.snapshot as InvoiceSnapshot | undefined,
    computed,
    people,
    lineSplits,
    sharedMode,
    cardNumber,
    summaryReturn: saved.summaryReturn as PopupStatus | undefined,
    filters: (saved.filters as HistoryFilters) ?? {},
    reorders: (saved.reorders as ReorderEntry[]) ?? [],
    reorderPage: (saved.reorderPage as number) ?? 0,
    reorderHasMore: (saved.reorderHasMore as boolean) ?? false,
    pendingOrders: (saved.pendingOrders as OrderEntry[]) ?? [],
    splitResult: recompute({ computed, people, lineSplits, sharedMode }),
  };
}

/** Total number of physical items across all lines, formatted for the badge. */
function itemCount(computed: ComputedInvoice): string {
  const items = computed.lines.reduce((acc, l) => acc + (Number(l.count) || 0), 0);
  if (items <= 0) return "";
  return items > 99 ? "99+" : String(items);
}

/** Set the toolbar badge on the SnappFood tab (works when popped out too). */
async function setBadgeForActiveTab(text: string): Promise<void> {
  try {
    const tab = await getTargetTab();
    if (tab?.id === undefined) return;
    await chrome.action.setBadgeBackgroundColor({ color: "#bb5050", tabId: tab.id });
    await chrome.action.setBadgeText({ tabId: tab.id, text });
  } catch {
    /* badge is best-effort */
  }
}
