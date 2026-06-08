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
  ChromeCapturedPayloadProvider,
  ChromePageLocalStorageReader,
  ChromeKeyValueStore,
  getActiveTabUrl,
  hasHostPermission,
  requestHostPermission,
} from "@snappdong/platform";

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
  payloads: new ChromeCapturedPayloadProvider(),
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
  splitResult?: SplitResult;

  pendingOrders: OrderEntry[];

  reorders: ReorderEntry[];
  reorderPage: number;
  reorderHasMore: boolean;
  reorderLoadingMore: boolean;

  init: () => Promise<void>;
  grantPermission: () => Promise<void>;
  reload: () => Promise<void>;
  liveReload: () => void;
  showReorders: () => Promise<void>;
  loadMoreReorders: () => Promise<void>;
  selectReorder: (index: number) => Promise<void>;
  selectPendingOrder: (index: number) => Promise<void>;
  backFromReorders: () => void;
  startSplit: () => void;
  backToSummary: () => void;
  addPerson: (name: string) => void;
  removePerson: (id: string) => void;
  setShare: (lineId: string, personId: string, qty: number) => void;
  splitLineEqually: (lineId: string) => void;
  splitAllEqually: () => void;
  setSharedMode: (mode: SharedAllocationMode) => void;
}

function recompute(state: Pick<PopupState, "computed" | "people" | "lineSplits" | "sharedMode">): SplitResult | undefined {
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
  pendingOrders: [],
  reorders: [],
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
    await get().reload();
  },

  async grantPermission() {
    const granted = await requestHostPermission();
    if (!granted) {
      set({ status: "permission-required" });
      return;
    }
    // Reload the tab so the content scripts inject at document_start under the
    // newly granted permission and can capture the session.
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await reloadTab(tab.id);
    }
    await get().reload();
  },

  async reload() {
    const { url } = get();
    if (!url) return;
    set({ status: "loading", errorMessage: undefined });
    const result = await loadInvoice(deps, url);
    switch (result.status) {
      case "snapshot-ready": {
        const prefs = await localData.getPreferences();
        const people = await localData.getPeople();
        const base = {
          status: "snapshot-ready" as const,
          source: result.source,
          snapshot: result.snapshot,
          computed: result.computed,
          people,
          lineSplits: [],
          sharedMode: prefs.sharedMode,
        };
        set({ ...base, splitResult: recompute(base) });
        // Reflect the actual item count on the toolbar badge (covers the local
        // basket + pending order detail, which the page-hook can't badge).
        void setBadgeForActiveTab(itemCount(result.computed));
        break;
      }
      case "multiple-pending": {
        const items = result.orders.reduce((acc, o) => acc + o.computed.lines.reduce((a, l) => a + l.count, 0), 0);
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
        set({ status: "no-active-order" });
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
    if (st === "snapshot-ready" || st === "no-active-order" || st === "pending-list") void get().reload();
  },

  async showReorders() {
    const { url } = get();
    if (!url) return;
    set({ status: "loading", errorMessage: undefined });
    const result = await loadReorders(deps, url, 0);
    switch (result.status) {
      case "ready":
        set({
          status: "reorder-list",
          reorders: result.orders,
          reorderPage: result.page,
          reorderHasMore: result.hasMore,
          reorderLoadingMore: false,
        });
        break;
      case "empty":
        set({ status: "no-active-order", reorders: [], reorderHasMore: false });
        break;
      case "not-authenticated":
        set({ status: "not-authenticated" });
        break;
      case "unsupported-site":
        set({ status: "unsupported-site" });
        break;
      case "error":
        set({ status: "error", errorMessage: result.message });
        break;
    }
  },

  async loadMoreReorders() {
    const { url, reorderHasMore, reorderLoadingMore, reorderPage, reorders, status } = get();
    if (!url || !reorderHasMore || reorderLoadingMore || status !== "reorder-list") return;
    set({ reorderLoadingMore: true });
    const result = await loadReorders(deps, url, reorderPage + 1);
    if (result.status === "ready") {
      set({
        reorders: [...reorders, ...result.orders],
        reorderPage: result.page,
        reorderHasMore: result.hasMore,
        reorderLoadingMore: false,
      });
    } else {
      // On any non-ready outcome, stop trying to page further but keep what we have.
      set({ reorderHasMore: false, reorderLoadingMore: false });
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
    };
    set({ ...base, splitResult: recompute(base) });
  },

  backFromReorders() {
    // Return to the active-basket summary if we have one; otherwise the empty state.
    set({ status: get().computed ? "snapshot-ready" : "no-active-order" });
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

  splitLineEqually(lineId) {
    const { people, computed } = get();
    const line = computed?.lines.find((l) => l.lineId === lineId);
    if (!line || people.length === 0) return;
    const equal = buildEqualLineSplit(lineId, people.map((p) => p.id), line.count);
    const lineSplits = [...get().lineSplits.filter((ls) => ls.lineId !== lineId), equal];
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
}));

function upsertShare(lineSplits: LineSplit[], lineId: string, personId: string, qty: number): LineSplit[] {
  const next = lineSplits.map((ls) => ({ ...ls, shares: [...ls.shares] }));
  let line = next.find((ls) => ls.lineId === lineId);
  if (!line) {
    line = { lineId, shares: [] };
    next.push(line);
  }
  const share = line.shares.find((sh) => sh.personId === personId);
  if (qty <= 0) {
    line.shares = line.shares.filter((sh) => sh.personId !== personId);
  } else if (share) {
    share.qty = qty;
  } else {
    line.shares.push({ personId, qty });
  }
  return next.filter((ls) => ls.shares.length > 0);
}

/** Total number of physical items across all lines, formatted for the badge. */
function itemCount(computed: ComputedInvoice): string {
  const items = computed.lines.reduce((acc, l) => acc + (Number(l.count) || 0), 0);
  if (items <= 0) return "";
  return items > 99 ? "99+" : String(items);
}

/** Set the toolbar badge for the active tab (popup has no sender.tab in SET_BADGE). */
async function setBadgeForActiveTab(text: string): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return;
    await chrome.action.setBadgeBackgroundColor({ color: "#e6123d", tabId: tab.id });
    await chrome.action.setBadgeText({ tabId: tab.id, text });
  } catch {
    /* badge is best-effort */
  }
}

function reloadTab(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    const listener = (updatedTabId: number, info: chrome.tabs.TabChangeInfo) => {
      if (updatedTabId === tabId && info.status === "complete") {
        chrome.tabs.onUpdated.removeListener(listener);
        // Give the PWA a moment to fire its first API call so the token is captured.
        setTimeout(resolve, 800);
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.reload(tabId).catch(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    });
  });
}
