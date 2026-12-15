import { toFarsiDigits } from "./money.js";

export interface PersianDate {
  year: number;
  month: number;
  day: number;
}

const DAY_MS = 86_400_000;
const calendar = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
});
const monthName = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function persianParts(date: Date): PersianDate {
  const parts: PersianDate = { year: 0, month: 0, day: 0 };
  for (const { type, value } of calendar.formatToParts(date)) {
    if (type === "year" || type === "month" || type === "day") parts[type] = Number(value);
  }
  return parts;
}

function dateNumber({ year, month, day }: PersianDate): number {
  return year * 10_000 + month * 100 + day;
}

function gregorianDay(date: PersianDate): number | undefined {
  const { year, month, day } = date;
  if (year < 1 || year > 9377 || month < 1 || month > 12 || day < 1 || day > 31) return;

  // A Persian year starts in March and spans two Gregorian years. Search UTC days
  // using the browser's Persian calendar so leap days follow its calendar rules.
  let low = Date.UTC(year + 621, 2, 1) / DAY_MS;
  let high = Date.UTC(year + 622, 3, 1) / DAY_MS;
  const target = dateNumber(date);
  while (low <= high) {
    const midpoint = Math.floor((low + high) / 2);
    const candidate = dateNumber(persianParts(new Date(midpoint * DAY_MS)));
    if (candidate === target) return midpoint;
    if (candidate < target) low = midpoint + 1;
    else high = midpoint - 1;
  }
}

export function readPersianDate(value: string): PersianDate | undefined {
  const latinDigits = value
    .trim()
    .replace(/[۰-۹٠-٩]/g, (digit) =>
      String(digit.charCodeAt(0) - (digit >= "۰" ? 0x06f0 : 0x0660)),
    );
  const match =
    /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(latinDigits) ??
    /^(\d{4})(\d{2})(\d{2})$/.exec(latinDigits);
  if (match) return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function persianToIso(date: PersianDate): string | undefined {
  const days = gregorianDay(date);
  if (days !== undefined) return new Date(days * DAY_MS).toISOString().slice(0, 10);
}

export function displayPersianDate(date: PersianDate): string {
  const { year, month, day } = date;
  return toFarsiDigits(
    [
      String(year).padStart(4, "0"),
      String(month).padStart(2, "0"),
      String(day).padStart(2, "0"),
    ].join("/"),
  );
}

export function displayIsoDate(value?: string): string {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "" : displayPersianDate(persianParts(date));
}

export function todayInPersian(): PersianDate {
  const today = new Date();
  return persianParts(new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())));
}

export function shiftPersianMonth(year: number, month: number, offset: number): PersianDate {
  const absoluteMonth = year * 12 + month - 1 + offset;
  return { year: Math.floor(absoluteMonth / 12), month: (absoluteMonth % 12) + 1, day: 1 };
}

export function persianMonth(year: number, month: number) {
  const start = gregorianDay({ year, month, day: 1 });
  const end = gregorianDay(shiftPersianMonth(year, month, 1));
  if (start === undefined || end === undefined) return;
  const firstDay = new Date(start * DAY_MS);
  return {
    label: monthName.format(firstDay),
    days: end - start,
    startColumn: (firstDay.getUTCDay() + 1) % 7,
  };
}
