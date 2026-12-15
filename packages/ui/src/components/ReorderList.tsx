import { useEffect, useRef } from "react";
import type { ReorderEntry } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatQty, formatToman, toFarsiDigits } from "../formatters/money.js";
import { HistoryFilters, type HistoryFilterProps } from "./HistoryFilters.js";
import { Icon } from "./Icon.js";
import { Header } from "./StateScreens.js";
import "./ReorderList.css";

/** Lets the user choose a current or past order to see its invoice and split it. */
export function ReorderList({
  orders,
  hasMore,
  loadingMore,
  onSelect,
  onLoadMore,
  onBack,
  title = fa.reorder.title,
  subtitle = fa.reorder.subtitle,
  paginated = true,
  ...historyFilters
}: {
  orders: ReorderEntry[];
  hasMore: boolean;
  loadingMore: boolean;
  onSelect: (index: number) => void;
  onLoadMore: () => void;
  onBack: () => void;
  title?: string;
  subtitle?: string;
  paginated?: boolean;
} & HistoryFilterProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const emptyHeading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pageStatus = useRef<HTMLDivElement>(null);
  const pageStart = useRef<number | null>(null);
  const isEmpty = orders.length === 0;
  const canLoadMore = paginated && hasMore;
  const { filters, filterError, filterLoading, onApplyFilters } = historyFilters;
  const hasFilterControls = paginated && onApplyFilters;
  const showResults = !hasFilterControls || (!filterLoading && !filterError);
  const filteredEmpty =
    isEmpty && !canLoadMore && hasFilterControls && filters && Object.values(filters).some(Boolean);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    if (loadingMore || pageStart.current === null) return;
    const firstNewRow = list.current?.children.item(pageStart.current);
    pageStart.current = null;
    if (firstNewRow) firstNewRow.querySelector("button")?.focus();
    else if (!hasMore) (pageStatus.current ?? emptyHeading.current)?.focus();
  }, [hasMore, loadingMore, orders.length]);

  return (
    <div className="sd-root sd-orders">
      <Header />
      <main>
        <div className="sd-orders-heading">
          <h2 ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button type="button" className="sd-btn ghost small" onClick={onBack}>
            <Icon name="back" size={16} />
            {fa.reorder.back}
          </button>
        </div>
        {!isEmpty && showResults && <p className="sd-muted sd-orders-subtitle">{subtitle}</p>}
        {hasFilterControls && (
          <HistoryFilters {...historyFilters} onApplyFilters={onApplyFilters} />
        )}
        {hasFilterControls && (
          <div role="status" className={filterLoading ? "sd-orders-search" : "sd-history-sr-only"}>
            {filterLoading
              ? fa.reorder.searching
              : filterError
                ? null
                : filteredEmpty
                  ? fa.reorder.noFilterResults
                  : !isEmpty
                    ? `${formatQty(orders.length)} ${fa.reorder.countLoaded}`
                    : null}
          </div>
        )}

        {showResults && (
          <div className="sd-orders-sheet">
            {isEmpty ? (
              <div className="sd-orders-empty">
                <span className="sd-orders-empty-icon">
                  <Icon name={paginated ? "history" : "receipt"} size={24} />
                </span>
                <h3 ref={emptyHeading} tabIndex={-1}>
                  {canLoadMore
                    ? fa.reorder.emptyPageTitle
                    : filteredEmpty
                      ? fa.reorder.noFilterResults
                      : paginated
                        ? fa.reorder.emptyTitle
                        : fa.states.noOrderTitle}
                </h3>
                <p>
                  {canLoadMore
                    ? fa.reorder.emptyPageBody
                    : filteredEmpty
                      ? fa.reorder.noFilterResultsBody
                      : paginated
                        ? fa.reorder.emptyBody
                        : fa.states.noOrderBody}
                </p>
              </div>
            ) : (
              <ul className="sd-orders-items" ref={list} role="list">
                {orders.map(({ computed, snapshot }, index) => {
                  const count = computed.lines.reduce((sum, line) => sum + line.count, 0);
                  const orderCode = !paginated && snapshot.orderCode;
                  const estimate =
                    computed.reportedTotal === undefined ||
                    computed.lines.some((line) => line.approximate);
                  return (
                    <li key={index}>
                      <button
                        type="button"
                        className="sd-order-choice"
                        onClick={() => onSelect(index)}
                      >
                        <span className="sd-order-info">
                          <bdi className="sd-order-name">{computed.vendor.name}</bdi>
                          <span className="sd-order-meta">
                            <span>
                              {formatQty(count)} {fa.reorder.quantityUnit}
                            </span>
                            {orderCode && (
                              <span>
                                {fa.reorder.orderCode} <bdi>{toFarsiDigits(orderCode)}</bdi>
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="sd-order-price">
                          <bdi>{formatToman(computed.payableTotal)}</bdi>
                          {estimate ? (
                            <span className="sd-order-price-note">{fa.reorder.estimated}</span>
                          ) : (
                            !computed.reconciled && (
                              <span className="sd-order-price-note">
                                {fa.reorder.computedTotal}
                              </span>
                            )
                          )}
                        </span>
                        <Icon name="chevron" size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {paginated && (!isEmpty || canLoadMore) && (
              <div className="sd-orders-pagination">
                <div ref={pageStatus} tabIndex={-1} role="status" className="sd-orders-page-status">
                  {loadingMore
                    ? fa.reorder.loadingMore
                    : isEmpty
                      ? null
                      : hasMore
                        ? `${formatQty(orders.length)} ${fa.reorder.countLoaded}`
                        : fa.reorder.noMore}
                </div>
                {canLoadMore && (
                  <button
                    type="button"
                    className="sd-btn secondary sd-orders-more"
                    aria-disabled={loadingMore}
                    onBlur={() => {
                      pageStart.current = null;
                    }}
                    onClick={() => {
                      if (loadingMore) return;
                      pageStart.current = orders.length;
                      onLoadMore();
                    }}
                  >
                    {fa.reorder.more}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
