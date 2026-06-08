import { useEffect, type ReactNode } from "react";
import {
  UnsupportedSite,
  PermissionRequired,
  NotAuthenticated,
  Loading,
  NoActiveOrder,
  ErrorScreen,
  InvoiceSummary,
  SplitEditor,
  ReorderList,
  Header,
  fa,
} from "@snappdong/ui";
import { usePopupStore } from "./state.js";

export function App() {
  const s = usePopupStore();

  useEffect(() => {
    void s.init();
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live update: when the content script reports a freshly captured payload (e.g.
  // the basket changed after add-to-cart), re-load. Debounced to coalesce bursts.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = (msg: { type?: string }) => {
      if (msg?.type === "PAYLOAD_UPDATED") {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => usePopupStore.getState().liveReload(), 400);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => {
      chrome.runtime.onMessage.removeListener(listener);
      if (timer) clearTimeout(timer);
    };
  }, []);

  switch (s.status) {
    case "init":
    case "loading":
      return <Shell><Loading /></Shell>;
    case "unsupported-site":
      return <Shell><UnsupportedSite /></Shell>;
    case "permission-required":
      return <Shell><PermissionRequired onGrant={() => void s.grantPermission()} /></Shell>;
    case "not-authenticated":
      return <Shell><NotAuthenticated onRetry={() => void s.reload()} /></Shell>;
    case "no-active-order":
      return (
        <Shell>
          <NoActiveOrder onRetry={() => void s.reload()} onShowReorders={() => void s.showReorders()} />
        </Shell>
      );
    case "error":
      return <Shell><ErrorScreen message={s.errorMessage ?? ""} onRetry={() => void s.reload()} /></Shell>;
    case "pending-list":
      return (
        <ReorderList
          orders={s.pendingOrders}
          hasMore={false}
          loadingMore={false}
          paginated={false}
          title={fa.pending.title}
          subtitle={fa.pending.subtitle}
          onSelect={(i) => void s.selectPendingOrder(i)}
          onLoadMore={() => undefined}
          onBack={() => void s.reload()}
        />
      );
    case "reorder-list":
      return (
        <ReorderList
          orders={s.reorders}
          hasMore={s.reorderHasMore}
          loadingMore={s.reorderLoadingMore}
          onSelect={(i) => void s.selectReorder(i)}
          onLoadMore={() => void s.loadMoreReorders()}
          onBack={s.backFromReorders}
        />
      );
    case "snapshot-ready":
      return s.computed ? (
        <InvoiceSummary
          computed={s.computed}
          onStartSplit={s.startSplit}
          onShowReorders={() => void s.showReorders()}
        />
      ) : (
        <Shell><Loading /></Shell>
      );
    case "split-editing":
      return s.computed && s.splitResult ? (
        <SplitEditor
          computed={s.computed}
          people={s.people}
          lineSplits={s.lineSplits}
          sharedMode={s.sharedMode}
          result={s.splitResult}
          onAddPerson={s.addPerson}
          onRemovePerson={s.removePerson}
          onSetShare={s.setShare}
          onSplitLineEqually={s.splitLineEqually}
          onSplitAllEqually={s.splitAllEqually}
          onSharedModeChange={s.setSharedMode}
          onBack={s.backToSummary}
        />
      ) : (
        <Shell><Loading /></Shell>
      );
  }
}

/** Wraps the small state screens with the popup chrome (header + sizing). */
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="sd-root">
      <Header />
      {children}
    </div>
  );
}
