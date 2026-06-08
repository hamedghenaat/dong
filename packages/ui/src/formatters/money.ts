/**
 * Money & digit formatting for the Farsi UI. SnappFood integers are treated as
 * Toman; values are grouped with thousands separators and rendered with Persian
 * digits.
 */

import { fa } from "../farsi/strings.js";

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;

export function toFarsiDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]!);
}

/** Group an integer with thousands separators (still ASCII digits). */
function groupThousands(value: number): string {
  return Math.trunc(value).toLocaleString("en-US");
}

/** e.g. 642200 -> "۶۴۲٬۲۰۰ تومان". */
export function formatToman(value: number, withUnit = true): string {
  const grouped = toFarsiDigits(groupThousands(value)).replace(/,/g, "٬");
  return withUnit ? `${grouped} ${fa.unit}` : grouped;
}

/**
 * Format a split quantity. Whole numbers render plainly (۲); fractional shares
 * render with up to two decimals and a Persian decimal separator (۰٫۵).
 */
export function formatQty(value: number): string {
  if (Number.isInteger(value)) return toFarsiDigits(value);
  const rounded = Math.round(value * 100) / 100;
  return toFarsiDigits(String(rounded)).replace(".", "٫");
}
