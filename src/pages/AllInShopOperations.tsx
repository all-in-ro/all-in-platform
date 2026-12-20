import { warehousePrp, WarehousePrpLine } from "../components/AllInWarehousePrp";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Banknote,
  Barcode,
  Gift,
  Boxes,
  Images,
  ImagePlus,
  Star,
  Trash2,
  UploadCloud,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleDollarSign,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock3,
  CreditCard,
  Filter,
  History,
  Landmark,
  LockKeyhole,
  Loader2,
  Mail,
  MessageSquareText,
  MapPin,
  PackageSearch,
  Percent,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  TriangleAlert,
  UserCheck,
  UserRound,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import {
  apiAifAddShopFinancialNote,
  apiAifCancelShopCashMovement,
  apiAifCancelShopShiftHandover,
  apiAifCloseShopDay,
  apiAifCreateShopCashMovement,
  apiAifCreateShopSaleLineNote,
  apiAifCorrectShopSalePaymentMethod,
  apiAifCreateShopShiftHandover,
  apiAifGetShopCustomer,
  apiAifListLocations,
  apiAifShopCashOverview,
  apiAifShopFinancialNotes,
  apiAifShopDailyAuditPdfUrl,
  apiAifDownloadShopDailyAuditExcel,
  apiAifShopDailySummary,
  apiAifShopSaleCatalog,
  apiAifShopSaleDetail,
  apiAifShopSaleLineNotes,
  apiAifShopShiftDayOverview,
  apiAifShopShiftEmployees,
  apiAifShopStockOverview,
  type AifFinancialNoteItem,
  type AifShopCashMovementType,
  type AifShopCashOverview,
  type AifShopCustomerDetail,
  type AifShopDailySummaryResponse,
  type AifShopDailySaleItem,
  type AifShopDailyProductItem,
  type AifShopSaleCatalogItem,
  type AifShopSaleLineNoteThread,
  type AifShopSaleDetailResponse,
  type AifShopShiftDayOverview,
  type AifShopShiftDayEmployee,
  type AifShopShiftHandover,
  type AifShopShiftSnapshot,
  type AifShopStockOverviewResponse,
  type AifLocationDetail,
} from "../lib/aif/api";

import { AllInExchangeBadge, AllInExchangeDetails, AllInReturnBadge, AllInTransactionToggle, AllInTransactionIcon, exchangeDifferenceLabel } from "../components/AllInShopTransactions";
import AllInSettlementAttribution, { SettlementActors } from "../components/AllInSettlementAttribution";
import AllInDatePicker from "../components/AllInDatePicker";

export type AllInShopOperationMode = "search" | "stock" | "summary";

type AifDayClosePreview = {
  canClose: boolean;
  reasonCode?: string | null;
  reason?: string | null;
  actor?: string | null;
  activeActor?: string | null;
  workDate: string;
  expectedCash: number;
  lockedCash?: number;
  previousWorkDate?: string | null;
  checkedAt?: string | null;
};

type Props = {
  open: boolean;
  mode: AllInShopOperationMode;
  actor: string;
  locationCode: string;
  locationName: string;
  onClose: () => void;
};

const MODE_META: Record<AllInShopOperationMode, { title: string; eyebrow: string; icon: typeof Search }> = {
  search: { title: "Termék keresése", eyebrow: "Gyors termékellenőrzés", icon: Search },
  stock: { title: "Készlet", eyebrow: "Aktuális helyszíni készlet", icon: Boxes },
  summary: { title: "Napi összesítés", eyebrow: "Saját műszak és eladások", icon: Receipt },
};

/** Egyértelmű eladótól eladóig jel: két kolléga, köztük jobbra mutató nyíl. */
function SellerHandoffIcon({ compact = false }: { compact?: boolean }) {
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center ${compact ? "gap-[3px]" : "gap-[4px]"}`}>
      <span className={`inline-flex shrink-0 items-center justify-center rounded-[6px] border border-white/35 bg-white/13 text-white ${compact ? "h-[20px] w-[20px]" : "h-[24px] w-[24px]"}`}>
        <UserRound size={compact ? 13 : 15} strokeWidth={1.85} />
      </span>
      <ArrowRight size={compact ? 12 : 15} strokeWidth={2.4} className="text-[#d3fffc] transition-transform duration-200 group-hover:translate-x-[2px]" />
      <span className={`inline-flex shrink-0 items-center justify-center rounded-[6px] border border-[#d2fffa]/55 bg-white/20 text-white ${compact ? "h-[20px] w-[20px]" : "h-[24px] w-[24px]"}`}>
        <UserRound size={compact ? 13 : 15} strokeWidth={1.85} />
      </span>
    </span>
  );
}

const AIF_PDF_ICON = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/PDF.png";
const AIF_EXCEL_ICON = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/excel_icon_4.jpg";
const AIF_SHOPIFY_ICON = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/spfyicon.png";

// AIF_SELLER_DAILY_DISCOUNT_TILE_20261023
// Presentation tiles only. Bank transfers remain booked in payment totals.
const PAYMENT_META = [
  { method: "cash", label: "Készpénz", icon: Banknote },
  { method: "card", label: "Bankkártya", icon: CreditCard },
  { method: "discount", label: "Kedvezmény", icon: Percent },
  { method: "credit", label: "Utólag fizet", icon: WalletCards },
] as const;

type ProductFilterKey = "brand" | "gender" | "subcategory" | "size";
type ProductFilters = Record<ProductFilterKey, string[]>;

const FILTER_META: Array<{ key: ProductFilterKey; label: string }> = [
  { key: "brand", label: "Márka" },
  { key: "gender", label: "Nem" },
  { key: "subcategory", label: "Alkategória" },
  { key: "size", label: "Méret" },
];

function emptyProductFilters(): ProductFilters {
  return { brand: [], gender: [], subcategory: [], size: [] };
}

function normalizeGender(value?: string | null) {
  const raw = String(value || "").trim().toLowerCase();
  const compact = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (["women", "woman", "female", "femei", "femeie", "noi", "no", "dama"].includes(compact)) return "women";
  if (["men", "man", "male", "barbati", "barbat", "ferfi", "ffi"].includes(compact)) return "men";
  if (["kids", "kid", "copii", "copil", "gyerek", "junior", "youth", "children"].includes(compact)) return "kids";
  if (["boy", "boys", "baiat", "baieti", "kisfiu"].includes(compact)) return "boys";
  if (["girl", "girls", "fata", "fete", "kislany"].includes(compact)) return "girls";
  if (["unisex", "universal", "mixt", "mixed"].includes(compact)) return "unisex";
  return compact || "unisex";
}

function genderLabel(value: string) {
  if (value === "women") return "Női";
  if (value === "men") return "Férfi";
  if (value === "kids") return "Gyerek";
  if (value === "boys") return "Kisfiú";
  if (value === "girls") return "Kislány";
  if (value === "unisex") return "Unisex";
  return value || "Nincs megadva";
}

function productFilterValue(item: AifShopSaleCatalogItem, key: ProductFilterKey) {
  if (key === "brand") return String(item.brandName || "").trim();
  if (key === "gender") return normalizeGender(item.gender);
  if (key === "subcategory") return String(item.subcategoryName || item.categoryName || "").trim();
  return String(item.size || "").trim();
}

function uniqueFilterValues(items: AifShopSaleCatalogItem[], key: ProductFilterKey) {
  const found = new Map<string, string>();
  for (const item of items) {
    const value = productFilterValue(item, key);
    if (!value) continue;
    const normalized = value.toLocaleLowerCase("hu-HU");
    if (!found.has(normalized)) found.set(normalized, value);
  }
  return Array.from(found.values()).sort((a, b) => {
    if (key === "size") return a.localeCompare(b, "hu-HU", { numeric: true, sensitivity: "base" });
    return (key === "gender" ? genderLabel(a) : a).localeCompare(key === "gender" ? genderLabel(b) : b, "hu-HU", { sensitivity: "base" });
  });
}

function applyProductFilters<T extends AifShopSaleCatalogItem>(items: T[], filters: ProductFilters) {
  return items.filter((item) => FILTER_META.every(({ key }) => {
    const selected = filters[key];
    if (!selected.length) return true;
    const value = productFilterValue(item, key).toLocaleLowerCase("hu-HU");
    return selected.some((candidate) => candidate.toLocaleLowerCase("hu-HU") === value);
  }));
}

function productMatchesOtherFilters(
  item: AifShopSaleCatalogItem,
  filters: ProductFilters,
  exceptKey: ProductFilterKey,
) {
  return FILTER_META.every(({ key }) => {
    if (key === exceptKey) return true;
    const selected = filters[key];
    if (!selected.length) return true;
    const value = productFilterValue(item, key).toLocaleLowerCase("hu-HU");
    return selected.some((candidate) => candidate.toLocaleLowerCase("hu-HU") === value);
  });
}

function TouchFilterBar({
  items,
  filters,
  onToggle,
  onClear,
}: {
  items: AifShopSaleCatalogItem[];
  filters: ProductFilters;
  onToggle: (key: ProductFilterKey, value: string) => void;
  onClear: () => void;
}) {
  const [openKey, setOpenKey] = useState<ProductFilterKey | null>(null);
  const options = useMemo(() => ({
    brand: uniqueFilterValues(items, "brand"),
    gender: uniqueFilterValues(items, "gender"),
    subcategory: uniqueFilterValues(items, "subcategory"),
    size: uniqueFilterValues(items, "size"),
  }), [items]);
  const activeCount = FILTER_META.reduce((sum, item) => sum + filters[item.key].length, 0);

  return (
    <div className="mt-3 rounded-[22px] border border-[#9be9e5]/24 bg-[#253144]/78 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_META.map((item) => {
          const selectedCount = filters[item.key].length;
          const opened = openKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setOpenKey((current) => current === item.key ? null : item.key)}
              className={`inline-flex min-h-[52px] flex-1 touch-manipulation items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm text-white shadow-[0_8px_20px_rgba(42,141,139,0.16)] transition active:scale-[0.98] sm:min-w-[170px] ${
                opened || selectedCount
                  ? "border-[#b9f5f2]/60 bg-[#2a8d8b]"
                  : "border-[#9be9e5]/38 bg-[#267f7d] hover:bg-[#2a8d8b]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Filter size={17} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {selectedCount ? <span className="inline-flex min-w-7 items-center justify-center rounded-full border border-white/25 bg-white/14 px-2 py-0.5 text-xs">{selectedCount}</span> : null}
                {opened ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </span>
            </button>
          );
        })}

        {activeCount ? (
          <button
            type="button"
            onClick={() => { onClear(); setOpenKey(null); }}
            className="inline-flex min-h-[52px] touch-manipulation items-center justify-center gap-2 rounded-2xl border border-white/18 bg-[#354153] px-4 py-3 text-sm text-white transition hover:bg-[#3e4d63] active:scale-[0.98]"
          >
            <RotateCcw size={17} /> Törlés
          </button>
        ) : null}
      </div>

      {openKey ? (
        <div className="mt-3 rounded-2xl border border-[#9be9e5]/26 bg-[#303a4c] p-3 shadow-[0_18px_46px_rgba(0,0,0,0.24)]">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm text-white">{FILTER_META.find((item) => item.key === openKey)?.label}</p>
            <span className="text-xs text-white/48">Több érték is kijelölhető</span>
          </div>
          <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {options[openKey].map((value) => {
              const selected = filters[openKey].some((item) => item.toLocaleLowerCase("hu-HU") === value.toLocaleLowerCase("hu-HU"));
              const normalizedValue = value.toLocaleLowerCase("hu-HU");
              const optionCount = items.reduce((count, item) => {
                if (!productMatchesOtherFilters(item, filters, openKey)) return count;
                return productFilterValue(item, openKey).toLocaleLowerCase("hu-HU") === normalizedValue ? count + 1 : count;
              }, 0);
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => onToggle(openKey, value)}
                  className={`flex min-h-12 touch-manipulation items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition active:scale-[0.98] ${
                    selected
                      ? "border-[#b9f5f2]/60 bg-[#2a8d8b] text-white"
                      : "border-white/14 bg-[#3a4557] text-white/78 hover:border-[#7bd7d4]/42 hover:bg-[#425064]"
                  }`}
                >
                  <span className="truncate">{openKey === "gender" ? genderLabel(value) : value}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="inline-flex min-w-7 items-center justify-center rounded-full border border-white/15 bg-black/10 px-2 py-0.5 text-[10px] text-white/70">
                      {optionCount}
                    </span>
                    {selected ? <Check size={17} className="shrink-0" /> : null}
                  </span>
                </button>
              );
            })}
            {!options[openKey].length ? <div className="col-span-full py-5 text-center text-sm text-white/45">Ehhez a szűrőhöz nincs adat.</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** AllIn-stílusú helyszínválasztó, natív böngészős <select> nélkül. */
function AllInLocationPicker({
  locations,
  selectedCode,
  selectedName,
  ownLocationCode,
  loading,
  onSelect,
}: {
  locations: AifLocationDetail[];
  selectedCode: string;
  selectedName: string;
  ownLocationCode: string;
  loading: boolean;
  onSelect: (code: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!expanded) return;

    const selectedIndex = Math.max(0, locations.findIndex((item) => String(item.code) === String(selectedCode)));
    const focusFrame = window.requestAnimationFrame(() => optionRefs.current[selectedIndex]?.focus());

    const onOutsidePointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setExpanded(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // A külső Napi összesítés / Készlet ablak ESC-kezelője ne zárja be
      // az egész modalt, amikor csak ezt a listát szeretnénk becsukni.
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setExpanded(false);
      triggerRef.current?.focus();
    };

    document.addEventListener("pointerdown", onOutsidePointer, true);
    window.addEventListener("keydown", onEscape, true);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("pointerdown", onOutsidePointer, true);
      window.removeEventListener("keydown", onEscape, true);
    };
  }, [expanded, locations, selectedCode]);

  const focusOption = (index: number) => {
    if (!locations.length) return;
    optionRefs.current[(index + locations.length) % locations.length]?.focus();
  };

  return (
    <div
      ref={rootRef}
      className={`relative w-full min-w-0 flex-1 sm:max-w-[430px] ${expanded ? "z-[90]" : "z-10"}`}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setExpanded(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={loading || locations.length === 0}
        onClick={() => setExpanded((current) => !current)}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            if (!expanded) setExpanded(true);
            else focusOption(event.key === "ArrowUp" ? locations.length - 1 : 0);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-label={`Megtekintett készlethely: ${selectedName}`}
        className={`group flex h-12 w-full touch-manipulation items-center gap-3 rounded-2xl border px-3 text-left text-sm text-white outline-none transition disabled:cursor-wait disabled:opacity-65 focus-visible:ring-2 focus-visible:ring-[#b9f5f2]/75 ${
          expanded
            ? "border-[#c8fffc]/75 bg-[#319c99] shadow-[0_10px_28px_rgba(42,141,139,0.20)]"
            : "border-[#9be9e5]/38 bg-[#2a8d8b] hover:border-[#b9f5f2]/55 hover:bg-[#319c99]"
        }`}
      >
        <Store size={17} className="shrink-0 text-[#c9fffc]" />
        <span className="min-w-0 flex-1 truncate">{selectedName}</span>
        {loading ? (
          <Loader2 size={18} className="shrink-0 animate-spin text-white/80" />
        ) : (
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/16 bg-white/10 transition-transform ${expanded ? "rotate-180" : ""}`}>
            <ChevronDown size={17} className="text-white/90" />
          </span>
        )}
      </button>

      {expanded ? (
        <div className="absolute inset-x-0 top-full z-[100] mt-2 overflow-hidden rounded-[20px] border border-[#9be9e5]/45 bg-[#29384b] p-2 shadow-[0_24px_55px_rgba(9,18,35,0.55)]">
          <div className="flex items-center gap-2 px-3 pb-2 pt-1">
            <MapPin size={14} className="text-[#8ee6e2]" />
            <span className="text-[10px] uppercase tracking-[0.13em] text-[#bdf8f5]/75">Készlethely kiválasztása</span>
          </div>
          <div role="listbox" aria-label="Készlethely kiválasztása" className="max-h-64 space-y-1 overflow-y-auto overscroll-contain">
            {locations.map((item, index) => {
              const selected = String(item.code) === String(selectedCode);
              const isOwn = String(item.code) === String(ownLocationCode);
              const warehouse = String(item.location_type || "").toLowerCase().includes("warehouse") || String(item.name || "").toLocaleLowerCase("hu-HU").includes("raktár");
              const PlaceIcon = warehouse ? Boxes : Store;
              return (
                <button
                  key={item.id || item.code}
                  ref={(element) => { optionRefs.current[index] = element; }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setExpanded(false);
                    if (!selected) onSelect(String(item.code));
                    triggerRef.current?.focus();
                  }}
                  onKeyDown={(event) => {
                    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                      event.preventDefault();
                      if (event.key === "Home") focusOption(0);
                      else if (event.key === "End") focusOption(locations.length - 1);
                      else focusOption(index + (event.key === "ArrowDown" ? 1 : -1));
                    }
                  }}
                  className={`group flex min-h-[56px] w-full touch-manipulation items-center gap-3 rounded-[14px] border px-3 py-2 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#b9f5f2]/70 ${
                    selected
                      ? "border-[#9be9e5]/65 bg-[#2a8d8b] text-white shadow-[0_5px_14px_rgba(42,141,139,0.18)]"
                      : "border-white/10 bg-[#344358] text-white/85 hover:border-[#9be9e5]/40 hover:bg-[#40536a] hover:text-white"
                  }`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${selected ? "border-white/26 bg-white/15 text-white" : "border-[#9be9e5]/20 bg-[#2a8d8b]/16 text-[#8ee6e2]"}`}>
                    <PlaceIcon size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px]">{item.name}</span>
                    <span className={`mt-0.5 block text-[10px] ${selected ? "text-white/70" : "text-white/42"}`}>{isOwn ? "Saját hely" : "Csak megtekintés"}</span>
                  </span>
                  {selected ? <CheckCircle2 size={19} className="shrink-0 text-[#d7fffd]" /> : <ChevronRight size={16} className="shrink-0 text-white/28 group-hover:text-[#bff8f5]" />}
                </button>
              );
            })}
          </div>
          <p className="mx-1 mt-2 border-t border-white/10 px-2 pt-2 text-[10px] text-white/42">Másik hely készlete csak megtekinthető.</p>
        </div>
      ) : null}
    </div>
  );
}

function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

// A kasszában a román/magyar tagolás is érthető, pl. 10 141,90 / 10.141,90.
// A nem egyértelmű, hibás bevitelt nem változtatjuk csendben másik összegre.
function parseDayCloseCash(value: string): number | null {
  const raw = String(value ?? "").replace(/[\s\u00a0\u202f]/g, "");
  if (!raw) return null;
  let normalized = raw;
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw)) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(raw)) {
    normalized = raw.replace(/,/g, "");
  } else if (/^\d+(?:[.,]\d{1,2})?$/.test(raw)) {
    normalized = raw.replace(",", ".");
  } else {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : null;
}

function formatMoney(value: unknown) {
  return `${numberValue(value).toLocaleString("ro-RO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} RON`;
}

function todayIso() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Bucharest" });
}

function shiftIsoDate(value: string, amount: number) {
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return todayIso();
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("hu-HU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    timeZone: "UTC",
  });
}

const CASH_CALENDAR_WEEKDAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"] as const;

function cashCalendarMonthLabel(monthKey: string) {
  const match = String(monthKey || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1, 12));
  return date.toLocaleDateString("hu-HU", { year: "numeric", month: "long", timeZone: "UTC" });
}

function shiftCashCalendarMonth(monthKey: string, amount: number) {
  const match = String(monthKey || "").match(/^(\d{4})-(\d{2})$/);
  const base = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1, 12))
    : new Date(`${todayIso()}T12:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() + amount);
  return `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, "0")}`;
}

function cashCalendarGrid(monthKey: string) {
  const match = String(monthKey || "").match(/^(\d{4})-(\d{2})$/);
  const year = match ? Number(match[1]) : Number(todayIso().slice(0, 4));
  const month = match ? Number(match[2]) : Number(todayIso().slice(5, 7));
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const start = new Date(first);
  start.setUTCDate(first.getUTCDate() - mondayOffset);
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + index);
    const iso = day.toISOString().slice(0, 10);
    return {
      iso,
      day: day.getUTCDate(),
      inMonth: day.getUTCMonth() === month - 1,
    };
  });
}

const CASH_HISTORY_MONTHS = [
  "január", "február", "március", "április", "május", "június",
  "július", "augusztus", "szeptember", "október", "november", "december",
] as const;
const CASH_HISTORY_MONTHS_SHORT = [
  "jan", "feb", "márc", "ápr", "máj", "jún",
  "júl", "aug", "szept", "okt", "nov", "dec",
] as const;

function monthLabel(value: string) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return value;
  const month = Math.max(1, Math.min(12, Number(match[2])));
  return `${match[1]} ${CASH_HISTORY_MONTHS[month - 1]}`;
}

function validHistoryMonth(value?: string | null) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ""));
}

function historyMonthFromDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = date.toLocaleDateString("en-CA", { timeZone: "Europe/Bucharest" });
  return local.slice(0, 7);
}


function formatTime(value?: string | null) {
  if (!value) return "–";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "–";
  return date.toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" });
}


function formatExactDateTime(value?: string | null) {
  if (!value) return "–";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "–";
  return date.toLocaleString("hu-HU", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function localDateKey(value?: string | null) {
  if (!value) return "";
  const raw = String(value).trim();
  const plain = raw.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (plain) return plain[1];
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return date.toLocaleDateString("en-CA", { timeZone: "Europe/Bucharest" });
}

function formatCashPeriodDate(value?: string | null) {
  if (!value) return "–";
  const raw = String(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const date = iso
    ? new Date(`${iso[1]}-${iso[2]}-${iso[3]}T12:00:00`)
    : new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("hu-HU", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
}

function saleStatusLabel(value?: string | null) {
  const status = String(value || "").toLowerCase();
  if (status === "completed") return "Lezárva";
  if (status === "cancelled") return "Törölve";
  if (status === "refunded") return "Visszatérítve";
  if (status === "draft") return "Vázlat";
  return value || "–";
}

function paymentStatusLabel(value?: string | null) {
  const status = String(value || "").toLowerCase();
  if (status === "paid") return "Fizetve";
  if (status === "partial") return "Részben fizetve";
  if (status === "credit") return "Tartozás";
  if (status === "unpaid") return "Nincs fizetve";
  return value || "–";
}

type DailyClassifiableRecord = {
  recordType?: string | null;
  dailyCategory?: string | null;
  saleType?: string | null;
  paymentStatus?: string | null;
  balanceDue?: number | null;
};

// AIF_DAILY_CLASSIFICATION_BEGIN_20261022
function isDailyCreditRecord(item: DailyClassifiableRecord) {
  // A receipt belongs to the payment day even though the original sale was credit.
  if (String(item.recordType || "").toLowerCase() === "payment_settlement") return false;
  // Origin is stable; current paid/partial/unpaid status is not a historical category.
  if (item.dailyCategory === "credit" || String(item.saleType || "").toLowerCase() === "credit") return true;
  return numberValue(item.balanceDue) > 0.005 ||
    ["unpaid", "partial", "credit"].includes(String(item.paymentStatus || "").toLowerCase());
}
// AIF_DAILY_CLASSIFICATION_END_20261022

function safeColorHex(value?: string | null) {
  const raw = String(value || "").trim();
  return /^#[0-9a-f]{3,8}$/i.test(raw) ? raw : "";
}

function productCode(item: AifShopSaleCatalogItem) {
  return item.productCode || item.modelCode || item.internalSku || item.barcode || "–";
}

function exactCatalogMatch(item: AifShopSaleCatalogItem, query: string) {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return false;
  return [item.barcode, item.internalSku, item.productCode]
    .filter(Boolean)
    .some((value) => String(value).trim().toLowerCase() === wanted);
}

function employeeKey(value?: string | null) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("hu-HU");
}

function shiftPayment(snapshot: AifShopShiftSnapshot | null | undefined, method: string) {
  return (snapshot?.payments || []).find((item) => item.method === method) || {
    method,
    label: method,
    amount: 0,
    salesAmount: 0,
    customerPaymentAmount: 0,
    transactions: 0,
    customerPaymentTransactions: 0,
  };
}

function shiftCollectedTotal(snapshot: AifShopShiftSnapshot | null | undefined) {
  return ["cash", "card", "bank_transfer"].reduce(
    (sum, method) => sum + numberValue(shiftPayment(snapshot, method).amount),
    0,
  );
}

function shiftCustomerPaymentTotal(snapshot: AifShopShiftSnapshot | null | undefined) {
  return ["cash", "card", "bank_transfer"].reduce(
    (sum, method) => sum + numberValue(shiftPayment(snapshot, method).customerPaymentAmount),
    0,
  );
}

// AIF_SELLER_DAILY_REVENUE_SPLIT_V22
// A teljes napi bevételt kizárólag a már meglévő, könyvelt fizetésekből
// bontjuk fel: az új eladások után befolyt pénz + tartozásbefizetések.
// Ne számoljuk hozzá a kezdő kasszát, és ne könyveljünk új pénzmozgást.
function shiftRevenueBreakdown(snapshot: AifShopShiftSnapshot | null | undefined) {
  const collectedCents = Math.round(shiftCollectedTotal(snapshot) * 100);
  const debtCents = Math.round(shiftCustomerPaymentTotal(snapshot) * 100);
  return {
    collected: collectedCents / 100,
    newSales: (collectedCents - debtCents) / 100,
    debtPayments: debtCents / 100,
  };
}

function shiftStatusLabel(status?: string | null) {
  if (status === "accepted") return "Átvéve";
  if (status === "cancelled") return "Visszavonva";
  return "Átvételre vár";
}

function ProductImage({ src, title, large = false, compact = false }: { src?: string | null; title: string; large?: boolean; compact?: boolean }) {
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPosition, setPreviewPosition] = useState({ left: 12, top: 12, size: 256 });

  function updatePreviewPosition() {
    const anchor = anchorRef.current;
    if (!anchor || typeof window === "undefined") return;
    const rect = anchor.getBoundingClientRect();
    const margin = 12;
    const gap = 12;
    const size = Math.max(190, Math.min(288, window.innerWidth - margin * 2, window.innerHeight - margin * 2));
    let left = rect.right + gap;
    if (left + size > window.innerWidth - margin) left = rect.left - size - gap;
    left = Math.max(margin, Math.min(left, window.innerWidth - size - margin));

    let top = rect.top;
    if (top + size > window.innerHeight - margin) top = window.innerHeight - size - margin;
    top = Math.max(margin, top);
    setPreviewPosition({ left, top, size });
  }

  useEffect(() => {
    if (!previewOpen) return;
    updatePreviewPosition();
    const onMove = () => updatePreviewPosition();
    const onPointer = (event: PointerEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(event.target as Node)) setPreviewOpen(false);
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [previewOpen]);

  if (!src) {
    return (
      <span className={`flex shrink-0 items-center justify-center rounded-2xl border border-white/14 bg-white/95 ${large ? "h-24 w-24" : compact ? "h-[78px] w-[78px]" : "h-20 w-20"}`}>
        <PackageSearch size={large ? 34 : compact ? 24 : 28} className="text-[#526173]" />
      </span>
    );
  }

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`relative flex shrink-0 touch-manipulation items-center justify-center overflow-hidden rounded-2xl border border-white/14 bg-white/95 ${large ? "h-24 w-24" : compact ? "h-[78px] w-[78px]" : "h-20 w-20"}`}
        onMouseEnter={() => { updatePreviewPosition(); setPreviewOpen(true); }}
        onMouseLeave={() => setPreviewOpen(false)}
        onClick={(event) => { event.stopPropagation(); updatePreviewPosition(); setPreviewOpen((current) => !current); }}
        aria-label={`${title} képének nagyítása`}
      >
        <img src={src} alt="" className="h-full w-full rounded-2xl object-contain" />
      </button>
      {previewOpen && typeof document !== "undefined" ? createPortal(
        <span
          className="pointer-events-none fixed z-[420] flex items-center justify-center rounded-[22px] border border-[#9be9e5]/55 bg-white p-3 shadow-[0_28px_90px_rgba(0,0,0,0.52)]"
          style={{
            left: previewPosition.left,
            top: previewPosition.top,
            width: previewPosition.size,
            height: previewPosition.size,
          }}
        >
          <img src={src} alt={title} className="max-h-full max-w-full object-contain" />
        </span>,
        document.body,
      ) : null}
    </>
  );
}



/** Ár és szabad készlet: az eladóknak mindig ugyanabban a sorban, jól láthatóan. */
function SellerProductPriceStock({
  item,
  showPhysical = false,
}: {
  item: AifShopSaleCatalogItem & { lowStock?: boolean };
  showPhysical?: boolean;
}) {
  const free = numberValue(item.availableQty);
  const reserved = numberValue(item.reservedQty);
  const lowStock = item.lowStock ?? free <= 2;
  return (
    <div className="flex min-w-0 flex-col items-end justify-center gap-1.5">
      <div className="flex flex-nowrap items-stretch justify-end gap-2">
        <span className="inline-flex min-h-[43px] shrink-0 flex-col items-center justify-center whitespace-nowrap rounded-xl border border-[#9be9e5]/32 bg-[#24545b] px-3 py-1 text-[17px] leading-tight tabular-nums tracking-tight text-[#e6fffd]">
          {formatMoney(item.sellPrice)}
          {numberValue(item.sellPrice) > 0 && <WarehousePrpLine value={warehousePrp(item)} />}
        </span>
        <span className={`inline-flex min-h-[43px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border px-3 text-[17px] tabular-nums tracking-tight ${free === 0 && reserved > 0 ? "border-amber-200/45 bg-amber-500/18 text-amber-50" : lowStock ? "border-red-300/65 bg-[#E21C2A] text-white" : "border-[#9be9e5]/45 bg-[#2a8d8b]/28 text-[#e6fffd]"}`}>
          {free} db <span className="ml-1.5 text-[11px] opacity-80">szabad</span>
        </span>
      </div>
      {showPhysical ? (
        <span className="whitespace-nowrap text-[10px] tabular-nums text-white/54">
          Fizikai: {numberValue(item.qty)} db{reserved > 0 ? `  •  Foglalt: ${reserved} db` : ""}
        </span>
      ) : null}
    </div>
  );
}

/** Másodlagos, halk képgomb, amely nem versenyez az árral és a készlettel. */
function SellerGalleryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Termékképek feltöltése és kezelése"
      aria-label="Termékképek feltöltése és kezelése"
      className="mt-1.5 inline-flex min-h-[27px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.035] px-2 text-[10px] text-white/56 transition hover:border-[#9be9e5]/35 hover:bg-[#108D8B]/15 hover:text-[#defffc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9be9e5]/60"
    >
      <ImagePlus size={13} strokeWidth={1.7} /> Képek
    </button>
  );
}


// AIF_SELLER_SHARED_GALLERY_20261104
// A bolti felulet ES a raktar ugyanazt az izolalt /variants/:id/gallery API-t
// hasznalja. A feltoltes bolti, korlatozott R2 vegponton at tortenik.
const SELLER_GALLERY_MAX = 60;
const SELLER_GALLERY_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

type SellerGalleryResponse = {
  ok: true;
  variantId: string;
  images: string[];
  imageUrl: string | null;
  imageCount: number;
  siblingCount?: number;
  updatedVariantIds?: string[];
  galleryConflict?: boolean;
  shopifySync?: "queued" | "processing" | "error" | "not_needed";
  syncWarning?: string | null;
};

function sellerGalleryImages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((url) => String(url || "").trim())
    .filter((url) => /^https:\/\//i.test(url)))).slice(0, SELLER_GALLERY_MAX);
}

async function sellerGalleryFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "include", cache: "no-store", ...init });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || payload.ok === false) {
    const error = new Error(String(payload?.error || `HTTP ${response.status}: a képtár nem érhető el.`)) as Error & { code?: string; status?: number };
    error.code = String(payload?.code || "");
    error.status = response.status;
    throw error;
  }
  return payload as T;
}

function sellerGalleryPendingKey(variantId: string) {
  return `allin:shop-gallery:pending:${variantId}`;
}

function SellerProductGalleryModal({
  item,
  onClose,
  onSaved,
}: {
  item: AifShopSaleCatalogItem;
  onClose: () => void;
  onSaved: (images: string[], affectedVariantIds: string[]) => void;
}) {
  const galleryUrl = `/api/aif/variants/${encodeURIComponent(item.variantId)}/gallery`;
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [urlOpen, setUrlOpen] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [pendingImages, setPendingImages] = useState<string[]>(() => {
    try { return sellerGalleryImages(JSON.parse(sessionStorage.getItem(sellerGalleryPendingKey(item.variantId)) || "[]")); }
    catch { return []; }
  });
  const fileRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  const currentServerRef = useRef<string[]>([]);

  function rememberPending(urls: string[]) {
    const next = sellerGalleryImages(urls);
    setPendingImages(next);
    try {
      if (next.length) sessionStorage.setItem(sellerGalleryPendingKey(item.variantId), JSON.stringify(next));
      else sessionStorage.removeItem(sellerGalleryPendingKey(item.variantId));
    } catch { /* A sessionStorage tiltasa nem allithatja le a feltoltest. */ }
  }

  async function readGallery() {
    return sellerGalleryFetch<SellerGalleryResponse>(`${galleryUrl}?_=${Date.now()}`, {
      signal: AbortSignal.timeout(25_000),
    });
  }

  async function reload() {
    if (busyRef.current) return;
    setLoading(true);
    setError("");
    try {
      const data = await readGallery();
      const urls = sellerGalleryImages(data.images);
      currentServerRef.current = urls;
      setImages(urls);
      if (data.galleryConflict) setError("Egyes méretekhez eltérő régi képek vannak elmentve. A rendszer nem írja felül ezeket automatikusan; a főnöknek kell egyeztetnie.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A képek betöltése sikertelen.");
    } finally { setLoading(false); }
  }

  useEffect(() => {
    void reload();
    // A megnyitott termek sajat allapotot kap, valtozatok kozott nem marad bent foto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.variantId]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => previousFocus?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const elements = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
        ) || []).filter((element) => element.offsetWidth > 0 || element.offsetHeight > 0);
        if (elements.length) {
          const first = elements[0];
          const last = elements[elements.length - 1];
          if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialogRef.current)) {
            event.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (!busyRef.current) onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  async function persist(next: string[], expected: string[]) {
    const saved = await sellerGalleryFetch<SellerGalleryResponse>(galleryUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: next, expectedImages: expected }),
      signal: AbortSignal.timeout(30_000),
    });
    if (JSON.stringify(sellerGalleryImages(saved.images)) !== JSON.stringify(next) || saved.imageCount !== next.length) {
      throw new Error("A szerver nem a teljes kért galériát igazolta vissza. Ellenőrizd a képeket.");
    }
    const checked = await readGallery();
    if (JSON.stringify(sellerGalleryImages(checked.images)) !== JSON.stringify(next) || checked.imageCount !== next.length) {
      throw new Error("A visszaolvasás eltérő képeket mutat. Nem tekintjük késznek a mentést.");
    }
    currentServerRef.current = [...next];
    setImages([...next]);
    const affectedIds = Array.from(new Set([item.variantId, ...(saved.updatedVariantIds || [])]));
    onSaved(next, affectedIds);
    setNotice(saved.shopifySync === "queued" || saved.shopifySync === "processing" ? "Mentve • Shopify szinkron folyamatban" : "Mentve");
    if (saved.syncWarning || saved.shopifySync === "error") {
      setError(saved.syncWarning || "A képek mentve vannak, de a Shopify-képszinkron várólistáját ellenőrizni kell.");
    }
    return saved;
  }

  // Fokep, sorrend, torles: azonnali mentes. A legutobb olvasott keplistat
  // feltetelnek adjuk meg, ezert a fonok friss kepei nem irhatok felul veletlenul.
  async function changeImages(next: string[]): Promise<boolean> {
    if (busyRef.current || loading) return false;
    const desired = sellerGalleryImages(next);
    const expected = [...currentServerRef.current];
    if (JSON.stringify(desired) === JSON.stringify(expected)) return true;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    setImages(desired);
    setProgress("Galéria mentése és ellenőrzése…");
    try {
      await persist(desired, expected);
      return true;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "A képek mentése nem sikerült.";
      setError(message);
      try {
        const refreshed = await readGallery();
        currentServerRef.current = sellerGalleryImages(refreshed.images);
        setImages(currentServerRef.current);
      } catch {
        setImages(expected);
      }
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
      setProgress("");
    }
  }

  // Feltoltes kozben a legfrissebb kozponti kepeket olvassuk vissza, ES csak
  // az uj R2 URL-eket fuzzuk hozza. Elavult helyi keplista nem torolheti mas
  // dolgozo kepeit. 3 parhuzamos feltoltes / kor, akar 60 kepig.
  async function uploadFiles(files: File[]) {
    if (!files.length || loading || busyRef.current) return;
    const invalid = files.find((file) => !SELLER_GALLERY_IMAGE_TYPES.has(file.type) || file.size <= 0 || file.size > 10 * 1024 * 1024);
    if (invalid) {
      setError(`Nem megfelelő kép: ${invalid.name}. JPG, PNG, WebP, GIF vagy AVIF, legfeljebb 10 MB/fájl.`);
      return;
    }
    if (files.length + images.length + pendingImages.length > SELLER_GALLERY_MAX) {
      setError(`Legfeljebb ${SELLER_GALLERY_MAX} kép tárolható egy termékhez. Most ${images.length} mentett és ${pendingImages.length} várakozó képed van.`);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    const uploaded: string[] = [];
    const failures: string[] = [];
    try {
      for (let i = 0; i < files.length; i += 3) {
        const chunk = files.slice(i, i + 3);
        setProgress(`Képek feltöltése: ${i + 1}–${Math.min(i + chunk.length, files.length)} / ${files.length}`);
        const results = await Promise.allSettled(chunk.map(async (file) => {
          const body = new FormData();
          body.append("file", file);
          body.append("variantId", item.variantId);
          const result = await sellerGalleryFetch<{ ok: true; url: string }>("/api/uploads/r2/shop-gallery", {
            method: "POST", body, signal: AbortSignal.timeout(95_000),
          });
          if (!/^https:\/\//i.test(result.url)) throw new Error("A képtár nem adott nyilvános HTTPS-hivatkozást.");
          return result.url;
        }));
        results.forEach((result, index) => {
          if (result.status === "fulfilled") uploaded.push(result.value);
          else failures.push(`${chunk[index].name}: ${result.reason instanceof Error ? result.reason.message : "Feltöltési hiba"}`);
        });
        if (uploaded.length) rememberPending([...pendingImages, ...uploaded]);
      }
      if (!uploaded.length) {
        setError(`Egy kép sem került fel. ${failures.slice(0, 3).join(" | ")}`);
        return;
      }
      setProgress("Új képek hozzáadása a közös galériához…");
      let saved = false;
      // A kozben tortent modositas miatti 409-nel ujraolvassuk es a kepet
      // hozzaadjuk, nem irjuk felul a frissen erkezett tobbi kepet.
      for (let attempt = 0; attempt < 3 && !saved; attempt += 1) {
        const fresh = await readGallery();
        const baseline = sellerGalleryImages(fresh.images);
        const desired = sellerGalleryImages([...baseline, ...pendingImages, ...uploaded]);
        if (new Set([...baseline, ...pendingImages, ...uploaded]).size > SELLER_GALLERY_MAX) {
          throw new Error("Időközben betelt a 60 képes galéria. A feltöltött képek megmaradtak az újrapróbáláshoz.");
        }
        try {
          await persist(desired, baseline);
          rememberPending([]);
          saved = true;
        } catch (caught) {
          const conflict = caught as Error & { code?: string };
          if (conflict.code !== "gallery_changed_reload_required" || attempt === 2) throw caught;
        }
      }
      if (failures.length) setError(`${uploaded.length}/${files.length} kép sikerült. Ezek hibáztak: ${failures.slice(0, 4).join(" | ")}`);
    } catch (caught) {
      // A mar feltoltott file-ok R2 URL-jeit nem veszitjuk el.
      rememberPending([...pendingImages, ...uploaded]);
      setError(`${caught instanceof Error ? caught.message : "A közös galéria mentése nem sikerült."} A már feltöltött képek megtarthatók az „Újramentés” gombbal.`);
    } finally {
      busyRef.current = false;
      setBusy(false);
      setProgress("");
    }
  }

  async function recoverPending() {
    if (busyRef.current || !pendingImages.length) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setProgress("Korábban feltöltött képek ellenőrzése…");
    try {
      const fresh = await readGallery();
      const base = sellerGalleryImages(fresh.images);
      const combined = sellerGalleryImages([...base, ...pendingImages]);
      if (combined.length < new Set([...base, ...pendingImages]).size) throw new Error("Nincs elég hely a galériában a várakozó képeknek.");
      await persist(combined, base);
      rememberPending([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Az újramentés sikertelen. A várakozó képek megmaradtak.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      setProgress("");
    }
  }

  async function addUrl() {
    const value = urlInput.trim();
    if (!/^https:\/\//i.test(value) || value.length > 2048) {
      setError("Nyilvános HTTPS-kép URL-t adj meg (legfeljebb 2048 karakter).");
      return;
    }
    if (images.includes(value) || images.length >= SELLER_GALLERY_MAX) {
      setError(images.includes(value) ? "Ez a kép már szerepel a galériában." : "A galéria megtelt.");
      return;
    }
    if (await changeImages([...images, value])) setUrlInput("");
  }

  const main = images[0] || "";
  const disabled = busy || loading;

  // Négy kép a főkép mellett, a többi teljes szélességben. Nincs külön
  // görgethető jobb oldali oszlop: sok képnél csak a teljes ablak görgethető.
  const galleryTile = (url: string, index: number, compact = false) => (
    <article
      key={url}
      className={`group min-w-0 rounded-[16px] border p-1.5 transition-colors ${
        index === 0
          ? "border-[#78d8d2]/85 bg-[#225b64]/50"
          : "border-white/15 bg-[#354255] hover:border-[#8bdad6]/50"
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => void changeImages([url, ...images.filter((candidate) => candidate !== url)])}
        aria-label={`${index + 1}. kép főképpé tétele`}
        title={index === 0 ? "Jelenlegi főkép" : "Főképnek kijelölés"}
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-[11px] bg-white outline-none transition focus-visible:ring-2 focus-visible:ring-[#9be9e5] disabled:opacity-60 ${
          compact ? "h-[116px] sm:h-[134px]" : "h-[136px] xl:h-[154px]"
        }`}
      >
        <img
          src={url}
          alt={`${item.title}, ${index + 1}. kép`}
          className="h-full w-full object-contain p-1.5 transition-transform duration-200 group-hover:scale-[1.035]"
          loading={index < 4 ? "eager" : "lazy"}
        />
        {index === 0 ? (
          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-[#108D8B] px-2 py-1 text-[10px] text-white shadow-sm">
            <Star size={11} fill="currentColor" /> Főkép
          </span>
        ) : null}
      </button>
      <div className="mt-1.5 flex min-h-8 items-center justify-between gap-1 px-0.5">
        <span className={`rounded-md px-1.5 py-1 text-[11px] tabular-nums ${index === 0 ? "text-[#bff8f5]" : "text-white/60"}`}>
          {index + 1}.
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={disabled || index === 0}
            onClick={() => {
              const next = [...images];
              [next[index - 1], next[index]] = [next[index], next[index - 1]];
              void changeImages(next);
            }}
            aria-label={`${index + 1}. kép előrébb`}
            title="Előrébb"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/72 transition hover:bg-white/10 hover:text-white disabled:opacity-25"
          ><ArrowLeft size={15} /></button>
          <button
            type="button"
            disabled={disabled || index === images.length - 1}
            onClick={() => {
              const next = [...images];
              [next[index + 1], next[index]] = [next[index], next[index + 1]];
              void changeImages(next);
            }}
            aria-label={`${index + 1}. kép hátrébb`}
            title="Hátrébb"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/72 transition hover:bg-white/10 hover:text-white disabled:opacity-25"
          ><ArrowRight size={15} /></button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => void changeImages(images.filter((candidate) => candidate !== url))}
            aria-label={`${index + 1}. kép törlése`}
            title="Kép törlése"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-300 transition hover:bg-rose-600/25 hover:text-rose-100 disabled:opacity-25"
          ><Trash2 size={15} /></button>
        </div>
      </div>
    </article>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[1650] flex items-center justify-center bg-[#07121f]/88 p-2.5 backdrop-blur-[10px] sm:p-5"
      onMouseDown={(event) => { if (event.currentTarget === event.target && !busy) onClose(); }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`${item.title} képgalériája`}
        className="flex max-h-[94dvh] w-full max-w-[1080px] flex-col overflow-hidden rounded-[26px] border border-[#80d8d2]/45 bg-[#303a4c] text-white shadow-[0_42px_130px_rgba(0,0,0,0.73)]"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#183c4b] via-[#236368] to-[#108D8B] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10"><Images size={21}/></span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.14em] text-[#d4fffc]/68">Termékképek</p>
              <h2 className="mt-0.5 truncate text-lg sm:text-xl" title={item.title}>{item.title}</h2>
              <p className="mt-0.5 truncate text-[11px] text-white/62">{productCode(item)} • {item.colorName || "–"} • {item.size || "–"}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-lg border border-white/22 bg-white/10 px-2.5 py-1.5 text-[11px] tabular-nums text-white/90">{images.length} / {SELLER_GALLERY_MAX}</span>
            <button type="button" onClick={onClose} disabled={busy} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-black/10 transition hover:bg-white/15 disabled:opacity-35" aria-label="Képgaléria bezárása"><X size={18}/></button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {error ? <div role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-rose-300/45 bg-rose-700/20 px-3 py-2.5 text-xs leading-5 text-rose-50"><TriangleAlert size={16} className="mt-0.5 shrink-0"/><span>{error}</span></div> : null}
          {notice && !error ? <div role="status" className="mb-3 flex items-center gap-2 rounded-xl border border-[#9be9e5]/32 bg-[#108D8B]/16 px-3 py-2 text-xs text-[#d7fffd]"><CheckCircle2 size={16}/>{notice}</div> : null}
          {progress ? <div role="status" className="mb-3 flex items-center gap-2 rounded-xl border border-sky-200/26 bg-sky-500/10 px-3 py-2.5 text-xs text-sky-50"><Loader2 size={16} className="animate-spin"/> {progress}</div> : null}
          {pendingImages.length ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/40 bg-amber-400/10 px-3 py-2.5">
              <p className="text-xs text-amber-50">{pendingImages.length} kép mentésre vár</p>
              <button type="button" disabled={disabled} onClick={() => void recoverPending()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-100/40 bg-amber-500/22 px-3 text-xs text-amber-50 hover:bg-amber-500/35 disabled:opacity-40"><RefreshCw size={14}/> Újramentés</button>
            </div>
          ) : null}

          <div
            className={`relative rounded-[20px] border transition-colors ${dropActive ? "border-[#b4f6f1] bg-[#108D8B]/18" : "border-white/10 bg-[#293648]/50"}`}
            onDragOver={(event) => { event.preventDefault(); if (!disabled) setDropActive(true); }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropActive(false); }}
            onDrop={(event) => { event.preventDefault(); setDropActive(false); if (!disabled) void uploadFiles(Array.from(event.dataTransfer.files || [])); }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 px-3 py-2.5 sm:px-4">
              <div className="flex items-center gap-2.5">
                <Images size={17} className="text-[#97e9e2]"/>
                <span className="text-[13px] text-white/85">Galéria</span>
                <span className="text-[11px] tabular-nums text-white/42">{images.length} kép</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setUrlOpen((value) => !value)} className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] transition ${urlOpen ? "border-[#8dded8]/48 bg-[#108D8B]/20 text-white" : "border-white/12 bg-white/[0.035] text-white/62 hover:border-white/28 hover:text-white"}`} aria-expanded={urlOpen}><Plus size={14}/> Kép URL</button>
                <button type="button" disabled={disabled || images.length >= SELLER_GALLERY_MAX} onClick={() => fileRef.current?.click()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#8ee2dc]/60 bg-[#108D8B] px-4 text-[12px] text-white transition hover:bg-[#159d99] disabled:cursor-not-allowed disabled:opacity-35"><ImagePlus size={16}/> Képek feltöltése</button>
                <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={disabled} className="sr-only" onChange={(event) => { const chosen = Array.from(event.target.files || []) as File[]; event.target.value = ""; void uploadFiles(chosen); }}/>
              </div>
            </div>

            {urlOpen ? (
              <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
                <input disabled={disabled} value={urlInput} onChange={(event) => setUrlInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addUrl(); } }} placeholder="https://…" aria-label="Képlink" className="h-10 min-w-[170px] flex-1 rounded-lg border border-white/18 bg-[#263245] px-3 text-xs text-white outline-none placeholder:text-white/38 focus:border-[#a5f4ef]"/>
                <button type="button" disabled={disabled || !urlInput.trim()} onClick={() => void addUrl()} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#a5f4ef]/38 bg-[#108D8B]/25 px-3 text-xs text-[#d7fffd] hover:bg-[#108D8B]/50 disabled:opacity-35"><Plus size={15}/> Hozzáadás</button>
              </div>
            ) : null}

            {dropActive && !disabled ? (
              <div className="pointer-events-none absolute inset-1 z-10 flex flex-col items-center justify-center gap-2 rounded-[17px] border-2 border-dashed border-[#b9f5f2] bg-[#163d4b]/94 text-[#e8fffc] shadow-xl">
                <UploadCloud size={36}/><span className="text-base">Képek ide</span>
              </div>
            ) : null}

            <div className="p-2.5 sm:p-3">
              {loading ? (
                <div className="flex min-h-[250px] items-center justify-center gap-3 text-sm text-white/60"><Loader2 size={20} className="animate-spin"/> Képek betöltése…</div>
              ) : !main ? (
                <button type="button" disabled={disabled} onClick={() => fileRef.current?.click()} className="mx-auto flex min-h-[228px] w-full max-w-[650px] flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[#87dcd6]/40 bg-[#108D8B]/[0.07] text-[#e7fffc] transition hover:border-[#b8f5ef]/70 hover:bg-[#108D8B]/15 disabled:opacity-40">
                  <UploadCloud size={34} strokeWidth={1.5} className="text-[#9ce9e3]"/>
                  <span className="text-[15px]">Képek kiválasztása</span>
                  <span className="text-[11px] text-white/45">JPG · PNG · WebP · GIF · AVIF</span>
                </button>
              ) : (
                <>
                  <div className="grid items-stretch gap-2.5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
                    <section
                      className={`relative flex min-h-[255px] items-center justify-center overflow-hidden rounded-[17px] border border-white/45 bg-white shadow-[0_12px_30px_rgba(0,0,0,0.16)] sm:min-h-[310px] ${images.length >= 3 ? "lg:min-h-[390px]" : "lg:min-h-[235px]"}`}
                      aria-label="Főkép előnézete"
                    >
                      <img src={main} alt={`${item.title} főképe`} className="absolute inset-0 h-full w-full object-contain p-4 sm:p-5"/>
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#108D8B] px-3 py-1.5 text-[11px] text-white shadow-sm"><Star size={12} fill="currentColor"/> Főkép</span>
                      <span className="absolute bottom-3 right-3 rounded-md border border-slate-200/75 bg-white/90 px-2 py-1 text-[10px] tabular-nums text-slate-600">1 / {images.length}</span>
                    </section>
                    <div className="grid min-w-0 grid-cols-2 content-start gap-2.5">
                      {images.slice(0, 4).map((url, index) => galleryTile(url, index))}
                    </div>
                  </div>
                  {images.length > 4 ? (
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                      {images.slice(4).map((url, index) => galleryTile(url, index + 4, true))}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-white/12 bg-[#263347] px-4 py-3 sm:px-5">
          <button type="button" disabled={disabled} onClick={() => void reload()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/18 bg-white/5 px-3 text-xs transition hover:bg-white/10 disabled:opacity-35"><RefreshCw size={15}/> Frissítés</button>
          <button type="button" disabled={busy} onClick={onClose} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#a5f4ef]/45 bg-[#108D8B] px-5 text-sm transition hover:bg-[#18a39f] disabled:opacity-40"><Check size={17}/> Kész</button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

function CustomerQuickViewModal({
  detail,
  loading,
  error,
  fallbackName,
  year,
  onClose,
}: {
  detail: AifShopCustomerDetail | null;
  loading: boolean;
  error: string;
  fallbackName: string;
  year: number;
  onClose: () => void;
}) {
  const customer = detail?.item || null;
  const summary = detail?.summary || null;
  const address = customer
    ? [
        [customer.localityName || customer.city, customer.countyName].filter(Boolean).join(", "),
        customer.address,
        customer.postalCode,
      ].filter(Boolean).join(" • ")
    : "";

  return createPortal(
    <div
      className="fixed inset-0 z-[535] flex items-center justify-center bg-[#0f172a]/88 p-3 backdrop-blur-md sm:p-5"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <section className="flex max-h-[91vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[28px] border border-[#9be9e5]/42 bg-[#303a4c] text-white shadow-[0_42px_130px_rgba(0,0,0,0.68)]">
        <header className="flex items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#234b52] via-[#276f70] to-[#2a8d8b] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/28 bg-white/10 text-white">
              <UserRound size={23} />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.16em] text-white/58">Kliens adatlap</p>
              <h3 className="mt-1 truncate text-xl text-white sm:text-2xl">
                {customer?.fullName || fallbackName || "Kliens"}
              </h3>
              <p className="mt-1 text-[11px] text-white/62">A kiválasztott kliens összes fontos adata</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/22 bg-black/10 text-white transition hover:bg-white/10"
            aria-label="Kliens adatlap bezárása"
          >
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="flex min-h-[360px] items-center justify-center gap-3 text-white/58">
              <Loader2 size={22} className="animate-spin text-[#8ee6e2]" />
              Kliensadatlap betöltése…
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-300/45 bg-red-600/18 px-4 py-4 text-sm text-red-50">
              {error}
            </div>
          ) : detail && customer && summary ? (
            <div className="space-y-3">
              <section className="rounded-[22px] border border-white/12 bg-[#374357] p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h4 className="truncate text-xl text-white">{customer.fullName}</h4>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-white/58">
                      {customer.phone ? (
                        <span className="inline-flex items-center gap-2">
                          <Phone size={14} className="text-[#8ee6e2]" /> {customer.phone}
                        </span>
                      ) : null}
                      {customer.email ? (
                        <span className="inline-flex items-center gap-2">
                          <Mail size={14} className="text-[#8ee6e2]" /> {customer.email}
                        </span>
                      ) : null}
                    </div>
                    {address ? (
                      <p className="mt-2 flex items-start gap-2 text-[12px] leading-relaxed text-white/52">
                        <MapPin size={14} className="mt-0.5 shrink-0 text-[#8ee6e2]" />
                        <span>{address}</span>
                      </p>
                    ) : null}
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#9be9e5]/28 bg-[#2a8d8b]/14 px-3 py-2 text-[11px] text-[#d7fffd]">
                    <ShoppingBag size={14} />
                    {summary.saleCount} vásárlás
                  </span>
                </div>
              </section>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/12 p-3">
                  <p className="text-[9px] uppercase tracking-[0.11em] text-[#d7fffd]/56">{year}. évi vásárlás</p>
                  <p className="mt-2 text-2xl tabular-nums text-[#d7fffd]">{formatMoney(summary.yearPurchaseTotal)}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#293548] p-3">
                  <p className="text-[9px] uppercase tracking-[0.11em] text-white/42">Összes vásárlás</p>
                  <p className="mt-2 text-2xl tabular-nums text-white">{formatMoney(summary.lifetimePurchaseTotal)}</p>
                </div>
                <div className={`rounded-2xl border p-3 ${
                  numberValue(summary.openBalance) > 0.005
                    ? "border-red-300/70 bg-[#E21C2A] text-white shadow-[0_8px_20px_rgba(226,28,42,0.20)]"
                    : "border-[#7bd7d4]/25 bg-[#2a8d8b]/14 text-[#d7fffd]"
                }`}>
                  <p className="text-[9px] uppercase tracking-[0.11em] opacity-75">Nyitott tartozás</p>
                  <p className="mt-2 text-2xl tabular-nums">{formatMoney(summary.openBalance)}</p>
                  <p className="mt-1 text-[10px] opacity-70">{summary.openSales} nyitott vásárlás</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#293548] p-3">
                  <p className="text-[9px] uppercase tracking-[0.11em] text-white/42">Utolsó vásárlás</p>
                  <p className="mt-2 text-sm text-white">{summary.lastSaleAt ? formatExactDateTime(summary.lastSaleAt) : "–"}</p>
                </div>
              </div>

              <section className="rounded-[22px] border border-white/12 bg-[#374357] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.12em] text-white/42">Vásárlási előzmények</p>
                    <h4 className="mt-1 text-base text-white">Legutóbbi bizonylatok</h4>
                  </div>
                  <span className="rounded-full border border-white/12 bg-black/10 px-2.5 py-1 text-[10px] text-white/55">
                    {detail.sales.length} bizonylat
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  {detail.sales.slice(0, 12).map((sale) => (
                    <div
                      key={sale.id}
                      className={`grid gap-2 rounded-xl border px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_150px_150px] sm:items-center ${
                        numberValue(sale.balanceDue) > 0.005
                          ? "border-red-300/30 bg-red-950/16"
                          : "border-white/10 bg-[#293548]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-white">
                          <span className="whitespace-nowrap tabular-nums">{formatExactDateTime(sale.soldAt)}</span>
                          <span className="text-white/26">•</span>
                          <span className="truncate text-[#d7fffd]">{sale.actor || "–"}</span>
                        </p>
                        <p className="mt-1 truncate text-[9px] uppercase tracking-[0.08em] text-white/30">
                          Bizonylat: {sale.saleNumber}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-[9px] uppercase tracking-[0.08em] text-white/35">Összeg</p>
                        <p className="mt-1 text-sm text-white">{formatMoney(sale.total)}</p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-[9px] uppercase tracking-[0.08em] text-white/35">Tartozás</p>
                        <p className={`mt-1 text-sm ${numberValue(sale.balanceDue) > 0.005 ? "text-red-100" : "text-[#bdf8f5]"}`}>
                          {formatMoney(sale.balanceDue)}
                        </p>
                      </div>
                    </div>
                  ))}
                  {!detail.sales.length ? (
                    <div className="rounded-xl border border-dashed border-white/12 px-4 py-7 text-center text-sm text-white/40">
                      Nincs vásárlási előzmény.
                    </div>
                  ) : null}
                </div>
              </section>

              {customer.notes ? (
                <section className="rounded-2xl border border-white/10 bg-[#293548] px-4 py-3">
                  <p className="text-[9px] uppercase tracking-[0.11em] text-white/38">Kliens megjegyzése</p>
                  <p className="mt-2 whitespace-pre-wrap text-[12px] leading-relaxed text-white/66">{customer.notes}</p>
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </div>,
    document.body,
  );
}


function renderExchangeImage(src: string | null | undefined, title: string) {
  return <ProductImage src={src} title={title} compact />;
}

function DailyExchangeRow({ item, locationCode, rowNumber, expanded, onToggle }: {
  item: AifShopDailyProductItem;
  locationCode: string;
  rowNumber?: number;
  expanded: boolean;
  onToggle?: () => void;
}) {
  const panelId = useId();
  const returnOnly = !!item.exchangeReturnOnly;
  const label = returnOnly ? "Visszáru" : "Csere";
  const difference = numberValue(item.exchangeDifference);
  const extraReturns = numberValue(item.returnedLineCount) - 1;
  const multiExchange = numberValue(item.replacementLineCount) > 1;
  const hasMoney = numberValue(item.settlementAmount) > 0.005;
  const hasVoucher = numberValue(item.voucherRestored) > 0.005;
  const settlement = hasMoney ? item.paymentLabel
    : item.creditReturn ? "Tartozás csökkentése"
    : hasVoucher ? "Utalványra visszaírva" : "Nincs pénzmozgás";
  const canExpand = !!item.saleId && !!onToggle;

  return (
    <article className={`min-w-0 px-3 py-3.5 sm:px-4 ${expanded ? "bg-[#30475a]" : "bg-[#2c3d50]"}`}>
      <div className="flex flex-wrap items-center gap-3.5">
        <div className="flex min-w-0 flex-[1_1_290px] items-center gap-2 sm:gap-3.5">
          {returnOnly ? <AllInReturnBadge /> : <AllInExchangeBadge rowNumber={rowNumber} />}
          <ProductImage src={item.imageUrl} title={item.title} compact />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h4 className="text-[15px] font-medium leading-5 text-white">{item.title}</h4>
            <p className="mt-1 text-xs text-white/75">{[item.brandName, item.subcategoryName, item.colorName, item.size].filter(Boolean).join(" • ")}</p>
            <p className="mt-1 text-[11px] text-[#ade6f9]">{[item.productCode, item.barcode].filter(Boolean).join(" • ")}</p>
            {returnOnly && extraReturns > 0 ? <p className="mt-1 text-xs text-amber-100">+ {extraReturns} további visszahozott tétel</p> : null}
            <p className="mt-1 text-[11px] text-white/65">{[formatTime(item.soldAt), item.saleNumber, item.customerName].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {canExpand ? (
            <AllInTransactionToggle returnOnly={returnOnly} expanded={expanded} panelId={panelId} onToggle={onToggle} />
          ) : <span className="text-sm font-medium text-[#bdf8f5]">{label}</span>}
          <span className="rounded-lg border border-white/20 bg-black/10 px-2.5 py-1.5 text-xs text-white">{returnOnly && extraReturns > 0 ? "Összesen " : ""}{item.qty} db</span>
        </div>
        <div className="ml-auto w-full min-w-0 space-y-1.5 rounded-xl border border-white/10 bg-[#243245] px-3 py-2 text-xs tabular-nums sm:w-[260px]">
          <div className="flex flex-wrap justify-between gap-x-2 text-white/80">
            <span>{returnOnly ? "Visszahozott érték" : numberValue(item.discountTotal) > 0.005 ? "Elvitt érték akciósan" : "Elvitt termék"}</span>
            <span className="font-medium text-white">{formatMoney(returnOnly ? item.returnCredit : item.netTotal ?? item.revenue)}</span>
          </div>
          {!returnOnly && numberValue(item.discountTotal) > 0.005 ? (
            <div className="flex flex-wrap justify-between gap-x-2 text-[#98ede2]">
              <span>Kedvezmény{numberValue(item.discountPercent) > 0 ? ` · ${numberValue(item.discountPercent).toLocaleString("hu-HU", { maximumFractionDigits: 2 })}%` : ""}</span>
              <span>−{formatMoney(item.discountTotal)}</span>
            </div>
          ) : null}
          {multiExchange ? <p className="text-[11px] text-white/70">A teljes bizonylat különbözete</p> : null}
          {item.exchangeDifference != null ? (
            <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-white/15 pt-1.5 text-[#bdf8f5]">
              <span>{exchangeDifferenceLabel(difference, returnOnly)}</span>
              <span className="text-sm font-semibold">{formatMoney(Math.abs(difference))}</span>
            </div>
          ) : null}
          {item.settlementAmount != null ? <p className="text-right text-[11px] text-white/70">{settlement}{hasMoney && hasVoucher ? " + utalvány" : ""}</p> : null}
        </div>
      </div>
      {canExpand && expanded ? (
        <div id={panelId} role="region" aria-label={`${label} részletei`} className="mt-3 min-w-0">
          <AllInExchangeDetails renderImage={renderExchangeImage} locationCode={locationCode} exchangeId={String(item.saleId)} returnOnly={returnOnly} />
        </div>
      ) : null}
    </article>
  );
}

function DailySaleDetailModal({
  sale,
  locationCode,
  detail,
  loading,
  error,
  onClose,
}: {
  sale: AifShopDailySaleItem;
  locationCode: string;
  detail: AifShopSaleDetailResponse | null;
  loading: boolean;
  error: string;
  onClose: () => void;
}) {
  const source = detail || sale;
  const isExchange = String(detail?.recordType || sale.recordType || "sale") === "exchange";
  const hasDiscount = numberValue(source.discountTotal) > 0.005;
  const historical = Boolean(source.historyDate);

  return createPortal(
    <div
      className="fixed inset-0 z-[470] flex items-center justify-center bg-[#0f172a]/90 p-3 backdrop-blur-md sm:p-5"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <section className="flex max-h-[94vh] w-full max-w-[1120px] flex-col overflow-hidden rounded-[28px] border border-[#9be9e5]/38 bg-[#303a4c] text-white shadow-[0_40px_120px_rgba(0,0,0,0.66)]">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/12 bg-[#285d60] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/22 bg-white/[0.08] text-white">
              {isExchange ? <AllInTransactionIcon returnOnly={!!sale.exchangeReturnOnly} size={28} /> : <Receipt size={22} />}
            </span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.16em] text-white/55">
                {isExchange ? (sale.exchangeReturnOnly ? "Visszáru részletei" : "Csere részletei") : source.historyDate ? "Hiteles elvitel · napi állapot" : "Eladás részletei"}
              </p>
              <h3 className="mt-1 truncate text-xl text-white sm:text-2xl">{source.saleNumber}</h3>
              {!isExchange ? <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-white/18 bg-black/10 px-2.5 py-1 text-[10px] text-white/80">
                  {formatExactDateTime(source.soldAt)}
                </span>
                <span className="rounded-full border border-[#9be9e5]/30 bg-[#2a8d8b]/20 px-2.5 py-1 text-[10px] text-[#efffff]">
                  {saleStatusLabel(detail?.status || "completed")}
                </span>
                <span className={`rounded-full border px-2.5 py-1 text-[10px] ${
                  numberValue(source.balanceDue) > 0.005
                    ? "border-rose-200/28 bg-rose-500/14 text-rose-50"
                    : "border-[#9be9e5]/30 bg-[#2a8d8b]/20 text-[#efffff]"
                }`}>
                  {paymentStatusLabel(source.paymentStatus || (numberValue(source.balanceDue) > 0.005 ? "credit" : "paid"))}
                </span>
                <span className="rounded-full border border-[#9be9e5]/35 bg-[#237c7a] px-2.5 py-1 text-[10px] text-white">
                  {(detail?.paymentLabel || sale.paymentLabel) === "Készpénz + Kártya" ? <span className="inline-flex items-center gap-1.5"><Banknote size={14} className="text-[#8ee6e2]"/><CreditCard size={14} className="text-[#a9c8ff]"/>Készpénz + Kártya</span> : (detail?.paymentLabel || sale.paymentLabel)}
                </span>
              </div> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-black/10 text-white transition hover:bg-white/[0.1]"
            aria-label="Eladás részleteinek bezárása"
          >
            <X size={18} />
          </button>
        </header>

        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 ${isExchange ? "" : "pb-24 sm:pb-28"}`}>
          {isExchange ? (
            <AllInExchangeDetails key={sale.id} locationCode={locationCode} exchangeId={sale.id}
              returnOnly={!!sale.exchangeReturnOnly} renderImage={renderExchangeImage} />
          ) : (
          <>
          {historical ? (
            <div className="mb-3 rounded-xl border border-[#9be9e5]/25 bg-[#244f55] px-4 py-3 text-[12px] text-[#d7fffd]">
              {formatDate(source.historyDate || "")} nap végi állapota.
              {source.historyComplete === false ? " A történeti napló hiányos, az összeg ellenőrzendő." : ""}
              {source.currentBalanceDue != null ? ` A bizonylat jelenlegi tartozása: ${formatMoney(source.currentBalanceDue)}.` : ""}
            </div>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#9be9e5]/28 bg-[#2a8d8b] px-4 py-3">
              <p className="text-[9px] uppercase tracking-[0.12em] text-[#dffffd]/72">Végösszeg</p>
              <p className="mt-1.5 text-2xl text-white">{formatMoney(source.total)}</p>
            </div>
            <div className={`rounded-2xl border px-4 py-3 ${hasDiscount ? "border-[#9be9e5]/30 bg-[#244f55]" : "border-white/10 bg-[#293548]"}`}>
              <p className="text-[9px] uppercase tracking-[0.12em] text-white/55">Kedvezmény</p>
              <p className={`mt-1.5 text-xl ${hasDiscount ? "text-[#efffff]" : "text-white/55"}`}>{formatMoney(source.discountTotal)}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#293548] px-4 py-3">
              <p className="text-[9px] uppercase tracking-[0.12em] text-white/45">Fizetve</p>
              <p className="mt-1.5 text-xl text-white">{formatMoney(source.paidTotal)}</p>
            </div>
            <div className={`rounded-2xl border px-4 py-3 ${numberValue(source.balanceDue) > 0.005 ? "border-rose-200/30 bg-rose-500/13" : "border-white/10 bg-[#293548]"}`}>
              <p className="text-[9px] uppercase tracking-[0.12em] text-white/45">Tartozás</p>
              <p className={`mt-1.5 text-xl ${numberValue(source.balanceDue) > 0.005 ? "text-rose-50" : "text-white/60"}`}>{formatMoney(source.balanceDue)}</p>
            </div>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_auto]">
            <div className="rounded-2xl border border-white/10 bg-[#293548] px-4 py-3">
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-white/64">
                <span>Eladó: <strong className="font-normal text-white">{detail?.actor || "–"}</strong></span>
                <span>Üzlet: <strong className="font-normal text-white">{detail?.location?.name || "–"}</strong></span>
                <span>Darab: <strong className="font-normal text-white">{detail?.itemCount ?? sale.itemCount}</strong></span>
                <span>Terméksor: <strong className="font-normal text-white">{detail?.lineCount ?? sale.lineCount}</strong></span>
              </div>
              {(detail?.customerName || sale.customerName) ? (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/8 pt-2 text-[12px]">
                  <span className="text-white/54">Kliens: <strong className="font-normal text-[#d7fffd]">{detail?.customerName || sale.customerName}</strong></span>
                  {(detail?.customerPhone || sale.customerPhone) ? <span className="text-white/54">Telefon: <strong className="font-normal text-white">{detail?.customerPhone || sale.customerPhone}</strong></span> : null}
                </div>
              ) : null}
              {detail?.note ? <p className="mt-2 border-t border-white/8 pt-2 text-xs leading-relaxed text-white/52">{detail.note}</p> : null}
            </div>

            <div className="min-w-[250px] rounded-2xl border border-[#9be9e5]/22 bg-[#244f55] px-4 py-3">
              <p className="text-[9px] uppercase tracking-[0.12em] text-[#cffffd]/62">Fizetési mód</p>
              <p className="mt-1.5 text-lg text-white">{(detail?.paymentLabel || sale.paymentLabel) === "Készpénz + Kártya" ? <span className="inline-flex items-center gap-1.5"><Banknote size={14} className="text-[#8ee6e2]"/><CreditCard size={14} className="text-[#a9c8ff]"/>Készpénz + Kártya</span> : (detail?.paymentLabel || sale.paymentLabel)}</p>
              {detail?.payments?.length ? (
                <div className="mt-2 space-y-1 text-[11px] text-white/62">
                  {detail.payments.map((payment, index) => (
                    <div key={`${payment.method}-${index}`} className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5">{payment.method === "cash" ? <Banknote size={13} className="text-[#8ee6e2]"/> : payment.method === "card" ? <CreditCard size={13} className="text-[#a9c8ff]"/> : null}{payment.label}</span>
                      <span className="text-white">{formatMoney(payment.amount)}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {error ? (
            <div className="mt-4 rounded-2xl border border-rose-200/30 bg-rose-500/14 px-4 py-3 text-sm text-rose-50">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="flex min-h-[320px] items-center justify-center gap-3 text-white/58">
              <Loader2 size={22} className="animate-spin text-[#8ee6e2]" /> Eladás részleteinek betöltése…
            </div>
          ) : detail?.lines?.length ? (
            <div className="mt-4 space-y-2">
              {detail.lines.map((line) => {
                const lineDiscount = numberValue(line.discountAmount) > 0.005 || numberValue(line.discountPercent) > 0.005;
                const colorHex = safeColorHex(line.colorHex);
                return (
                  <article
                    key={line.id}
                    className="grid gap-3 rounded-[22px] border border-white/11 bg-[#344154] p-3 sm:grid-cols-[96px_minmax(0,1fr)] lg:grid-cols-[96px_minmax(0,1fr)_270px] lg:items-center"
                  >
                    <ProductImage src={line.imageUrl} title={line.productTitle || "Termékkép"} large />

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="min-w-0 text-base leading-snug text-white">{line.productTitle || "Ismeretlen termék"}</h4>
                        {line.brandName ? <span className="rounded-full border border-white/12 bg-black/10 px-2 py-0.5 text-[10px] text-white/68">{line.brandName}</span> : null}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2">
                        {line.size ? <span className="rounded-lg border border-white/10 bg-[#293548] px-2.5 py-1.5 text-[11px] text-white/82">Méret: <strong className="font-normal text-white">{line.size}</strong></span> : null}
                        {line.colorName ? (
                          <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#293548] px-2.5 py-1.5 text-[11px] text-white/82">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/35"
                              style={{ backgroundColor: colorHex || "transparent" }}
                            />
                            Szín: <strong className="font-normal text-white">{line.colorName}</strong>
                          </span>
                        ) : null}
                        <span className="rounded-lg border border-white/10 bg-[#293548] px-2.5 py-1.5 text-[11px] text-white/82">Darab: <strong className="font-normal text-white">{line.quantity}</strong></span>
                      </div>

                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        {line.productCode ? (
                          <div className="rounded-xl border border-white/9 bg-[#293548] px-3 py-2">
                            <span className="block text-[9px] uppercase tracking-[0.1em] text-white/42">Termékkód</span>
                            <span className="mt-1 block break-all font-mono text-[12px] text-white/90">{line.productCode}</span>
                          </div>
                        ) : null}
                        {line.barcode ? (
                          <div className="rounded-xl border border-white/9 bg-[#293548] px-3 py-2">
                            <span className="block text-[9px] uppercase tracking-[0.1em] text-white/42">Vonalkód</span>
                            <span className="mt-1 block break-all font-mono text-[12px] text-white/90">{line.barcode}</span>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                      <div className="rounded-2xl border border-[#a9f3ef]/38 bg-[#2a8d8b] px-4 py-3">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-[#dffffd]/72">{numberValue(line.quantity) > 1 ? "Eladási ár / db" : "Eladási ár"}</p>
                        <p className="mt-1 text-xl text-white">{formatMoney(line.unitPrice)}</p>
                      </div>
                      <div className="rounded-2xl border border-[#7bd7d4]/28 bg-[#244f55] px-4 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[10px] uppercase tracking-[0.1em] text-[#cffffd]/62">Listaár</span>
                          <span className="text-[13px] text-white/88">{formatMoney(line.listPrice)}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#9be9e5]/18 pt-2">
                          <span className="text-xs">Kedvezmény</span>
                          <span className={`text-[13px] ${lineDiscount ? "text-white" : "text-white/55"}`}>
                            {lineDiscount
                              ? `${formatMoney(line.discountAmount)}${numberValue(line.discountPercent) > 0.005 ? ` • ${numberValue(line.discountPercent).toLocaleString("ro-RO", { maximumFractionDigits: 1 })}%` : ""}`
                              : "Nincs"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : !error ? (
            <div className="mt-4 flex min-h-[260px] items-center justify-center rounded-[22px] border border-dashed border-white/12 text-sm text-white/42">
              Ehhez a bizonylathoz nincs részletes terméksor.
            </div>
          ) : null}
          </>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-end border-t border-white/12 bg-[#293548] px-4 py-3.5 sm:px-5">
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm text-white hover:bg-white/[0.09]">
            <X size={16} /> Bezárás
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

function EmployeeDaySalesModal({
  employee,
  canViewDetails,
  date,
  data,
  loading,
  error,
  onClose,
  onOpenSale,
}: {
  employee: AifShopShiftDayEmployee;
  canViewDetails: boolean;
  date: string;
  data: AifShopDailySummaryResponse | null;
  loading: boolean;
  error: string;
  onClose: () => void;
  onOpenSale: (sale: AifShopDailySaleItem) => void;
}) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const summary = data?.summary;
  const lines = (data?.productLines?.length ? data.productLines : data?.products || [])
    .filter((item) => !isDailyCreditRecord(item));
  const collected = numberValue(summary?.collectedTotal ?? summary?.revenue);
  const gross = numberValue(summary?.grossCollectedTotal ?? summary?.salesBeforeDiscount);
  const discount = numberValue(summary?.collectedDiscountTotal ?? summary?.discountTotal);
  const discountPercent = gross > 0.005 ? discount / gross * 100 : 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[455] flex items-center justify-center bg-[#0f172a]/90 p-3 backdrop-blur-md sm:p-5"
      onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}
    >
      <section className="flex max-h-[94vh] w-full max-w-[1120px] flex-col overflow-hidden rounded-[28px] border border-[#9be9e5]/42 bg-[#303a4c] text-white shadow-[0_42px_130px_rgba(0,0,0,0.70)]">
        <header className="flex items-start justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#234b52] via-[#276f70] to-[#2a8d8b] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/26 bg-white/10 text-white"><UserRound size={23} /></span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.16em] text-white/58">Dolgozó napi eladásai és befizetései</p>
              <h3 className="mt-1 truncate text-xl text-white sm:text-2xl">{employee.name}</h3>
              <p className="mt-1 text-[11px] text-white/62">{formatDate(date)}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/22 bg-black/10 text-white transition hover:bg-white/10"><X size={18} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-[#9be9e5]/28 bg-[#2a8d8b] p-3">
              <p className="text-[9px] uppercase tracking-[0.11em] text-white/66">Bruttó érték</p>
              <p className="mt-2 text-xl text-white">{formatMoney(gross)}</p>
              <p className="mt-1 text-[9px] text-white/62">rendes eladási ár × db</p>
            </div>
            <div className="rounded-2xl border border-amber-200/20 bg-amber-400/10 p-3">
              <p className="text-[9px] uppercase tracking-[0.11em] text-amber-100/62">Kedvezmény</p>
              <p className="mt-2 text-xl text-amber-50">{formatMoney(discount)}</p>
              <p className="mt-1 text-[9px] text-amber-100/62">{discountPercent.toLocaleString("ro-RO", { maximumFractionDigits: 2 })}%</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#293548] p-3">
              <p className="text-[9px] uppercase tracking-[0.11em] text-white/42">Napi bevétel</p>
              <p className="mt-2 text-xl text-[#d7fffd]">{formatMoney(collected)}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#293548] p-3">
              <p className="text-[9px] uppercase tracking-[0.11em] text-white/42">Eladás / db</p>
              <p className="mt-2 text-xl text-white">{summary?.transactions || 0} / {summary?.itemsSold || 0} db</p>
            </div>
            <div className="rounded-2xl border border-[#7bd7d4]/20 bg-[#244f55] p-3">
              <p className="text-[9px] uppercase tracking-[0.11em] text-[#cffffd]/58">Kezdő kassza</p>
              <p className="mt-2 text-xl text-[#d7fffd]">{employee.openingCash == null ? "–" : formatMoney(employee.openingCash)}</p>
              <p className="mt-1 text-[9px] text-white/46">{employee.openingCashSource === "shift_handover" ? "műszakátvételből" : employee.openingCash != null ? "napi nyitó kassza" : "nincs műszakadat"}</p>
            </div>
          </div>

          {error ? <div className="mt-4 rounded-2xl border border-red-300/45 bg-red-600/18 px-4 py-3 text-sm text-red-50">{error}</div> : null}
          {loading ? (
            <div className="flex min-h-[320px] items-center justify-center gap-3 text-white/58"><Loader2 size={22} className="animate-spin text-[#8ee6e2]" /> Eladások betöltése…</div>
          ) : (
            <div className="mt-4 space-y-2">
              {lines.map((item, index) => {
                if (item.recordType === "exchange" && data) {
                  const key = `${data.location.code}:${date}:${employee.name}:${item.saleId}:${item.lineId || item.key}`;
                  return <div key={key} className="overflow-hidden rounded-2xl border border-white/15">
                    <DailyExchangeRow item={item} locationCode={data.location.code} expanded={canViewDetails && expandedKey === key}
                      onToggle={canViewDetails ? () => setExpandedKey(current => current === key ? null : key) : undefined} />
                  </div>;
                }
                const linkedSale = (data?.sales || []).find((sale) => String(sale.id) === String(item.saleId || "") && String(sale.recordType || "sale") === String(item.recordType || "sale"));
                const listTotal = numberValue(item.listTotal) > 0.005 ? numberValue(item.listTotal) : Math.max(0, numberValue(item.revenue) + numberValue(item.discountTotal));
                const discountValue = Math.max(0, numberValue(item.discountTotal));
                const lineDiscountPercent = listTotal > 0.005 ? discountValue / listTotal * 100 : 0;
                return (
                  <button
                    key={`${item.recordType || "sale"}-${item.lineId || item.key}-${index}`}
                    type="button"
                    disabled={!linkedSale}
                    onClick={() => linkedSale && onOpenSale(linkedSale)}
                    className="grid w-full gap-3 rounded-[20px] border border-white/11 bg-[#344154] p-3 text-left transition hover:border-[#9be9e5]/38 hover:bg-[#3a495e] disabled:cursor-default sm:grid-cols-[72px_minmax(0,1fr)_250px] sm:items-center"
                  >
                    <ProductImage src={item.imageUrl} title={item.title} compact />
                    <div className="min-w-0">
                      <p className="truncate text-[15px] text-white">{item.title}</p>
                      <p className="mt-1 truncate text-[11px] text-white/52">{[item.brandName, item.subcategoryName, item.colorName, item.size].filter(Boolean).join(" • ")}</p>
                      <p className="mt-2 text-[10px] text-white/38">{item.saleNumber || "–"} • {item.soldAt ? formatExactDateTime(item.soldAt) : "–"}{item.recordType === "payment_settlement" ? " • Tartozásrendezés" : ""}</p>
                      {item.recordType === "payment_settlement" ? <SettlementActors originalActor={item.settlementOriginalActor} receiptActor={item.settlementReceiptActor} reportActor={data?.employee} originalSoldAt={item.originalSoldAt} paidAt={item.soldAt} approximate={item.settlementApproximate} /> : null}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-right sm:grid-cols-1 sm:gap-1">
                      <p className="text-[11px] text-white/54">{item.qty} db</p>
                      <p className="text-[12px] text-white/78">{item.recordType === "payment_settlement" ? `Befizetve ${formatMoney(item.settlementAmount ?? item.revenue)}` : `Bruttó ${formatMoney(listTotal)}`}</p>
                      <p className={discountValue > 0.005 ? "text-[11px] text-amber-100" : "text-[11px] text-white/32"}>{discountValue > 0.005 ? `Kedv. ${lineDiscountPercent.toLocaleString("ro-RO", { maximumFractionDigits: 2 })}% • ${formatMoney(discountValue)}` : "Kedvezmény nincs"}</p>
                    </div>
                  </button>
                );
              })}
              {!lines.length ? <div className="flex min-h-[260px] items-center justify-center rounded-[22px] border border-dashed border-white/12 text-sm text-white/42">Ezen a napon nincs megjeleníthető termékeladás.</div> : null}
            </div>
          )}
        </div>
        <footer className="flex justify-end border-t border-white/12 bg-[#293548] px-5 py-3.5">
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm text-white hover:bg-white/[0.09]"><X size={16} /> Bezárás</button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

function shopFinancialNoteTitle(item: AifFinancialNoteItem) {
  if (item.kind === "daily_note") return "Bolti megjegyzés";
  if (item.kind === "day_close") return "Napi kasszazárás";
  if (item.kind === "shift_handover") return "Műszakátadás";
  if (item.kind === "shift_acceptance") return "Műszakátvétel";
  if (item.kind === "customer_payment") return "Tartozásrendezés";
  return item.meta === "Bankbefizetés" ? "Bankbefizetés" : "Készpénzátadás";
}

function ShopFinancialNotesModal({
  open, locationName, date, actor, items, loading, saving, error, draft,
  onDraftChange, onClose, onReload, onSave,
}: {
  open: boolean;
  locationName: string;
  date: string;
  actor: string;
  items: AifFinancialNoteItem[];
  loading: boolean;
  saving: boolean;
  error: string;
  draft: string;
  onDraftChange: (next: string) => void;
  onClose: () => void;
  onReload: () => void;
  onSave: () => void;
}) {
  const draftInputRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    if (open && !loading && items.length === 0) draftInputRef.current?.focus();
  }, [open, loading, items.length]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[690] flex items-center justify-center bg-[#0f172a]/90 p-3 backdrop-blur-md sm:p-5"
      onMouseDown={(event) => { if (event.currentTarget === event.target && !saving) onClose(); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Bolti pénzügyi megjegyzések"
        className="flex max-h-[92dvh] w-full max-w-[960px] flex-col overflow-hidden rounded-[28px] border border-[#9be9e5]/42 bg-[#303a4c] text-white shadow-[0_42px_130px_rgba(0,0,0,0.72)]"
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#234b52] via-[#276f70] to-[#2a8d8b] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/28 bg-white/12"><MessageSquareText size={21} /></span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.13em] text-white/55">Üzleti pénzügyi napló</p>
              <h3 className="mt-1 text-lg sm:text-xl">Pénzügyi megjegyzések</h3>
              <p className="mt-1 text-[11px] text-white/65">{locationName} • {formatDate(date)} • összes eladó</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-xl border border-white/18 bg-black/10 px-2.5 py-2 text-[11px] tabular-nums">{items.length} megjegyzés</span>
            <button type="button" onClick={onReload} disabled={loading || saving} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-black/10 px-3 text-[11px] text-white transition hover:bg-white/10 disabled:opacity-45"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Frissítés</button>
            <button type="button" onClick={onClose} disabled={saving} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-black/10 text-white transition hover:bg-white/10 disabled:opacity-45" aria-label="Megjegyzések bezárása"><X size={18} /></button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5 sm:p-5">
          <section className="rounded-[22px] border border-[#9be9e5]/26 bg-[#283c4d] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] text-[#d7fffd]"><Plus size={17} /> Új bolti megjegyzés</div>
              <span className="text-[10px] text-white/42">{actor}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-white/48">A megjegyzés az adott naphoz és üzlethez kerül, és a főnöki pénzügyi auditban is látható. A korábbi bejegyzések megmaradnak.</p>
            <textarea
              ref={draftInputRef}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value.slice(0, 2000))}
              rows={3}
              maxLength={2000}
              placeholder="Írd ide az adott naphoz tartozó megjegyzést…"
              className="mt-3 min-h-[90px] w-full resize-y rounded-2xl border border-white/16 bg-[#202c3d] px-4 py-3 text-[13px] leading-5 text-white outline-none placeholder:text-white/36 focus:border-[#8ce7e2]/65 focus:ring-2 focus:ring-[#7bd7d4]/12"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] tabular-nums text-white/35">{draft.length}/2000 karakter</span>
              <button type="button" onClick={onSave} disabled={saving || !draft.trim()} className="inline-flex h-11 min-w-[158px] items-center justify-center gap-2 rounded-xl border border-[#b9f5f2]/52 bg-[#2a8d8b] px-4 text-[13px] text-white shadow-[0_8px_20px_rgba(42,141,139,0.20)] transition hover:bg-[#319c99] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45">
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={17} />}
                {saving ? "Mentés…" : "Megjegyzés mentése"}
              </button>
            </div>
          </section>

          {error ? <div role="alert" className="rounded-2xl border border-red-300/38 bg-red-600/14 px-4 py-3 text-xs leading-5 text-red-50">{error}</div> : null}

          <div className="flex items-center justify-between gap-3 px-1">
            <p className="text-[10px] uppercase tracking-[0.13em] text-white/45">A nap rögzített megjegyzései</p>
            {loading ? <Loader2 size={16} className="animate-spin text-[#8ee6e2]" /> : null}
          </div>
          <div className="space-y-2.5">
            {items.map((item) => (
              <article key={`${item.kind}:${item.id}`} className="rounded-[19px] border border-white/12 bg-[#344055] px-4 py-3.5 shadow-[0_10px_24px_rgba(0,0,0,0.10)]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className={`rounded-lg border px-2.5 py-1 text-[10px] ${item.kind === "daily_note" ? "border-[#9be9e5]/40 bg-[#2a8d8b]/22 text-[#d7fffd]" : "border-white/16 bg-white/[0.06] text-white/74"}`}>{shopFinancialNoteTitle(item)}</span>
                  <span className="text-[10px] text-white/47">{item.actor || "–"} • {item.happenedAt ? formatExactDateTime(item.happenedAt) : formatDate(date)}</span>
                </div>
                <p className="mt-2.5 whitespace-pre-wrap break-words text-[13px] leading-6 text-white">{item.note}</p>
                {item.meta && item.kind !== "daily_note" ? <p className="mt-2 border-t border-white/9 pt-2 text-[10px] text-white/42">{item.meta}</p> : null}
              </article>
            ))}
            {!items.length && !loading ? (
              <div className="rounded-[20px] border border-dashed border-white/16 bg-[#263348]/40 px-4 py-10 text-center">
                <MessageSquareText size={30} className="mx-auto text-[#7bd7d4]/48" />
                <p className="mt-3 text-sm text-white/65">Erre a napra még nincs megjegyzés.</p>
                <p className="mt-1 text-xs text-white/40">A fenti mezőbe máris beírhatod az elsőt.</p>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}


/** AllIn-themed PDF export selector. No navigation before a real button click. */
function AifAuditPdfChoiceDialog({
  date, subject, onClose, onChoose,
}: {
  date: string;
  subject: string;
  onClose: () => void;
  onChoose: (mode: "summary" | "full") => void;
}) {
  const summaryRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    summaryRef.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("keydown", escape, true);
      document.body.style.overflow = priorOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[1400] flex items-center justify-center bg-[#071421]/82 px-4 py-6 backdrop-blur-[8px]"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section role="dialog" aria-modal="true" aria-label="Napi audit PDF típusa" className="w-full max-w-[550px] overflow-hidden rounded-[26px] border border-[#8ce7e2]/45 bg-[#303a4c] text-white shadow-[0_35px_115px_rgba(0,0,0,0.65)]">
        <header className="flex items-center gap-3 border-b border-white/12 bg-gradient-to-r from-[#224e59] via-[#27656b] to-[#2a8d8b] px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-black/10">
            <img src={AIF_PDF_ICON} alt="" className="h-7 w-7 object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.15em] text-[#d7fffd]/70">AllInFashion • Napi audit</p>
            <h2 className="mt-0.5 text-lg font-medium leading-tight">Melyik PDF-et kéred?</h2>
            <p className="mt-1 truncate text-[11px] text-white/65" title={`${date} • ${subject}`}>{date} • {subject}</p>
          </div>
          <button type="button" aria-label="PDF-választó bezárása" onClick={onClose} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/24 bg-black/10 hover:bg-black/20"><X size={17} /></button>
        </header>
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          <button
            ref={summaryRef}
            type="button"
            onClick={() => onChoose("summary")}
            className="group rounded-[19px] border border-[#aaf0ec]/42 bg-[#244f57] p-4 text-left outline-none transition hover:border-[#bafff9] hover:bg-[#2a7377] focus-visible:ring-2 focus-visible:ring-[#aaf0ec]"
          >
            <div className="flex items-center justify-between gap-3"><span className="text-[15px] font-medium text-white">Összefoglaló</span><span className="rounded-lg border border-[#bafff9]/35 bg-black/10 px-2 py-1 text-[10px] text-[#d7fffd]">1 oldal</span></div>
            <p className="mt-2 text-xs leading-5 text-white/70">Bruttó, napi bevétel, készpénz, bankkártya, kassza/műszak és megjegyzések.</p>
            <span className="mt-4 inline-flex items-center gap-2 text-xs text-[#cffffd]">PDF megnyitása <ChevronRight size={14} /></span>
          </button>
          <button
            type="button"
            onClick={() => onChoose("full")}
            className="group rounded-[19px] border border-white/20 bg-[#354459] p-4 text-left outline-none transition hover:border-[#aaf0ec]/70 hover:bg-[#43566a] focus-visible:ring-2 focus-visible:ring-[#aaf0ec]"
          >
            <div className="flex items-center justify-between gap-3"><span className="text-[15px] font-medium text-white">Teljes audit</span><span className="rounded-lg border border-white/20 bg-white/[0.045] px-2 py-1 text-[10px] text-white/70">Részletes</span></div>
            <p className="mt-2 text-xs leading-5 text-white/70">Minden termék, hitel, befizetés, pénzátadás, időpont és megjegyzés.</p>
            <span className="mt-4 inline-flex items-center gap-2 text-xs text-[#cffffd]">PDF megnyitása <ChevronRight size={14} /></span>
          </button>
        </div>
        <footer className="flex justify-end border-t border-white/10 bg-[#293548] px-5 py-3">
          <button type="button" onClick={onClose} className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/18 bg-white/[0.05] px-4 text-xs text-white/75 hover:bg-white/10">Mégse</button>
        </footer>
      </section>
    </div>, document.body,
  );
}

export default function AllInShopOperations({
  open,
  mode,
  actor,
  locationCode,
  locationName,
  onClose,
}: Props) {
  const meta = MODE_META[mode];
  const HeaderIcon = meta.icon;
  const isShopifyWarehouse = /shopify/i.test(`${locationCode} ${locationName}`);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [searchItems, setSearchItems] = useState<AifShopSaleCatalogItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchRan, setSearchRan] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const autoTimerRef = useRef<number | null>(null);

  const [stockQuery, setStockQuery] = useState("");
  const [stockData, setStockData] = useState<AifShopStockOverviewResponse | null>(null);
  const [galleryProduct, setGalleryProduct] = useState<AifShopSaleCatalogItem | null>(null);
  const [imagePermission, setImagePermission] = useState<{actor:string; location:string; allowed:boolean} | null>(null);
  const canManageImages = imagePermission?.actor === actor && imagePermission?.location === locationCode && imagePermission.allowed;
  useEffect(() => {
    setImagePermission(null);
    if (!open) return;
    let cancelled = false;
    let inFlight = false;
    let controller: AbortController | null = null;
    const refresh = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      controller = new AbortController();
      const timer = window.setTimeout(() => controller?.abort(), 15000);
      try {
        const result = await sellerGalleryFetch<{canManageImages:boolean}>("/api/aif/shop-modules/image-permission", {signal:controller.signal});
        if (!cancelled) {
          setImagePermission({actor,location:locationCode,allowed:result.canManageImages === true});
          if (result.canManageImages !== true) setGalleryProduct(null);
        }
      } catch {
        if (!cancelled) { setImagePermission(null); setGalleryProduct(null); }
      } finally { window.clearTimeout(timer); inFlight = false; }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", visible);
    return () => { cancelled = true; controller?.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [open, actor, locationCode]);

  const [stockLoading, setStockLoading] = useState(false);
  const [stockSummaryOpen, setStockSummaryOpen] = useState(false);
  const [productFilters, setProductFilters] = useState<ProductFilters>(() => emptyProductFilters());
  const [browseLocations, setBrowseLocations] = useState<AifLocationDetail[]>([]);
  const [browseLocationsLoading, setBrowseLocationsLoading] = useState(false);
  const [browseLocationCode, setBrowseLocationCode] = useState(locationCode);
  const searchRequestIdRef = useRef(0);
  const stockRequestIdRef = useRef(0);

  const browseLocation = useMemo(
    () => browseLocations.find((item) => String(item.code) === String(browseLocationCode)) || null,
    [browseLocationCode, browseLocations],
  );
  const browseLocationName = browseLocation?.name || (browseLocationCode === locationCode ? locationName : browseLocationCode);
  const browsingInventory = mode === "search" || mode === "stock";
  const browsingOtherLocation = browsingInventory && String(browseLocationCode) !== String(locationCode);
  const displayLocationName = browsingInventory ? browseLocationName : locationName;

  const [excelDownloadBusy, setExcelDownloadBusy] = useState(false);
  const [pdfChoice, setPdfChoice] = useState<{date:string;handoverId?:string} | null>(null);
  const [summaryDate, setSummaryDate] = useState(todayIso());
  // The cashier can switch which audited total is prominent; figures never change.
  const [grossTurnoverPrimary, setGrossTurnoverPrimary] = useState(true);
  const [summaryData, setSummaryData] = useState<AifShopDailySummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const summaryRequestIdRef = useRef(0);
  // A gyors napváltás régebbi API-válaszai nem írhatják felül az újabb napot.
  const shiftOverviewRequestRef = useRef(0);
  const cashOverviewRequestRef = useRef(0);
  const [dailyFinancialNotes, setDailyFinancialNotes] = useState<AifFinancialNoteItem[]>([]);
  const [dailyNotesLoadedKey, setDailyNotesLoadedKey] = useState("");
  const [dailyNotesLoading, setDailyNotesLoading] = useState(false);
  const [dailyNotesOpen, setDailyNotesOpen] = useState(false);
  const [dailyNoteDraft, setDailyNoteDraft] = useState("");
  const [dailyNotesSaving, setDailyNotesSaving] = useState(false);
  const [dailyNotesError, setDailyNotesError] = useState("");
  const dailyNotesRequestRef = useRef(0);
  const [outstandingOnly, setOutstandingOnly] = useState(false);
  const [salesPanelOpen, setSalesPanelOpen] = useState(false);
  const [customerQuickId, setCustomerQuickId] = useState<string | null>(null);
  const [customerQuickName, setCustomerQuickName] = useState("");
  const [customerQuickYear, setCustomerQuickYear] = useState(new Date().getFullYear());
  const [customerQuickDetail, setCustomerQuickDetail] = useState<AifShopCustomerDetail | null>(null);
  const [customerQuickLoading, setCustomerQuickLoading] = useState(false);
  const [customerQuickError, setCustomerQuickError] = useState("");
  // V25: fizetési mód javítása, valódi könyvelt pénzmozgással.
  const [paymentFixTarget, setPaymentFixTarget] = useState<AifShopDailyProductItem | null>(null);
  const [paymentFixDetail, setPaymentFixDetail] = useState<AifShopSaleDetailResponse | null>(null);
  const [paymentFixLoading, setPaymentFixLoading] = useState(false);
  const [paymentFixSaving, setPaymentFixSaving] = useState(false);
  const [paymentFixError, setPaymentFixError] = useState("");
  const [paymentFixNotice, setPaymentFixNotice] = useState("");
  const paymentFixRequestRef = useRef(0);
  const saleDetailRequestRef = useRef(0);
  const [selectedDailySale, setSelectedDailySale] = useState<AifShopDailySaleItem | null>(null);
  const [saleDetail, setSaleDetail] = useState<AifShopSaleDetailResponse | null>(null);
  const [saleDetailLoading, setSaleDetailLoading] = useState(false);
  const [saleDetailError, setSaleDetailError] = useState("");
  const [expandedExchangeKey, setExpandedExchangeKey] = useState<string | null>(null);
  const [employeeSalesTarget, setEmployeeSalesTarget] = useState<AifShopShiftDayEmployee | null>(null);
  const [employeeSalesData, setEmployeeSalesData] = useState<AifShopDailySummaryResponse | null>(null);
  const [employeeSalesLoading, setEmployeeSalesLoading] = useState(false);
  const [employeeSalesError, setEmployeeSalesError] = useState("");
  const [saleLineNoteThreads, setSaleLineNoteThreads] = useState<Record<string, AifShopSaleLineNoteThread>>({});
  const [saleLineNoteTarget, setSaleLineNoteTarget] = useState<AifShopDailyProductItem | null>(null);
  const [saleLineNoteDraft, setSaleLineNoteDraft] = useState("");
  const [saleLineNoteSaving, setSaleLineNoteSaving] = useState(false);
  const [saleLineNoteError, setSaleLineNoteError] = useState("");
  const [shiftData, setShiftData] = useState<AifShopShiftDayOverview | null>(null);
  const [shiftEmployees, setShiftEmployees] = useState<Array<{ name: string; current?: boolean }>>([]);
  const [shiftLoading, setShiftLoading] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverTarget, setHandoverTarget] = useState("");
  const [handoverNote, setHandoverNote] = useState("");
  const [handoverSaving, setHandoverSaving] = useState(false);
  const [handoverNotice, setHandoverNotice] = useState("");
  const [handoverCancelBusyId, setHandoverCancelBusyId] = useState<string | null>(null);

  const [cashData, setCashData] = useState<AifShopCashOverview | null>(null);
  const [cashLoading, setCashLoading] = useState(false);
  const [dayCloseOpen, setDayCloseOpen] = useState(false);
  const [dayCloseCounted, setDayCloseCounted] = useState("");
  const [dayCloseNote, setDayCloseNote] = useState("");
  const [dayCloseSaving, setDayCloseSaving] = useState(false);
  const [dayCloseTodayConfirmed, setDayCloseTodayConfirmed] = useState(false);
  const [dayCloseChecking, setDayCloseChecking] = useState(false);
  const [dayCloseCheckFailed, setDayCloseCheckFailed] = useState(false);
  const [dayCloseError, setDayCloseError] = useState("");
  const [cashMoveOpen, setCashMoveOpen] = useState(false);
  const [cashMoveType, setCashMoveType] = useState<AifShopCashMovementType>("manager_handover");
  const [cashMoveAmount, setCashMoveAmount] = useState("");
  const [cashHandoverAfterDate, setCashHandoverAfterDate] = useState("");
  // Exact day set: the cursor date is never interpreted as a continuous range.
  const [cashSelectedDates, setCashSelectedDates] = useState<string[]>([]);
  const [cashMoveError, setCashMoveError] = useState("");
  const cashMovementSubmittingRef = useRef(false);
  const [cashCalendarMode, setCashCalendarMode] = useState<"to" | null>(null);
  const [cashCalendarMonth, setCashCalendarMonth] = useState(() => todayIso().slice(0, 7));
  const [cashHistoryMonth, setCashHistoryMonth] = useState(() => todayIso().slice(0, 7));
  const [cashMoveReference, setCashMoveReference] = useState("");
  const [cashMoveNote, setCashMoveNote] = useState("");
  const [cashMoveSaving, setCashMoveSaving] = useState(false);
  const [cashCancelBusyId, setCashCancelBusyId] = useState<string | null>(null);
  const [cashHistoryOpen, setCashHistoryOpen] = useState(false);

  // A képernyőn csak a kiválasztott napra válaszolt adatok jelenhetnek meg.
  // Ez a védelem a töltés közben is blokkolja a korábbi napi kasszazárást.
  const datedSummaryData = summaryData?.date === summaryDate ? summaryData : null;
  const datedShiftData = shiftData?.date === summaryDate ? shiftData : null;

  const paymentMap = useMemo(() => {
    const map = new Map<string, {
      amount: number;
      transactions: number;
      customerPaymentAmount: number;
      customerPaymentTransactions: number;
    }>();
    for (const item of datedSummaryData?.payments || []) {
      map.set(item.method, {
        amount: numberValue(item.amount),
        transactions: numberValue(item.transactions),
        customerPaymentAmount: numberValue(item.customerPaymentAmount),
        customerPaymentTransactions: numberValue(item.customerPaymentTransactions),
      });
    }
    return map;
  }, [datedSummaryData]);

  const currentEmployeeDay = useMemo(
    () => (datedShiftData?.employees || []).find((item) => employeeKey(item.name) === employeeKey(actor)) || null,
    [actor, datedShiftData],
  );
  const currentOutgoingHandover = useMemo(
    () => (datedShiftData?.handovers || []).find((item) => item.status === "pending" && employeeKey(item.fromActor) === employeeKey(actor)) || null,
    [actor, datedShiftData],
  );
  const currentIncomingHandover = useMemo(
    () => (datedShiftData?.handovers || []).find((item) => item.status === "pending" && employeeKey(item.toActor) === employeeKey(actor)) || null,
    [actor, datedShiftData],
  );
  const selectableShiftEmployees = useMemo(
    () => shiftEmployees.filter((item) => employeeKey(item.name) !== employeeKey(actor)),
    [actor, shiftEmployees],
  );
  const summaryIsToday = summaryDate === todayIso();
  const handoverPreview = datedShiftData?.handoverPreview || null;
  const handoverShiftPreview = handoverPreview?.shift || currentEmployeeDay;
  const handoverExpectedCash = handoverPreview?.expectedCash ?? shiftPayment(datedShiftData?.totals, "cash").amount;
  // A könyvelt kassza a főnök által MÉG NEM igazolt összeget is tartalmazza.
  // A napi záráshoz és a következő átadáshoz kizárólag a szabad, fizikai pénz kell.
  const currentBookCash = numberValue(
    summaryIsToday
      ? (cashData?.balance.availableCash ?? datedShiftData?.cashBalance?.availableCash ?? handoverExpectedCash)
      : (datedShiftData?.cashBalance?.availableCash ?? 0),
  );
  const currentLockedCash = numberValue(
    summaryIsToday
      ? (cashData?.balance.pendingOut ?? datedShiftData?.cashBalance?.pendingOut ?? 0)
      : (datedShiftData?.cashBalance?.pendingOut ?? 0),
  );
  // A napzárás már a kasszanapló olcsóbb lekérdezésében is szerepel.
  // A régebbi napok teljes műszak-statisztikája lassabban érkezhet, ezért
  // a tárolt, pontosan dátumhoz ÉS üzlethez kötött kasszazárást addig is
  // megmutatjuk. Ez csak olvasás, pénzhez / készlethez nem nyúlunk.
  const cashOverviewMatchesLocation = cashData?.location?.code === locationCode;
  const cashHistoryDayClosure = cashOverviewMatchesLocation
    ? (cashData?.closures || []).find((closure) => String(closure.date || '').slice(0, 10) === summaryDate)
      || (cashData?.todayClosure && String(cashData.todayClosure.date || '').slice(0, 10) === summaryDate
        ? cashData.todayClosure
        : null)
    : null;
  // A konkrét napra lekért műszak-válasz elsőbbséget élvez, ha már megérkezett.
  // A mai és a múltbeli napnál is tilos más nap zárását átvenni.
  const currentDayClosure = datedShiftData?.dayClosure || cashHistoryDayClosure || null;
  // A lezárt múltbeli napnál a ténylegesen megszámolt és rögzített zárás
  // az irányadó. Nem az aktuális üzleti pénzállás és nem egy másik nap zárása.
  const currentCashBalance = !summaryIsToday && currentDayClosure
    ? Math.round(numberValue(currentDayClosure.countedCash) * 100) / 100
    : Math.round((currentBookCash - currentLockedCash) * 100) / 100;
  const pendingBossHandovers = cashData?.pendingManagerHandovers || [];
  // Már levontuk a zárolt részt a fizikai kasszából: tilos kétszer levonni.
  // A pénzátadás mindig a MOSTANI szabad kasszából történik, akkor is, ha
  // a kezelő egy korábbi nap napi összesítőjét nézi. A múltbeli napzáró
  // kasszaegyenleget nem szabad az új átadás felső korlátjaként használni.
  const availableCashForNewHandover = cashData
    ? Math.max(0, Math.round((numberValue(cashData.balance.availableCash) - numberValue(cashData.balance.pendingOut)) * 100) / 100)
    : 0;
  // Never fall back to a cumulative period picker for the new workflow.
  // If the exact-day server projection fails, selection is blocked instead of
  // incorrectly claiming every intervening date.
  const cashHandoverPlan = cashData?.handoverSelectionPlan || null;
  const cashHandoverSelectionError = cashData?.handoverSelectionError || "";
  const cashHandoverDays = cashHandoverPlan?.days || [];
  const cashHandoverDayMap = useMemo(
    () => new Map(cashHandoverDays.map((day) => [day.date, day])),
    [cashHandoverDays],
  );
  const cashHandoverConfirmedDates = useMemo(
    () => new Set(cashHandoverPlan?.confirmedHandoverDates || []),
    [cashHandoverPlan?.confirmedHandoverDates],
  );
  const cashHandoverPendingDates = useMemo(
    () => new Set(cashHandoverPlan?.pendingHandoverDates || []),
    [cashHandoverPlan?.pendingHandoverDates],
  );
  const cashSelectedDayDetails = cashSelectedDates.map((date) => cashHandoverDayMap.get(date));
  const cashSelectedDaysValid = Boolean(cashHandoverPlan && cashSelectedDates.length &&
    cashSelectedDayDetails.every((day) => day?.status === "available" && day.selectable !== false));
  const cashSelectedAmount = Math.round(cashSelectedDayDetails.reduce(
    (sum, day) => sum + numberValue(day?.amount), 0) * 100) / 100;
  const cashSelectedGross = Math.round(cashSelectedDayDetails.reduce(
    (sum, day) => sum + numberValue(day?.grossSales), 0) * 100) / 100;
  const cashSelectedDiscount = Math.round(cashSelectedDayDetails.reduce(
    (sum, day) => sum + numberValue(day?.discountTotal), 0) * 100) / 100;
  const cashSelectedExceedsFreeCash = cashSelectedAmount > availableCashForNewHandover + 0.005;
  const cashSelectionSubmitEnabled = Boolean(
    cashSelectedDaysValid && !cashSelectedExceedsFreeCash && cashSelectedAmount > 0.005 &&
    !cashLoading && !cashHandoverSelectionError,
  );
  const cashSelectedDateLabel = cashSelectedDates.length
    ? cashSelectedDates.map((date) => date.slice(5).replace("-", ". ")).join(" • ")
    : "Még nincs kijelölve nap";
  const cashHandoverHistory = useMemo(() => {
    const serverHistory = cashData?.managerHandoverHistory || [];
    if (serverHistory.length) return serverHistory;
    return (cashData?.movements || []).filter(
      (item) => item.type === "manager_handover" && historyMonthFromDateTime(item.requestedAt) === cashHistoryMonth,
    );
  }, [cashData?.managerHandoverHistory, cashData?.movements, cashHistoryMonth]);
  const cashHistoryAvailableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const month of cashData?.handoverHistoryMonths || []) {
      if (validHistoryMonth(month)) months.add(month);
    }
    for (const item of cashData?.movements || []) {
      if (item.type !== "manager_handover") continue;
      const month = historyMonthFromDateTime(item.requestedAt);
      if (validHistoryMonth(month)) months.add(month);
    }
    const currentMonth = todayIso().slice(0, 7);
    months.add(currentMonth);
    if (validHistoryMonth(cashHistoryMonth)) months.add(cashHistoryMonth);
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [cashData?.handoverHistoryMonths, cashData?.movements, cashHistoryMonth]);
  const cashHistoryAvailableMonthSet = useMemo(
    () => new Set(cashHistoryAvailableMonths),
    [cashHistoryAvailableMonths],
  );
  const cashHistorySelectedYear = Number(cashHistoryMonth.slice(0, 4)) || Number(todayIso().slice(0, 4));
  const cashHistoryYears = useMemo(
    () => Array.from(new Set(cashHistoryAvailableMonths.map((month) => Number(month.slice(0, 4)))))
      .filter((year) => Number.isFinite(year))
      .sort((a, b) => b - a),
    [cashHistoryAvailableMonths],
  );
  const cashHistoryYearIndex = cashHistoryYears.indexOf(cashHistorySelectedYear);
  const cashHistoryNewerYear = cashHistoryYearIndex > 0 ? cashHistoryYears[cashHistoryYearIndex - 1] : null;
  const cashHistoryOlderYear = cashHistoryYearIndex >= 0 && cashHistoryYearIndex < cashHistoryYears.length - 1
    ? cashHistoryYears[cashHistoryYearIndex + 1]
    : null;
  const recentCashMovements = useMemo(
    () => [...(cashData?.movements || [])].sort(
      (a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime(),
    ),
    [cashData?.movements],
  );
  const latestCashMovement = recentCashMovements[0] || null;
  const financialAuditNotes = useMemo(() => {
    const rows: Array<{
      id: string;
      title: string;
      note: string;
      actor: string;
      date: string;
      happenedAt?: string | null;
      meta?: string | null;
      tone: "green" | "amber" | "blue";
    }> = [];

    for (const closure of cashData?.closures || []) {
      const note = String(closure.note || "").trim();
      if (!note) continue;
      rows.push({
        id: `close:${closure.id}`,
        title: "Napi kasszazárás",
        note,
        actor: closure.actor || "–",
        date: String(closure.date || "").slice(0, 10) || localDateKey(closure.closedAt),
        happenedAt: closure.closedAt || closure.createdAt || null,
        meta: `Záró kassza: ${formatMoney(closure.countedCash)} • Eltérés: ${formatMoney(closure.cashDifference)}`,
        tone: "green",
      });
    }

    for (const movement of cashData?.movements || []) {
      const note = String(movement.note || "").trim();
      if (!note) continue;
      rows.push({
        id: `movement:${movement.id}`,
        title: movement.type === "manager_handover" ? "Készpénzátadás" : "Bankbefizetés",
        note,
        actor: movement.requestedBy || "–",
        date: localDateKey(movement.requestedAt || movement.createdAt),
        happenedAt: movement.requestedAt || movement.createdAt || null,
        meta: `${formatMoney(movement.amount)}${movement.reference ? ` • Ref.: ${movement.reference}` : ""}`,
        tone: "amber",
      });
    }

    for (const handover of datedShiftData?.handovers || []) {
      const notes = [
        { value: String(handover.note || "").trim(), label: "Műszakátadás megjegyzése" },
        { value: String(handover.acceptanceNote || "").trim(), label: "Átvételi megjegyzés" },
      ];
      notes.forEach((entry, noteIndex) => {
        if (!entry.value) return;
        rows.push({
          id: `handover:${handover.id}:${noteIndex}`,
          title: entry.label,
          note: entry.value,
          actor: noteIndex === 0 ? (handover.fromActor || "–") : (handover.toActor || "–"),
          date: String(handover.date || summaryDate).slice(0, 10),
          happenedAt: noteIndex === 0 ? handover.createdAt : handover.acceptedAt,
          meta: `${handover.fromActor} → ${handover.toActor}`,
          tone: "blue",
        });
      });
    }

    return rows.sort((a, b) => {
      const left = new Date(a.happenedAt || `${a.date}T12:00:00`).getTime();
      const right = new Date(b.happenedAt || `${b.date}T12:00:00`).getTime();
      return right - left;
    });
  }, [cashData?.closures, cashData?.movements, datedShiftData?.handovers, summaryDate]);
  const dayClosePreview = (datedShiftData as (AifShopShiftDayOverview & {
    dayClosePreview?: AifDayClosePreview | null;
  }) | null)?.dayClosePreview || null;
  const usableDayClosePreview = dayClosePreview?.workDate === summaryDate ? dayClosePreview : null;
  const dayCloseExpectedCash = usableDayClosePreview
    ? numberValue(usableDayClosePreview.expectedCash)
    : currentCashBalance;
  const dayCloseCountedValue = parseDayCloseCash(dayCloseCounted);
  const dayCloseDifference = dayCloseCountedValue !== null
    ? Math.round((dayCloseCountedValue - dayCloseExpectedCash + Number.EPSILON) * 100) / 100
    : null;

  const filteredSearchItems = useMemo(
    () => applyProductFilters(searchItems, productFilters),
    [productFilters, searchItems],
  );
  const stockItems = stockData?.items || [];
  const filteredStockItems = useMemo(
    () => applyProductFilters(stockItems, productFilters),
    [productFilters, stockItems],
  );

  // A mentes szerveroldali ellenorzese utan a ket bolti termeklistat egyszerre
  // frissitjuk, nem csak a megnyitott kartyat. Masik geprol a kovetkezo GET
  // ugyanazt az adatbazisban mar elmentett galeriat latja a raktarban is.
  function onSellerGallerySaved(photos: string[], variantIds: string[]) {
    const affected = new Set(variantIds.map(String));
    const primary = photos[0] || null;
    setStockData((current) => current ? {
      ...current,
      items: current.items.map((row) => affected.has(row.variantId) ? { ...row, imageUrl: primary } : row),
    } : current);
    setSearchItems((current) => current.map((row) => affected.has(row.variantId) ? { ...row, imageUrl: primary } : row));
  }

  function selectCashHistoryPeriod(month: string) {
    if (!validHistoryMonth(month)) return;
    setCashHistoryMonth(month);
    void loadCashContext(month);
  }

  function selectCashHistoryYear(year: number) {
    if (!Number.isFinite(year)) return;
    const sameMonth = `${year}-${cashHistoryMonth.slice(5, 7)}`;
    const candidates = cashHistoryAvailableMonths
      .filter((month) => Number(month.slice(0, 4)) === year)
      .sort((a, b) => b.localeCompare(a));
    const next = candidates.includes(sameMonth) ? sameMonth : candidates[0];
    if (next) selectCashHistoryPeriod(next);
  }

  function toggleProductFilter(key: ProductFilterKey, value: string) {
    setProductFilters((current) => {
      const selected = current[key];
      const exists = selected.some((item) => item.toLocaleLowerCase("hu-HU") === value.toLocaleLowerCase("hu-HU"));
      return {
        ...current,
        [key]: exists
          ? selected.filter((item) => item.toLocaleLowerCase("hu-HU") !== value.toLocaleLowerCase("hu-HU"))
          : [...selected, value],
      };
    });
  }

  function clearProductFilters() {
    setProductFilters(emptyProductFilters());
  }

  function cancelAutoSearch() {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }

  async function loadBrowseLocations() {
    setBrowseLocationsLoading(true);
    try {
      const response = await apiAifListLocations();
      const items = (response.items || []).filter((item) => item.is_active !== false);
      const currentFallback: AifLocationDetail = {
        id: `current:${locationCode}`,
        code: locationCode,
        name: locationName,
        location_type: "shop",
        is_active: true,
      };
      const hasCurrent = items.some((item) => String(item.code) === String(locationCode));
      const next = hasCurrent ? items : [currentFallback, ...items];
      setBrowseLocations(next);
      if (!next.some((item) => String(item.code) === String(browseLocationCode))) {
        setBrowseLocationCode(locationCode);
      }
    } catch (caught) {
      setBrowseLocations([{
        id: `current:${locationCode}`,
        code: locationCode,
        name: locationName,
        location_type: "shop",
        is_active: true,
      }]);
      setBrowseLocationCode(locationCode);
      setError(caught instanceof Error ? caught.message : "A helyszínek listája nem tölthető be.");
    } finally {
      setBrowseLocationsLoading(false);
    }
  }

  async function changeBrowseLocation(nextCode: string) {
    const code = String(nextCode || "").trim();
    if (!code || code === browseLocationCode) return;
    setBrowseLocationCode(code);
    setGalleryProduct(null);
    setProductFilters(emptyProductFilters());
    setError("");

    if (mode === "search") {
      if (searchQuery.trim()) {
        await runProductSearch(searchQuery, code);
      } else {
        searchRequestIdRef.current += 1;
        setSearchItems([]);
        setSearchRan(false);
      }
      return;
    }

    if (mode === "stock") {
      await loadStock(stockQuery, code);
    }
  }

  async function runProductSearch(value = searchQuery, targetLocation = browseLocationCode) {
    const query = value.trim();
    if (!query) {
      setSearchItems([]);
      setSearchRan(false);
      return;
    }
    const requestId = ++searchRequestIdRef.current;
    setSearchLoading(true);
    setSearchRan(true);
    setError("");
    try {
      const response = await apiAifShopSaleCatalog({ location: targetLocation, search: query, limit: 5000 });
      if (requestId !== searchRequestIdRef.current) return;
      const exact = (response.items || []).filter((item) => exactCatalogMatch(item, query));
      setSearchItems(exact.length === 1 ? exact : response.items || []);
    } catch (caught) {
      if (requestId !== searchRequestIdRef.current) return;
      setError(caught instanceof Error ? caught.message : "A termékkeresés nem sikerült.");
      setSearchItems([]);
    } finally {
      if (requestId === searchRequestIdRef.current) setSearchLoading(false);
    }
  }

  async function loadStock(value = stockQuery, targetLocation = browseLocationCode) {
    const requestId = ++stockRequestIdRef.current;
    setStockLoading(true);
    setError("");
    try {
      const response = await apiAifShopStockOverview({
        location: targetLocation,
        search: value.trim() || undefined,
        full: true,
      });
      if (requestId !== stockRequestIdRef.current) return;
      setStockData(response);
    } catch (caught) {
      if (requestId !== stockRequestIdRef.current) return;
      setError(caught instanceof Error ? caught.message : "A kiválasztott hely készlete nem tölthető be.");
      setStockData(null);
    } finally {
      if (requestId === stockRequestIdRef.current) setStockLoading(false);
    }
  }

  async function loadDailySummary(date = summaryDate) {
    const requestId = ++summaryRequestIdRef.current;
    setSummaryData((current) => current?.date === date ? current : null);
    setSummaryLoading(true);
    setError("");
    try {
      const response = await apiAifShopDailySummary({
        location: locationCode,
        date,
        employee: actor,
      });
      if (requestId !== summaryRequestIdRef.current) return;
      if (response.date !== date) throw new Error("A szerver másik nap összesítését küldte vissza.");
      setSummaryData(response);
    } catch (caught) {
      if (requestId !== summaryRequestIdRef.current) return;
      setError(caught instanceof Error ? caught.message : "A napi összesítés nem tölthető be.");
      setSummaryData(null);
    } finally {
      if (requestId === summaryRequestIdRef.current) setSummaryLoading(false);
    }
  }

  async function loadShiftContext(date = summaryDate) {
    const requestId = ++shiftOverviewRequestRef.current;
    setShiftLoading(true);
    setShiftData((current) => current?.date === date ? current : null);
    setShiftEmployees([]);
    try {
      const [overview, employees] = await Promise.all([
        apiAifShopShiftDayOverview({ location: locationCode, date }),
        date === todayIso()
          ? apiAifShopShiftEmployees({ location: locationCode })
          : Promise.resolve({ items: [] as Array<{ name: string; current?: boolean }> }),
      ]);
      if (requestId !== shiftOverviewRequestRef.current) return;
      if (overview.date !== date) throw new Error("A szerver másik nap műszakadatait küldte vissza.");
      setShiftData(overview);
      setShiftEmployees(employees.items || []);
    } catch (caught) {
      if (requestId !== shiftOverviewRequestRef.current) return;
      setError(caught instanceof Error ? caught.message : "A műszakadatok nem tölthetők be.");
      setShiftData(null);
      setShiftEmployees([]);
    } finally {
      if (requestId === shiftOverviewRequestRef.current) setShiftLoading(false);
    }
  }

  async function loadCashContext(month = cashHistoryMonth, handoverAfterDate = cashHandoverAfterDate) {
    const requestId = ++cashOverviewRequestRef.current;
    setCashLoading(true);
    try {
      const response = await apiAifShopCashOverview({
        location: locationCode,
        limit: 160,
        month,
        handoverAfterDate: handoverAfterDate || undefined,
      });
      if (requestId !== cashOverviewRequestRef.current) return null;
      setCashData(response);
      return response;
    } catch (caught) {
      if (requestId !== cashOverviewRequestRef.current) return null;
      setError(caught instanceof Error ? caught.message : "A kassza naplója nem tölthető be.");
      setCashData(null);
      return null;
    } finally {
      if (requestId === cashOverviewRequestRef.current) setCashLoading(false);
    }
  }

  async function loadDailyFinancialNotes(date = summaryDate) {
    const requestId = ++dailyNotesRequestRef.current;
    const key = `${locationCode}|${date}`;
    if (dailyNotesLoadedKey !== key) {
      setDailyFinancialNotes([]);
      setDailyNotesLoadedKey("");
    }
    setDailyNotesLoading(true);
    setDailyNotesError("");
    try {
      const response = await apiAifShopFinancialNotes({ location: locationCode, date });
      if (requestId !== dailyNotesRequestRef.current) return;
      setDailyFinancialNotes((response.items || []).filter((item) => Boolean(String(item.note || "").trim())));
      setDailyNotesLoadedKey(key);
    } catch (caught) {
      if (requestId !== dailyNotesRequestRef.current) return;
      if (dailyNotesLoadedKey !== key) setDailyFinancialNotes([]);
      setDailyNotesError(caught instanceof Error ? caught.message : "A pénzügyi megjegyzések nem tölthetők be.");
    } finally {
      if (requestId === dailyNotesRequestRef.current) setDailyNotesLoading(false);
    }
  }

  async function saveDailyFinancialNote() {
    const note = dailyNoteDraft.trim();
    if (!note || dailyNotesSaving) return;
    setDailyNotesSaving(true);
    setDailyNotesError("");
    try {
      const response = await apiAifAddShopFinancialNote({ location: locationCode, date: summaryDate, note });
      // A sikeres mentés azonnal megjelenik; egy régebbi GET-válasz nem írhatja felül.
      dailyNotesRequestRef.current += 1;
      setDailyNotesLoading(false);
      setDailyNoteDraft("");
      setDailyFinancialNotes((current) => [response.item, ...current]);
      setDailyNotesLoadedKey(`${locationCode}|${summaryDate}`);
    } catch (caught) {
      setDailyNotesError(caught instanceof Error ? caught.message : "A megjegyzés mentése nem sikerült.");
    } finally {
      setDailyNotesSaving(false);
    }
  }

  async function refreshSummaryPage(date = summaryDate, month = cashHistoryMonth, handoverAfterDate = cashHandoverAfterDate) {
    await Promise.all([loadDailySummary(date), loadShiftContext(date), loadCashContext(month, handoverAfterDate), loadDailyFinancialNotes(date)]);
  }


  function closeCustomerQuickView() {
    setCustomerQuickId(null);
    setCustomerQuickName("");
    setCustomerQuickDetail(null);
    setCustomerQuickError("");
    setCustomerQuickLoading(false);
  }

  async function openCustomerQuickView(customerId: string, customerName = "") {
    const id = String(customerId || "").trim();
    if (!id) return;
    const year = Number(String(summaryDate || "").slice(0, 4)) || new Date().getFullYear();
    setCustomerQuickId(id);
    setCustomerQuickName(customerName);
    setCustomerQuickYear(year);
    setCustomerQuickDetail(null);
    setCustomerQuickError("");
    setCustomerQuickLoading(true);
    try {
      const response = await apiAifGetShopCustomer(id, {
        location: locationCode,
        year,
        salesLimit: 50,
        paymentsLimit: 50,
      });
      setCustomerQuickDetail(response);
    } catch (caught) {
      setCustomerQuickError(caught instanceof Error ? caught.message : "A kliens adatlapja nem tölthető be.");
    } finally {
      setCustomerQuickLoading(false);
    }
  }

  function closePaymentFix() {
    if (paymentFixSaving) return;
    paymentFixRequestRef.current += 1;
    setPaymentFixTarget(null);
    setPaymentFixDetail(null);
    setPaymentFixError("");
    setPaymentFixLoading(false);
  }

  async function openPaymentFix(item: AifShopDailyProductItem) {
    if (!item.saleId) return;
    const requestId = ++paymentFixRequestRef.current;
    setPaymentFixTarget(item);
    setPaymentFixDetail(null);
    setPaymentFixError("");
    setPaymentFixLoading(true);
    try {
      const detail = await apiAifShopSaleDetail({ location: locationCode, id: item.saleId, recordType: "sale" });
      if (paymentFixRequestRef.current === requestId) setPaymentFixDetail(detail);
    } catch (caught) {
      if (paymentFixRequestRef.current === requestId) setPaymentFixError(
        caught instanceof Error ? caught.message : "A bizonylat nem ellenőrizhető."
      );
    } finally {
      if (paymentFixRequestRef.current === requestId) setPaymentFixLoading(false);
    }
  }

  async function savePaymentFix() {
    const detail = paymentFixDetail;
    const clickedLine = detail?.lines?.find((line) => line.id === paymentFixTarget?.lineId);
    const original = clickedLine?.paymentMethod;
    if (!paymentFixTarget?.lineId || !detail || !clickedLine ||
        (original !== "cash" && original !== "card") || paymentFixSaving) return;
    const replacement = original === "cash" ? "card" : "cash";
    setPaymentFixSaving(true);
    setPaymentFixError("");
    try {
      const updated = await apiAifCorrectShopSalePaymentMethod({
        location: locationCode, saleId: detail.id, lineId: paymentFixTarget.lineId,
        expectedMethod: original, paymentMethod: replacement,
      });
      setPaymentFixNotice(`${updated.saleNumber}: ${original === "cash" ? "Készpénz" : "Bankkártya"} → ${replacement === "cash" ? "Készpénz" : "Bankkártya"} • ${formatMoney(updated.amount)}. A pénzügyi összesítés frissítve.`);
      paymentFixRequestRef.current += 1;
      setPaymentFixTarget(null);
      setPaymentFixDetail(null);
      void refreshSummaryPage(summaryDate);
      window.dispatchEvent(new CustomEvent("aif:shop-payment-corrected", {
        detail: { locationCode, date: updated.workDate, saleId: updated.saleId },
      }));
    } catch (caught) {
      setPaymentFixError(caught instanceof Error ? caught.message : "A fizetési mód javítása nem sikerült.");
    } finally {
      setPaymentFixSaving(false);
    }
  }

  function closeSaleDetail() {
    saleDetailRequestRef.current += 1;
    setSelectedDailySale(null);
    setSaleDetail(null);
    setSaleDetailError("");
    setSaleDetailLoading(false);
  }

  async function openSaleDetail(sale: AifShopDailySaleItem) {
    const requestId = ++saleDetailRequestRef.current;
    setSelectedDailySale(sale);
    setSaleDetail(null);
    setSaleDetailError("");
    // The expandable row and receipt modal use the same exchange loader.
    if (sale.recordType === "exchange") {
      setSaleDetailLoading(false);
      return;
    }
    setSaleDetailLoading(true);
    try {
      const detail = await apiAifShopSaleDetail({
        location: locationCode,
        id: sale.id,
        recordType: sale.recordType || "sale",
        asOfDate: sale.historyDate || null,
      });
      if (requestId === saleDetailRequestRef.current) setSaleDetail(detail);
    } catch (caught) {
      if (requestId === saleDetailRequestRef.current) setSaleDetailError(caught instanceof Error ? caught.message : "Az eladás részletei nem tölthetők be.");
    } finally {
      if (requestId === saleDetailRequestRef.current) setSaleDetailLoading(false);
    }
  }

  function closeEmployeeSales() {
    setEmployeeSalesTarget(null);
    setEmployeeSalesData(null);
    setEmployeeSalesError("");
    setEmployeeSalesLoading(false);
  }

  async function openEmployeeSales(employee: AifShopShiftDayEmployee) {
    setEmployeeSalesTarget(employee);
    setEmployeeSalesData(null);
    setEmployeeSalesError("");
    setEmployeeSalesLoading(true);
    try {
      const response = await apiAifShopDailySummary({ location: locationCode, date: summaryDate, employee: employee.name });
      setEmployeeSalesData(response);
    } catch (caught) {
      setEmployeeSalesError(caught instanceof Error ? caught.message : "A dolgozó napi eladásai nem tölthetők be.");
    } finally {
      setEmployeeSalesLoading(false);
    }
  }

  function closeSaleLineNote() {
    if (saleLineNoteSaving) return;
    setSaleLineNoteTarget(null);
    setSaleLineNoteDraft("");
    setSaleLineNoteError("");
  }

  function openSaleLineNote(item: AifShopDailyProductItem) {
    setSaleLineNoteTarget(item);
    setSaleLineNoteDraft("");
    setSaleLineNoteError("");
  }

  async function saveSaleLineNote() {
    const item = saleLineNoteTarget;
    const note = saleLineNoteDraft.trim();
    if (!item || !note || saleLineNoteSaving) return;
    const lineId = String(item.lineId || "").trim();
    if (!lineId) return;

    setSaleLineNoteSaving(true);
    setSaleLineNoteError("");
    try {
      const response = await apiAifCreateShopSaleLineNote({ location: locationCode, lineId, note });
      setSaleLineNoteThreads((current) => {
        const existing = current[lineId] || {
          lineId,
          saleId: String(item.saleId || ""),
          lineNo: 0,
          saleNumber: item.saleNumber || null,
          soldAt: item.soldAt || null,
          saleActor: actor || null,
          saleNote: null,
          notes: [],
        };
        return {
          ...current,
          [lineId]: { ...existing, notes: [...(existing.notes || []), response.item] },
        };
      });
      setSaleLineNoteDraft("");
    } catch (caught) {
      setSaleLineNoteError(caught instanceof Error ? caught.message : "A megjegyzés mentése nem sikerült.");
    } finally {
      setSaleLineNoteSaving(false);
    }
  }

  async function createShiftHandover() {
    if (!handoverTarget) {
      setError("Válaszd ki, melyik kolléga veszi át a műszakot.");
      return;
    }
    setHandoverSaving(true);
    setError("");
    try {
      const response = await apiAifCreateShopShiftHandover({
        location: locationCode,
        toActor: handoverTarget,
        note: handoverNote.trim() || null,
      });
      setHandoverNotice(`${response.item.toActor} részére elkészült a műszakátadás. Az értékesítés addig zárolt, amíg át nem veszi a kasszát.`);
      setHandoverOpen(false);
      setHandoverTarget("");
      setHandoverNote("");
      await refreshSummaryPage(todayIso());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A műszakátadás létrehozása nem sikerült.");
    } finally {
      setHandoverSaving(false);
    }
  }

  async function cancelShiftHandover(item: AifShopShiftHandover) {
    setHandoverCancelBusyId(item.id);
    setError("");
    try {
      await apiAifCancelShopShiftHandover(item.id);
      setHandoverNotice("A függőben lévő műszakátadást visszavontad. Az értékesítés újra folytatható a saját neveden.");
      await refreshSummaryPage(todayIso());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A műszakátadás visszavonása nem sikerült.");
    } finally {
      setHandoverCancelBusyId(null);
    }
  }

  async function closeShopDay() {
    const counted = parseDayCloseCash(dayCloseCounted);
    if (counted === null) {
      setDayCloseError("Add meg a megszámolt záró készpénzt, például 10141,90 formában.");
      return;
    }
    if (dayCloseChecking || dayCloseCheckFailed || usableDayClosePreview?.canClose === false) {
      setDayCloseError(usableDayClosePreview?.reason || "Előbb ellenőrizd újra a napzárási feltételeket.");
      return;
    }
    setDayCloseSaving(true);
    setDayCloseError("");
    setError("");
    try {
      const response = await apiAifCloseShopDay({
        location: locationCode,
        countedCash: counted,
        workDate: summaryDate,
        note: dayCloseNote.trim() || null,
      });
      setHandoverNotice(
        `${formatDate(summaryDate)} napi kassza lezárva: ${formatMoney(response.item.countedCash)} • eltérés ${formatMoney(response.item.cashDifference)}.`,
      );
      setDayCloseOpen(false);
      setDayCloseCounted("");
      setDayCloseNote("");
      setDayCloseTodayConfirmed(false);
      setDayCloseError("");
      await refreshSummaryPage(summaryDate);
    } catch (caught) {
      // A háttérablak hibasávja takarásban van: a visszautasítást
      // KÖZVETLENÜL a nyitva maradó napzáró ablakban jelenítjük meg.
      setDayCloseError(caught instanceof Error ? caught.message : "A napi kassza lezárása nem sikerült.");
    } finally {
      setDayCloseSaving(false);
    }
  }

  function openCashCalendar(mode: "to") {
    setCashMoveError("");
    setCashCalendarMonth((cashSelectedDates[0] || todayIso()).slice(0, 7));
    setCashCalendarMode(mode);
  }

  function chooseCashCalendarDate(date: string) {
    const day = cashHandoverDayMap.get(date);
    if (!cashHandoverPlan || !day || day.status !== "available" || day.selectable === false || date > todayIso()) return;
    setCashSelectedDates((current) => current.includes(date)
      ? current.filter((item) => item !== date)
      : [...current, date].sort());
    setCashMoveError("");
    // Keep calendar open so several non-adjacent days can be picked in one go.
  }

  async function createCashMovement() {
    if (cashMovementSubmittingRef.current) return;
    const bankAmount = Number(String(cashMoveAmount || "").replace(",", "."));

    if (cashMoveType === "manager_handover") {
      if (!cashSelectionSubmitEnabled) {
        setCashMoveError(
          cashHandoverSelectionError || (cashSelectedExceedsFreeCash
            ? `A kijelölt ${formatMoney(cashSelectedAmount)} meghaladja a szabad kasszát (${formatMoney(availableCashForNewHandover)}).`
            : "Jelölj ki legalább egy átadható napot, amelyen ténylegesen érkezett készpénz."),
        );
        return;
      }
    } else {
      if (!Number.isFinite(bankAmount) || bankAmount <= 0) {
        setCashMoveError("Add meg a bankba befizetett készpénz összegét.");
        return;
      }
      if (!cashMoveReference.trim()) {
        setCashMoveError("Bankbefizetésnél a referencia vagy bizonylatszám kötelező.");
        return;
      }
    }

    cashMovementSubmittingRef.current = true;
    setCashMoveSaving(true);
    setCashMoveError("");
    setError("");
    try {
      const response = await apiAifCreateShopCashMovement({
        location: locationCode,
        type: cashMoveType,
        amount: cashMoveType === "bank_deposit" ? bankAmount : undefined,
        // No handoverAfterDate/handoverToDate in the new request: never send a range.
        handoverSelectedDates: cashMoveType === "manager_handover" ? [...cashSelectedDates] : undefined,
        reference: cashMoveType === "bank_deposit" ? (cashMoveReference.trim() || null) : null,
        note: cashMoveNote.trim() || null,
        idempotencyKey: typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `cash-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      });
      const registeredDates = response.item.handoverSelectedDates || cashSelectedDates;
      setHandoverNotice(
        response.item.type === "manager_handover"
          ? `${formatMoney(response.item.amount)} zárolva (${registeredDates.length} külön kijelölt nap: ${registeredDates.join(", ")}). Főnöki átvételre vár.`
          : `${formatMoney(response.item.amount)} bankbefizetés rögzítve (${response.item.reference || "referencia nélkül"}).`,
      );
      setCashMoveOpen(false);
      setCashCalendarMode(null);
      setCashMoveAmount("");
      setCashHandoverAfterDate("");
      setCashSelectedDates([]);
      setCashMoveReference("");
      setCashMoveNote("");
      await refreshSummaryPage(summaryDate, cashHistoryMonth, "");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "A kasszamozgás rögzítése nem sikerült.";
      setCashMoveError(message);
      // Refresh exact availability on a conflict, but keep the user's chosen dates visible.
      void loadCashContext(cashHistoryMonth, "");
    } finally {
      cashMovementSubmittingRef.current = false;
      setCashMoveSaving(false);
    }
  }

  async function cancelCashMovement(id: string) {
    setCashCancelBusyId(id);
    setError("");
    try {
      await apiAifCancelShopCashMovement(id);
      setHandoverNotice("Az átvételre váró készpénzátadást visszavontad.");
      await refreshSummaryPage(summaryDate, cashHistoryMonth, "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A pénzátadás visszavonása nem sikerült.");
    } finally {
      setCashCancelBusyId(null);
    }
  }

  async function refreshDayCloseCheck() {
    const requestId = ++shiftOverviewRequestRef.current;
    const cashRequestId = ++cashOverviewRequestRef.current;
    const requestedDate = summaryDate;
    setShiftLoading(true);
    setCashLoading(true);
    setDayCloseChecking(true);
    setDayCloseCheckFailed(false);
    setDayCloseError("");
    try {
      // Mindkét érték ugyanazon a frissítésen keresztül érkezik,
      // a szerver az aktív dolgozót és az elvárt kasszát is külön ellenőrzi.
      const [shift, cash] = await Promise.all([
        apiAifShopShiftDayOverview({ location: locationCode, date: summaryDate }),
        apiAifShopCashOverview({
          location: locationCode,
          limit: 160,
          month: cashHistoryMonth,
          handoverAfterDate: cashHandoverAfterDate || undefined,
        }),
      ]);
      if (requestId === shiftOverviewRequestRef.current && shift.date === requestedDate) {
        setShiftData(shift);
      }
      if (cashRequestId === cashOverviewRequestRef.current) {
        setCashData(cash);
      }
    } catch (caught) {
      if (requestId !== shiftOverviewRequestRef.current) return;
      setDayCloseCheckFailed(true);
      setDayCloseError(
        `A napzárás előzetes ellenőrzése nem sikerült. ${caught instanceof Error ? caught.message : "Próbáld újra a Frissítés gombbal."}`,
      );
    } finally {
      if (requestId === shiftOverviewRequestRef.current) setShiftLoading(false);
      if (cashRequestId === cashOverviewRequestRef.current) setCashLoading(false);
      setDayCloseChecking(false);
    }
  }

  function openDayClose() {
    if (!datedShiftData || shiftLoading) {
      setError("A kiválasztott nap műszakadatai még nincsenek betöltve. Frissítsd az összesítést.");
      return;
    }
    setError("");
    setDayCloseError("");
    setDayCloseCounted(currentCashBalance.toFixed(2).replace(".", ","));
    setDayCloseNote("");
    setDayCloseTodayConfirmed(false);
    setDayCloseOpen(true);
    void refreshDayCloseCheck();
  }

  function selectCashMovementType(type: AifShopCashMovementType) {
    setCashMoveType(type);
    setCashMoveAmount("");
    setCashMoveReference("");
    setCashMoveError("");
    setCashSelectedDates([]);
    setCashHandoverAfterDate("");
    setCashCalendarMode(null);
    if (type === "manager_handover") void loadCashContext(cashHistoryMonth, "");
  }

  async function openCashMovement(type: AifShopCashMovementType) {
    setError("");
    setCashMoveError("");
    setCashCalendarMode(null);
    setCashMoveNote("");
    setCashSelectedDates([]);
    setCashHandoverAfterDate("");

    if (type === "manager_handover") {
      if (availableCashForNewHandover <= 0) {
        setError(pendingBossHandovers.length
          ? "Nincs további szabad készpénz. A korábban kijelölt pénz zárolva van, átvételre vár."
          : "Nincs átadható készpénz a kasszában.");
        return;
      }
      setCashMoveType(type);
      setCashMoveAmount("");
      setCashMoveReference("");
      setCashMoveOpen(true);
      // Always fetch exact, non-cumulative daily values; never fall back to a range.
      void loadCashContext(cashHistoryMonth, "");
      return;
    }

    selectCashMovementType(type);
    setCashMoveOpen(true);
  }

  function openShiftHandover() {
    if (!summaryIsToday) return;
    setError("");
    setHandoverNotice("");
    setHandoverTarget(selectableShiftEmployees[0]?.name || "");
    setHandoverNote("");
    setHandoverOpen(true);
  }

  useEffect(() => {
    if (!open || mode !== "summary") return;
    const sourceItems = datedSummaryData?.productLines?.length
      ? datedSummaryData.productLines
      : (datedSummaryData?.products || []);
    const lineIds = Array.from(new Set(
      sourceItems
        .filter((item) => String(item.recordType || "sale") === "sale")
        .map((item) => String(item.lineId || "").trim())
        .filter(Boolean)
    ));

    if (!lineIds.length) {
      setSaleLineNoteThreads({});
      return;
    }

    let cancelled = false;
    void apiAifShopSaleLineNotes({ location: locationCode, lineIds })
      .then((result) => {
        if (cancelled) return;
        const next: Record<string, AifShopSaleLineNoteThread> = {};
        for (const thread of result.threads || []) next[String(thread.lineId)] = thread;
        setSaleLineNoteThreads(next);
      })
      .catch(() => {
        if (!cancelled) setSaleLineNoteThreads({});
      });

    return () => {
      cancelled = true;
    };
  }, [locationCode, mode, open, datedSummaryData?.productLines, datedSummaryData?.products]);

  useEffect(() => {
    if (!open) return;
    setError("");
    setBrowseLocationCode(locationCode);
    setGalleryProduct(null);
    setProductFilters(emptyProductFilters());
    setStockSummaryOpen(false);
    setOutstandingOnly(false);
    setGrossTurnoverPrimary(true);
    setSalesPanelOpen(false);
    setCustomerQuickId(null);
    setCustomerQuickName("");
    setCustomerQuickDetail(null);
    setCustomerQuickError("");
    setCustomerQuickLoading(false);
    paymentFixRequestRef.current += 1;
    setPaymentFixTarget(null);
    setPaymentFixDetail(null);
    setPaymentFixLoading(false);
    setPaymentFixSaving(false);
    setPaymentFixError("");
    setPaymentFixNotice("");
    closeSaleDetail();
    setExpandedExchangeKey(null);
    setEmployeeSalesTarget(null);
    setEmployeeSalesData(null);
    setEmployeeSalesError("");
    setEmployeeSalesLoading(false);
    setPdfChoice(null);
    setSaleLineNoteThreads({});
    setSaleLineNoteTarget(null);
    setSaleLineNoteDraft("");
    setSaleLineNoteError("");
    setCashHistoryOpen(false);
    setDailyNotesOpen(false);
    setDailyNoteDraft("");
    setDailyFinancialNotes([]);
    setDailyNotesLoadedKey("");
    setDailyNotesError("");
    dailyNotesRequestRef.current += 1;
    if (mode === "search" || mode === "stock") {
      void loadBrowseLocations();
    }
    if (mode === "search") {
      searchRequestIdRef.current += 1;
      setSearchQuery("");
      setSearchItems([]);
      setSearchRan(false);
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    } else if (mode === "stock") {
      stockRequestIdRef.current += 1;
      setStockQuery("");
      void loadStock("", locationCode);
    } else {
      const today = todayIso();
      const currentMonth = today.slice(0, 7);
      setSummaryDate(today);
      setCashHistoryMonth(currentMonth);
      setHandoverNotice("");
      void refreshSummaryPage(today, currentMonth);
    }
  }, [open, mode, locationCode]);

  useEffect(() => {
    const onShiftChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ locationCode?: string }>).detail;
      if (!open || mode !== "summary") return;
      if (detail?.locationCode && detail.locationCode !== locationCode) return;
      void refreshSummaryPage(summaryDate);
    };
    window.addEventListener("allin:shift-handover-changed", onShiftChanged as EventListener);
    window.addEventListener("aif:shop-seller-transfer-changed", onShiftChanged as EventListener);
    return () => {
      window.removeEventListener("allin:shift-handover-changed", onShiftChanged as EventListener);
      window.removeEventListener("aif:shop-seller-transfer-changed", onShiftChanged as EventListener);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationCode, mode, open, summaryDate]);

  useEffect(() => {
    if (!open || mode !== "search") return;
    cancelAutoSearch();
    const value = searchQuery.trim();
    if (value.length < 8 || /\s/.test(value)) return;
    autoTimerRef.current = window.setTimeout(() => {
      autoTimerRef.current = null;
      void runProductSearch(value);
    }, 180);
    return cancelAutoSearch;
  }, [open, mode, searchQuery]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (galleryProduct) return; // A belso, magasabb modal zarodjon, ne a teljes keszletablak.
        if (pdfChoice) {
          setPdfChoice(null);
          return;
        }
        if (dailyNotesOpen) {
          if (!dailyNotesSaving) setDailyNotesOpen(false);
          return;
        }
        if (paymentFixTarget) {
          if (!paymentFixSaving) closePaymentFix();
          return;
        }
        if (saleLineNoteTarget) {
          if (!saleLineNoteSaving) closeSaleLineNote();
          return;
        }
        if (cashHistoryOpen) {
          setCashHistoryOpen(false);
          return;
        }
        if (cashCalendarMode) {
          setCashCalendarMode(null);
          return;
        }
        if (customerQuickId) {
          closeCustomerQuickView();
          return;
        }
        if (selectedDailySale) {
          closeSaleDetail();
          return;
        }
        if (employeeSalesTarget) {
          closeEmployeeSales();
          return;
        }
        if (dayCloseOpen && !dayCloseSaving) {
          setDayCloseOpen(false);
          return;
        }
        if (cashMoveOpen && !cashMoveSaving) {
          setCashMoveOpen(false);
          return;
        }
        if (handoverOpen && !handoverSaving) {
          setHandoverOpen(false);
          return;
        }
        onClose();
      }
      if (event.key === "F2" && mode === "search") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      cancelAutoSearch();
    };
  }, [cashCalendarMode, cashHistoryOpen, cashMoveOpen, cashMoveSaving, customerQuickId, dailyNotesOpen, dailyNotesSaving, dayCloseOpen, dayCloseSaving, employeeSalesTarget, galleryProduct, handoverOpen, handoverSaving, mode, onClose, open, pdfChoice, paymentFixSaving, paymentFixTarget, saleLineNoteSaving, saleLineNoteTarget, selectedDailySale]);

  function openSellerPdfChoice(handoverId?: string) {
    setPdfChoice({date:summaryDate,...(handoverId?{handoverId}:{})});
  }
  function chooseSellerPdfMode(pdfMode: "summary" | "full") {
    if (!pdfChoice) return;
    window.open(apiAifShopDailyAuditPdfUrl({
      location:locationCode,date:pdfChoice.date,scope:"mine",
      ...(pdfChoice.handoverId?{handoverId:pdfChoice.handoverId}:{}),mode:pdfMode,
    }),"_blank","noopener,noreferrer");
    setPdfChoice(null);
  }

  async function downloadSellerDailyExcel() {
    if (excelDownloadBusy) return;
    setExcelDownloadBusy(true);
    setError("");
    try {
      await apiAifDownloadShopDailyAuditExcel({
        location: locationCode,
        date: summaryDate,
        scope: "mine",
        employee: actor, // Csak a mentési fájlnévhez; a szerver a belépett eladót azonosítja.
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A napi Excel letöltése sikertelen.");
    } finally {
      setExcelDownloadBusy(false);
    }
  }

  if (!open || typeof document === "undefined") return null;

  const stockSummary = stockData?.summary || {
    variantCount: 0,
    totalQty: 0,
    reservedQty: 0,
    availableQty: 0,
    retailValue: 0,
    lowStockVariants: 0,
  };
  const daySummary = datedSummaryData?.summary || {
    revenue: 0,
    salesRevenue: 0,
    collectedTotal: 0,
    customerPaymentTotal: 0,
    salesBeforeDiscount: 0,
    transactions: 0,
    itemsSold: 0,
    averageBasket: 0,
    discountTotal: 0,
    paidTotal: 0,
    unpaidTotal: 0,
    unpaidSales: 0,
    customerSales: 0,
    firstSaleAt: null,
    lastSaleAt: null,
  };
  // Rolling deploy kompatibilitás: ha a frontend egy rövid időre még a régi
  // backenddel beszél, ne mutasson 0 RON-t, hanem essen vissza a régi revenue-ra.
  const daySalesRevenue = numberValue(daySummary.salesRevenue ?? daySummary.revenue);
  const dayCollectedTotal = numberValue(daySummary.collectedTotal ?? daySummary.revenue);
  const dayCustomerPaymentTotal = numberValue(daySummary.customerPaymentTotal);
  // Az eredeti termékár és a későbbi tartozásrendezés kedvezménye is része
  // a kedvezmény nélküli értéknek. A tényleges pénzbevétel ettől nem változik.
  // Régebbi backendhez megmarad a korábbi, biztonságos fallback.
  const dayGrossTurnover = numberValue(daySummary.grossCollectedTotal ?? (
    numberValue(daySummary.salesBeforeDiscount) + dayCustomerPaymentTotal
  ));
  const dayCollectedDiscount = numberValue(daySummary.collectedDiscountTotal ?? daySummary.discountTotal);
  const dailyProductLines = datedSummaryData?.productLines?.length
    ? datedSummaryData.productLines
    : (datedSummaryData?.products || []);

  // A képernyőn az eredeti (legfrissebb elöl) sorrendet megtartjuk.
  // Csak a nyomtatott napi audit PDF-ben nőnek a sorszámok 1-től.
  const visibleDailyProductLines = dailyProductLines.filter((item) =>
    outstandingOnly ? isDailyCreditRecord(item) : !isDailyCreditRecord(item)
  );
  // Standalone returns have a separate icon and do not renumber the sold items.
  const numberedLineCount = visibleDailyProductLines.filter(item => !item.exchangeReturnOnly).length;
  let nextLineNumber = numberedLineCount;
  // Count actual customer-payment events, not their product lines. For example,
  // four credit items paid together are ONE previously purchased transaction.
  const previousPurchasePayments = (datedSummaryData?.payments || []).reduce(
    (sum, payment) => sum + Math.max(0, numberValue(payment.customerPaymentTransactions)),
    0,
  );

  const dailySales = datedSummaryData?.sales || [];
  const visibleDailySales = dailySales.filter((sale) =>
    outstandingOnly ? isDailyCreditRecord(sale) : !isDailyCreditRecord(sale)
  );
  const historyAvailable = datedSummaryData?.history?.basis === "selected_day_end";
  const historyComplete = datedSummaryData?.history?.complete !== false;
  const fullDayRevenueSplit = shiftRevenueBreakdown(datedShiftData?.totals);
  const ownDayRevenueSplit = shiftRevenueBreakdown(currentEmployeeDay);
  const paymentFixLine = paymentFixDetail?.lines.find((line) => line.id === paymentFixTarget?.lineId) || null;
  const paymentFixCurrent = paymentFixLine?.paymentMethod === "cash" || paymentFixLine?.paymentMethod === "card"
    ? paymentFixLine.paymentMethod : null;
  const paymentFixReady = Boolean(paymentFixDetail && paymentFixLine && paymentFixCurrent &&
    paymentFixDetail.recordType === "sale" && paymentFixDetail.saleType === "sale" &&
    paymentFixDetail.status === "completed" && paymentFixDetail.paymentStatus === "paid" &&
    Math.abs(numberValue(paymentFixDetail.balanceDue)) < 0.005 &&
    Math.abs(numberValue(paymentFixDetail.total) - numberValue(paymentFixDetail.paidTotal)) < 0.005);

  return createPortal(
    <div className="fixed inset-0 z-[255] flex items-center justify-center bg-[#111827]/84 p-3 backdrop-blur-sm sm:p-5">
      <section className="flex max-h-[95vh] w-full max-w-[1380px] flex-col overflow-hidden rounded-[30px] border border-[#9be9e5]/38 bg-[#303a4c] text-white shadow-[0_38px_120px_rgba(0,0,0,0.58)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#1e4f54] via-[#247b79] to-[#2a8d8b] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/28 bg-white/12 text-white">
              {isShopifyWarehouse
                ? <img src={AIF_SHOPIFY_ICON} alt="Shopify" className="h-8 w-8 object-contain" />
                : <HeaderIcon size={24} />}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.16em] text-white/62">{meta.eyebrow}</p>
              <h2 className="mt-1 truncate text-xl">{meta.title}</h2>
              <p className="mt-1 truncate text-xs text-white/68">{actor} • {displayLocationName}{browsingOtherLocation ? " • csak megtekintés" : ""}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-xl border border-white/22 bg-black/10 text-white hover:bg-white/12">
            <X size={19} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4">
          {browsingInventory ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#9be9e5]/24 bg-[#273243]/82 p-3 shadow-[0_10px_26px_rgba(15,23,42,0.14)]">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#9be9e5]/32 bg-[#2a8d8b]/20 text-[#d7fffd]">
                  <MapPin size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Megtekintett készlethely</p>
                  <p className="mt-1 truncate text-base text-white">{browseLocationName}</p>
                </div>
                {!browsingOtherLocation ? (
                  <span className="hidden rounded-full border border-[#9be9e5]/26 bg-[#2a8d8b]/16 px-2.5 py-1 text-[9px] text-[#d7fffd] sm:inline">Saját hely</span>
                ) : (
                  <span className="hidden rounded-full border border-sky-200/24 bg-sky-400/10 px-2.5 py-1 text-[9px] text-sky-50 sm:inline">Csak megtekintés</span>
                )}
              </div>

              <AllInLocationPicker
                locations={browseLocations}
                selectedCode={browseLocationCode}
                selectedName={browseLocationName}
                ownLocationCode={locationCode}
                loading={browseLocationsLoading}
                onSelect={(code) => { void changeBrowseLocation(code); }}
              />
            </div>
          ) : null}

          {error ? <div className="mb-4 rounded-2xl border border-red-300/50 bg-red-600/22 px-4 py-3 text-sm text-red-50">{error}</div> : null}

          {mode === "search" ? (
            <>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <label className="relative block">
                  <Barcode className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#91e5e1]" size={23} />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") void runProductSearch(event.currentTarget.value); }}
                    placeholder="Vonalkód, termékkód, név vagy méret…"
                    className="h-16 w-full rounded-2xl border border-white/20 bg-[#273243] pl-14 pr-4 text-lg text-white outline-none placeholder:text-white/35 focus:border-[#72d8d4] focus:ring-4 focus:ring-[#2a8d8b]/18"
                  />
                </label>
                <button type="button" disabled={searchLoading} onClick={() => void runProductSearch()} className="inline-flex h-16 min-w-[150px] touch-manipulation items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-base text-white hover:bg-[#319c99] disabled:opacity-55">
                  {searchLoading ? <Loader2 className="animate-spin" size={21} /> : <Search size={21} />} Keresés
                </button>
              </div>

              {searchItems.length ? (
                <TouchFilterBar
                  items={searchItems}
                  filters={productFilters}
                  onToggle={toggleProductFilter}
                  onClear={clearProductFilters}
                />
              ) : null}

              {searchLoading ? (
                <div className="flex min-h-[420px] items-center justify-center gap-3 text-white/55"><Loader2 className="animate-spin" /> Keresés…</div>
              ) : searchItems.length ? (
                filteredSearchItems.length ? (
                <div className="mt-4 grid gap-2.5 lg:grid-cols-2">
                  {filteredSearchItems.map((item) => (
                    <article key={item.variantId} className="grid min-h-[122px] grid-cols-[80px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-[20px] border border-white/14 bg-[#3b475a] p-3 sm:grid-cols-[80px_minmax(0,1fr)_auto]">
                      <ProductImage src={item.imageUrl} title={item.title} />
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] text-white" title={item.title}>{item.title}</h3>
                        <p className="mt-1 truncate text-[11px] text-white/52">{[item.brandName, item.subcategoryName || item.categoryName, item.colorName, item.size].filter(Boolean).join(" • ")}</p>
                        <p className="mt-1.5 truncate text-[10px] text-white/47">{productCode(item)}{item.barcode ? ` • ${item.barcode}` : ""}</p>
                        {!browsingOtherLocation && canManageImages ? <SellerGalleryButton onClick={() => setGalleryProduct(item)} /> : null}
                      </div>
                      <div className="col-span-2 flex justify-end sm:col-span-1">
                        <SellerProductPriceStock item={item} />
                      </div>
                    </article>
                  ))}
                </div>
                ) : (
                  <div className="mt-4 flex min-h-[300px] flex-col items-center justify-center rounded-[24px] border border-dashed border-[#7bd7d4]/24 bg-[#273243]/45 text-center text-white/52">
                    <Filter size={40} />
                    <p className="mt-3 text-lg text-white/72">A szűréssel nincs találat</p>
                    <button type="button" onClick={clearProductFilters} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-4 text-sm text-white hover:bg-[#319c99]"><RotateCcw size={17} /> Szűrők törlése</button>
                  </div>
                )
              ) : searchRan ? (
                <div className="mt-4 flex min-h-[360px] flex-col items-center justify-center rounded-[24px] border border-dashed border-white/14 bg-black/5 text-center text-white/46"><PackageSearch size={42} /><p className="mt-3 text-lg">Nincs találat</p></div>
              ) : (
                <div className="mt-4 flex min-h-[360px] flex-col items-center justify-center rounded-[24px] border border-dashed border-[#7bd7d4]/18 bg-[#273243]/45 text-center"><Barcode size={45} className="text-[#8ee6e2]/58" /><p className="mt-3 text-lg text-white/75">Olvasd be a vonalkódot</p></div>
              )}
            </>
          ) : null}

          {mode === "stock" ? (
            <>
              <div className="rounded-[22px] border border-white/14 bg-[#374357]">
                <button
                  type="button"
                  onClick={() => setStockSummaryOpen((current) => !current)}
                  className="flex min-h-14 w-full touch-manipulation items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition hover:bg-white/[0.04] active:scale-[0.995]"
                >
                  <span className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#9be9e5]/35 bg-[#2a8d8b]/20 text-[#d7fffd]"><Boxes size={19} /></span>
                    <span>
                      <span className="block text-sm text-white">Készlet összesítés</span>
                      <span className="mt-0.5 block text-[11px] text-white/45">Termékváltozat, darabszám és készletérték</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2 rounded-xl border border-[#9be9e5]/30 bg-[#2a8d8b] px-3 py-2 text-xs text-white">
                    {stockSummaryOpen ? "Összecsukás" : "Megnyitás"}
                    {stockSummaryOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                  </span>
                </button>
                {stockSummaryOpen ? (
                  <div className="grid gap-3 border-t border-white/10 p-3 sm:grid-cols-2 xl:grid-cols-5">
                    <div className="rounded-2xl border border-white/12 bg-[#303a4c] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/42">Termékváltozat</p><p className="mt-2 text-2xl">{stockSummary.variantCount}</p></div>
                    <div className="rounded-2xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/12 p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-[#d7fffd]/58">Elérhető készlet</p><p className="mt-2 text-2xl text-[#d7fffd]">{stockSummary.availableQty} db</p></div>
                    <div className="rounded-2xl border border-white/12 bg-[#303a4c] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/42">Foglalt</p><p className="mt-2 text-2xl">{stockSummary.reservedQty} db</p></div>
                    <div className="rounded-2xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/12 p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-[#d7fffd]/58">Elérhető készlet értéke</p><p className="mt-2 text-2xl text-[#d7fffd]">{formatMoney(stockSummary.retailValue)}</p></div>
                    <div className={`rounded-2xl border p-3 ${stockSummary.lowStockVariants > 0 ? "border-red-300/55 bg-red-600/25" : "border-white/12 bg-[#303a4c]"}`}><p className="text-[9px] uppercase tracking-[0.1em] text-white/52">Alacsony készlet</p><p className="mt-2 text-2xl">{stockSummary.lowStockVariants}</p></div>
                  </div>
                ) : null}
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <label className="relative block"><Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8ee6e2]" size={20} /><input value={stockQuery} onChange={(event) => setStockQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void loadStock(event.currentTarget.value); }} placeholder="Keresés vonalkód, név, kód, szín vagy méret alapján…" className="h-14 w-full rounded-2xl border border-white/18 bg-[#273243] pl-12 pr-4 text-base text-white outline-none placeholder:text-white/40 focus:border-[#72d8d4]" /></label>
                <button type="button" onClick={() => void loadStock()} disabled={stockLoading} className="inline-flex h-14 min-w-[150px] items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-sm hover:bg-[#319c99] disabled:opacity-55">{stockLoading ? <Loader2 className="animate-spin" size={18} /> : <Search size={18} />} Keresés</button>
              </div>

              {stockItems.length ? (
                <>
                  <TouchFilterBar
                    items={stockItems}
                    filters={productFilters}
                    onToggle={toggleProductFilter}
                    onClear={clearProductFilters}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-white/52">
                    <span>
                      <strong className="font-normal text-[#d7fffd]">{filteredStockItems.length}</strong>
                      {stockQuery.trim() ? " találat" : " készletes variáns"}
                      {filteredStockItems.length !== stockItems.length ? ` • ${stockItems.length} betöltött találatból` : ""}
                    </span>
                    <span>
                      {String(browseLocationCode).toLowerCase() === "shopify" ? "Fizikai készlet" : "Teljes eladható készlet"} • {browseLocationName}: <strong className="font-normal text-white">{stockSummary.variantCount} variáns</strong>
                    </span>
                  </div>
                  {!stockQuery.trim() && stockData?.complete === true && stockItems.length !== numberValue(stockSummary.variantCount) ? (
                    <div className="mt-2 rounded-xl border border-red-300/45 bg-red-600/18 px-3 py-2 text-xs text-red-50">
                      Figyelem: a szerver {stockSummary.variantCount} készletes variánst jelez, de csak {stockItems.length} érkezett vissza. A lista nem teljes.
                    </div>
                  ) : null}
                </>
              ) : null}

              {stockLoading && !stockData ? <div className="flex min-h-[380px] items-center justify-center gap-3 text-white/55"><Loader2 className="animate-spin" /> Készlet betöltése…</div> : (
                <div className="mt-4 grid gap-2 lg:grid-cols-2">
                  {filteredStockItems.map((item) => (
                    <article key={item.variantId} className={`grid min-h-[120px] grid-cols-[80px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-[20px] border p-3 sm:grid-cols-[80px_minmax(0,1fr)_auto] ${item.lowStock ? "border-red-300/40 bg-red-950/14" : "border-white/13 bg-[#374357]"}`}>
                      <ProductImage src={item.imageUrl} title={item.title} />
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] text-white" title={item.title}>{item.title}</h3>
                        <p className="mt-1 truncate text-[11px] text-white/52">{[item.brandName, item.subcategoryName || item.categoryName, item.colorName, item.size].filter(Boolean).join(" • ")}</p>
                        <p className="mt-1.5 truncate text-[10px] text-white/47">{productCode(item)}{item.barcode ? ` • ${item.barcode}` : ""}</p>
                        {!browsingOtherLocation && canManageImages ? <SellerGalleryButton onClick={() => setGalleryProduct(item)} /> : null}
                      </div>
                      <div className="col-span-2 flex justify-end sm:col-span-1">
                        <SellerProductPriceStock item={item} showPhysical />
                      </div>
                    </article>
                  ))}
                  {!stockLoading && !stockItems.length ? <div className="col-span-full flex min-h-[260px] items-center justify-center rounded-[22px] border border-dashed border-white/14 text-white/45">Nincs találat.</div> : null}
                  {!stockLoading && stockItems.length > 0 && !filteredStockItems.length ? (
                    <div className="col-span-full flex min-h-[260px] flex-col items-center justify-center rounded-[22px] border border-dashed border-[#7bd7d4]/24 bg-[#273243]/45 text-white/52">
                      <Filter size={38} />
                      <p className="mt-3 text-base text-white/72">A szűréssel nincs találat</p>
                      <button type="button" onClick={clearProductFilters} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-4 text-sm text-white hover:bg-[#319c99]"><RotateCcw size={17} /> Szűrők törlése</button>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          ) : null}

          {mode === "summary" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-white/14 bg-[#374357] p-3">
                <div className="flex items-center gap-3"><Store size={20} className="text-[#8ee6e2]" /><div><p className="text-[10px] uppercase tracking-[0.12em] text-white/42">Eladó</p><p className="mt-1 text-base">{actor}</p></div></div>
                <div className="grid w-full max-w-full grid-cols-[36px_minmax(0,1fr)_36px_auto] overflow-hidden rounded-2xl border border-white/16 bg-[#273243] sm:w-auto sm:grid-cols-[58px_minmax(194px,1fr)_58px_auto]">
                  <button type="button" aria-label="Előző nap" onClick={() => { const next = shiftIsoDate(summaryDate, -1); setSummaryDate(next); setHandoverNotice(""); void refreshSummaryPage(next); }} className="inline-flex h-14 items-center justify-center border-r border-white/12 hover:bg-white/[0.08]"><ArrowLeft size={22} /></button>
                  <AllInDatePicker
                    value={summaryDate}
                    label="Napi összesítés dátuma"
                    displayText={formatDate(summaryDate)}
                    triggerVariant="summary"
                    allowClear={false}
                    onChange={(next) => {
                      if (!next || next === summaryDate) return;
                      setSummaryDate(next);
                      setHandoverNotice("");
                      void refreshSummaryPage(next);
                    }}
                  />
                  <button type="button" aria-label="Következő nap" onClick={() => { const next = shiftIsoDate(summaryDate, 1); setSummaryDate(next); setHandoverNotice(""); void refreshSummaryPage(next); }} className="inline-flex h-14 items-center justify-center border-l border-white/12 hover:bg-white/[0.08]"><ArrowRight size={22} /></button>
                  <button type="button" onClick={() => { const next = todayIso(); setSummaryDate(next); setHandoverNotice(""); void refreshSummaryPage(next); }} className="h-14 border-l border-white/12 px-4 text-sm text-[#d7fffd] hover:bg-[#2a8d8b]/20">Ma</button>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openSellerPdfChoice()}
                    title="Saját napi audit: termékek, árak, kedvezmények, hitel, kassza, megjegyzések"
                    aria-label="Saját napi audit PDF export"
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#B5EDE9]/52 bg-[#2a8d8b] px-3 text-sm text-white shadow-[0_8px_18px_rgba(42,141,139,0.20)] transition hover:bg-[#319c99] active:scale-[0.98]"
                  >
                    <img src={AIF_PDF_ICON} alt="" className="h-6 w-6 object-contain" />
                    <span>PDF</span>
                  </button>
                  <button type="button" onClick={() => void downloadSellerDailyExcel()}
                    disabled={excelDownloadBusy}
                    title="Saját napi audit letöltése szerkeszthető Excel-fájlban"
                    aria-label="Saját napi audit Excel export"
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#B5EDE9]/40 bg-[#344154] px-3 text-sm text-white transition hover:bg-[#46556B] disabled:opacity-45">
                    {excelDownloadBusy ? <Loader2 size={17} className="animate-spin" /> : <img src={AIF_EXCEL_ICON} alt="" className="h-6 w-6 rounded object-contain" />}
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setDailyNotesOpen(true); void loadDailyFinancialNotes(summaryDate); }}
                    title={dailyNotesLoadedKey === `${locationCode}|${summaryDate}` && dailyFinancialNotes.length ? "A kiválasztott nap megjegyzéseinek megnyitása és új hozzáadása" : "Nincs megjegyzés. Kattints egy új megjegyzéshez."}
                    className={`group inline-flex h-12 touch-manipulation items-center justify-center gap-2 rounded-xl border px-3.5 text-[12px] transition active:scale-[0.98] sm:px-4 sm:text-sm ${dailyNotesLoadedKey === `${locationCode}|${summaryDate}` && dailyFinancialNotes.length
                      ? "border-[#9be9e5]/52 bg-[#2a8d8b] text-white shadow-[0_8px_20px_rgba(42,141,139,0.23)] hover:bg-[#319c99]"
                      : "border-white/15 bg-[#293548] text-white/60 hover:border-[#9be9e5]/30 hover:bg-[#344055] hover:text-white"
                    }`}
                  >
                    <MessageSquareText size={17} className="shrink-0" />
                    <span>Megjegyzések</span>
                    {dailyNotesLoading ? <Loader2 size={14} className="animate-spin" /> : dailyNotesLoadedKey === `${locationCode}|${summaryDate}` && dailyFinancialNotes.length > 0 ? (
                      <span className="inline-flex min-w-6 items-center justify-center rounded-full border border-white/25 bg-black/10 px-1.5 text-[10px] tabular-nums">{dailyFinancialNotes.length}</span>
                    ) : null}
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/18 bg-white/[0.09] group-hover:border-[#9be9e5]/35"><Plus size={16} strokeWidth={2.4} /></span>
                  </button>
                  <button type="button" onClick={() => void refreshSummaryPage()} disabled={summaryLoading || shiftLoading || cashLoading} className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/16 bg-[#354153] px-4 text-sm hover:bg-[#3e4d63] disabled:opacity-55"><RefreshCw className={summaryLoading || shiftLoading || cashLoading ? "animate-spin" : ""} size={17} /> Frissítés</button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.15fr)_minmax(0,1fr)_minmax(0,1.48fr)]">
                <button
                  type="button"
                  onClick={() => setGrossTurnoverPrimary((current) => !current)}
                  aria-pressed={grossTurnoverPrimary}
                  title="Napi bevétel / Bruttó forgalom"
                  className="w-full rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] p-4 text-left text-white shadow-[0_10px_26px_rgba(42,141,139,0.20)] transition hover:bg-[#309b97] hover:border-[#b9f5f2]/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b9f5f2] active:scale-[0.995]"
                >
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-white/70">{grossTurnoverPrimary ? "Bruttó" : "Napi bevétel"}</p>
                      <p className="mt-2 whitespace-nowrap text-[clamp(1.4rem,2.55vw,2.25rem)] tracking-tight">{formatMoney(grossTurnoverPrimary ? dayGrossTurnover : dayCollectedTotal)}</p>
                    </div>
                    <div className="sm:min-w-[150px] sm:text-right">
                      <div className="mt-2">
                        <p className="text-[9px] uppercase tracking-[0.1em] text-white/55">{grossTurnoverPrimary ? "Napi bevétel" : "Bruttó"}</p>
                        <p className="mt-1 whitespace-nowrap text-xl tracking-tight text-white">{formatMoney(grossTurnoverPrimary ? dayCollectedTotal : dayGrossTurnover)}</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 border-t border-white/16 pt-2 text-[10px] text-white/72 sm:grid-cols-3">
                    <span className="text-[12px]">Kedvezmény: <strong className="font-normal text-white">{formatMoney(dayCollectedDiscount)}</strong></span>
                    <span className="text-[12px]">Új eladásokból befolyt: <strong className="font-normal text-white">{formatMoney(daySalesRevenue)}</strong></span>
                    <span className="text-[12px]">Tartozás befizetése: <strong className="font-normal text-white">{formatMoney(dayCustomerPaymentTotal)}</strong></span>
                  </div>
                </button>
                <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-white/12 bg-[#374357] px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] uppercase tracking-[0.1em] text-white/50">Eladások</p>
                    <p className="text-2xl tabular-nums text-white">{daySummary.transactions}</p>
                  </div>
                  <div className="my-1.5 border-t border-white/10" />
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] uppercase tracking-[0.1em] text-white/50">Eladott darab</p>
                    <p className="whitespace-nowrap text-2xl tabular-nums text-white">{daySummary.itemsSold}<span className="ml-1 text-[11px] text-white/50">db</span></p>
                  </div>
                  {previousPurchasePayments > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#8ce7e2]/22 bg-[#2a8d8b]/15 px-2.5 py-1.5">
                      <span className="text-[15px] tabular-nums text-[#bff8f5]">+{Math.round(previousPurchasePayments).toLocaleString("hu-HU")}</span>
                      <span className="text-[10px] leading-4 text-white/70">Korábbi vásárlás rendezve</span>
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setOutstandingOnly((current) => !current)}
                  className={`relative overflow-hidden rounded-2xl border border-[#ff9aa4]/85 bg-[#E21C2A] p-4 text-left text-white shadow-[0_10px_26px_rgba(226,28,42,0.28)] transition hover:bg-[#C91522] active:scale-[0.99] ${
                    outstandingOnly ? "ring-2 ring-white/70 ring-offset-2 ring-offset-[#303a4c]" : ""
                  }`}
                  aria-pressed={outstandingOnly}
                  title={outstandingOnly ? "Vissza a normál nézethez" : "Kintlévőséges termékek megjelenítése"}
                >
                  <span className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-white/82">Kintlévőség</p>
                      <WalletCards size={17} className="text-white" />
                    </div>
                    {historyAvailable ? <p className="mt-1 text-[9px] text-white/70">Aznap kiadott tételek · nap végi állapot</p> : null}
                    <p className="mt-2 text-2xl">{historyComplete ? formatMoney(daySummary.unpaidTotal) : "Ellenőrzendő"}</p>
                    {historyAvailable && !summaryIsToday ? (
                      <p className="mt-1 text-[10px] text-white/75">Ebből most nyitott: {formatMoney(datedSummaryData?.summary.currentUnpaidTotal)}</p>
                    ) : null}
                </button>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {PAYMENT_META.map((item) => {
                  const Icon = item.icon;
                  if (item.method === "discount") {
                    const discountRate = dayGrossTurnover > 0.005 ? dayCollectedDiscount / dayGrossTurnover * 100 : 0;
                    return (
                      <div key={item.method} className="rounded-2xl border border-amber-200/22 bg-[#4a4250] p-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-xs text-amber-100/85"><Icon size={16} className="text-amber-200" />Kedvezmény</span>
                          <span className="text-[10px] text-amber-100/58">{discountRate.toLocaleString("ro-RO", { maximumFractionDigits: 2 })}%</span>
                        </div>
                        <p className="mt-2 text-xl text-amber-50">{formatMoney(dayCollectedDiscount)}</p>
                      </div>
                    );
                  }
                  const payment = paymentMap.get(item.method) || {
                    amount: 0,
                    transactions: 0,
                    customerPaymentAmount: 0,
                    customerPaymentTransactions: 0,
                  };
                  return (
                    <div key={item.method} className="rounded-2xl border border-white/12 bg-[#374357] p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-xs text-white/58"><Icon size={16} className="text-[#8ee6e2]" />{item.label}</span>
                        <span className="text-[10px] text-white/38">{payment.transactions} {item.method === "credit" ? "hitel" : "fizetés"}</span>
                      </div>
                      <p className="mt-2 text-xl">{item.method === "credit" && !historyComplete ? "Ellenőrzendő" : formatMoney(payment.amount)}</p>
                      {item.method !== "credit" && payment.customerPaymentAmount > 0.005 ? (
                        <p className="mt-1.5 text-[10px] text-[#bdf8f5]/72">
                          ebből tartozásrendezés: {formatMoney(payment.customerPaymentAmount)} • {payment.customerPaymentTransactions} befizetés
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {(numberValue(daySummary.voucherIssuedTotal)>0.005 || numberValue(daySummary.voucherRedeemedTotal)>0.005) ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-2xl border border-white/13 bg-[#354153] p-3">
                    <Gift size={20} className="shrink-0 text-[#8ee6e2]"/>
                    <div><p className="text-[11px] text-white/55">Eladott ajándékutalványok · beszedett pénz</p><p className="mt-1 text-lg">{formatMoney(daySummary.voucherIssuedTotal)}</p>
                    <p className="text-[9px] text-white/42">Külön pénzügyi tétel, nem ruhaforgalom</p></div>
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl border border-white/13 bg-[#354153] p-3">
                    <WalletCards size={20} className="shrink-0 text-[#8ee6e2]"/>
                    <div><p className="text-[11px] text-white/55">Beváltott utalványok</p><p className="mt-1 text-lg">{formatMoney(daySummary.voucherRedeemedTotal)}</p>
                    <p className="text-[9px] text-white/42">Korábban befizetett összeg, nem új készpénz</p></div>
                  </div>
                </div>
              ) : null}

              <section className="mt-4 overflow-hidden rounded-[26px] border border-[#9be9e5]/28 bg-[#2d394b] shadow-[0_16px_38px_rgba(15,23,42,0.20)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#304257] to-[#315a5d] px-4 py-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#9be9e5]/32 bg-[#2a8d8b]/24 text-[#d7fffd]"><Banknote size={21} /></span>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-white/50">Fizikai készpénz útja</p>
                      <h3 className="mt-1 text-lg text-white">Kassza és pénzátadás</h3>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-stretch justify-end gap-y-3 text-right">
                    <div className="pr-4 sm:pr-5">
                      <p className="text-[9px] uppercase tracking-[0.12em] text-white/50">Napi kezdő kassza</p>
                      <p className="mt-1 whitespace-nowrap text-2xl tabular-nums tracking-tight text-[#d7fffd]">
                        {datedShiftData?.totals.openingCash == null ? "–" : formatMoney(datedShiftData.totals.openingCash)}
                      </p>
                    </div>
                    <div className="border-l border-white/40 pl-4 sm:pl-5">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-white/50">{summaryIsToday ? "Szabad készpénz az üzletben" : "Kiválasztott napi kassza"}</p>
                      <p className="mt-1 whitespace-nowrap text-2xl tabular-nums tracking-tight text-[#d7fffd]">{datedShiftData || currentDayClosure || summaryIsToday ? formatMoney(currentCashBalance) : "–"}</p>
                    </div>
                  </div>
                </div>

                <div className="p-4">
                  {currentDayClosure ? (
                    <div className="mb-2 grid min-h-[46px] grid-cols-[44px_minmax(150px,1fr)_180px_88px_160px_130px] items-stretch overflow-hidden rounded-xl border border-white/58 bg-[#E21C2A] text-white shadow-[0_8px_20px_rgba(226,28,42,0.20)]">
                      <span className="flex items-center justify-center border-r border-white/30 bg-black/8">
                        <LockKeyhole size={17} />
                      </span>
                      <div className="flex min-w-0 items-center px-3">
                        <span className="truncate text-[13px] text-white">{summaryIsToday ? "A mai kassza le van zárva" : "A kiválasztott nap kasszája le van zárva"}</span>
                      </div>
                      <div className="flex min-w-0 items-center border-l border-white/28 px-3">
                        <span className="truncate text-[11px] text-white/92">{currentDayClosure.actor}</span>
                      </div>
                      <div className="flex items-center justify-center border-l border-white/28 px-2 text-[11px] tabular-nums text-white">
                        {formatTime(currentDayClosure.closedAt)}
                      </div>
                      <div className="flex items-center justify-end border-l border-white/28 px-3 text-[11px] tabular-nums text-white">
                        {formatMoney(currentDayClosure.countedCash)}
                      </div>
                      <div className="flex items-center justify-end border-l border-white/28 px-3 text-[11px] tabular-nums text-white">
                        Eltérés&nbsp; {formatMoney(currentDayClosure.cashDifference)}
                      </div>
                    </div>
                  ) : null}

                  {summaryIsToday && pendingBossHandovers.length ? (
                    <div className="mb-3 space-y-2">
                      {pendingBossHandovers.map((pendingHandover, index) => (
                        <div
                          key={pendingHandover.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200/30 bg-orange-500/10 px-4 py-3"
                        >
                          <div className="flex items-start gap-3">
                            <Clock3 className="mt-0.5 shrink-0 text-orange-100" size={18} />
                            <div>
                              <p className="text-sm text-orange-50">
                                {pendingBossHandovers.length > 1 ? `${index + 1}. ` : ""}
                                Zárolva • főnöki átvételre vár: {formatMoney(pendingHandover.amount)}
                              </p>
                              <p className="mt-1 text-xs text-white/48">
                                {pendingHandover.requestedBy} rögzítette • {formatTime(pendingHandover.requestedAt)}
                              </p>
                              {pendingHandover.handoverSelectedDates != null ? (
                                <p className="mt-1 text-[11px] text-[#fff4a5]/78">
                                  Külön napok: {pendingHandover.handoverSelectedDates.join(" • ")}
                                </p>
                              ) : (pendingHandover.handoverFromDate || pendingHandover.handoverToDate) ? (
                                <p className="mt-1 text-[11px] text-[#fff4a5]/78">
                                  Régi időszak: {pendingHandover.handoverFromDate || pendingHandover.handoverToDate} → {pendingHandover.handoverToDate || pendingHandover.handoverFromDate}
                                </p>
                              ) : null}
                              {pendingHandover.grossSales != null ? <p className="mt-1 text-[10px] text-white/52">Bruttó: {formatMoney(pendingHandover.grossSales)} • Kedvezmény: {formatMoney(pendingHandover.discountTotal || 0)}</p> : null}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void cancelCashMovement(pendingHandover.id)}
                            disabled={cashCancelBusyId === pendingHandover.id}
                            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-orange-200/24 bg-orange-300/10 px-3 text-xs text-orange-50 hover:bg-orange-300/16 disabled:opacity-45"
                          >
                            {cashCancelBusyId === pendingHandover.id ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
                            Visszavonás
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="grid gap-3 lg:grid-cols-[1.15fr_0.85fr]">
                    <div className="rounded-[22px] border border-[#9be9e5]/22 bg-[#263345] p-4">
                      <div className="grid gap-2 sm:grid-cols-3">
                        <div className="rounded-xl border border-white/10 bg-[#303c4f] p-3">
                           <p className="text-[9px] uppercase tracking-[0.08em] text-white/36">Szabad kassza</p>
                          <p className="mt-1 text-lg text-[#d7fffd]">{datedShiftData || currentDayClosure || summaryIsToday ? formatMoney(currentCashBalance) : "–"}</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#303c4f] p-3">
                           <p className="text-[9px] uppercase tracking-[0.08em] text-white/36">Zárolva • átvételre vár</p>
                           <p className="mt-1 text-lg text-orange-50">{datedShiftData || summaryIsToday ? formatMoney(currentLockedCash) : "–"}</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#303c4f] p-3">
                          <p className="text-[9px] uppercase tracking-[0.08em] text-white/36">Kiválasztott nap zárása</p>
                          <p className="mt-1 truncate text-sm text-white">{currentDayClosure
                            ? `${summaryDate} • ${formatMoney(currentDayClosure.countedCash)}`
                            : (shiftLoading || !datedShiftData ? "Betöltés…" : "Nincs lezárva")}</p>
                        </div>
                      </div>

                      {summaryIsToday ? (
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                          <button
                            type="button"
                            onClick={() => void openCashMovement("manager_handover")}
                            disabled={availableCashForNewHandover <= 0 || cashLoading || shiftLoading || !datedShiftData}
                            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#ffe66b] bg-[#fed700] px-3 text-sm text-[#243044] shadow-[0_8px_20px_rgba(254,215,0,0.18)] hover:bg-[#eac600] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                             <WalletCards size={17} /> Készpénz átadása
                          </button>
                          <button
                            type="button"
                            onClick={() => void openCashMovement("bank_deposit")}
                            disabled={currentCashBalance <= 0 || shiftLoading || !datedShiftData}
                            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#9be9e5]/34 bg-[#2a8d8b]/18 px-3 text-sm text-[#d7fffd] hover:bg-[#2a8d8b]/28 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Landmark size={17} /> Bankba befizetés
                          </button>
                          <button
                            type="button"
                            onClick={openDayClose}
                            disabled={shiftLoading || !datedShiftData || Boolean(currentDayClosure) || Boolean(currentOutgoingHandover) || Boolean(currentIncomingHandover)}
                            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#b9f5f2]/48 bg-[#2a8d8b] px-3 text-sm text-white hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <LockKeyhole size={17} /> Napi kassza lezárása
                          </button>
                        </div>
                      ) : null}

                      {!summaryIsToday && summaryDate <= todayIso() && !currentDayClosure ? (
                        <div className="mt-3">
                          <button
                            type="button"
                            onClick={openDayClose}
                            disabled={shiftLoading || !datedShiftData || Boolean(currentOutgoingHandover) || Boolean(currentIncomingHandover)}
                            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#b9f5f2]/48 bg-[#2a8d8b] px-4 text-sm text-white shadow-[0_8px_20px_rgba(42,141,139,0.18)] hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <LockKeyhole size={17} />
                            {formatDate(summaryDate)} napi kassza lezárása
                          </button>
                        </div>
                      ) : null}
                    </div>

                    <div className="rounded-[22px] border border-white/12 bg-[#344055] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-[0.13em] text-white/42">Auditnapló</p>
                          <h4 className="mt-1 text-base text-white">Legutóbbi pénzmozgás</h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCashHistoryOpen(true)}
                          className="group inline-flex h-11 items-center gap-2 rounded-xl border border-[#9be9e5]/38 bg-[#2a8d8b]/18 px-3 text-[#d7fffd] shadow-[0_8px_20px_rgba(42,141,139,0.12)] transition hover:border-[#b9f5f2]/65 hover:bg-[#2a8d8b] hover:text-white active:scale-[0.97]"
                          title="Pénzmozgások előzményeinek megnyitása"
                          aria-label="Pénzmozgások előzményeinek megnyitása"
                        >
                          <History size={18} className="transition group-hover:-rotate-12" />
                          <span className="hidden text-[10px] uppercase tracking-[0.08em] sm:inline">Előzmények</span>
                        </button>
                      </div>

                      {latestCashMovement ? (
                        <button
                          type="button"
                          onClick={() => setCashHistoryOpen(true)}
                          className={`mt-3 w-full rounded-2xl border px-3.5 py-3 text-left transition hover:-translate-y-0.5 hover:shadow-[0_10px_26px_rgba(0,0,0,0.18)] active:translate-y-0 ${
                            latestCashMovement.status === "pending"
                              ? "border-orange-200/28 bg-orange-500/10 hover:border-orange-100/45"
                              : latestCashMovement.status === "confirmed"
                                ? "border-emerald-200/20 bg-emerald-500/[0.08] hover:border-emerald-100/36"
                                : "border-white/11 bg-[#293548] hover:border-[#9be9e5]/30"
                          }`}
                          title="Kattints a teljes pénzmozgási előzményhez"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-sm text-white">{latestCashMovement.type === "manager_handover" ? "Készpénz átadása" : "Bankbefizetés"}</p>
                                <span className="rounded-full border border-white/12 bg-black/10 px-2 py-0.5 text-[9px] text-white/55">legutóbbi</span>
                              </div>
                              <p className="mt-1.5 text-[11px] tabular-nums text-[#d7fffd]">
                                {formatExactDateTime(latestCashMovement.requestedAt)}
                              </p>
                              <p className="mt-1 truncate text-[10px] text-white/42">
                                {latestCashMovement.requestedBy}{latestCashMovement.reference ? ` • ${latestCashMovement.reference}` : ""}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-lg tabular-nums text-white">{formatMoney(latestCashMovement.amount)}</p>
                              <p className={`mt-1 text-[9px] ${
                                latestCashMovement.status === "confirmed"
                                  ? "text-emerald-100"
                                  : latestCashMovement.status === "pending"
                                    ? "text-orange-100"
                                    : "text-white/45"
                              }`}>
                                {latestCashMovement.status === "confirmed"
                                  ? "Átvéve"
                                  : latestCashMovement.status === "pending"
                                    ? "Zárolva • átvételre vár"
                                    : latestCashMovement.status}
                              </p>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-end gap-1.5 border-t border-white/8 pt-2 text-[9px] uppercase tracking-[0.08em] text-[#bdf8f5]/64">
                            Teljes előzmény <ChevronRight size={12} />
                          </div>
                        </button>
                      ) : !cashLoading ? (
                        <button
                          type="button"
                          onClick={() => setCashHistoryOpen(true)}
                          className="mt-3 flex min-h-[92px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/12 px-3 text-xs text-white/40 transition hover:border-[#9be9e5]/30 hover:text-white/60"
                        >
                          <History size={17} /> Még nincs készpénzátadás vagy bankbefizetés
                        </button>
                      ) : (
                        <div className="mt-3 flex min-h-[92px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#293548] text-xs text-white/44">
                          <Loader2 size={16} className="animate-spin" /> Pénzmozgások betöltése…
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <section className="mt-4 overflow-hidden rounded-[26px] border border-[#9be9e5]/28 bg-[#2d394b] shadow-[0_16px_38px_rgba(15,23,42,0.20)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#23464e] to-[#2a6266] px-4 py-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#9be9e5]/32 bg-[#2a8d8b]/24 text-[#d7fffd]"><ArrowRightLeft size={21} /></span>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-white/50">Üzleti nap • több váltás</p>
                      <h3 className="mt-1 text-lg text-white">Műszakok és kasszaátadás</h3>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-white/14 bg-black/10 px-3 py-1.5 text-[11px] text-white/58">
                      {datedShiftData?.handovers.filter((item) => item.status === "accepted").length || 0} lezárt átadás
                    </span>
                    {summaryIsToday && !currentOutgoingHandover && !currentIncomingHandover ? (
                      <button
                        type="button"
                        onClick={openShiftHandover}
                        disabled={shiftLoading || selectableShiftEmployees.length === 0 || handoverPreview?.canCreate === false}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#b9f5f2]/52 bg-[#2a8d8b] px-4 text-sm text-white shadow-[0_8px_20px_rgba(42,141,139,0.22)] hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <ArrowRightLeft size={17} /> Műszak átadása
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="p-4">
                  {handoverNotice ? (
                    <div className="mb-3 flex items-start gap-3 rounded-2xl border border-[#9be9e5]/35 bg-[#2a8d8b]/16 px-4 py-3 text-sm text-[#e6fffd]">
                      <CheckCircle2 className="mt-0.5 shrink-0" size={18} />
                      <span>{handoverNotice}</span>
                    </div>
                  ) : null}

                  {currentOutgoingHandover ? (
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/32 bg-amber-400/10 px-4 py-3">
                      <div className="flex items-start gap-3">
                        <Clock3 className="mt-0.5 shrink-0 text-amber-100" size={19} />
                        <div>
                          <p className="text-sm text-amber-50">Átadás vár {currentOutgoingHandover.toActor} átvételére</p>
                          <p className="mt-1 text-xs text-white/52">A pillanatkép {formatTime(currentOutgoingHandover.cutoffAt)}-kor lezárult. Addig új eladás nem rögzíthető a saját neveden.</p>
                          <p className="mt-1 text-[10px] text-amber-50/72">Átadandó kassza: {formatMoney(currentOutgoingHandover.expectedCash)} • Bruttó: {formatMoney(currentOutgoingHandover.snapshot?.shift?.salesBeforeDiscount || 0)} • Kedvezmény: {formatMoney(currentOutgoingHandover.snapshot?.shift?.discountTotal || 0)}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void cancelShiftHandover(currentOutgoingHandover)}
                        disabled={handoverCancelBusyId === currentOutgoingHandover.id}
                        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-amber-100/30 bg-amber-300/12 px-3 text-xs text-amber-50 hover:bg-amber-300/18 disabled:opacity-50"
                      >
                        {handoverCancelBusyId === currentOutgoingHandover.id ? <Loader2 className="animate-spin" size={15} /> : <RotateCcw size={15} />}
                        Átadás visszavonása
                      </button>
                    </div>
                  ) : null}

                  {currentIncomingHandover ? (
                    <div className="mb-3 flex items-start gap-3 rounded-2xl border border-[#9be9e5]/42 bg-[#2a8d8b]/18 px-4 py-3">
                      <UserCheck className="mt-0.5 shrink-0 text-[#cffffd]" size={19} />
                      <div>
                        <p className="text-sm text-white">{currentIncomingHandover.fromActor} műszakátadása rád vár.</p>
                        <p className="mt-1 text-xs text-white/55">A kassza átvételét a belépéskor megjelenő átadási ablakban kell jóváhagyni.</p>
                        <p className="mt-1 text-[10px] text-[#d7fffd]/78">Ezzel a kasszával kezdesz: {formatMoney(currentIncomingHandover.expectedCash)} • Előző műszak bruttó: {formatMoney(currentIncomingHandover.snapshot?.shift?.salesBeforeDiscount || 0)} • Kedvezmény: {formatMoney(currentIncomingHandover.snapshot?.shift?.discountTotal || 0)}</p>
                      </div>
                    </div>
                  ) : null}

                  {summaryIsToday &&
                  handoverPreview?.canCreate === false &&
                  !currentOutgoingHandover &&
                  !currentIncomingHandover &&
                  handoverPreview.reason &&
                  !currentDayClosure &&
                  !String(handoverPreview.reason).toLocaleLowerCase("hu-HU").includes("lezár") ? (
                    <div className="mb-3 flex items-center gap-3 rounded-xl border border-amber-200/28 bg-amber-400/8 px-3 py-2.5 text-amber-50">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-100/20 bg-amber-300/10 text-amber-100">
                        <TriangleAlert size={17} />
                      </span>
                      <p className="text-[12px] leading-relaxed text-amber-50/88">{handoverPreview.reason}</p>
                    </div>
                  ) : null}

                  <div className="grid gap-3 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                    <div className="min-w-0 rounded-[22px] border border-[#9be9e5]/24 bg-[#263345] p-4">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.13em] text-[#bdf8f5]/70">Teljes üzleti nap</p>
                        <p className="mt-1 text-sm text-white/75">Minden dolgozó együtt • {formatDate(summaryDate)}</p>
                      </div>
                      <div className="mt-4 grid grid-cols-2 items-start gap-3 sm:gap-4" aria-label="Teljes üzleti nap bruttó és napi bevétele">
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-[0.10em] text-[#bdf8f5]/80">Bruttó</p>
                          <p className="mt-1 break-words text-xl tracking-tight tabular-nums text-[#d7fffd] sm:text-3xl">{formatMoney(datedShiftData?.totals.salesBeforeDiscount || 0)}</p>
                        </div>
                        <div className="min-w-0 border-l border-white/15 pl-3 text-right sm:pl-4">
                          <p className="text-[10px] uppercase tracking-[0.10em] text-[#bdf8f5]/80">Napi bevétel</p>
                          <p className="mt-1 break-words text-xl tracking-tight tabular-nums text-[#d7fffd] sm:text-3xl">{formatMoney(shiftCollectedTotal(datedShiftData?.totals))}</p>
                        </div>
                      </div>
                      {(numberValue(datedShiftData?.totals.voucherIssuedTotal)>0.005 || numberValue(datedShiftData?.totals.voucherRedeemedTotal)>0.005) ? (
                        <p className="mt-2 text-[10px] text-[#bdf8f5]/70">Utalvány eladva: {formatMoney(datedShiftData?.totals.voucherIssuedTotal)} · Beváltva: {formatMoney(datedShiftData?.totals.voucherRedeemedTotal)}</p>
                      ) : null}
                      <div className="mt-3 grid grid-cols-2 gap-2 text-left" aria-label="Napi bevétel részletes bontása">
                        <div className="min-w-0 rounded-xl border border-[#9be9e5]/30 bg-[#2a8d8b]/15 px-2.5 py-2">
                          <p className="text-[10px] leading-4 text-[#cffffd]/78">Új eladásokból befolyt</p>
                          <p className="mt-1 break-words text-[15px] tabular-nums text-white">{formatMoney(fullDayRevenueSplit.newSales)}</p>
                        </div>
                        <div className="min-w-0 rounded-xl border border-white/14 bg-white/[0.045] px-2.5 py-2">
                          <p className="text-[10px] leading-4 text-white/65">Tartozások befizetése</p>
                          <p className="mt-1 break-words text-[15px] tabular-nums text-white">{formatMoney(fullDayRevenueSplit.debtPayments)}</p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-1.5 border-t border-white/12 pt-2 text-[12px] leading-5 tabular-nums">
                        <span className="text-amber-100/90">Kedvezmény: <span className="font-medium text-amber-100">{formatMoney(datedShiftData?.totals.discountTotal || 0)}</span></span>
                        <span className="text-[#d7fffd]">Nyitó kassza: <span className="font-medium">{datedShiftData?.totals.openingCash == null ? "–" : formatMoney(datedShiftData.totals.openingCash)}</span></span>
                      </div>

                      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                        {PAYMENT_META.map((metaItem) => {
                          const Icon = metaItem.icon;
                          if (metaItem.method === "discount") {
                            // Teljes uzleti nap: minden dolgozo osszes kedvezmenye,
                            // nem a bejelentkezett elado sajat napi kedvezmenye.
                            return (
                              <div key={metaItem.method} className="rounded-2xl border border-amber-200/20 bg-amber-400/10 p-3">
                                <div className="flex items-center gap-2 text-[11px] text-amber-100/72"><Icon size={15} />Kedvezmény</div>
                                <p className="mt-2 text-lg text-amber-50">{formatMoney(datedShiftData?.totals.discountTotal)}</p>
                              </div>
                            );
                          }
                          const payment = shiftPayment(datedShiftData?.totals, metaItem.method);
                          return (
                            <div key={metaItem.method} className="rounded-2xl border border-white/10 bg-[#303c4f] p-3">
                              <div className="flex items-center gap-2 text-[11px] text-white/52"><Icon size={15} className="text-[#8ee6e2]" />{metaItem.label}</div>
                              <p className="mt-2 text-lg text-white">{formatMoney(payment.amount)}</p>
                              {payment.customerPaymentAmount > 0 ? <p className="mt-1 text-[9px] text-white/38">ebből tartozás befizetés: {formatMoney(payment.customerPaymentAmount)}</p> : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="min-w-0 rounded-[22px] border border-white/12 bg-[#344055] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-[0.13em] text-white/42">Saját napi eredmény</p>
                          <p className="mt-1 text-base text-white">{actor}</p>
                        </div>
                        <UserRound size={22} className="text-[#8ee6e2]" />
                      </div>
                      <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,0.6fr)_minmax(0,0.55fr)_minmax(0,1.4fr)]" aria-label="Saját napi eredmény fő mutatói">
                        <div className="col-span-2 min-w-0 rounded-xl border border-[#9be9e5]/30 bg-[#2a8d8b]/18 px-2 py-2.5 sm:col-span-1">
                          <p className="text-[10px] leading-4 text-[#cffffd]/85">Bruttó</p>
                          <p className="mt-1 break-words text-[13px] leading-5 tabular-nums text-[#d7fffd]">{formatMoney(currentEmployeeDay?.salesBeforeDiscount)}</p>
                        </div>
                        <div className="col-span-2 min-w-0 rounded-xl border border-white/10 bg-black/10 px-2 py-2.5 sm:col-span-1">
                          <p className="text-[10px] leading-4 text-white/70">Napi bevétel</p>
                          <p className="mt-1 break-words text-[13px] leading-5 tabular-nums text-white">{formatMoney(shiftCollectedTotal(currentEmployeeDay))}</p>
                        </div>
                        <div className="min-w-0 rounded-xl border border-white/10 bg-black/10 px-1 py-2.5 text-center">
                          <p className="text-[10px] leading-4 text-white/70">Eladás</p>
                          <p className="mt-1 break-words text-base leading-5 tabular-nums text-white">{currentEmployeeDay?.transactions || 0}</p>
                        </div>
                        <div className="min-w-0 rounded-xl border border-white/10 bg-black/10 px-1 py-2.5 text-center">
                          <p className="text-[10px] leading-4 text-white/70">Darab</p>
                          <p className="mt-1 break-words text-base leading-5 tabular-nums text-white">{currentEmployeeDay?.itemsSold || 0}</p>
                        </div>
                        <div className="col-span-2 min-w-0 rounded-xl border border-[#7bd7d4]/18 bg-[#2a8d8b]/10 px-2 py-2.5 sm:col-span-1">
                          <p className="text-[10px] leading-4 text-[#cffffd]/75">Kezdő kassza</p>
                          <p className="mt-1 break-words text-[13px] leading-5 tabular-nums text-[#d7fffd]">{currentEmployeeDay?.openingCash == null ? "–" : formatMoney(currentEmployeeDay.openingCash)}</p>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2" aria-label="Saját napi bevétel bontása">
                        <div className="rounded-xl border border-[#9be9e5]/24 bg-[#2a8d8b]/12 px-3 py-2">
                          <p className="text-[10px] leading-4 text-[#cffffd]/72">Új eladásokból befolyt</p>
                          <p className="mt-1 text-sm tabular-nums text-white">{formatMoney(ownDayRevenueSplit.newSales)}</p>
                        </div>
                        <div className="rounded-xl border border-white/12 bg-black/10 px-3 py-2">
                          <p className="text-[10px] leading-4 text-white/54">Tartozások befizetése</p>
                          <p className="mt-1 text-sm tabular-nums text-white">{formatMoney(ownDayRevenueSplit.debtPayments)}</p>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div className="rounded-xl border border-white/10 bg-black/10 px-3 py-2"><p className="text-[9px] text-white/38">Készpénz</p><p className="mt-1 text-sm">{formatMoney(shiftPayment(currentEmployeeDay, "cash").amount)}</p></div>
                        <div className="rounded-xl border border-white/10 bg-black/10 px-3 py-2"><p className="text-[9px] text-white/38">Bankkártya</p><p className="mt-1 text-sm">{formatMoney(shiftPayment(currentEmployeeDay, "card").amount)}</p></div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 space-y-3">
                    <div className="rounded-[20px] border border-white/12 bg-[#344055] p-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[9px] uppercase tracking-[0.13em] text-white/42">Dolgozónként külön</p>
                          <h4 className="mt-1 text-lg text-white">Napi árulás</h4>
                        </div>
                        <UsersRound size={22} className="text-[#8ee6e2]" />
                      </div>
                      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-2.5">
                        {(datedShiftData?.employees || []).map((employee) => {
                          const active = employeeKey(employee.name) === employeeKey(actor);
                          const employeeRevenueSplit = shiftRevenueBreakdown(employee);
                          return (
                            <button type="button" onClick={() => void openEmployeeSales(employee)} key={employee.name} className={`rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#9be9e5]/48 hover:shadow-[0_10px_24px_rgba(0,0,0,0.18)] active:translate-y-0 ${active ? "border-[#9be9e5]/42 bg-[#2a8d8b]/16" : "border-white/10 bg-[#293548]"}`} title={`${employee.name} napi termékeinek megnyitása`}>
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="truncate text-base text-white">{employee.name}</p>
                                  <p className="mt-1 text-[11px] text-white/48">{employee.transactions} eladás • {employee.itemsSold} db</p>
                                </div>
                                {active ? <span className="rounded-full border border-[#9be9e5]/32 bg-[#2a8d8b] px-2.5 py-1 text-[10px] text-white">Te</span> : null}
                              </div>
                              <p className="mt-3 text-2xl tracking-tight text-[#d7fffd]">{formatMoney(employee.salesBeforeDiscount)}</p>
                              <p className="mt-1 text-[9px] uppercase tracking-[0.08em] text-white/32">Bruttó</p>
                              <div className="mt-2 grid grid-cols-2 gap-1.5" aria-label={`${employee.name} napi bevételének bontása`}>
                                <div className="rounded-lg border border-[#9be9e5]/20 bg-[#2a8d8b]/12 px-2 py-2">
                                  <p className="text-[10px] leading-4 text-[#cffffd]/74">Új eladásokból befolyt</p>
                                  <p className="mt-1 text-[12px] tabular-nums text-white">{formatMoney(employeeRevenueSplit.newSales)}</p>
                                </div>
                                <div className="rounded-lg border border-white/10 bg-black/10 px-2 py-2">
                                  <p className="text-[10px] leading-4 text-white/54">Tartozások befizetése</p>
                                  <p className="mt-1 text-[12px] tabular-nums text-white">{formatMoney(employeeRevenueSplit.debtPayments)}</p>
                                </div>
                              </div>
                              <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
                                <div className="rounded-xl border border-white/10 bg-black/10 px-2.5 py-2"><p className="text-white/40">Napi bevétel</p><p className="mt-1 text-[12px] text-white">{formatMoney(shiftCollectedTotal(employee))}</p></div>
                                <div className="rounded-xl border border-white/10 bg-black/10 px-2.5 py-2"><p className="text-white/40">Kedvezmény</p><p className="mt-1 text-[12px] text-amber-100">{formatMoney(employee.discountTotal)}</p></div>
                                <div className="rounded-xl border border-[#7bd7d4]/18 bg-[#2a8d8b]/10 px-2.5 py-2"><p className="text-[#cffffd]/46">Kezdő kassza</p><p className="mt-1 text-[12px] text-[#d7fffd]">{employee.openingCash == null ? "–" : formatMoney(employee.openingCash)}</p></div>
                              </div>
                              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                                <div className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">
                                  <p className="text-white/40">Készpénz</p>
                                  <p className="mt-1 text-sm text-white">{formatMoney(shiftPayment(employee, "cash").amount)}</p>
                                </div>
                                <div className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">
                                  <p className="text-white/40">Bankkártya</p>
                                  <p className="mt-1 text-sm text-white">{formatMoney(shiftPayment(employee, "card").amount)}</p>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                        {!shiftLoading && !(datedShiftData?.employees || []).length ? <div className="col-span-full rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center text-sm text-white/40">Ezen a napon még nincs dolgozóhoz kötött forgalom.</div> : null}
                      </div>
                    </div>

                    <div className="rounded-[20px] border border-white/12 bg-[#344055] p-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[9px] uppercase tracking-[0.13em] text-white/42">Visszanézhető napló</p>
                          <h4 className="mt-1 text-lg text-white">Műszakátadások</h4>
                        </div>
                        <span className="rounded-full border border-white/12 bg-black/10 px-3 py-1.5 text-[11px] text-white/58">{datedShiftData?.handovers.length || 0} átadás</span>
                      </div>
                      <div className="mt-3 space-y-2.5">
                        {(datedShiftData?.handovers || []).map((item, index) => {
                          const accepted = item.status === "accepted";
                          const pending = item.status === "pending";
                          return (
                            <div key={item.id} className={`rounded-2xl border p-3.5 ${pending ? "border-amber-200/30 bg-amber-400/8" : accepted ? "border-[#9be9e5]/28 bg-[#2a8d8b]/10" : "border-white/10 bg-[#293548]"}`}>
                              <div className="flex items-center justify-between gap-4">
                                <div className="min-w-0">
                                  <p className="truncate text-base text-white">{index + 1}. {item.fromActor} <ArrowRight className="mx-1.5 inline" size={15} /> {item.toActor}</p>
                                  <p className="mt-1 text-[11px] text-white/46">{formatTime(item.shiftStartAt)} → {formatTime(item.cutoffAt)}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  {employeeKey(item.fromActor) === employeeKey(actor) ? (
                                    <button
                                      type="button"
                                      onClick={() => openSellerPdfChoice(item.id)}
                                      title="Csak az átadott saját műszak auditja PDF-ben"
                                      aria-label="Műszak PDF export"
                                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#B5EDE9]/50 bg-[#2a8d8b] px-2.5 text-xs text-white hover:bg-[#319c99]"
                                    >
                                      <img src={AIF_PDF_ICON} alt="" className="h-5 w-5 object-contain" />PDF
                                    </button>
                                  ) : null}
                                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] ${pending ? "border-amber-200/30 bg-amber-300/12 text-amber-50" : accepted ? "border-[#9be9e5]/30 bg-[#2a8d8b] text-white" : "border-white/12 bg-black/10 text-white/50"}`}>{shiftStatusLabel(item.status)}</span>
                                </div>
                              </div>
                              <div className="mt-3 grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
                                {[
                                  ["Nyitó kassza", item.snapshot?.openingCash == null ? "–" : formatMoney(item.snapshot.openingCash)],
                                  ["Bruttó érték", formatMoney(item.snapshot?.shift?.salesBeforeDiscount || 0)],
                                  ["Kedvezmény", formatMoney(item.snapshot?.shift?.discountTotal || 0)],
                                  ["Műszak befolyt", formatMoney(shiftCollectedTotal(item.snapshot?.shift))],
                                  ["Műszak KP", formatMoney(shiftPayment(item.snapshot?.shift, "cash").amount)],
                                  ["Műszak kártya", formatMoney(shiftPayment(item.snapshot?.shift, "card").amount)],
                                  ["Átadandó KP", formatMoney(item.expectedCash)],
                                  ["Megszámolva", item.countedCash == null ? "–" : formatMoney(item.countedCash)],
                                  ["Eltérés", item.cashDifference == null ? "–" : formatMoney(item.cashDifference)],
                                ].map(([label, value], metricIndex) => (
                                  <div key={`${item.id}-${metricIndex}`} className="rounded-xl border border-white/9 bg-black/10 px-3 py-2.5">
                                    <p className="text-[9px] uppercase tracking-[0.06em] text-white/38">{label}</p>
                                    <p className={`mt-1.5 text-sm ${label === "Eltérés" && numberValue(item.cashDifference) !== 0 ? "text-red-100" : label === "Eltérés" ? "text-[#bdf8f5]" : "text-white"}`}>{value}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                        {!shiftLoading && !(datedShiftData?.handovers || []).length ? <div className="rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center text-sm text-white/40">Ezen a napon még nem volt műszakátadás.</div> : null}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {!summaryLoading || datedSummaryData ? <AllInSettlementAttribution locationCode={locationCode} from={summaryDate} to={summaryDate} employee={actor} refreshKey={datedSummaryData?.generatedAt} /> : null}

              <div className={`mt-3 grid grid-cols-1 gap-2.5 ${salesPanelOpen ? "xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.48fr)]" : "xl:grid-cols-[minmax(0,1fr)_52px]"}`}>
                <section className="min-w-0 rounded-[22px] bg-[#344055]/72 p-3 shadow-[0_10px_30px_rgba(15,23,42,0.16)]">
                  <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/8 px-1 pb-2.5">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-[#9be9e5]/62">Napi tételek</p>
                      <h3 className="mt-1 text-base text-white sm:text-[19px]">
                        {outstandingOnly ? "Hiteles elvitelek / kintlévőség" : "Eladások, visszáruk, cserék és befizetések"}
                      </h3>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] text-white/42">{visibleDailyProductLines.length} eseménysor</span>
                      {daySummary.unpaidSales > 0 ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E21C2A] px-2.5 py-1 text-[10px] text-white shadow-[0_4px_12px_rgba(226,28,42,0.18)]">
                          <TriangleAlert size={11} /> {daySummary.unpaidSales} {historyAvailable ? "nap végi tartozás" : "nyitott fizetés"}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {paymentFixNotice ? (
                    <div role="status" className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-[#9be9e5]/36 bg-[#2a8d8b]/18 px-3 py-2 text-[12px] text-[#e6fffd]">
                      <span className="flex items-center gap-2"><CheckCircle2 size={16} className="shrink-0" />{paymentFixNotice}</span>
                      <button type="button" onClick={() => setPaymentFixNotice("")} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-white/10" aria-label="Üzenet bezárása"><X size={14} /></button>
                    </div>
                  ) : null}
                  {outstandingOnly && historyAvailable ? (
                    <p className="px-1 pt-2 text-[11px] leading-5 text-white/55">
                      {formatDate(summaryDate)} nap végi állapota, kizárólag az ezen a napon kiadott tételekről. A későbbi rendezés külön jelzést kap.
                    </p>
                  ) : null}
                  {!historyComplete ? (
                    <div role="alert" className="mt-2 rounded-xl border border-amber-200/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
                      Egyes régi tételek történeti naplója hiányos; a történeti kintlévőség ellenőrzendő.
                      <details className="mt-1"><summary className="cursor-pointer">Érintett bizonylatok</summary>
                        {(datedSummaryData?.history?.warnings || []).map((warning) => <p key={warning}>{warning}</p>)}
                      </details>
                    </div>
                  ) : null}
                  <div className="mt-2 overflow-hidden rounded-2xl bg-[#293548] divide-y divide-white/[0.14]">
                    {visibleDailyProductLines.map((item) => {
                      const rowNumber = item.exchangeReturnOnly ? undefined : nextLineNumber--;
                      if (item.recordType === "exchange") {
                        const key = `${locationCode}:${summaryDate}:${actor}:${item.saleId}:${item.lineId || item.key}`;
                        return <DailyExchangeRow key={key} item={item} locationCode={locationCode} rowNumber={rowNumber}
                          expanded={expandedExchangeKey === key}
                          onToggle={() => setExpandedExchangeKey(current => current === key ? null : key)} />;
                      }
                      const settlement = String(item.recordType || "") === "payment_settlement";
                      const paymentStatus = String(item.paymentStatus || "").toLowerCase();
                      const unpaid = !settlement && (
                        numberValue(item.balanceDue) > 0.005 ||
                        ["unpaid", "partial", "credit"].includes(paymentStatus)
                      );
                      const lineNoteThread = !settlement ? saleLineNoteThreads[String(item.lineId || "")] || null : null;
                      const hasProductNote = Boolean(lineNoteThread?.saleNote || lineNoteThread?.notes?.length);

                      const linkedSale = settlement
                        ? null
                        : (datedSummaryData?.sales || []).find(
                            (sale) =>
                              String(sale.id || "") === String(item.saleId || "") &&
                              String(sale.recordType || "sale") === String(item.recordType || "sale"),
                          );
                      const paymentLabel = String(
                        item.paymentLabel ||
                        linkedSale?.paymentLabel ||
                        (unpaid ? "Utólag fizet" : "Nincs adat"),
                      );
                      const paymentKey = paymentLabel.toLocaleLowerCase("hu-HU").trim();
                      const split = item.cashCardPayment || linkedSale?.cashCardPayment;
                      const canFixThisPayment = Boolean(
                        !split && item.saleId && !settlement && !unpaid && !summaryLoading && !shiftLoading &&
                        item.recordType === "sale" && item.saleType === "sale" &&
                        !item.transferredFrom && !item.moneyTransferredFrom &&
                        (paymentKey === "készpénz" || paymentKey === "bankkártya")
                      );
                      const normalPriceTotal = numberValue(item.listTotal) > 0.005
                        ? numberValue(item.listTotal)
                        : Math.max(
                            numberValue(item.netTotal || item.revenue) + numberValue(item.discountTotal),
                            numberValue(item.revenue),
                          );
                      const netPriceTotal = numberValue(item.netTotal) > 0.005 || normalPriceTotal <= 0.005
                        ? numberValue(item.netTotal)
                        : Math.max(0, normalPriceTotal - numberValue(item.discountTotal));
                      const discountValue = Math.max(0, numberValue(item.discountTotal));
                      const discountPercent = numberValue(item.discountPercent) > 0.005
                        ? numberValue(item.discountPercent)
                        : normalPriceTotal > 0.005 && discountValue > 0.005
                          ? (discountValue / normalPriceTotal) * 100
                          : 0;
                      const PaymentIcon = paymentKey.includes("készpénz")
                        ? Banknote
                        : paymentKey.includes("bankkártya") || paymentKey.includes("kártya")
                          ? CreditCard
                          : paymentKey.includes("átutalás")
                            ? Landmark
                            : WalletCards;

                      return (
                        <div
                          key={`${item.recordType || "sale"}-${item.lineId || item.key}-${item.saleId || ""}`}
                          className={`group relative grid min-h-[108px] grid-cols-[28px_78px_minmax(0,1fr)] items-center gap-2 border-t border-white/[0.10] px-3 sm:gap-3.5 sm:px-4 md:grid-cols-[28px_78px_minmax(0,1fr)_260px] py-3.5 first:border-t-0 transition ${
                            settlement
                              ? "bg-[#334b5c] shadow-[inset_4px_0_0_#4fb8b2] hover:bg-[#39576a]"
                              : unpaid
                                ? "bg-[#2c3546] hover:bg-[#303a4b]"
                                : "bg-[#293548] hover:bg-[#2d3b4f]"
                          }`}
                        >
                          {unpaid ? (
                            <span className="absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-[#E21C2A]" aria-hidden="true" />
                          ) : null}

                          <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/[0.06] text-[12px] tabular-nums text-white/52"
                            title={`Sor ${rowNumber} / ${numberedLineCount}`}
                            aria-label={`Sor ${rowNumber} / ${numberedLineCount}`}
                          >
                            {rowNumber}
                          </div>

                          <ProductImage src={item.imageUrl} title={item.title} compact />

                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <p className="truncate text-[16px] leading-5 text-white" title={item.title}>
                                {item.title}
                              </p>
                              {settlement ? (
                                <span className="shrink-0 rounded-md border border-[#b9f5f2]/52 bg-[#2a8d8b] px-2.5 py-1 text-[10px] text-white shadow-[0_3px_10px_rgba(42,141,139,0.22)]">
                                  {item.settlementPartial ? "Tartozás részfizetése" : localDateKey(item.originalSoldAt) === summaryDate ? "Hiteles vásárlás rendezve" : "Korábbi vásárlás rendezve"}
                                </span>
                              ) : null}
                            </div>

                            <p
                              className="mt-1 truncate text-[12px] text-white/58"
                              title={[item.brandName, item.subcategoryName, item.colorName, item.size].filter(Boolean).join(" • ")}
                            >
                              {[item.brandName, item.subcategoryName, item.colorName, item.size].filter(Boolean).join(" • ") || "Nincs további termékadat"}
                            </p>
                            {!settlement && isDailyCreditRecord(item) && item.historyDate ? (
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px]">
                                <span className="text-rose-100/80">Hiteles elvitel · {item.historyComplete === false ? "történeti állapot ellenőrzendő" : numberValue(item.balanceDue) > 0.005 ? "a bizonylaton a nap végén még volt tartozás" : "aznap rendezve"}</span>
                                {numberValue(item.returnedLaterQty) > 0 ? (
                                  <span className="text-amber-100/80">Később visszahozva: {item.returnedLaterQty} db · {formatExactDateTime(item.returnedLaterAt)}</span>
                                ) : item.paidLaterAt ? (
                                  <span className="text-[#bdf8f5]/85">Későbbi befizetés: {formatExactDateTime(item.paidLaterAt)}</span>
                                ) : null}
                                {item.currentBalanceDue != null ? <span className="text-white/50">Bizonylat most: {numberValue(item.currentBalanceDue) > 0.005 ? `${formatMoney(item.currentBalanceDue)} tartozás` : "rendezve"}</span> : null}
                              </div>
                            ) : null}
                            {item.transferredFrom ? (
                              <p className="mt-1 text-[10px] text-[#bdf8f5]">Eladói átvezetés: {item.transferredFrom} → {actor}</p>
                            ) : null}
                            {item.moneyTransferredFrom ? (
                              <p className="mt-1 text-[10px] text-[#bdf8f5]" title="Csak az eladók pénzügyi elszámolása változott; a termék és az eredeti fizetés változatlan.">
                                <span className="text-white/65">Pénz átvezetve:</span> {item.moneyTransferredFrom} → {item.moneyTransferredTo}
                                {item.moneyTransferDecidedAt ? ` · ${formatExactDateTime(item.moneyTransferDecidedAt)}` : ""}
                              </p>
                            ) : null}
                            {settlement ? <SettlementActors originalActor={item.settlementOriginalActor}
                              receiptActor={item.settlementReceiptActor} reportActor={datedSummaryData?.employee}
                              originalSoldAt={item.originalSoldAt} paidAt={item.soldAt} approximate={item.settlementApproximate} /> : null}

                            {/* Eladói műveletek fix oszlopa: a változó hosszúságú kliensadatok nem mozdíthatják el a gombokat. */}
                            <div className="mt-2.5 grid min-w-0 grid-cols-1 items-center gap-x-3 gap-y-2 border-t border-white/[0.08] pt-2.5 lg:grid-cols-[minmax(0,1fr)_210px]">
                              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                                {item.customerName ? (
                                  item.customerId ? (
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        if (item.customerId) void openCustomerQuickView(item.customerId, item.customerName || "");
                                      }}
                                      className="group/customer inline-flex max-w-[430px] items-center gap-1.5 text-[12px] text-[#d7fffd] transition hover:text-white"
                                      title="Kliens adatlap megnyitása"
                                    >
                                      <UserRound size={13} className="shrink-0 text-[#8ee6e2]" />
                                      <span className="truncate">{item.customerName}</span>
                                      <ChevronRight size={12} className="shrink-0 text-white/32 transition group-hover/customer:translate-x-0.5 group-hover/customer:text-white/65" />
                                    </button>
                                  ) : (
                                    <span
                                      className="inline-flex max-w-[430px] items-center gap-1.5 text-[12px] text-white/62"
                                      title={item.customerName}
                                    >
                                      <UserRound size={13} className="shrink-0 text-[#8ee6e2]/72" />
                                      <span className="truncate">{item.customerName}</span>
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[11px] text-white/28">Nincs klienshez csatolva</span>
                                )}

                                <span className="h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

                                {canFixThisPayment ? (
                                  <button
                                    type="button"
                                    onClick={() => void openPaymentFix(item)}
                                    className="group/payment inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#9be9e5]/22 bg-[#2a8d8b]/[0.08] px-2 text-[11px] text-[#d7fffd] transition hover:border-[#9be9e5]/65 hover:bg-[#2a8d8b]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9be9e5]/60"
                                    title="Fizetési mód javítása: készpénz ↔ bankkártya"
                                    aria-label={`${item.title}: ${paymentLabel} fizetési mód javítása`}
                                  >
                                    <PaymentIcon size={14} className={paymentKey === "készpénz" ? "text-[#8ee6e2]" : "text-[#a9c8ff]"} />
                                    <span>{paymentLabel}</span>
                                    <ArrowRightLeft size={12} className="text-[#9be9e5]/65 group-hover/payment:text-[#d7fffd]" />
                                  </button>
                                ) : (
                                  <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px] text-white/66" title={split ? `Bizonylat fizetése: KP ${formatMoney(split.cash)} + kártya ${formatMoney(split.card)}` : `Fizetés: ${paymentLabel}`}>
                                    {split ? <><Banknote size={14} className="text-[#8ee6e2]"/><CreditCard size={14} className="text-[#a9c8ff]"/><span>Készpénz + Kártya</span></> : <>
                                    <PaymentIcon size={14} className={paymentKey.includes("készpénz") ? "text-[#8ee6e2]" : paymentKey.includes("kártya") ? "text-[#a9c8ff]" : paymentKey.includes("átutalás") ? "text-[#c7b5ff]" : "text-white/52"} />
                                    <span>{paymentLabel}</span></>}
                                  </span>
                                )}

                                {item.soldAt ? (
                                  <>
                                    <span className="h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />
                                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] tabular-nums text-white/42">
                                      <Clock3 size={13} className="text-white/32" />
                                      {settlement ? "Fizetve " : ""}{formatTime(item.soldAt)}
                                    </span>
                                  </>
                                ) : null}

                                {unpaid ? (
                                  <>
                                    <span className="h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />
                                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E21C2A] px-2.5 py-1 text-[11px] text-white shadow-[0_3px_10px_rgba(226,28,42,0.16)]">
                                      <TriangleAlert size={12} />
                                      {paymentStatus === "partial" ? "Részben fizetve" : "Nincs kifizetve"}
                                    </span>
                                  </>
                                ) : null}
                              </div>
                              <div className="flex min-w-0 items-center justify-start gap-2.5 lg:pl-1">
                                {!settlement && String(item.recordType || "sale") === "sale" && item.lineId ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openSaleLineNote(item)}
                                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition active:scale-[0.95] ${
                                        hasProductNote
                                          ? "border-[#8ce7e2]/48 bg-[#2a8d8b] text-white shadow-[0_5px_14px_rgba(42,141,139,0.22)] hover:bg-[#319c99]"
                                          : "border-[#8ce7e2]/28 bg-[#2a8d8b]/10 text-[#bff8f5] hover:border-[#8ce7e2]/52 hover:bg-[#2a8d8b]/22"
                                      }`}
                                      title={hasProductNote ? "Termékmegjegyzések" : "Megjegyzés hozzáadása"}
                                      aria-label={hasProductNote ? "Termékmegjegyzések" : "Megjegyzés hozzáadása"}
                                    >
                                      {hasProductNote ? <Mail size={14} strokeWidth={2.1} /> : <Plus size={15} strokeWidth={2.4} />}
                                    </button>
                                  </>
                                ) : null}

                                {/* Saját kifizetett terméksor korábbi napon is átadható, két eladói jóváhagyással. */}
                                {summaryDate <= todayIso() && !unpaid && !settlement && item.dailyCategory === "sale" &&
                                  item.recordType === "sale" && item.lineId && !item.transferredFrom && !split ? (
                                  <>
                                    <button type="button"
                                      onClick={() => window.dispatchEvent(new CustomEvent("aif:seller-transfer-request-line", { detail: { locationCode, lineId: item.lineId, date: summaryDate } }))}
                                      title="Elszámolás átadása másik eladónak • kétoldali jóváhagyással"
                                      aria-label={`${item.title}: átadás egy másik eladónak`}
                                      className="group inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[11px] border border-[#bafff7]/55 bg-gradient-to-r from-[#267e7d] to-[#108D8B] px-2.5 py-1 text-[11px] font-normal text-white shadow-[0_5px_16px_rgba(16,141,139,0.21)] transition hover:border-[#ddfffc]/75 hover:from-[#2b9593] hover:to-[#179d99] hover:shadow-[0_7px_20px_rgba(16,141,139,0.32)] active:scale-[0.96]">
                                      <SellerHandoffIcon compact /> <span>Átadás</span>
                                    </button>
                                  </>
                                ) : null}

                              </div>
                            </div>
                          </div>

                          <div className="col-span-full flex h-full min-w-0 items-center justify-end md:col-span-1">
                            <div className="w-full max-w-[260px] text-right">
                              <p className="text-[11px] uppercase tracking-[0.08em] text-white/34">
                                {item.qty} db
                              </p>

                              <div className="mt-1.5 space-y-1">
                                <div className="flex items-center justify-between gap-3 text-[10px]">
                                  <span className="uppercase tracking-[0.06em] text-white/40">Rendes eladási ár</span>
                                  <span className="whitespace-nowrap tabular-nums text-[13px] text-white/82">
                                    {formatMoney(normalPriceTotal)}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-3 text-[10px]">
                                  <span className="uppercase tracking-[0.06em] text-amber-100/68">Akció</span>
                                  {discountValue > 0.005 ? (
                                    <span className="whitespace-nowrap tabular-nums text-[12px] text-amber-100">
                                      −{discountPercent.toLocaleString("ro-RO", { maximumFractionDigits: 2 })}% • −{formatMoney(discountValue)}
                                    </span>
                                  ) : (
                                    <span className="whitespace-nowrap text-[11px] text-white/32">Nincs</span>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-3 border-t border-white/[0.10] pt-1.5">
                                  <span className="text-[10px] uppercase tracking-[0.08em] text-[#bdf8f5]/74">Nettó ár</span>
                                  <span className="whitespace-nowrap text-[19px] tracking-tight tabular-nums text-[#d7fffd]">
                                    {formatMoney(netPriceTotal)}
                                  </span>
                                </div>
                              </div>

                              {settlement ? (
                                <div className="mt-2 border-t border-white/[0.08] pt-1.5">
                                  <p className="text-[9px] uppercase tracking-[0.08em] text-[#cfe5ff]/58">Kifizetve ezen a napon</p>
                                  <p className="mt-0.5 whitespace-nowrap text-[13px] tabular-nums text-[#d9ecff]">
                                    {formatMoney(item.settlementAmount ?? item.revenue)}
                                  </p>
                                  <p className="mt-0.5 whitespace-nowrap text-[9px] text-white/32">
                                    Készletmozgás: 0 db
                                  </p>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {!summaryLoading && !visibleDailyProductLines.length ? (
                      <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 text-center text-white/42">
                        <ShoppingBag size={34} />
                        <p className="mt-2 text-sm">
                          {outstandingOnly
                            ? "Ezen a napon nincs megjeleníthető hiteles termék."
                            : "Ezen a napon még nincs megjeleníthető tétel."}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </section>

                <section className={`self-start overflow-hidden border border-white/14 bg-[#374357] ${salesPanelOpen ? "rounded-[18px]" : "rounded-2xl"}`}>
                  <button
                    type="button"
                    onClick={() => setSalesPanelOpen((current) => !current)}
                    className={`w-full transition hover:bg-white/[0.05] ${
                      salesPanelOpen
                        ? "flex items-center justify-between gap-3 px-3 py-3 text-left"
                        : "flex min-h-[78px] flex-col items-center justify-center gap-2 px-1.5 py-2"
                    }`}
                    aria-expanded={salesPanelOpen}
                    title={salesPanelOpen ? "Bizonylatok összecsukása" : "Bizonylatok megnyitása"}
                  >
                    {salesPanelOpen ? (
                      <>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/14 text-[#d7fffd]">
                            <Receipt size={16} />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[9px] uppercase tracking-[0.12em] text-white/42">Bizonylatok</span>
                            <span className="mt-0.5 block truncate text-sm text-white">{visibleDailySales.length} db</span>
                          </span>
                        </span>
                        <ChevronRight size={18} className="shrink-0 text-[#bff8f5]" />
                      </>
                    ) : (
                      <>
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#7bd7d4]/26 bg-[#2a8d8b]/14 text-[#d7fffd]">
                          <Receipt size={17} />
                        </span>
                        <ChevronLeft size={17} className="text-[#bff8f5]" />
                      </>
                    )}
                  </button>

                  {salesPanelOpen ? (
                    <div className="space-y-1.5 border-t border-white/10 p-2.5">
                      {visibleDailySales.map((sale) => (
                        sale.recordType === "exchange" ? (
                          <button key={`exchange-${sale.id}`} type="button" onClick={() => void openSaleDetail(sale)}
                            className="w-full rounded-xl border border-[#8ee6e2]/25 bg-[#293f51] p-3 text-left hover:bg-[#315260]">
                            <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-white">
                              <span className={`flex items-center gap-1.5 font-semibold ${sale.exchangeReturnOnly ? "text-[#FFB568]" : "text-[#bdf8f5]"}`}>
                                <AllInTransactionIcon returnOnly={!!sale.exchangeReturnOnly} size={19} />{sale.exchangeReturnOnly ? "Visszáru" : "Csere"}
                              </span>
                              <span>{sale.saleNumber}</span>
                            </span>
                            <span className="mt-1 block text-[11px] text-white/70">{[formatTime(sale.soldAt), sale.customerName].filter(Boolean).join(" · ")}</span>
                            <span className="mt-2 flex flex-wrap justify-between gap-x-2 text-xs text-white/85">
                              <span>Visszahozva · {sale.returnedQty} db</span><span>{formatMoney(sale.returnCredit)}</span>
                            </span>
                            {!sale.exchangeReturnOnly ? <span className="mt-1 flex flex-wrap justify-between gap-x-2 text-xs text-white/85">
                              <span>Elvitte · {sale.itemCount} db</span><span>{formatMoney(sale.replacementTotal)}</span>
                            </span> : null}
                            <span className="mt-2 flex flex-wrap justify-between gap-x-2 border-t border-white/15 pt-2 text-xs text-[#bdf8f5]">
                              <span>{exchangeDifferenceLabel(sale.exchangeDifference ?? sale.total, !!sale.exchangeReturnOnly)}</span>
                              <strong>{formatMoney(Math.abs(sale.exchangeDifference ?? sale.total))}</strong>
                            </span>
                          </button>
                        ) : (
                        <button
                          key={sale.id}
                          type="button"
                          onClick={() => void openSaleDetail(sale)}
                          className={`group w-full rounded-xl border p-2.5 text-left transition hover:border-[#9be9e5]/38 hover:bg-[#314156] ${sale.balanceDue > 0 ? "border-red-300/32 bg-red-950/18" : "border-white/10 bg-[#293548]"}`}
                          title="Kattints az eladás részleteihez"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-[12px] text-white">{sale.saleNumber}</p>
                              <p className="mt-1 text-[10px] text-white/45">{formatTime(sale.soldAt)} • {sale.cashCardPayment ? <span className="inline-flex items-center gap-1"><Banknote size={12}/><CreditCard size={12} className="text-[#a9c8ff]"/>Készpénz + Kártya</span> : sale.paymentLabel}</p>
                            </div>
                            <p className="shrink-0 text-sm text-white">{formatMoney(sale.total)}</p>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[9px] text-white/52">
                            <span className="rounded-lg border border-white/10 bg-black/10 px-2 py-1">{sale.itemCount} db</span>
                            {sale.customerName ? <span className="rounded-lg border border-white/10 bg-black/10 px-2 py-1"><UserRound className="mr-1 inline" size={11} />{sale.customerName}</span> : null}
                              {sale.historyComplete === false ? <span className="rounded-lg border border-amber-200/30 bg-amber-400/10 px-2 py-1 text-amber-100">Történeti állapot ellenőrzendő</span> : sale.balanceDue > 0 ? <span className="rounded-lg border border-red-300/45 bg-[#E21C2A] px-2 py-1 text-white">{sale.historyDate ? "Nap végi tartozás" : "Hátralék"}: {formatMoney(sale.balanceDue)}</span> : null}
                              {sale.historyDate && sale.currentBalanceDue != null ? <span className="rounded-lg border border-white/10 bg-black/10 px-2 py-1">Most: {numberValue(sale.currentBalanceDue) > 0.005 ? formatMoney(sale.currentBalanceDue) : "rendezve"}</span> : null}
                          </div>
                        </button>
                        )
                      ))}
                      {!summaryLoading && !visibleDailySales.length ? (
                        <div className="rounded-xl border border-dashed border-white/12 px-3 py-8 text-center text-xs text-white/42">
                          {outstandingOnly ? "Ezen a napon nincs hiteles bizonylat." : "Ezen a napon még nincs megjeleníthető eladás."}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </section>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/12 bg-[#374357] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/42">Kedvezmény összesen</p><p className="mt-2 text-xl text-amber-50">{formatMoney(daySummary.discountTotal)}</p></div>
                <div className="rounded-2xl border border-white/12 bg-[#374357] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/42">Klienshez kapcsolva</p><p className="mt-2 text-xl">{daySummary.customerSales} eladás</p></div>
                <div className="rounded-2xl border border-white/12 bg-[#374357] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/42">Első / utolsó eladás</p><p className="mt-2 text-xl">{formatTime(daySummary.firstSaleAt)} • {formatTime(daySummary.lastSaleAt)}</p></div>
              </div>
            </>
          ) : null}
        </div>

        {galleryProduct && canManageImages ? <SellerProductGalleryModal
          key={galleryProduct.variantId}
          item={galleryProduct}
          onClose={() => setGalleryProduct(null)}
          onSaved={onSellerGallerySaved}
        /> : null}

        <ShopFinancialNotesModal
          open={mode === "summary" && dailyNotesOpen}
          locationName={locationName}
          date={summaryDate}
          actor={actor}
          items={dailyNotesLoadedKey === `${locationCode}|${summaryDate}` ? dailyFinancialNotes : []}
          loading={dailyNotesLoading}
          saving={dailyNotesSaving}
          error={dailyNotesError}
          draft={dailyNoteDraft}
          onDraftChange={setDailyNoteDraft}
          onClose={() => { if (!dailyNotesSaving) setDailyNotesOpen(false); }}
          onReload={() => void loadDailyFinancialNotes(summaryDate)}
          onSave={() => void saveDailyFinancialNote()}
        />

        {customerQuickId ? (
          <CustomerQuickViewModal
            detail={customerQuickDetail}
            loading={customerQuickLoading}
            error={customerQuickError}
            fallbackName={customerQuickName}
            year={customerQuickYear}
            onClose={closeCustomerQuickView}
          />
        ) : null}

        {employeeSalesTarget ? (
          <EmployeeDaySalesModal
            employee={employeeSalesTarget}
            canViewDetails={employeeKey(employeeSalesTarget.name) === employeeKey(actor)}
            date={summaryDate}
            data={employeeSalesData}
            loading={employeeSalesLoading}
            error={employeeSalesError}
            onClose={closeEmployeeSales}
            onOpenSale={(sale) => void openSaleDetail(sale)}
          />
        ) : null}

        {selectedDailySale ? (
          <DailySaleDetailModal
            sale={selectedDailySale}
            locationCode={locationCode}
            detail={saleDetail}
            loading={saleDetailLoading}
            error={saleDetailError}
            onClose={closeSaleDetail}
          />
        ) : null}

        {paymentFixTarget ? createPortal(
          <div className="fixed inset-0 z-[610] flex items-center justify-center bg-[#07121f]/90 p-3 backdrop-blur-md sm:p-5"
            onMouseDown={(event) => { if (event.currentTarget === event.target && !paymentFixSaving) closePaymentFix(); }}>
            <section role="dialog" aria-modal="true" aria-label="Fizetési mód javítása"
              className="w-full max-w-[550px] overflow-hidden rounded-[26px] border border-[#9be9e5]/48 bg-[#303a4c] text-white shadow-[0_38px_115px_rgba(0,0,0,0.68)]">
              <header className="flex items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#20434f] via-[#256669] to-[#2a8d8b] px-5 py-4">
                <span className="flex items-center gap-3"><span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/10"><ArrowRightLeft size={21} /></span><span className="text-lg">Fizetési mód javítása</span></span>
                <button type="button" onClick={closePaymentFix} disabled={paymentFixSaving} aria-label="Bezárás"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-black/10 hover:bg-white/10 disabled:opacity-40"><X size={17} /></button>
              </header>
              <div className="space-y-3 p-5">
                {paymentFixLoading ? <p role="status" className="flex items-center gap-2 py-7 text-sm text-white/65"><Loader2 size={18} className="animate-spin"/> Bizonylat ellenőrzése…</p> : (
                  <>
                    <p className="text-[12px] text-white/70">{paymentFixDetail?.saleNumber || paymentFixTarget.saleNumber || "Bizonylat"} • {paymentFixLine ? formatMoney(paymentFixLine.lineTotal) : "–"}</p>
                    <p className="truncate text-[12px] text-white/55" title={paymentFixTarget.title}>{paymentFixTarget.title}</p>
                    {paymentFixDetail && numberValue(paymentFixDetail.lineCount) > 1 ? (
                      <p className="rounded-xl border border-[#9be9e5]/22 bg-[#2a8d8b]/10 px-3 py-2 text-[11px] text-[#d7fffd]">Csak a kiválasztott terméksor módosul.</p>
                    ) : null}
                    {paymentFixReady && paymentFixCurrent ? (
                      <div className="flex items-center gap-3 rounded-2xl border border-[#9be9e5]/24 bg-[#273548] p-3.5">
                        <div className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl border border-white/14 bg-[#344154] px-3 text-sm">
                          {paymentFixCurrent === "cash" ? <Banknote size={18} className="text-[#8ee6e2]"/> : <CreditCard size={18} className="text-[#a9c8ff]"/>}
                          {paymentFixCurrent === "cash" ? "Készpénz" : "Bankkártya"}
                        </div>
                        <ArrowRight size={19} className="shrink-0 text-[#9be9e5]"/>
                        <div className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl border border-[#9be9e5]/50 bg-[#2a8d8b]/34 px-3 text-sm text-[#e6fffd]">
                          {paymentFixCurrent === "cash" ? <CreditCard size={18}/> : <Banknote size={18}/>}
                          {paymentFixCurrent === "cash" ? "Bankkártya" : "Készpénz"}
                        </div>
                      </div>
                    ) : paymentFixDetail ? (
                      <p className="rounded-xl border border-amber-200/28 bg-amber-400/10 px-3 py-2 text-xs text-amber-50">Ez nem egyetlen, teljesen kifizetett KP/kártya bizonylat. Nem módosítható innen.</p>
                    ) : null}
                  </>
                )}
                {paymentFixError ? <p role="alert" className="rounded-xl border border-rose-200/42 bg-rose-600/18 px-3.5 py-3 text-[12px] text-rose-50">{paymentFixError}</p> : null}
              </div>
              <footer className="flex justify-end gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
                <button type="button" onClick={closePaymentFix} disabled={paymentFixSaving}
                  className="h-11 rounded-xl border border-white/18 bg-white/[0.05] px-4 text-sm text-white/80 hover:bg-white/[0.09] disabled:opacity-40">Mégse</button>
                <button type="button" onClick={() => void savePaymentFix()}
                  disabled={!paymentFixReady || paymentFixSaving || paymentFixLoading}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#b9f5f2]/55 bg-[#2a8d8b] px-5 text-sm text-white transition hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-40">
                  {paymentFixSaving ? <Loader2 size={16} className="animate-spin"/> : <Check size={17}/>}
                  {paymentFixSaving ? "Mentés…" : "Javítás mentése"}
                </button>
              </footer>
            </section>
          </div>, document.body
        ) : null}

        {saleLineNoteTarget ? (() => {
          const lineId = String(saleLineNoteTarget.lineId || "");
          const thread = saleLineNoteThreads[lineId] || null;
          const notes = thread?.notes || [];
          return createPortal(
            <div
              className="fixed inset-0 z-[545] grid place-items-center bg-[#0f172a]/88 px-4 py-6 backdrop-blur-md"
              onMouseDown={(event) => {
                if (event.currentTarget === event.target) closeSaleLineNote();
              }}
            >
              <section className="flex max-h-[88vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[26px] border border-[#9be9e5]/38 bg-[#303a4c] text-white shadow-[0_40px_125px_rgba(0,0,0,0.68)]">
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#214a50] via-[#27666a] to-[#2a8d8b] px-5 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/28 bg-black/10 text-white">
                      {notes.length ? <Mail size={20} /> : <Plus size={21} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#d7fffd]/66">Termékmegjegyzés</p>
                      <h3 className="mt-1 truncate text-lg text-white">{saleLineNoteTarget.title}</h3>
                      <p className="mt-1 text-[11px] text-white/58">
                        {saleLineNoteTarget.saleNumber || "Eladás"} • {formatExactDateTime(saleLineNoteTarget.soldAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saleLineNoteSaving}
                    onClick={closeSaleLineNote}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/18 bg-black/10 text-white transition hover:bg-black/20 disabled:opacity-45"
                    aria-label="Megjegyzések bezárása"
                  >
                    <X size={17} />
                  </button>
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                  <div className="space-y-2.5">
                    {thread?.saleNote ? (
                      <div className="rounded-2xl border border-white/10 bg-[#293548] px-4 py-3.5">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-white/38">Eladáskor rögzítve</p>
                        <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-5 text-white/78">{thread.saleNote}</p>
                        <p className="mt-2 text-[10px] text-white/38">{thread.saleActor || actor || "-"}</p>
                      </div>
                    ) : null}

                    {notes.map((item) => (
                      <div key={item.id} className="rounded-2xl border border-[#8ce7e2]/22 bg-[#203f49] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                        <p className="whitespace-pre-wrap break-words text-[13px] leading-5 text-white">{item.note}</p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/42">
                          <span>{item.actor || "-"}</span>
                          <span>{item.createdAt ? formatExactDateTime(item.createdAt) : ""}</span>
                        </div>
                      </div>
                    ))}

                    {!thread?.saleNote && !notes.length ? (
                      <div className="rounded-2xl border border-dashed border-white/12 px-4 py-6 text-center text-xs text-white/38">Nincs megjegyzés.</div>
                    ) : null}
                  </div>

                  <div className="mt-4 border-t border-white/10 pt-4">
                    <textarea
                      value={saleLineNoteDraft}
                      onChange={(event) => setSaleLineNoteDraft(event.target.value.slice(0, 1000))}
                      rows={3}
                      placeholder="Új megjegyzés…"
                      className="w-full resize-none rounded-2xl border border-white/14 bg-[#273243] px-4 py-3 text-sm text-white outline-none placeholder:text-white/32 focus:border-[#72d8d4]"
                    />
                    {saleLineNoteError ? <p className="mt-2 text-xs text-rose-100">{saleLineNoteError}</p> : null}
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={saleLineNoteSaving || !saleLineNoteDraft.trim()}
                        onClick={() => void saveSaleLineNote()}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#b9f5f2]/50 bg-[#2a8d8b] px-5 text-sm text-white transition hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {saleLineNoteSaving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                        Mentés
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>,
            document.body,
          );
        })() : null}

        {cashHistoryOpen ? createPortal(
          <div
            className="fixed inset-0 z-[540] flex items-center justify-center bg-[#0f172a]/90 p-3 backdrop-blur-md sm:p-5"
            onMouseDown={(event) => {
              if (event.currentTarget === event.target) setCashHistoryOpen(false);
            }}
          >
            <section className="flex max-h-[88vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[30px] border border-[#9be9e5]/44 bg-[#303a4c] text-white shadow-[0_44px_140px_rgba(0,0,0,0.72)]">
              <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#203d4c] via-[#246263] to-[#2a8d8b] px-4 py-4 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/28 bg-white/10 text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)]">
                    <History size={23} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[9px] uppercase tracking-[0.16em] text-white/55">Kassza auditnapló</p>
                    <h3 className="mt-1 truncate text-xl text-white sm:text-2xl">Pénzmozgások előzményei</h3>
                    <p className="mt-1 text-[11px] text-white/58">{locationName} • legújabb esemény felül</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCashHistoryOpen(false)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-black/10 text-white transition hover:bg-white/10"
                  aria-label="Pénzmozgások előzményeinek bezárása"
                >
                  <X size={18} />
                </button>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
                <section className="rounded-[22px] border border-[#8ce7e2]/24 bg-[#2d394b] p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.13em] text-[#bff8f5]/52">Pénzügyi jegyzetek</p>
                      <h4 className="mt-1 text-base text-white">Napzárás, pénzátadás és műszakátadás megjegyzései</h4>
                    </div>
                    <span className="rounded-full border border-[#9be9e5]/28 bg-[#2a8d8b]/14 px-3 py-1.5 text-[10px] text-[#d7fffd]">
                      {financialAuditNotes.length} megjegyzés
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {financialAuditNotes.map((item) => (
                      <article key={item.id} className={`rounded-2xl border px-4 py-3 ${
                        item.tone === "amber"
                          ? "border-amber-200/22 bg-amber-400/[0.07]"
                          : item.tone === "blue"
                            ? "border-sky-200/20 bg-sky-400/[0.06]"
                            : "border-[#8ce7e2]/20 bg-[#203f49]"
                      }`}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full border border-white/12 bg-black/10 px-2 py-0.5 text-[9px] text-white/62">{item.title}</span>
                              <span className="text-[10px] text-white/42">{item.date ? formatCashPeriodDate(item.date) : "–"}</span>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-5 text-white">{item.note}</p>
                            {item.meta ? <p className="mt-2 border-t border-white/8 pt-2 text-[10px] text-white/42">{item.meta}</p> : null}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-[11px] text-[#d7fffd]">{item.actor}</p>
                            <p className="mt-1 text-[9px] tabular-nums text-white/34">{item.happenedAt ? formatExactDateTime(item.happenedAt) : ""}</p>
                          </div>
                        </div>
                      </article>
                    ))}
                    {!financialAuditNotes.length ? (
                      <div className="rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center text-sm text-white/40">
                        Nincs rögzített pénzügyi megjegyzés a betöltött előzményekben.
                      </div>
                    ) : null}
                  </div>
                </section>

                <section className="mt-4 rounded-[22px] border border-white/12 bg-[#344055] p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.13em] text-white/42">Legutóbbi mozgások</p>
                      <h4 className="mt-1 text-base text-white">Készpénzátadás és bankbefizetés</h4>
                    </div>
                    <span className="rounded-full border border-[#9be9e5]/28 bg-[#2a8d8b]/14 px-3 py-1.5 text-[10px] text-[#d7fffd]">
                      {recentCashMovements.length} esemény
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {recentCashMovements.map((movement, index) => (
                      <article
                        key={`cash-history-modal-${movement.id}`}
                        className={`rounded-2xl border px-3.5 py-3 ${
                          movement.status === "pending"
                            ? "border-orange-200/28 bg-orange-500/[0.09]"
                            : movement.status === "confirmed"
                              ? "border-emerald-200/18 bg-emerald-500/[0.06]"
                              : "border-white/10 bg-[#293548]"
                        }`}
                      >
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(230px,0.82fr)_190px] sm:items-stretch">
                          <div className="min-w-0 self-center">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-white/10 bg-black/10 px-2 text-[10px] tabular-nums text-white/45">
                                {recentCashMovements.length - index}
                              </span>
                              <p className="text-sm text-white">
                                {movement.type === "manager_handover" ? "Készpénz átadása" : "Bankbefizetés"}
                              </p>
                              <span className={`rounded-full border px-2 py-0.5 text-[9px] ${
                                movement.status === "confirmed"
                                  ? "border-emerald-200/22 bg-emerald-500/10 text-emerald-50"
                                  : movement.status === "pending"
                                    ? "border-orange-200/30 bg-orange-400/10 text-orange-50"
                                    : "border-white/12 bg-black/10 text-white/50"
                              }`}>
                                {movement.status === "confirmed"
                                  ? "Átvéve"
                                  : movement.status === "pending"
                                    ? "Zárolva • átvételre vár"
                                    : movement.status === "cancelled"
                                      ? "Visszavonva"
                                      : movement.status}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 tabular-nums text-[#d7fffd]">
                                <CalendarDays size={13} className="text-[#8ee6e2]" />
                                {formatExactDateTime(movement.requestedAt)}
                              </span>
                              <span className="text-white/26">•</span>
                              <span className="text-white/58">{movement.requestedBy || "–"}</span>
                              {movement.reference ? (
                                <>
                                  <span className="text-white/26">•</span>
                                  <span className="truncate text-white/52">Ref.: {movement.reference}</span>
                                </>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex min-w-0 items-center">
                            {(movement.handoverFromDate || movement.handoverToDate || movement.handoverSelectedDates != null) ? (
                              <div className="w-full rounded-2xl border border-[#9be9e5]/34 bg-[#2a8d8b]/16 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                                <p className="text-[9px] uppercase tracking-[0.15em] text-[#bff8f5]/68">{movement.handoverSelectedDates != null ? "Külön kijelölt napok" : "Korábbi átadási időszak"}</p>
                                {movement.handoverSelectedDates != null ? (
                                  <p className="mt-1.5 break-words text-[13px] leading-relaxed text-[#f0fffe]">{movement.handoverSelectedDates.join(" • ")}</p>
                                ) : (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[15px] leading-tight text-[#f0fffe]">
                                    <span className="whitespace-nowrap tabular-nums">{formatCashPeriodDate(movement.handoverFromDate || movement.handoverToDate)}</span>
                                    <ArrowRight size={15} className="shrink-0 text-[#8ee6e2]" />
                                    <span className="whitespace-nowrap tabular-nums">{formatCashPeriodDate(movement.handoverToDate || movement.handoverFromDate)}</span>
                                  </div>
                                )}
                                {movement.confirmedAt ? (
                                  <p className="mt-1.5 text-[10px] tabular-nums text-emerald-100/72">Átvéve: {formatExactDateTime(movement.confirmedAt)}</p>
                                ) : null}
                              </div>
                            ) : (
                              <div className="w-full rounded-2xl border border-white/10 bg-black/[0.06] px-4 py-3">
                                <p className="text-[9px] uppercase tracking-[0.15em] text-white/34">Banki referencia</p>
                                <p className="mt-1.5 truncate text-[13px] text-white/66">{movement.reference || "Nincs megadva"}</p>
                              </div>
                            )}
                          </div>

                          <div className="flex min-w-0 items-center border-t border-white/8 pt-2 sm:w-[190px] sm:min-w-[190px] sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                            <div className="w-full text-left sm:text-right">
                              {movement.type === "manager_handover" && movement.grossSales != null ? (
                                <div className="mb-2 border-b border-white/8 pb-2">
                                  <p className="text-[9px] uppercase tracking-[0.1em] text-[#bdf8f5]/58">Bruttó</p>
                                  <p className="mt-1 whitespace-nowrap text-[15px] tabular-nums text-[#d7fffd]">{formatMoney(movement.grossSales)}</p>
                                </div>
                              ) : null}
                              <p className="text-[9px] uppercase tracking-[0.1em] text-white/36">Összeg</p>
                              <p className="mt-1 whitespace-nowrap text-[20px] tabular-nums text-white">{formatMoney(movement.amount)}</p>
                              {movement.type === "manager_handover" && movement.grossSales != null ? (
                                <p className="mt-1.5 text-[9px] text-white/46">
                                  Kedvezmény: <span className="text-amber-100/80">{formatMoney(movement.discountTotal || 0)}</span>
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </div>
                        {movement.note ? (
                          <div className="mt-3 rounded-xl border border-[#8ce7e2]/20 bg-[#203f49] px-3.5 py-2.5">
                            <p className="text-[9px] uppercase tracking-[0.11em] text-[#bff8f5]/52">Megjegyzés</p>
                            <p className="mt-1.5 whitespace-pre-wrap break-words text-[12px] leading-5 text-white/82">{movement.note}</p>
                          </div>
                        ) : null}
                      </article>
                    ))}
                    {!cashLoading && !recentCashMovements.length ? (
                      <div className="rounded-2xl border border-dashed border-white/12 px-4 py-9 text-center text-sm text-white/42">
                        Még nincs rögzített pénzmozgás.
                      </div>
                    ) : null}
                  </div>
                </section>

                <section className="mt-4 rounded-[22px] border border-[#ffe66b]/28 bg-[#2d394b] p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.13em] text-white/42">Készpénzátadási archívum</p>
                      <h4 className="mt-1 text-base text-white">Hónap szerinti visszakeresés</h4>
                    </div>
                    <div className="w-full rounded-2xl border border-[#ffe66b]/18 bg-[#273243] p-2.5 sm:w-auto sm:min-w-[430px]">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={!cashHistoryOlderYear}
                          onClick={() => cashHistoryOlderYear && selectCashHistoryYear(cashHistoryOlderYear)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-white/70 transition hover:border-[#ffe66b]/35 hover:bg-[#fed700]/10 disabled:cursor-not-allowed disabled:opacity-25"
                          aria-label="Régebbi év"
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <div className="text-center">
                          <p className="text-[9px] uppercase tracking-[0.14em] text-white/38">Átadási előzmények</p>
                          <p className="mt-0.5 text-sm text-white">{cashHistorySelectedYear}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!cashHistoryNewerYear}
                          onClick={() => cashHistoryNewerYear && selectCashHistoryYear(cashHistoryNewerYear)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-white/70 transition hover:border-[#ffe66b]/35 hover:bg-[#fed700]/10 disabled:cursor-not-allowed disabled:opacity-25"
                          aria-label="Újabb év"
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-6 gap-1">
                        {CASH_HISTORY_MONTHS.map((_, index) => {
                          const month = `${cashHistorySelectedYear}-${String(index + 1).padStart(2, "0")}`;
                          const enabled = cashHistoryAvailableMonthSet.has(month);
                          const selected = cashHistoryMonth === month;
                          return (
                            <button
                              key={`modal-${month}`}
                              type="button"
                              disabled={!enabled}
                              onClick={() => selectCashHistoryPeriod(month)}
                              className={`h-8 rounded-lg border px-1 text-[10px] transition ${
                                selected
                                  ? "border-[#ffe66b] bg-[#fed700] text-[#243044]"
                                  : enabled
                                    ? "border-white/10 bg-white/[0.04] text-white/68 hover:border-[#ffe66b]/30 hover:bg-[#fed700]/10 hover:text-white"
                                    : "border-transparent bg-transparent text-white/18"
                              } disabled:cursor-default`}
                            >
                              {CASH_HISTORY_MONTHS_SHORT[index]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2 lg:grid-cols-2">
                    {cashHandoverHistory.map((movement) => {
                      const confirmed = movement.status === "confirmed";
                      const pending = movement.status === "pending";
                      return (
                        <article key={`modal-handover-${movement.id}`} className={`rounded-2xl border p-3 ${
                          pending
                            ? "border-[#ffe66b]/35 bg-[#fed700]/[0.07]"
                            : confirmed
                              ? "border-emerald-200/18 bg-emerald-500/[0.06]"
                              : "border-white/10 bg-[#303a4c]"
                        }`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`rounded-full border px-2 py-1 text-[9px] ${
                                  confirmed
                                    ? "border-emerald-200/24 bg-emerald-500/10 text-emerald-50"
                                    : pending
                                      ? "border-[#ffe66b]/45 bg-[#fed700]/12 text-[#fff4a5]"
                                      : "border-white/12 bg-white/[0.04] text-white/55"
                                }`}>
                                  {confirmed ? "Átvéve" : pending ? "Zárolva • átvételre vár" : movement.status === "cancelled" ? "Visszavonva" : movement.status === "rejected" ? "Elutasítva" : movement.status}
                                </span>
                                <span className="text-[10px] text-white/42">
                                  {movement.handoverSelectedDates != null
                                    ? `${movement.handoverSelectedDates.join(" • ")} (külön napok)`
                                    : (movement.handoverFromDate || movement.handoverToDate)
                                      ? `${movement.handoverFromDate || movement.handoverToDate} → ${movement.handoverToDate || movement.handoverFromDate}`
                                      : formatDate(String(movement.requestedAt || "").slice(0, 10))}
                                </span>
                              </div>
                              <p className="mt-2 text-[11px] text-white/58">
                                Átadó: <span className="text-white/82">{movement.requestedBy || "–"}</span>
                                {" • "}
                                Rögzítve: {movement.requestedAt ? formatExactDateTime(movement.requestedAt) : "–"}
                              </p>
                              {movement.confirmedAt ? (
                                <p className="mt-1 text-[11px] text-emerald-100/70">Átvéve: {formatExactDateTime(movement.confirmedAt)}</p>
                              ) : null}
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-xl text-white">{formatMoney(movement.amount)}</p>
                              <p className="mt-1 text-[9px] text-white/36">{movement.coveredDayCount || 1} nap</p>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                    {!cashLoading && !cashHandoverHistory.length ? (
                      <div className="lg:col-span-2 rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center text-sm text-white/42">
                        {monthLabel(cashHistoryMonth)} hónapban nincs készpénzátadás.
                      </div>
                    ) : null}
                  </div>
                </section>
              </div>

              <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-white/12 bg-[#293548] px-4 py-3.5 sm:px-5">
                <p className="hidden text-[10px] text-white/38 sm:block">A lista a felugró ablakon belül görgethető.</p>
                <button
                  type="button"
                  onClick={() => setCashHistoryOpen(false)}
                  className="ml-auto inline-flex h-11 items-center gap-2 rounded-xl border border-[#9be9e5]/36 bg-[#2a8d8b] px-5 text-sm text-white transition hover:bg-[#319c99]"
                >
                  <X size={16} /> Bezárás
                </button>
              </footer>
            </section>
          </div>,
          document.body,
        ) : null}

        {dayCloseOpen ? createPortal(
          <div className="fixed inset-0 z-[435] flex items-center justify-center bg-[#0f172a]/90 p-3 backdrop-blur-md sm:p-5">
            <section role="dialog" aria-modal="true" aria-label="Napi kassza lezárása" className="flex max-h-[94dvh] w-full max-w-[760px] flex-col overflow-hidden rounded-[30px] border border-[#9be9e5]/42 bg-[#303a4c] text-white shadow-[0_40px_120px_rgba(0,0,0,0.62)]">
              <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#25354a] to-[#28565c] px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#9be9e5]/34 bg-[#2a8d8b]/24"><LockKeyhole size={23} /></span>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/52">Kiválasztott üzleti nap</p>
                    <h3 className="mt-1 text-xl">Napi kassza lezárása</h3>
                    <p className="mt-1 text-base font-medium text-[#d7fffd]">{formatDate(summaryDate)}</p>
                    <p className="mt-1 text-xs text-white/52">{actor} • {locationName}</p>
                  </div>
                </div>
                <button type="button" disabled={dayCloseSaving} onClick={() => setDayCloseOpen(false)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] disabled:opacity-45"><X size={18} /></button>
              </header>

              <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[11px] text-white/62">
                    {dayCloseChecking
                      ? <Loader2 size={15} className="animate-spin" />
                      : dayCloseCheckFailed || !usableDayClosePreview || !usableDayClosePreview.canClose
                        ? <TriangleAlert size={15} />
                        : <CheckCircle2 size={15} />}
                    {dayCloseChecking ? "Napzárási jogosultság és kassza ellenőrzése…" : "Szerveroldali előzetes ellenőrzés"}
                  </span>
                  <button
                    type="button"
                    disabled={dayCloseChecking || dayCloseSaving}
                    onClick={() => void refreshDayCloseCheck()}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#9be9e5]/32 bg-[#2a8d8b]/22 px-3 text-[11px] text-[#d7fffd] transition hover:bg-[#2a8d8b]/34 disabled:opacity-45"
                  >
                    <RefreshCw size={14} className={dayCloseChecking ? "animate-spin" : ""} /> Újraellenőrzés
                  </button>
                </div>

                {!dayCloseChecking && usableDayClosePreview?.canClose === false ? (
                  <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200/45 bg-rose-500/18 px-4 py-3 text-sm text-rose-50">
                    <TriangleAlert size={20} className="mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium">A szerver jelenleg nem engedi lezárni ezt a napot.</p>
                      <p className="mt-1 leading-relaxed">{usableDayClosePreview.reason || "A napzárás egyik feltétele nem teljesül."}</p>
                      {usableDayClosePreview.activeActor ? <p className="mt-1 text-xs text-rose-100/85">Utolsó illetékes eladó: {usableDayClosePreview.activeActor}</p> : null}
                    </div>
                  </div>
                ) : null}

                {dayCloseError ? (
                  <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200/55 bg-[#98222d] px-4 py-3 text-sm text-white">
                    <TriangleAlert size={20} className="mt-0.5 shrink-0" />
                    <p className="min-w-0 whitespace-pre-wrap break-words leading-relaxed">{dayCloseError}</p>
                  </div>
                ) : null}

                {!dayCloseChecking && !dayCloseCheckFailed && !dayCloseError && usableDayClosePreview?.canClose === true ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[#9be9e5]/26 bg-[#2a8d8b]/12 px-3 py-2 text-[11px] text-[#d7fffd]">
                    <CheckCircle2 size={15} /> Jogosultság rendben. A végleges zárásnál a szerver újra ellenőrzi a készpénzt.
                  </div>
                ) : null}

                {!dayCloseChecking && !dayCloseCheckFailed && !usableDayClosePreview ? (
                  <p className="rounded-xl border border-amber-200/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-50">
                    Az előzetes jogosultsági eredmény nem érhető el. A végleges zárást a szerver továbbra is ellenőrzi, és a pontos hiba itt fog megjelenni.
                  </p>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[22px] border border-[#9be9e5]/30 bg-[#24585d] p-4">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-[#d7fffd]/62">
                      {formatDate(summaryDate)} • rendszer szerinti záró kassza
                    </p>
                    <p className="mt-2 text-4xl tracking-tight">{formatMoney(dayCloseExpectedCash)}</p>
                    <p className="mt-2 text-xs text-white/50">
                      {summaryIsToday
                        ? "A ténylegesen megszámolható készpénz, a zárolt átadások nélkül."
                        : "Az adott nap végén szabadon lévő készpénz, a zárolt átadások nélkül."}
                    </p>
                    {numberValue(usableDayClosePreview?.lockedCash) > 0.005 ? (
                      <p className="mt-2 text-[11px] text-amber-100">Külön zárolva, átvételre vár: {formatMoney(usableDayClosePreview?.lockedCash)}</p>
                    ) : null}
                  </div>
                  <label className="rounded-[22px] border border-white/12 bg-[#374357] p-4">
                    <span className="text-[10px] uppercase tracking-[0.12em] text-white/42">Megszámolt készpénz</span>
                    <input
                      value={dayCloseCounted}
                      onChange={(event) => { setDayCloseCounted(event.target.value); setDayCloseError(""); }}
                      inputMode="decimal"
                      autoFocus
                      className="mt-2 h-14 w-full rounded-2xl border border-white/16 bg-[#273243] px-4 text-2xl text-white outline-none focus:border-[#72d8d4]"
                      placeholder="0,00"
                    />
                    <div className={`mt-2 rounded-xl border px-3 py-2 text-sm ${
                      dayCloseDifference === null
                        ? "border-white/10 bg-black/10 text-white/45"
                        : Math.abs(dayCloseDifference) < 0.01
                          ? "border-emerald-200/26 bg-emerald-500/10 text-emerald-50"
                          : "border-rose-200/30 bg-rose-500/12 text-rose-50"
                    }`}>
                      {dayCloseDifference === null
                        ? "Add meg a megszámolt összeget, például 10141,90 formában."
                        : Math.abs(dayCloseDifference) < 0.01
                          ? "✓ Egyezik • eltérés 0,00 RON"
                          : `Eltérés: ${formatMoney(dayCloseDifference)}`}
                    </div>
                  </label>
                </div>

                <label className="block rounded-[22px] border border-white/12 bg-[#374357] p-4">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-white/42">Zárási megjegyzés • opcionális</span>
                  <textarea value={dayCloseNote} onChange={(event) => setDayCloseNote(event.target.value.slice(0, 1000))} rows={3} className="mt-2 w-full resize-none rounded-2xl border border-white/14 bg-[#273243] px-4 py-3 text-sm text-white outline-none placeholder:text-white/32 focus:border-[#72d8d4]" placeholder="Pl. kassza és POS ellenőrizve…" />
                </label>

                <div className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${
                  summaryIsToday
                    ? "border-[#ff8792] bg-[#c30d1c] shadow-[0_10px_28px_rgba(195,13,28,0.22)]"
                    : "border-[#9be9e5]/24 bg-[#2a8d8b]/10"
                }`}>
                  <TriangleAlert
                    className={`mt-0.5 shrink-0 ${summaryIsToday ? "text-white" : "text-[#bff8f5]"}`}
                    size={18}
                  />
                  <div className="min-w-0">
                    <p className={`text-sm font-medium ${summaryIsToday ? "text-white" : "text-white"}`}>
                      {summaryIsToday
                        ? `FIGYELEM: a MAI napot zárod le • ${formatDate(summaryDate)}`
                        : `Ezt az üzleti napot zárod le: ${formatDate(summaryDate)}`}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-white/58">
                      A lezárás után ezen a napon új eladás, tartozásbefizetés, visszáru vagy félretett termék értékesítése már nem rögzíthető.
                    </p>
                  </div>
                </div>

                {summaryIsToday ? (
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#ff8792]/70 bg-[#c30d1c]/24 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={dayCloseTodayConfirmed}
                      onChange={(event) => setDayCloseTodayConfirmed(event.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[#c30d1c]"
                    />
                    <span className="text-sm leading-relaxed text-white">
                      Igen, tudom, hogy a <strong>mai napot</strong> zárom le, és utána ma már nem lehet új eladást rögzíteni.
                    </span>
                  </label>
                ) : null}
              </div>

              <footer className="flex shrink-0 justify-end gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
                <button type="button" disabled={dayCloseSaving} onClick={() => setDayCloseOpen(false)} className="h-11 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm disabled:opacity-45">Mégse</button>
                <button
                  type="button"
                  disabled={
                    dayCloseSaving || dayCloseChecking || dayCloseCheckFailed ||
                    usableDayClosePreview?.canClose === false ||
                    dayCloseDifference === null ||
                    Math.abs(dayCloseDifference) >= 0.01 ||
                    (summaryIsToday && !dayCloseTodayConfirmed)
                  }
                  onClick={() => void closeShopDay()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#ff8792]/70 bg-[#c30d1c] px-5 text-sm text-white shadow-[0_8px_20px_rgba(195,13,28,0.20)] hover:bg-[#a90b18] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {dayCloseSaving ? <Loader2 size={17} className="animate-spin" /> : <CheckCircle2 size={17} />}
                  {dayCloseSaving ? "Lezárás…" : `${formatDate(summaryDate)} lezárása`}
                </button>
              </footer>
            </section>
          </div>,
          document.body,
        ) : null}

        {cashMoveOpen ? createPortal(
          <div className="fixed inset-0 z-[434] flex items-center justify-center bg-[#0f172a]/90 p-3 backdrop-blur-md sm:p-5">
            <section className="flex max-h-[94vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[30px] border border-white/18 bg-[#303a4c] text-white shadow-[0_40px_120px_rgba(0,0,0,0.62)]">
              <header className="flex items-start justify-between gap-3 border-b border-white/12 bg-[#354153] px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border ${
                    cashMoveType === "manager_handover"
                      ? "border-[#ffe66b] bg-[#fed700] text-[#243044]"
                      : "border-[#9be9e5]/34 bg-[#2a8d8b]/24 text-white"
                  }`}><CircleDollarSign size={23} /></span>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/52">Készpénz útja</p>
                    <h3 className="mt-1 text-xl">{cashMoveType === "manager_handover" ? "Készpénz átadása" : "Bankba befizetés"}</h3>
                    <p className="mt-1 text-xs text-white/52">{locationName} • szabad, fizikailag átadható kassza {formatMoney(availableCashForNewHandover)}</p>
                  </div>
                </div>
                <button type="button" disabled={cashMoveSaving} onClick={() => setCashMoveOpen(false)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] disabled:opacity-45"><X size={18} /></button>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => selectCashMovementType("manager_handover")}
                    className={`min-h-16 rounded-2xl border p-3 text-left transition ${
                      cashMoveType === "manager_handover"
                        ? "border-[#ffe66b] bg-[#fed700] text-[#243044] shadow-[0_8px_24px_rgba(254,215,0,0.18)]"
                        : "border-white/12 bg-[#374357] text-white hover:border-[#ffe66b]/45"
                    }`}
                  >
                    <p className="flex items-center gap-2 text-sm"><WalletCards size={17} /> Készpénz átadása</p>
                    <p className={`mt-1 text-[11px] ${cashMoveType === "manager_handover" ? "text-[#243044]/70" : "text-white/48"}`}>Válaszd ki külön a napokat. Csak a kijelölt napok készpénze kerül az átadásba.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectCashMovementType("bank_deposit")}
                    className={`min-h-16 rounded-2xl border p-3 text-left transition ${
                      cashMoveType === "bank_deposit"
                        ? "border-[#9be9e5]/40 bg-[#2a8d8b]/18"
                        : "border-white/12 bg-[#374357]"
                    }`}
                  >
                    <p className="flex items-center gap-2 text-sm"><Landmark size={17} /> Bankba befizetés</p>
                    <p className="mt-1 text-[11px] text-white/48">Azonnal naplózott pénzkiadás. A banki referencia / bizonylatszám kötelező.</p>
                  </button>
                </div>

                {cashMoveError ? (
                  <div role="alert" className="mt-3 rounded-xl border border-red-300/60 bg-red-600/25 px-4 py-3 text-sm text-red-50">{cashMoveError}</div>
                ) : null}
                {cashMoveType === "manager_handover" ? (
                  <div className="mt-4 space-y-4">
                    <div className="grid gap-3 lg:grid-cols-[1.05fr_0.95fr]">
                      <div className="rounded-[22px] border border-[#ffe66b]/36 bg-[#2a3445] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-[10px] uppercase tracking-[0.13em] text-white/42">Külön kijelölt üzleti napok</p>
                            <h4 className="mt-1 text-lg text-white">{cashSelectedDates.length ? `${cashSelectedDates.length} nap kijelölve` : "Még nincs kijelölt nap"}</h4>
                            <p className="mt-1 text-[11px] text-white/54">Egyik köztes nap sem kerül automatikusan az átadásba.</p>
                          </div>
                          <span className="rounded-xl border border-red-300/45 bg-red-600/18 px-3 py-2 text-[11px] text-red-50">
                            Legutóbbi átvétel: {cashHandoverPlan?.lastConfirmedTo ? formatDate(cashHandoverPlan.lastConfirmedTo) : "nincs"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openCashCalendar("to")}
                          disabled={cashLoading || !cashHandoverPlan || Boolean(cashHandoverSelectionError)}
                          className="mt-4 flex min-h-[74px] w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#fed700] bg-[#293548] px-4 text-left text-white shadow-[0_8px_22px_rgba(254,215,0,0.10)] transition hover:bg-[#313e52] disabled:cursor-wait disabled:opacity-50"
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#fed700]/60 bg-[#fed700]/12 text-[#fed700]"><CalendarDays size={20} /></span>
                            <span className="min-w-0">
                              <span className="block text-[10px] uppercase tracking-[0.12em] text-white/42">Napok kiválasztása</span>
                              <span className="mt-1 block text-sm text-white">{cashLoading ? "Napok betöltése…" : cashSelectedDateLabel}</span>
                            </span>
                          </span>
                          <ChevronRight size={20} className="shrink-0 text-[#fed700]" />
                        </button>
                        {cashSelectedDates.length ? (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {cashSelectedDates.map((date) => (
                              <button key={date} type="button" onClick={() => setCashSelectedDates((dates) => dates.filter((value) => value !== date))}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#fed700]/42 bg-[#fed700]/14 px-2.5 py-1.5 text-[11px] text-[#fff2a5] transition hover:bg-[#fed700]/25"
                                aria-label={`${formatDate(date)} kiválasztásának törlése`} title="Kattints a kijelölés törléséhez">
                                {date} <X size={12} />
                              </button>
                            ))}
                          </div>
                        ) : null}
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px]">
                          <span className="inline-flex items-center gap-1.5 text-red-100/72"><span className="h-3 w-3 rounded-full border border-red-300 bg-red-600" /> átvéve</span>
                          <span className="inline-flex items-center gap-1.5 text-orange-100/78"><span className="h-3 w-3 rounded-full border border-orange-300 bg-orange-500/40" /> zárolva</span>
                          <span className="inline-flex items-center gap-1.5 text-[#fff2a5]/78"><span className="h-3 w-3 rounded-full border-2 border-[#fed700]" /> átadható</span>
                          <span className="inline-flex items-center gap-1.5 text-[#bff8f5]/78"><span className="h-3 w-3 rounded-full border border-[#bff8f5] bg-[#2a8d8b]" /> kijelölve</span>
                        </div>
                        {cashHandoverSelectionError ? <p className="mt-3 text-xs text-red-100">{cashHandoverSelectionError}</p> : null}
                        {!cashHandoverPlan && !cashLoading && !cashHandoverSelectionError ? <p className="mt-3 text-xs text-amber-100">Nem érhető el a napi bontás. Frissítsd az oldalt.</p> : null}
                      </div>
                      <div className={`rounded-[22px] border p-4 shadow-[0_12px_28px_rgba(254,215,0,0.15)] ${
                        cashSelectedDaysValid ? "border-[#ffe66b]/55 bg-[#fed700] text-[#243044]" : "border-[#ffe66b]/26 bg-[#4a4527] text-white"
                      }`}>
                        <p className={`text-[10px] uppercase tracking-[0.13em] ${cashSelectedDaysValid ? "opacity-65" : "text-white/45"}`}>Átadandó készpénz • kijelölt napok</p>
                        <p className="mt-2 text-4xl tracking-tight">{formatMoney(cashSelectedAmount)}</p>
                        <p className="mt-2 text-sm">{cashSelectedDates.length} nap • nem halmozott napi összegek</p>
                        {cashSelectedDaysValid ? (
                          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#243044]/18 pt-3 text-[10px]">
                            <div className="rounded-xl bg-white/30 px-2.5 py-2"><p className="opacity-65">Bruttó érték</p><p className="mt-1 text-[12px] font-medium">{formatMoney(cashSelectedGross)}</p></div>
                            <div className="rounded-xl bg-white/30 px-2.5 py-2"><p className="opacity-65">Kedvezmény</p><p className="mt-1 text-[12px] font-medium">{formatMoney(cashSelectedDiscount)}</p></div>
                            <div className="rounded-xl bg-white/30 px-2.5 py-2"><p className="opacity-65">Kedvezmény %</p><p className="mt-1 text-[12px] font-medium">{(cashSelectedGross > 0.005 ? cashSelectedDiscount / cashSelectedGross * 100 : 0).toLocaleString("ro-RO", { maximumFractionDigits: 2 })}%</p></div>
                          </div>
                        ) : <p className="mt-3 text-xs leading-relaxed opacity-65">Kattints a naptárra, majd külön jelöld ki az átadandó napokat.</p>}
                        {cashSelectedExceedsFreeCash ? (
                          <p className="mt-3 rounded-lg border border-red-300/45 bg-red-700 px-3 py-2 text-xs text-white">A kijelölt összeg több, mint a szabad kassza: {formatMoney(availableCashForNewHandover)}.</p>
                        ) : null}
                      </div>
                    </div>
                    <label className="block rounded-[22px] border border-white/12 bg-[#374357] p-4">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-white/42">Megjegyzés • opcionális</span>
                      <textarea value={cashMoveNote} onChange={(event) => setCashMoveNote(event.target.value.slice(0, 1000))} rows={3} className="mt-2 w-full resize-none rounded-2xl border border-white/14 bg-[#273243] px-4 py-3 text-sm text-white outline-none placeholder:text-white/32 focus:border-[#fed700]" placeholder="Pl. boríték azonosító, megjegyzés…" />
                    </label>

                    <div className="flex items-start gap-3 rounded-2xl border border-[#ffe66b]/26 bg-[#fed700]/[0.07] px-4 py-3">
                      <TriangleAlert className="mt-0.5 shrink-0 text-[#ffe66b]" size={18} />
                      <p className="text-xs leading-relaxed text-white/68">
                        A rendszer kizárólag a külön kijelölt napok napi készpénzösszegét adja össze, kézzel nem írható át. A rögzítéskor az összeg azonnal zárolt lesz, a szabad kasszából kikerül, és a nap ettől még lezárható. Véglegesen átvettnek csak a főnök visszaigazolása után számít.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="rounded-[22px] border border-white/12 bg-[#374357] p-4">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-white/42">Befizetett összeg</span>
                        <input value={cashMoveAmount} onChange={(event) => setCashMoveAmount(event.target.value)} inputMode="decimal" autoFocus className="mt-2 h-14 w-full rounded-2xl border border-white/16 bg-[#273243] px-4 text-2xl text-white outline-none focus:border-[#72d8d4]" placeholder="0,00" />
                        <button type="button" onClick={() => setCashMoveAmount(availableCashForNewHandover.toFixed(2).replace(".", ","))} className="mt-2 text-[11px] text-[#bdf8f5]">Szabad kassza: {formatMoney(availableCashForNewHandover)}</button>
                      </label>
                      <label className="rounded-[22px] border border-[#9be9e5]/20 bg-[#374357] p-4">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-white/42">Referencia / bizonylatszám • kötelező</span>
                        <input value={cashMoveReference} onChange={(event) => setCashMoveReference(event.target.value.slice(0, 120))} className="mt-2 h-14 w-full rounded-2xl border border-white/16 bg-[#273243] px-4 text-sm text-white outline-none focus:border-[#72d8d4]" placeholder="Pl. DEP-2026-0811-01" />
                      </label>
                    </div>

                    <label className="block rounded-[22px] border border-white/12 bg-[#374357] p-4">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-white/42">Megjegyzés • opcionális</span>
                      <textarea value={cashMoveNote} onChange={(event) => setCashMoveNote(event.target.value.slice(0, 1000))} rows={3} className="mt-2 w-full resize-none rounded-2xl border border-white/14 bg-[#273243] px-4 py-3 text-sm text-white outline-none placeholder:text-white/32 focus:border-[#72d8d4]" placeholder="Pl. bankfiók / automata / megjegyzés…" />
                    </label>

                    <div className="flex items-start gap-3 rounded-2xl border border-[#9be9e5]/22 bg-[#2a8d8b]/8 px-4 py-3">
                      <TriangleAlert className="mt-0.5 shrink-0" size={18} />
                      <p className="text-xs leading-relaxed text-white/66">A bankbefizetés azonnal csökkenti a kasszát, és a referencia megmarad az auditnaplóban.</p>
                    </div>
                  </div>
                )}
              </div>

              <footer className="flex justify-end gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
                <button type="button" disabled={cashMoveSaving} onClick={() => setCashMoveOpen(false)} className="h-11 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm disabled:opacity-45">Mégse</button>
                <button
                  type="button"
                  disabled={
                    cashMoveSaving ||
                    (cashMoveType === "manager_handover"
                      ? !cashSelectionSubmitEnabled
                      : !cashMoveAmount.trim() || !cashMoveReference.trim())
                  }
                  onClick={() => void createCashMovement()}
                  className={`inline-flex h-11 items-center gap-2 rounded-xl border px-5 text-sm disabled:cursor-not-allowed disabled:opacity-45 ${
                    cashMoveType === "manager_handover"
                      ? "border-[#ffe66b] bg-[#fed700] text-[#243044] hover:bg-[#eac600]"
                      : "border-[#b9f5f2]/50 bg-[#2a8d8b] text-white hover:bg-[#319c99]"
                  }`}
                >
                  {cashMoveSaving ? <Loader2 size={17} className="animate-spin" /> : cashMoveType === "manager_handover" ? <WalletCards size={17} /> : <Landmark size={17} />}
                  {cashMoveSaving ? "Rögzítés…" : cashMoveType === "manager_handover" ? "Átadás rögzítése" : "Bankbefizetés rögzítése"}
                </button>
              </footer>
            </section>
          </div>,
          document.body,
        ) : null}


        {cashCalendarMode ? createPortal(
          <div
            className="fixed inset-0 z-[520] flex items-center justify-center bg-slate-950/78 p-3 backdrop-blur-md sm:p-5"
            onMouseDown={(event) => { if (event.currentTarget === event.target) setCashCalendarMode(null); }}
          >
            <section role="dialog" aria-modal="true" aria-label="Átadandó készpénzes napok kijelölése"
              className="flex max-h-[92vh] w-full max-w-[720px] flex-col overflow-hidden rounded-[28px] border border-[#fed700]/50 bg-[#303a4c] text-white shadow-[0_40px_120px_rgba(0,0,0,0.72)]">
              <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/12 bg-[#2b3749] px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#fed700]/55 bg-[#fed700] text-[#243044]"><CalendarDays size={23} /></span>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.15em] text-white/42">Készpénzátadás • külön napok</p>
                    <h3 className="mt-1 text-xl text-white">Jelöld ki az átadandó napokat</h3>
                    <p className="mt-1 text-xs text-white/48">Egy kattintás: kijelölés. Újabb kattintás: kijelölés törlése. A köztes napok érintetlenek.</p>
                  </div>
                </div>
                <button type="button" onClick={() => setCashCalendarMode(null)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] hover:bg-white/[0.1]"
                  aria-label="Naptár bezárása"><X size={18} /></button>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#293548] px-3 py-2.5">
                  <button type="button" onClick={() => setCashCalendarMonth((current) => shiftCashCalendarMonth(current,-1))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] hover:border-[#fed700]/45 hover:bg-[#fed700]/10" aria-label="Előző hónap"><ChevronLeft size={18} /></button>
                  <div className="text-center"><p className="text-[9px] uppercase tracking-[0.14em] text-white/36">Hónap</p><p className="mt-1 text-base text-white">{cashCalendarMonthLabel(cashCalendarMonth)}</p></div>
                  <button type="button" onClick={() => setCashCalendarMonth((current) => shiftCashCalendarMonth(current,1))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] hover:border-[#fed700]/45 hover:bg-[#fed700]/10" aria-label="Következő hónap"><ChevronRight size={18} /></button>
                </div>
                <div className="mt-4 grid grid-cols-7 gap-1.5">
                  {CASH_CALENDAR_WEEKDAYS.map((weekday) => (
                    <div key={weekday} className="py-1.5 text-center text-[10px] uppercase tracking-[0.08em] text-white/38">{weekday}</div>
                  ))}
                  {cashCalendarGrid(cashCalendarMonth).map((cell) => {
                    const dayData = cashHandoverDayMap.get(cell.iso) || null;
                    const handedOver = cashHandoverConfirmedDates.has(cell.iso) || dayData?.status === "confirmed";
                    const pending = cashHandoverPendingDates.has(cell.iso) || dayData?.status === "pending";
                    const available = Boolean(dayData && dayData.status === "available" && dayData.selectable !== false && cell.iso <= todayIso());
                    const selected = available && cashSelectedDates.includes(cell.iso);
                    return (
                      <button key={cell.iso} type="button" disabled={!cell.inMonth || !available}
                        aria-pressed={selected} aria-label={`${formatDate(cell.iso)} • ${selected ? "kijelölve" : handedOver ? "átvéve" : pending ? "zárolva" : available ? "átadható" : "nem elérhető"}`}
                        onClick={() => chooseCashCalendarDate(cell.iso)}
                        title={handedOver ? `${formatDate(cell.iso)} • főnök átvette` : pending ? `${formatDate(cell.iso)} • zárolva` : available ? `${formatDate(cell.iso)} • ${formatMoney(dayData?.amount || 0)} napi készpénz` : formatDate(cell.iso)}
                        className={`relative flex h-[62px] flex-col items-center justify-center rounded-2xl border text-sm transition ${
                          !cell.inMonth ? "border-transparent bg-transparent text-white/20" :
                          handedOver ? "border-red-400/70 bg-red-600/78 text-white" :
                          pending ? "border-orange-300/45 bg-orange-500/16 text-orange-50" :
                          selected ? "border-[#bff8f5] bg-[#2a8d8b] text-white ring-2 ring-[#bff8f5]/50 shadow-[0_8px_20px_rgba(42,141,139,0.26)]" :
                          available ? "border-2 border-[#fed700] bg-[#293548] text-white hover:bg-[#3a4557] hover:shadow-[0_7px_18px_rgba(254,215,0,0.12)]" :
                          "border-white/6 bg-white/[0.02] text-white/24"
                        } ${!available ? "cursor-default" : "active:scale-[0.97]"}`}>
                        {selected ? <Check size={13} className="absolute right-1.5 top-1.5 text-[#d7fffd]" /> : null}
                        <span className="text-base tabular-nums">{cell.day}</span>
                        {cell.inMonth && handedOver ? <span className="mt-0.5 text-[8px] uppercase tracking-[0.04em] text-red-50/85">átvéve</span> : null}
                        {cell.inMonth && pending && !handedOver ? <span className="mt-0.5 text-[8px] text-orange-100/85">zárolva</span> : null}
                        {cell.inMonth && available ? (
                          <span className={`mt-0.5 max-w-full truncate px-1 text-[8px] ${selected ? "text-[#d7fffd]" : "text-[#fff3a3]/72"}`}>{formatMoney(dayData?.amount || 0)}</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-red-300/24 bg-red-600/10 px-3 py-2"><p className="text-[9px] uppercase tracking-[0.1em] text-red-100/60">Legutolsó átvett nap</p><p className="mt-1 text-sm text-white">{cashHandoverPlan?.lastConfirmedTo ? formatDate(cashHandoverPlan.lastConfirmedTo) : "nincs"}</p></div>
                  <div className="rounded-xl border border-[#fed700]/28 bg-[#fed700]/[0.07] px-3 py-2"><p className="text-[9px] uppercase tracking-[0.1em] text-[#fff2a5]/60">Kijelölve</p><p className="mt-1 text-sm text-white">{cashSelectedDates.length} külön nap</p></div>
                  <div className="rounded-xl border border-white/10 bg-[#293548] px-3 py-2"><p className="text-[9px] uppercase tracking-[0.1em] text-white/38">Összeg</p><p className="mt-1 text-sm text-white">{formatMoney(cashSelectedAmount)}</p></div>
                </div>
                {cashSelectedDates.length ? <p className="mt-3 break-words text-[11px] text-white/68">Kijelölt dátumok: {cashSelectedDates.join(" • ")}</p> : null}
                {cashSelectedExceedsFreeCash ? <p className="mt-2 text-xs text-red-100">A kijelölt összeg meghaladja a szabad kasszát: {formatMoney(availableCashForNewHandover)}.</p> : null}
              </div>
              <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-white/12 bg-[#293548] px-5 py-3.5">
                <button type="button" onClick={() => setCashSelectedDates([])} disabled={!cashSelectedDates.length}
                  className="h-10 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-xs text-white/74 hover:bg-white/[0.09] disabled:opacity-45">Kijelölések törlése</button>
                <button type="button" onClick={() => setCashCalendarMode(null)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#fed700] bg-[#fed700] px-5 text-sm text-[#243044] transition hover:bg-[#eac600]"><Check size={17} /> Kész • {cashSelectedDates.length} nap</button>
              </footer>
            </section>
          </div>,document.body,
        ) : null}

        {handoverOpen ? createPortal(
          <div className="fixed inset-0 z-[430] flex items-center justify-center bg-[#0f172a]/88 p-3 backdrop-blur-md sm:p-5">
            <section className="flex max-h-[94vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[30px] border border-[#9be9e5]/42 bg-[#303a4c] text-white shadow-[0_40px_120px_rgba(0,0,0,0.62)]">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#214e55] via-[#25716f] to-[#2a8d8b] px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-white/12"><ArrowRightLeft size={24} /></span>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/62">Váltás lezárása</p>
                    <h3 className="mt-1 text-xl">Műszak átadása</h3>
                    <p className="mt-1 text-xs text-white/66">{actor} • {locationName}</p>
                  </div>
                </div>
                <button type="button" disabled={handoverSaving} onClick={() => setHandoverOpen(false)} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-black/10 hover:bg-white/12 disabled:opacity-45"><X size={18} /></button>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
                  <div className="rounded-[22px] border border-[#9be9e5]/25 bg-[#263345] p-4">
                    <p className="text-[10px] uppercase tracking-[0.13em] text-[#bdf8f5]/55">Amit most lezársz</p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="col-span-2 rounded-xl border border-[#7bd7d4]/20 bg-[#2a8d8b]/12 p-3">
                        <p className="text-[9px] text-[#cffffd]/55">Műszak befolyt összeg</p>
                        <p className="mt-1 text-lg text-[#d7fffd]">{formatMoney(shiftCollectedTotal(handoverShiftPreview))}</p>
                        <p className="mt-1 text-[10px] text-white/58">Új eladásokból befolyt: {formatMoney(shiftRevenueBreakdown(handoverShiftPreview).newSales)} • Tartozások befizetése: {formatMoney(shiftRevenueBreakdown(handoverShiftPreview).debtPayments)}</p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-black/10 p-3"><p className="text-[9px] text-white/38">Bruttó érték</p><p className="mt-1 text-base">{formatMoney(handoverShiftPreview?.salesBeforeDiscount || 0)}</p></div>
                      <div className="rounded-xl border border-amber-200/16 bg-amber-400/8 p-3"><p className="text-[9px] text-amber-100/58">Kedvezmény</p><p className="mt-1 text-base text-amber-50">{formatMoney(handoverShiftPreview?.discountTotal || 0)}</p></div>
                      <div className="rounded-xl border border-white/10 bg-black/10 p-3"><p className="text-[9px] text-white/38">Eladás</p><p className="mt-1 text-base">{handoverShiftPreview?.transactions || 0}</p></div>
                      <div className="rounded-xl border border-white/10 bg-black/10 p-3"><p className="text-[9px] text-white/38">Darab</p><p className="mt-1 text-base">{handoverShiftPreview?.itemsSold || 0}</p></div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {PAYMENT_META.map((item) => {
                        const Icon = item.icon;
                        if (item.method === "discount") return (
                          <div key={item.method} className="rounded-xl border border-amber-200/16 bg-amber-400/8 p-3">
                            <p className="flex items-center gap-2 text-[10px] text-amber-100/70"><Icon size={14} />Kedvezmény</p>
                            <p className="mt-1 text-sm text-amber-50">{formatMoney(handoverShiftPreview?.discountTotal || 0)}</p>
                          </div>
                        );
                        const payment = shiftPayment(handoverShiftPreview, item.method);
                        return <div key={item.method} className="rounded-xl border border-white/10 bg-[#303c4f] p-3"><p className="flex items-center gap-2 text-[10px] text-white/46"><Icon size={14} className="text-[#8ee6e2]" />{item.label}</p><p className="mt-1 text-sm">{formatMoney(payment.amount)}</p></div>;
                      })}
                    </div>
                  </div>

                  <div className="rounded-[22px] border border-[#9be9e5]/34 bg-[#24585d] p-4">
                    <p className="text-[10px] uppercase tracking-[0.13em] text-[#d7fffd]/65">Fizikailag átadandó kassza</p>
                    <p className="mt-2 text-4xl tracking-tight text-white">{formatMoney(handoverExpectedCash)}</p>
                    <p className="mt-2 text-xs leading-relaxed text-white/58">Ez az előző átvett kassza és a mostani műszak új készpénzbevétele együtt. Az átvételkor a kolléga ezt az összeget számolja meg és igazolja.</p>
                    {handoverPreview ? (
                      <div className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
                        <div className="rounded-xl border border-white/12 bg-black/10 px-3 py-2"><p className="text-white/42">Nyitó kassza</p><p className="mt-1 text-white">{formatMoney(handoverPreview.openingCash)}</p></div>
                        <div className="rounded-xl border border-white/12 bg-black/10 px-3 py-2"><p className="text-white/42">Új KP ebben a műszakban</p><p className="mt-1 text-white">{formatMoney(handoverPreview.newCashDuringShift)}</p></div>
                      </div>
                    ) : null}
                    {shiftPayment(datedShiftData?.totals, "cash").customerPaymentAmount > 0 ? (
                      <div className="mt-3 rounded-xl border border-white/12 bg-black/10 px-3 py-2 text-[10px] text-white/55">Tartozásból beérkezett készpénz is van benne: {formatMoney(shiftPayment(datedShiftData?.totals, "cash").customerPaymentAmount)}</div>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 rounded-[22px] border border-white/12 bg-[#374357] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="text-[10px] uppercase tracking-[0.13em] text-white/42">Következő műszak</p><h4 className="mt-1 text-base">Ki veszi át?</h4></div>
                    <UsersRound size={21} className="text-[#8ee6e2]" />
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {selectableShiftEmployees.map((employee) => {
                      const selected = employeeKey(handoverTarget) === employeeKey(employee.name);
                      return (
                        <button
                          key={employee.name}
                          type="button"
                          onClick={() => setHandoverTarget(employee.name)}
                          className={`flex min-h-16 items-center gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.985] ${selected ? "border-[#b9f5f2]/55 bg-[#2a8d8b] shadow-[0_8px_20px_rgba(42,141,139,0.20)]" : "border-white/12 bg-[#293548] hover:border-[#7bd7d4]/36 hover:bg-[#344055]"}`}
                        >
                          <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${selected ? "border-white/24 bg-white/12" : "border-[#7bd7d4]/22 bg-[#2a8d8b]/12"}`}><UserRound size={18} /></span>
                          <span className="min-w-0 flex-1 truncate text-sm">{employee.name}</span>
                          {selected ? <Check size={18} /> : null}
                        </button>
                      );
                    })}
                    {!selectableShiftEmployees.length ? <div className="col-span-full rounded-2xl border border-dashed border-white/12 px-4 py-7 text-center text-sm text-white/42">Nincs másik aktív dolgozó ehhez az üzlethez rendelve.</div> : null}
                  </div>
                </div>

                <label className="mt-4 block rounded-[22px] border border-white/12 bg-[#374357] p-4">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-white/42">Átadási megjegyzés • opcionális</span>
                  <textarea
                    value={handoverNote}
                    onChange={(event) => setHandoverNote(event.target.value.slice(0, 1000))}
                    rows={3}
                    placeholder="Pl. POS terminál egyezik, egy félretett csomag várható…"
                    className="mt-2 w-full resize-none rounded-2xl border border-white/14 bg-[#273243] px-4 py-3 text-sm text-white outline-none placeholder:text-white/32 focus:border-[#72d8d4]"
                  />
                </label>

                <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200/22 bg-amber-400/8 px-4 py-3">
                  <TriangleAlert className="mt-0.5 shrink-0 text-amber-100" size={18} />
                  <p className="text-xs leading-relaxed text-amber-50/82">Az átadás létrehozásakor a rendszer befagyasztja az addigi összegeket. Utána sem te, sem az átvevő kolléga nem tud új eladást vagy tartozásbefizetést rögzíteni, amíg a kasszaátvétel nincs rendben jóváhagyva.</p>
                </div>
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 bg-[#293548] px-5 py-4">
                <p className="text-xs text-white/42">{handoverTarget ? `${actor} → ${handoverTarget}` : "Válassz átvevő kollégát"}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => openSellerPdfChoice()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#9be9e5]/40 bg-[#2a8d8b]/25 px-3 text-sm text-white hover:bg-[#2a8d8b]/45"><img src={AIF_PDF_ICON} alt="" className="h-6 w-6 object-contain" /> Saját PDF</button>
                  <button type="button" disabled={handoverSaving} onClick={() => setHandoverOpen(false)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm hover:bg-white/[0.09] disabled:opacity-45"><X size={16} /> Mégse</button>
                  <button type="button" disabled={handoverSaving || !handoverTarget} onClick={() => void createShiftHandover()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#b9f5f2]/50 bg-[#2a8d8b] px-5 text-sm text-white hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-45">
                    {handoverSaving ? <Loader2 className="animate-spin" size={17} /> : <ArrowRightLeft size={17} />}
                    {handoverSaving ? "Átadás rögzítése…" : "Műszak átadása"}
                  </button>
                </div>
              </footer>
            </section>
          </div>,
          document.body,
        ) : null}

        {pdfChoice ? <AifAuditPdfChoiceDialog
          date={pdfChoice.date}
          subject={pdfChoice.handoverId ? `${actor} • műszak` : actor}
          onClose={() => setPdfChoice(null)}
          onChoose={chooseSellerPdfMode}
        /> : null}
      </section>
    </div>,
    document.body,
  );
}
