import { z } from "zod";

// SnappFood order-history categories from superTypesInfo, filtered for visible
// order services and with "other" last. Keep IDs stable across translations.
export const historyCategories = [
  { id: "1", label: "رستوران" },
  { id: "2", label: "کافه" },
  { id: "3", label: "شیرینی" },
  { id: "5", label: "نانوایی" },
  { id: "6", label: "میوه" },
  { id: "7", label: "آجیل" },
  { id: "8", label: "آبمیوه بستنی" },
  { id: "11", label: "پروتئین" },
  { id: "21", label: "سلامت و زیبایی" },
  { id: "22", label: "گل و گیاه" },
  { id: "23", label: "پت شاپ" },
  { id: "24", label: "لبنیات" },
  { id: "25", label: "عطاری" },
  { id: "26", label: "قهوه و شکلات" },
  { id: "27", label: "سوسیس کالباس" },
  { id: "28", label: "تره‌بار" },
  { id: "29", label: "محصولات طبیعی" },
  { id: "30", label: "هدیه" },
  { id: "9", label: "سایر" },
];

const response = z.object({
  data: z.object({
    addresses: z.array(
      z.object({
        id: z.union([z.number(), z.string()]),
        label: z.string().nullish(),
        address: z.string().nullish(),
        addressExtra: z.string().nullish(),
      }),
    ),
  }),
});

export function historyAddresses(raw: unknown) {
  return response.parse(raw).data.addresses.flatMap((row) => {
    const label = row.label?.trim() || row.address?.trim() || row.addressExtra?.trim();
    return label ? [{ id: String(row.id), label }] : [];
  });
}
