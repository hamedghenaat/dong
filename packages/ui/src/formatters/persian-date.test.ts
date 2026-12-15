import { describe, expect, it } from "vitest";
import {
  displayIsoDate,
  persianMonth,
  persianToIso,
  readPersianDate,
  shiftPersianMonth,
} from "./persian-date.js";

function gregorianDate(value: string) {
  const date = readPersianDate(value);
  return date && persianToIso(date);
}

describe("Persian order-history dates", () => {
  it.each([
    ["۱۴۰۳/۰۱/۰۱", "2024-03-20"],
    ["۱۴۰۳۱۲۳۰", "2025-03-20"],
    ["١٤٠٤/١/١", "2025-03-21"],
    ["1404-12-29", "2026-03-20"],
    ["۱۴۰۵/۰۱/۰۱", "2026-03-21"],
  ])("converts %s to the API's Gregorian date %s", (value, iso) => {
    expect(gregorianDate(value)).toBe(iso);
  });

  it.each(["۱۴۰۴/۱۲/۳۰", "۱۴۰۴/۰۷/۳۱", "۱۴۰۴/۱۳/۰۱", "۱۴۰۴/۰۱/۰۰", "تاریخ"])(
    "rejects %s as an invalid Persian date",
    (value) => {
      expect(gregorianDate(value)).toBeUndefined();
    },
  );

  it("displays Gregorian dates as Persian dates independently of the browser's time zone", () => {
    expect(displayIsoDate("2025-03-20")).toBe("۱۴۰۳/۱۲/۳۰");
    expect(displayIsoDate("2025-03-21")).toBe("۱۴۰۴/۰۱/۰۱");
  });

  it("uses a Saturday-first calendar and accounts for leap days", () => {
    expect(persianMonth(1403, 1)).toMatchObject({ days: 31, startColumn: 4 });
    expect(persianMonth(1403, 12)?.days).toBe(30);
    expect(persianMonth(1404, 12)?.days).toBe(29);
  });

  it("navigates months across the Persian new year", () => {
    expect(shiftPersianMonth(1403, 12, 1)).toEqual({ year: 1404, month: 1, day: 1 });
    expect(shiftPersianMonth(1404, 1, -1)).toEqual({ year: 1403, month: 12, day: 1 });
  });
});
