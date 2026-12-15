import type { ComputedInvoice } from "@snappdong/core-application";

export function getInvoiceStatus(computed: ComputedInvoice) {
  const { reportedTotal, reconciled, lines } = computed;
  if (reportedTotal !== undefined && !reconciled) {
    return { kind: "mismatch", reportedTotal } as const;
  }
  const estimated = reportedTotal === undefined || lines.some((line) => line.approximate);
  return { kind: estimated ? "estimated" : "verified" } as const;
}
