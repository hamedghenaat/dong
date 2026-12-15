import type { ComputedInvoice, LinePayable } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatQty, formatToman } from "../formatters/money.js";
import { Icon } from "./Icon.js";
import { Header } from "./StateScreens.js";
import { getInvoiceStatus } from "./invoice-status.js";
import "./invoice-summary.css";

function Amount({ value, className }: { value: number; className?: string }) {
  return (
    <span className={`sd-invoice-amount ${className ?? ""}`}>
      <bdi dir="ltr">{formatToman(value, false)}</bdi>
      <span>{fa.unit}</span>
    </span>
  );
}

function Charge({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="sd-invoice-charge">
      <dt>{label}</dt>
      <dd>
        <Amount value={amount} />
      </dd>
    </div>
  );
}

function LineRow({ line }: { line: LinePayable }) {
  const title = line.title ?? `${fa.summary.product} #${line.productId}`;
  const unitPayable = line.count > 1 ? line.payable / line.count : line.payable;

  return (
    <details className="sd-invoice-detail">
      <summary>
        <span className="sd-invoice-item">
          <strong>
            <bdi>{title}</bdi>
          </strong>
          <span className="sd-invoice-item-meta">
            <span>
              {formatQty(line.count)} {fa.summary.quantityUnit}
            </span>
            {line.count > 1 && (
              <span>
                {Number.isInteger(unitPayable)
                  ? fa.summary.unitPrice
                  : fa.summary.estimatedUnitPrice}{" "}
                <Amount value={Math.round(unitPayable)} />
              </span>
            )}
            {line.approximate && (
              <span className="sd-invoice-estimate">{fa.summary.estimated}</span>
            )}
          </span>
        </span>
        <Amount value={line.payable} className="sd-invoice-line-total" />
        <Icon name="down" size={16} />
      </summary>
      <dl className="sd-invoice-costs">
        <Charge label={fa.summary.gross} amount={line.gross} />
        {line.itemDiscount !== 0 && (
          <Charge label={fa.summary.discount} amount={-line.itemDiscount} />
        )}
        {line.couponDiscount !== 0 && (
          <Charge label={fa.summary.coupon} amount={-line.couponDiscount} />
        )}
        {line.vat !== 0 && <Charge label={fa.summary.vat} amount={line.vat} />}
      </dl>
    </details>
  );
}

function InvoiceNotes({ computed }: { computed: ComputedInvoice }) {
  const status = getInvoiceStatus(computed);
  if (status.kind === "mismatch") {
    return (
      <div className="sd-note warn sd-invoice-note">
        <p>{fa.summary.reconciledOff}</p>
        <dl className="sd-invoice-costs">
          <Charge label={fa.summary.serverTotal} amount={status.reportedTotal} />
          <Charge label={fa.summary.difference} amount={Math.abs(computed.reconciliationDelta)} />
        </dl>
      </div>
    );
  }
  if (status.kind === "estimated") {
    return <p className="sd-note warn sd-invoice-note">{fa.summary.approximateNote}</p>;
  }
  return (
    <p className="sd-invoice-confirmed">
      <Icon name="check" size={16} />
      {fa.summary.reconciledOk}
    </p>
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
  return (
    <div className="sd-root sd-invoice">
      <Header />
      {onBack && (
        <button type="button" className="sd-btn ghost small sd-invoice-back" onClick={onBack}>
          <Icon name="back" size={16} />
          {fa.back}
        </button>
      )}

      <main className="sd-invoice-paper">
        <div className="sd-invoice-heading">
          <h2>{fa.summary.title}</h2>
          {computed.vendor.name && <bdi>{computed.vendor.name}</bdi>}
        </div>

        <div className="sd-invoice-payable">
          <span>{fa.summary.payableTotal}</span>
          <Amount value={computed.payableTotal} className="sd-invoice-total" />
        </div>
        <button type="button" className="sd-btn sd-invoice-primary" onClick={onStartSplit}>
          <Icon name="split" size={18} />
          {fa.split.startSplit}
        </button>

        <InvoiceNotes computed={computed} />

        {computed.lines.length > 0 && (
          <section className="sd-invoice-items">
            <h3>{fa.summary.orderItems}</h3>
            {computed.lines.map((line) => (
              <LineRow key={line.lineId} line={line} />
            ))}
          </section>
        )}

        {computed.sharedCharges.length > 0 && (
          <details className="sd-invoice-detail sd-invoice-shared">
            <summary>
              <strong>{fa.summary.shared}</strong>
              <Amount value={computed.sharedTotal} className="sd-invoice-line-total" />
              <Icon name="down" size={16} />
            </summary>
            <dl className="sd-invoice-costs">
              {computed.sharedCharges.map((charge, i) => (
                <Charge key={i} label={charge.label} amount={charge.amount} />
              ))}
            </dl>
          </details>
        )}
      </main>

      {onShowReorders && (
        <button
          type="button"
          className="sd-btn ghost small sd-invoice-history"
          onClick={onShowReorders}
        >
          <Icon name="history" size={16} />
          {fa.states.showReorders}
        </button>
      )}
    </div>
  );
}
