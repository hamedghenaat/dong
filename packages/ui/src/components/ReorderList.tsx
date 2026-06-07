import type { UIEvent } from "react";
import type { ReorderEntry } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatToman, toFarsiDigits } from "../formatters/money.js";
import { Header } from "./StateScreens.js";

/**
 * Picker for past orders (reorder/history). Each row shows the vendor and the
 * computed final payable; tapping one opens its per-item breakdown for splitting.
 * The list is infinite-scrolling: nearing the bottom triggers `onLoadMore`.
 */
export function ReorderList({
  orders,
  hasMore,
  loadingMore,
  onSelect,
  onLoadMore,
  onBack,
}: {
  orders: ReorderEntry[];
  hasMore: boolean;
  loadingMore: boolean;
  onSelect: (index: number) => void;
  onLoadMore: () => void;
  onBack: () => void;
}) {
  function handleScroll(e: UIEvent<HTMLDivElement>) {
    if (!hasMore || loadingMore) return;
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) onLoadMore();
  }

  return (
    <div className="sd-root">
      <Header />
      <div className="sd-card">
        <div className="sd-row">
          <strong>{fa.reorder.title}</strong>
        </div>
        <p className="sd-muted" style={{ margin: "4px 0 0" }}>
          {fa.reorder.subtitle}
        </p>
      </div>

      <div className="sd-card sd-reorder-scroll" onScroll={handleScroll}>
        {orders.map((o, i) => (
          <button key={i} type="button" className="sd-reorder-item" onClick={() => onSelect(i)}>
            <div className="sd-row">
              <span className="sd-line-title">{o.computed.vendor.name}</span>
              <span className="sd-final">{formatToman(o.computed.payableTotal)}</span>
            </div>
            <div className="sd-row">
              <span className="sd-muted">
                {fa.reorder.itemsCount}: {toFarsiDigits(o.computed.lines.length)}
              </span>
              <span className="sd-muted">{fa.reorder.select} ›</span>
            </div>
          </button>
        ))}
        <div className="sd-reorder-foot sd-muted">
          {loadingMore ? fa.reorder.loadingMore : hasMore ? "" : fa.reorder.noMore}
        </div>
      </div>

      <button className="sd-btn secondary" onClick={onBack}>
        {fa.reorder.back}
      </button>
    </div>
  );
}
