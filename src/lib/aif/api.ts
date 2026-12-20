export type AifSupplier = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
};

export type AifBrand = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
};

export type AifCategory = {
  id: string;
  code: string;
  parent_id?: string | null;
  parentId?: string | null;
  name_ro: string;
  name_hu?: string | null;
  aliases?: string[] | null;
  sort_order?: number;
  is_active: boolean;
};


export type AifLocation = {
  id: string;
  code: string;
  name: string;
  location_type: string;
  is_active: boolean;
};

export type AifLocationType = {
  id: string;
  code: string;
  name: string;
  sort_order?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifCurrency = {
  code: string;
  name: string;
  symbol?: string | null;
  sort_order?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifColorType = {
  id: string;
  code: string;
  name_ro: string;
  name_hu?: string | null;
  name_en?: string | null;
  name_de?: string | null;
  aliases?: string[] | null;
  hex?: string | null;
  sort_order?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifBrandColorCode = {
  id: string;
  brand_id: string;
  brand_code?: string | null;
  brand_name?: string | null;
  color_code: string;
  color_type_id: string;
  color_type_code?: string | null;
  color_name_ro?: string | null;
  color_name_hu?: string | null;
  color_name_en?: string | null;
  color_name_de?: string | null;
  color_hex?: string | null;
  notes?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifGenderType = {
  code: string;
  name: string;
  aliases?: string[] | null;
  sort_order?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifMaterialType = {
  id: string;
  code: string;
  name_ro: string;
  name_hu?: string | null;
  name_en?: string | null;
  name_de?: string | null;
  aliases?: string[] | null;
  sort_order?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifSizeType = {
  id: string;
  code: string;
  name: string;
  name_hu?: string | null;
  aliases?: string[] | null;
  sort_order?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifBrandSizeCode = {
  id: string;
  brand_id: string;
  brand_code?: string | null;
  brand_name?: string | null;
  size_code: string;
  size_type_id: string;
  size_type_code?: string | null;
  size_name?: string | null;
  notes?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AifReceptionInput = {
  invoiceNumber?: string;
  avizNumber?: string | null;
  aviz_number?: string | null;
  uitCode?: string | null;
  uit_code?: string | null;
  invoiceDate?: string;
  receptionDate?: string;
  currencyCode?: string;
  exchangeRateToRon?: number | string;
  tvaMode?: "without_tva" | "with_tva" | "no_tva" | string;
  tvaRate?: number | string;
  salesTvaRate?: number | string;
  saleTvaRate?: number | string;
  salesPriceIncludesTva?: boolean;
  sellPriceIncludesTva?: boolean;
  sellPriceCurrencyMode?: "invoice" | "ron" | string;
  sellPriceCurrency?: string;
  sellPriceIsRon?: boolean;
  shippingCost?: number | string;
  goodsValue?: number | string;
  invoiceNet?: number | string;
  invoiceVat?: number | string;
  invoiceGross?: number | string;
  lineCount?: number;
  totalQty?: number;
  note?: string;
  purchaseOrderId?: string | null;
  purchase_order_id?: string | null;
};

export type AifSalesTvaSettings = {
  key?: string;
  salesTvaRate: number | string;
  salesPriceIncludesTva: boolean;
  sellPriceIncludesTva?: boolean;
  sellPriceCurrency?: string;
  sellPriceIsRon?: boolean;
  updatedAt?: string | null;
  updated_at?: string | null;
  updatedBy?: string | null;
  updated_by?: string | null;
};

export type AifReceptionSummary = {
  id: string;
  created_at: string;
  updated_at?: string;
  status: string;
  supplier_id?: string | null;
  supplier_name?: string | null;
  target_location_id?: string | null;
  location_name?: string | null;
  purchase_order_id?: string | null;
  purchase_order_number?: string | null;
  invoice_number?: string | null;
  aviz_number?: string | null;
  aviz_series?: string | null;
  aviz_sequence_number?: number | string | null;
  aviz_sequence_year?: number | string | null;
  uit_code?: string | null;
  uitCode?: string | null;
  invoice_date?: string | null;
  reception_date?: string | null;
  payment_status?: "paid" | "partial" | "unpaid" | null;
  paid_on?: string | null;
  /** Összesen kifizetve a beszállítói számla eredeti pénznemében. */
  paid_amount?: number | string | null;
  payment_updated_at?: string | null;
  payment_updated_by?: string | null;
  currency_code: string;
  exchange_rate_to_ron: string | number;
  tva_mode: string;
  tva_rate?: string | number | null;
  goods_value?: string | number | null;
  invoice_net?: string | number | null;
  invoice_vat?: string | number | null;
  invoice_gross?: string | number | null;
  /** A receptió terméksorainak bruttó eladási értéke RON-ban (eladási ár × db). */
  sales_total_ron?: string | number | null;
  salesTotalRon?: string | number | null;
  shipping_cost?: string | number | null;
  raw_meta?: Record<string, unknown> | null;
  total_qty?: number | null;
  line_count?: number | null;
  import_batches?: number | null;
  import_rows?: number | null;
  committed_rows?: number | null;
  remaining_rows?: number | null;
  error_rows?: number | null;
  ignored_rows?: number | null;
  committed_batches?: number | null;
  pending_rows?: number | null;
  has_stock_movements?: boolean | null;
  can_delete?: boolean | null;
};


export type AifReceptionDetailRow = {
  id: string;
  batch_id?: string;
  row_no: number;
  status: string;
  error_messages?: string[] | null;
  qty?: number | null;
  buy_price?: string | number | null;
  buy_price_ron?: string | number | null;
  sell_price?: string | number | null;
  sell_price_ron?: string | number | null;
  sn_cod?: string | null;
  snCod?: string | null;
  purchase_order_id?: string | null;
  purchase_order_line_id?: string | null;
  supplier_product_code?: string | null;
  supplier_variant_code?: string | null;
  supplier_color_code?: string | null;
  supplier_size?: string | null;
  normalized?: Record<string, unknown> | null;
  raw?: Record<string, unknown> | null;
};

export type AifReceptionDetailBatch = AifImportBatchSummary & {
  rows?: AifReceptionDetailRow[];
};

export type AifReceptionDetail = {
  item: AifReceptionSummary;
  batches: AifReceptionDetailBatch[];
  rows: AifReceptionDetailRow[];
};

export type AifImportProfile = {
  id: string;
  supplier_id: string;
  supplier_code: string;
  name: string;
  source_format: string;
  version: number;
  is_active: boolean;
};

export type AifMeta = {
  suppliers: AifSupplier[];
  brands: AifBrand[];
  categories: AifCategory[];
  genderTypes?: AifGenderType[];
  locations: AifLocation[];
  locationTypes?: AifLocationType[];
  currencies?: AifCurrency[];
  colorTypes?: AifColorType[];
  brandColorCodes?: AifBrandColorCode[];
  sizeTypes?: AifSizeType[];
  brandSizeCodes?: AifBrandSizeCode[];
  materialTypes?: AifMaterialType[];
  profiles: AifImportProfile[];
};

export type AifImportBatchSummary = {
  id: string;
  created_at: string;
  updated_at?: string;
  status: string;
  row_count: number;
  error_count: number;
  source_file_name?: string | null;
  note?: string | null;
  committed_at?: string | null;
  supplier_code: string;
  supplier_name: string;
  location_code?: string | null;
  location_name?: string | null;
  profile_name?: string | null;
  profile_version?: number | null;
  reception_id?: string | null;
  invoice_number?: string | null;
  currency_code?: string | null;
  exchange_rate_to_ron?: string | number | null;
  invoice_gross?: string | number | null;
};

export type AifParsedRow = {
  rowNo?: number;
  raw?: Record<string, unknown>;
  normalized: Record<string, unknown>;
};

export type AifInventoryItem = {
  variant_id: string;
  internal_sku: string;
  barcode?: string | null;
  sn_cod?: string | null;
  snCod?: string | null;
  brand_name?: string | null;
  supplier_names?: string | null;
  supplier_codes?: string | null;
  supplier_source_codes?: string | null;
  supplier_ids?: string | null;
  model_id: string;
  model_code?: string | null;
  title_ro: string;
  gender?: string | null;
  category_code?: string | null;
  category_name_ro?: string | null;
  subcategory_code?: string | null;
  subcategory_name_ro?: string | null;
  subcategory_name_hu?: string | null;
  product_type?: string | null;
  material?: string | null;
  image_url?: string | null;
  images?: string[] | Array<{ url?: string; src?: string }> | null;
  color_code?: string | null;
  color_name?: string | null;
  size: string;
  buy_price?: string | number | null;
  sell_price?: string | number | null;
  variant_status: string;
  model_status?: string | null;
  total_qty: number;
  total_reserved_qty: number;
  available_qty: number;
  first_incoming_at?: string | null;
  last_incoming_at?: string | null;
  last_stock_movement_at?: string | null;
  last_import_batch_id?: string | null;
  last_reception_id?: string | null;
  last_invoice_number?: string | null;
  last_invoice_date?: string | null;
  last_reception_date?: string | null;
  last_source_file_name?: string | null;
  invoice_numbers?: string[] | string | null;
  invoice_history?: Array<{
    invoiceNumber?: string | null;
    invoiceDate?: string | null;
    receptionDate?: string | null;
    importedAt?: string | null;
    batchId?: string | null;
    receptionId?: string | null;
    sourceFileName?: string | null;
    supplierId?: string | null;
    supplierCode?: string | null;
    supplierName?: string | null;
    locationId?: string | null;
    locationName?: string | null;
    currencyCode?: string | null;
    invoiceGross?: string | number | null;
    receptionStatus?: string | null;
  }> | string | null;
  shopify_mapped?: boolean | null;
  shopify_sync_status?: string | null;
  shopify_outbox_status?: string | null;
  shopify_product_id?: string | null;
  shopify_variant_id?: string | null;
  shopify_inventory_item_id?: string | null;
  shopify_product_title?: string | null;
  shopify_variant_title?: string | null;
  shopify_product_status?: string | null;
  shopify_mapped_at?: string | null;
  shopify_mapping_updated_at?: string | null;
  shopify_connected_at?: string | null;
  shopify_last_synced_at?: string | null;
  shopify_last_error?: string | null;
  shopify_outbox_error?: string | null;
  shopify_export_id?: string | null;
  shopify_export_item_status?: string | null;
  shopify_export_status?: string | null;
  shopify_exported_at?: string | null;
  shopify_export_reconciled_at?: string | null;
  shopify_export_errors?: string[] | null;
  shopify_export_warnings?: string[] | null;
  shopify_export_pending?: boolean | null;
};

export type AifSelectedWorkAction = "label" | "order" | "move" | "shopify";

export type AifSelectedWorkItem = AifInventoryItem & {
  selected_variant_id?: string | null;
  action?: AifSelectedWorkAction | null;
  selected_action?: AifSelectedWorkAction | null;
  sort_order?: number | string | null;
  selected_at?: string | null;
  selected_updated_at?: string | null;
};

export type AifSelectedWorkPayloadItem = {
  variantId: string;
  action?: AifSelectedWorkAction | null;
};

export type AifSelectedWorklistResponse = {
  ok?: true;
  count?: number;
  owner?: string;
  items?: AifSelectedWorkItem[];
  variantIds?: string[];
  selectedVariantIds?: string[];
  actions?: Record<string, AifSelectedWorkAction>;
  updatedAt?: string | null;
  added?: number;
  updated?: number;
  removed?: number;
  saved?: number;
};

export type AifStockItem = {
  location_id?: string;
  location_code: string;
  location_name: string;
  variant_id: string;
  internal_sku?: string | null;
  barcode?: string | null;
  sn_cod?: string | null;
  snCod?: string | null;
  variant_status?: string | null;
  status?: string | null;
  model_status?: string | null;
  display_barcode?: string | null;
  size: string;
  color_code?: string | null;
  color_name?: string | null;
  color_hex?: string | null;
  image_url?: string | null;
  images?: unknown;
  buy_price?: string | number | null;
  sell_price?: string | number | null;
  model_id?: string | null;
  model_code?: string | null;
  title_ro: string;
  shopify_title?: string | null;
  brand_name?: string | null;
  brand_code?: string | null;
  category_name_ro?: string | null;
  category_code?: string | null;
  subcategory_code?: string | null;
  subcategory_name_ro?: string | null;
  subcategory_name_hu?: string | null;
  product_type?: string | null;
  material?: string | null;
  qty: number;
  reserved_qty: number;
  available_qty: number;
  updated_at?: string;
};

export type AifInventoryCountStatus = "draft" | "counting" | "review" | "committed" | "cancelled";

export type AifInventoryCountSummary = {
  id: string;
  code: string;
  title: string;
  location_id: string;
  location_code?: string | null;
  location_name?: string | null;
  location_type?: string | null;
  status: AifInventoryCountStatus;
  started_at?: string | null;
  counted_at?: string | null;
  committed_at?: string | null;
  actor?: string | null;
  note?: string | null;
  raw?: unknown;
  created_at?: string | null;
  updated_at?: string | null;
  line_count?: number | string | null;
  counted_lines?: number | string | null;
  expected_qty?: number | string | null;
  counted_qty?: number | string | null;
  diff_qty?: number | string | null;
  missing_qty?: number | string | null;
  extra_qty?: number | string | null;
  missing_sell_value?: number | string | null;
  extra_sell_value?: number | string | null;
  diff_sell_value?: number | string | null;
  missing_buy_value?: number | string | null;
  extra_buy_value?: number | string | null;
  diff_buy_value?: number | string | null;
};

export type AifInventoryCountLine = {
  id: string;
  count_id: string;
  variant_id: string;
  expected_qty: number | string;
  expected_reserved_qty?: number | string | null;
  counted_qty?: number | string | null;
  diff_qty?: number | string | null;
  missing_qty?: number | string | null;
  extra_qty?: number | string | null;
  buy_price?: number | string | null;
  sell_price?: number | string | null;
  diff_buy_value?: number | string | null;
  diff_sell_value?: number | string | null;
  note?: string | null;
  raw?: unknown;
  location_id?: string | null;
  location_code?: string | null;
  location_name?: string | null;
  internal_sku?: string | null;
  barcode?: string | null;
  sn_cod?: string | null;
  snCod?: string | null;
  display_barcode?: string | null;
  size?: string | null;
  color_code?: string | null;
  color_name?: string | null;
  color_hex?: string | null;
  image_url?: string | null;
  images?: unknown;
  model_id?: string | null;
  model_code?: string | null;
  title_ro: string;
  shopify_title?: string | null;
  brand_name?: string | null;
  brand_code?: string | null;
  category_name_ro?: string | null;
  category_code?: string | null;
  current_qty?: number | string | null;
  current_reserved_qty?: number | string | null;
  current_available_qty?: number | string | null;
};

export type AifInventoryCountDetail = {
  item: AifInventoryCountSummary;
  lines: AifInventoryCountLine[];
  totals?: AifInventoryCountSummary;
};

export type AifStockMovementDirection = "all" | "in" | "out" | "adjust";

export type AifStockMovementItem = {
  id: string;
  created_at: string;
  movement_type?: string | null;
  source_type?: string | null;
  source_id?: string | null;
  qty_delta: number | string;
  qty_before?: number | string | null;
  qty_after?: number | string | null;
  actor?: string | null;
  raw?: unknown;
  direction: "in" | "out" | "adjust";
  location_id?: string | null;
  location_code?: string | null;
  location_name?: string | null;
  variant_id: string;
  internal_sku?: string | null;
  barcode?: string | null;
  sn_cod?: string | null;
  snCod?: string | null;
  display_barcode?: string | null;
  size?: string | null;
  color_code?: string | null;
  color_name?: string | null;
  color_hex?: string | null;
  image_url?: string | null;
  images?: unknown;
  model_id?: string | null;
  model_code?: string | null;
  title_ro: string;
  shopify_title?: string | null;
  brand_name?: string | null;
  brand_code?: string | null;
  category_name_ro?: string | null;
  category_code?: string | null;
  subcategory_code?: string | null;
  subcategory_name_ro?: string | null;
  subcategory_name_hu?: string | null;
};

export type AifStockMovementTotals = {
  movement_count: number;
  distinct_variants: number;
  incoming_qty: number | string;
  outgoing_qty: number | string;
  net_qty: number | string;
};


export type AifBarcodeConflict = {
  variantId?: string | null;
  barcode?: string | null;
  internalSku?: string | null;
  title?: string | null;
  modelCode?: string | null;
  brand?: string | null;
  color?: string | null;
  size?: string | null;
};

export type AifVariantBarcodeAssignmentResponse = {
  ok: true;
  unchanged?: boolean;
  variantId: string;
  barcode: string;
  previousBarcode?: string | null;
  updatedAt?: string | null;
  item?: {
    id?: string | null;
    title?: string | null;
    brand?: string | null;
    color?: string | null;
    size?: string | null;
  } | null;
};

export type AifVariantHistoryEventType = "incoming" | "outgoing" | "transfer" | "inventory" | "adjustment" | "price" | "price_change" | string;

export type AifVariantHistoryEvent = {
  id: string;
  created_at: string;
  event_type: AifVariantHistoryEventType;
  direction: "in" | "out" | "adjust";
  movement_type?: string | null;
  source_type?: string | null;
  source_id?: string | null;
  qty_delta: number | string;
  qty_before?: number | string | null;
  qty_after?: number | string | null;
  actor?: string | null;
  raw?: Record<string, unknown> | null;
  location_id?: string | null;
  location_code?: string | null;
  location_name?: string | null;
  from_location_id?: string | null;
  from_location_code?: string | null;
  from_location_name?: string | null;
  to_location_id?: string | null;
  to_location_code?: string | null;
  to_location_name?: string | null;
  import_row_id?: string | null;
  import_row_no?: number | string | null;
  import_qty?: number | string | null;
  buy_price?: number | string | null;
  buy_price_ron?: number | string | null;
  sell_price?: number | string | null;
  sell_price_ron?: number | string | null;
  effective_buy_price?: number | string | null;
  effective_sell_price?: number | string | null;
  import_batch_id?: string | null;
  source_file_name?: string | null;
  invoice_number?: string | null;
  invoice_date?: string | null;
  reception_date?: string | null;
  currency_code?: string | null;
  supplier_id?: string | null;
  supplier_name?: string | null;
  reception_id?: string | null;
  sales_tva_rate?: number | string | null;
  sell_price_includes_tva?: boolean | null;
  old_buy_price?: number | string | null;
  new_buy_price?: number | string | null;
  old_sell_price?: number | string | null;
  new_sell_price?: number | string | null;
  old_compare_at_price?: number | string | null;
  new_compare_at_price?: number | string | null;
  price_change_fields?: string[] | null;
  local_only?: boolean | null;
};

export type AifVariantHistorySummary = {
  currentQty: number;
  reservedQty: number;
  availableQty: number;
  stockLocationCount: number;
  totalIncomingQty: number;
  totalOutgoingQty: number;
  totalTransferredQty: number;
  netMovementQty: number;
  movementCount: number;
  totalPurchasedQty: number;
  avgBuyPrice?: number | string | null;
  lastBuyPrice?: number | string | null;
  lastSellPrice?: number | string | null;
  lastIncomingAt?: string | null;
  marginWithoutTva?: number | string | null;
};

export type AifVariantHistoryResponse = {
  item: AifInventoryItem & Record<string, unknown>;
  stock: AifStockItem[];
  summary: AifVariantHistorySummary;
  events: AifVariantHistoryEvent[];
};

export type AifPriceChangeDocumentSummary = {
  id: string;
  document_number: string;
  series?: string | null;
  sequence_number?: number | string | null;
  sequence_year?: number | string | null;
  document_date: string;
  source_type?: string | null;
  source_id?: string | null;
  reception_id?: string | null;
  import_batch_id?: string | null;
  invoice_number?: string | null;
  supplier_id?: string | null;
  supplier_name?: string | null;
  location_id?: string | null;
  location_name?: string | null;
  actor?: string | null;
  status?: string | null;
  note?: string | null;
  tva_rate?: number | string | null;
  line_count?: number | string | null;
  total_qty?: number | string | null;
  old_total?: number | string | null;
  new_total?: number | string | null;
  difference_total?: number | string | null;
  difference_tva?: number | string | null;
  raw?: Record<string, unknown> | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type AifPriceChangeDocumentLine = {
  id: string;
  document_id: string;
  source_import_row_id?: string | null;
  variant_id: string;
  product_title?: string | null;
  product_code?: string | null;
  barcode?: string | null;
  brand_name?: string | null;
  color_name?: string | null;
  size?: string | null;
  image_url?: string | null;
  um?: string | null;
  affected_qty: number | string;
  old_sell_price: number | string;
  new_sell_price: number | string;
  old_value: number | string;
  new_value: number | string;
  difference_value: number | string;
  tva_rate?: number | string | null;
  old_tva?: number | string | null;
  new_tva?: number | string | null;
  difference_tva?: number | string | null;
  location_breakdown?: Array<{
    locationId?: string | null;
    locationCode?: string | null;
    locationName?: string | null;
    qty?: number | string | null;
  }> | null;
  raw?: Record<string, unknown> | null;
  created_at?: string | null;
};

export type AifPriceChangeDocumentDetail = {
  ok: true;
  item: AifPriceChangeDocumentSummary;
  lines: AifPriceChangeDocumentLine[];
};

const AIF_BASE = "/api/aif";

function inferAifShopLocationFromBrowser() {
  if (typeof window === "undefined") return "";
  const hash = String(window.location.hash || "").toLowerCase();
  if (hash.includes("targu") || hash.includes("kezdi")) return "magazin_targu_secuiesc";
  if (hash.includes("ciuc")) return "main_warehouse";
  return "";
}

function aifShopCustomerLocation(explicit?: string | null) {
  return String(explicit || "").trim() || inferAifShopLocationFromBrowser();
}

async function fetchAifJSON<T>(path: string, init?: RequestInit): Promise<T> {
  const requestHeaders = new Headers(init?.headers || {});
  if (!requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  const res = await fetch(`${AIF_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: requestHeaders,
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || `${res.status} ${res.statusText}`;
    const error = new Error(String(msg));
    (error as Error & { status?: number; statusCode?: number; code?: string }).status = res.status;
    (error as Error & { status?: number; statusCode?: number; code?: string }).statusCode = res.status;
    if (data && typeof data === "object" && data.code) {
      (error as Error & { status?: number; statusCode?: number; code?: string }).code = String(data.code);
    }
    if (data && typeof data === "object") {
      (error as Error & { conflict?: AifBarcodeConflict | null; payload?: unknown }).conflict =
        (data.conflict && typeof data.conflict === "object" ? data.conflict : null) as AifBarcodeConflict | null;
      (error as Error & { conflict?: AifBarcodeConflict | null; payload?: unknown }).payload = data;
    }
    throw error;
  }

  return data as T;
}

export function apiAifHealth() {
  return fetchAifJSON<{ ok: boolean; suppliers: number }>("/health");
}

export function apiAifGetSalesTvaSettings() {
  return fetchAifJSON<{ ok: true; item: AifSalesTvaSettings; settings?: AifSalesTvaSettings }>("/settings/sales-tva");
}

export function apiAifSaveSalesTvaSettings(settings: Partial<AifSalesTvaSettings>) {
  return fetchAifJSON<{ ok: true; item: AifSalesTvaSettings; settings?: AifSalesTvaSettings }>("/settings/sales-tva", {
    method: "PATCH",
    body: JSON.stringify({ settings }),
  });
}

export function apiAifGetIncomingSalesTvaSettings() {
  return fetchAifJSON<{ ok: true; item: AifSalesTvaSettings; settings?: AifSalesTvaSettings }>("/settings/incoming-sales-tva");
}

export function apiAifSaveIncomingSalesTvaSettings(settings: Partial<AifSalesTvaSettings>) {
  return fetchAifJSON<{ ok: true; item: AifSalesTvaSettings; settings?: AifSalesTvaSettings }>("/settings/incoming-sales-tva", {
    method: "PUT",
    body: JSON.stringify({ settings }),
  });
}

export function apiAifGetIncomingSalesSettings() {
  return apiAifGetIncomingSalesTvaSettings();
}

export function apiAifSaveIncomingSalesSettings(settings: Partial<AifSalesTvaSettings>) {
  return apiAifSaveIncomingSalesTvaSettings(settings);
}

export function apiAifMeta() {
  return fetchAifJSON<AifMeta>("/meta");
}

export function apiAifListImportBatches(limit = 50) {
  return fetchAifJSON<{ items: AifImportBatchSummary[] }>(`/import-batches?limit=${encodeURIComponent(String(limit))}`);
}

export function apiAifCreateImportBatch(input: {
  supplierId?: string;
  supplierCode?: string;
  targetLocationId?: string;
  locationCode?: string;
  sourceFileName?: string;
  sourceFormat?: string;
  note?: string;
  reception?: AifReceptionInput;
}) {
  return fetchAifJSON<{ id: string }>("/import-batches", {
    method: "POST",
    body: JSON.stringify(input),
  });
}


export function apiAifCreateFullImportBatch(input: {
  supplierId?: string;
  supplierCode?: string;
  targetLocationId?: string;
  locationCode?: string;
  sourceFileName?: string;
  sourceFormat?: string;
  note?: string;
  purchaseOrderId?: string | null;
  purchase_order_id?: string | null;
  reception?: AifReceptionInput;
  rows: AifParsedRow[];
}) {
  return fetchAifJSON<{ ok: true; id: string; receptionId: string; rowCount: number; errorCount: number }>(
    "/import-batches/full",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export function apiAifReplaceImportRows(batchId: string, rows: AifParsedRow[]) {
  return fetchAifJSON<{ ok: true; rowCount: number; errorCount: number; addedRows?: number }>(
    `/import-batches/${encodeURIComponent(batchId)}/rows`,
    {
      method: "POST",
      body: JSON.stringify({ rows }),
    }
  );
}

export function apiAifAppendImportRows(batchId: string, rows: AifParsedRow[]) {
  return fetchAifJSON<{ ok: true; rowCount: number; errorCount: number; addedRows?: number }>(
    `/import-batches/${encodeURIComponent(batchId)}/rows`,
    {
      method: "POST",
      body: JSON.stringify({ rows, append: true }),
    }
  );
}

export function apiAifGetImportBatch(batchId: string) {
  return fetchAifJSON<{ batch: AifImportBatchSummary; rows: any[] }>(`/import-batches/${encodeURIComponent(batchId)}`);
}

export type AifCommitImportBatchResult = {
  ok: boolean;
  committed: number;
  already?: boolean;
  totalRows?: number;
  committedRows?: number;
  remainingRows?: number;
  errorRows?: number;
  failedCount?: number;
  warning?: string | null;
  committedRowResults?: Array<{ id?: string; rowNo?: number | string | null; variantId?: string; qty?: number }>;
  variantIds?: string[];
  committedTotalQty?: number;
  failedRows?: Array<{ id?: string; rowNo?: number | string | null; error?: string; code?: string | null; detail?: string | null; constraint?: string | null }>;
};

// V17: rövid, tranzakciónként legfeljebb négy soros bevételezés.
// Az állapotlekérés csak olvas; a POST egyetlen biztonságos részletet véglegesít.
export type AifImportCommitProgress = {
  ok?: boolean;
  batchId: string;
  receptionId?: string | null;
  batchStatus: string;
  declaredRows: number;
  totalRows: number;
  committedRows: number;
  processableRows: number;
  errorRows: number;
  ignoredRows: number;
  remainingRows: number;
  expectedQty: number;
  committedQty: number;
  movementCount: number;
  movementQty: number;
  processing: boolean;
  completed: boolean;
  needsReview: boolean;
};

export type AifCommitImportBatchStepResult = Partial<AifCommitImportBatchResult> & {
  ok: boolean;
  busy?: boolean;
  processing?: boolean;
  already?: boolean;
  noPending?: boolean;
  selectedRows?: number;
  progress?: AifImportCommitProgress | null;
};

export function apiAifGetImportCommitProgress(batchId: string) {
  return fetchAifJSON<AifImportCommitProgress>(
    `/import-batches/${encodeURIComponent(batchId)}/commit-progress`,
    { cache: "no-store" },
  );
}

export function apiAifCommitImportBatchStep(
  batchId: string,
  options?: { priceChoices?: Record<string, AifIncomingPriceChoice>; limit?: number },
) {
  return fetchAifJSON<AifCommitImportBatchStepResult>(
    `/import-batches/${encodeURIComponent(batchId)}/commit-step`,
    {
      method: "POST",
      body: JSON.stringify({
        priceChoices: options?.priceChoices || {},
        limit: options?.limit ?? 4,
      }),
    },
  );
}

export function apiAifCommitImportBatch(batchId: string, options?: { priceChoices?: Record<string, AifIncomingPriceChoice> }) {
  return fetchAifJSON<AifCommitImportBatchResult>(
    `/import-batches/${encodeURIComponent(batchId)}/commit`,
    {
      method: "POST",
      body: JSON.stringify({ priceChoices: options?.priceChoices || {} }),
    }
  );
}


export function apiAifDeleteImportBatchHistory(batchId: string) {
  return fetchAifJSON<{
    ok: true;
    mode: "history_deleted";
    deletedRows: number;
    committedRows: number;
    receptionId?: string | null;
  }>(
    `/import-batches/${encodeURIComponent(batchId)}/history`,
    {
      method: "DELETE",
    }
  );
}


export type AifLegacyImportSummary = {
  rowCount: number;
  importRows?: number;
  excludedRows?: number;
  newRows: number;
  existingRows: number;
  reviewRows: number;
  conflictRows: number;
  zeroStockRows: number;
  positiveStockRows: number;
  normalizedNegativeRows: number;
  missingBarcodeRows: number;
  missingBrandRows: number;
  missingSupplierRows?: number;
  missingSubcategoryRows?: number;
  missingColorRows?: number;
  missingGenderRows?: number;
  missingSizeRows: number;
  totalQty: number;
  purchaseValueRon: number;
  retailValueRon: number;
  processedRows?: number;
  doneRows?: number;
  errorRows?: number;
  stockChangedRows?: number;
  createdVariants?: number;
  matchedVariants?: number;
  canCommit: boolean;
};

export type AifLegacyImportCompactRow = {
  rowNo: number;
  sourceRow?: string | null;
  sourceStatus?: string | null;
  issues?: string | null;
  previewAction: "new" | "existing" | "conflict" | string;
  processStatus: "pending" | "done" | "error" | "skipped" | string;
  warningCount: number;
  rawQty: number;
  targetStockQty: number;
  existingStockQty?: number | null;
  existingReservedQty?: number | null;
  title?: string | null;
  originalTitle?: string | null;
  brandName?: string | null;
  modelCode?: string | null;
  productCode?: string | null;
  originalProductCode?: string | null;
  barcode?: string | null;
  snCod?: string | null;
  colorCode?: string | null;
  colorName?: string | null;
  size?: string | null;
  subcategoryName?: string | null;
  gender?: string | null;
  legacySupplier?: string | null;
  message?: string | null;
  processError?: string | null;
  variantId?: string | null;
};

export type AifLegacyImportItem = {
  id: string;
  sourceSystem: string;
  sourceDate?: string | null;
  targetLocationId: string;
  locationCode?: string | null;
  locationName?: string | null;
  sourceFileName?: string | null;
  payloadHash?: string | null;
  importMode?: "migration" | "correction" | string;
  status: "prepared" | "committing" | "committed" | "failed" | "cancelled" | string;
  rowCount: number;
  processedRows: number;
  totalQty: number;
  note?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  committedAt?: string | null;
};

export type AifLegacyImportDetailResponse = {
  ok: true;
  duplicate?: boolean;
  item: AifLegacyImportItem;
  summary: AifLegacyImportSummary;
  rows: AifLegacyImportCompactRow[];
};

export function apiAifStartLegacyImport(input: {
  sourceSystem?: string;
  sourceDate?: string | null;
  sourceFileName?: string | null;
  targetLocationId: string;
  note?: string | null;
  forceNew?: boolean;
  importMode?: "migration" | "correction";
  rows: Array<Record<string, unknown>>;
}) {
  return fetchAifJSON<AifLegacyImportDetailResponse>("/legacy-imports/start", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifListLegacyImports(limit = 20) {
  return fetchAifJSON<{
    ok: true;
    items: Array<{
      id: string;
      status: string;
      sourceSystem: string;
      sourceDate?: string | null;
      sourceFileName?: string | null;
      importMode?: "migration" | "correction" | string;
      targetLocationId: string;
      locationCode?: string | null;
      locationName?: string | null;
      rowCount: number;
      processedRows: number;
      totalQty: number;
      createdAt?: string | null;
      updatedAt?: string | null;
      committedAt?: string | null;
    }>;
  }>(`/legacy-imports?limit=${encodeURIComponent(String(limit))}`);
}

export function apiAifGetLegacyImport(id: string) {
  return fetchAifJSON<AifLegacyImportDetailResponse>(`/legacy-imports/${encodeURIComponent(id)}`);
}

export function apiAifDeleteLegacyImport(id: string) {
  return fetchAifJSON<{
    ok: true;
    mode: "deleted";
    id: string;
    deletedRows: number;
  }>(`/legacy-imports/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export type AifLegacyConflictResolutionResult = AifLegacyImportDetailResponse & {
  resolution: {
    requested: number;
    resolved: number;
    matchedExisting: number;
    separatedNew: number;
    reservedProtected: number;
    duplicateBarcodeCanonicalized: number;
    remaining: number;
  };
};

export function apiAifResolveLegacyImportConflicts(id: string) {
  return fetchAifJSON<AifLegacyConflictResolutionResult>(
    `/legacy-imports/${encodeURIComponent(id)}/resolve-conflicts`,
    { method: "POST", body: JSON.stringify({ mode: "safe" }) },
  );
}

export function apiAifSetLegacyImportRowsExcluded(
  id: string,
  input: { rowNos: number[]; excluded: boolean },
) {
  return fetchAifJSON<AifLegacyImportDetailResponse & {
    exclusion?: { changed: number; excluded: boolean; rowNos: number[] };
  }>(`/legacy-imports/${encodeURIComponent(id)}/rows/exclusion`, {
    method: "PATCH",
    body: JSON.stringify({
      rowNos: input.rowNos,
      excluded: input.excluded,
    }),
  });
}

export function apiAifCommitLegacyImportChunk(id: string, options?: { limit?: number; retryErrors?: boolean }) {
  return fetchAifJSON<{
    ok: true;
    id: string;
    status: string;
    done: boolean;
    rowCount: number;
    processedRows: number;
    progressPercent: number;
    firstError?: string | null;
    summary: AifLegacyImportSummary;
    changedRows?: AifLegacyImportCompactRow[];
  }>(`/legacy-imports/${encodeURIComponent(id)}/commit-chunk`, {
    method: "POST",
    body: JSON.stringify({
      limit: options?.limit || 200,
      retryErrors: options?.retryErrors === true,
    }),
  });
}

export function apiAifInventory(search = "", limit = 5000, options?: { snCod?: string }) {
  const q = new URLSearchParams();
  if (search.trim()) q.set("search", search.trim());
  if (options?.snCod?.trim()) q.set("snCod", options.snCod.trim());
  q.set("limit", String(limit));
  return fetchAifJSON<{ items: AifInventoryItem[] }>(`/inventory?${q.toString()}`, search.trim() || options?.snCod?.trim() ? { cache: "no-store" } : undefined);
}

export function apiAifSelectedWorklist() {
  return fetchAifJSON<AifSelectedWorklistResponse>("/selection");
}

export function apiAifSaveSelectedWorklist(items: AifSelectedWorkPayloadItem[]) {
  return fetchAifJSON<AifSelectedWorklistResponse>("/selection", {
    method: "PUT",
    body: JSON.stringify({ items, replace: true }),
  });
}

// Többgépes munkához atomikus műveletek. Ezek nem írják felül a teljes közös
// kijelölési listát, csak a megadott variánsokat módosítják.
export function apiAifAddSelectedWorklistItems(items: AifSelectedWorkPayloadItem[]) {
  return fetchAifJSON<AifSelectedWorklistResponse>("/selection/items", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export function apiAifUpdateSelectedWorklistActions(items: AifSelectedWorkPayloadItem[]) {
  return fetchAifJSON<AifSelectedWorklistResponse>("/selection/items", {
    method: "PATCH",
    body: JSON.stringify({ items }),
  });
}

export function apiAifRemoveSelectedWorklistItems(variantIds: string[]) {
  return fetchAifJSON<AifSelectedWorklistResponse>("/selection/items", {
    method: "DELETE",
    body: JSON.stringify({ variantIds }),
  });
}

export function apiAifClearSelectedWorklist() {
  return fetchAifJSON<AifSelectedWorklistResponse>("/selection", {
    method: "DELETE",
  });
}

export function apiAifStock(locationCodeOrId?: string, options?: { search?: string; snCod?: string }) {
  const q = new URLSearchParams();
  if (locationCodeOrId) q.set("location", locationCodeOrId);
  if (options?.search?.trim()) q.set("search", options.search.trim());
  if (options?.snCod?.trim()) q.set("snCod", options.snCod.trim());
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifStockItem[] }>(`/stock${suffix}`, options?.search?.trim() || options?.snCod?.trim() ? { cache: "no-store" } : undefined);
}

export function apiAifListInventoryCounts(options?: {
  location?: string;
  status?: AifInventoryCountStatus;
  limit?: number;
}) {
  const q = new URLSearchParams();
  if (options?.location) q.set("location", options.location);
  if (options?.status) q.set("status", options.status);
  if (options?.limit) q.set("limit", String(options.limit));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifInventoryCountSummary[] }>(`/inventory-counts${suffix}`);
}

export function apiAifCreateInventoryCount(input: {
  location: string;
  title?: string;
  note?: string;
  search?: string;
  includeZero?: boolean;
}) {
  return fetchAifJSON<AifInventoryCountDetail>("/inventory-counts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifGetInventoryCount(id: string) {
  return fetchAifJSON<AifInventoryCountDetail>(`/inventory-counts/${encodeURIComponent(id)}`);
}

export function apiAifSaveInventoryCountLines(
  id: string,
  lines: { lineId?: string; variantId?: string; countedQty?: number | string | null; note?: string | null }[]
) {
  return fetchAifJSON<AifInventoryCountDetail & { ok: true; saved: number }>(
    `/inventory-counts/${encodeURIComponent(id)}/lines`,
    {
      method: "PATCH",
      body: JSON.stringify({ lines }),
    }
  );
}

export function apiAifCommitInventoryCount(id: string) {
  return fetchAifJSON<AifInventoryCountDetail & { ok: true; changed: number; netDiff: number }>(
    `/inventory-counts/${encodeURIComponent(id)}/commit`,
    {
      method: "POST",
      body: JSON.stringify({}),
    }
  );
}

export function apiAifDeleteInventoryCount(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" }>(`/inventory-counts/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}



export type AifOpeningInventoryStatus = "draft" | "counting" | "review" | "applied" | "cancelled";
export type AifOpeningInventoryMode = "standard" | "recovery";

export type AifOpeningInventoryProduct = {
  variantId: string;
  title: string;
  internalSku?: string | null;
  modelCode?: string | null;
  productCode?: string | null;
  barcode?: string | null;
  snCod?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  colorCode?: string | null;
  colorName?: string | null;
  colorHex?: string | null;
  size?: string | null;
  imageUrl?: string | null;
};

export type AifOpeningInventorySession = {
  id: string;
  code: string;
  title: string;
  location_id?: string;
  location_code?: string | null;
  location_name?: string | null;
  location_type?: string | null;
  location?: { id: string; code?: string | null; name?: string | null };
  status: AifOpeningInventoryStatus;
  inventory_mode?: AifOpeningInventoryMode | null;
  inventoryMode?: AifOpeningInventoryMode | null;
  sales_trusted_from?: string | null;
  legacy_retail_value?: number | string | null;
  baseline_at?: string | null;
  started_at?: string | null;
  counting_closed_at?: string | null;
  applied_at?: string | null;
  cancelled_at?: string | null;
  started_by?: string | null;
  closed_by?: string | null;
  applied_by?: string | null;
  cancelled_by?: string | null;
  note?: string | null;
  raw?: Record<string, unknown> | null;
  created_at?: string | null;
  updated_at?: string | null;
  startedAt?: string | null;
  updatedAt?: string | null;
  editable?: boolean;
  line_count?: number | string | null;
  counted_lines?: number | string | null;
  counted_qty?: number | string | null;
};

export type AifOpeningInventoryLineStatus = "awaiting_known" | "uncounted" | "missing" | "untracked" | "ok";

export type AifOpeningInventoryAdminLine = {
  id: string;
  session_id: string;
  variant_id: string;
  status: AifOpeningInventoryLineStatus;
  system_qty_start: number | string;
  system_reserved_start: number | string;
  trusted_net_qty: number | string;
  trusted_in_qty: number | string;
  trusted_out_qty: number | string;
  known_min_qty: number | string;
  baseline_known_min_qty?: number | string | null;
  baseline_trusted_net_qty?: number | string | null;
  counted_qty?: number | string | null;
  physical_counted_qty?: number | string | null;
  live_net_qty?: number | string | null;
  live_in_qty?: number | string | null;
  live_out_qty?: number | string | null;
  movement_after_count_qty?: number | string | null;
  movement_after_count_count?: number | string | null;
  current_system_qty?: number | string | null;
  current_reserved_qty?: number | string | null;
  observation_at?: string | null;
  definite_missing_qty?: number | string | null;
  untracked_qty?: number | string | null;
  system_correction_qty?: number | string | null;
  buy_price?: number | string | null;
  sell_price?: number | string | null;
  first_scanned_at?: string | null;
  last_scanned_at?: string | null;
  last_scanned_by?: string | null;
  auto_zeroed?: boolean;
  note?: string | null;
  product: AifOpeningInventoryProduct;
};

export type AifOpeningInventorySummary = {
  line_count: number | string;
  counted_lines: number | string;
  counted_qty: number | string;
  system_qty_start: number | string;
  trusted_net_qty: number | string;
  trusted_in_qty: number | string;
  trusted_out_qty: number | string;
  known_min_qty: number | string;
  definite_missing_qty: number | string;
  unseen_known_min_qty: number | string;
  untracked_qty: number | string;
  system_correction_qty: number | string;
  counted_retail_value: number | string;
  comparison_retail_value?: number | string;
  trusted_net_retail_value: number | string;
  definite_missing_retail_value: number | string;
  untracked_retail_value: number | string;
  system_correction_retail_value: number | string;
  live_net_qty?: number | string;
  live_in_qty?: number | string;
  live_out_qty?: number | string;
  live_movement_lines?: number | string;
  unknown_rows: number | string;
  unknown_qty: number | string;
  legacy_retail_value?: number | string | null;
  book_expected_retail_value?: number | string | null;
  book_diff_retail_value?: number | string | null;
};

export type AifOpeningInventoryUnknownScan = {
  id: string;
  scan_code: string;
  qty: number | string;
  first_scanned_at?: string | null;
  last_scanned_at?: string | null;
  last_scanned_by?: string | null;
  resolved_variant_id?: string | null;
  resolved_at?: string | null;
  resolved_by?: string | null;
};

export type AifOpeningInventoryAdminDetail = {
  ok?: true;
  session: AifOpeningInventorySession;
  summary: AifOpeningInventorySummary;
  lines: AifOpeningInventoryAdminLine[];
  unknown: AifOpeningInventoryUnknownScan[];
  resolution?: { resolved: number; remaining: number };
  result?: { changed: number; netDiff: number; correctionRetailValue: number };
};

export type AifOpeningInventoryShopLine = {
  id: string;
  countedQty: number;
  firstScannedAt?: string | null;
  lastScannedAt?: string | null;
  lastScannedBy?: string | null;
  product: AifOpeningInventoryProduct;
};

export type AifOpeningInventoryActiveResponse = {
  ok: true;
  active: boolean;
  location?: { id: string; code: string; name: string };
  session: AifOpeningInventorySession | null;
  progress?: { countedLines: number; countedQty: number };
  recent: AifOpeningInventoryShopLine[];
};

export function apiAifOpeningInventoryActive(location?: string) {
  const q = new URLSearchParams();
  if (location) q.set("location", location);
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<AifOpeningInventoryActiveResponse>(`/opening-inventory/active${suffix}`);
}

export function apiAifOpeningInventoryScan(input: { location?: string; code: string; qty?: number; clientScanId?: string }) {
  return fetchAifJSON<{
    ok: true;
    duplicate?: boolean;
    session: AifOpeningInventorySession;
    line: AifOpeningInventoryShopLine;
  }>("/opening-inventory/scan", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifOpeningInventorySetLine(
  lineId: string,
  input: { location?: string; countedQty: number },
) {
  return fetchAifJSON<{ ok: true; line: AifOpeningInventoryShopLine }>(
    `/opening-inventory/lines/${encodeURIComponent(lineId)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export function apiAifListOpeningInventorySessions(options?: {
  location?: string;
  status?: AifOpeningInventoryStatus;
  limit?: number;
  offset?: number;
}) {
  const q = new URLSearchParams();
  if (options?.location) q.set("location", options.location);
  if (options?.status) q.set("status", options.status);
  if (options?.limit) q.set("limit", String(options.limit));
  if (options?.offset) q.set("offset", String(options.offset));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{
    ok: true;
    items: AifOpeningInventorySession[];
    total?: number;
    offset?: number;
    limit?: number;
    hasMore?: boolean;
  }>(`/opening-inventory/admin/sessions${suffix}`);
}

export function apiAifStartOpeningInventory(input: {
  location: string;
  title?: string;
  inventoryMode?: AifOpeningInventoryMode;
  salesTrustedFrom?: string;
  legacyRetailValue?: number | string | null;
  note?: string | null;
}) {
  return fetchAifJSON<AifOpeningInventoryAdminDetail>("/opening-inventory/admin/sessions", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifGetOpeningInventory(id: string) {
  return fetchAifJSON<AifOpeningInventoryAdminDetail>(`/opening-inventory/admin/sessions/${encodeURIComponent(id)}`);
}

export function apiAifReconcileOpeningInventoryUnknown(id: string) {
  return fetchAifJSON<AifOpeningInventoryAdminDetail>(`/opening-inventory/admin/sessions/${encodeURIComponent(id)}/reconcile-unknown`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function apiAifCloseOpeningInventory(id: string) {
  return fetchAifJSON<AifOpeningInventoryAdminDetail>(`/opening-inventory/admin/sessions/${encodeURIComponent(id)}/close`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function apiAifReopenOpeningInventory(id: string) {
  return fetchAifJSON<AifOpeningInventoryAdminDetail>(`/opening-inventory/admin/sessions/${encodeURIComponent(id)}/reopen`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function apiAifApplyOpeningInventory(id: string) {
  return fetchAifJSON<AifOpeningInventoryAdminDetail>(`/opening-inventory/admin/sessions/${encodeURIComponent(id)}/apply`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function apiAifCancelOpeningInventory(id: string) {
  return fetchAifJSON<{ ok: true; session: AifOpeningInventorySession; already?: boolean }>(`/opening-inventory/admin/sessions/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function apiAifStockMovements(options?: {
  location?: string;
  variant?: string;
  search?: string;
  direction?: AifStockMovementDirection;
  from?: string;
  to?: string;
  limit?: number;
}) {
  const q = new URLSearchParams();
  if (options?.location) q.set("location", options.location);
  if (options?.variant) q.set("variant", options.variant);
  if (options?.search?.trim()) q.set("search", options.search.trim());
  if (options?.direction && options.direction !== "all") q.set("direction", options.direction);
  if (options?.from) q.set("from", options.from);
  if (options?.to) q.set("to", options.to);
  if (options?.limit) q.set("limit", String(options.limit));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifStockMovementItem[]; totals: AifStockMovementTotals }>(`/stock-movements${suffix}`);
}


export function apiAifGetVariant(variantId: string) {
  return fetchAifJSON<{
    item: AifInventoryItem & Record<string, unknown>;
    stock?: AifStockItem[];
    supplierCodes?: Array<Record<string, unknown>>;
    movements?: Array<Record<string, unknown>>;
  }>(`/variants/${encodeURIComponent(variantId)}`);
}

export function apiAifAssignVariantBarcode(
  variantId: string,
  barcode: string,
  options?: { source?: string }
) {
  return fetchAifJSON<AifVariantBarcodeAssignmentResponse>(
    `/variants/${encodeURIComponent(variantId)}/barcode`,
    {
      method: "PUT",
      body: JSON.stringify({
        barcode,
        source: options?.source || "barcode_center",
      }),
    }
  );
}

export function apiAifVariantHistory(variantId: string, limit = 500) {
  const q = new URLSearchParams();
  if (limit) q.set("limit", String(limit));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<AifVariantHistoryResponse>(`/variants/${encodeURIComponent(variantId)}/history${suffix}`);
}

export function apiAifListPriceChangeDocuments(options?: {
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}) {
  const q = new URLSearchParams();
  if (options?.search?.trim()) q.set("q", options.search.trim());
  if (options?.from) q.set("from", options.from);
  if (options?.to) q.set("to", options.to);
  q.set("limit", String(options?.limit || 200));
  q.set("offset", String(options?.offset || 0));
  return fetchAifJSON<{
    ok: true;
    items: AifPriceChangeDocumentSummary[];
    total: number;
    limit: number;
    offset: number;
    hasMore?: boolean;
  }>(`/price-change-documents?${q.toString()}`);
}

export function apiAifGetPriceChangeDocument(id: string) {
  return fetchAifJSON<AifPriceChangeDocumentDetail>(`/price-change-documents/${encodeURIComponent(id)}`);
}

export function apiAifDeleteStockMovement(id: string) {
  return fetchAifJSON<{
    ok: true;
    mode: "permanently_deleted";
    item?: AifStockMovementItem;
    note?: string;
  }>(`/stock-movements/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}


export function apiAifUpdateVariantStock(
  variantId: string,
  rows: { locationId?: string; locationCode?: string; qty: number | string; reservedQty?: number | string }[],
  options?: { mode?: "redistribute" | "correction"; allowTotalChange?: boolean }
) {
  return fetchAifJSON<{ ok: true; changed?: number; mode?: string; beforeTotal?: number; afterTotal?: number; stock: AifStockItem[] }>(
    `/variants/${encodeURIComponent(variantId)}/stock`,
    {
      method: "PATCH",
      body: JSON.stringify({ rows, mode: options?.mode || "redistribute", allowTotalChange: Boolean(options?.allowTotalChange) }),
    }
  );
}


export type AifManualProductInput = {
  titleRo: string;
  titleHu?: string | null;
  descriptionRo?: string | null;
  brandId?: string | null;
  brandCode?: string | null;
  brandName?: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  parentCategoryCode?: string | null;
  subCategoryId?: string | null;
  subCategoryCode?: string | null;
  subCategoryName?: string | null;
  subcategoryId?: string | null;
  subcategoryCode?: string | null;
  subcategoryName?: string | null;
  gender?: string | null;
  productType?: string | null;
  season?: string | null;
  material?: string | null;
  composition?: string | null;
  longDescription?: string | null;
  shopifyTitle?: string | null;
  modelCode?: string | null;
  barcode?: string | null;
  photoUrl?: string | null;
  image_url?: string | null;
  snCod?: string | null;
  colorCode?: string | null;
  colorName?: string | null;
  colorHex?: string | null;
  size: string;
  standardSize?: string | null;
  buyPrice?: string | number | null;
  sellPrice?: string | number | null;
  compareAtPrice?: string | number | null;
  imageUrl?: string | null;
  images?: string[] | null;
  supplierId?: string | null;
  supplierCode?: string | null;
  supplierProductCode?: string | null;
  supplierVariantCode?: string | null;
  supplierColorCode?: string | null;
  supplierSize?: string | null;
  modelStatus?: string | null;
  status?: string | null;
  qty?: number | string;
  stockRows?: Array<{ locationId?: string; locationCode?: string; location?: string; qty: number | string }>;
};

export function apiAifCreateManualProduct(input: AifManualProductInput) {
  return fetchAifJSON<{ ok: true; variantId: string; modelId?: string; qty?: number; stockRows?: Array<Record<string, unknown>> }>("/manual-products", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifCreateManualVariant(input: AifManualProductInput) {
  return apiAifCreateManualProduct(input);
}

export type AifSupplierDetail = AifSupplier & {
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  import_batches?: number;
  imported_rows?: number;
  purchased_qty?: number;
  purchased_value?: string | number;
  last_purchase_at?: string | null;
};

export type AifSupplierReportItem = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  purchase_batches: number;
  purchase_rows: number;
  purchase_qty: number;
  purchase_value: string | number;
  rows_without_buy_price: number;
  last_purchase_at?: string | null;
};

export type AifSupplierReportTotals = {
  purchase_batches: number;
  purchase_rows: number;
  purchase_qty: number;
  purchase_value: number;
  rows_without_buy_price: number;
};

export function apiAifListSuppliers(options?: { includeInactive?: boolean; withStats?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  if (options?.withStats) q.set("withStats", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifSupplierDetail[] }>(`/suppliers${suffix}`);
}

export function apiAifCreateSupplier(input: { name: string; code?: string; notes?: string }) {
  return fetchAifJSON<{ item: AifSupplierDetail }>("/suppliers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateSupplier(id: string, input: { name?: string; code?: string; notes?: string | null; is_active?: boolean }) {
  return fetchAifJSON<{ item: AifSupplierDetail }>(`/suppliers/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteSupplier(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/suppliers/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function apiAifSupplierReport(options?: { from?: string; to?: string; includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.from) q.set("from", options.from);
  if (options?.to) q.set("to", options.to);
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifSupplierReportItem[]; totals: AifSupplierReportTotals }>(`/suppliers/report${suffix}`);
}


export function apiAifListLocationTypes(options?: { includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifLocationType[] }>(`/location-types${suffix}`);
}

export function apiAifCreateLocationType(input: { name: string; code?: string; sortOrder?: number }) {
  return fetchAifJSON<{ item: AifLocationType }>("/location-types", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateLocationType(id: string, input: { name?: string; code?: string; sortOrder?: number; is_active?: boolean }) {
  return fetchAifJSON<{ item: AifLocationType }>(`/location-types/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteLocationType(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/location-types/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}


export type AifLocationDetail = AifLocation & {
  created_at?: string;
  updated_at?: string;
};

export function apiAifListLocations(options?: { includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifLocationDetail[] }>(`/locations${suffix}`);
}

export function apiAifCreateLocation(input: { name: string; code?: string; locationType?: string }) {
  return fetchAifJSON<{ item: AifLocationDetail }>("/locations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateLocation(id: string, input: { name?: string; code?: string; locationType?: string; is_active?: boolean }) {
  return fetchAifJSON<{ item: AifLocationDetail }>(`/locations/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteLocation(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/locations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}


export function apiAifListCurrencies(options?: { includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifCurrency[] }>(`/currencies${suffix}`);
}

export function apiAifCreateCurrency(input: { code: string; name: string; symbol?: string; sortOrder?: number }) {
  return fetchAifJSON<{ item: AifCurrency }>("/currencies", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateCurrency(code: string, input: { name?: string; symbol?: string | null; sortOrder?: number; is_active?: boolean }) {
  return fetchAifJSON<{ item: AifCurrency }>(`/currencies/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteCurrency(code: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/currencies/${encodeURIComponent(code)}`, {
    method: "DELETE",
  });
}

export function apiAifListColorTypes(options?: { includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifColorType[] }>(`/color-types${suffix}`);
}

export function apiAifCreateColorType(input: {
  nameRo: string;
  code?: string;
  nameHu?: string;
  nameEn?: string;
  nameDe?: string;
  aliases?: string[] | string;
  hex?: string;
  sortOrder?: number | string;
}) {
  return fetchAifJSON<{ item: AifColorType }>("/color-types", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateColorType(id: string, input: {
  nameRo?: string;
  code?: string;
  nameHu?: string | null;
  nameEn?: string | null;
  nameDe?: string | null;
  aliases?: string[] | string;
  hex?: string | null;
  sortOrder?: number | string;
  is_active?: boolean;
}) {
  return fetchAifJSON<{ item: AifColorType }>(`/color-types/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteColorType(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/color-types/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function apiAifListBrandColorCodes(options?: { includeInactive?: boolean; brand?: string }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  if (options?.brand) q.set("brand", options.brand);
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifBrandColorCode[] }>(`/brand-color-codes${suffix}`);
}

export function apiAifSaveBrandColorCode(id: string, input: {
  brandId?: string;
  brandCode?: string;
  brand?: string;
  colorCode?: string;
  colorTypeId?: string;
  colorTypeCode?: string;
  color?: string;
  notes?: string | null;
  is_active?: boolean;
}) {
  const url = id ? `/brand-color-codes/${encodeURIComponent(id)}` : "/brand-color-codes";
  return fetchAifJSON<{ item: AifBrandColorCode }>(url, {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteBrandColorCode(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deactivated" }>(`/brand-color-codes/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function apiAifNormalizeColor(color: string) {
  return fetchAifJSON<{ input: string; color: string; item?: AifColorType | null }>("/color-types/normalize", {
    method: "POST",
    body: JSON.stringify({ color }),
  });
}


export function apiAifListSizeTypes(options?: { includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifSizeType[] }>(`/size-types${suffix}`);
}

export function apiAifSaveSizeType(id: string, input: {
  name?: string;
  code?: string;
  nameHu?: string | null;
  name_hu?: string | null;
  aliases?: string[] | string;
  sortOrder?: number | string;
  is_active?: boolean;
}) {
  const url = id ? `/size-types/${encodeURIComponent(id)}` : "/size-types";
  return fetchAifJSON<{ item: AifSizeType }>(url, {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteSizeType(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/size-types/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function apiAifNormalizeSize(size: string) {
  return fetchAifJSON<{ input: string; size: string; item?: AifSizeType | null }>("/size-types/normalize", {
    method: "POST",
    body: JSON.stringify({ size }),
  });
}

export function apiAifListBrandSizeCodes(options?: { includeInactive?: boolean; brand?: string }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  if (options?.brand) q.set("brand", options.brand);
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifBrandSizeCode[] }>(`/brand-size-codes${suffix}`);
}

export function apiAifSaveBrandSizeCode(id: string, input: {
  brandId?: string;
  brandCode?: string;
  brand?: string;
  sizeCode?: string;
  sizeTypeId?: string;
  sizeTypeCode?: string;
  size?: string;
  notes?: string | null;
  is_active?: boolean;
}) {
  const url = id ? `/brand-size-codes/${encodeURIComponent(id)}` : "/brand-size-codes";
  return fetchAifJSON<{ item: AifBrandSizeCode }>(url, {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteBrandSizeCode(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deactivated"; usage?: Record<string, number> }>(`/brand-size-codes/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function apiAifListGenderTypes(options?: { includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifGenderType[] }>(`/gender-types${suffix}`);
}

export function apiAifCreateGenderType(input: {
  name: string;
  code?: string;
  aliases?: string[] | string;
  sortOrder?: number | string;
}) {
  return fetchAifJSON<{ item: AifGenderType }>("/gender-types", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateGenderType(code: string, input: {
  name?: string;
  aliases?: string[] | string;
  sortOrder?: number | string;
  is_active?: boolean;
}) {
  return fetchAifJSON<{ item: AifGenderType }>(`/gender-types/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteGenderType(code: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/gender-types/${encodeURIComponent(code)}`, {
    method: "DELETE",
  });
}

export function apiAifListMaterialTypes(options?: { includeInactive?: boolean }) {
  const q = new URLSearchParams();
  if (options?.includeInactive) q.set("includeInactive", "1");
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<{ items: AifMaterialType[] }>(`/material-types${suffix}`);
}

export function apiAifCreateMaterialType(input: {
  nameRo: string;
  code?: string;
  nameHu?: string;
  nameEn?: string;
  nameDe?: string;
  aliases?: string[] | string;
  sortOrder?: number | string;
}) {
  return fetchAifJSON<{ item: AifMaterialType }>("/material-types", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateMaterialType(id: string, input: {
  nameRo?: string;
  code?: string;
  nameHu?: string | null;
  nameEn?: string | null;
  nameDe?: string | null;
  aliases?: string[] | string;
  sortOrder?: number | string;
  is_active?: boolean;
}) {
  return fetchAifJSON<{ item: AifMaterialType }>(`/material-types/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function apiAifDeleteMaterialType(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" | "deactivated"; usage?: Record<string, number> }>(`/material-types/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function apiAifNormalizeMaterial(material: string) {
  return fetchAifJSON<{ input: string; material: string }>("/material-types/normalize", {
    method: "POST",
    body: JSON.stringify({ material }),
  });
}

export type AifReceptionAvizSettings = {
  series: string;
  nextNumber: number;
  digits: number;
  includeYear: boolean;
  yearlyReset: boolean;
  sequenceYear: number;
  previewNumber: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
};

export function apiAifGetReceptionAvizSettings() {
  return fetchAifJSON<{ ok: true; settings: AifReceptionAvizSettings; item?: AifReceptionAvizSettings }>("/receptions/settings/aviz");
}

export function apiAifSaveReceptionAvizSettings(settings: Partial<AifReceptionAvizSettings>) {
  return fetchAifJSON<{ ok: true; settings: AifReceptionAvizSettings; item?: AifReceptionAvizSettings }>("/receptions/settings/aviz", {
    method: "PATCH",
    body: JSON.stringify({ settings }),
  });
}

export function apiAifEnsureReceptionAvizNumber(id: string) {
  return fetchAifJSON<{
    ok: true;
    avizNumber: string;
    avizSeries?: string | null;
    avizSequenceNumber?: number | null;
    avizSequenceYear?: number | null;
    allocated?: boolean;
    item?: {
      id?: string;
      aviz_number?: string | null;
      aviz_series?: string | null;
      aviz_sequence_number?: number | string | null;
      aviz_sequence_year?: number | string | null;
      reception_date?: string | null;
      invoice_date?: string | null;
    } | null;
  }>(`/receptions/${encodeURIComponent(id)}/aviz/ensure`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}


export function apiAifListReceptions(options?: {
  limit?: number;
  search?: string;
  supplier?: string;
  location?: string;
  currency?: string;
  status?: string;
  from?: string;
  to?: string;
}) {
  const q = new URLSearchParams();
  q.set("limit", String(options?.limit || 50));
  if (options?.search?.trim()) q.set("q", options.search.trim());
  if (options?.supplier) q.set("supplier", options.supplier);
  if (options?.location) q.set("location", options.location);
  if (options?.currency) q.set("currency", options.currency);
  if (options?.status) q.set("status", options.status);
  if (options?.from) q.set("from", options.from);
  if (options?.to) q.set("to", options.to);
  return fetchAifJSON<{ items: AifReceptionSummary[] }>(`/receptions?${q.toString()}`);
}

export function apiAifGetReception(id: string) {
  return fetchAifJSON<AifReceptionDetail>(`/receptions/${encodeURIComponent(id)}`);
}

export function apiAifUpdateReception(id: string, reception: Partial<AifReceptionInput>) {
  return fetchAifJSON<{ ok: true; item?: AifReceptionSummary | null; warning?: string | null }>(`/receptions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ reception }),
  });
}

/** A beszállítói számla adminisztrátori, naplózott fizetési jelölése. */
export function apiAifSetReceptionPayment(id: string, input: {
  status: "paid" | "partial" | "unpaid";
  paidOn: string | null;
  /** Teljes eddig kifizetett összeg a számla pénznemében, nem új tranzakció. */
  paidAmount: number;
  expectedStatus: "paid" | "partial" | "unpaid";
  expectedPaidOn: string | null;
  expectedPaidAmount: number;
  expectedInvoiceGross: number;
}) {
  return fetchAifJSON<{ ok: true; unchanged?: boolean; item: Pick<AifReceptionSummary,
    "id" | "payment_status" | "paid_on" | "paid_amount" | "payment_updated_at" | "payment_updated_by"> }>(
    `/receptions/${encodeURIComponent(id)}/payment`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export function apiAifDeleteReception(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" }>(`/receptions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export type AifIncomingPriceReviewItem = {
  variantId: string;
  rowIds: string[];
  incomingRowCount: number;
  incomingQty: number;
  currentQty: number;
  stockLocations?: Array<{ location?: string; qty?: number }>;
  oldPrice: number;
  incomingPrice: number;
  productTitle?: string | null;
  productCode?: string | null;
  brandName?: string | null;
  colorName?: string | null;
  size?: string | null;
};

export type AifIncomingPriceReviewResponse = {
  ok: true;
  items: AifIncomingPriceReviewItem[];
  selectedRowCount: number;
  selectedQty: number;
  identificationWarnings?: Array<{ rowId: string; rowNo?: number; code?: string; error?: string }>;
  priceObservations?: Array<{ variantId: string; rowId: string; incomingPrice: number }>;
};

export type AifIncomingPriceChoice = {
  choice: "keep_existing" | "use_incoming";
  variantId: string;
  oldPrice: number;
  incomingPrice: number;
};

export function apiAifPreviewReceptionPrices(id: string, rowIds: string[]) {
  return fetchAifJSON<AifIncomingPriceReviewResponse>(
    `/receptions/${encodeURIComponent(id)}/price-review`,
    { method: "POST", body: JSON.stringify({ rowIds }) }
  );
}

// V18: az előzetes ár-egyeztetést rövid, kizárólag olvasó kérésekre bontjuk.
// Nincs készletmódosítás; mindegyik kérés eredménye összevonásra kerül, és az
// azonos variánshoz érkező eltérő árakat a teljes listán ellenőrizzük.
export async function apiAifPreviewReceptionPricesInParts(
  id: string,
  rowIds: string[],
  onProgress?: (checked: number, total: number) => void,
): Promise<AifIncomingPriceReviewResponse> {
  const ids = Array.from(new Set(rowIds.map(String).filter(Boolean)));
  if (!ids.length) throw new Error("Nincsenek ár-egyeztetendő sorok.");
  const chunkSize = 3;
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += chunkSize) {
    chunks.push(ids.slice(start, start + chunkSize));
  }
  const allItems = new Map<string, AifIncomingPriceReviewItem>();
  const variantPrices = new Map<string, string>();
  const identificationWarnings: NonNullable<AifIncomingPriceReviewResponse["identificationWarnings"]> = [];
  const priceObservations: NonNullable<AifIncomingPriceReviewResponse["priceObservations"]> = [];
  let checked = 0;
  let selectedQty = 0;
  // Legfeljebb két egyidejű olvasó kérés: a hosszú 51 soros ellenőrzés
  // nem egyetlen HTTP-kérésen függ, de a PostgreSQL poolt sem terheljük túl.
  let next = 0;
  const worker = async () => {
    while (next < chunks.length) {
      const chunk = chunks[next++];
      const res = await apiAifPreviewReceptionPrices(id, chunk);
      selectedQty += Number(res.selectedQty || 0);
      identificationWarnings.push(...(res.identificationWarnings || []));
      priceObservations.push(...(res.priceObservations || []));
      for (const observation of res.priceObservations || []) {
        const variantId = String(observation.variantId);
        const price = Number(observation.incomingPrice).toFixed(2);
        const known = variantPrices.get(variantId);
        if (known !== undefined && known !== price) {
          throw new Error("Ugyanaz a termék több eltérő eladási árral szerepel az importban. Előbb egységesítsd az árakat a receptió sorain.");
        }
        variantPrices.set(variantId, price);
      }
      for (const item of res.items || []) {
        const key = `${item.variantId}|${Number(item.incomingPrice).toFixed(2)}`;
        const existing = allItems.get(key);
        if (existing) {
          existing.rowIds = Array.from(new Set([...existing.rowIds, ...item.rowIds]));
          existing.incomingRowCount += Number(item.incomingRowCount || 0);
          existing.incomingQty += Number(item.incomingQty || 0);
        } else {
          allItems.set(key, { ...item, rowIds: [...item.rowIds] });
        }
      }
      checked += chunk.length;
      onProgress?.(checked, ids.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(2, chunks.length) }, () => worker()));
  const choicePrices = new Map<string, string>();
  for (const item of allItems.values()) {
    const price = Number(item.incomingPrice).toFixed(2);
    const old = choicePrices.get(item.variantId);
    if (old !== undefined && old !== price) {
      throw new Error("Azonos termékre különböző új eladási árak érkeztek. Javítsd a receptió sorainak árait.");
    }
    choicePrices.set(item.variantId, price);
  }
  if (checked !== ids.length) throw new Error("Az ár-egyeztetés nem ellenőrizte az összes kijelölt sort.");
  return { ok: true, items: [...allItems.values()], selectedRowCount: checked,
    selectedQty, identificationWarnings, priceObservations };
}

export function apiAifCommitReceptionRows(
  id: string,
  rowIds?: string[],
  options?: { priceChoices?: Record<string, AifIncomingPriceChoice>; requirePriceChoice?: boolean }
) {
  return fetchAifJSON<{ ok: true; committed: number; batches?: any[] }>(
    `/receptions/${encodeURIComponent(id)}/commit-selected`,
    {
      method: "POST",
      body: JSON.stringify({
        rowIds: rowIds || [],
        priceChoices: options?.priceChoices || {},
        requirePriceChoice: options?.requirePriceChoice === true,
      }),
    }
  );
}

export function apiAifUpdateImportRow(rowId: string, normalized: Record<string, unknown>) {
  return fetchAifJSON<{ ok: true; status?: string; errors?: string[] }>(
    `/import-rows/${encodeURIComponent(rowId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ normalized }),
    }
  );
}

export function apiAifIgnoreImportRow(rowId: string) {
  return fetchAifJSON<{ ok: true; mode: "ignored" }>(
    `/import-rows/${encodeURIComponent(rowId)}`,
    { method: "DELETE" }
  );
}

export function apiAifReceptionExportCsvUrl(id: string) {
  return `/api/aif/receptions/${encodeURIComponent(id)}/export.csv`;
}


export type AifMoveImportRowOptions = {
  commitAfterMove?: boolean;
};

export type AifMoveImportRowResponse = {
  ok: true;
  targetBatchId?: string;
  targetReceptionId?: string;
  sourceReceptionId?: string | null;
  reopenedTarget?: boolean;
  committedAfterMove?: boolean;
  committed?: number;
};

export function apiAifMoveImportRow(
  rowId: string,
  targetReceptionId: string,
  options: AifMoveImportRowOptions = {}
) {
  return fetchAifJSON<AifMoveImportRowResponse>(`/import-rows/${encodeURIComponent(rowId)}/move-reception`, {
    method: "POST",
    body: JSON.stringify({
      targetReceptionId,
      commitAfterMove: options.commitAfterMove === true,
    }),
  });
}

export const apiAifCommitReceptionSelected = apiAifCommitReceptionRows;


export type AifPurchaseOrderStatus = "draft" | "ordered" | "partially_received" | "received" | "cancelled";

export type AifPurchaseOrderLine = {
  id: string;
  order_id: string;
  line_no: number;
  variant_id?: string | null;
  supplier_product_code?: string | null;
  supplier_variant_code?: string | null;
  model_code?: string | null;
  product_title: string;
  brand_name?: string | null;
  category_name?: string | null;
  barcode?: string | null;
  sn_cod?: string | null;
  customs_tariff_code?: string | null;
  color_name?: string | null;
  color_code?: string | null;
  size?: string | null;
  gender?: string | null;
  product_type?: string | null;
  material?: string | null;
  description_ro?: string | null;
  image_url?: string | null;
  qty_ordered: number | string;
  qty_received: number | string;
  qty_remaining?: number | string;
  unit_price?: number | string | null;
  sell_price?: number | string | null;
  line_total?: number | string | null;
  currency_code?: string | null;
  note?: string | null;
  raw?: Record<string, unknown> | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type AifPurchaseOrderSummary = {
  id: string;
  order_number: string;
  series?: string | null;
  sequence_number?: number | string | null;
  sequence_year?: number | string | null;
  status: AifPurchaseOrderStatus;
  supplier_id: string;
  supplier_name?: string | null;
  target_location_id?: string | null;
  location_name?: string | null;
  currency_code: string;
  order_date: string;
  expected_date?: string | null;
  external_reference?: string | null;
  note?: string | null;
  ordered_at?: string | null;
  ordered_by?: string | null;
  cancelled_at?: string | null;
  cancelled_by?: string | null;
  created_by?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  line_count?: number | string | null;
  total_qty?: number | string | null;
  received_qty?: number | string | null;
  remaining_qty?: number | string | null;
  total_value?: number | string | null;
};

export type AifPurchaseOrderReceipt = {
  id: string;
  order_id: string;
  order_line_id: string;
  reception_id?: string | null;
  import_batch_id?: string | null;
  import_row_id?: number | string | null;
  qty: number | string;
  actor?: string | null;
  raw?: Record<string, unknown> | null;
  received_at: string;
  line_no?: number | string | null;
  product_title?: string | null;
  variant_id?: string | null;
  invoice_number?: string | null;
  reception_date?: string | null;
  reception_status?: string | null;
  source_file_name?: string | null;
};

export type AifPurchaseOrderDetail = {
  item: AifPurchaseOrderSummary;
  lines: AifPurchaseOrderLine[];
  receipts?: AifPurchaseOrderReceipt[];
  history?: Array<{
    id: string;
    from_status?: string | null;
    to_status: string;
    note?: string | null;
    actor?: string | null;
    created_at: string;
  }>;
};

export type AifPurchaseOrderSettings = {
  series: string;
  nextNumber: number;
  digits: number;
  includeYear: boolean;
  yearlyReset: boolean;
  sequenceYear: number;
  documentTitle: string;
  documentSubtitle: string;
  previewNumber: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
};

export type AifPurchaseOrderInputLine = {
  id?: string;
  variantId?: string | null;
  variant_id?: string | null;
  supplierProductCode?: string | null;
  supplier_product_code?: string | null;
  supplierVariantCode?: string | null;
  supplier_variant_code?: string | null;
  modelCode?: string | null;
  model_code?: string | null;
  productTitle?: string | null;
  product_title?: string | null;
  brandName?: string | null;
  brand_name?: string | null;
  categoryName?: string | null;
  category_name?: string | null;
  barcode?: string | null;
  snCod?: string | null;
  sn_cod?: string | null;
  customsTariffCode?: string | null;
  customs_tariff_code?: string | null;
  colorName?: string | null;
  color_name?: string | null;
  colorCode?: string | null;
  color_code?: string | null;
  size?: string | null;
  gender?: string | null;
  productType?: string | null;
  product_type?: string | null;
  material?: string | null;
  descriptionRo?: string | null;
  description_ro?: string | null;
  imageUrl?: string | null;
  image_url?: string | null;
  qty?: number | string;
  qtyOrdered?: number | string;
  qty_ordered?: number | string;
  unitPrice?: number | string | null;
  unit_price?: number | string | null;
  sellPrice?: number | string | null;
  sell_price?: number | string | null;
  note?: string | null;
};

export type AifPurchaseOrderInput = {
  supplierId: string;
  targetLocationId?: string | null;
  currencyCode?: string;
  orderDate?: string;
  expectedDate?: string | null;
  externalReference?: string | null;
  note?: string | null;
  lines: AifPurchaseOrderInputLine[];
};

export function apiAifListPurchaseOrders(options?: {
  search?: string;
  supplier?: string;
  location?: string;
  status?: AifPurchaseOrderStatus | "all";
  from?: string;
  to?: string;
  limit?: number;
}) {
  const q = new URLSearchParams();
  if (options?.search?.trim()) q.set("q", options.search.trim());
  if (options?.supplier) q.set("supplier", options.supplier);
  if (options?.location) q.set("location", options.location);
  if (options?.status && options.status !== "all") q.set("status", options.status);
  if (options?.from) q.set("from", options.from);
  if (options?.to) q.set("to", options.to);
  q.set("limit", String(options?.limit || 500));
  return fetchAifJSON<{
    ok: true;
    items: AifPurchaseOrderSummary[];
    summary: {
      total: number;
      draft: number;
      ordered: number;
      partiallyReceived: number;
      received: number;
      cancelled: number;
      totalQty: number;
      receivedQty: number;
      remainingQty: number;
      totalValue: number;
    };
  }>(`/purchase-orders?${q.toString()}`);
}

export function apiAifGetPurchaseOrder(id: string) {
  return fetchAifJSON<AifPurchaseOrderDetail>(`/purchase-orders/${encodeURIComponent(id)}`);
}

export function apiAifCreatePurchaseOrder(input: AifPurchaseOrderInput) {
  return fetchAifJSON<{ ok: true; item: AifPurchaseOrderSummary; lines: AifPurchaseOrderLine[] }>("/purchase-orders", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdatePurchaseOrder(id: string, input: AifPurchaseOrderInput) {
  return fetchAifJSON<{ ok: true; item: AifPurchaseOrderSummary; lines: AifPurchaseOrderLine[] }>(`/purchase-orders/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export type AifOpenPurchaseOrderWorkItem = {
  supplierId: string;
  variantId: string;
  qty: number | string;
  unitPrice?: number | string | null;
  note?: string | null;
};

export type AifOpenPurchaseOrderWorkResult = {
  supplierId: string;
  supplierName?: string | null;
  orderId: string;
  orderNumber: string;
  status: AifPurchaseOrderStatus;
  created: boolean;
  addedLines: number;
  mergedLines: number;
  addedQty: number;
  lineCount?: number;
  totalQty?: number;
  currencyCode?: string | null;
  targetLocationId?: string | null;
  locationName?: string | null;
};

export function apiAifAddItemsToOpenPurchaseOrders(input: {
  items: AifOpenPurchaseOrderWorkItem[];
  targetLocationId?: string | null;
  currencyCode?: string;
  note?: string | null;
  idempotencyKey?: string;
}) {
  const idempotencyKey = String(input.idempotencyKey || "").trim();
  return fetchAifJSON<{
    ok: true;
    duplicate?: boolean;
    orders: AifOpenPurchaseOrderWorkResult[];
    addedItems: number;
    addedQty: number;
  }>("/purchase-orders/open/add-items", {
    method: "POST",
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    body: JSON.stringify({
      items: input.items,
      targetLocationId: input.targetLocationId || null,
      currencyCode: input.currencyCode || "RON",
      note: input.note || null,
      idempotencyKey: idempotencyKey || null,
    }),
  });
}

export function apiAifMarkPurchaseOrderOrdered(id: string, note?: string) {
  return fetchAifJSON<{ ok: true; item: AifPurchaseOrderSummary }>(`/purchase-orders/${encodeURIComponent(id)}/ordered`, {
    method: "POST",
    body: JSON.stringify({ note: note || null }),
  });
}

export function apiAifCancelPurchaseOrder(id: string, note?: string) {
  return fetchAifJSON<{ ok: true; item: AifPurchaseOrderSummary }>(`/purchase-orders/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: JSON.stringify({ note: note || null }),
  });
}

export function apiAifDeletePurchaseOrder(id: string) {
  return fetchAifJSON<{ ok: true; mode: "deleted" }>(`/purchase-orders/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function apiAifGetPurchaseOrderSettings() {
  return fetchAifJSON<{ ok: true; settings: AifPurchaseOrderSettings; item?: AifPurchaseOrderSettings }>("/purchase-orders/settings");
}

export function apiAifSavePurchaseOrderSettings(settings: Partial<AifPurchaseOrderSettings>) {
  return fetchAifJSON<{ ok: true; settings: AifPurchaseOrderSettings; item?: AifPurchaseOrderSettings }>("/purchase-orders/settings", {
    method: "PATCH",
    body: JSON.stringify({ settings }),
  });
}

export type AifShopifyStatus = {
  ok: boolean;
  config: {
    enabled: boolean;
    shopDomain: string;
    apiVersion: string;
    missing: string[];
    shopifyLocations: { csikszereda: string; kezdi: string };
    aifLocations: {
      csikszereda: { id: string; code: string };
      kezdi: { id: string; code: string };
    };
  };
  shop?: { id?: string; name?: string; myshopifyDomain?: string } | null;
  scope?: string | null;
  locations?: Record<string, unknown>;
  database?: Record<string, number | string>;
};

export type AifShopifyAudit = {
  generatedAt: string;
  counts: {
    allInVariants: number;
    allInWithSku: number;
    allInWithoutSku: number;
    shopifyVariants: number;
    shopifyWithSku: number;
    shopifyWithoutSku: number;
    safeMatches: number;
    allInDuplicateSkus: number;
    shopifyDuplicateSkus: number;
    missingInShopify: number;
    shopifyOnly: number;
    caseMismatches: number;
    mappedRows: number;
  };
  safeMatches?: Array<Record<string, unknown>>;
  samples?: Record<string, unknown>;
};

export function apiAifShopifyEnsureSchema() {
  return fetchAifJSON<{ ok: true }>("/shopify/schema", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function apiAifShopifyStatus() {
  return fetchAifJSON<AifShopifyStatus>("/shopify/status");
}

export function apiAifShopifyAudit(sample = 30) {
  return fetchAifJSON<{ ok: true; audit: AifShopifyAudit }>(`/shopify/audit?sample=${encodeURIComponent(String(sample))}`);
}

export function apiAifShopifyMap(options?: { dryRun?: boolean; sampleLimit?: number }) {
  return fetchAifJSON<{ ok: true; dryRun: boolean; mapped: number; wouldMap?: number; errors?: unknown[]; audit: AifShopifyAudit }>("/shopify/map", {
    method: "POST",
    body: JSON.stringify({ dryRun: options?.dryRun !== false, sampleLimit: options?.sampleLimit || 30 }),
  });
}

export function apiAifShopifyMappings(limit = 200) {
  return fetchAifJSON<{ ok: true; items: Array<Record<string, unknown>> }>(`/shopify/mappings?limit=${encodeURIComponent(String(limit))}`);
}

export function apiAifShopifyEnqueueAll(reason = "manual_full_sync") {
  return fetchAifJSON<{ ok: true; queued: number; status?: string }>("/shopify/enqueue-all", {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function apiAifShopifyProcess(limit = 20) {
  return fetchAifJSON<{ ok: true; enabled: boolean; processed: number; success: number; errors: number; message?: string }>("/shopify/process", {
    method: "POST",
    body: JSON.stringify({ limit }),
  });
}

export type AifShopifyProductExportSelectionMode = "selected_variants" | "all_model_variants";
export type AifShopifyProductExportStatus = "draft" | "active";

export type AifShopifyProductExportPreviewItem = {
  variantId: string;
  modelId: string;
  title?: string | null;
  brand?: string | null;
  color?: string | null;
  size?: string | null;
  sku?: string | null;
  imageUrl?: string | null;
  galleryImages?: string[];
  imageCount?: number;
  availableQty?: number | string | null;
  mapped?: boolean | null;
  state: "valid" | "invalid" | "skipped_mapped" | string;
  errors: string[];
  warnings: string[];
};

export type AifShopifyProductExportPreview = {
  ok: true;
  selectionMode: AifShopifyProductExportSelectionMode;
  productStatus: AifShopifyProductExportStatus;
  location: { id?: string | null; name: string };
  summary: {
    selectedVariantCount: number;
    modelCount: number;
    validModelCount: number;
    variantCount: number;
    validVariantCount: number;
    invalidVariantCount: number;
    skippedMappedCount: number;
    warningCount: number;
    totalAvailableQty: number;
    locationId?: string | null;
    locationName: string;
  };
  items: AifShopifyProductExportPreviewItem[];
};

export type AifShopifyProductExportCreateResult = {
  ok: true;
  exportId: string;
  fileName: string;
  downloadUrl: string;
  summary: AifShopifyProductExportPreview["summary"];
  location: AifShopifyProductExportPreview["location"];
  productRows: number;
  inventoryRows?: number;
  stockMode?: "pair_then_sync" | string;
};

export function apiAifPreviewShopifyProductExport(input: {
  variantIds: string[];
  selectionMode?: AifShopifyProductExportSelectionMode;
  productStatus?: AifShopifyProductExportStatus;
  includeMapped?: boolean;
}) {
  return fetchAifJSON<AifShopifyProductExportPreview>("/shopify/product-exports/preview", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifCreateShopifyProductExport(input: {
  variantIds: string[];
  selectionMode?: AifShopifyProductExportSelectionMode;
  productStatus?: AifShopifyProductExportStatus;
  includeMapped?: boolean;
}) {
  return fetchAifJSON<AifShopifyProductExportCreateResult>("/shopify/product-exports", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifListShopifyProductExports(limit = 20) {
  return fetchAifJSON<{ ok: true; items: Array<Record<string, unknown>> }>(`/shopify/product-exports?limit=${encodeURIComponent(String(limit))}`);
}

export function apiAifReconcileShopifyProductExport(exportId: string, options?: { enqueueStock?: boolean }) {
  return fetchAifJSON<{
    ok: true;
    exportId: string;
    status: string;
    mapped: number;
    errors: number;
    errorItems?: Array<{ variantId?: string; sku?: string; error?: string }>;
    totals?: Record<string, number | string>;
  }>(`/shopify/product-exports/${encodeURIComponent(exportId)}/reconcile`, {
    method: "POST",
    body: JSON.stringify({ enqueueStock: options?.enqueueStock !== false }),
  });
}

export function aifShopifyProductExportDownloadUrl(exportId: string) {
  return `${AIF_BASE}/shopify/product-exports/${encodeURIComponent(exportId)}/download`;
}

export type AifShopifyAddress = {
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
  company?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  province?: string | null;
  province_code?: string | null;
  zip?: string | null;
  country?: string | null;
  country_code?: string | null;
  phone?: string | null;
  [key: string]: unknown;
};

export type AifShopifyWarehouseAviz = {
  shopify_order_id: string;
  document_id: string;
  aviz_number: string;
  state: "allocated" | "fulfilled" | "cancelled";
  order_name: string;
  customer_name?: string | null;
  created_at: string;
  fulfilled_at?: string | null;
  cancelled_at?: string | null;
  items?: number;
  pending_qty?: number;
};
export function apiAifGetShopifyWarehouseStatus(limit=100) {
  return fetchAifJSON<{ok:true;enabled:boolean;items:AifShopifyWarehouseAviz[];errors:any[]}>(`/shopify/warehouse/status?limit=${encodeURIComponent(String(limit))}`);
}
export function apiAifGetShopifyWarehouseAviz(id:string) {
  return fetchAifJSON<{ok:true;document:Record<string,any>;lines:Array<Record<string,any>>}>(`/shopify/warehouse/aviz/${encodeURIComponent(id)}`);
}
export function apiAifPreviewShopifyWarehouseOrder(id:string) {
  return fetchAifJSON<{ok:true;orderNumber:string;avizNumber?:string|null;state:string;lines:Array<Record<string,any>>}>(`/shopify/warehouse/preview/${encodeURIComponent(id)}`);
}

export type AifShopifyOrderSummary = {
  id: string;
  shopify_order_id?: string | number | null;
  shopify_graphql_id?: string | null;
  order_number?: string | number | null;
  name?: string | null;
  status?: string | null;
  financial_status?: string | null;
  fulfillment_status?: string | null;
  currency?: string | null;
  subtotal_price?: string | number | null;
  total_discounts?: string | number | null;
  total_tax?: string | number | null;
  total_price?: string | number | null;
  total_refunded?: string | number | null;
  customer_id?: string | number | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  email?: string | null;
  phone?: string | null;
  shipping_address?: AifShopifyAddress | string | null;
  billing_address?: AifShopifyAddress | string | null;
  line_count?: number | string | null;
  mapped_line_count?: number | string | null;
  unmapped_line_count?: number | string | null;
  refund_count?: number | string | null;
  test?: boolean | null;
  test_order?: boolean | null;
  processed_at?: string | null;
  cancelled_at?: string | null;
  closed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  raw?: Record<string, unknown> | null;
  payload?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type AifShopifyOrderLine = {
  id?: string | null;
  order_id?: string | null;
  shopify_line_item_id?: string | number | null;
  shopify_product_id?: string | number | null;
  shopify_variant_id?: string | number | null;
  aif_variant_id?: string | null;
  allin_variant_id?: string | null;
  mapped_variant_id?: string | null;
  sku?: string | null;
  internal_sku?: string | null;
  title?: string | null;
  variant_title?: string | null;
  allin_title?: string | null;
  title_ro?: string | null;
  color?: string | null;
  color_name?: string | null;
  size?: string | null;
  quantity?: number | string | null;
  current_quantity?: number | string | null;
  refundable_quantity?: number | string | null;
  price?: string | number | null;
  total_discount?: string | number | null;
  fulfillment_status?: string | null;
  mapped?: boolean | null;
  raw?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type AifShopifyRefundLine = {
  id?: string | null;
  refund_id?: string | null;
  order_line_id?: string | null;
  shopify_refund_line_id?: string | number | null;
  shopify_line_item_id?: string | number | null;
  aif_variant_id?: string | null;
  sku?: string | null;
  title?: string | null;
  quantity?: number | string | null;
  subtotal?: string | number | null;
  total_tax?: string | number | null;
  restock_type?: string | null;
  location_id?: string | number | null;
  raw?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type AifShopifyRefund = {
  id?: string | null;
  order_id?: string | null;
  shopify_refund_id?: string | number | null;
  amount?: string | number | null;
  currency?: string | null;
  reason?: string | null;
  note?: string | null;
  status?: string | null;
  restock?: boolean | null;
  location_id?: string | number | null;
  location_name?: string | null;
  created_at?: string | null;
  processed_at?: string | null;
  lines?: AifShopifyRefundLine[];
  refund_lines?: AifShopifyRefundLine[];
  raw?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type AifShopifyOrderEvent = {
  id?: string | null;
  webhook_id?: string | null;
  topic?: string | null;
  status?: string | null;
  attempts?: number | string | null;
  error?: string | null;
  received_at?: string | null;
  processed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  order_id?: string | null;
  shopify_order_id?: string | number | null;
  result?: Record<string, unknown> | string | null;
  payload?: Record<string, unknown> | null;
  raw?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type AifShopifyOrderListResponse = {
  ok?: true;
  items: AifShopifyOrderSummary[];
  count?: number;
  total?: number;
  totals?: Record<string, number | string>;
};

export type AifShopifyOrderDetail = {
  ok?: true;
  item?: AifShopifyOrderSummary;
  order?: AifShopifyOrderSummary;
  lines?: AifShopifyOrderLine[];
  orderLines?: AifShopifyOrderLine[];
  order_lines?: AifShopifyOrderLine[];
  refunds?: AifShopifyRefund[];
  refundLines?: AifShopifyRefundLine[];
  refund_lines?: AifShopifyRefundLine[];
  events?: AifShopifyOrderEvent[];
  [key: string]: unknown;
};

export function apiAifListShopifyOrders(options?: {
  limit?: number;
  search?: string;
  status?: string;
  from?: string;
  to?: string;
}) {
  const q = new URLSearchParams();
  q.set("limit", String(options?.limit || 100));
  if (options?.search?.trim()) q.set("q", options.search.trim());
  if (options?.status?.trim()) q.set("status", options.status.trim());
  if (options?.from) q.set("from", options.from);
  if (options?.to) q.set("to", options.to);
  return fetchAifJSON<AifShopifyOrderListResponse>(`/shopify/orders?${q.toString()}`);
}

export function apiAifGetShopifyOrder(id: string) {
  return fetchAifJSON<AifShopifyOrderDetail>(`/shopify/orders/${encodeURIComponent(id)}`);
}

export function apiAifListShopifyOrderEvents(options?: {
  limit?: number;
  status?: string;
  topic?: string;
}) {
  const q = new URLSearchParams();
  q.set("limit", String(options?.limit || 50));
  if (options?.status?.trim()) q.set("status", options.status.trim());
  if (options?.topic?.trim()) q.set("topic", options.topic.trim());
  return fetchAifJSON<{ ok?: true; items: AifShopifyOrderEvent[] }>(`/shopify/order-events?${q.toString()}`);
}

export const apiAifShopifyOrders = apiAifListShopifyOrders;
export const apiAifShopifyOrder = apiAifGetShopifyOrder;
export const apiAifShopifyOrderEvents = apiAifListShopifyOrderEvents;

// Shopify-rendelések: vezetői SMS-értesítés (admin beállítás, SMSLink).
export type AifShopifyOrderAlertSettings = {
  enabled: boolean;
  phone: string;
  updated_at?: string | null;
  updated_by?: string | null;
};
export type AifShopifyOrderAlertHistoryItem = {
  order_number: string;
  amount: string | number | null;
  currency_code: string;
  status: 'pending' | 'sending' | 'accepted' | 'failed' | 'unknown' | 'skipped';
  error?: string | null;
  created_at: string;
  completed_at?: string | null;
};
export type AifShopifyOrderAlertSettingsResponse = {
  ok: true;
  settings: AifShopifyOrderAlertSettings;
  provider: { configured: boolean; liveAllowed: boolean };
  history?: AifShopifyOrderAlertHistoryItem[];
};
export function apiAifGetShopifyOrderAlertSettings() {
  return fetchAifJSON<AifShopifyOrderAlertSettingsResponse>('/shopify/order-alerts/settings');
}
export function apiAifSaveShopifyOrderAlertSettings(settings: Pick<AifShopifyOrderAlertSettings,'enabled'|'phone'>) {
  return fetchAifJSON<AifShopifyOrderAlertSettingsResponse>('/shopify/order-alerts/settings', {
    method: 'PUT', body: JSON.stringify(settings),
  });
}



export type AifSellerTransferStatus = "pending" | "accepted" | "rejected" | "cancelled";
export type AifSellerTransfer = {
  id: string; saleId: string; lineId: string; saleNumber?: string | null;
  title: string; productCode?: string | null; brandName?: string | null;
  colorName?: string | null; size?: string | null; imageUrl?: string | null;
  fromActor: string; toActor: string; paymentActor?: string; status: AifSellerTransferStatus;
  transferKind?: "sale" | "money"; requestedBy?: string; approvalActor?: string;
  batchId?: string | null; lineIds?: string[]; lineCount?: number;
  isHistorical?: boolean;
  qty: number; listTotal: number; netTotal: number; discountTotal: number;
  paymentMethod: "cash" | "card" | "bank_transfer";
  soldAt: string; requestedAt: string; decidedAt?: string | null;
  senderNotificationPending?: boolean;
  reason?: string | null; decisionNote?: string | null;
};
export function apiAifSellerTransfers(options: { location: string }) {
  const q = new URLSearchParams({ location: options.location });
  return fetchAifJSON<{ ok: true; actor: string; items: AifSellerTransfer[] }>(`/shop-seller-transfers?${q.toString()}`);
}
export type AifSellerTransferPaymentCandidate = {
  lineId: string; saleId: string; saleNumber: string; soldAt: string;
  saleActor: string; paymentActor: string; paymentMethod: "cash" | "card" | "bank_transfer";
  qty: number; netTotal: number; title: string; productCode?: string | null;
  colorName?: string | null; size?: string | null; imageUrl?: string | null;
};
export function apiAifSellerTransferPaymentLines(options: { location: string; date: string }) {
  const query = new URLSearchParams({ location: options.location, date: options.date });
  return fetchAifJSON<{ ok: true; items: AifSellerTransferPaymentCandidate[] }>(`/shop-seller-transfers/payment-lines?${query.toString()}`);
}
export function apiAifCreateSellerTransfer(input:
  | { location: string; lineId: string; toActor: string; reason?: string; kind?: "sale" }
  | { location: string; kind: "money"; lineIds: string[]; fromActor: string; date: string; reason?: string }
) {
  return fetchAifJSON<{ ok: true; item: AifSellerTransfer }>("/shop-seller-transfers", { method: "POST", body: JSON.stringify(input) });
}
export function apiAifDecideSellerTransfer(id: string, input: { location: string; decision: "accept" | "reject" | "cancel"; note?: string }) {
  return fetchAifJSON<{ ok: true; item: AifSellerTransfer }>(`/shop-seller-transfers/${encodeURIComponent(id)}/decision`, { method: "POST", body: JSON.stringify(input) });
}
export function apiAifAcknowledgeSellerTransfer(id: string, input: { location: string }) {
  return fetchAifJSON<{ ok: true; item: AifSellerTransfer }>(`/shop-seller-transfers/${encodeURIComponent(id)}/sender-ack`, { method: "POST", body: JSON.stringify(input) });
}

export type AifShopSalePaymentMethod = "cash" | "card" | "bank_transfer" | "credit";
/** Receipt-level amounts in RON; never two sales or two stock movements. */
export type AifCashCardPayment = { cash: number; card: number };

export type AifRomaniaCounty = {
  code: string;
  name: string;
  sirutaCode?: string | null;
  sirutaJud?: number | null;
  priority?: number;
};

export type AifRomaniaLocality = {
  code: string;
  name: string;
  officialName?: string | null;
  countyCode: string;
  countyName: string;
  parentCode?: string | null;
  postalCode?: string | null;
  localityType?: number | null;
  adminLevel?: number | null;
  urbanRural?: number | null;
};

export function apiAifListRomaniaCounties() {
  return fetchAifJSON<{ ok: true; items: AifRomaniaCounty[] }>("/romania/counties");
}

export function apiAifListRomaniaLocalities(options: {
  countyCode: string;
  search?: string;
  limit?: number;
}) {
  const q = new URLSearchParams();
  q.set("county", options.countyCode);
  if (options.search?.trim()) q.set("q", options.search.trim());
  q.set("limit", String(options.limit || 1000));
  return fetchAifJSON<{ ok: true; items: AifRomaniaLocality[] }>(`/romania/localities?${q.toString()}`);
}

export type AifShopCustomer = {
  id: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  countryCode?: string | null;
  countyCode?: string | null;
  countyName?: string | null;
  localityCode?: string | null;
  localityName?: string | null;
  postalCode?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  formattedAddress?: string | null;
  notes?: string | null;
  creditLimit: number;
  isActive: boolean;
  openBalance: number;
  openSales: number;
  saleCount: number;
  yearPurchaseTotal?: number;
  lifetimePurchaseTotal?: number;
  lifetimePaidTotal?: number;
  lastSaleAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type AifShopCustomerSaleLineItem = {
  id: string;
  lineNo: number;
  variantId?: string | null;
  productTitle?: string | null;
  productCode?: string | null;
  barcode?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  subcategoryName?: string | null;
  colorName?: string | null;
  size?: string | null;
  imageUrl?: string | null;
  originalQuantity?: number;
  returnedQty?: number;
  quantity: number;
  listPrice: number;
  unitPrice: number;
  discountAmount: number;
  discountPercent: number;
  lineTotal: number;
  paidAmount?: number;
  dueAmount?: number;
  paymentSelectable?: boolean;
  paymentBlockReason?: string | null;
  payments?: Array<{
    method: string;
    amount: number;
    paidAt?: string | null;
  }>;
};

export type AifShopCustomerSaleHistoryItem = {
  id: string;
  saleNumber: string;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  actor?: string | null;
  soldAt: string;
  status: string;
  paymentStatus: string;
  saleType: string;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  lineCount: number;
  itemCount: number;
  saleYear?: number | null;
  hadReturns?: boolean;
  lineAllocatedPaidTotal?: number;
  unassignedPaidTotal?: number;
  linePaymentSelectable?: boolean;
  linePaymentBlockReason?: string | null;
  payments?: Array<{
    method: string;
    amount: number;
    paidAt?: string | null;
  }>;
  lines: AifShopCustomerSaleLineItem[];
};

export type AifShopCustomerPaymentAllocation = {
  saleId: string;
  saleNumber: string;
  soldAt?: string | null;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
};

export type AifShopCustomerPaymentMethod = "cash" | "card" | "bank_transfer";

export type AifShopCustomerPaymentLineAllocation = {
  saleId: string;
  saleLineId: string;
  saleNumber: string;
  productTitle?: string | null;
  productCode?: string | null;
  barcode?: string | null;
  quantity: number;
  amount: number;
  lineDueBefore: number;
  lineDueAfter: number;
};

export type AifShopCustomerPaymentHistoryItem = {
  id: string;
  amount: number;
  tenderedAmount?: number;
  changeAmount?: number;
  method: AifShopCustomerPaymentMethod | string;
  paidAt: string;
  actor?: string | null;
  reference?: string | null;
  note?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  allocations: AifShopCustomerPaymentAllocation[];
  lineAllocations?: AifShopCustomerPaymentLineAllocation[];
};

export type AifShopCustomerDetail = {
  ok: true;
  item: AifShopCustomer;
  summary: {
    year: number;
    yearPurchaseTotal: number;
    lifetimePurchaseTotal: number;
    lifetimePaidTotal: number;
    openBalance: number;
    openSales: number;
    saleCount: number;
    lastSaleAt?: string | null;
  };
  sales: AifShopCustomerSaleHistoryItem[];
  paymentCandidates?: AifShopCustomerSaleHistoryItem[];
  payments: AifShopCustomerPaymentHistoryItem[];
};

export type AifShopCustomerPaymentResult = {
  ok: true;
  duplicate?: boolean;
  payment: AifShopCustomerPaymentHistoryItem;
  item: AifShopCustomer;
  openBalance: number;
  tenderedAmount?: number;
  changeAmount?: number;
};

export function apiAifListShopCustomers(options?: { location?: string; search?: string; limit?: number }) {
  const q = new URLSearchParams();
  const location = aifShopCustomerLocation(options?.location);
  if (location) q.set("location", location);
  if (options?.search?.trim()) q.set("q", options.search.trim());
  q.set("limit", String(options?.limit || 60));
  return fetchAifJSON<{
    ok: true;
    location?: { id: string; code: string; name: string };
    items: AifShopCustomer[];
    count: number;
  }>(`/shop-customers?${q.toString()}`);
}

export function apiAifGetShopCustomer(
  id: string,
  options?: { location?: string; year?: number; salesLimit?: number; paymentsLimit?: number },
) {
  const q = new URLSearchParams();
  const location = aifShopCustomerLocation(options?.location);
  if (location) q.set("location", location);
  if (options?.year) q.set("year", String(options.year));
  if (options?.salesLimit) q.set("salesLimit", String(options.salesLimit));
  if (options?.paymentsLimit) q.set("paymentsLimit", String(options.paymentsLimit));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<AifShopCustomerDetail>(`/shop-customers/${encodeURIComponent(id)}${suffix}`);
}

export type AifShopCustomerInput = {
  location?: string;
  fullName: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  countryCode?: string | null;
  countyCode: string;
  localityCode: string;
  postalCode?: string | null;
  note?: string | null;
};

export function apiAifCreateShopCustomer(input: AifShopCustomerInput) {
  const location = aifShopCustomerLocation(input.location);
  return fetchAifJSON<{ ok: true; duplicate?: boolean; item: AifShopCustomer }>("/shop-customers", {
    method: "POST",
    body: JSON.stringify(location ? { ...input, location } : input),
  });
}

export function apiAifUpdateShopCustomer(id: string, input: AifShopCustomerInput) {
  const location = aifShopCustomerLocation(input.location);
  return fetchAifJSON<{ ok: true; item: AifShopCustomer }>(
    `/shop-customers/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(location ? { ...input, location } : input),
    },
  );
}

export type AifShopCustomerDeleteResult = {
  ok: true;
  mode: "deleted" | "archived";
  id: string;
  usage: {
    sales: number;
    payments: number;
    openBalance: number;
  };
};

export function apiAifDeleteShopCustomer(id: string, options?: { location?: string }) {
  const q = new URLSearchParams();
  const location = aifShopCustomerLocation(options?.location);
  if (location) q.set("location", location);
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<AifShopCustomerDeleteResult>(
    `/shop-customers/${encodeURIComponent(id)}${suffix}`,
    { method: "DELETE" },
  );
}

export function apiAifRecordShopCustomerPayment(
  id: string,
  input: {
    amount?: number;
    tenderedAmount?: number;
    method: AifShopCustomerPaymentMethod;
    location: string;
    items?: Array<{ saleId?: string; lineId: string }>;
    reference?: string | null;
    note?: string | null;
    idempotencyKey: string;
  },
) {
  return fetchAifJSON<AifShopCustomerPaymentResult>(
    `/shop-customers/${encodeURIComponent(id)}/payments`,
    {
      method: "POST",
      headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
      body: JSON.stringify(input),
    },
  );
}

export type AifShopCustomerSaleLineDiscountResult = {
  ok: true;
  unchanged?: boolean;
  saleId: string;
  lineId: string;
  discountPercent: number;
  discountAmount: number;
  unitPrice: number;
  lineTotal: number;
  saleSubtotal?: number;
  saleDiscountTotal?: number;
  saleTotal: number;
  paidTotal: number;
  balanceDue: number;
  paymentStatus: string;
  openBalance: number;
};

export function apiAifSetShopCustomerSaleLineDiscount(
  customerId: string,
  saleId: string,
  lineId: string,
  input: {
    location: string;
    discountPercent: number;
    note?: string | null;
  },
) {
  return fetchAifJSON<AifShopCustomerSaleLineDiscountResult>(
    `/shop-customers/${encodeURIComponent(customerId)}/sales/${encodeURIComponent(saleId)}/lines/${encodeURIComponent(lineId)}/discount`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
}

export type AifShopCustomerSaleDetachResult = {
  ok: true;
  mode: "detached_from_customer";
  customerId: string;
  saleId: string;
  saleNumber: string;
  item: AifShopCustomer;
  openBalance: number;
};

export function apiAifDetachShopCustomerSale(
  customerId: string,
  saleId: string,
  options?: { location?: string },
) {
  const q = new URLSearchParams();
  const location = aifShopCustomerLocation(options?.location);
  if (location) q.set("location", location);
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return fetchAifJSON<AifShopCustomerSaleDetachResult>(
    `/shop-customers/${encodeURIComponent(customerId)}/sales/${encodeURIComponent(saleId)}${suffix}`,
    { method: "DELETE" },
  );
}

export type AifShopSaleCatalogItem = {
  variantId: string;
  internalSku?: string | null;
  barcode?: string | null;
  productCode?: string | null;
  modelCode?: string | null;
  title: string;
  brandName?: string | null;
  categoryName?: string | null;
  subcategoryName?: string | null;
  gender?: string | null;
  colorName?: string | null;
  colorCode?: string | null;
  size?: string | null;
  imageUrl?: string | null;
  sellPrice: number;
  prpRon?: number | null;
  qty: number;
  reservedQty: number;
  availableQty: number;
  openingInventory?: boolean;
  openingInventoryId?: string | null;
  openingInventoryCode?: string | null;
  openingInventorySaleBridge?: boolean;
};

export type AifShopSaleCatalogResponse = {
  ok: true;
  location: { id: string; code: string; name: string };
  items: AifShopSaleCatalogItem[];
  count: number;
};

export type AifShopSaleResult = {
  cashCardPayment?: AifCashCardPayment | null;
  ok: true;
  duplicate?: boolean;
  saleId: string;
  saleNumber: string;
  status: "completed";
  paymentStatus: "paid" | "credit";
  saleType: "sale" | "credit";
  location: { id: string; code: string; name: string };
  subtotal: number;
  discountTotal: number;
  percentDiscountTotal?: number;
  extraDiscountAmount?: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  lineCount: number;
  itemCount: number;
  soldAt: string;
  voucher?: { code: string; used: number; balanceAfter: number; cashCollected: number };
};

export function apiAifShopSaleCatalog(options: {
  location: string;
  search?: string;
  limit?: number;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.search?.trim()) q.set("q", options.search.trim());
  q.set("limit", String(options.limit || 60));
  return fetchAifJSON<AifShopSaleCatalogResponse>(`/shop-sales/catalog?${q.toString()}`, options.search?.trim() ? { cache: "no-store" } : undefined);
}



export type AifShopStockOverviewItem = AifShopSaleCatalogItem & {
  updatedAt?: string | null;
  lowStock?: boolean;
};

export type AifShopStockOverviewResponse = {
  ok: true;
  location: { id: string; code: string; name: string };
  complete?: boolean;
  summary: {
    variantCount: number;
    totalQty: number;
    reservedQty: number;
    availableQty: number;
    retailValue: number;
    lowStockVariants: number;
  };
  items: AifShopStockOverviewItem[];
  count: number;
};

export function apiAifShopStockOverview(options: {
  location: string;
  search?: string;
  limit?: number;
  full?: boolean;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.search?.trim()) q.set("q", options.search.trim());
  if (options.full) q.set("full", "1");
  else q.set("limit", String(options.limit || 600));
  return fetchAifJSON<AifShopStockOverviewResponse>(`/shop-operations/stock?${q.toString()}`, options.search?.trim() ? { cache: "no-store" } : undefined);
}

export type AifShopDailyPaymentItem = {
  method: string;
  label: string;
  amount: number;
  transactions: number;
  customerPaymentAmount?: number;
  customerPaymentTransactions?: number;
};

/** Read-only cross-seller credit/late-payment trace; never part of financial totals. */
export type AifSettlementAttributionItem = {
  id: string;
  saleId: string;
  saleNumber: string;
  customerPaymentId: string | null;
  originalActor: string | null;
  receiptActor: string | null;
  saleType: string;
  paymentRowActors: string[];
  soldAt: string;
  paidAt: string;
  issueDate: string;
  paidDate: string;
  method: string;
  amount: number;
  lines: Array<{ lineId: string; title: string; productCode?: string | null; size?: string | null; colorName?: string | null; qty: number; amount: number; dueAfter: number }>;
  unallocatedAmount: number;
  warnings: string[];
};

export type AifSettlementAttributionResponse = {
  ok: true;
  from: string;
  to: string;
  employee: string | null;
  location: { id: string; code: string; name: string };
  truncated: boolean;
  items: AifSettlementAttributionItem[];
};

export function apiAifSettlementAttribution(input: { location: string; from: string; to: string; employee?: string; signal?: AbortSignal }) {
  const q = new URLSearchParams({location: input.location, from: input.from, to: input.to});
  if (input.employee?.trim()) q.set("employee", input.employee.trim());
  return fetchAifJSON<AifSettlementAttributionResponse>(`/shop-operations/settlement-attribution?${q.toString()}`, { cache:"no-store", signal:input.signal });
}

// Shared by the daily receipt and its product rows. Values refer to the whole
// document, even when an exchange has multiple outgoing product rows.
type AifDailyExchangeInfo = {
  exchangeReturnOnly?: boolean;
  returnedQty?: number;
  returnedLineCount?: number;
  replacementLineCount?: number;
  returnCredit?: number;
  replacementTotal?: number;
  exchangeDifference?: number;
  settlementDirection?: string | null;
  settlementMethod?: string | null;
  settlementAmount?: number;
  voucherRestored?: number;
  creditReturn?: boolean;
};

export type AifShopDailyProductItem = AifDailyExchangeInfo & {
  barcode?: string | null;
  cashCardPayment?: AifCashCardPayment | null;
  settlementOriginalActor?: string | null;
  settlementReceiptActor?: string | null;
  settlementApproximate?: boolean;
  /** Credit-origin rows never become original-day cash sales after settlement. */
  dailyCategory?: "credit" | "sale" | "settlement" | "exchange";
  /** Snapshot at the end of the selected Europe/Bucharest day. */
  historyDate?: string | null;
  historyComplete?: boolean;
  currentBalanceDue?: number | null;
  currentPaymentStatus?: string | null;
  currentLastPaymentAt?: string | null;

  key: string;
  lineId?: string | null;
  saleId?: string | null;
  saleNumber?: string | null;
  soldAt?: string | null;
  originalSoldAt?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  paymentStatus?: string | null;
  balanceDue?: number;
  saleType?: string | null;
  recordType?: "sale" | "exchange" | string;
  title: string;
  productCode?: string | null;
  brandName?: string | null;
  subcategoryName?: string | null;
  colorName?: string | null;
  size?: string | null;
  imageUrl?: string | null;
  qty: number;
  listPrice?: number;
  unitPrice?: number;
  listTotal?: number;
  discountPercent?: number;
  revenue: number;
  netTotal?: number;
  discountTotal: number;
  transactions: number;
  paymentLabel?: string | null;
  settlementPartial?: boolean;
  returnedLaterQty?: number;
  returnedLaterAt?: string | null;
  paidLaterAt?: string | null;
  stockEffect?: number;
  /** Source and target employees for accepted salesperson reallocations. */
  transferredFrom?: string | null;
  transferredTo?: string | null;
  transferId?: string | null;
  /** Money-only corrections are separate from physical product attribution. */
  moneyTransferredFrom?: string | null;
  moneyTransferredTo?: string | null;
  moneyTransferDecidedAt?: string | null;
};



export type AifShopSaleLineNoteItem = {
  id: string;
  lineId: string;
  saleId: string;
  note: string;
  actor?: string | null;
  actorRole?: string | null;
  createdAt?: string | null;
};

export type AifShopSaleLineNoteThread = {
  lineId: string;
  saleId: string;
  lineNo: number;
  saleNumber?: string | null;
  soldAt?: string | null;
  saleActor?: string | null;
  saleNote?: string | null;
  notes: AifShopSaleLineNoteItem[];
};

export function apiAifShopSaleLineNotes(options: { location: string; lineIds: string[] }) {
  return fetchAifJSON<{ ok: true; count: number; threads: AifShopSaleLineNoteThread[] }>(
    "/shop-sale-line-notes/query",
    {
      method: "POST",
      body: JSON.stringify({ location: options.location, lineIds: options.lineIds }),
    },
  );
}

export function apiAifCreateShopSaleLineNote(input: { location: string; lineId: string; note: string }) {
  return fetchAifJSON<{ ok: true; item: AifShopSaleLineNoteItem }>(
    "/shop-sale-line-notes",
    {
      method: "POST",
      body: JSON.stringify({ location: input.location, lineId: input.lineId, note: input.note }),
    },
  );
}

export function apiAifDeleteShopSaleLineNote(input: { location: string; noteId: string }) {
  const q = new URLSearchParams();
  q.set("location", input.location);
  return fetchAifJSON<{
    ok: true;
    deleted: true;
    id: string;
    lineId: string;
    saleId: string;
    deletedBy?: string | null;
    deletedAt?: string | null;
  }>(`/shop-sale-line-notes/${encodeURIComponent(input.noteId)}?${q.toString()}`, {
    method: "DELETE",
  });
}

export type AifShopSaleDetailPayment = {
  method: string;
  label: string;
  amount: number;
  paidAt?: string | null;
};

export type AifShopSaleDetailLine = {
  id: string;
  lineNo: number;
  variantId?: string | null;
  productTitle?: string | null;
  productCode?: string | null;
  barcode?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  subcategoryName?: string | null;
  colorName?: string | null;
  colorHex?: string | null;
  size?: string | null;
  imageUrl?: string | null;
  quantity: number;
  listPrice: number;
  unitPrice: number;
  discountAmount: number;
  discountPercent: number;
  lineTotal: number;
  paymentMethod?: "cash" | "card" | string | null;
};

export type AifShopSaleDetailResponse = {
  historyDate?: string | null;
  historyComplete?: boolean;
  currentBalanceDue?: number | null;
  currentPaymentStatus?: string | null;
  ok: true;
  recordType: "sale" | "exchange" | string;
  id: string;
  saleNumber: string;
  soldAt?: string | null;
  actor?: string | null;
  status?: string | null;
  paymentStatus?: string | null;
  saleType?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  note?: string | null;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  lineCount: number;
  itemCount: number;
  paymentLabel: string;
  payments: AifShopSaleDetailPayment[];
  lines: AifShopSaleDetailLine[];
  returnedLine?: AifShopSaleDetailLine | null;
  returnedLines?: AifShopSaleDetailLine[];
  exchange?: {
    returnedQty: number;
    returnCredit: number;
    replacementTotal: number;
    difference: number;
    settlementDirection?: string | null;
    settlementMethod?: string | null;
    settlementAmount: number;
    voucherRestored?: number;
    creditReturn?: boolean;
  } | null;
  location: { id: string; code: string; name: string };
};

export type AifShopDailySaleItem = AifDailyExchangeInfo & {
  cashCardPayment?: AifCashCardPayment | null;
  /** Credit-origin rows never become original-day cash sales after settlement. */
  dailyCategory?: "credit" | "sale" | "settlement" | "exchange";
  /** Snapshot at the end of the selected Europe/Bucharest day. */
  historyDate?: string | null;
  historyComplete?: boolean;
  currentBalanceDue?: number | null;
  currentPaymentStatus?: string | null;
  currentLastPaymentAt?: string | null;

  id: string;
  saleNumber: string;
  soldAt?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  paymentStatus: string;
  saleType: string;
  lineCount: number;
  itemCount: number;
  paymentLabel: string;
  recordType?: "sale" | "exchange" | string;
};

export type AifShopDailySummaryResponse = {
  history?: { version: string; date: string; basis: "selected_day_end"; complete: boolean; warnings: string[] };
  ok: true;
  generatedAt: string;
  date: string;
  employee: string;
  location: { id: string; code: string; name: string };
  summary: {
    /** Az adott napon létrejött eladások forgalma. Az átlagkosár továbbra is ebből számolódik. */
    revenue: number;
    salesRevenue?: number;
    /** Az adott napon ténylegesen befolyt összeg, a korábbi tartozások aznapi rendezésével együtt. */
    collectedTotal?: number;
    /** A collectedTotal azon része, amely korábbi hiteles vásárlások aznapi rendezése. */
    customerPaymentTotal?: number;
    voucherIssuedTotal?: number;
    voucherRedeemedTotal?: number;
    voucherIssues?: Array<{method:string;amount:number;count:number}>;
    /** Kedvezmény előtti érték: aznapi eladások + rendezett korábbi termékek eredeti ára. */
    grossCollectedTotal?: number;
    /** Kedvezmény az aznapi eladásokon és a rendezett korábbi hitelsorokon. */
    collectedDiscountTotal?: number;
    /** Kifejezetten a korábbi hitelek rendezéséhez tartozó kedvezmény. */
    settlementDiscountTotal?: number;
    salesBeforeDiscount: number;
    transactions: number;
    itemsSold: number;
    averageBasket: number;
    discountTotal: number;
    paidTotal: number;
    /** Selected day's issue cohort: unpaid at the end of that day. */
    unpaidTotal: number;
    unpaidSales: number;
    /** Current balances of the SAME daily cohort, not the whole client register. */
    currentUnpaidTotal?: number;
    currentUnpaidSales?: number;
    creditSales?: number;
    customerSales: number;
    firstSaleAt?: string | null;
    lastSaleAt?: string | null;
  };
  payments: AifShopDailyPaymentItem[];
  products: AifShopDailyProductItem[];
  productLines?: AifShopDailyProductItem[];
  sales: AifShopDailySaleItem[];
};

/** Letöltendő, valódi PDF. A szerver ellenőrzi a szerepkört és az üzletet. */
export function apiAifShopDailyAuditPdfUrl(options: {
  location: string;
  date: string;
  from?: string;
  to?: string;
  scope: "mine" | "all";
  employee?: string;
  handoverId?: string;
  mode?: "summary" | "full";
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.from && options.to) {
    q.set("from", options.from);
    q.set("to", options.to);
  } else q.set("date", options.date);
  if (options.mode) q.set("mode", options.mode);
  if (options.scope === "all" && options.employee?.trim()) q.set("employee", options.employee.trim());
  if (options.scope === "mine" && options.handoverId?.trim()) q.set("handoverId", options.handoverId.trim());
  return `${AIF_BASE}/shop-audit/${options.scope}.pdf?${q.toString()}`;
}

/** Napi vagy időszaki Excel export, egyetlen munkafüzetben, az eredeti audit-oszlopokkal. */
export function apiAifShopDailyAuditExcelUrl(options: {
  location: string;
  date: string;
  from?: string;
  to?: string;
  scope: "mine" | "all";
  employee?: string;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.from && options.to) {
    q.set("from", options.from);
    q.set("to", options.to);
  } else q.set("date", options.date);
  if (options.scope === "all" && options.employee?.trim()) q.set("employee", options.employee.trim());
  return `${AIF_BASE}/shop-audit/${options.scope}.xlsx?${q.toString()}`;
}

/** Letöltés ellenőrzött HTTP-válasszal; jogosultsági hibát nem mentünk .xlsx néven. */
export async function apiAifDownloadShopDailyAuditExcel(options: {
  location: string;
  date: string;
  from?: string;
  to?: string;
  scope: "mine" | "all";
  employee?: string;
}) {
  const response = await fetch(apiAifShopDailyAuditExcelUrl(options), {
    credentials: "include",
    headers: { Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
    cache: "no-store",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(String(data?.error || data?.message || `Az Excel export sikertelen (HTTP ${response.status}).`));
  }
  const mime = String(response.headers.get("Content-Type") || "").toLowerCase();
  if (!mime.includes("spreadsheetml.sheet")) throw new Error("A szerver nem Excel fájlt adott vissza.");
  const blob = await response.blob();
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  // Emberi, Windows-kompatibilis fájlnév, belső üzletkódok nélkül.
  // A letöltött Excel tartalmát és szerkezetét ez nem módosítja.
  const locationCode = String(options.location || "").trim().toLowerCase();
  const locationName = locationCode === "main_warehouse"
    ? "Csíkszereda"
    : locationCode === "magazin_targu_secuiesc"
      ? "Kézdivásárhely"
      : "Üzlet";
  const from = options.from || options.date;
  const to = options.to || options.date;
  const cleanDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.replace(/-/g, ".") : "Dátum nélkül";
  const dateLabel = from===to ? cleanDate(from) : `${cleanDate(from)} - ${cleanDate(to)}`;
  const employeeLabel = String(options.employee || "").trim()
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const filenameParts = ["Auditnapló", locationName];
  if (employeeLabel) filenameParts.push(employeeLabel);
  filenameParts.push(dateLabel);
  link.href = url;
  link.download = `${filenameParts.join(" - ")}.xlsx`;
  link.style.display = "none";
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

export function apiAifShopDailySummary(options: {
  location: string;
  date?: string;
  employee?: string;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.date) q.set("date", options.date);
  if (options.employee?.trim()) q.set("employee", options.employee.trim());
  return fetchAifJSON<AifShopDailySummaryResponse>(`/shop-operations/daily-summary?${q.toString()}`);
}


export function apiAifShopSaleDetail(options: {
  location: string;
  id: string;
  asOfDate?: string | null;
  recordType?: "sale" | "exchange" | string;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.recordType) q.set("recordType", options.recordType);
  if (options.asOfDate) q.set("asOfDate", options.asOfDate);
  return fetchAifJSON<AifShopSaleDetailResponse>(
    `/shop-operations/sale-detail/${encodeURIComponent(options.id)}?${q.toString()}`,
  );
}

// V25: Normál, kifizetett bolti bizonylat könyvelt fizetési módjának
// ellenőrzött javítása. A készletet és az eladási összeget nem módosítja.
export type AifShopSalePaymentMethodCorrectionResult = {
  ok: true;
  saleId: string;
  saleNumber: string;
  workDate: string;
  fromMethod: "cash" | "card";
  toMethod: "cash" | "card";
  amount: number;
  lineCount: number;
  affectedLineCount: number;
  saleLineId: string;
  itemCount: number;
  correctedAt: string;
};

export function apiAifCorrectShopSalePaymentMethod(options: {
  location: string;
  saleId: string;
  lineId: string;
  expectedMethod: "cash" | "card";
  paymentMethod: "cash" | "card";
}) {
  return fetchAifJSON<AifShopSalePaymentMethodCorrectionResult>(
    `/shop-sales/${encodeURIComponent(options.saleId)}/payment-method`, {
      method: "PATCH",
      body: JSON.stringify({
        location: options.location,
        lineId: options.lineId,
        expectedMethod: options.expectedMethod,
        paymentMethod: options.paymentMethod,
      }),
    }
  );
}

export function apiAifAdminCorrectedShopPaymentLines(options: {
  location: string; from: string; to: string;
}) {
  const q = new URLSearchParams({ location: options.location, from: options.from, to: options.to });
  return fetchAifJSON<{ ok: true; methods: Record<string, "cash" | "card"> }>(
    `/admin/shop-payment-line-methods?${q.toString()}`,
    { cache: "no-store" }
  );
}

export type AifShopShiftPaymentItem = {
  method: string;
  label: string;
  amount: number;
  salesAmount: number;
  customerPaymentAmount: number;
  exchangeAmount?: number;
  voucherIssueAmount?: number;
  voucherIssueTransactions?: number;
  transactions: number;
  customerPaymentTransactions: number;
  exchangeTransactions?: number;
};

export type AifShopShiftSnapshot = {
  fromAt?: string | null;
  toAt?: string | null;
  actor?: string | null;
  shiftStartAt?: string | null;
  openingCash?: number | null;
  openingCashSource?: "day_start" | "shift_handover" | string | null;
  revenue: number;
  salesBeforeDiscount: number;
  transactions: number;
  itemsSold: number;
  averageBasket: number;
  discountTotal: number;
  paidTotal: number;
  unpaidTotal: number;
  unpaidSales: number;
  customerSales: number;
  voucherIssuedTotal?: number;
  voucherRedeemedTotal?: number;
  firstSaleAt?: string | null;
  lastSaleAt?: string | null;
  payments: AifShopShiftPaymentItem[];
  receipts: Record<string, AifShopShiftPaymentItem>;
};

export type AifShopShiftHandover = {
  id: string;
  status: "pending" | "accepted" | "cancelled" | string;
  date?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  fromActor: string;
  toActor: string;
  shiftStartAt?: string | null;
  cutoffAt?: string | null;
  expectedCash: number;
  countedCash?: number | null;
  cashDifference?: number | null;
  note?: string | null;
  acceptanceNote?: string | null;
  snapshot: {
    version?: number;
    createdAt?: string | null;
    workDate?: string | null;
    fromActor?: string | null;
    toActor?: string | null;
    openingCash?: number;
    newCashDuringShift?: number;
    expectedCash?: number;
    shift?: AifShopShiftSnapshot;
    day?: AifShopShiftSnapshot;
    [key: string]: unknown;
  };
  createdAt?: string | null;
  acceptedAt?: string | null;
  acceptedBy?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
};

export type AifShopShiftDayEmployee = AifShopShiftSnapshot & { name: string };

export type AifShopShiftHandoverPreview = {
  canCreate: boolean;
  reason?: string | null;
  fromActor?: string | null;
  shiftStartAt?: string | null;
  cutoffAt?: string | null;
  openingCash: number;
  newCashDuringShift: number;
  expectedCash: number;
  shift?: AifShopShiftSnapshot | null;
  day?: AifShopShiftSnapshot | null;
};

export type AifShopDayClosure = {
  id: string;
  date?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  actor: string;
  expectedCash: number;
  countedCash: number;
  cashDifference: number;
  note?: string | null;
  snapshot?: Record<string, unknown> | null;
  closedAt?: string | null;
  createdAt?: string | null;
};

export type AifAdminShopShiftRepairPreview = {
  ok: true;
  generatedAt: string;
  workDate: string;
  location: { id: string; code: string; name: string };
  closure: AifShopDayClosure | null;
  pending: AifShopShiftHandover | null;
  latestAccepted: AifShopShiftHandover | null;
  employees: Array<{ name: string }>;
  postCloseActivityCount: number;
  canRepair: boolean;
  reason?: string | null;
};

export type AifAdminShopShiftRepairResult = {
  ok: true;
  item: AifShopShiftHandover;
  auditId?: string | null;
  repairedAt?: string | null;
};

export type AifShopCashMovementType = "manager_handover" | "bank_deposit";
export type AifShopCashMovementStatus = "pending" | "confirmed" | "rejected" | "cancelled" | string;

export type AifShopCashMovement = {
  id: string;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  type: AifShopCashMovementType | string;
  status: AifShopCashMovementStatus;
  amount: number;
  requestedBy: string;
  requestedAt?: string | null;
  reference?: string | null;
  note?: string | null;
  handoverFromDate?: string | null;
  handoverToDate?: string | null;
  coveredDayCount?: number;
  /** Null for historical continuous periods, explicit dates for new handovers. */
  handoverSelectedDates?: string[] | null;
  handoverSelectionMode?: "selected_days" | "legacy_interval" | string;
  grossSales?: number | null;
  discountTotal?: number | null;
  netSales?: number | null;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
  effectiveAt?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  createdAt?: string | null;
};

export type AifShopCashHandoverDay = {
  date: string;
  amount: number;
  /** Napi, csak készpénzes bruttó érték (az új naplistás nézetben nem halmozott). */
  grossSales?: number;
  /** Az adott nap készpénzbevételéhez tartozó kedvezmény. */
  discountTotal?: number;
  /** Az adott nap készpénzes nettó bevétele. */
  netSales?: number;
  closed: boolean;
  closingCash?: number | null;
  closedAt?: string | null;
  closedBy?: string | null;
  status: "available" | "pending" | "confirmed" | string;
  /** True only if the server says this individual day may be selected. */
  selectable?: boolean;
  dailyCashAmount?: number;
};

export type AifShopCashHandoverPlan = {
  lastConfirmedTo?: string | null;
  lastExplicitTo?: string | null;
  suggestedAfterDate?: string | null;
  selectedAfterDate?: string | null;
  earliestActivityDate?: string | null;
  confirmedHandoverDates?: string[];
  pendingHandoverDates?: string[];
  earliestSelectableDate?: string | null;
  lastLegacyConfirmedTo?: string | null;
  latestPendingTo?: string | null;
  dailyAmountsNotCumulative?: boolean;
  mode?: "selected_days" | string;
  nextFrom: string;
  today: string;
  pending?: AifShopCashMovement | null;
  days: AifShopCashHandoverDay[];
};

export type AifShopCashBalance = {
  at: string;
  baselineType: "day_closure" | "shift_handover" | "day_start" | string;
  baselineAt?: string | null;
  baselineCash: number;
  saleCash: number;
  voucherCash?: number;
  customerCash: number;
  exchangeCash: number;
  confirmedOut: number;
  pendingOut: number;
  pendingCount: number;
  availableCash: number;
  closure?: AifShopDayClosure | null;
};

export type AifShopCashOverview = {
  ok: true;
  generatedAt: string;
  historyMonth?: string;
  location: { id: string; code: string; name: string };
  balance: AifShopCashBalance;
  handoverPlan?: AifShopCashHandoverPlan | null;
  /** Non-contiguous, read-only plan; only this may drive the new day picker. */
  handoverSelectionPlan?: AifShopCashHandoverPlan | null;
  handoverSelectionError?: string | null;
  managerHandoverHistory?: AifShopCashMovement[];
  handoverHistoryMonths?: string[];
  pendingManagerHandovers: AifShopCashMovement[];
  movements: AifShopCashMovement[];
  closures: AifShopDayClosure[];
  todayClosure?: AifShopDayClosure | null;
};

export type AifShopShiftDayOverview = {
  ok: true;
  generatedAt: string;
  date: string;
  location: { id: string; code: string; name: string };
  totals: AifShopShiftSnapshot;
  employees: AifShopShiftDayEmployee[];
  handovers: AifShopShiftHandover[];
  handoverPreview?: (AifShopShiftHandoverPreview & { cashBalance?: AifShopCashBalance | null }) | null;
  dayClosure?: AifShopDayClosure | null;
  cashBalance?: AifShopCashBalance | null;
};

export function apiAifAdminShopShiftRepairPreview(location: string, workDate?: string) {
  const q = new URLSearchParams();
  q.set("location", location);
  if (workDate) q.set("date", workDate);
  return fetchAifJSON<AifAdminShopShiftRepairPreview>(`/admin/shop-shifts/repair-preview?${q.toString()}`);
}

export function apiAifAdminRepairShopDayClosure(input: {
  location: string;
  toActor: string;
  workDate?: string;
}) {
  return fetchAifJSON<AifAdminShopShiftRepairResult>("/admin/shop-shifts/repair-day-closure", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifShopShiftEmployees(options: { location: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  return fetchAifJSON<{
    ok: true;
    location: { id: string; code: string; name: string };
    items: Array<{ name: string; current?: boolean }>;
  }>(`/shop-shifts/employees?${q.toString()}`);
}

export function apiAifShopShiftPending(options: { location: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  return fetchAifJSON<{
    ok: true;
    actor: string;
    location: { id: string; code: string; name: string };
    incoming: AifShopShiftHandover | null;
    outgoing: AifShopShiftHandover | null;
    items: AifShopShiftHandover[];
  }>(`/shop-shifts/pending?${q.toString()}`);
}

export function apiAifShopShiftDayOverview(options: { location: string; date?: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.date) q.set("date", options.date);
  return fetchAifJSON<AifShopShiftDayOverview>(`/shop-shifts/day-overview?${q.toString()}`);
}

export function apiAifCreateShopShiftHandover(input: {
  location: string;
  toActor: string;
  note?: string | null;
}) {
  return fetchAifJSON<{ ok: true; item: AifShopShiftHandover }>("/shop-shifts/handovers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifAcceptShopShiftHandover(
  id: string,
  input: { countedCash: number; note?: string | null },
) {
  return fetchAifJSON<{ ok: true; item: AifShopShiftHandover }>(
    `/shop-shifts/handovers/${encodeURIComponent(id)}/accept`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function apiAifCancelShopShiftHandover(id: string) {
  return fetchAifJSON<{ ok: true; item: AifShopShiftHandover }>(
    `/shop-shifts/handovers/${encodeURIComponent(id)}/cancel`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export type AifFinancialNoteItem = {
  id: string;
  kind: "day_close" | "cash_movement" | "shift_handover" | "shift_acceptance" | "customer_payment" | string;
  date?: string | null;
  happenedAt?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  actor?: string | null;
  amount?: number | null;
  status?: string | null;
  reference?: string | null;
  note?: string | null;
  meta?: string | null;
};

export function apiAifFinancialNotes(options: {
  from: string;
  to: string;
  location?: string;
  employee?: string;
}) {
  const q = new URLSearchParams();
  q.set("from", options.from);
  q.set("to", options.to);
  if (options.location && options.location !== "all") q.set("location", options.location);
  if (options.employee?.trim()) q.set("employee", options.employee.trim());
  return fetchAifJSON<{
    ok: true;
    from: string;
    to: string;
    location: string;
    employee?: string | null;
    count: number;
    items: AifFinancialNoteItem[];
  }>(`/admin/financial-notes?${q.toString()}`);
}

// Közös pénzügyi megjegyzések az adott üzlet kiválasztott üzleti napjára.
// A szerver a bejelentkezett bolti munkamenet helyét érvényesíti.
export function apiAifShopFinancialNotes(options: { location: string; date: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  q.set("date", options.date);
  return fetchAifJSON<{
    ok: true;
    date: string;
    location: string;
    count: number;
    items: AifFinancialNoteItem[];
  }>(`/shop-cash/financial-notes?${q.toString()}`);
}

export function apiAifAddShopFinancialNote(input: { location: string; date: string; note: string }) {
  return fetchAifJSON<{ ok: true; item: AifFinancialNoteItem }>("/shop-cash/financial-notes", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifShopCashOverview(options: { location: string; limit?: number; month?: string; handoverAfterDate?: string | null }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.limit) q.set("limit", String(options.limit));
  if (options.month) q.set("month", options.month);
  if (options.handoverAfterDate) q.set("handoverAfterDate", options.handoverAfterDate);
  return fetchAifJSON<AifShopCashOverview>(`/shop-cash/overview?${q.toString()}`);
}

export function apiAifCloseShopDay(input: {
  location: string;
  countedCash: number;
  workDate?: string;
  note?: string | null;
}) {
  return fetchAifJSON<{ ok: true; item: AifShopDayClosure }>("/shop-shifts/day-close", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifCreateShopCashMovement(input: {
  location: string;
  type: AifShopCashMovementType;
  amount?: number;
  handoverAfterDate?: string | null;
  handoverToDate?: string | null; // Retained only for older clients.
  /** The chosen calendar dates, and no days between them. */
  handoverSelectedDates?: string[];
  reference?: string | null;
  note?: string | null;
  idempotencyKey: string;
}) {
  return fetchAifJSON<{
    ok: true;
    duplicate?: boolean;
    item: AifShopCashMovement;
    balance?: AifShopCashBalance;
  }>("/shop-cash/movements", {
    method: "POST",
    headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
    body: JSON.stringify(input),
  });
}

export function apiAifConfirmShopCashMovement(id: string) {
  return fetchAifJSON<{ ok: true; item: AifShopCashMovement; balance?: AifShopCashBalance }>(
    `/shop-cash/movements/${encodeURIComponent(id)}/confirm`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function apiAifRejectShopCashMovement(id: string, note?: string | null) {
  return fetchAifJSON<{ ok: true; item: AifShopCashMovement }>(
    `/shop-cash/movements/${encodeURIComponent(id)}/reject`,
    { method: "POST", body: JSON.stringify({ note: note || null }) },
  );
}

export function apiAifCancelShopCashMovement(id: string) {
  return fetchAifJSON<{ ok: true; item: AifShopCashMovement }>(
    `/shop-cash/movements/${encodeURIComponent(id)}/cancel`,
    { method: "POST", body: JSON.stringify({}) },
  );
}


export type AifShopReservationLine = {
  id: string;
  variantId: string;
  quantity: number;
  unitPrice: number;
  title: string;
  productCode?: string | null;
  barcode?: string | null;
  brandName?: string | null;
  colorName?: string | null;
  size?: string | null;
  imageUrl?: string | null;
};

export type AifShopReservation = {
  id: string;
  reservationNumber: string;
  status: "active" | "fulfilled" | "released" | "cancelled" | string;
  expiresOn?: string | null;
  customer: { id: string; name: string; phone?: string | null };
  createdBy?: string | null;
  fulfilledBy?: string | null;
  releasedBy?: string | null;
  fulfilledSaleId?: string | null;
  note?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  fulfilledAt?: string | null;
  releasedAt?: string | null;
  totalQty: number;
  totalValue: number;
  fulfilledTotal?: number;
  fulfilledDiscountTotal?: number;
  lines: AifShopReservationLine[];
};

export function apiAifShopReservations(options: {
  location: string;
  mode?: "active" | "history";
  month?: string;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  q.set("mode", options.mode || "active");
  if (options.month) q.set("month", options.month);
  return fetchAifJSON<{
    ok: true;
    location: { id: string; code: string; name: string };
    items: AifShopReservation[];
    count: number;
  }>(`/shop-reservations?${q.toString()}`);
}

export function apiAifCreateShopReservation(input: {
  location: string;
  customerId?: string | null;
  expiresOn: string;
  note?: string | null;
  lines: Array<{ variantId: string; quantity: number }>;
}) {
  return fetchAifJSON<{ ok: true; item: AifShopReservation }>("/shop-reservations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifUpdateShopReservationExpiry(
  id: string,
  input: { location: string; expiresOn: string; note?: string | null },
) {
  return fetchAifJSON<{
    ok: true;
    item: AifShopReservation | null;
    previousExpiresOn?: string | null;
    expiresOn: string;
  }>(
    `/shop-reservations/${encodeURIComponent(id)}/expires-on`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
}

export function apiAifReleaseShopReservation(
  id: string,
  input: { location: string; note?: string | null },
) {
  return fetchAifJSON<{ ok: true; id: string; status: "released" }>(
    `/shop-reservations/${encodeURIComponent(id)}/release`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export type AifReservationDiscountChoice = {
  lineId: string;
  quantity: number;
  expectedListPrice: number;
  mode: "percent" | "amount";
  value: number;
};
export type AifReservationDiscountPricing = {
  version: 1;
  lines: AifReservationDiscountChoice[];
  expectedTotal: number;
};

export async function apiAifFulfillShopReservation(
  id: string,
  input: {
    location: string;
    paymentMethod: AifShopSalePaymentMethod | "cash_card";
    cashCardPayment?: AifCashCardPayment;
    customerId?: string | null;
    note?: string | null;
    idempotencyKey: string;
    discountPricing?: AifReservationDiscountPricing;
  },
) {
  if (input.paymentMethod === "cash_card" && (!input.discountPricing || !input.cashCardPayment)) {
    throw new Error("A vegyes fizetéshez jóváhagyott bontás szükséges.");
  }
  const result = await fetchAifJSON<AifShopSaleResult & {
    reservationId: string;
    reservationNumber?: string;
    attributedTo?: string;
    fulfilledBy?: string;
    discountPricingVersion?: 1;
  }>(
    `/shop-reservations/${encodeURIComponent(id)}/${input.discountPricing ? "fulfill-priced" : "fulfill"}`,
    {
      method: "POST",
      headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
      body: JSON.stringify(input),
    },
  );
  if (!result || result.ok !== true || result.reservationId !== id) {
    throw new Error("A félretett termék eladásának visszaigazolása hiányos. Ellenőrizd az előzményeket.");
  }
  if (input.discountPricing && (result.discountPricingVersion !== 1 ||
      Math.round(Number(result.total) * 100) !== Math.round(input.discountPricing.expectedTotal * 100))) {
    throw new Error("A végösszeg visszaigazolása eltér. Ne rögzítsd újra, ellenőrizd az előzményeket.");
  }
  if (input.paymentMethod === "cash_card" && (!result.cashCardPayment ||
      result.cashCardPayment.cash !== input.cashCardPayment?.cash || result.cashCardPayment.card !== input.cashCardPayment?.card)) {
    throw new Error("A fizetési bontás visszaigazolása eltér. Ne rögzítsd újra, ellenőrizd az előzményeket.");
  }
  return result;
}

export type AifShopIncomingLine = {
  id: string;
  variantId: string;
  lineNo: number;
  qty: number;
  title: string;
  productCode?: string | null;
  barcode?: string | null;
  brandName?: string | null;
  colorName?: string | null;
  size?: string | null;
  imageUrl?: string | null;
  received: boolean;
  receivedAt?: string | null;
  receivedBy?: string | null;
  stockApplied?: boolean;
};

export type AifShopIncomingDocument = {
  id: string;
  documentNumber: string;
  status: string;
  sourceLocation: { id: string; name: string };
  targetLocation: { id: string; name: string };
  actor?: string | null;
  note?: string | null;
  uitCode?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  closedAt?: string | null;
  inventoryMode: "in_transit_until_received" | "legacy_immediate_target_stock" | string;
  canReceive: boolean;
  fullyReceived: boolean;
  receivedCount: number;
  lineCount: number;
  totalQty: number;
  totalValue: number;
  currencyCode: string;
  lines: AifShopIncomingLine[];
};

export type AifShopIncomingHistoryItem = {
  id: string;
  receivedAt?: string | null;
  receivedBy?: string | null;
  qty: number;
  lineValue: number | null;
  currencyCode: string;
  stockApplied: boolean;
  document: {
    id: string;
    documentNumber: string;
    documentDate?: string | null;
    receptionId?: string | null;
    receptionAvizNumber?: string | null;
    receptionInvoiceNumber?: string | null;
    receptionDate?: string | null;
    sourceName: string;
    targetName: string;
    createdAt?: string | null;
    totalValue: number;
    currencyCode: string;
    inventoryMode: string;
  };
  product: {
    lineId: string;
    variantId: string;
    lineNo: number;
    title: string;
    productCode?: string | null;
    barcode?: string | null;
    brandName?: string | null;
    colorName?: string | null;
    size?: string | null;
    imageUrl?: string | null;
  };
};

/** Egy Aviz egy márkájához tartozó, valóban átvett sorok összesítése.
 *  A documentTotalValue a TELJES Aviz értéke, a lineValue kizárólag az itt
 *  szűrt és átvett tételeké. A kettő nem adható össze. */
export type AifShopIncomingReportGroup = {
  documentId: string;
  documentNumber: string;
  documentDate?: string | null;
  documentCreatedAt?: string | null;
  documentTotalValue: number;
  documentCurrencyCode: string;
  sourceName: string;
  targetName: string;
  receptionId?: string | null;
  receptionAvizNumber?: string | null;
  receptionInvoiceNumber?: string | null;
  receptionDate?: string | null;
  brandName: string;
  currencyCode: string;
  lineCount: number;
  qty: number;
  lineValue: number;
  unpricedLines: number;
  firstReceivedAt?: string | null;
  lastReceivedAt?: string | null;
};

export type AifShopIncomingReportResponse = {
  ok: true;
  location: { id: string; code: string; name: string };
  from: string;
  to: string;
  groups: AifShopIncomingReportGroup[];
  count: number;
};

export function apiAifShopIncomingReport(options: { location: string; from: string; to: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  q.set("from", options.from);
  q.set("to", options.to);
  return fetchAifJSON<AifShopIncomingReportResponse>(`/shop-incoming/history/report?${q.toString()}`);
}

export function apiAifShopIncoming(options: { location: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  return fetchAifJSON<{
    ok: true;
    location: { id: string; code: string; name: string };
    items: AifShopIncomingDocument[];
    count: number;
  }>(`/shop-incoming?${q.toString()}`);
}

export function apiAifShopIncomingHistory(options: {
  location: string;
  month?: string;
  from?: string;
  to?: string;
  documentId?: string;
  brand?: string;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.month) q.set("month", options.month);
  if (options.from) q.set("from", options.from);
  if (options.to) q.set("to", options.to);
  if (options.documentId) q.set("documentId", options.documentId);
  if (options.brand) q.set("brand", options.brand);
  return fetchAifJSON<{
    ok: true;
    location: { id: string; code: string; name: string };
    month?: string | null;
    from?: string | null;
    to?: string | null;
    items: AifShopIncomingHistoryItem[];
    count: number;
  }>(`/shop-incoming/history?${q.toString()}`);
}

export function apiAifReceiveShopIncomingLine(
  lineId: string,
  input: { location: string },
) {
  return fetchAifJSON<{
    ok: true;
    duplicate?: boolean;
    receiptId: string;
    receivedAt: string;
    stockApplied: boolean;
    progress: { lines: number; received: number; fullyReceived: boolean };
  }>(
    `/shop-incoming/lines/${encodeURIComponent(lineId)}/receive`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function apiAifReceiveAllShopIncoming(
  documentId: string,
  input: { location: string },
) {
  return fetchAifJSON<{
    ok: true;
    received: number;
    duplicates: number;
    progress: { lines: number; received: number; fullyReceived: boolean };
  }>(
    `/shop-incoming/documents/${encodeURIComponent(documentId)}/receive-all`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export type AifShopReturnSourceKind = "sale_line" | "exchange_line";
export type AifShopReturnSourceInput =
  | { saleLineId: string; sourceKind?: "sale_line"; exchangeLineId?: never }
  | { sourceKind: "exchange_line"; exchangeLineId: string; saleLineId?: never };

export type AifShopReturnSaleMatch = {
  // Sale-line identity is NOT the original sale line for an exchange.
  sourceKind?: AifShopReturnSourceKind;
  sourceExchangeLineId?: string | null;
  rootSaleNumber?: string | null;
  saleTotal?: number | null;
  saleLineId: string;
  saleId: string;
  saleNumber: string;
  soldAt?: string | null;
  saleLocation: { id: string; code: string; name: string };
  sameStore: boolean;
  priceVisible: boolean;
  exchangeOffers?: Array<{ variantId: string; listPrice: number; unitPrice: number; discountPercent: number }>;
  actor?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  paymentStatus?: string | null;
  balanceDue?: number | null;
  eligible?: boolean;
  quantity: number;
  returnedQty: number;
  remainingQty: number;
  product: {
    variantId?: string | null;
    title: string;
    productCode?: string | null;
    barcode?: string | null;
    brandName?: string | null;
    colorName?: string | null;
    size?: string | null;
    imageUrl?: string | null;
  };
  listPrice?: number | null;
  unitPrice?: number | null;
  discountAmount?: number | null;
  discountPercent?: number | null;
  lineTotal?: number | null;
};

export type AifShopReturnAuthorizationRequest = {
  id: string;
  status: string;
  expiresAt?: string | null;
  sourceLocation: { id: string; code: string; name: string };
  requestingLocation: { id: string; code: string; name: string };
};

export type AifShopReturnAuthorizationInboxItem = {
  id: string;
  status: string;
  code: string;
  requestedBy?: string | null;
  expiresAt?: string | null;
  createdAt?: string | null;
  requestingLocation: { id: string; code: string; name: string };
  sourceLocation: { id: string; code: string; name: string };
  saleLineId: string;
  saleNumber: string;
  soldAt?: string | null;
  customerName?: string | null;
  product: {
    title: string;
    productCode?: string | null;
    barcode?: string | null;
    brandName?: string | null;
    colorName?: string | null;
    size?: string | null;
    imageUrl?: string | null;
  };
};

export type AifShopExchangeReplacementLine = {
  id: string;
  lineNo: number;
  variantId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  title: string;
  productCode?: string | null;
  barcode?: string | null;
  brandName?: string | null;
  colorName?: string | null;
  size?: string | null;
  imageUrl?: string | null;
  listPrice?: number;
  discountMode?: "amount" | "percent" | null;
  discountValue?: number;
  discountAmount?: number;
  discountPercent?: number;
};

export type AifShopExchangeHistoryItem = {
  id: string;
  exchangeNumber: string;
  createdAt?: string | null;
  actor?: string | null;
  customerName?: string | null;
  sourceLocation: { id: string; code: string; name: string };
  sourceSaleId: string;
  sourceSaleLineId: string;
  returnedQty: number;
  returnCredit: number;
  replacementTotal: number;
  difference: number;
  settlementDirection: "none" | "in" | "out" | string;
  settlementMethod?: "cash" | "card" | "bank_transfer" | string | null;
  settlementAmount: number;
  note?: string | null;
  sourceProduct: {
    title: string;
    productCode?: string | null;
    barcode?: string | null;
    brandName?: string | null;
    colorName?: string | null;
    size?: string | null;
    imageUrl?: string | null;
  };
  replacementLines: AifShopExchangeReplacementLine[];
};

export type AifShopExchangeResult = {
  ok: true;
  duplicate?: boolean;
  exchangeId: string;
  exchangeNumber: string;
  returnedQty: number;
  returnCredit: number;
  replacementTotal: number;
  difference: number;
  settlementDirection: "none" | "in" | "out" | string;
  settlementMethod?: "cash" | "card" | "bank_transfer" | string | null;
  settlementAmount: number;
  createdAt?: string | null;
};

export function apiAifSearchShopReturnSales(options: { location: string; search: string; limit?: number }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  q.set("q", options.search.trim());
  q.set("limit", String(options.limit || 80));
  return fetchAifJSON<{
    ok: true;
    location: { id: string; code: string; name: string };
    items: AifShopReturnSaleMatch[];
    count: number;
  }>(`/shop-returns/sales?${q.toString()}`);
}

// AIF_CHAIN_RETURN_FRONTEND_V1_20261204
// Both read paths must succeed. A failed chain endpoint must not look like
// an empty search. Keep the two document/line identity domains separate.
export function aifShopReturnSourceKind(item: AifShopReturnSaleMatch): AifShopReturnSourceKind {
  if (item.sourceKind === "exchange_line") {
    if (!item.sourceExchangeLineId || item.sourceExchangeLineId !== item.saleLineId) {
      throw new Error("Érvénytelen csere-tételazonosító.");
    }
    return "exchange_line";
  }
  if ((item.sourceKind && item.sourceKind !== "sale_line") || item.sourceExchangeLineId) {
    throw new Error("A visszáru forrása nem egyértelmű.");
  }
  return "sale_line";
}

export function aifShopReturnSourceInput(item: AifShopReturnSaleMatch): AifShopReturnSourceInput {
  const kind = aifShopReturnSourceKind(item);
  if (!item.saleLineId) throw new Error("Hiányzó visszáru-tételazonosító.");
  return kind === "exchange_line"
    ? { sourceKind: "exchange_line", exchangeLineId: item.sourceExchangeLineId! }
    : { saleLineId: item.saleLineId };
}

export function aifShopReturnReceiptKey(item: AifShopReturnSaleMatch) {
  return `${aifShopReturnSourceKind(item)}:${item.saleId}`;
}

export function aifShopReturnLineKey(item: AifShopReturnSaleMatch) {
  return `${aifShopReturnReceiptKey(item)}:${item.saleLineId}`;
}

type AifReturnMatchResponse = {
  ok: true; items: AifShopReturnSaleMatch[]; count: number;
  saleId?: string; saleNumber?: string;
};

function checkAifReturnMatches(result: AifReturnMatchResponse, kind: AifShopReturnSourceKind) {
  if (!result || result.ok !== true || !Array.isArray(result.items) || result.count !== result.items.length) {
    throw new Error("A visszáru-kereső hiányos választ adott.");
  }
  const seen = new Set<string>();
  for (const row of result.items) {
    if (!row?.saleId || !row.saleLineId || !row.product || aifShopReturnSourceKind(row) !== kind) {
      throw new Error("Eltérő visszáru-forrás érkezett a szervertől.");
    }
    const key = aifShopReturnLineKey(row);
    if (seen.has(key)) throw new Error("Duplikált visszáru-tétel érkezett a szervertől.");
    seen.add(key);
  }
  return result.items;
}

export async function apiAifSearchShopReturnMatches(options: {
  location: string; search: string; limit?: number; saleDate?: string; windowDays?: 0 | 3 | 7 | 30;
}) {
  const limit = Math.min(400, Math.max(1, Math.trunc(options.limit || 80)));
  const query = new URLSearchParams({ location: options.location, search: options.search.trim(), limit: String(limit) });
  if (options.saleDate) {
    query.set("saleDate", options.saleDate);
    query.set("windowDays", String(options.windowDays ?? 0));
  }
  const suffix = query.toString();
  const [sales, exchanges] = await Promise.all([
    fetchAifJSON<AifReturnMatchResponse>(`/shop-returns/sales?${suffix}`, { cache: "no-store" }),
    fetchAifJSON<AifReturnMatchResponse>(`/shop-returns/exchange-sales?${suffix}`, { cache: "no-store" }),
  ]);
  const code = options.search.trim().toLowerCase();
  const exact = (row: AifShopReturnSaleMatch) => String(row.product.barcode || "").trim().toLowerCase() === code ? 1 : 0;
  const timestamp = (row: AifShopReturnSaleMatch) => Date.parse(row.soldAt || "") || 0;
  const items = [
    ...checkAifReturnMatches(sales, "sale_line"),
    ...checkAifReturnMatches(exchanges, "exchange_line"),
  ].sort((a, b) => exact(b) - exact(a) || timestamp(b) - timestamp(a));
  return { ok: true as const, items, count: items.length, truncated: sales.count >= limit || exchanges.count >= limit };
}

export async function apiAifGetShopReturnReceipt(item: AifShopReturnSaleMatch, location: string) {
  const kind = aifShopReturnSourceKind(item);
  const route = kind === "exchange_line" ? "exchange-sales" : "sales";
  const query = new URLSearchParams({ location });
  const result = await fetchAifJSON<AifReturnMatchResponse>(
    `/shop-returns/${route}/${encodeURIComponent(item.saleId)}/lines?${query}`, { cache: "no-store" },
  );
  const items = checkAifReturnMatches(result, kind);
  if (result.saleId !== item.saleId || items.some(row => row.saleId !== item.saleId) ||
      !items.some(row => aifShopReturnLineKey(row) === aifShopReturnLineKey(item))) {
    throw new Error("A kiválasztott termék nem található ezen a bizonylaton.");
  }
  return { ...result, items };
}

export function apiAifRequestShopReturnAuthorization(input: { location: string } & AifShopReturnSourceInput) {
  return fetchAifJSON<{
    ok: true;
    required: boolean;
    message?: string;
    item?: AifShopReturnAuthorizationRequest;
  }>("/shop-returns/authorizations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifShopReturnAuthorizationStatus(id: string, options: { location: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  return fetchAifJSON<{
    ok: true;
    id: string;
    status: string;
    expiresAt?: string | null;
    unlockExpiresAt?: string | null;
  }>(`/shop-returns/authorizations/${encodeURIComponent(id)}/status?${q.toString()}`);
}

export function apiAifUnlockShopReturnAuthorization(id: string, input: { location: string; code: string }) {
  return fetchAifJSON<{
    ok: true;
    unlockToken: string;
    unlockExpiresAt: string;
    item: AifShopReturnSaleMatch;
  }>(`/shop-returns/authorizations/${encodeURIComponent(id)}/unlock`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function apiAifShopReturnAuthorizationInbox(options: { location: string }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  return fetchAifJSON<{
    ok: true;
    location: { id: string; code: string; name: string };
    items: AifShopReturnAuthorizationInboxItem[];
  }>(`/shop-returns/authorizations/inbox?${q.toString()}`);
}

export function apiAifRejectShopReturnAuthorization(id: string, input: { location: string }) {
  return fetchAifJSON<{ ok: true; id: string; status: "rejected" }>(
    `/shop-returns/authorizations/${encodeURIComponent(id)}/reject`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function apiAifShopReturnHistory(options: { location: string; limit?: number }) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  q.set("limit", String(options.limit || 60));
  return fetchAifJSON<{
    ok: true;
    location: { id: string; code: string; name: string };
    items: AifShopExchangeHistoryItem[];
  }>(`/shop-returns/history?${q.toString()}`);
}

export type AifShopExchangeCancelResult = {
  ok: true;
  duplicate?: boolean;
  exchangeId: string;
  exchangeNumber: string;
  status: "cancelled";
  cancelledAt: string;
  cancelledBy: string;
  stockAdjusted: Array<{
    variantId: string;
    qtyBefore: number;
    qtyAfter: number;
    qtyDelta: number;
  }>;
};

export function apiAifCancelShopExchange(
  id: string,
  input: { location: string; note?: string | null },
) {
  return fetchAifJSON<AifShopExchangeCancelResult>(
    `/shop-returns/exchanges/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      body: JSON.stringify(input),
    },
  );
}

export function apiAifCompleteShopExchange(input: AifShopReturnSourceInput & {
  location: string;
  returnedQty: number;
  expectedDifference?: number;
  replacements: Array<{ variantId: string; quantity: number; discountMode?: "amount" | "percent" | "auto"; discountValue?: number; expectedListPrice?: number; expectedLineTotal?: number }>;
  settlementMethod?: "cash" | "card" | "bank_transfer" | null;
  authorizationId?: string | null;
  unlockToken?: string | null;
  note?: string | null;
  idempotencyKey: string;
}) {
  return fetchAifJSON<AifShopExchangeResult>("/shop-returns/exchanges", {
    method: "POST",
    headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
    body: JSON.stringify(input),
  });
}

export async function apiAifCompleteShopExchangeBatch(input: Omit<Parameters<typeof apiAifCompleteShopExchange>[0], "saleLineId" | "exchangeLineId" | "sourceKind" | "returnedQty" | "authorizationId" | "unlockToken"> & {
  returns: Array<AifShopReturnSourceInput & { returnedQty: number; authorizationId?: string | null; unlockToken?: string | null }>;
}) {
  if (input.returns.length < 2) throw new Error("A többsoros visszáruhoz legalább két tétel szükséges.");
  const kinds = new Set(input.returns.map(row => row.sourceKind || "sale_line"));
  if (kinds.size !== 1) throw new Error("Egy bizonylaton belül nem keverhetők az eladás- és csere-tételek.");
  const result = await fetchAifJSON<AifShopExchangeResult>("/shop-returns/exchanges", {
    method: "POST",
    headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
    body: JSON.stringify(input),
  });
  if (!result || result.ok !== true) throw new Error("A többsoros visszáru mentése nem igazolt.");
  return result;
}

export type AifShopCustomerCreditReturnResult = {
  ok: true;
  duplicate?: boolean;
  exchangeId: string;
  exchangeNumber: string;
  saleId: string;
  saleLineId: string;
  customerId: string;
  returnedQty: number;
  returnCredit: number;
  openBalance: number;
  saleTotal: number;
  stock?: {
    variantId: string;
    qtyBefore: number;
    qtyAfter: number;
    qtyDelta: number;
  };
};

export function apiAifReturnShopCustomerCreditLine(input: {
  location: string;
  customerId: string;
  saleLineId: string;
  returnedQty: number;
  note?: string | null;
  idempotencyKey: string;
}) {
  return fetchAifJSON<AifShopCustomerCreditReturnResult>("/shop-returns/customer-credit-return", {
    method: "POST",
    headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
    body: JSON.stringify(input),
  });
}

export function apiAifCompleteShopSale(input: {
  location: string;
  expectedTotal: number;
  paymentMethod: AifShopSalePaymentMethod | "cash_card";
  cashCardPayment?: AifCashCardPayment;
  idempotencyKey: string;
  voucherCode?: string | null;
  voucherAmount?: number;
  extraDiscountAmount?: number;
  couponCode?: string | null;
  couponExpectedDiscount?: number;
  note?: string | null;
  customer?: {
    id?: string | null;
    fullName: string;
    phone: string;
    email?: string | null;
    address?: string | null;
    countryCode?: string | null;
    countyCode?: string | null;
    localityCode?: string | null;
    postalCode?: string | null;
    note?: string | null;
  };
  lines: Array<{
    variantId: string;
    quantity: number;
    discountPercent?: number;
  }>;
}) {
  return fetchAifJSON<AifShopSaleResult>("/shop-sales/complete", {
    method: "POST",
    headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
    body: JSON.stringify(input),
  });
}

export type AifAdminShopOverviewSummary = {
  revenue: number;
  netRevenue?: number;
  tvaAmount?: number;
  salesBeforeDiscount: number;
  transactions: number;
  itemsSold: number;
  averageBasket: number;
  discountTotal: number;
  settlementDiscountTotal?: number;
  unpaidTotal: number;
  unpaidSales: number;
  creditSales: number;
  currentUnpaidTotal?: number;
  currentUnpaidSales?: number;
  historicalCreditTotal?: number;
  historicalCreditSales?: number;
  historicalCreditItems?: number;
  paidTotal: number;
  estimatedCost: number;
  grossProfit: number;
  grossMargin: number;
  costSnapshotQty?: number;
  costFallbackQty?: number;
  costMissingQty?: number;
  costCoveragePercent?: number;
  exchangeRevenue?: number;
  exchangeTransactions?: number;
  cancelledSales: number;
  refundedSales: number;
};

export type AifAdminShopRankingItem = {
  name: string;
  revenue: number;
  qty: number;
  transactions?: number;
  share?: number;
  productCode?: string | null;
};

export type AifAdminShopTrendItem = {
  date: string;
  label: string;
  revenue: number;
  transactions: number;
  itemsSold: number;
  discountTotal: number;
  unpaidTotal: number;
};

export type AifAdminShopPaymentItem = {
  method: string;
  label: string;
  amount: number;
  transactions: number;
  share: number;
};

export type AifAdminShopEmployeeItem = {
  actor: string;
  revenue: number;
  transactions: number;
  itemsSold: number;
  discountTotal: number;
  unpaidTotal: number;
  averageBasket: number;
};

export type AifAdminShopRecentSale = {
  cashCardPayment?: AifCashCardPayment | null;
  settlementOriginalActor?: string | null;
  settlementReceiptActor?: string | null;
  id: string;
  lineId: string;
  saleId: string;
  lineNo: number;
  variantId?: string | null;
  saleNumber: string;
  soldAt: string;
  actor: string;
  originalActor?: string | null;
  transferredFrom?: string | null;
  transferredTo?: string | null;
  transferId?: string | null;
  transferDecidedAt?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  status: string;
  paymentStatus: string;
  saleType: string;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  itemCount: number;
  lineCount: number;
  productTitle?: string | null;
  productCode?: string | null;
  barcode?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  subcategoryName?: string | null;
  colorName?: string | null;
  size?: string | null;
  imageUrl?: string | null;
  quantity: number;
  listPrice: number;
  unitPrice: number;
  lineDiscountAmount: number;
  lineDiscountPercent: number;
  lineTotal: number;
  recordType?: "sale" | "exchange" | string;
  deletable?: boolean;
  exchangeId?: string | null;
  exchangeReturnOnly?: boolean;
  exchangeNumber?: string | null;
  returnCredit?: number;
  replacementTotal?: number;
  exchangeDifference?: number;
  settlementDirection?: "in" | "out" | "none" | string | null;
  settlementMethod?: string | null;
  settlementAmount?: number;
  settlementApproximate?: boolean;
  dailyCategory?: string | null;
  historyDate?: string | null;
  historyComplete?: boolean | null;
  historyWarning?: string | null;
  currentBalanceDue?: number | null;
  currentPaymentStatus?: string | null;
  returnedLaterQty?: number;
  returnedLaterAt?: string | null;
  paidLaterAt?: string | null;
};

export type AifAdminShopSaleLineDeleteMode = "restore_stock" | "permanent";

export type AifAdminShopSaleLineDeleteResult = {
  ok: true;
  mode: AifAdminShopSaleLineDeleteMode;
  lineId: string;
  saleId: string;
  saleNumber: string;
  saleDeleted: boolean;
  stockRestored: boolean;
  restoredQty: number;
  remainingLineCount: number;
  remainingItemCount: number;
  remainingTotal: number;
};

export type AifAdminShopOverviewResponse = {
  ok: true;
  generatedAt: string;
  location: {
    id: string;
    code: string;
    name: string;
  };
  period: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    days: number;
  };
  summary: AifAdminShopOverviewSummary;
  previousSummary: AifAdminShopOverviewSummary;
  history?: {
    version: string;
    basis: string;
    complete: boolean;
    warnings: string[];
    historicalCreditTotal: number;
    currentCreditTotal: number;
    creditSales: number;
    creditLines: number;
    creditItems: number;
  };
  stockSnapshot: {
    variantCount: number;
    totalQty: number;
    reservedQty: number;
    availableQty: number;
    retailValue: number;
    lowStockVariants: number;
  };
  movementSummary: {
    movementCount: number;
    distinctVariants: number;
    incomingQty: number;
    outgoingQty: number;
    netQty: number;
  };
  trend: AifAdminShopTrendItem[];
  brands: AifAdminShopRankingItem[];
  categories: AifAdminShopRankingItem[];
  products: AifAdminShopRankingItem[];
  payments: AifAdminShopPaymentItem[];
  employees: AifAdminShopEmployeeItem[];
  recentSales: AifAdminShopRecentSale[];
  filterOptions: {
    employees: string[];
    brands: string[];
    categories: string[];
  };
};

export function apiAifAdminDeleteShopSaleLine(
  lineId: string,
  mode: AifAdminShopSaleLineDeleteMode,
) {
  const q = new URLSearchParams();
  q.set("mode", mode);
  return fetchAifJSON<AifAdminShopSaleLineDeleteResult>(
    `/admin-shops/sale-lines/${encodeURIComponent(lineId)}?${q.toString()}`,
    { method: "DELETE" },
  );
}

export function apiAifAdminShopOverview(options: {
  location: string;
  from?: string;
  to?: string;
  employee?: string;
  paymentStatus?: string;
  saleType?: string;
  brand?: string;
  category?: string;
  snCod?: string;
  search?: string;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.from) q.set("from", options.from);
  if (options.to) q.set("to", options.to);
  if (options.employee) q.set("employee", options.employee);
  if (options.paymentStatus) q.set("paymentStatus", options.paymentStatus);
  if (options.saleType) q.set("saleType", options.saleType);
  if (options.brand) q.set("brand", options.brand);
  if (options.category) q.set("category", options.category);
  if (options.snCod?.trim()) q.set("snCod", options.snCod.trim());
  if (options.search?.trim()) q.set("search", options.search.trim());
  return fetchAifJSON<AifAdminShopOverviewResponse>(`/admin-shops/overview?${q.toString()}`);
}


export type AifSalesCommandMetricRow = {
  revenue: number;
  netRevenue: number;
  estimatedCost: number;
  grossProfit: number;
  itemsSold: number;
  transactions: number;
  averageBasket: number;
  discountTotal: number;
  unpaidTotal: number;
};

export type AifSalesCommandSummary = AifSalesCommandMetricRow & {
  tvaAmount: number;
  salesBeforeDiscount: number;
  paidTotal: number;
  grossMargin: number;
  costCoveragePercent: number;
  netCoveragePercent: number;
  historyDetailCoveragePercent: number;
  liveRevenue: number;
  historyRevenue: number;
  liveRows: number;
  historyRows: number;
};

export type AifSalesCommandDelta = {
  revenue: number | null;
  netRevenue: number | null;
  estimatedCost: number | null;
  grossProfit: number | null;
  itemsSold: number | null;
  transactions: number | null;
  averageBasket: number | null;
  discountTotal: number | null;
  unpaidTotal: number | null;
};

export type AifSalesCommandTrendItem = AifSalesCommandMetricRow & {
  index: number;
  start: string;
  end: string;
  label: string;
};

export type AifSalesCommandEmployeeItem = {
  actor: string;
  rank: number;
  current: AifSalesCommandMetricRow;
  comparison: AifSalesCommandMetricRow;
  deltaPercent: AifSalesCommandDelta;
};

export type AifSalesCommandDimensionKey =
  | "brand"
  | "category"
  | "subcategory"
  | "product"
  | "size"
  | "color"
  | "store"
  | "payment"
  | "gender";

export type AifSalesCommandDimensionItem = {
  key: string;
  name: string;
  rawName?: string | null;
  meta?: string | null;
  rank: number;
  current: AifSalesCommandMetricRow;
  comparison: AifSalesCommandMetricRow;
  deltaPercent: AifSalesCommandDelta;
};

export type AifSalesCommandHeatmapMonth = {
  index: number;
  label: string;
  currentStart?: string | null;
  currentEnd?: string | null;
  comparisonStart?: string | null;
  comparisonEnd?: string | null;
};

export type AifSalesCommandHeatmapRow = {
  actor: string;
  totalRevenue: number;
  values: Array<{
    index: number;
    current: AifSalesCommandMetricRow;
    comparison: AifSalesCommandMetricRow;
    deltaPercent: AifSalesCommandDelta;
  }>;
};

export type AifSalesCommandDetailItem = {
  id: string;
  source: "live_sale" | "live_exchange" | "live_exchange_return" | "history" | string;
  importId?: string | null;
  date?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  actor: string;
  brandName?: string | null;
  categoryName?: string | null;
  subcategoryName?: string | null;
  genderName?: string | null;
  productTitle?: string | null;
  productCode?: string | null;
  colorName?: string | null;
  size?: string | null;
  quantity: number;
  transactions?: number | null;
  revenue: number;
  netRevenue: number;
  salesBeforeDiscount: number;
  discountTotal: number;
  paidTotal: number;
  unpaidTotal: number;
  estimatedCost: number;
  grossProfit: number;
  costCovered: boolean;
  netCovered: boolean;
  paymentMethod?: string | null;
  granularity: "monthly" | "daily" | "line" | string;
  documentNumber?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  note?: string | null;
};

export type AifSalesCommandOverviewResponse = {
  ok: true;
  generatedAt: string;
  scope: {
    from: string;
    to: string;
    compareFrom: string;
    compareTo: string;
    days: number;
    compareDays: number;
    bucket: "day" | "week" | "month";
    location: string;
    employee?: string | null;
    brand?: string | null;
    category?: string | null;
    subcategory?: string | null;
    gender?: string | null;
    size?: string | null;
    color?: string | null;
    payment?: string | null;
    product?: string | null;
    snCod?: string | null;
    search?: string | null;
    source: "all" | "live" | "history";
  };
  salesTva: { rate: number; priceIncludesTva: boolean };
  summary: AifSalesCommandSummary;
  comparisonSummary: AifSalesCommandSummary;
  deltaPercent: AifSalesCommandDelta;
  trend: {
    current: AifSalesCommandTrendItem[];
    comparison: AifSalesCommandTrendItem[];
  };
  employees: AifSalesCommandEmployeeItem[];
  dimensions: Record<AifSalesCommandDimensionKey, AifSalesCommandDimensionItem[]>;
  heatmap: {
    months: AifSalesCommandHeatmapMonth[];
    rows: AifSalesCommandHeatmapRow[];
  };
  details: AifSalesCommandDetailItem[];
  coverage: {
    current: {
      cost: number;
      net: number;
      historyDetail: number;
      liveRevenue: number;
      historyRevenue: number;
      liveRows: number;
      historyRows: number;
    };
    comparison: {
      cost: number;
      net: number;
      historyDetail: number;
      liveRevenue: number;
      historyRevenue: number;
      liveRows: number;
      historyRows: number;
    };
  };
  filterOptions: {
    locations: Array<{ id: string; code: string; name: string }>;
    years: number[];
    employees: string[];
    brands: string[];
    categories: string[];
    subcategories: string[];
    sizes: string[];
    colors: string[];
    genders: string[];
  };
};

export type AifSalesHistoryInputRow = {
  rowNo?: number;
  soldOn?: string;
  date?: string;
  month?: string;
  location?: string;
  locationCode?: string;
  actor?: string;
  employee?: string;
  sourceGranularity?: "monthly" | "daily" | "line";
  transactionKey?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  subcategoryName?: string | null;
  productTitle?: string | null;
  productCode?: string | null;
  colorName?: string | null;
  size?: string | null;
  quantity?: number | string | null;
  transactions?: number | string | null;
  revenue: number | string;
  netRevenue?: number | string | null;
  tvaRate?: number | string | null;
  priceIncludesTva?: boolean;
  salesBeforeDiscount?: number | string | null;
  discountTotal?: number | string | null;
  paidTotal?: number | string | null;
  unpaidTotal?: number | string | null;
  estimatedCost?: number | string | null;
  paymentMethod?: string | null;
  note?: string | null;
  [key: string]: unknown;
};

export type AifSalesHistoryImportSummary = {
  id: string;
  sourceName: string;
  sourceKind: "manual" | "xlsx" | "xls" | "csv" | "other" | string;
  rowCount: number;
  importedBy?: string | null;
  note?: string | null;
  createdAt?: string | null;
  periodFrom?: string | null;
  periodTo?: string | null;
  revenue: number;
  itemsSold: number;
  transactions: number;
  estimatedCost?: number | null;
  detailedRows: number;
  locations: string[];
  employees: string[];
};

export function apiAifSalesCommandCenterOverview(options?: {
  from?: string;
  to?: string;
  compareFrom?: string;
  compareTo?: string;
  location?: "all" | string;
  employee?: string;
  brand?: string;
  category?: string;
  subcategory?: string;
  gender?: string;
  size?: string;
  color?: string;
  payment?: string;
  product?: string;
  snCod?: string;
  search?: string;
  source?: "all" | "live" | "history";
  bucket?: "auto" | "day" | "week" | "month";
}) {
  const q = new URLSearchParams();
  if (options?.from) q.set("from", options.from);
  if (options?.to) q.set("to", options.to);
  if (options?.compareFrom) q.set("compareFrom", options.compareFrom);
  if (options?.compareTo) q.set("compareTo", options.compareTo);
  q.set("location", options?.location || "all");
  if (options?.employee?.trim()) q.set("employee", options.employee.trim());
  if (options?.brand?.trim()) q.set("brand", options.brand.trim());
  if (options?.category?.trim()) q.set("category", options.category.trim());
  if (options?.subcategory?.trim()) q.set("subcategory", options.subcategory.trim());
  if (options?.gender?.trim()) q.set("gender", options.gender.trim());
  if (options?.size?.trim()) q.set("size", options.size.trim());
  if (options?.color?.trim()) q.set("color", options.color.trim());
  if (options?.payment?.trim()) q.set("payment", options.payment.trim());
  if (options?.product?.trim()) q.set("product", options.product.trim());
  if (options?.snCod?.trim()) q.set("snCod", options.snCod.trim());
  if (options?.search?.trim()) q.set("search", options.search.trim());
  q.set("source", options?.source || "all");
  q.set("bucket", options?.bucket || "auto");
  return fetchAifJSON<AifSalesCommandOverviewResponse>(`/admin-shops/sales-command-center/overview?${q.toString()}`);
}

export function apiAifSalesHistoryImports(limit = 100) {
  return fetchAifJSON<{ ok: true; items: AifSalesHistoryImportSummary[] }>(
    `/admin-shops/sales-command-center/history/imports?limit=${encodeURIComponent(String(limit))}`,
  );
}

export function apiAifSalesHistoryImportDetail(id: string) {
  return fetchAifJSON<{
    ok: true;
    item: AifSalesHistoryImportSummary;
    rows: AifSalesHistoryInputRow[];
  }>(`/admin-shops/sales-command-center/history/imports/${encodeURIComponent(id)}`);
}

export function apiAifCreateSalesHistoryImport(input: {
  sourceName: string;
  sourceKind?: "manual" | "xlsx" | "xls" | "csv" | "other";
  originalFileName?: string | null;
  note?: string | null;
  allowDuplicate?: boolean;
  defaults?: {
    location?: string;
    actor?: string;
    tvaRate?: number | string | null;
    priceIncludesTva?: boolean;
    granularity?: "monthly" | "daily" | "line";
  };
  rows: AifSalesHistoryInputRow[];
}) {
  return fetchAifJSON<{ ok: true; item: AifSalesHistoryImportSummary }>(
    "/admin-shops/sales-command-center/history/imports",
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function apiAifDeleteSalesHistoryImport(id: string) {
  return fetchAifJSON<{ ok: true; id: string; sourceName: string; deletedRows: number }>(
    `/admin-shops/sales-command-center/history/imports/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export type AifAdminCustomerActivityFilter = "all" | "buyers" | "inactive" | "repeat" | "debt";
export type AifAdminCustomerSort = "revenue" | "transactions" | "items" | "average" | "debt" | "last_sale" | "name";

export type AifAdminCustomerSellerBreakdown = {
  actor: string;
  revenue: number;
  transactions: number;
  itemsSold: number;
  discountTotal: number;
  balanceDue: number;
  share: number;
  lastSaleAt?: string | null;
};

export type AifAdminCustomerStoreBreakdown = {
  customerId: string;
  locationId: string;
  locationCode?: string | null;
  locationName?: string | null;
  revenue: number;
  transactions: number;
  itemsSold: number;
  paidTotal: number;
  periodBalanceDue: number;
  currentOpenBalance: number;
  lastSaleAt?: string | null;
};

export type AifAdminCustomerOverviewItem = {
  key: string;
  id: string;
  customerIds: string[];
  fullName: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  note?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  combined: boolean;
  storeCount: number;
  stores: AifAdminCustomerStoreBreakdown[];
  periodRevenue: number;
  periodTransactions: number;
  periodItemsSold: number;
  periodSalesBeforeDiscount: number;
  periodDiscountTotal: number;
  periodPaidTotal: number;
  periodBalanceDue: number;
  periodAverageBasket: number;
  periodFirstSaleAt?: string | null;
  periodLastSaleAt?: string | null;
  currentOpenBalance: number;
  currentOpenSales: number;
  lifetimeTransactions: number;
  lifetimePurchaseTotal: number;
  lifetimePaidTotal: number;
  firstSaleAt?: string | null;
  lastSaleAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  employees: AifAdminCustomerSellerBreakdown[];
};

export type AifAdminCustomerStoreSummary = {
  id: string;
  code: string;
  name: string;
  customerCount: number;
  activeCustomers: number;
  inactiveCustomers: number;
  transactions: number;
  itemsSold: number;
  revenue: number;
  paidTotal: number;
  periodBalanceDue: number;
  currentOpenBalance: number;
  share: number;
  averageCustomerValue: number;
  averageBasket: number;
};

export type AifAdminCustomerEmployeeSummary = {
  actor: string;
  revenue: number;
  transactions: number;
  itemsSold: number;
  discountTotal: number;
  balanceDue: number;
  customers: number;
  storeCount: number;
  averageBasket: number;
  lastSaleAt?: string | null;
};

export type AifAdminCustomersOverviewResponse = {
  ok: true;
  generatedAt: string;
  period: {
    year: number;
    from: string;
    to: string;
  };
  scope: {
    location: string;
    locationName: string;
    employee?: string | null;
    search?: string | null;
    activity: AifAdminCustomerActivityFilter;
    sort: AifAdminCustomerSort;
    topTen: boolean;
    combineStores: boolean;
  };
  summary: {
    customerCount: number;
    uniqueCustomerCount: number;
    buyingCustomers: number;
    inactiveCustomers: number;
    repeatCustomers: number;
    newCustomers: number;
    transactions: number;
    itemsSold: number;
    revenue: number;
    salesBeforeDiscount: number;
    discountTotal: number;
    paidTotal: number;
    periodBalanceDue: number;
    currentOpenBalance: number;
    averageCustomerValue: number;
    averageBasket: number;
  };
  stores: AifAdminCustomerStoreSummary[];
  employees: AifAdminCustomerEmployeeSummary[];
  customers: AifAdminCustomerOverviewItem[];
  count: number;
  totalFilteredCustomers: number;
  filterOptions: {
    years: number[];
    employees: string[];
    locations: Array<{ id: string; code: string; name: string }>;
  };
};

export function apiAifAdminCustomersOverview(options?: {
  year?: number;
  location?: "all" | string;
  employee?: string;
  search?: string;
  activity?: AifAdminCustomerActivityFilter;
  sort?: AifAdminCustomerSort;
  topTen?: boolean;
  combineStores?: boolean;
  limit?: number;
}) {
  const q = new URLSearchParams();
  if (options?.year) q.set("year", String(options.year));
  q.set("location", options?.location || "all");
  if (options?.employee?.trim()) q.set("employee", options.employee.trim());
  if (options?.search?.trim()) q.set("search", options.search.trim());
  if (options?.activity && options.activity !== "all") q.set("activity", options.activity);
  if (options?.sort) q.set("sort", options.sort);
  if (options?.topTen) q.set("top10", "1");
  if (options?.combineStores === false) q.set("combineStores", "0");
  if (options?.limit) q.set("limit", String(options.limit));
  return fetchAifJSON<AifAdminCustomersOverviewResponse>(`/admin-shops/customers-overview?${q.toString()}`);
}

export type AifShopDocumentsSummary = {
  revenue: number;
  normalRevenue: number;
  exchangeNet: number;
  transactions: number;
  itemsSold: number;
  discountTotal: number;
  evidenceCount: number;
  cashHandedOver: number;
  incomingQty: number;
};

export type AifShopDocumentsOverviewResponse = {
  ok: true;
  generatedAt: string;
  employee: string;
  location: { id: string; code: string; name: string };
  period: { from: string; to: string; days: number };
  summary: AifShopDocumentsSummary;
  trend: Array<{ date: string; revenue: number; transactions: number; itemsSold: number }>;
  sales: Array<{
    id: string;
    saleNumber: string;
    soldAt?: string | null;
    saleType: string;
    paymentStatus: string;
    subtotal: number;
    discountTotal: number;
    total: number;
    paidTotal: number;
    balanceDue: number;
    customerName?: string | null;
    customerPhone?: string | null;
    note?: string | null;
    itemCount: number;
    lines: Array<{
      id: string;
      title?: string | null;
      productCode?: string | null;
      barcode?: string | null;
      brandName?: string | null;
      subcategoryName?: string | null;
      colorName?: string | null;
      size?: string | null;
      imageUrl?: string | null;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
      discountAmount: number;
    }>;
  }>;
  exchanges: Array<{
    id: string;
    exchangeNumber: string;
    createdAt?: string | null;
    returnedQty: number;
    returnCredit: number;
    replacementTotal: number;
    difference: number;
    settlementDirection: string;
    settlementMethod?: string | null;
    settlementAmount: number;
    customerName?: string | null;
    note?: string | null;
    replacementQty: number;
    replacementLines: Array<Record<string, any>>;
  }>;
  cashMovements: Array<{
    id: string;
    type: string;
    status: string;
    amount: number;
    requestedBy: string;
    requestedAt?: string | null;
    reference?: string | null;
    note?: string | null;
    confirmedBy?: string | null;
    confirmedAt?: string | null;
    effectiveAt?: string | null;
    pdfAvailable: boolean;
  }>;
  shiftHandovers: Array<{
    id: string;
    date?: string | null;
    status: string;
    fromActor: string;
    toActor: string;
    shiftStartAt?: string | null;
    cutoffAt?: string | null;
    expectedCash: number;
    countedCash?: number | null;
    cashDifference?: number | null;
    note?: string | null;
    acceptanceNote?: string | null;
    snapshot?: Record<string, any>;
    createdAt?: string | null;
    acceptedAt?: string | null;
    acceptedBy?: string | null;
    pdfAvailable: boolean;
  }>;
  dayClosures: Array<{
    id: string;
    date?: string | null;
    actor: string;
    expectedCash: number;
    countedCash: number;
    cashDifference: number;
    note?: string | null;
    closedAt?: string | null;
    pdfAvailable: boolean;
  }>;
  incoming: Array<{
    id: string;
    receivedAt?: string | null;
    qty: number;
    stockApplied: boolean;
    documentNumber: string;
    sourceName: string;
    targetName: string;
    product: {
      title: string;
      productCode?: string | null;
      barcode?: string | null;
      brandName?: string | null;
      colorName?: string | null;
      size?: string | null;
      imageUrl?: string | null;
    };
  }>;
  vacations: Array<{
    id: string;
    kind: string;
    dayFrom: string;
    dayTo: string;
    hoursOff?: number | null;
    note?: string | null;
    status: string;
    requestedAt?: string | null;
    decidedAt?: string | null;
    decidedBy?: string | null;
    decisionNote?: string | null;
  }>;
};

export function apiAifShopDocumentsOverview(options: {
  location: string;
  from: string;
  to: string;
  employee?: string;
}) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  q.set("from", options.from);
  q.set("to", options.to);
  if (options.employee?.trim()) q.set("employee", options.employee.trim());
  return fetchAifJSON<AifShopDocumentsOverviewResponse>(`/shop-documents/overview?${q.toString()}`);
}

export function apiAifShopProofPdfUrl(
  kind: "cash_movement" | "shift_handover" | "day_closure",
  id: string,
  options: { location: string; employee?: string },
) {
  const q = new URLSearchParams();
  q.set("location", options.location);
  if (options.employee?.trim()) q.set("employee", options.employee.trim());
  return `${AIF_BASE}/shop-documents/proof/${encodeURIComponent(kind)}/${encodeURIComponent(id)}.pdf?${q.toString()}`;
}


// Shopify physical lifecycle, isolated from POS cash and financial refunds.
export type AifShopifyLifecycleLine = {
  shopify_line_item_id: string; variant_id: string; product_title: string; barcode: string; size: string;
  allocated_qty: number; shipped_qty: number; released_qty: number; returned_qty: number;
  pending_qty: number; returnable_qty: number; valuation_known: boolean;
};
export type AifShopifyReturnReceiptInput = {
  idempotencyKey: string; physicallyReceived: true; locationId: string; note: string; replacementOrder?: string;
  lines: Array<{lineId: string; quantity: number; condition: 'restock' | 'quarantine'}>;
};
export type AifShopifyLifecycle = {
  enabled: boolean; canReceive: boolean; canResolveQuarantine: boolean;
  order: {shopify_order_id: string; order_name: string; document_number: string; source_location_id: string;
    source_name: string; source_code: string; target_name: string; state: string; raw?: Record<string,any>; refunded_amount: number};
  lines: AifShopifyLifecycleLine[];
  documents: Array<{id: string; document_number: string; created_at: string; total_qty: number; total_value: number; title: string; raw?: Record<string,any>}>;
  returns: Array<{shopify_return_id: string; status: string; topic: string; updated_at: string}>;
  events: Array<{id: string; event_key: string; kind: string; actor: string; created_at: string; payload: Record<string,any>}>;
  quarantine: Array<{id: string; shopify_line_item_id: string; qty: number; resolved_qty: number; location_name: string; note: string}>;
  errors: Array<{error: string; updated_at: string}>;
  locations: Array<{id: string; code: string; name: string}>;
};
export function apiAifShopifyLifecycle(order: string, location?: string) {
  const query = location ? `?location=${encodeURIComponent(location)}` : '';
  return fetchAifJSON<AifShopifyLifecycle>(`/shopify/warehouse/shop/source/lifecycle/${encodeURIComponent(order)}${query}`,{cache:'no-store'});
}
export function apiAifReceiveShopifyReturn(order: string, body: AifShopifyReturnReceiptInput, location?: string) {
  const query = location ? `?location=${encodeURIComponent(location)}` : '';
  return fetchAifJSON<{ok:true;duplicate:boolean;documentNumber:string}>(`/shopify/warehouse/shop/source/lifecycle/${encodeURIComponent(order)}/receive-return${query}`,{method:'POST',body:JSON.stringify(body)});
}
export function apiAifResolveShopifyQuarantine(id: string, body: {idempotencyKey:string;quantity:number;action:'restock'|'writeoff';note:string}) {
  return fetchAifJSON<{ok:true;duplicate:boolean;documentNumber:string}>(`/shopify/warehouse/shop/source/quarantine/${encodeURIComponent(id)}/resolve`,{method:'POST',body:JSON.stringify(body)});
}


export type AifManualPriceRow = {
  variant_id: string; title_ro: string; barcode: string | null; internal_sku: string;
  size: string | null; color_name: string | null; sell_price: number | string | null; qty: number | string;
};
export function apiAifPreviewManualPrices(variantIds: string[]) {
  return fetchAifJSON<{ items: AifManualPriceRow[] }>("/price-change-documents/manual-preview", {
    method: "POST", body: JSON.stringify({ variantIds }),
  });
}
export function apiAifSaveManualPrices(items: Array<{ variantId: string; expectedSellPrice: number | string; newSellPrice: string }>) {
  return fetchAifJSON<{ ok: boolean; items: Array<{ variant_id: string; sell_price: number }>; documentId: string | null; documentNumber: string | null }>("/price-change-documents/manual", {
    method: "POST", body: JSON.stringify({ items }),
  });
}


// Óránkénti vásárlási aktivitás: eladás időpontja, hiteles elvitelekkel.
export type AifHourlyHour = { hour: number; purchases: number; credit: number; refunded: number; units: number; value: number };
export type AifHourlyDay = { date: string; weekday: number; closed: boolean; hours: AifHourlyHour[] };
export type AifHourlyShop = { code: string; name: string; available: boolean; days: AifHourlyDay[] };
export type AifHourlyReport = { ok: true; from: string; to: string; calendarDays: number; lastDate: string; timezone: string; generatedAt: string; shops: AifHourlyShop[] };
export function apiAifHourlySales(from: string, to: string, signal?: AbortSignal) {
  return fetchAifJSON<AifHourlyReport>(`/admin/shop-hourly-sales?${new URLSearchParams({ from, to })}`, { signal });
}
