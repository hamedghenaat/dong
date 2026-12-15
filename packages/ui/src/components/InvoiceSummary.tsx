import type { ComputedInvoice, LinePayable } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatToman, toFarsiDigits } from "../formatters/money.js";
import { Header } from "./StateScreens.js";

function LineRow({ line }: { line: LinePayable }) {
  const title = line.title ?? `${fa.summary.product} #${line.productId}`;
  return (
    <div className="sd-line">
      <div className="sd-row">
        <span className="sd-line-title">{title}</span>
        <span className="sd-muted">
          {fa.summary.quantity}: {toFarsiDigits(line.count)}
        </span>
      </div>
      <div className="sd-row">
        <span className="sd-muted">{fa.summary.gross}</span>
        <span>{formatToman(line.gross)}</span>
      </div>
      {line.itemDiscount > 0 && (
        <div className="sd-row">
          <span className="sd-muted">{fa.summary.discount}</span>
          <span>
            <bdi dir="ltr">−{formatToman(line.itemDiscount, false)}</bdi> {fa.unit}
          </span>
        </div>
      )}
      {line.couponDiscount > 0 && (
        <div className="sd-row">
          <span className="sd-muted">{fa.summary.coupon}</span>
          <span>
            <bdi dir="ltr">−{formatToman(line.couponDiscount, false)}</bdi> {fa.unit}
          </span>
        </div>
      )}
      {line.vat > 0 && (
        <div className="sd-row">
          <span className="sd-muted">{fa.summary.vat}</span>
          <span>{formatToman(line.vat)}</span>
        </div>
      )}
      <div className="sd-row">
        <span>{line.count > 1 ? fa.summary.lineTotal : fa.summary.finalPerItem}</span>
        <span className="sd-final">{formatToman(line.payable)}</span>
      </div>
    </div>
  );
}

export function InvoiceSummary({
  computed,
  onStartSplit,
  onShowReorders,
  onBack,
}: {
  computed: ComputedInvoice;
  onStartSplit: () => void;
  onShowReorders?: () => void;
  /** When set, shows a back button (e.g. returning from a past/active-order view). */
  onBack?: () => void;
}) {
  const approximate = computed.lines.some((l) => l.approximate);
  return (
    <div className="sd-root sd-invoice">
      <Header />
      {onBack && (
        <button className="sd-btn ghost small" onClick={onBack} style={{ marginBottom: 8 }}>
          ← {fa.back}
        </button>
      )}
      <div className="sd-card">
        <div className="sd-row">
          <strong>{fa.summary.title}</strong>
          <span className="sd-muted">{computed.vendor.name}</span>
        </div>
      </div>

      <div className="sd-card">
        {computed.lines.map((line) => (
          <LineRow key={line.lineId} line={line} />
        ))}
      </div>

      {computed.sharedCharges.length > 0 && (
        <div className="sd-card">
          <div className="sd-row">
            <strong>{fa.summary.shared}</strong>
            <strong>{formatToman(computed.sharedTotal)}</strong>
          </div>
          {computed.sharedCharges.map((c, i) => (
            <div className="sd-row" key={i}>
              <span className="sd-muted">{c.label}</span>
              <span>{formatToman(c.amount)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="sd-card sd-sticky-actions">
        <div className="sd-row">
          <span className="sd-total">{fa.summary.payableTotal}</span>
          <span className="sd-total sd-final">{formatToman(computed.payableTotal)}</span>
        </div>
        {computed.reportedTotal !== undefined && (
          <div className={`sd-note ${computed.reconciled ? "good" : "warn"}`}>
            {computed.reconciled ? fa.summary.reconciledOk : fa.summary.reconciledOff}
            {!computed.reconciled && (
              <div className="sd-muted" style={{ marginTop: 4 }}>
                {fa.summary.serverTotal}: {formatToman(computed.reportedTotal)} ·{" "}
                {fa.summary.difference} {formatToman(Math.abs(computed.reconciliationDelta))}
              </div>
            )}
          </div>
        )}
        {approximate && <div className="sd-note warn">{fa.summary.approximateNote}</div>}
        <button className="sd-btn split" onClick={onStartSplit} style={{ marginTop: 8 }}>
          {fa.split.startSplit}
        </button>
      </div>
      {onShowReorders && (
        <button className="sd-btn secondary" onClick={onShowReorders} style={{ marginTop: 8 }}>
          {fa.states.showReorders}
        </button>
      )}
    </div>
  );
}
