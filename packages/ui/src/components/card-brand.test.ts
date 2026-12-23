import { describe, expect, it } from "vitest";
import { detectCardBrand, formatCardNumber, hasKnownCardBrand } from "./card-brand.js";

describe("card brand helpers", () => {
  it("formats Persian or Latin digits in four-digit groups", () => {
    expect(formatCardNumber("6037991234567890")).toBe("6037 9912 3456 7890");
    expect(formatCardNumber("۶۰۳۷۹۹۱۲۳۴۵۶۷۸۹۰")).toBe("۶۰۳۷ ۹۹۱۲ ۳۴۵۶ ۷۸۹۰");
  });

  it("detects a known Iranian bank locally", () => {
    expect(detectCardBrand("۶۱۰۴۳۳۱۲۳۴۵۶۷۸۹۰").name).toBe("بانک ملت");
    expect(hasKnownCardBrand("۶۱۰۴۳۳۱۲۳۴۵۶۷۸۹۰")).toBe(true);
    expect(hasKnownCardBrand("۱۲۳۴۵۶۷۸۹۰۱۲۳۴۵۶")).toBe(false);
  });

  it("prefers Blu's longer prefix over its Saman parent BIN", () => {
    expect(detectCardBrand("۶۲۱۹۸۶۱۸۱۲۳۴۵۶۷۸").name).toBe("بلوبانک سامان");
  });
});
