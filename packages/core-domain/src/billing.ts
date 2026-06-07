/**
 * The pure billing engine.
 *
 * Pipeline (per the spec):
 *   1. group equivalent lines
 *   2. apply item discounts (per-line if itemized, else allocate the aggregate)
 *   3. allocate the basket coupon proportionally across taxable lines
 *   4. compute VAT on the discounted taxable base
 *   5. keep VAT-free shared charges separate
 *   6. produce a final payable breakdown per line
 *
 * No browser APIs, no network, no mutation of inputs. Given the same snapshot it
 * always returns the same result, and `payableTotal` reconciles to the
 * provider's `reportedTotal` whenever one is present.
 */

import type { InvoiceSnapshot, InvoiceLine, SharedCharge } from "./invoice.js";
import { allocate, sum, type Money } from "./money.js";
import { groupLines } from "./grouping.js";

export interface LinePayable {
  lineId: string;
  productId: number | string;
  title?: string;
  count: number;
  taxable: boolean;
  approximate: boolean;
  /** Gross for the whole line before discounts. */
  gross: Money;
  itemDiscount: Money;
  couponDiscount: Money;
  /** gross - itemDiscount - couponDiscount. */
  netBeforeVat: Money;
  vat: Money;
  /** netBeforeVat + vat. Excludes shared charges (those are allocated per person). */
  payable: Money;
}

export interface ComputedInvoice {
  provider: string;
  source: InvoiceSnapshot["source"];
  vendor: InvoiceSnapshot["vendor"];
  currency: InvoiceSnapshot["currency"];
  lines: LinePayable[];
  sharedCharges: SharedCharge[];
  subtotalGross: Money;
  itemDiscountTotal: Money;
  couponDiscountTotal: Money;
  netBeforeVatTotal: Money;
  vatTotal: Money;
  sharedTotal: Money;
  /** sum(line.payable) + sharedTotal — the grand total the user should pay. */
  payableTotal: Money;
  reportedTotal?: Money;
  /** True when reportedTotal is present and equals payableTotal exactly. */
  reconciled: boolean;
  /** payableTotal - reportedTotal (0 when reconciled). */
  reconciliationDelta: number;
}

function resolveCouponTotal(snapshot: InvoiceSnapshot, taxableNetAfterItem: Money): Money {
  const { coupon, aggregates } = snapshot;
  if (aggregates.couponDiscountTotal !== undefined) return aggregates.couponDiscountTotal;
  if (coupon?.amount !== undefined) return coupon.amount;
  if (coupon?.percent !== undefined) {
    const raw = Math.round(taxableNetAfterItem * coupon.percent);
    return coupon.maxDiscount !== undefined ? Math.min(raw, coupon.maxDiscount) : raw;
  }
  return 0;
}

export function computeInvoice(snapshot: InvoiceSnapshot): ComputedInvoice {
  const lines = groupLines(snapshot.lines);
  const n = lines.length;

  const gross = lines.map((l) => l.grossLineTotal);
  const taxableMask = lines.map((l) => l.taxable);
  const taxableGross = lines.map((l, i) => (taxableMask[i] ? gross[i]! : 0));

  // --- 2. Item discounts -------------------------------------------------
  const hasPerLineItemDiscount = lines.some((l) => l.itemDiscount !== undefined);
  let itemDiscount: Money[];
  if (hasPerLineItemDiscount) {
    itemDiscount = lines.map((l) => l.itemDiscount ?? 0);
  } else {
    const aggregate = snapshot.aggregates.productDiscountTotal ?? 0;
    // Item discounts only reduce product (taxable) lines; weight by gross.
    itemDiscount = allocate(aggregate, taxableGross);
  }

  const netAfterItem = gross.map((g, i) => g - itemDiscount[i]!);
  const taxableNetAfterItem = netAfterItem.map((v, i) => (taxableMask[i] ? v : 0));

  // --- 3. Coupon (proportional across taxable lines after item discount) --
  const couponTotal = resolveCouponTotal(snapshot, sum(taxableNetAfterItem));
  const couponDiscount = allocate(couponTotal, taxableNetAfterItem);

  const netBeforeVat = netAfterItem.map((v, i) => v - couponDiscount[i]!);
  const taxableNetBeforeVat = netBeforeVat.map((v, i) => (taxableMask[i] ? v : 0));

  // --- 4. VAT on the discounted taxable base -----------------------------
  // Prefer the provider's aggregate VAT (guarantees reconciliation); otherwise
  // fall back to per-line rates.
  let vat: Money[];
  if (snapshot.aggregates.vatTotal !== undefined) {
    vat = allocate(snapshot.aggregates.vatTotal, taxableNetBeforeVat);
  } else if (lines.some((l) => l.vatRate !== undefined)) {
    vat = lines.map((l, i) =>
      taxableMask[i] ? Math.round(taxableNetBeforeVat[i]! * (l.vatRate ?? 0)) : 0,
    );
  } else {
    vat = new Array<number>(n).fill(0);
  }

  // --- 6. Per-line payable ----------------------------------------------
  const linePayables: LinePayable[] = lines.map((l, i) => ({
    lineId: l.id,
    productId: l.productId,
    title: l.title,
    count: l.count,
    taxable: l.taxable,
    approximate: l.approximate ?? false,
    gross: gross[i]!,
    itemDiscount: itemDiscount[i]!,
    couponDiscount: couponDiscount[i]!,
    netBeforeVat: netBeforeVat[i]!,
    vat: vat[i]!,
    payable: netBeforeVat[i]! + vat[i]!,
  }));

  // --- 5. Shared VAT-free charges (kept separate) ------------------------
  const sharedTotal = sum(snapshot.sharedCharges.map((c) => c.amount));
  const linesPayableTotal = sum(linePayables.map((l) => l.payable));
  const payableTotal = linesPayableTotal + sharedTotal;

  const reportedTotal = snapshot.reportedTotal;
  const reconciliationDelta = reportedTotal === undefined ? 0 : payableTotal - reportedTotal;

  return {
    provider: snapshot.provider,
    source: snapshot.source,
    vendor: snapshot.vendor,
    currency: snapshot.currency,
    lines: linePayables,
    sharedCharges: snapshot.sharedCharges,
    subtotalGross: sum(gross),
    itemDiscountTotal: sum(itemDiscount),
    couponDiscountTotal: sum(couponDiscount),
    netBeforeVatTotal: sum(netBeforeVat),
    vatTotal: sum(vat),
    sharedTotal,
    payableTotal,
    ...(reportedTotal !== undefined ? { reportedTotal } : {}),
    reconciled: reportedTotal !== undefined && reconciliationDelta === 0,
    reconciliationDelta,
  };
}
