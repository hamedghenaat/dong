import { WithAbout } from "../About.js";
import { historyCategories } from "@snappdong/providers";
import { ThemePicker } from "../ThemePicker.js";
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
  Icon,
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

  const headerAction = (
    <>
      <ThemePicker compact />
      {!isPoppedOut() && (
        <button
          className="sd-popout"
          onClick={() => void popOut()}
          title={fa.popOut}
          aria-label={fa.popOut}
        >
          <Icon name="popout" size={17} />
        </button>
      )}
    </>
  );
  return <WithAbout tools={headerAction}>{renderScreen(s)}</WithAbout>;
}

function renderScreen(s: ReturnType<typeof usePopupStore.getState>): ReactNode {
  switch (s.status) {
    case "init":
    case "loading":
      return (
        <Shell>
          <Loading />
        </Shell>
      );
    case "unsupported-site":
      return (
        <Shell>
          <UnsupportedSite />
        </Shell>
      );
    case "permission-required":
      return (
        <Shell>
          <PermissionRequired onGrant={() => void s.grantPermission()} />
        </Shell>
      );
    case "not-authenticated":
      return (
        <Shell>
          <NotAuthenticated onRetry={() => void s.reload()} />
        </Shell>
      );
    case "no-active-order":
      return (
        <Shell>
          <NoActiveOrder
            onRetry={() => void s.reload()}
            onShowReorders={() => void s.showReorders()}
          />
        </Shell>
      );
    case "error":
      return (
        <Shell>
          <ErrorScreen message={s.errorMessage ?? ""} onRetry={() => void s.reload()} />
        </Shell>
      );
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
          filters={s.filters}
          categories={historyCategories}
          addresses={s.addresses}
          addressStatus={s.addressStatus}
          onLoadAddresses={() => void s.loadAddresses()}
          onApplyFilters={(filters) => void s.showReorders(filters)}
          filterLoading={s.filterLoading}
          filterError={s.filterError}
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
          onBack={s.summaryReturn ? s.backFromSummary : undefined}
        />
      ) : (
        <Shell>
          <Loading />
        </Shell>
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
          onAssignLineEqually={s.assignLineEqually}
          onSplitAllEqually={s.splitAllEqually}
          onSharedModeChange={s.setSharedMode}
          cardNumber={s.cardNumber}
          onCardNumberChange={s.setCardNumber}
          onBack={s.backToSummary}
        />
      ) : (
        <Shell>
          <Loading />
        </Shell>
      );
    default:
      return (
        <Shell>
          <Loading />
        </Shell>
      );
  }
}

/** True when this document is the popped-out standalone window. */
function isPoppedOut(): boolean {
  try {
    return new URLSearchParams(location.search).has("popout");
  } catch {
    return false;
  }
}

/** Open the popup in its own window so it stays open (and live-updates) on blur. */
async function popOut(): Promise<void> {
  try {
    const url = chrome.runtime.getURL("src/popup/index.html?popout=1");
    await chrome.windows.create({ url, type: "popup", width: 480, height: 720 });
    window.close();
  } catch {
    /* ignore */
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
