export type WarehouseSortMode = "name" | "brand" | "stock_desc" | "stock_asc" | "value_desc" |
  "missing" | "incoming_desc" | "incoming_asc" | "shopify_connected_desc";

type WarehouseRow = {
  variant_id: string;
  model_id?: string | null;
  brand_code?: string | null;
  brand_name?: string | null;
  title_ro?: string | null;
  shopify_title?: string | null;
  color_name?: string | null;
  color_code?: string | null;
  size?: string | null;
  first_incoming_at?: string | null;
  last_incoming_at?: string | null;
  last_stock_movement_at?: string | null;
  total_qty?: number | string | null;
  buy_price?: number | string | null;
};

type OrderOptions<T> = {
  mode: WarehouseSortMode;
  productCode: (item: T) => string;
  colorLabel: (item: T) => string;
  connectionMs: (item: T) => number;
  needsAttention: (item: T) => boolean;
};

const collator = new Intl.Collator("hu", { numeric: true, sensitivity: "base" });
const key = (value?: string | null) => (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const amount = (value?: number | string | null) => Number(String(value ?? "").replace(",", ".")) || 0;
const time = (value?: string | null) => value ? Date.parse(value) || 0 : 0;

// The first qualifying variant determines the position of its entire product.
// Lower ranks come first. Missing dates follow known dates in both directions.
function rank<T extends WarehouseRow>(row: T, options: OrderOptions<T>): number {
  switch (options.mode) {
    case "incoming_asc":
      return time(row.first_incoming_at) || time(row.last_incoming_at) || time(row.last_stock_movement_at) || Infinity;
    case "incoming_desc":
      return -(time(row.last_incoming_at) || time(row.last_stock_movement_at)) || Infinity;
    case "shopify_connected_desc":
      return -options.connectionMs(row) || Infinity;
    case "stock_asc": return amount(row.total_qty);
    case "stock_desc": return -amount(row.total_qty);
    case "value_desc": return -amount(row.total_qty) * amount(row.buy_price);
    case "missing": return options.needsAttention(row) ? 0 : 1;
    default: return 0;
  }
}

// Filter first, order products once, then order their variants. A pairwise
// choice between two different comparison rules can create cyclic orderings.
export function orderWarehouseProducts<T extends WarehouseRow>(rows: readonly T[], options: OrderOptions<T>): T[] {
  type Group = { id: string; code: string; title: string; brand: string; rank: number; items: T[] };
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const code = key(options.productCode(row));
    const brand = key(row.brand_name) || key(row.brand_code);
    const brandKey = key(row.brand_code) || brand;
    const id = code ? JSON.stringify(["code", brandKey, code])
      : row.model_id ? JSON.stringify(["model", row.model_id])
      : JSON.stringify(["variant", row.variant_id]);
    const title = row.title_ro || row.shopify_title || "";
    const priority = rank(row, options);
    const group = groups.get(id);
    if (!group) {
      groups.set(id, { id, code, title, brand, rank: priority, items: [row] });
      continue;
    }
    group.rank = Math.min(group.rank, priority);
    // Older invoices can use another title for a size of the same article.
    if (title && (!group.title || collator.compare(title, group.title) < 0)) group.title = title;
    if (collator.compare(brand, group.brand) < 0) group.brand = brand;
    group.items.push(row);
  }

  const ordered = Array.from(groups.values()).sort((a, b) =>
    (a.rank === b.rank ? 0 : a.rank - b.rank) ||
    (options.mode === "brand" ? collator.compare(a.brand, b.brand) : 0) ||
    collator.compare(a.title, b.title) || collator.compare(a.code, b.code) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );

  const result: T[] = [];
  for (const { items } of ordered) {
    // AllIn color lookups can scan the brand's color table. Only resolve
    // potentially different colors, once per distinct source within the product.
    const colors = new Map<string, string>();
    const colorOf = (row: T) => {
      const raw = JSON.stringify([row.color_code, row.color_name]);
      let label = colors.get(raw);
      if (label === undefined) {
        label = key(options.colorLabel(row));
        if (!label || label === "-") label = key(row.color_code) || key(row.color_name);
        colors.set(raw, label);
      }
      return label;
    };
    const mixed = items.some(row => row.color_code !== items[0].color_code || row.color_name !== items[0].color_name);
    items.sort((a, b) =>
      (mixed ? collator.compare(colorOf(a), colorOf(b)) : 0) ||
      compareWarehouseSizeLabels(a.size, b.size) ||
      (a.variant_id < b.variant_id ? -1 : a.variant_id > b.variant_id ? 1 : 0)
    );
    for (const row of items) result.push(row);
  }
  return result;
}

const WAREHOUSE_ALPHA_SIZE_ORDER = [
  "XXXS", "3XS", "XXS", "2XS", "XS", "XS/S", "S", "S/M", "M", "M/L", "L", "L/XL",
  "XL", "XL/XXL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL", "ST", "MT", "LT", "XLT",
];
const WAREHOUSE_ALPHA_SIZE_RANK = new Map(WAREHOUSE_ALPHA_SIZE_ORDER.map((value, index) => [value, index]));
const WAREHOUSE_ONE_SIZE_KEYS = new Set(["OSFM", "OSFA", "OSFW", "ONE SIZE", "ONESIZE", "ONE-SIZE", "OS", "UNI", "UNIVERSAL", "TU"]);

function warehouseSizeSortDescriptor(value: unknown) {
  const display = String(value ?? "").trim().replace(/,/g, ".");
  const upper = display.toUpperCase().replace(/\s+/g, " ").trim();
  const compact = upper.replace(/\s+/g, "");

  const alphaRank = WAREHOUSE_ALPHA_SIZE_RANK.get(compact);
  if (alphaRank !== undefined) return { group: 0, primary: alphaRank, secondary: 0, display };

  // Kombinált ruhaméretek, pl. S/40, M/42, XL/46 maradjanak a betűméretek mellett.
  const alphaNumeric = compact.match(/^([A-Z0-9]+)\/(\d+(?:\.\d+)?)$/);
  if (alphaNumeric) {
    const rank = WAREHOUSE_ALPHA_SIZE_RANK.get(alphaNumeric[1]);
    if (rank !== undefined) return { group: 0, primary: rank, secondary: Number(alphaNumeric[2]) || 0, display };
  }

  if (WAREHOUSE_ONE_SIZE_KEYS.has(upper) || WAREHOUSE_ONE_SIZE_KEYS.has(compact)) {
    return { group: 1, primary: 0, secondary: 0, display };
  }

  // EU 36.5 ugyanúgy a numerikus sorba kerüljön, mint a 36.5.
  const numericSource = upper.replace(/^EU\s*/, "");
  const simpleNumber = numericSource.match(/^(\d+(?:\.\d+)?)$/);
  if (simpleNumber) return { group: 2, primary: Number(simpleNumber[1]), secondary: 0, display };

  // Emberi törtek: 28 1/2, 31 1/3, 36 2/3.
  const mixedFraction = numericSource.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixedFraction) {
    const denominator = Number(mixedFraction[3]) || 1;
    const numeric = Number(mixedFraction[1]) + Number(mixedFraction[2]) / denominator;
    return { group: 2, primary: numeric, secondary: 0.1, display };
  }

  // Tartományok / páros méretek: 32-34, 38/40, 122/128.
  const range = numericSource.match(/^(\d+(?:\.\d+)?)\s*[-/]\s*(\d+(?:\.\d+)?)$/);
  if (range) return { group: 3, primary: Number(range[1]), secondary: Number(range[2]), display };

  // Ha valami számmal indul, legalább a kezdő szám szerint kerüljön a helyére,
  // de a 4XL ide már nem jut el, mert fent a ruhaméretek között kezeljük.
  const numericPrefix = numericSource.match(/^(\d+(?:\.\d+)?)/);
  if (numericPrefix) return { group: 4, primary: Number(numericPrefix[1]), secondary: 0, display };

  return { group: 5, primary: 0, secondary: 0, display };
}

export function compareWarehouseSizeLabels(leftValue: unknown, rightValue: unknown) {
  const left = warehouseSizeSortDescriptor(leftValue);
  const right = warehouseSizeSortDescriptor(rightValue);
  if (left.group !== right.group) return left.group - right.group;
  if (left.primary !== right.primary) return left.primary - right.primary;
  if (left.secondary !== right.secondary) return left.secondary - right.secondary;
  return collator.compare(left.display, right.display);
}
