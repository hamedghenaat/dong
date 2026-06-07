/**
 * Build a stable grouping key. Lines merge only when every identity-relevant
 * input matches: product id, title, selected toppings, special/deal state and
 * unit-pricing inputs (per the spec). Toppings are sorted so ordering never
 * affects the key.
 */

export interface GroupingKeyParts {
  productId: number | string;
  title?: string;
  toppings?: ReadonlyArray<{ id: number | string; count: number }>;
  isSpecial?: boolean;
  dealProjectCode?: string | null;
  unitPrice: number;
}

export function makeGroupingKey(parts: GroupingKeyParts): string {
  const toppings = [...(parts.toppings ?? [])]
    .map((t) => `${t.id}x${t.count}`)
    .sort()
    .join(",");
  return [
    parts.productId,
    parts.title ?? "",
    toppings,
    parts.isSpecial ? "special" : "",
    parts.dealProjectCode ?? "",
    parts.unitPrice,
  ].join("|");
}
