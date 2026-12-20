import AifOperationErrorDialog from "../components/AifOperationErrorDialog";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Home,
  CalendarDays,
  WalletCards,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CheckCircle,
  Eye,
  EyeOff,
  FileText,
  RefreshCw,
  Save,
  Search,
  Settings,
  MoveRight,
  MoreVertical,
  Lock,
  Trash2,
  X,
} from "lucide-react";
import {
  AifMeta,
  AifReceptionDetail,
  AifReceptionSummary,
  AifReceptionAvizSettings,
  type AifIncomingPriceChoice,
  type AifIncomingPriceReviewResponse,
  apiAifCommitReceptionRows,
  apiAifPreviewReceptionPrices,
  apiAifDeleteReception,
  apiAifGetReception,
  apiAifGetReceptionAvizSettings,
  apiAifSaveReceptionAvizSettings,
  apiAifEnsureReceptionAvizNumber,
  apiAifIgnoreImportRow,
  apiAifListReceptions,
  apiAifMeta,
  apiAifMoveImportRow,
  apiAifUpdateReception,
  apiAifSetReceptionPayment,
  apiAifUpdateImportRow,
} from "../lib/aif/api";
import { parsePrpRon } from "../lib/aif/prp";

function receptionQuickDate(offset: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day') + offset, 12)).toISOString().slice(0, 10);
}

type Props = { onLogout?: () => void };

type SalesTvaSettings = {
  salesTvaRate?: number | string | null;
  sellPriceCurrency?: string | null;
  sellPriceIncludesTva?: boolean | string | null;
  salesPriceIncludesTva?: boolean | string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
  updatedBy?: string | null;
  updated_by?: string | null;
};

const DEFAULT_SALES_TVA_SETTINGS: SalesTvaSettings = {
  salesTvaRate: 21,
  sellPriceCurrency: "RON",
  sellPriceIncludesTva: true,
  salesPriceIncludesTva: true,
  updatedAt: null,
  updatedBy: null,
};

const OPEN_RECEPTION_HANDOFF_KEY = "allinfashion:reception-open:v1";
const OPEN_ORDER_HANDOFF_KEY = "allinfashion:purchase-order-open:v1";
const RECEPTIONS_PDF_ICON_URL = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/PDF.png";
const DEFAULT_RECEPTION_AVIZ_SETTINGS: AifReceptionAvizSettings = {
  series: "AVZ",
  nextNumber: 1,
  digits: 6,
  includeYear: true,
  yearlyReset: true,
  sequenceYear: new Date().getFullYear(),
  previewNumber: `AVZ/${new Date().getFullYear()}/000001`,
  updatedAt: null,
  updatedBy: null,
};


async function fetchAifJsonLocal<T>(path: string, init?: RequestInit): Promise<T> {
  const requestHeaders = new Headers(init?.headers || {});
  if (!requestHeaders.has("Content-Type")) requestHeaders.set("Content-Type", "application/json");
  const res = await fetch(`/api/aif${path}`, {
    ...init,
    credentials: "include",
    headers: requestHeaders,
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || `${res.status} ${res.statusText}`;
    throw new Error(String(msg));
  }
  return data as T;
}

function boolSetting(value: unknown, fallback = true) {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "string") return !["false", "0", "no", "nem"].includes(value.toLowerCase());
  return Boolean(value);
}

function normalizeSalesTvaSettings(input?: any): SalesTvaSettings {
  const source = input?.settings || input?.item || input || {};
  const rate = Number(String(source.salesTvaRate ?? source.sales_tva_rate ?? source.tvaRate ?? source.tva_rate ?? DEFAULT_SALES_TVA_SETTINGS.salesTvaRate).replace(",", "."));
  const includes = boolSetting(source.salesPriceIncludesTva ?? source.sellPriceIncludesTva ?? source.sell_price_includes_tva, true);
  return {
    salesTvaRate: Number.isFinite(rate) ? Math.max(0, Math.min(99, rate)) : DEFAULT_SALES_TVA_SETTINGS.salesTvaRate,
    sellPriceCurrency: String(source.sellPriceCurrency || source.sell_price_currency || DEFAULT_SALES_TVA_SETTINGS.sellPriceCurrency || "RON").toUpperCase() || "RON",
    sellPriceIncludesTva: includes,
    salesPriceIncludesTva: includes,
    updatedAt: source.updatedAt || source.updated_at || null,
    updatedBy: source.updatedBy || source.updated_by || null,
  };
}

async function apiAifGetSalesTvaSettingsLocal() {
  try {
    return await fetchAifJsonLocal<{ ok: true; item?: SalesTvaSettings; settings?: SalesTvaSettings }>("/settings/sales-tva");
  } catch {
    return fetchAifJsonLocal<{ ok: true; item?: SalesTvaSettings; settings?: SalesTvaSettings }>("/settings/incoming-sales-tva");
  }
}

async function apiAifSaveSalesTvaSettingsLocal(settings: Partial<SalesTvaSettings>) {
  try {
    return await fetchAifJsonLocal<{ ok: true; item?: SalesTvaSettings; settings?: SalesTvaSettings }>("/settings/sales-tva", {
      method: "PATCH",
      body: JSON.stringify({ settings }),
    });
  } catch {
    return fetchAifJsonLocal<{ ok: true; item?: SalesTvaSettings; settings?: SalesTvaSettings }>("/settings/incoming-sales-tva", {
      method: "PATCH",
      body: JSON.stringify({ settings }),
    });
  }
}

async function fetchCentralSalesTvaSettings(): Promise<SalesTvaSettings> {
  const data = await apiAifGetSalesTvaSettingsLocal();
  return normalizeSalesTvaSettings(data);
}

function salesTvaRateOf(settings?: SalesTvaSettings | null) {
  return n(settings?.salesTvaRate ?? DEFAULT_SALES_TVA_SETTINGS.salesTvaRate);
}

function salesIncludesTvaOf(settings?: SalesTvaSettings | null) {
  return boolSetting(settings?.salesPriceIncludesTva ?? settings?.sellPriceIncludesTva, true);
}

function salesTvaLabel(settings?: SalesTvaSettings | null) {
  const rate = salesTvaRateOf(settings);
  return `${rate.toLocaleString("ro-RO", { maximumFractionDigits: 2 })}% ${salesIncludesTvaOf(settings) ? "TVA-val" : "TVA nélkül"}`;
}

function salesTvaShort(settings?: SalesTvaSettings | null) {
  const rate = salesTvaRateOf(settings);
  return `${rate.toLocaleString("ro-RO", { maximumFractionDigits: 2 })}%`;
}

function rowSellEnteredPriceRon(row: any, draft: any) {
  const candidates = [
    draft?.sellPriceRon,
    draft?.sell_price_ron,
    draft?.sellPrice,
    row?.sell_price_ron,
    row?.normalized?.sellPriceRon,
    row?.normalized?.sell_price_ron,
    row?.sell_price,
    row?.normalized?.sellPrice,
  ];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || String(candidate).trim() === "") continue;
    return n(candidate);
  }
  return 0;
}

function salesGrossPriceRon(value: unknown, settings?: SalesTvaSettings | null) {
  const entered = n(value);
  if (entered <= 0) return entered;
  if (salesIncludesTvaOf(settings)) return entered;
  return entered * (1 + salesTvaRateOf(settings) / 100);
}

function salesNetPriceRon(value: unknown, settings?: SalesTvaSettings | null) {
  const entered = n(value);
  if (entered <= 0) return entered;
  if (!salesIncludesTvaOf(settings)) return entered;
  const factor = 1 + salesTvaRateOf(settings) / 100;
  return factor > 0 ? entered / factor : entered;
}

// A készletre vett receptiósor eladási ára történeti pillanatkép. A raktárban
// jóváhagyott JELENLEGI eladási árat külön olvassuk, nem írjuk át a bizonylatot.
function receptionLiveUnitPriceRon(row: any): number | null {
  if (String(row?.status || "").toLowerCase() !== "committed") return null;
  const value = row?.current_sell_price_ron;
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const price = Number(String(value).replace(",", "."));
  return Number.isFinite(price) && price > 0 ? price : null;
}

function receptionPriceDiffers(row: any, draft: any, settings?: SalesTvaSettings | null): boolean {
  const live = receptionLiveUnitPriceRon(row);
  if (live === null) return false;
  const historical = salesGrossPriceRon(rowSellEnteredPriceRon(row, draft), settings);
  return Math.round(live * 100) !== Math.round(historical * 100);
}

function rowSellGrossPriceRon(row: any, draft: any, settings?: SalesTvaSettings | null, historical = false) {
  const live = historical ? null : receptionLiveUnitPriceRon(row);
  if (live !== null) return live; // Az élő variánsár már TVA-t tartalmazó RON végár.
  return salesGrossPriceRon(rowSellEnteredPriceRon(row, draft), settings);
}

function rowSellValueRon(row: any, draft: any, settings?: SalesTvaSettings | null) {
  const qty = n(draft?.qty ?? row?.qty ?? row?.normalized?.qty);
  return qty * rowSellGrossPriceRon(row, draft, settings);
}

const page = "min-h-screen bg-[#4b5362] px-3 py-5 text-white font-normal sm:px-4 sm:py-7";
const wrap = "mx-auto max-w-7xl space-y-4";
const card = "overflow-hidden rounded-2xl border border-white/14 bg-[#404a5b]/[0.07] shadow-lg";
const headerCard = "sticky top-2 z-50 rounded-2xl border border-white/20 bg-[#303a4c]/95 px-4 py-3 shadow-[0_14px_34px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-white/[0.05] backdrop-blur";
const sectionHeader = "flex flex-col gap-3 border-b border-white/12 bg-[#404a5b] px-4 py-3 sm:flex-row sm:items-center sm:justify-between font-normal";
const label = "grid gap-1.5 text-xs text-white/70 font-normal";
const input = "h-10 rounded-xl border border-white/18 bg-[#3f4959] px-3 text-sm text-white caret-white outline-none placeholder:text-white/45 selection:bg-[#2a8d8b]/35 focus:border-white/45 font-normal";
const select = `${input} pr-8`;
const btnBase = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-3 text-xs transition disabled:cursor-not-allowed disabled:opacity-50 font-normal";
const headerBtn = "inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-[#354153] px-2.5 text-[11px] text-white hover:bg-[#3e4d63] disabled:cursor-not-allowed disabled:opacity-50 font-normal";
const headerBtnSoft = "inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/14 bg-white/[0.08] px-2.5 text-[11px] text-white hover:bg-[#404a5b]/[0.12] disabled:cursor-not-allowed disabled:opacity-50 font-normal";
const headerPrimaryBtn = "inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-[#2a8d8b]/55 bg-[#2a8d8b] px-2.5 text-[11px] text-white hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-50 font-normal";
const primaryBtn = `${btnBase} border-[#2a8d8b]/55 bg-[#2a8d8b] text-white hover:bg-[#319c99]`;
const neutralBtn = `${btnBase} border-white/15 bg-white/[0.08] text-white hover:bg-[#404a5b]/[0.12]`;
const dangerBtn = `${btnBase} border-red-500 bg-red-600 text-white hover:bg-red-500`;
const tinyBtn = "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.08] px-2.5 text-[11px] text-white transition hover:bg-[#404a5b]/[0.12] disabled:cursor-not-allowed disabled:opacity-50 font-normal";
const tinyIconBtn = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.08] text-white transition hover:bg-[#404a5b]/[0.12] disabled:cursor-not-allowed disabled:opacity-50";
// AIF_RECEPTION_LIST_FIT_V30: a lista a sajat keretebe fer, vizszintes gorgetes nelkul.
// Sorszam 36px + darab 44px + muveletek 88px; a tobbi oszlop a fennmarado helyet osztja fel.
const receptionListColumnWidth = (percent: number) => `calc(${percent}% - ${168 * percent / 100}px)`;
const receptionListColumns = [
  "36px",
  ...[16, 11, 14, 17, 16].map(receptionListColumnWidth),
  "44px",
  ...[12, 14].map(receptionListColumnWidth),
  "88px",
];
const receptionListLayoutCss = `
  .aif-reception-list {
    container: aif-reception-list / inline-size;
    min-width: 0;
    max-width: 100%;
  }
  .aif-reception-list-desktop { display: none; min-width: 0; }
  .aif-reception-list-cards { display: grid; min-width: 0; }
  .aif-reception-list-table { width: 100%; min-width: 0; table-layout: fixed; }
  .aif-reception-payment-head { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,2.4fr); gap:12px; align-items:center; }
  .aif-reception-payment-summary { display:flex; flex-wrap:wrap; gap:8px 18px; align-items:center; min-width:0; }
  .aif-reception-payment-tabs { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:6px; min-width:0; }
  .aif-reception-payment-tabs button { min-width:0; text-align:left; }
  @container aif-reception-list (max-width:1020px) {
    .aif-reception-payment-head { grid-template-columns:minmax(0,1fr); }
    .aif-reception-payment-summary { justify-content:space-between; }
  }
  @container aif-reception-list (max-width:590px) {
    .aif-reception-payment-tabs { grid-template-columns:repeat(2,minmax(0,1fr)); }
  }
  @container aif-reception-list (max-width:300px) {
    .aif-reception-payment-tabs { grid-template-columns:minmax(0,1fr); }
  }
  .aif-reception-list-table th,
  .aif-reception-list-table td { overflow-wrap: anywhere; }
  @container aif-reception-list (min-width: 1040px) {
    .aif-reception-list-desktop { display: block; }
    .aif-reception-list-cards { display: none; }
  }
`;
const statCard = "rounded-2xl border border-white/12 bg-white/[0.06] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]";
const lightPanel = "rounded-2xl border border-white/14 bg-[#404a5b] p-4 text-white shadow-lg";
const lightLabel = "grid gap-1.5 text-xs text-white/70 font-normal";
const lightInput = "h-10 rounded-xl border border-white/18 bg-[#3f4959] px-3 text-sm text-white caret-white outline-none placeholder:text-white/45 selection:bg-[#2a8d8b]/35 focus:border-white/45 disabled:opacity-55 font-normal";
const rowLabel = "grid gap-1 text-[10px] uppercase tracking-[0.05em] text-white/52 font-normal";
const rowInput = "h-8 w-full min-w-0 rounded-md border border-white/16 bg-[#303b4e] px-2 text-[11px] text-white caret-white outline-none transition placeholder:text-white/35 focus:border-[#2a8d8b]/80 focus:ring-1 focus:ring-[#2a8d8b]/20 disabled:opacity-45 font-normal";
const rowRead = "flex h-8 min-w-0 items-center justify-end rounded-md border border-white/12 bg-white/[0.05] px-2 text-[11px] tabular-nums text-white/72 font-normal";
const rowStatusPill = "inline-flex h-6 min-w-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.05] px-2 text-[10px] text-white/64 font-normal";
const rowActionBtn = "inline-flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40 font-normal";
const rowPrimaryBtn = `${rowActionBtn} border-[#2a8d8b]/45 bg-[#2a8d8b] text-white hover:bg-[#319c99]`;
const rowNeutralBtn = `${rowActionBtn} border-white/16 bg-white/[0.08] text-white/72 hover:bg-[#404a5b]/[0.12]`;
const rowDangerBtn = `${rowActionBtn} border-red-500 bg-red-600 text-white hover:bg-red-500`;
const receptionGridHeader = "grid grid-cols-[30px_62px_minmax(300px,1.9fr)_82px_58px_126px_54px_112px_126px_96px] items-center gap-1.5 border-b border-white/10 bg-[#293448] px-2.5 py-2 text-[9px] uppercase tracking-[0.06em] text-white/72";
const receptionGridRow = "grid grid-cols-[30px_62px_minmax(300px,1.9fr)_82px_58px_126px_54px_112px_126px_96px] items-center gap-1.5 border-b border-white/[0.07] px-2.5 py-1.5 transition-colors";
const rowCompactInput = "h-8 w-full min-w-0 rounded-lg border border-transparent bg-white/[0.045] px-2 text-[11px] text-white caret-white outline-none transition placeholder:text-white/30 hover:bg-white/[0.065] focus:border-[#7bd7d4]/55 focus:bg-[#29374b] focus:ring-1 focus:ring-[#7bd7d4]/12 disabled:cursor-default disabled:bg-transparent disabled:text-white/72 disabled:opacity-100";
const rowCompactRead = "flex min-h-5 items-center justify-end px-1 text-[9px] leading-tight tabular-nums text-white/45";


type UiSelectOption = { value: string; label: string; disabled?: boolean };

function SmartSelect({
  value,
  options,
  onChange,
  placeholder = "Válassz",
  disabled = false,
  shortLabel = false,
  compact = false,
  ariaLabel,
}: {
  value: string;
  options: UiSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  shortLabel?: boolean;
  compact?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((item) => item.value === value) || null;

  const updatePosition = useCallback(() => {
    const node = triggerRef.current;
    if (!node || typeof window === "undefined") return;
    const rect = node.getBoundingClientRect();
    const edge = 8;
    const width = Math.min(Math.max(rect.width, 220), Math.min(360, window.innerWidth - edge * 2));
    const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
    const roomBelow = window.innerHeight - rect.bottom;
    const openUpward = roomBelow < 240 && rect.top > roomBelow;
    setPosition(openUpward
      ? { left, width, bottom: Math.max(edge, window.innerHeight - rect.top + 6) }
      : { left, width, top: rect.bottom + 6 });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const reposition = () => updatePosition();
    document.addEventListener("mousedown", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  function focusOption() {
    const menu = menuRef.current;
    (menu?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]:not(:disabled)') || menu?.querySelector<HTMLButtonElement>('[role="option"]:not(:disabled)'))?.focus();
  }
  return (
    <div className="min-w-0">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        title={selected?.label || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          if (!open) updatePosition();
          setOpen((current) => !current);
        }}
        onKeyDown={(event) => {
          if (disabled || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
          event.preventDefault();
          if (!open) { updatePosition(); setOpen(true); window.requestAnimationFrame(focusOption); }
          else focusOption();
        }}
        className={`flex ${compact ? "h-9 px-2.5 rounded-lg" : "h-10 px-3 rounded-xl"} w-full min-w-0 items-center justify-between gap-1.5 border text-left text-xs text-white outline-none transition ${
          open
            ? "border-[#7bd7d4]/55 bg-[#465264] ring-2 ring-[#7bd7d4]/18"
            : "border-white/22 bg-[#3f4959] hover:bg-[#465264]"
        } disabled:cursor-not-allowed disabled:opacity-45`}
      >
        <span className={`truncate ${selected ? "text-white" : "text-white/48"}`}>{shortLabel ? (value || "–") : (selected?.label || placeholder)}</span>
        <ChevronDown size={14} className={`shrink-0 text-white/55 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && position && typeof document !== "undefined" ? createPortal(
        <div
          ref={menuRef}
          role="listbox"
          aria-label={ariaLabel || placeholder}
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.stopPropagation(); setOpen(false); triggerRef.current?.focus(); return; }
            if (event.key === "Tab") { setOpen(false); return; }
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not(:disabled)') || []);
            if (!buttons.length) return;
            event.preventDefault();
            const index = buttons.findIndex((button) => button === document.activeElement);
            const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
            buttons[next]?.focus();
          }}
          className="overflow-hidden rounded-xl border border-[#7bd7d4]/48 bg-[#26364c] p-1 shadow-[0_18px_46px_rgba(2,6,23,0.58)]"
          style={{ position: "fixed", zIndex: 900, left: position.left, width: position.width, top: position.top, bottom: position.bottom }}
        >
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {options.map((option) => {
              const active = option.value === value;
              return (
                <button
                  key={option.value || "__all"}
                  type="button"
                  role="option"
                  aria-selected={active}
                  disabled={option.disabled}
                  onClick={() => {
                    if (option.disabled) return;
                    onChange(option.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition disabled:opacity-40 ${
                    active ? "bg-[#2a8d8b] text-white" : "bg-[#354153] text-white/90 hover:bg-[#415064]"
                  }`}
                >
                  <span className="min-w-0 flex-1 whitespace-normal break-words leading-4">{option.label}</span>
                  {active ? (
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#d8fffd] text-[#176b69]">
                      <Check size={15} strokeWidth={2.8} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

// AIF_RECEPTION_PAYMENT_BADGE_V29: nincs pasztell szin es vastag keret.
// Zold = sajat #108D8B, piros = #E21C2A, sarga = #FACC15.
// AIF_RECEPTION_FOREIGN_NOTE_V31_20261203: informational only.
const RECEPTION_FOREIGN_KEY = "aifReceptionForeignNoteV1";
const RECEPTION_FOREIGN_OPTIONS: UiSelectOption[] = [
  { value: "", label: "Nincs megadva" },
  { value: "EUR", label: "EUR · Euró" },
  { value: "USD", label: "USD · USA-dollár" },
  { value: "HUF", label: "HUF · Magyar forint" },
  { value: "GBP", label: "GBP · Angol font" },
  { value: "PLN", label: "PLN · Lengyel zloty" },
  { value: "CHF", label: "CHF · Svájci frank" },
];
type ReceptionForeignNote = { amount: string | null; currency: string | null; version: string | null };
type ReceptionBnrReference = { ok: true; currency: string; requestedDate: string; rateDate: string; rate: string; multiplier: number; exactDate: boolean; source: "BNR" };
function readReceptionForeignNote(item: AifReceptionSummary): ReceptionForeignNote {
  const note = (item as any)?.raw_meta?.[RECEPTION_FOREIGN_KEY];
  return {
    amount: typeof note?.amount === "string" ? note.amount : null,
    currency: typeof note?.currency === "string" && RECEPTION_FOREIGN_OPTIONS.some(o => o.value === note.currency) ? note.currency : null,
    version: typeof note?.version === "string" ? note.version : null,
  };
}
function compactReceptionDecimal(value: unknown): string {
  const s = String(value ?? "").trim();
  // Only strip redundant fractional zeroes. Do not round a saved rate.
  return /^-?\d+[.,]\d+$/.test(s) ? s.replace(/0+$/, "").replace(/[.,]$/, "") : s;
}
function receptionForeignAmount(value: string): string | null {
  let s = value.trim().replace(/[\s\u00a0\u202f]/g, "");
  if (!s) return null;
  if (value.length > 64) throw new Error("Érvénytelen devizaösszeg.");
  const negative = s.startsWith("-");
  if (negative) s = s.slice(1);
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, "");
  else s = s.replace(",", ".");
  if (!/^\d{1,15}(?:\.\d{1,2})?$/.test(s)) throw new Error("Érvénytelen devizaösszeg.");
  const [whole, fraction = ""] = s.split(".");
  const result = whole.replace(/^0+(?=\d)/, "") + "." + fraction.padEnd(2, "0");
  return negative && result !== "0.00" ? "-" + result : result;
}
function formatReceptionForeignAmount(value: string | null): string {
  if (!value) return "";
  const [whole, fraction] = value.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (fraction === undefined ? "" : "," + fraction);
}
function useReceptionBnrReference(date: string, currency: string, receptionId: string) {
  const key = `${receptionId}|${date}|${currency}`;
  const [state, setState] = useState<{key:string; loading:boolean; quote:ReceptionBnrReference|null; error:string}>({key:"",loading:false,quote:null,error:""});
  useEffect(() => {
    if (!receptionId || !currency || !date) return;
    if (!isoParts(date) || date > receptionQuickDate(0)) {
      setState({key,loading:false,quote:null,error:"Nincs jegyzés"});
      return;
    }
    const controller = new AbortController();
    let active = true;
    setState({key,loading:true,quote:null,error:""});
    void fetchAifJsonLocal<ReceptionBnrReference>(`/receptions/bnr-reference?date=${encodeURIComponent(date)}&currency=${encodeURIComponent(currency)}`, {signal:controller.signal})
      .then(quote => {
        if (!active) return;
        if (quote?.source !== "BNR" || quote.currency !== currency || quote.requestedDate !== date || !isoParts(quote.rateDate) || quote.rateDate > date || !/^\d+(?:\.\d+)?$/.test(quote.rate) || Number(quote.rate) <= 0 || !Number.isInteger(quote.multiplier) || quote.multiplier <= 0) throw new Error("Érvénytelen BNR-adat");
        setState({key,loading:false,quote,error:""});
      })
      .catch(() => { if (active) setState({key,loading:false,quote:null,error:"Nem elérhető"}); });
    return () => {active=false;controller.abort();};
  }, [key,date,currency,receptionId]);
  return receptionId && date && currency && state.key === key ? state : {key,loading:Boolean(receptionId && date && currency),quote:null,error:""};
}
const receptionHeaderGridCss = `
  .aif-rec-head-layout { container-type:inline-size; min-width:0; }
  .aif-rec-head-row1 { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:12px; align-items:end; }
  .aif-rec-head-row2 { display:grid; grid-template-columns:minmax(90px,.75fr) minmax(100px,.85fr) minmax(205px,1.7fr) minmax(62px,.55fr) minmax(100px,.85fr) minmax(155px,1.35fr) minmax(220px,1.65fr) minmax(205px,1.55fr); gap:10px; align-items:end; }
  .aif-rec-head-row3 { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; }
  .aif-rec-head-layout label,.aif-rec-head-layout input { min-width:0; }
  .aif-rec-head-layout input { width:100%; }
  @container (max-width:1239px) {
    .aif-rec-head-row2 { grid-template-columns:repeat(4,minmax(0,1fr)); }
  }
  @container (max-width:980px) {
    .aif-rec-head-row1 { grid-template-columns:repeat(3,minmax(0,1fr)); }
  }
  @container (max-width:849px) {
    .aif-rec-head-row2 { grid-template-columns:repeat(2,minmax(0,1fr)); }
  }
  @container (max-width:650px) {
    .aif-rec-head-row1,.aif-rec-head-row2 { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .aif-rec-foreign-group,.aif-rec-bnr { grid-column:1/-1; }
  }
  @container (max-width:360px) {
    .aif-rec-head-row1,.aif-rec-head-row2,.aif-rec-head-row3 { grid-template-columns:minmax(0,1fr); }
  }
`;

type ReceptionPaymentStatus = "unpaid" | "partial" | "paid";
const RECEPTION_PAYMENT_COLORS: Record<ReceptionPaymentStatus, string> = {
  unpaid: "#E21C2A", partial: "#FACC15", paid: "#108D8B",
};
const RECEPTION_PAYMENT_LABELS: Record<ReceptionPaymentStatus, string> = {
  unpaid: "Fizetetlen", partial: "Részben fizetve", paid: "Kifizetve",
};
function receptionPaymentStatus(item: AifReceptionSummary): ReceptionPaymentStatus {
  return item.payment_status === "paid" ? "paid" : item.payment_status === "partial" ? "partial" : "unpaid";
}
function receptionPaidAmount(item: AifReceptionSummary) {
  const value = item.paid_amount ?? (item.payment_status === "paid" ? item.invoice_gross : 0);
  return Math.max(0, Math.round(n(value) * 100) / 100);
}
function receptionRemainingAmount(item: AifReceptionSummary) {
  return Math.max(0, Math.round((n(item.invoice_gross) - receptionPaidAmount(item)) * 100) / 100);
}
// AIF_RECEPTION_PAYMENT_SUMMARY_V33: actual invoice currency only, never the foreign note.
type ReceptionPaymentFilter = "all" | ReceptionPaymentStatus;
type ReceptionListFilters = { search: string; supplier: string; brand: string; location: string; currency: string; status: string; from: string; to: string };
const EMPTY_RECEPTION_FILTERS: ReceptionListFilters = {search:"",supplier:"",brand:"",location:"",currency:"",status:"",from:"",to:""};
const RECEPTION_LIST_LIMIT = 5000;
async function fetchReceptionListV33(filters: ReceptionListFilters): Promise<AifReceptionSummary[]> {
  const query = new URLSearchParams({limit:String(RECEPTION_LIST_LIMIT)});
  for (const [key,value] of Object.entries(filters)) if (value.trim()) query.set(key,value.trim());
  const result = await fetchAifJsonLocal<{items:AifReceptionSummary[];totalCount:number;listVersion:number}>(`/receptions?${query}`, {cache:"no-store"});
  if (result?.listVersion !== 33 || !Array.isArray(result.items) || !Number.isSafeInteger(result.totalCount) || result.totalCount < result.items.length) {
    throw new Error("A receptiólista új szerveroldali verziója nem érhető el. Ellenőrizd a backend frissítését.");
  }
  if (result.totalCount !== result.items.length) throw new Error(`Túl sok receptió (${result.totalCount}). Szűkítsd az időszakot a teljes és pontos összesítéshez.`);
  return result.items;
}
type ReceptionAmountSum = { currencies: Record<string,number>; missing: number };
type ReceptionPaymentBucket = { count:number; gross:ReceptionAmountSum; paid:ReceptionAmountSum; due:ReceptionAmountSum };
function receptionAmountCents(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const numeric = Number(String(value).trim().replace(",", "."));
  const cents = Math.round(numeric * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}
function receptionPaymentBuckets(items: AifReceptionSummary[]): Record<ReceptionPaymentFilter,ReceptionPaymentBucket> {
  const sum = (): ReceptionAmountSum => ({currencies:{},missing:0});
  const bucket = (): ReceptionPaymentBucket => ({count:0,gross:sum(),paid:sum(),due:sum()});
  const result = {all:bucket(),unpaid:bucket(),partial:bucket(),paid:bucket()};
  const add = (target: ReceptionAmountSum, currency:string, cents:number|null) => {
    if (!/^[A-Z]{3}$/.test(currency) || cents === null || !Number.isSafeInteger((target.currencies[currency] || 0) + cents)) { target.missing++; return; }
    target.currencies[currency] = (target.currencies[currency] || 0) + cents;
  };
  for (const item of items) {
    const state = receptionPaymentStatus(item);
    const buckets = [result.all,result[state]];
    for (const entry of buckets) entry.count++;
    // Cancelled / ignored documents may remain in the list, but are not payables.
    if (["cancelled","ignored"].includes(String(item.status || "").toLowerCase())) continue;
    const currency = String(item.currency_code || "").trim().toUpperCase();
    const gross = receptionAmountCents(item.invoice_gross);
    const paid = item.paid_amount == null
      ? (state === "paid" ? gross : state === "unpaid" ? 0 : null)
      : receptionAmountCents(item.paid_amount);
    const validPaid = paid !== null && paid >= 0 ? paid : null;
    const due = state === "paid" ? 0 : gross === null || validPaid === null ? null : Math.max(0,gross-validPaid);
    for (const entry of buckets) {
      add(entry.gross,currency,gross);
      add(entry.paid,currency,validPaid);
      add(entry.due,currency,due);
    }
  }
  return result;
}
function ReceptionAmountTotals({value,visible,ready=true}: {value:ReceptionAmountSum;visible:boolean;ready?:boolean}) {
  if (!ready) return <span>–</span>;
  if (!visible) return <ReceptionPurchaseValue visible={false} value={0} />;
  const entries = Object.entries(value.currencies).sort(([a],[b]) => a === "RON" ? -1 : b === "RON" ? 1 : a.localeCompare(b));
  const nonzero = entries.filter(([,cents]) => cents !== 0);
  const shown = nonzero.length ? nonzero : entries.slice(0,1);
  return <span className="block min-w-0 tabular-nums [overflow-wrap:anywhere]">
    {shown.map(([currency,cents]) => <span className="block" key={currency}>{money(cents/100,currency)}</span>)}
    {!shown.length && !value.missing && <span>0,00</span>}
    {value.missing > 0 && <span className="block text-[10px] font-normal text-amber-100" title="A hiányos számlaadatok nem szerepelnek a fenti részösszegben.">{value.missing} hiányos adat</span>}
  </span>;
}
function parseReceptionPaymentAmount(value: string): number | null {
  const raw = String(value || "").replace(/[\s\u00a0\u202f]/g, "").trim();
  if (!raw) return null;
  let candidate = raw;
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw)) candidate = raw.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(raw)) candidate = raw.replace(/,/g, "");
  else candidate = raw.replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(candidate)) return null;
  const numeric = Number(candidate);
  return Number.isFinite(numeric) && numeric >= 0 ? Math.round(numeric * 100) / 100 : null;
}
function ReceptionPaymentBadge({
  item, onClick, purchaseValuesVisible, disabled = false, compact = false,
}: {
  item: AifReceptionSummary;
  onClick: () => void;
  purchaseValuesVisible: boolean;
  disabled?: boolean;
  compact?: boolean;
}) {
  const state = receptionPaymentStatus(item);
  const color = RECEPTION_PAYMENT_COLORS[state];
  const paid = receptionPaidAmount(item);
  const left = receptionRemainingAmount(item);
  const extra = state === "partial"
    ? (purchaseValuesVisible ? `Fizetve ${money(paid, item.currency_code)} · hátra ${money(left, item.currency_code)}` : "")
    : state === "paid" && item.paid_on ? `Kifizetve: ${dateText(item.paid_on)}` : "";
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      aria-label={`${cell(item.invoice_number)}: ${RECEPTION_PAYMENT_LABELS[state]}${extra ? `, ${extra}` : ""}. Fizetés módosítása.`}
      title={`${RECEPTION_PAYMENT_LABELS[state]}${extra ? ` · ${extra}` : ""} · Kattints a módosításhoz`}
      style={{borderLeftColor:color}}
      className={`group/payment inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border-l-2 px-1.5 py-1.5 text-left transition hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.985] disabled:cursor-wait disabled:opacity-55 ${compact ? "" : "w-full"}`}
    >
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full border border-white/40" style={{backgroundColor:color,boxShadow:`0 0 0 2px ${color}28`}} />
      <span className="min-w-0 flex-1">
        <span className="block whitespace-normal [overflow-wrap:anywhere] text-[12px] font-medium leading-4 text-white">{RECEPTION_PAYMENT_LABELS[state]}</span>
        {state === "partial" && <span className="block whitespace-normal [overflow-wrap:anywhere] text-[10px] font-normal leading-4 text-white/75">Hátra: <ReceptionPurchaseValue visible={purchaseValuesVisible} value={left} currency={item.currency_code} /></span>}
        {state === "paid" && item.paid_on && <span className="block whitespace-normal [overflow-wrap:anywhere] text-[12px] font-normal leading-4 tabular-nums text-white/85">{dateText(item.paid_on)}</span>}
      </span>
    </button>
  );
}

function ReceptionActionsMenu({
  disabled = false,
  canDelete,
  onVerification,
  onPdf,
  onDelete,
}: {
  disabled?: boolean;
  canDelete: boolean;
  onVerification: () => void;
  onPdf: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const node = triggerRef.current;
    if (!node || typeof window === "undefined") return;
    const rect = node.getBoundingClientRect();
    const edge = 8;
    const gap = 6;
    const width = 190;
    const estimatedHeight = 148;
    const left = Math.max(edge, Math.min(rect.right - width, window.innerWidth - width - edge));
    const roomBelow = window.innerHeight - rect.bottom;
    const openUpward = roomBelow < estimatedHeight + gap && rect.top > roomBelow;
    setPosition(openUpward
      ? { left, width, bottom: Math.max(edge, window.innerHeight - rect.top + gap) }
      : { left, width, top: rect.bottom + gap });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const reposition = () => updatePosition();
    document.addEventListener("mousedown", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="További műveletek"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (!open) updatePosition();
          setOpen((current) => !current);
        }}
        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition ${
          open
            ? "border-[#8fe9e5]/55 bg-[#2a8d8b] text-white"
            : "border-white/16 bg-white/[0.08] text-white/78 hover:bg-[#465264]"
        } disabled:cursor-not-allowed disabled:opacity-45`}
        title="További műveletek"
      >
        <MoreVertical size={14} />
      </button>

      {open && position && typeof document !== "undefined" ? createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="overflow-hidden rounded-xl border border-[#7bd7d4]/42 bg-[#26364c] p-1.5 shadow-[0_18px_46px_rgba(2,6,23,0.64)] ring-1 ring-white/[0.04]"
          style={{ position: "fixed", zIndex: 930, left: position.left, width: position.width, top: position.top, bottom: position.bottom }}
        >
          <button type="button" role="menuitem" onClick={() => run(onVerification)} className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs text-white/90 transition hover:bg-[#415064]">
            <CheckCircle size={15} className="text-[#8fe9e5]" /> Ellenőrző
          </button>
          <button type="button" role="menuitem" onClick={() => run(onPdf)} className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs text-white/90 transition hover:bg-[#415064]">
            <FileText size={15} className="text-[#8fe9e5]" /> PDF
          </button>
          <div className="my-1 border-t border-white/10" />
          <button
            type="button"
            role="menuitem"
            disabled={!canDelete}
            onClick={() => run(onDelete)}
            className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs text-rose-100 transition hover:bg-rose-500/14 disabled:cursor-not-allowed disabled:opacity-35"
            title={canDelete ? "Receptió törlése" : "Ez a receptió már nem törölhető"}
          >
            <Trash2 size={15} /> Törlés
          </button>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

const HU_MONTHS = [
  "január", "február", "március", "április", "május", "június",
  "július", "augusztus", "szeptember", "október", "november", "december",
] as const;
const HU_WEEKDAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"] as const;

function isoParts(value?: string | null) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day, date };
}

function isoUtc(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function huDate(value?: string | null) {
  const parsed = isoParts(value);
  if (!parsed) return "Dátum választása";
  return `${parsed.year}. ${String(parsed.month).padStart(2, "0")}. ${String(parsed.day).padStart(2, "0")}.`;
}

function HungarianDatePicker({
  value,
  onChange,
  ariaLabel,
  maxDate,
  compact = false,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  maxDate?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const parsed = isoParts(value);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed?.year || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState((parsed?.month || new Date().getMonth() + 1) - 1);
  const today = receptionQuickDate(0);

  useEffect(() => {
    if (!open) return;
    const current = isoParts(value);
    if (current) {
      setViewYear(current.year);
      setViewMonth(current.month - 1);
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", escape, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", escape, true);
    };
  }, [open, value]);

  const first = new Date(Date.UTC(viewYear, viewMonth, 1, 12));
  const offset = (first.getUTCDay() + 6) % 7;
  const start = new Date(first);
  start.setUTCDate(1 - offset);
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + index);
    return day;
  });

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1, 12));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  }

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`flex ${compact ? "h-10 text-xs font-normal" : "h-11 text-[14px] font-semibold"} w-full min-w-0 items-center justify-between rounded-xl border px-3 text-left text-white outline-none transition disabled:opacity-50 ${
          open ? "border-[#7bd7d4]/55 bg-[#465264] ring-2 ring-[#7bd7d4]/18" : "border-white/22 bg-[#3f4959] hover:bg-[#465264]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <CalendarDays size={15} className="shrink-0 text-[#8fe9e5]" />
          <span className="truncate">{huDate(value)}</span>
        </span>
        <ChevronDown size={14} className={`shrink-0 text-white/55 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[940] grid place-items-center bg-slate-950/38 p-4 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-label={`${ariaLabel} naptár`}
            className="w-full max-w-[356px] overflow-hidden rounded-[22px] border border-[#8ce7e2]/48 bg-[#202c3d]/[0.995] p-3 text-white shadow-[0_34px_95px_rgba(2,6,23,0.82)] ring-1 ring-white/[0.04]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#29374b] px-2 py-2">
              <button type="button" onClick={() => shiftMonth(-1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 hover:bg-[#2a8d8b]/18" aria-label="Előző hónap">
                <ChevronLeft size={17} />
              </button>
              <div className="text-center">
                <p className="text-[9px] uppercase tracking-[0.16em] text-[#cffffd]/48">Naptár</p>
                <p className="mt-0.5 text-[15px] text-white">{viewYear}. {HU_MONTHS[viewMonth]}</p>
              </div>
              <button type="button" onClick={() => shiftMonth(1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 hover:bg-[#2a8d8b]/18" aria-label="Következő hónap">
                <ChevronRight size={17} />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-7 gap-1">
              {HU_WEEKDAYS.map((day, index) => (
                <div key={day} className={`py-1 text-center text-[10px] uppercase ${index >= 5 ? "text-rose-100/55" : "text-[#cffffd]/60"}`}>{day}</div>
              ))}
              {days.map((day) => {
                const iso = isoUtc(day);
                const inMonth = day.getUTCMonth() === viewMonth;
                const selected = iso === value;
                const isToday = iso === today;
                const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={Boolean(maxDate && iso > maxDate)}
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                    className={`relative flex h-10 items-center justify-center rounded-lg border text-xs transition disabled:cursor-not-allowed disabled:opacity-20 ${
                      selected
                        ? "border-[#bff8f5]/70 bg-[#2a8d8b] text-white shadow-[0_7px_18px_rgba(42,141,139,0.32)]"
                        : inMonth
                          ? weekend
                            ? "border-transparent bg-[#404a5b]/[0.025] text-rose-50/72 hover:bg-white/[0.08]"
                            : "border-transparent bg-[#404a5b]/[0.025] text-white/88 hover:bg-white/[0.08]"
                          : "border-transparent text-white/24 hover:bg-white/[0.04]"
                    }`}
                  >
                    {day.getUTCDate()}
                    {isToday && !selected ? <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#7bd7d4]" /> : null}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/8 pt-3">
              <span className="text-[10px] text-white/40">Hétfővel kezdődik</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setOpen(false)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-[11px] text-white/72">
                  <X size={13} /> Bezárás
                </button>
                <button type="button" onClick={() => { onChange(today); setOpen(false); }} className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#8ce7e2]/30 bg-[#2a8d8b]/18 px-3 text-[11px] text-[#d8fffd]">
                  <CalendarDays size={13} /> Ma
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}


function n(v: unknown): number {
  const x = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(x) ? x : 0;
}

function money(v: unknown, currency?: string | null): string {
  const x = n(v);
  return `${x.toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;
}

// AIF_RECEPTION_PURCHASE_VISIBILITY: ugyanaz a szemkapcsoló-minta, mint a Raktárban.
// Rejtett állapotban csak fix helyettesítő szöveg kerül a DOM-ba, nem a valódi összeg.
function ReceptionPurchaseValue({ visible, value, currency }: { visible: boolean; value: unknown; currency?: string | null }) {
  if (visible) return <span>{money(value, currency)}</span>;
  return <span className="inline-flex max-w-full select-none items-center gap-1" title="Beszerzési érték rejtve">
    <span aria-hidden="true" className="inline-block whitespace-nowrap rounded-md bg-white/10 px-2 text-white/65 blur-[3px]">••••••</span>
    <span className="sr-only">Beszerzési érték rejtve</span>
  </span>;
}

function dateText(v?: string | null) {
  if (!v) return "-";
  return String(v).slice(0, 10);
}

function dateOnly(v?: string | null) {
  if (!v) return "";
  return String(v).slice(0, 10);
}

function cell(v: unknown) {
  const s = String(v ?? "").trim();
  return s || "-";
}

function supplierDisplayName(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return "-";
  return raw
    .replace(/\s*-\s*Besz[aá]ll[ií]t[oó]\s*$/i, "")
    .replace(/\s*-\s*Forgalmaz[oó]\s*$/i, "")
    .trim() || raw;
}

function receptionNetInvoiceValue(item: any) {
  const gross = n(item?.invoice_gross);
  const rate = n(item?.tva_rate);
  const mode = String(item?.tva_mode || "no_tva").toLowerCase();
  if (gross <= 0 || rate <= 0 || mode === "no_tva") return gross;
  const factor = 1 + rate / 100;
  return factor > 0 ? gross / factor : gross;
}

// A lista és az aktuális receptió-nézet az élő termékárral dolgozik.
// A receptionSalesTotalRon továbbra is az eredeti bizonylat eladási értéke.
function receptionSalesTotalRon(item: any) {
  return n(item?.sales_total_ron ?? item?.salesTotalRon);
}

function receptionCurrentSalesTotalRon(item: any) {
  return n(item?.current_sales_total_ron ?? item?.currentSalesTotalRon ?? item?.sales_total_ron ?? item?.salesTotalRon);
}

function receptionValueRon(value: unknown, item: any) {
  const currency = String(item?.currency_code || "RON").toUpperCase();
  const rate = currency === "RON" ? 1 : (n(item?.exchange_rate_to_ron) || 1);
  return n(value) * rate;
}

function receptionStatusTextRo(value?: string | null) {
  const status = String(value || "").toLowerCase();
  if (status === "draft") return "Ciornă";
  if (status === "parsed") return "Verificată";
  if (status === "needs_review") return "Necesită verificare";
  if (status === "review") return "În lucru";
  if (status === "committed") return "Recepționată";
  if (status === "ignored") return "Ignorată";
  if (status === "cancelled") return "Anulată";
  return value || "-";
}

type ReceptionReportFilters = {
  search?: string;
  supplier?: string;
  brand?: string;
  location?: string;
  currency?: string;
  status?: string;
  payment?: string;
  from?: string;
  to?: string;
};

function buildFilteredReceptionsReportHtml(
  reportItems: AifReceptionSummary[],
  filters: ReceptionReportFilters,
) {
  const rows = reportItems || [];
  const totalInvoices = rows.length;
  const totalLines = rows.reduce((sum, row) => sum + Number(row.line_count || 0), 0);
  const totalQty = rows.reduce((sum, row) => sum + Number(row.total_qty || 0), 0);
  const purchaseNetRon = rows.reduce((sum, row) => sum + receptionValueRon(receptionNetInvoiceValue(row), row), 0);
  const purchaseGrossRon = rows.reduce((sum, row) => sum + receptionValueRon(row.invoice_gross, row), 0);
  const salesGrossRon = rows.reduce((sum, row) => sum + receptionCurrentSalesTotalRon(row), 0);
  const generatedAt = new Date().toLocaleString("ro-RO");
  const periodLabel = filters.from || filters.to
    ? `${filters.from || "…"} – ${filters.to || "…"}`
    : "Toată perioada";

  const filterChips = [
    ["Perioadă", periodLabel],
    ["Furnizor", filters.supplier || "Toți furnizorii"],
    ...(filters.brand ? [["Marcă", filters.brand]] : []),
    ["Gestiune", filters.location || "Toate gestiunile"],
    ["Monedă", filters.currency || "Toate monedele"],
    ["Stare", filters.status || "Toate stările"],
    ["Plată", filters.payment || "Toate facturile"],
    ...(filters.search ? [["Căutare", filters.search]] : []),
  ].map(([labelText, value]) => `
    <div class="filterBox">
      <span>${pdfEscape(labelText)}</span>
      <strong>${pdfEscape(value)}</strong>
    </div>`).join("");

  const tableRows = rows.map((row, index) => `
    <tr>
      <td class="center">${index + 1}</td>
      <td class="invoice">${pdfEscape(cell(row.invoice_number))}</td>
      <td>${pdfEscape(supplierDisplayName(row.supplier_name))}</td>
      <td>${pdfEscape(cell(row.location_name))}</td>
      <td class="center"><span style="display:block;color:#516576;font-size:7px">Számla: ${pdfEscape(dateText(row.invoice_date))}</span><span style="display:block;margin-top:2px">Bevét.: ${pdfEscape(dateText(row.reception_date))}</span></td>
      <td class="center">${pdfEscape(cell(row.currency_code))}</td>
      <td class="money">${pdfEscape(money(receptionNetInvoiceValue(row), row.currency_code))}</td>
      <td class="money">${pdfEscape(money(row.invoice_gross, row.currency_code))}</td>
      <td class="money sales">${pdfEscape(money(receptionCurrentSalesTotalRon(row), "RON"))}</td>
      <td class="qty">${pdfNumber(row.total_qty || 0, 0)}</td>
      <td class="center">${pdfEscape(receptionStatusTextRo(row.status))}</td>
      <td class="center" style="color:${RECEPTION_PAYMENT_COLORS[receptionPaymentStatus(row)]};font-weight:700;font-size:8px">
        ● ${pdfEscape(RECEPTION_PAYMENT_LABELS[receptionPaymentStatus(row)])}
        ${receptionPaymentStatus(row) === "partial" ? `<div style="color:#172033;font-size:7px;font-weight:600;margin-top:2px">Fizetve: ${pdfEscape(money(receptionPaidAmount(row), row.currency_code))}<br>Hátra: ${pdfEscape(money(receptionRemainingAmount(row), row.currency_code))}${row.paid_on ? `<br>Utolsó fiz.: ${pdfEscape(dateText(row.paid_on))}` : ""}</div>` : ""}
        ${receptionPaymentStatus(row) === "paid" && row.paid_on ? `<div style="color:#172033;font-weight:600;font-size:7px;margin-top:2px">${pdfEscape(dateText(row.paid_on))}</div>` : ""}
      </td>
    </tr>`).join("");

  return `<!doctype html>
<html lang="ro">
<head>
  <meta charset="utf-8" />
  <title>Raport receptii</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #fff; color: #172033; font-family: Arial, Helvetica, sans-serif; font-size: 9px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .screen-actions { display: flex; gap: 8px; margin-bottom: 8px; }
    .screen-actions button { border: 1px solid #173f39; border-radius: 6px; background: #173f39; color: #fff; padding: 7px 11px; cursor: pointer; }
    .header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10mm; padding-bottom: 4mm; border-bottom: 2px solid #255f54; }
    .company { color: #183d36; font-size: 16px; font-weight: 700; letter-spacing: .04em; }
    .muted { color: #687582; font-size: 8px; }
    h1 { margin: 1.5mm 0 0; font-size: 19px; letter-spacing: .035em; }
    .generated { text-align: right; color: #687582; font-size: 8px; line-height: 1.5; }
    .filters { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2mm; margin-top: 4mm; }
    .filterBox { min-width: 0; border: 1px solid #d7e0de; border-radius: 2mm; background: #f6f9f8; padding: 2mm 2.3mm; }
    .filterBox span { display: block; color: #78848e; font-size: 6.5px; text-transform: uppercase; letter-spacing: .08em; }
    .filterBox strong { display: block; margin-top: .7mm; font-size: 8.5px; overflow-wrap: anywhere; }
    .summary { display: grid; grid-template-columns: repeat(6, 1fr); gap: 2mm; margin-top: 3mm; }
    .summaryCard { border: 1px solid #cfd9d7; border-radius: 2.2mm; padding: 2.2mm; background: #fff; }
    .summaryCard.sales { border-color: #75c9c3; background: #edfafa; }
    .summaryCard span { display: block; color: #6b7783; font-size: 6.7px; text-transform: uppercase; letter-spacing: .07em; }
    .summaryCard strong { display: block; margin-top: .9mm; color: #183d36; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 4mm; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th { background: #26384b; color: #fff; padding: 2.1mm 1.3mm; border: 1px solid #26384b; font-size: 6.9px; text-transform: uppercase; letter-spacing: .035em; }
    td { border: 1px solid #d7dfe2; padding: 1.7mm 1.3mm; font-size: 7.8px; vertical-align: middle; overflow-wrap: anywhere; }
    tbody tr:nth-child(even) td { background: #f8fafb; }
    th:nth-child(1), td:nth-child(1) { width: 5mm; }
    th:nth-child(2), td:nth-child(2) { width: 28mm; }
    th:nth-child(3), td:nth-child(3) { width: 24mm; }
    th:nth-child(4), td:nth-child(4) { width: 22mm; }
    th:nth-child(5), td:nth-child(5) { width: 20mm; }
    th:nth-child(6), td:nth-child(6) { width: 14mm; }
    th:nth-child(7), td:nth-child(7) { width: 28mm; }
    th:nth-child(8), td:nth-child(8) { width: 28mm; }
    th:nth-child(9), td:nth-child(9) { width: 31mm; }
    th:nth-child(10), td:nth-child(10) { width: 12mm; }
    th:nth-child(11), td:nth-child(11) { width: 24mm; }
    th:nth-child(12), td:nth-child(12) { width: 24mm; }
    .center { text-align: center; }
    .money { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .money.sales { color: #0f625b; font-weight: 700; }
    .qty { text-align: center; font-weight: 700; }
    .invoice { font-weight: 700; }
    .footerTotals td { background: #edf4f2; border-top: 2px solid #255f54; font-weight: 700; }
    .footerTotals .salesTotal { background: #255f54; color: #fff; }
    .footer { display: flex; justify-content: space-between; gap: 10mm; margin-top: 4mm; padding-top: 2mm; border-top: 1px solid #d8e0de; color: #78848e; font-size: 7px; }
    @media print { .screen-actions { display: none; } }
  </style>
</head>
<body>
  <div class="screen-actions">
    <button onclick="window.print()">Tipărire / Salvare PDF</button>
    <button onclick="window.close()">Închide</button>
  </div>

  <div class="header">
    <div>
      <div class="company">TITAN EURO-COM SRL</div>
      <div class="muted">AllInFashion • raport intern de recepții și achiziții</div>
      <h1>RAPORT RECEPȚII / ACHIZIȚII</h1>
    </div>
    <div class="generated">
      <div>Generat: ${pdfEscape(generatedAt)}</div>
      <div>${totalInvoices} facturi • ${totalQty} buc.</div>
    </div>
  </div>

  <div class="filters">${filterChips}</div>

  <div class="summary">
    <div class="summaryCard"><span>Facturi</span><strong>${pdfNumber(totalInvoices, 0)}</strong></div>
    <div class="summaryCard"><span>Linii produse</span><strong>${pdfNumber(totalLines, 0)}</strong></div>
    <div class="summaryCard"><span>Cantitate totală</span><strong>${pdfNumber(totalQty, 0)} buc.</strong></div>
    <div class="summaryCard"><span>Achiziție netă</span><strong>${pdfNumber(purchaseNetRon)} RON</strong></div>
    <div class="summaryCard"><span>Achiziție brută</span><strong>${pdfNumber(purchaseGrossRon)} RON</strong></div>
    <div class="summaryCard sales"><span>Valoare vânzare actuală</span><strong>${pdfNumber(salesGrossRon)} RON</strong></div>
  </div>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Factura</th>
        <th>Furnizor</th>
        <th>Gestiune</th>
        <th>Data fact. / recep.</th>
        <th>Monedă</th>
        <th>Valoare netă</th>
        <th>Total factură</th>
        <th>Valoare vânzare actuală</th>
        <th>Buc.</th>
        <th>Stare</th>
        <th>Plată</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows || `<tr><td colspan="12" style="padding:16px;text-align:center;">Nu există recepții pentru filtrele selectate.</td></tr>`}
    </tbody>
    <tfoot>
      <tr class="footerTotals">
        <td colspan="8">TOTAL FILTRAT</td>
        <td class="money salesTotal">${pdfNumber(salesGrossRon)} RON</td>
        <td class="qty">${pdfNumber(totalQty, 0)}</td>
        <td>${pdfNumber(totalInvoices, 0)} facturi</td>
        <td></td>
      </tr>
    </tfoot>
  </table>

  <div class="footer">
    <span>Filtrele din AllInFashion sunt aplicate direct raportului.</span>
    <span>Valorile de achiziție din sumar sunt convertite în RON cu cursul salvat pe fiecare recepție.</span>
  </div>
</body>
</html>`;
}

function receptionLookupKey(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function receptionRowColorCode(row: any, draft: any) {
  return String(
    draft?.colorCode || draft?.color_code || draft?.supplierColorCode || draft?.supplier_color_code ||
    row?.supplier_color_code || row?.normalized?.colorCode || row?.normalized?.color_code ||
    row?.normalized?.supplierColorCode || row?.normalized?.supplier_color_code || ""
  ).trim();
}

function receptionRawColorName(row: any) {
  const raw = row?.raw && typeof row.raw === "object" ? row.raw : {};
  const wanted = new Set(["color", "colour", "culoare", "szin", "szin_nev", "color_name", "colour_name", "denumire_culoare"]);
  for (const [key, value] of Object.entries(raw)) {
    if (!wanted.has(receptionLookupKey(key))) continue;
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function receptionResolvedColorName(row: any, draft: any, meta?: AifMeta | null) {
  const directCandidates = [
    draft?.colorName, draft?.color_name, draft?.supplierColorName, draft?.supplier_color_name,
    row?.normalized?.colorName, row?.normalized?.color_name,
    row?.normalized?.supplierColorName, row?.normalized?.supplier_color_name,
    receptionRawColorName(row),
  ];
  for (const candidate of directCandidates) {
    const value = String(candidate ?? "").trim();
    if (value) return value;
  }

  const colorCode = receptionRowColorCode(row, draft);
  if (!colorCode || !meta) return "";
  const colorKey = receptionLookupKey(colorCode);

  const brandKeys = new Set(
    [
      draft?.brandId, draft?.brand_id, draft?.brandCode, draft?.brand_code, draft?.brandName, draft?.brand_name,
      row?.normalized?.brandId, row?.normalized?.brand_id, row?.normalized?.brandCode, row?.normalized?.brand_code,
      row?.normalized?.brandName, row?.normalized?.brand_name,
    ]
      .map(receptionLookupKey)
      .filter(Boolean)
  );

  const mappings: any[] = ((meta as any)?.brandColorCodes || []).filter((mapping: any) =>
    receptionLookupKey(mapping?.color_code ?? mapping?.colorCode) === colorKey
  );

  const mappingName = (mapping: any) => String(
    mapping?.color_name_hu ?? mapping?.colorNameHu ??
    mapping?.color_name_ro ?? mapping?.colorNameRo ??
    mapping?.color_name_en ?? mapping?.colorNameEn ??
    mapping?.color_name ?? mapping?.colorName ?? ""
  ).trim();

  if (brandKeys.size) {
    const exact = mappings.find((mapping: any) => {
      const keys = [mapping?.brand_id, mapping?.brandId, mapping?.brand_code, mapping?.brandCode, mapping?.brand_name, mapping?.brandName]
        .map(receptionLookupKey)
        .filter(Boolean);
      return keys.some((key: string) => brandKeys.has(key));
    });
    const name = exact ? mappingName(exact) : "";
    if (name) return name;
  }

  const uniqueNames = Array.from(new Set(mappings.map(mappingName).filter(Boolean)));
  if (uniqueNames.length === 1) return uniqueNames[0];

  const colorType = ((meta as any)?.colorTypes || []).find((item: any) =>
    receptionLookupKey(item?.code) === colorKey
  );
  return String(
    colorType?.name_hu ?? colorType?.nameHu ?? colorType?.name_ro ?? colorType?.nameRo ?? colorType?.name ?? ""
  ).trim();
}


function receptionColorSwatch(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return "#64748b";
  if (/^#[0-9a-f]{3,8}$/i.test(raw)) return raw;
  const key = receptionLookupKey(raw);
  const palette: Record<string, string> = {
    negru: "#111827", fekete: "#111827", black: "#111827",
    alb: "#f8fafc", alba: "#f8fafc", feher: "#f8fafc", white: "#f8fafc",
    rosu: "#ef4444", rosie: "#ef4444", piros: "#ef4444", red: "#ef4444",
    albastru: "#3b82f6", kek: "#3b82f6", blue: "#3b82f6",
    verde: "#22c55e", zold: "#22c55e", green: "#22c55e",
    galben: "#facc15", sarga: "#facc15", yellow: "#facc15",
    portocaliu: "#f97316", narancs: "#f97316", orange: "#f97316",
    mov: "#8b5cf6", violet: "#8b5cf6", purple: "#8b5cf6", lila: "#8b5cf6",
    roz: "#ec4899", pink: "#ec4899",
    gri: "#94a3b8", szurke: "#94a3b8", gray: "#94a3b8", grey: "#94a3b8",
    maro: "#92400e", barna: "#92400e", brown: "#92400e",
    bej: "#d6c5a1", beige: "#d6c5a1",
    bleumarin: "#172554", navy: "#172554",
    turcoaz: "#14b8a6", turquoise: "#14b8a6",
    auriu: "#d4af37", gold: "#d4af37",
    argintiu: "#cbd5e1", silver: "#cbd5e1",
    antracit: "#374151", anthracite: "#374151",
    denim: "#496a9b",
  };
  if (palette[key]) return palette[key];
  for (const [name, color] of Object.entries(palette)) {
    if (key.includes(name)) return color;
  }
  return "#64748b";
}

function statusText(s?: string | null) {
  const v = String(s || "").toLowerCase();
  if (v === "draft") return "Vázlat";
  if (v === "parsed") return "Ellenőrizve";
  if (v === "needs_review") return "Ellenőrzés szükséges";
  if (v === "review") return "Folyamatban";
  if (v === "committed") return "Készletre véve";
  if (v === "ignored") return "Kihagyva";
  if (v === "cancelled") return "Törölve";
  return s || "-";
}

function receptionStatusBadgeClass(s?: string | null) {
  const v = String(s || "").toLowerCase();
  if (v === "committed") {
    return "border-[#108D8B] bg-[#108D8B] text-white";
  }
  if (v === "needs_review") {
    return "border-amber-200/35 bg-amber-500/14 text-amber-50";
  }
  if (v === "cancelled") {
    return "border-rose-200/35 bg-rose-500/14 text-rose-50";
  }
  return "border-white/14 bg-white/[0.06] text-white/78";
}

function receptionRowErrorMessages(row: any) {
  const source = Array.isArray(row?.error_messages)
    ? row.error_messages
    : row?.error_messages
      ? [row.error_messages]
      : [];
  return source.map((value: unknown) => String(value || "").trim()).filter(Boolean);
}

function receptionRowHasActiveError(row: any) {
  return row?.status !== 'committed' && row?.status !== 'ignored'
    && (row?.status === 'error' || receptionRowErrorMessages(row).length > 0);
}

function stripReceptionRowErrorPrefix(message: unknown) {
  return String(message || "")
    .replace(/^A\(z\)\s+\d+\.\s+terméksor készletre vétele nem sikerült:\s*/i, "")
    .replace(/^A\s+\d+\.\s+terméksor készletre vétele nem sikerült:\s*/i, "")
    .trim();
}

function receptionRowBarcode(row: any) {
  const normalized = row?.normalized || {};
  const raw = row?.raw || {};
  return String(
    normalized.barcode ||
    normalized.ean ||
    normalized.ean13 ||
    normalized.supplierBarcode ||
    normalized.supplier_barcode ||
    raw.BARCODE ||
    raw.Barcode ||
    raw.barcode ||
    raw.EAN ||
    raw.EAN13 ||
    ""
  ).trim();
}

function humanReceptionRowError(message: unknown, row?: any) {
  const clean = stripReceptionRowErrorPrefix(message);
  const barcode = receptionRowBarcode(row);

  if (/ugyanahhoz a modellhez és mérethez tartozik, de a szín eltér/i.test(clean)) {
    return clean;
  }
  if (/vonalk[oó]d.*m[aá]r egy m[aá]sik vari[aá]nshoz tartozik/i.test(clean) || /barcode[_\s-]*conflict/i.test(clean)) {
    return barcode
      ? `A ${barcode} vonalkód már egy másik termékvariánshoz tartozik. Ennél a sornál ezért nem engedhető a készletre vétel.`
      : "A vonalkód már egy másik termékvariánshoz tartozik. Ennél a sornál ezért nem engedhető a készletre vétel.";
  }
  if (/m[eé]ret.*hi[aá]nyzik|variant_size_required|size.*required/i.test(clean)) {
    return "A termék mérete hiányzik, ezért a rendszer nem tudja biztonságosan azonosítani a variánst.";
  }
  if (/qty must be > 0/i.test(clean)) {
    return "A darabszám hibás. A készletre vételhez legalább 1 db szükséges.";
  }
  if (/duplicate key|unique constraint|23505/i.test(clean)) {
    return "Egy egyedi azonosító már használatban van egy másik terméknél. Ellenőrizd a vonalkódot, termékkódot és a méretet.";
  }
  if (/stock cannot go negative|k[eé]szlet.*negat/i.test(clean)) {
    return "A művelet negatív készletet eredményezne, ezért a rendszer leállította a sort.";
  }
  if (/model\/product code missing|product.*code.*missing/i.test(clean)) {
    return "Hiányzik a termék- vagy modellkód, ezért a sor nem azonosítható.";
  }
  if (/product name\/title missing|title.*missing/i.test(clean)) {
    return "Hiányzik a terméknév.";
  }
  return clean || "A terméksort a rendszer nem tudta készletre venni.";
}

function receptionRowErrorTitle(row: any) {
  const joined = receptionRowErrorMessages(row).join(" ");
  if (/szín eltér|szin elter|régi szín maradjon|regi szin maradjon/i.test(joined)) return "Szín egyeztetés szükséges";
  if (/vonalk[oó]d|barcode/i.test(joined)) return "Vonalkód ütközés";
  if (/m[eé]ret|size/i.test(joined)) return "Méret probléma";
  if (/duplicate|unique|23505/i.test(joined)) return "Duplikált azonosító";
  if (/k[eé]szlet|stock/i.test(joined)) return "Készlet probléma";
  return "A sor nem vehető készletre";
}

function tvaModeText(s?: string | null) {
  const v = String(s || "").toLowerCase();
  if (v === "without_tva") return "preturi fara TVA";
  if (v === "with_tva") return "preturi cu TVA inclus";
  if (v === "no_tva") return "fara TVA";
  return s || "-";
}

function rowDraftValue(row: any, drafts: Record<string, Record<string, unknown>>) {
  if (!row || row.status === "ignored") return 0;
  const draft = drafts[row.id] || row.normalized || {};
  const qty = n((draft as any).qty ?? row.qty ?? (row.normalized || {}).qty);
  const buyPrice = n((draft as any).buyPrice ?? row.buy_price ?? (row.normalized || {}).buyPrice);
  return qty * buyPrice;
}

function receptionRowMoveMeta(row: any, drafts: Record<string, Record<string, unknown>>) {
  const draft: any = drafts[row?.id] || row?.normalized || {};
  const move = draft?.receptionMove || row?.normalized?.receptionMove;
  return move && typeof move === "object" ? move : null;
}

function receptionFinancialsFromEnteredAmount(amount: unknown, mode: unknown, rateValue: unknown) {
  const entered = n(amount);
  const modeValue = String(mode || "no_tva");
  const rate = Math.max(0, n(rateValue));
  if (modeValue === "without_tva") {
    const net = entered;
    const vat = net * (rate / 100);
    return { entered, net, vat, gross: net + vat };
  }
  if (modeValue === "with_tva") {
    const gross = entered;
    const factor = 1 + rate / 100;
    const net = factor > 0 ? gross / factor : gross;
    return { entered, net, vat: gross - net, gross };
  }
  return { entered, net: entered, vat: 0, gross: entered };
}

function receptionBalance(
  item: any,
  rows: any[],
  drafts: Record<string, Record<string, unknown>>,
  headerDraft?: Record<string, string>,
) {
  const shipping = n(headerDraft?.shippingCost ?? item?.shipping_cost);
  const tvaRate = n(headerDraft?.tvaRate ?? item?.tva_rate);
  const tvaMode = String(headerDraft?.tvaMode ?? item?.tva_mode ?? "no_tva");
  const fallbackEnteredAmount = tvaMode === "without_tva"
    ? (item?.invoice_net ?? item?.invoice_gross)
    : (item?.invoice_gross ?? item?.invoice_net);
  const enteredInvoiceAmount = n(headerDraft?.invoiceGross ?? fallbackEnteredAmount);
  const invoiceFinancials = receptionFinancialsFromEnteredAmount(enteredInvoiceAmount, tvaMode, tvaRate);

  let rowsValue = 0;
  let movedRowsValue = 0;
  let movedRowsCount = 0;
  let movedQty = 0;
  for (const row of rows || []) {
    const value = rowDraftValue(row, drafts);
    rowsValue += value;
    if (row?.status !== "ignored" && receptionRowMoveMeta(row, drafts)) {
      movedRowsValue += value;
      movedRowsCount += 1;
      const draft: any = drafts[row.id] || row.normalized || {};
      movedQty += n(draft?.qty ?? row?.qty ?? row?.normalized?.qty);
    }
  }

  const originalRowsValue = rowsValue - movedRowsValue;
  const comparableRowsValue = originalRowsValue + shipping;
  const invoiceComparableValue = tvaMode === "without_tva" ? invoiceFinancials.net : invoiceFinancials.gross;
  const diff = invoiceComparableValue - comparableRowsValue;
  const absDiff = Math.abs(diff);
  const isOk = absDiff < 0.01;
  const isSmallDifference = !isOk && absDiff <= 1;
  const isMissing = diff > 0;
  const status = isOk ? "Egyezik" : isSmallDifference ? "Kis eltérés" : isMissing ? "Hiányzik a sorokból" : "Túllépés";
  const badgeClassName = isOk
    ? "border-[#69d7d0]/40 bg-[#2a8d8b]/20 text-[#eaffff]"
    : isSmallDifference
      ? "border-amber-200/36 bg-amber-400/12 text-amber-50"
      : "border-rose-200/34 bg-rose-500/14 text-rose-50";
  const ledClassName = isOk
    ? "bg-[#54d5ca] shadow-[0_0_10px_rgba(84,213,202,0.72)]"
    : isSmallDifference
      ? "bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.72)]"
      : "bg-rose-400 shadow-[0_0_12px_rgba(248,113,113,0.85)]";
  const invoiceAmountLabel = tvaMode === "without_tva"
    ? "Számla nettó"
    : tvaMode === "with_tva"
      ? "Számla bruttó"
      : "Számla összege";

  return {
    enteredInvoiceAmount,
    invoiceAmountLabel,
    invoiceNet: invoiceFinancials.net,
    invoiceVat: invoiceFinancials.vat,
    invoiceGross: invoiceFinancials.gross,
    rowsValue,
    originalRowsValue,
    movedRowsValue,
    movedRowsCount,
    movedQty,
    comparableRowsValue,
    shipping,
    tvaRate,
    tvaMode,
    tvaValue: invoiceFinancials.vat,
    diff,
    absDiff,
    status,
    isOk,
    isSmallDifference,
    isMissing,
    badgeClassName,
    ledClassName,
  };
}

function SectionTitle(props: { title: string; icon?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className={sectionHeader}>
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-white/40">AllInFashion</p>
        <h2 className="mt-1 flex items-center gap-2 text-base font-normal text-white">
          {props.icon}
          <span>{props.title}</span>
        </h2>
      </div>
      {props.right}
    </div>
  );
}

function pdfEscape(v: unknown) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function fileSafe(v: unknown) {
  return String(v ?? "receptie")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "receptie";
}

function pdfNumber(v: unknown, digits = 2) {
  const x = n(v);
  return x.toLocaleString("ro-RO", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function pdfDate(v?: string | null) {
  const s = dateOnly(v);
  return s || "-";
}

function rowDraft(row: any, drafts: Record<string, Record<string, unknown>>) {
  return { ...(row?.normalized || {}), ...(drafts[row?.id] || {}) } as any;
}

function rowSku(row: any, draft: any) {
  return cell(row?.supplier_product_code || draft.supplierProductCode || draft.modelCode || row?.supplier_variant_code || draft.supplierVariantCode);
}

function rowSnCod(row: any, draft: any) {
  return cell(
    row?.sn_cod ||
    draft?.snCod ||
    draft?.sn_cod ||
    row?.normalized?.snCod ||
    row?.normalized?.sn_cod
  );
}

function rowTitle(row: any, draft: any) {
  const name = cell(draft.titleRo || draft.productName || row?.supplier_product_code);
  const color = String(draft.colorName || row?.supplier_color_code || "").trim();
  const size = String(draft.size || row?.supplier_size || "").trim();
  const suffix = [color, size].filter(Boolean).join(" / ");
  return suffix ? `${name} - ${suffix}` : name;
}

function buildOfficialReceptionHtml(detail: AifReceptionDetail, drafts: Record<string, Record<string, unknown>> = {}, salesSettings: SalesTvaSettings = DEFAULT_SALES_TVA_SETTINGS) {
  const item: any = detail.item || {};
  const rows = (detail.rows || []).filter((row: any) => row.status !== "ignored");
  const currency = String(item.currency_code || "").toUpperCase() || "RON";
  const rate = n(item.exchange_rate_to_ron) || 1;
  const shipping = n(item.shipping_cost);
  const shippingRon = shipping * rate;
  const salesTva = normalizeSalesTvaSettings(salesSettings);
  const salesTvaText = salesTvaLabel(salesTva);

  const baseLines = rows.map((row: any) => {
    const draft = rowDraft(row, drafts);
    const qty = n(draft.qty ?? row.qty);
    const price = n(draft.buyPrice ?? row.buy_price ?? draft.buyPriceOriginal);
    const priceRon = price * rate;
    // Nyomtatáskor is a felületen használt aktuális, mentett eladási ár érvényes.
    const sellPriceRon = rowSellGrossPriceRon(row, draft, salesTva);
    const sellValueRon = qty * sellPriceRon;
    const value = qty * price;
    return { row, draft, qty, price, priceRon, sellPriceRon, sellValueRon, value };
  });

  const totalValue = baseLines.reduce((sum, x) => sum + x.value, 0);
  const lines = baseLines.map((x) => {
    const share = totalValue > 0 ? x.value / totalValue : 0;
    const transportRonTotal = shippingRon * share;
    const transportPerUnitRon = x.qty > 0 ? transportRonTotal / x.qty : 0;
    const costPerUnitRon = x.priceRon + transportPerUnitRon;
    const valueRon = costPerUnitRon * x.qty;
    return { ...x, transportPerUnitRon, costPerUnitRon, valueRon };
  });

  const totalQty = lines.reduce((sum, x) => sum + x.qty, 0);
  const totalRon = lines.reduce((sum, x) => sum + x.valueRon, 0);
  const totalSellRon = lines.reduce((sum, x) => sum + x.sellValueRon, 0);
  const avizNumber = String(item.aviz_number || item.avizNumber || "").trim() || "-";
  const nrIntern = `REC-${String(item.invoice_number || item.id || "").replace(/[^a-zA-Z0-9-]+/g, "").slice(0, 18) || "-"}`;
  const title = `Receptie ${item.invoice_number || nrIntern}`;
  const today = new Date().toLocaleDateString("ro-RO");

  const tableRows = lines.map((x) => `
    <tr>
      <td>${pdfEscape(rowTitle(x.row, x.draft))}</td>
      <td>${pdfEscape(rowSku(x.row, x.draft))}</td>
      <td>${pdfEscape(rowSnCod(x.row, x.draft))}</td>
      <td class="num">${pdfNumber(x.qty, 0)}</td>
      <td class="num">${pdfNumber(x.price)}</td>
      <td class="num">${pdfNumber(x.priceRon)}</td>
      <td class="num">${pdfNumber(x.transportPerUnitRon)}</td>
      <td class="num">${pdfNumber(x.costPerUnitRon)}</td>
      <td class="num">${pdfNumber(x.sellPriceRon)}</td>
      <td class="num">${pdfEscape(salesTvaShort(salesTva))}</td>
      <td class="num">${pdfNumber(x.value)}</td>
      <td class="num">${pdfNumber(x.valueRon)}</td>
      <td class="num">${pdfNumber(x.sellValueRon)}</td>
    </tr>`).join("");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${pdfEscape(title)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #111827; background: #fff; font-family: Arial, Helvetica, sans-serif; font-size: 10px; }
    .doc { width: 100%; }
    .header { display: grid; grid-template-columns: 1.25fr 1fr; gap: 16px; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 10px; }
    .company { font-size: 10px; line-height: 1.45; }
    .company-name { font-size: 15px; letter-spacing: .04em; text-transform: uppercase; margin-bottom: 3px; }
    .title { text-align: right; }
    .title h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: .05em; text-transform: uppercase; }
    .title .nr { font-size: 12px; }
    .meta { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-bottom: 10px; }
    .box { border: 1px solid #9ca3af; border-radius: 4px; padding: 5px 6px; min-height: 34px; }
    .box .label { color: #6b7280; text-transform: uppercase; font-size: 8px; letter-spacing: .05em; margin-bottom: 2px; }
    .box .value { font-size: 10px; }
    .box .value.uit { font-weight: 700; letter-spacing: .035em; overflow-wrap: anywhere; }
    .note { border: 1px solid #d1d5db; background: #f9fafb; padding: 6px 8px; margin: 8px 0 10px; line-height: 1.35; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    thead { display: table-header-group; }
    tfoot { display: table-row-group; }
    th { background: #111827; color: #fff; font-weight: 400; text-transform: uppercase; font-size: 8px; letter-spacing: .03em; padding: 5px 4px; border: 1px solid #111827; }
    td { padding: 4px; border: 1px solid #d1d5db; vertical-align: top; font-size: 9px; line-height: 1.25; overflow-wrap: anywhere; }
    .num { text-align: right; white-space: nowrap; }
    .totals td { font-size: 10px; border-top: 2px solid #111827; background: #f3f4f6; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 18px; margin-top: 18px; font-size: 10px; }
    .sig { padding-top: 22px; border-top: 1px solid #111827; }
    .footer { margin-top: 10px; color: #6b7280; font-size: 8px; display: flex; justify-content: space-between; }
    .screen-actions { margin: 0 0 10px; display: flex; gap: 8px; }
    .screen-actions button { border: 1px solid #111827; background: #111827; color: #fff; border-radius: 6px; padding: 7px 10px; cursor: pointer; }
    @media print { .screen-actions { display: none; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="screen-actions">
    <button onclick="window.print()">Tiparire / Salvare PDF</button>
    <button onclick="window.close()">Inchide</button>
  </div>
  <div class="doc">
    <div class="header">
      <div class="company">
        <div class="company-name">SC TITAN EURO-COM SRL</div>
        <div>Cod Fiscal: RO17495362</div>
        <div>Nr. Reg. Com.: J19/420/2005</div>
        <div>Miercurea Ciuc, Jud. Harghita, Str. Mihail Sadoveanu 33/c/17</div>
      </div>
      <div class="title">
        <h1>Receptie marfa</h1>
        <div class="nr">Aviz: ${pdfEscape(avizNumber)}</div>
        <div>Data recepției: ${pdfEscape(pdfDate(item.reception_date) || today)}</div>
      </div>
    </div>

    <div class="meta">
      <div class="box"><div class="label">Furnizor</div><div class="value">${pdfEscape(item.supplier_name || "-")}</div></div>
      <div class="box"><div class="label">Factura</div><div class="value">${pdfEscape(item.invoice_number || "-")}</div></div>
      <div class="box"><div class="label">Aviz</div><div class="value">${pdfEscape(avizNumber)}</div></div>
      <div class="box"><div class="label">Cod UIT</div><div class="value uit">${pdfEscape(item.uit_code || item.uitCode || "-")}</div></div>
      <div class="box"><div class="label">Data factura</div><div class="value">${pdfEscape(pdfDate(item.invoice_date))}</div></div>
      <div class="box"><div class="label">Data recepției</div><div class="value">${pdfEscape(pdfDate(item.reception_date) || today)}</div></div>
      <div class="box"><div class="label">Gestiune</div><div class="value">${pdfEscape(item.location_name || "-")}</div></div>
      <div class="box"><div class="label">Deviza factura</div><div class="value">${pdfEscape(currency)}</div></div>
      <div class="box"><div class="label">Curs RON</div><div class="value">${pdfNumber(rate, 4)}</div></div>
      <div class="box"><div class="label">Transport ${pdfEscape(currency)}</div><div class="value">${pdfNumber(shipping)}</div></div>
      <div class="box"><div class="label">Transport RON</div><div class="value">${pdfNumber(shippingRon)}</div></div>
    </div>

    <div class="note">Repartizare transport: proportional dupa valoarea liniei. TVA achizitie: ${pdfEscape(tvaModeText(item.tva_mode))}. Pret vanzare: ${pdfEscape(salesTvaText)}, moneda ${pdfEscape(salesTva.sellPriceCurrency)}. Prețuri de vânzare actuale; valorile de achiziție rămân cele din recepție. Document generat din AllInFashion.</div>

    <table>
      <colgroup>
        <col style="width: 22%" />
        <col style="width: 8%" />
        <col style="width: 7%" />
        <col style="width: 4%" />
        <col style="width: 7%" />
        <col style="width: 7%" />
        <col style="width: 6%" />
        <col style="width: 7%" />
        <col style="width: 7%" />
        <col style="width: 5%" />
        <col style="width: 7%" />
        <col style="width: 7%" />
        <col style="width: 6%" />
      </colgroup>
      <thead>
        <tr>
          <th>Denumire</th>
          <th>SKU</th>
          <th>S/N/COD</th>
          <th>Cant.</th>
          <th>Pret ${pdfEscape(currency)}</th>
          <th>Pret RON</th>
          <th>Tr/db RON</th>
          <th>Cost/db RON</th>
          <th>Vanzare/db RON</th>
          <th>TVA</th>
          <th>Val ${pdfEscape(currency)}</th>
          <th>Cost RON</th>
          <th>Val. vanzare RON</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows || `<tr><td colspan="13" style="text-align:center;padding:18px;">Nu exista linii de receptie.</td></tr>`}
      </tbody>
      <tfoot>
        <tr class="totals">
          <td colspan="3">TOTAL</td>
          <td class="num">${pdfNumber(totalQty, 0)}</td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
          <td class="num">${pdfNumber(totalValue)}</td>
          <td class="num">${pdfNumber(totalRon)}</td>
          <td class="num">${pdfNumber(totalSellRon)}</td>
        </tr>
      </tfoot>
    </table>

    <div class="signatures">
      <div class="sig">Responsabil gestiune</div>
      <div class="sig">Semnatura</div>
      <div class="sig">Data</div>
    </div>

    <div class="footer">
      <span>SC TITAN EURO-COM SRL - receptie marfa</span>
      <span>Generat: ${pdfEscape(today)}</span>
    </div>
  </div>
</body>
</html>`;
}

function openOfficialReceptionPdf(detail: AifReceptionDetail, drafts: Record<string, Record<string, unknown>> = {}, salesSettings: SalesTvaSettings = DEFAULT_SALES_TVA_SETTINGS) {
  const fileName = `receptie_${fileSafe((detail.item as any)?.invoice_number || (detail.item as any)?.id)}.pdf`;
  const html = buildOfficialReceptionHtml(detail, drafts, salesSettings).replace(
    "</head>",
    `<script>
      document.title=${JSON.stringify(fileName)};
      window.addEventListener('load', function () {
        setTimeout(function () {
          try { window.focus(); window.print(); } catch (e) {}
        }, 450);
      });
    </script></head>`
  );

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank", "width=1200,height=850,scrollbars=yes,resizable=yes");

  if (!w) {
    URL.revokeObjectURL(url);
    throw new Error("Browserul a blocat fereastra PDF. Permite ferestre pop-up pentru aceasta pagina.");
  }

  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function normPdfKey(v: unknown) {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function categoryPdfLabel(value: unknown, categories?: any[]) {
  const raw = String(value ?? "").trim();
  if (!raw) return "-";
  const key = normPdfKey(raw);
  const found = (categories || []).find((c) => {
    const aliases = Array.isArray(c.aliases) ? c.aliases : [];
    return [c.id, c.code, c.name_ro, c.name_hu, c.name, ...aliases]
      .filter(Boolean)
      .some((x) => normPdfKey(x) === key);
  });
  return found ? String(found.name_hu || found.name_ro || found.name || found.code || raw) : raw;
}

function genderPdfLabel(value: unknown, genderTypes?: any[]) {
  const raw = String(value ?? "").trim();
  if (!raw) return "-";
  const key = normPdfKey(raw);
  const found = (genderTypes || []).find((g) => {
    const aliases = Array.isArray(g.aliases) ? g.aliases : [];
    return [g.code, g.name, ...aliases]
      .filter(Boolean)
      .some((x) => normPdfKey(x) === key);
  });
  return found ? String(found.name || raw) : raw;
}

function checkRowData(
  row: any,
  draft: any,
  salesSettings: SalesTvaSettings = DEFAULT_SALES_TVA_SETTINGS,
) {
  const qty = n(draft.qty ?? row?.qty ?? row?.normalized?.qty);
  // Az aktuális ár hiányzó receptiókori ár mellett is nyomtatható.
  const grossSellPrice = rowSellGrossPriceRon(row, draft, salesSettings);
  const sellPriceRon = grossSellPrice > 0 ? grossSellPrice : null;
  const lineValueRon = sellPriceRon === null ? null : qty * sellPriceRon;
  const imageUrl = String(
    draft.imageUrl ||
    draft.image_url ||
    row?.normalized?.imageUrl ||
    row?.normalized?.image_url ||
    ""
  ).trim();

  return {
    code: rowSku(row, draft),
    barcode: cell(receptionRowBarcode(row)),
    title: cell(draft.titleRo || draft.productName || row?.normalized?.titleRo || row?.supplier_product_code),
    brand: cell(draft.brandName || draft.brandCode || row?.normalized?.brandName || row?.normalized?.brandCode),
    color: cell(draft.colorName || row?.normalized?.colorName || row?.supplier_color_code),
    size: cell(row?.supplier_size || draft.size || row?.normalized?.size),
    qty,
    imageUrl,
    sellPriceRon,
    lineValueRon,
  };
}

function buildReceptionVerificationHtml(
  detail: AifReceptionDetail,
  drafts: Record<string, Record<string, unknown>> = {},
  salesSettings: SalesTvaSettings = DEFAULT_SALES_TVA_SETTINGS,
) {
  const item: any = detail.item || {};
  const rows = (detail.rows || []).filter((row: any) => row.status !== "ignored");
  const salesTva = normalizeSalesTvaSettings(salesSettings);
  const title = `Fisa verificare marfa ${item.invoice_number || item.id || ""}`;
  const today = new Date().toLocaleDateString("ro-RO");
  const avizNumber = String(item.aviz_number || item.avizNumber || "").trim() || "-";

  const preparedRows = rows.map((row: any, index: number) => {
    const draft = rowDraft(row, drafts);
    return { index, row, draft, data: checkRowData(row, draft, salesTva) };
  });

  const totalQty = preparedRows.reduce((sum, itemRow) => sum + itemRow.data.qty, 0);
  const totalValueRon = preparedRows.reduce(
    (sum, itemRow) => sum + (itemRow.data.lineValueRon ?? 0),
    0,
  );
  const missingPrices = preparedRows.filter((itemRow) => itemRow.data.sellPriceRon === null).length;

  const lines = preparedRows.map(({ index, data }) => {
    const image = data.imageUrl
      ? `<img class="img" src="${pdfEscape(data.imageUrl)}" alt="" />`
      : `<div class="img empty">Fără foto</div>`;

    const unitPrice = data.sellPriceRon === null ? "-" : pdfNumber(data.sellPriceRon);
    const lineValue = data.lineValueRon === null ? "-" : pdfNumber(data.lineValueRon);

    return `
      <tr>
        <td class="center">${index + 1}</td>
        <td>
          <div class="product">
            ${image}
            <div class="productInfo">
              <strong>${pdfEscape(data.title)}</strong>
              <div class="productMeta">
                <div class="productMetaRow">
                  <span><b>Marcă:</b> ${pdfEscape(data.brand)}</span>
                  <span><b>Culoare:</b> ${pdfEscape(data.color)}</span>
                </div>
                <div class="productMetaSize"><span><b>Mărime:</b> ${pdfEscape(data.size)}</span></div>
              </div>
            </div>
          </div>
        </td>
        <td class="code codeEmphasis">${pdfEscape(data.code)}</td>
        <td class="code codeEmphasis">${pdfEscape(data.barcode)}</td>
        <td class="center">buc.</td>
        <td class="qty">${pdfNumber(data.qty, 0)}</td>
        <td class="checkCell"><span class="checkBox" aria-hidden="true"></span></td>
        <td class="money">${unitPrice}</td>
        <td class="money value">${lineValue}</td>
      </tr>`;
  }).join("");

  return `<!doctype html>
<html lang="ro">
<head>
  <meta charset="utf-8" />
  <title>${pdfEscape(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    html, body { width: 100%; max-width: 100%; margin: 0; padding: 0; background: #fff; color: #172033; overflow: visible; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

    .screen-actions { margin: 0 0 8px; display: flex; gap: 8px; }
    .screen-actions button { border: 1px solid #172033; background: #172033; color: #fff; border-radius: 6px; padding: 7px 10px; cursor: pointer; }

    .top {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(74mm, .95fr);
      gap: 8mm;
      align-items: start;
      padding-bottom: 4.5mm;
      border-bottom: 2px solid #255f54;
    }
    .company { color: #183d36; font-size: 17px; font-weight: 700; letter-spacing: .03em; }
    .staffTag { margin-top: 2.5mm; color: #667382; font-size: 9px; line-height: 1.4; }

    .docBox { border: 1px solid #b9c7c4; border-radius: 3mm; overflow: hidden; }
    .docBox h3 { margin: 0; padding: 2.2mm 3mm; background: #255f54; color: #fff; font-size: 9px; letter-spacing: .09em; text-transform: uppercase; }
    .docBoxBody { padding: 2.4mm 3mm; background: #f5f8f7; }
    .docLine { display: flex; justify-content: space-between; gap: 5mm; padding: 1.1mm 0; border-bottom: 1px solid #d8e0de; }
    .docLine:last-child { border-bottom: 0; }
    .docLine span { color: #667382; }
    .docLine strong { max-width: 48mm; text-align: right; color: #172033; overflow-wrap: anywhere; }

    .title { padding: 4.5mm 0 2.8mm; text-align: center; }
    .eyebrow { color: #255f54; font-size: 8.5px; font-weight: 700; letter-spacing: .15em; text-transform: uppercase; }
    h1 { margin: 1.3mm 0 0; font-size: 19px; line-height: 1.15; letter-spacing: .02em; }
    .subtitle { margin-top: 1.5mm; color: #526070; font-size: 9px; }

    .flowSection { margin-top: 2.5mm; border: 1px solid #d8e1e5; border-radius: 2.5mm; overflow: hidden; }
    .flowHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 5mm;
      padding: 2.4mm 3mm;
      background: #ecfdf9;
      border-top: 3px solid #14b8a6;
      border-bottom: 1px solid #d8e1e5;
      color: #0f5f59;
    }
    .flowHeader div { display: grid; gap: .7mm; }
    .flowHeader strong { font-size: 10px; letter-spacing: .09em; }
    .flowHeader span { font-size: 7.5px; color: #52716d; }
    .flowHeader b { font-size: 9px; white-space: nowrap; }

    table { width: 100%; max-width: 100%; border-collapse: collapse; table-layout: fixed; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th {
      background: #26384b;
      color: #fff;
      border: 1px solid #26384b;
      padding: 2.2mm 1.4mm;
      font-size: 7.7px;
      line-height: 1.2;
      text-transform: uppercase;
      text-align: left;
    }
    td {
      border: 1px solid #d4dcdf;
      padding: 1.7mm 1.4mm;
      font-size: 8.7px;
      line-height: 1.25;
      vertical-align: middle;
      overflow-wrap: anywhere;
    }
    tbody tr:nth-child(even) td { background: #f8fafb; }

    th:nth-child(1), td:nth-child(1) { width: 6mm; }
    th:nth-child(2), td:nth-child(2) { width: 58mm; }
    th:nth-child(3), td:nth-child(3) { width: 20mm; }
    th:nth-child(4), td:nth-child(4) { width: 24mm; }
    th:nth-child(5), td:nth-child(5) { width: 8mm; }
    th:nth-child(6), td:nth-child(6) { width: 9mm; }
    th:nth-child(7), td:nth-child(7) { width: 17mm; }
    th:nth-child(8), td:nth-child(8) { width: 19mm; }
    th:nth-child(9), td:nth-child(9) { width: 23mm; }

    thead th:nth-child(1),
    thead th:nth-child(3),
    thead th:nth-child(4),
    thead th:nth-child(5),
    thead th:nth-child(6),
    thead th:nth-child(7),
    thead th:nth-child(8),
    thead th:nth-child(9) { text-align: center; }

    .codeHeader { font-size: 8px; font-weight: 700; letter-spacing: .025em; }
    .center { text-align: center; }
    .qty { text-align: center; font-size: 11px; font-weight: 700; color: #255f54; }
    .code { font-family: "Courier New", monospace; font-size: 8.15px; line-height: 1.25; overflow-wrap: anywhere; }
    .codeEmphasis { text-align: center; font-weight: 700; color: #172033; letter-spacing: .01em; }
    .checkCell { text-align: center; }
    .checkBox { display: inline-block; width: 6.2mm; height: 6.2mm; border: 1.4px solid #334155; border-radius: 1.2mm; background: #fff; vertical-align: middle; }
    .money { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .value { font-weight: 700; color: #183d36; }

    .product { display: flex; align-items: center; gap: 2mm; min-width: 0; }
    .productInfo { min-width: 0; flex: 1; }
    .product strong { display: block; font-size: 9.3px; line-height: 1.22; color: #172033; }
    .productMeta { margin-top: 1mm; color: #435164; font-size: 7.8px; line-height: 1.28; }
    .productMetaRow { display: flex; flex-wrap: wrap; gap: .35mm 1.8mm; }
    .productMetaSize { margin-top: .55mm; }
    .productMeta span { white-space: nowrap; }
    .productMeta b { color: #1f3d37; font-weight: 700; }
    .img { width: 9mm; height: 11mm; flex: 0 0 auto; object-fit: contain; border: 1px solid #d4dcdf; border-radius: 1.5mm; background: #fff; }
    .img.empty { display: flex; align-items: center; justify-content: center; padding: 1mm; color: #9aa4ae; font-size: 5.5px; text-align: center; }

    tfoot td { background: #eef4f2; border-color: #b9c7c4; font-weight: 700; }
    tfoot .totalLabel { text-align: right; color: #183d36; letter-spacing: .08em; }
    tfoot .totalValue { background: #255f54; color: #fff; font-size: 11px; }

    .signoff {
      display: grid;
      grid-template-columns: 1.4fr .7fr;
      gap: 7mm;
      margin-top: 10mm;
      break-inside: avoid;
    }
    .signBox { border-top: 1px solid #667382; padding-top: 1.5mm; color: #667382; font-size: 8px; }
    .signBox strong { color: #255f54; }

    .footer {
      display: flex;
      justify-content: space-between;
      gap: 8mm;
      margin-top: 5mm;
      padding-top: 2.5mm;
      border-top: 1px solid #d7dfdd;
      color: #7b8793;
      font-size: 7.2px;
    }
    .valuationNote { margin-top: 1.5mm; color: #8a5b00; font-size: 7.5px; text-align: right; }

    @media print {
      .screen-actions { display: none; }
      body { width: auto; max-width: none; }
      .flowSection { overflow: visible; }
      table { width: 100% !important; max-width: 100% !important; }
    }
  </style>
</head>
<body>
  <div class="screen-actions">
    <button onclick="window.print()">Tipărire / Salvare PDF</button>
    <button onclick="window.close()">Închide</button>
  </div>

  <div class="top">
    <div>
      <div class="company">TITAN EURO-COM SRL</div>
      <div class="staffTag">Fișă internă pentru verificarea mărfii primite în gestiune.</div>
    </div>
    <div class="docBox">
      <h3>Datele verificării</h3>
      <div class="docBoxBody">
        <div class="docLine"><span>Furnizor</span><strong>${pdfEscape(item.supplier_name || "-")}</strong></div>
        <div class="docLine"><span>Factura</span><strong>${pdfEscape(item.invoice_number || "-")}</strong></div>
        <div class="docLine"><span>Aviz</span><strong>${pdfEscape(avizNumber)}</strong></div>
        <div class="docLine"><span>Data facturii</span><strong>${pdfEscape(pdfDate(item.invoice_date))}</strong></div>
        <div class="docLine"><span>Data recepției</span><strong>${pdfEscape(pdfDate(item.reception_date) || today)}</strong></div>
        <div class="docLine"><span>Gestiune</span><strong>${pdfEscape(item.location_name || "-")}</strong></div>
      </div>
    </div>
  </div>

  <div class="title">
    <div class="eyebrow">Verificare internă marfă</div>
    <h1>NOTA DE RECEPȚIE ȘI VERIFICARE MARFĂ</h1>
    <div class="subtitle">Cantități și prețuri de vânzare actuale • TVA ${pdfEscape(salesTvaShort(salesTva))}</div>
  </div>

  <section class="flowSection">
    <div class="flowHeader">
      <div>
        <strong>PRODUSE DE VERIFICAT</strong>
        <span>Bifează „Verificat” după controlul fizic al fiecărui produs.</span>
      </div>
      <b>${pdfNumber(totalQty, 0)} buc. · ${pdfNumber(totalValueRon)} RON</b>
    </div>

    <table>
      <thead>
        <tr>
          <th>Nr. crt.</th>
          <th>Denumirea produsului / varianta</th>
          <th class="codeHeader">Cod produs</th>
          <th class="codeHeader">Cod de bare</th>
          <th>U.M.</th>
          <th>Cant.</th>
          <th>Verificat</th>
          <th>P.U. RON</th>
          <th>Valoare RON</th>
        </tr>
      </thead>
      <tbody>
        ${lines || `<tr><td colspan="9" style="text-align:center;padding:18px;">Nu există produse de verificat.</td></tr>`}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="5" class="totalLabel">TOTAL</td>
          <td class="qty">${pdfNumber(totalQty, 0)}</td>
          <td></td>
          <td></td>
          <td class="money totalValue">${pdfNumber(totalValueRon)}</td>
        </tr>
      </tfoot>
    </table>
  </section>

  ${missingPrices ? `<div class="valuationNote">Atenție: ${missingPrices} poziții nu au preț de vânzare disponibil; totalul valoric include numai pozițiile evaluate.</div>` : ""}

  <div class="signoff">
    <div class="signBox"><strong>Verificat de:</strong> ____________________________________________</div>
    <div class="signBox"><strong>Data:</strong> __________________</div>
  </div>

  <div class="footer">
    <span>AllInFashion • fișă internă magazin</span>
    <span>${pdfEscape(item.invoice_number || "-")} • ${pdfEscape(pdfDate(item.reception_date) || today)}</span>
  </div>
</body>
</html>`;
}

function openReceptionVerificationPdf(
  detail: AifReceptionDetail,
  drafts: Record<string, Record<string, unknown>> = {},
  salesSettings: SalesTvaSettings = DEFAULT_SALES_TVA_SETTINGS,
) {
  const fileName = `verificare_marfa_${fileSafe((detail.item as any)?.invoice_number || (detail.item as any)?.id)}.pdf`;
  const html = buildReceptionVerificationHtml(detail, drafts, salesSettings).replace(
    "</head>",
    `<script>
      document.title=${JSON.stringify(fileName)};
      window.addEventListener('load', function () {
        setTimeout(function () {
          try { window.focus(); window.print(); } catch (e) {}
        }, 450);
      });
    </script></head>`
  );
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank", "width=1200,height=850,scrollbars=yes,resizable=yes");
  if (!w) {
    URL.revokeObjectURL(url);
    throw new Error("Browserul a blocat fereastra PDF. Permite ferestre pop-up pentru aceasta pagina.");
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export default function AllInReceptions(_props: Props) {
  const [meta, setMeta] = useState<AifMeta | null>(null);
  const [items, setItems] = useState<AifReceptionSummary[]>([]);
  const [purchaseValuesVisible, setPurchaseValuesVisible] = useState(false);
  const [detail, setDetail] = useState<AifReceptionDetail | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [rowDrafts, setRowDrafts] = useState<Record<string, Record<string, unknown>>>({});
  const [receptionDraft, setReceptionDraft] = useState<Record<string, string>>({});
  const bnrReference = useReceptionBnrReference(receptionDraft.invoiceDate || "", receptionDraft.foreignCurrency || "", detail?.item?.id || "");
  const [rowStatusFilter, setRowStatusFilter] = useState("all");
  const [rowNumberDescending, setRowNumberDescending] = useState(true);
  const [receptionListNumberDescending, setReceptionListNumberDescending] = useState(true);
  const [moveTarget, setMoveTarget] = useState<any | null>(null);
  const [moveToReceptionId, setMoveToReceptionId] = useState("");
  const [moveReceptionOptions, setMoveReceptionOptions] = useState<AifReceptionSummary[]>([]);
  const [moveReceptionOptionsLoading, setMoveReceptionOptionsLoading] = useState(false);
  const [savingHeader, setSavingHeader] = useState(false);
  const [savingRows, setSavingRows] = useState(false);
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [committingRows, setCommittingRows] = useState(false);
  const [priceReview, setPriceReview] = useState<(AifIncomingPriceReviewResponse & { receptionId: string; rowIds: string[] }) | null>(null);
  const [priceReviewChoices, setPriceReviewChoices] = useState<Record<string, 'keep_existing' | 'use_incoming'>>({});
  const [priceReviewError, setPriceReviewError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AifReceptionSummary | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<AifReceptionSummary | null>(null);
  const [paymentDraftStatus, setPaymentDraftStatus] = useState<ReceptionPaymentStatus>("unpaid");
  const [paymentDraftAmount, setPaymentDraftAmount] = useState("");
  const [paymentDraftDate, setPaymentDraftDate] = useState("");
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<ReceptionPaymentFilter>("all");
  const [rowErrorTarget, setRowErrorTarget] = useState<any | null>(null);
  const [rowColorResolution, setRowColorResolution] = useState<any | null>(null);
  const [rowColorResolutionLoading, setRowColorResolutionLoading] = useState(false);
  const [rowColorResolutionBusy, setRowColorResolutionBusy] = useState(false);
  const [rowColorResolutionActionError, setRowColorResolutionActionError] = useState("");
  const [rowColorChoice, setRowColorChoice] = useState<'keep_existing' | 'use_incoming' | null>(null);

  const closeRowErrorModal = useCallback(() => {
    setRowErrorTarget(null);
    setRowColorResolution(null);
    setRowColorChoice(null);
    setRowColorResolutionActionError("");
    setRowColorResolutionLoading(false);
  }, []);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [operationError, setOperationError] = useState("");
  const showError = useCallback((reason: unknown) => {
    setMessage("");
    setOperationError(String(reason || "A művelet nem sikerült.").trim());
  }, []);
  const closeOperationError = useCallback(() => setOperationError(""), []);
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState("");
  const [brand, setBrand] = useState("");
  const appliedFilters = useRef<ReceptionListFilters>({...EMPTY_RECEPTION_FILTERS});
  const listRequest = useRef(0);
  const [listReady,setListReady] = useState(false);
  const [location, setLocation] = useState("");
  const [currency, setCurrency] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [salesTvaSettings, setSalesTvaSettings] = useState<SalesTvaSettings>(DEFAULT_SALES_TVA_SETTINGS);
  const [salesTvaModalOpen, setSalesTvaModalOpen] = useState(false);
  const [salesTvaSettingsLoading, setSalesTvaSettingsLoading] = useState(false);
  const [salesTvaSettingsSaving, setSalesTvaSettingsSaving] = useState(false);
  const [salesTvaRate, setSalesTvaRate] = useState(String(DEFAULT_SALES_TVA_SETTINGS.salesTvaRate ?? 21));
  const [salesPriceIncludesTva, setSalesPriceIncludesTva] = useState(true);
  const [salesTvaUpdatedAt, setSalesTvaUpdatedAt] = useState<string | null>(null);
  const [salesTvaUpdatedBy, setSalesTvaUpdatedBy] = useState<string | null>(null);
  const [avizSettings, setAvizSettings] = useState<AifReceptionAvizSettings>(DEFAULT_RECEPTION_AVIZ_SETTINGS);
  const [avizSettingsOpen, setAvizSettingsOpen] = useState(false);
  const [avizSettingsLoading, setAvizSettingsLoading] = useState(false);
  const [avizSettingsSaving, setAvizSettingsSaving] = useState(false);
  const [receptionDocumentEditOpen, setReceptionDocumentEditOpen] = useState(false);
  const [avizSeries, setAvizSeries] = useState(DEFAULT_RECEPTION_AVIZ_SETTINGS.series);
  const [avizNextNumber, setAvizNextNumber] = useState(String(DEFAULT_RECEPTION_AVIZ_SETTINGS.nextNumber));
  const [avizDigits, setAvizDigits] = useState(String(DEFAULT_RECEPTION_AVIZ_SETTINGS.digits));
  const [avizIncludeYear, setAvizIncludeYear] = useState(DEFAULT_RECEPTION_AVIZ_SETTINGS.includeYear);
  const [avizYearlyReset, setAvizYearlyReset] = useState(DEFAULT_RECEPTION_AVIZ_SETTINGS.yearlyReset);


  function applySalesTvaSettings(settings: SalesTvaSettings) {
    const normalized = normalizeSalesTvaSettings(settings);
    setSalesTvaSettings(normalized);
    setSalesTvaRate(String(normalized.salesTvaRate ?? DEFAULT_SALES_TVA_SETTINGS.salesTvaRate ?? 21));
    setSalesPriceIncludesTva(salesIncludesTvaOf(normalized));
    setSalesTvaUpdatedAt(String(normalized.updatedAt || normalized.updated_at || "") || null);
    setSalesTvaUpdatedBy(String(normalized.updatedBy || normalized.updated_by || "") || null);
  }

  async function loadSalesTvaSettings() {
    setSalesTvaSettingsLoading(true);
    try {
      applySalesTvaSettings(await fetchCentralSalesTvaSettings());
    } catch {
      applySalesTvaSettings(DEFAULT_SALES_TVA_SETTINGS);
    } finally {
      setSalesTvaSettingsLoading(false);
    }
  }

  async function saveSalesTvaSettings() {
    setSalesTvaSettingsSaving(true);
    setMessage("");
    try {
      const saved = await apiAifSaveSalesTvaSettingsLocal({
        salesTvaRate,
        sellPriceIncludesTva: salesPriceIncludesTva,
        salesPriceIncludesTva,
        sellPriceCurrency: "RON",
      });
      applySalesTvaSettings(normalizeSalesTvaSettings(saved.item || saved.settings || saved));
      setSalesTvaModalOpen(false);
      setMessage("Központi eladási TVA beállítás mentve.");
    } catch (e: any) {
      showError(e?.message || "A központi eladási TVA beállítás nem menthető.");
    } finally {
      setSalesTvaSettingsSaving(false);
    }
  }

  function applyAvizSettings(settings?: AifReceptionAvizSettings | null) {
    const next = settings || DEFAULT_RECEPTION_AVIZ_SETTINGS;
    setAvizSettings(next);
    setAvizSeries(String(next.series || "AVZ"));
    setAvizNextNumber(String(next.nextNumber || 1));
    setAvizDigits(String(next.digits || 6));
    setAvizIncludeYear(next.includeYear !== false);
    setAvizYearlyReset(next.yearlyReset !== false);
  }

  async function loadAvizSettings() {
    setAvizSettingsLoading(true);
    try {
      const result = await apiAifGetReceptionAvizSettings();
      applyAvizSettings(result.settings || result.item || DEFAULT_RECEPTION_AVIZ_SETTINGS);
    } catch {
      applyAvizSettings(DEFAULT_RECEPTION_AVIZ_SETTINGS);
    } finally {
      setAvizSettingsLoading(false);
    }
  }

  async function saveAvizSettings() {
    if (avizSettingsSaving) return;
    setAvizSettingsSaving(true);
    setMessage("");
    try {
      const result = await apiAifSaveReceptionAvizSettings({
        series: avizSeries,
        nextNumber: Math.max(1, Number.parseInt(avizNextNumber || "1", 10) || 1),
        digits: Math.min(10, Math.max(3, Number.parseInt(avizDigits || "6", 10) || 6)),
        includeYear: avizIncludeYear,
        yearlyReset: avizYearlyReset,
        sequenceYear: avizSettings.sequenceYear || new Date().getFullYear(),
      });
      applyAvizSettings(result.settings || result.item || DEFAULT_RECEPTION_AVIZ_SETTINGS);
      setAvizSettingsOpen(false);
      setMessage("Aviz számozás beállításai mentve.");
    } catch (e: any) {
      showError(e?.message || "Az Aviz számozás beállításai nem menthetők.");
    } finally {
      setAvizSettingsSaving(false);
    }
  }

  async function ensureReceptionAviz(id: string) {
    const result = await apiAifEnsureReceptionAvizNumber(id);
    const patch = result.item || {
      aviz_number: result.avizNumber,
      aviz_series: result.avizSeries,
      aviz_sequence_number: result.avizSequenceNumber,
      aviz_sequence_year: result.avizSequenceYear,
    };
    setDetail((prev) => prev && String(prev.item?.id) === String(id)
      ? { ...prev, item: { ...prev.item, ...patch } }
      : prev);
    setItems((prev) => prev.map((item) => String(item.id) === String(id) ? { ...item, ...patch } : item));
    return patch;
  }

  async function load(filters: ReceptionListFilters = appliedFilters.current) {
    const request = ++listRequest.current;
    appliedFilters.current = {...filters};
    setBusy(true);
    setListReady(false);
    setMessage("");
    try {
      const [m, rows] = await Promise.all([apiAifMeta(),fetchReceptionListV33(filters)]);
      if (request !== listRequest.current) return;
      setMeta(m);
      setItems(rows);
      setListReady(true);
    } catch (e: any) {
      if (request !== listRequest.current) return;
      setItems([]);
      showError(e?.message || "A receptiók betöltése nem sikerült.");
    } finally {
      if (request === listRequest.current) setBusy(false);
    }
  }

  function applyListFilters() {
    void load({search,supplier,brand,location,currency,status,from,to});
  }

  useEffect(() => {
    void (async () => {
      await Promise.all([load(), loadSalesTvaSettings(), loadAvizSettings()]);
      let receptionId = "";
      try {
        receptionId = window.sessionStorage.getItem(OPEN_RECEPTION_HANDOFF_KEY) || "";
        if (receptionId) window.sessionStorage.removeItem(OPEN_RECEPTION_HANDOFF_KEY);
      } catch {}
      if (receptionId) await openDetail(receptionId);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const salesTvaText = useMemo(() => salesTvaLabel(salesTvaSettings), [salesTvaSettings]);
  const paymentBuckets = useMemo(() => receptionPaymentBuckets(items),[items]);
  const visibleReceptions = useMemo(() => listReady ? items.filter((item) =>
    paymentStatusFilter === "all" || receptionPaymentStatus(item) === paymentStatusFilter
  ) : [], [items, paymentStatusFilter, listReady]);
  const totals = useMemo(() => visibleReceptions.reduce((acc,r) => {
    acc.count++;
    acc.qty += Number(r.total_qty || 0);
    acc.lines += Number(r.line_count || 0);
    acc.salesValueRon += receptionCurrentSalesTotalRon(r);
    return acc;
  },{count:0,qty:0,lines:0,salesValueRon:0}),[visibleReceptions]);
  const selectedPaymentBucket = paymentBuckets[paymentStatusFilter];

  function openReceptionPayment(item: AifReceptionSummary) {
    if (paymentSaving) return;
    const paymentState = receptionPaymentStatus(item);
    setPaymentTarget(item);
    setPaymentDraftStatus(paymentState);
    setPaymentDraftAmount(paymentState === "partial" ? receptionPaidAmount(item).toFixed(2).replace(".", ",") : "");
    setPaymentDraftDate(dateOnly(item.paid_on) || "");
    setPaymentError("");
  }

  async function saveReceptionPayment() {
    if (!paymentTarget || paymentSaving) return;
    const nextStatus = paymentDraftStatus;
    const gross = Math.round(n(paymentTarget.invoice_gross) * 100) / 100;
    const amountEntered = parseReceptionPaymentAmount(paymentDraftAmount);
    const amount = nextStatus === "unpaid" ? 0 : nextStatus === "paid" ? gross : amountEntered;
    const paidOn = nextStatus === "unpaid" ? null : paymentDraftDate;
    if (nextStatus === "partial" && (amount === null || amount <= 0 || amount >= gross)) {
      setPaymentError("A részfizetés legyen nagyobb 0-nál, de kisebb a számla végösszegénél.");
      return;
    }
    if (nextStatus !== "unpaid" && (!isoParts(paymentDraftDate) || paymentDraftDate > receptionQuickDate(0))) {
      setPaymentError("Válassz érvényes, nem jövőbeli kifizetési dátumot.");
      return;
    }
    setPaymentSaving(true);
    setPaymentError("");
    try {
      const saved = await apiAifSetReceptionPayment(paymentTarget.id, {
        status: nextStatus,
        paidOn,
        paidAmount: amount ?? 0,
        expectedStatus: receptionPaymentStatus(paymentTarget),
        expectedPaidOn: dateOnly(paymentTarget.paid_on) || null,
        expectedPaidAmount: receptionPaidAmount(paymentTarget),
        expectedInvoiceGross: Math.round(n(paymentTarget.invoice_gross) * 100) / 100,
      });
      setItems((previous) => previous.map((item) => item.id === paymentTarget.id
        ? { ...item, ...saved.item } : item));
      setDetail((previous) => previous && previous.item.id === paymentTarget.id
        ? { ...previous, item: { ...previous.item, ...saved.item } } : previous);
      setPaymentTarget(null);
      setMessage(nextStatus === "paid"
        ? `Kifizetve: ${cell(paymentTarget.invoice_number)} · ${dateText(paidOn)}`
        : nextStatus === "partial"
          ? `Részfizetés mentve: ${cell(paymentTarget.invoice_number)} · ${money(amount, paymentTarget.currency_code)}`
          : `Fizetetlenként jelölve: ${cell(paymentTarget.invoice_number)}`);
    } catch (error: any) {
      setPaymentError(String(error?.message || "A fizetési állapot nem menthető."));
    } finally {
      setPaymentSaving(false);
    }
  }

  async function exportFilteredReceptionsPdf() {
    const reportWindow = window.open("", "_blank", "width=1260,height=860,scrollbars=yes,resizable=yes");
    if (!reportWindow) {
      showError("A böngésző blokkolta a PDF ablakát. Engedélyezd a felugró ablakokat ehhez az oldalhoz.");
      return;
    }

    reportWindow.document.open();
    reportWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Raport recepții</title></head><body style="font-family:Arial,sans-serif;padding:28px;color:#243244"><p>Raport készül…</p></body></html>`);
    reportWindow.document.close();

    setBusy(true);
    setMessage("");
    try {
      const activeFilters = {...appliedFilters.current};
      const reportItems = (await fetchReceptionListV33(activeFilters)).filter((item) =>
        paymentStatusFilter === "all" || receptionPaymentStatus(item) === paymentStatusFilter
      );
      const supplierLabel = activeFilters.supplier
        ? supplierDisplayName((meta?.suppliers || []).find((item) => item.id === activeFilters.supplier || item.code === activeFilters.supplier)?.name || activeFilters.supplier)
        : "";
      const brandLabel = activeFilters.brand
        ? ((meta?.brands || []).find((item) => item.id === activeFilters.brand || item.code === activeFilters.brand)?.name || activeFilters.brand)
        : "";
      const locationLabel = activeFilters.location
        ? ((meta?.locations || []).find((item) => item.id === activeFilters.location || item.code === activeFilters.location)?.name || activeFilters.location)
        : "";
      const currencyLabel = activeFilters.currency || "";
      const statusLabel = activeFilters.status ? receptionStatusTextRo(activeFilters.status) : "";
      const html = buildFilteredReceptionsReportHtml(reportItems, {
        search: activeFilters.search.trim(),
        supplier: supplierLabel,
        brand: brandLabel,
        location: locationLabel,
        currency: currencyLabel,
        status: statusLabel,
        payment: paymentStatusFilter === "paid" ? "Kifizetve" : paymentStatusFilter === "partial" ? "Részben fizetve" : paymentStatusFilter === "unpaid" ? "Fizetetlen" : "Összes számla",
        from:activeFilters.from,
        to:activeFilters.to,
      }).replace(
        "</head>",
        `<script>
          document.title=${JSON.stringify(`raport_receptii_${fileSafe(supplierLabel || "toate")}_${fileSafe(activeFilters.from || "inceput")}_${fileSafe(activeFilters.to || "azi")}.pdf`)};
          window.addEventListener('load', function () {
            setTimeout(function () {
              try { window.focus(); window.print(); } catch (e) {}
            }, 450);
          });
        </script></head>`
      );
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      reportWindow.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e: any) {
      try { reportWindow.close(); } catch {}
      showError(e?.message || "A szűrt receptió PDF export nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  async function openDetail(id: string) {
    setBusy(true);
    setMessage("");
    try {
      const next = await apiAifGetReception(id);
      setDetail(next);
      setPriceReview(null);
      setPriceReviewChoices({});
      setPriceReviewError('');
      setReceptionDraft(buildReceptionDraft(next.item));
      setRowDrafts(buildDrafts(next.rows || []));
      setSelectedRows(new Set((next.rows || []).filter(rowCanWork).map((row: any) => row.id)));
    } catch (e: any) {
      showError(e?.message || "A receptió részletei nem tölthetők be.");
    } finally {
      setBusy(false);
    }
  }

  function openLinkedPurchaseOrder(orderId?: string | null) {
    const id = String(orderId || "").trim();
    if (!id) return;
    try { window.sessionStorage.setItem(OPEN_ORDER_HANDOFF_KEY, id); } catch {}
    window.location.hash = "#allinorderhistory";
  }

  async function deleteReception() {
    if (!deleteTarget) return;
    setBusy(true);
    setMessage("");
    try {
      await apiAifDeleteReception(deleteTarget.id);
      setDeleteTarget(null);
      if (detail?.item?.id === deleteTarget.id) setDetail(null);
      await load();
      setMessage("Receptió törölve.");
    } catch (e: any) {
      showError(e?.message || "A receptió törlése nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  async function exportReceptionPdf(id: string) {
    setBusy(true);
    setMessage("");
    try {
      await ensureReceptionAviz(id);
      const data = await apiAifGetReception(id);
      if (!data) throw new Error("A receptió nem tölthető be PDF exporthoz.");
      const drafts = detail?.item?.id === id ? rowDrafts : buildDrafts(data.rows || []);
      openOfficialReceptionPdf(data, drafts, salesTvaSettings);
    } catch (e: any) {
      showError(e?.message || "A PDF export nem sikerült.");
    } finally {
      setBusy(false);
    }
  }


  async function exportReceptionVerificationPdf(id: string) {
    setBusy(true);
    setMessage("");
    try {
      await ensureReceptionAviz(id);
      const data = await apiAifGetReception(id);
      if (!data) throw new Error("A receptió nem tölthető be ellenőrző PDF exporthoz.");
      const drafts = detail?.item?.id === id ? rowDrafts : buildDrafts(data.rows || []);
      openReceptionVerificationPdf(data, drafts, salesTvaSettings);
    } catch (e: any) {
      showError(e?.message || "Az ellenőrző PDF export nem sikerült.");
    } finally {
      setBusy(false);
    }
  }

  function resetFilters() {
    setSearch("");
    setSupplier("");
    setBrand("");
    setLocation("");
    setCurrency("");
    setStatus("");
    setFrom("");
    setTo("");
    setPaymentStatusFilter("all");
    void load({...EMPTY_RECEPTION_FILTERS});
  }

  function rowCanWork(row: any) {
    return row.status !== "committed" && row.status !== "ignored";
  }

  function rowCanEdit(row: any) {
    return row.status !== "ignored";
  }

  function buildDrafts(rows: any[]) {
    const next: Record<string, Record<string, unknown>> = {};
    for (const row of rows || []) {
      const n: any = row.normalized || {};
      next[row.id] = {
        ...n,
        supplierProductCode: row.supplier_product_code || n.supplierProductCode || n.modelCode || "",
        snCod: row.sn_cod || n.snCod || n.sn_cod || "",
        sn_cod: row.sn_cod || n.snCod || n.sn_cod || "",
        barcode: receptionRowBarcode(row),
        titleRo: n.titleRo || n.title_ro || "",
        colorName: n.colorName || n.color_name || receptionResolvedColorName(row, n, meta) || "",
        colorCode: row.supplier_color_code || n.colorCode || n.color_code || n.supplierColorCode || n.supplier_color_code || "",
        size: row.supplier_size || n.size || "",
        qty: row.qty ?? n.qty ?? "",
        buyPrice: row.buy_price ?? n.buyPrice ?? "",
        sellPrice: row.sell_price_ron ?? row.sell_price ?? n.sellPriceRon ?? n.sell_price_ron ?? n.sellPrice ?? "",
        sellPriceCurrency: n.sellPriceCurrency || "RON",
        salesTvaRate: n.salesTvaRate ?? DEFAULT_SALES_TVA_SETTINGS.salesTvaRate,
      };
    }
    return next;
  }

  function buildReceptionDraft(item: AifReceptionSummary) {
    const mode = String(item.tva_mode || "without_tva");
    const enteredInvoiceAmount = mode === "without_tva"
      ? ((item as any).invoice_net ?? item.invoice_gross ?? "")
      : (item.invoice_gross ?? (item as any).invoice_net ?? "");
    return {
      invoiceNumber: String(item.invoice_number || ""),
      avizNumber: String((item as any).aviz_number || (item as any).avizNumber || ""),
      uitCode: String((item as any).uit_code || (item as any).uitCode || ""),
      invoiceDate: dateText(item.invoice_date) === "-" ? "" : dateText(item.invoice_date),
      receptionDate: dateText(item.reception_date) === "-" ? "" : dateText(item.reception_date),
      currencyCode: String(item.currency_code || ""),
      exchangeRateToRon: compactReceptionDecimal(item.exchange_rate_to_ron ?? ""),
      tvaMode: mode,
      tvaRate: compactReceptionDecimal(item.tva_rate ?? ""),
      shippingCost: String(item.shipping_cost ?? ""),
      invoiceGross: String(enteredInvoiceAmount),
      note: String((item as any).note || ""),
      foreignAmount: formatReceptionForeignAmount(readReceptionForeignNote(item).amount),
      foreignCurrency: readReceptionForeignNote(item).currency || "",
    };
  }

  function updateReceptionDraft(key: string, value: string) {
    setReceptionDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "tvaMode" && value === "no_tva") {
        next.tvaRate = "0";
      } else if (key === "tvaMode" && (value === "without_tva" || value === "with_tva") && n(next.tvaRate) <= 0) {
        next.tvaRate = String(n(detail?.item?.tva_rate) || 21);
      }
      return next;
    });
  }

  const visibleRows = useMemo(() => {
    const rows = detail?.rows || [];
    if (rowStatusFilter === "all") return rows;
    if (rowStatusFilter === "committed") return rows.filter((r) => r.status === "committed");
    if (rowStatusFilter === "ignored") return rows.filter((r) => r.status === "ignored");
    if (rowStatusFilter === "error") return rows.filter(receptionRowHasActiveError);
    return rows.filter((r) => r.status !== "committed" && r.status !== "ignored");
  }, [detail, rowStatusFilter]);

  const errorRowCount = (detail?.rows || []).filter(receptionRowHasActiveError).length;
  const selectedVisibleCount = visibleRows.filter(row => selectedRows.has(row.id) && rowCanWork(row) && !receptionRowHasActiveError(row)).length;

  const detailBalance = useMemo(() => {
    if (!detail) return null;
    return receptionBalance(detail.item, detail.rows || [], rowDrafts, receptionDraft);
  }, [detail, rowDrafts, receptionDraft]);

  useEffect(() => {
    if (!detail?.item?.id) return;
    setRowNumberDescending(true);
  }, [detail?.item?.id]);

  async function applyNoPurchaseVatAndSave() {
    if (!detail) return;
    setSavingHeader(true);
    setMessage("");
    try {
      const nextDraft = { ...receptionDraft, tvaMode: "no_tva", tvaRate: "0" };
      setReceptionDraft(nextDraft);
      await apiAifUpdateReception(detail.item.id, {
        invoiceNumber: nextDraft.invoiceNumber,
        invoiceDate: nextDraft.invoiceDate,
        receptionDate: nextDraft.receptionDate,
        currencyCode: nextDraft.currencyCode,
        exchangeRateToRon: nextDraft.exchangeRateToRon,
        tvaMode: "no_tva",
        tvaRate: 0,
        shippingCost: nextDraft.shippingCost,
        invoiceGross: nextDraft.invoiceGross,
        note: nextDraft.note,
      });
      await reloadDetail(detail.item.id);
      await load();
      setMessage("A beszerzési TVA mód „Nincs TVA” értékre állítva. A számla most a terméksorokkal egyezik.");
    } catch (e: any) {
      showError(e?.message || "A beszerzési TVA mód automatikus javítása nem sikerült.");
    } finally {
      setSavingHeader(false);
    }
  }

  async function saveReceptionHeader() {
    if (!detail || savingHeader) return;
    const currentItem = detail.item;
    const id = currentItem.id;
    const original = buildReceptionDraft(currentItem);
    const draft = { ...receptionDraft };
    const originalNote = readReceptionForeignNote(currentItem);
    const headerKeys = ["invoiceNumber", "avizNumber", "uitCode", "invoiceDate", "receptionDate", "currencyCode", "exchangeRateToRon", "tvaMode", "tvaRate", "shippingCost", "invoiceGross", "note"] as const;
    const financialKeys = new Set(["exchangeRateToRon", "tvaRate", "shippingCost", "invoiceGross"]);
    const headerChanged = headerKeys.some(key => financialKeys.has(key)
      ? compactReceptionDecimal(draft[key]).replace(",", ".") !== compactReceptionDecimal(original[key]).replace(",", ".")
      : (draft[key] || "") !== (original[key] || ""));
    let headerSaved = false;
    let foreignSaved = false;
    setSavingHeader(true);
    setMessage("");
    try {
      const foreignAmount = receptionForeignAmount(draft.foreignAmount || "");
      const foreignCurrency = draft.foreignCurrency || null;
      if (foreignAmount !== null && !foreignCurrency) throw new Error("Válaszd ki a devizát.");
      const foreignChanged = foreignAmount !== originalNote.amount || foreignCurrency !== originalNote.currency;
      // Note-only saves never call the existing accounting handler.
      if (headerChanged) {
        const financials = receptionFinancialsFromEnteredAmount(draft.invoiceGross, draft.tvaMode, draft.tvaMode === "no_tva" ? 0 : draft.tvaRate);
        const saved = await apiAifUpdateReception(id, {
          invoiceNumber: draft.invoiceNumber,
          avizNumber: draft.avizNumber,
          uitCode: draft.uitCode,
          invoiceDate: draft.invoiceDate,
          receptionDate: draft.receptionDate,
          currencyCode: draft.currencyCode,
          exchangeRateToRon: draft.exchangeRateToRon,
          tvaMode: draft.tvaMode,
          tvaRate: draft.tvaMode === "no_tva" ? 0 : draft.tvaRate,
          shippingCost: draft.shippingCost,
          invoiceNet: financials.net,
          invoiceVat: financials.vat,
          invoiceGross: financials.gross,
          note: draft.note,
        } as any);
        headerSaved = true;
        if (saved?.item) {
          setDetail(prev => prev?.item.id === id ? {...prev,item:{...prev.item,...saved.item}} : prev);
          setReceptionDraft(prev => ({...prev,...buildReceptionDraft({...currentItem,...saved.item}),foreignAmount:draft.foreignAmount,foreignCurrency:draft.foreignCurrency}));
        }
      }
      if (foreignChanged) {
        const saved = await fetchAifJsonLocal<{ok:true;foreignNote:ReceptionForeignNote}>(`/receptions/${encodeURIComponent(id)}/foreign-note`, {
          method:"PATCH",
          body:JSON.stringify({amount:foreignAmount,currency:foreignCurrency,expectedVersion:originalNote.version}),
        });
        if (!saved?.ok || !saved.foreignNote) throw new Error("A devizaadat mentése nem igazolt.");
        foreignSaved = true;
        setDetail(prev => prev?.item.id === id ? {...prev,item:{...prev.item,raw_meta:{...(prev.item as any).raw_meta,[RECEPTION_FOREIGN_KEY]:saved.foreignNote}}} : prev);
        setReceptionDraft(prev => ({...prev,foreignAmount:formatReceptionForeignAmount(saved.foreignNote.amount),foreignCurrency:saved.foreignNote.currency || ""}));
      }
      if (headerChanged) { await reloadDetail(id); await load(); }
      setMessage(headerChanged || foreignChanged ? "Receptió fejadatai mentve." : "Nincs mentendő változás.");
    } catch (e: any) {
      showError(`${headerSaved ? "A számlafejadatok mentve. " : ""}${foreignSaved ? "A devizaadat mentve. " : ""}${e?.message || "A receptió fejadatai nem menthetők."}`);
    } finally {
      setSavingHeader(false);
    }
  }

  async function saveReceptionDocumentIdentity() {
    if (!detail || savingHeader) return;
    setSavingHeader(true);
    setMessage("");
    try {
      const avizNumber = String(receptionDraft.avizNumber || "").trim();
      const receptionDate = String(receptionDraft.receptionDate || "").trim();
      const saved = await apiAifUpdateReception(detail.item.id, {
        avizNumber: avizNumber || null,
        receptionDate: receptionDate || null,
      } as any);
      if (saved?.item) {
        setDetail((prev) => prev ? { ...prev, item: { ...prev.item, ...saved.item } } : prev);
      }
      await reloadDetail(detail.item.id);
      await load();
      setReceptionDocumentEditOpen(false);
      setMessage("Aviz szám és receptió dátuma mentve.");
    } catch (e: any) {
      showError(e?.message || "Az Aviz szám és receptió dátuma nem menthető.");
    } finally {
      setSavingHeader(false);
    }
  }

  async function openMoveReception(row: any) {
    if (!detail) return;
    setMoveTarget(row);
    setMoveToReceptionId("");
    setMoveReceptionOptions([]);
    setMoveReceptionOptionsLoading(true);
    setMessage("");
    try {
      const r = await apiAifListReceptions({ limit: 200 });
      const available = (r.items || []).filter(
        (item) => String(item.status || "").toLowerCase() !== "cancelled"
      );
      setMoveReceptionOptions(available);

      const targets = available.filter((item) => item.id !== detail.item.id);
      if (targets.length === 1) setMoveToReceptionId(targets[0].id);
    } catch (e: any) {
      setMoveReceptionOptions([]);
      showError(e?.message || "A cél receptiók betöltése nem sikerült.");
    } finally {
      setMoveReceptionOptionsLoading(false);
    }
  }

  async function moveRowToReception(commitAfterMove = false) {
    if (!detail || !moveTarget || !moveToReceptionId) return;
    const sourceReceptionId = detail.item.id;
    setBusy(true);
    setMessage("");
    try {
      const result = await apiAifMoveImportRow(moveTarget.id, moveToReceptionId, { commitAfterMove });
      setMoveTarget(null);
      setMoveToReceptionId("");
      await reloadDetail(sourceReceptionId);
      await load();
      setMessage(
        result.committedAfterMove
          ? "Terméksor áthelyezve és készletre véve."
          : "Terméksor áthelyezve."
      );
    } catch (e: any) {
      showError(
        e?.message || (commitAfterMove
          ? "Az áthelyezés és készletre vétel nem sikerült. A rendszer az egész műveletet visszavonta."
          : "A terméksor áthelyezése nem sikerült.")
      );
    } finally {
      setBusy(false);
    }
  }

  function updateRowDraft(rowId: string, key: string, value: unknown) {
    setRowDrafts((prev) => {
      const next = { ...(prev[rowId] || {}), [key]: value };
      if (key === "prpRon") delete next.prpIssue;
      return { ...prev, [rowId]: next };
    });
  }

  function updateRowSellPrice(rowId: string, value: string) {
    setRowDrafts((prev) => ({
      ...prev,
      [rowId]: {
        ...(prev[rowId] || {}),
        sellPrice: value,
        sellPriceGrossRon: value,
        sellPriceCurrency: "RON",
        sellPriceIsRon: true,
        sellPriceIncludesTva: salesTvaSettings.sellPriceIncludesTva,
        salesPriceIncludesTva: salesTvaSettings.salesPriceIncludesTva,
        salesTvaRate: salesTvaSettings.salesTvaRate,
        saleTvaRate: salesTvaSettings.salesTvaRate,
      },
    }));
  }

  function receptionPrpInput(row: any, draft: Record<string, unknown>, editable: boolean) {
    const price = parsePrpRon(draft.prpRon);
    if (!editable || row.status === "committed") {
      return price == null ? null : (
        <p className="mt-0.5 text-right text-[10px] tabular-nums text-white/65" title="Az importban megadott ajánlott bruttó ár">
          PRP bevételezéskor · {money(price, "RON")}
        </p>
      );
    }
    return (
      <label className="mt-1 flex items-center gap-1 text-[10px] text-white/70" title="Ajánlott bruttó ár RON-ban. Üresen a meglévő raktári PRP megmarad.">
        PRP
        <input
          className="h-7 min-w-0 flex-1 rounded-md border border-white/15 bg-black/10 px-1 text-right text-[11px] tabular-nums focus:border-[#67d4d1] aria-[invalid=true]:border-amber-300"
          inputMode="decimal"
          aria-invalid={price === undefined || Boolean(draft.prpIssue)}
          value={String(draft.prpRon ?? "")}
          placeholder="–"
          onChange={(e) => updateRowDraft(row.id, "prpRon", e.target.value)}
        />
        RON
      </label>
    );
  }

  function rowPayload(row: any) {
    const draft = rowDrafts[row.id] || row.normalized || {};
    const prpRon = parsePrpRon(draft.prpRon);
    if (prpRon === undefined || draft.prpIssue) throw new Error(`Hibás PRP (${row.row_no || row.rowNo || draft.titleRo || row.id}). Adj meg pozitív RON-összeget legfeljebb két tizedessel, vagy hagyd üresen.`);
    const sellPrice = (draft as any).sellPrice ?? (draft as any).sellPriceGrossRon ?? "";
    const parsedRate = Number(String(salesTvaSettings.salesTvaRate || DEFAULT_SALES_TVA_SETTINGS.salesTvaRate || 0).replace(",", "."));
    const rate = Number.isFinite(parsedRate) ? parsedRate : Number(DEFAULT_SALES_TVA_SETTINGS.salesTvaRate || 21);
    const resolvedColorName = receptionResolvedColorName(row, draft, meta);
    const resolvedColorCode = receptionRowColorCode(row, draft);
    return {
      ...draft,
      prpRon,
      colorName: (draft as any).colorName || (draft as any).color_name || resolvedColorName || "",
      colorCode: (draft as any).colorCode || (draft as any).color_code || resolvedColorCode || "",
      snCod: (draft as any).snCod ?? (draft as any).sn_cod ?? "",
      sn_cod: (draft as any).snCod ?? (draft as any).sn_cod ?? "",
      sellPrice,
      sellPriceGrossRon: sellPrice,
      sellPriceCurrency: "RON",
      sellPriceIsRon: true,
      sellPriceIncludesTva: salesTvaSettings.sellPriceIncludesTva,
      salesPriceIncludesTva: salesTvaSettings.salesPriceIncludesTva,
      salesTvaRate: rate,
      saleTvaRate: rate,
    };
  }

  function toggleRow(rowId: string) {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }

  function selectReadyRows() {
    if (!detail) return;
    const ids = visibleRows
      .filter((row) => rowCanWork(row) && !receptionRowHasActiveError(row))
      .map((row) => row.id);
    setSelectedRows(new Set(ids));
  }

  async function reloadDetail(id?: string) {
    const detailId = id || detail?.item?.id;
    if (!detailId) return null;
    const next = await apiAifGetReception(detailId);
    setDetail(next);
    setReceptionDraft(buildReceptionDraft(next.item));
    setRowDrafts(buildDrafts(next.rows || []));
    setSelectedRows(new Set((next.rows || []).filter(rowCanWork).map((row: any) => row.id)));
    return next;
  }

  async function saveRowEdits() {
    if (!detail) return;
    setSavingRows(true);
    setMessage("");
    try {
      const editable = visibleRows.filter((row) => rowCanEdit(row));
      const savedIds = new Set(editable.map(row => String(row.id)));
      const hiddenDrafts = Object.fromEntries(Object.entries(rowDrafts).filter(([id]) => !savedIds.has(id)));
      const updates = editable.map((row) => ({ id: row.id, payload: rowPayload(row) }));
      for (const { id, payload } of updates) await apiAifUpdateImportRow(id, payload);
      await reloadDetail(detail.item.id);
      setRowDrafts(prev => ({...prev, ...hiddenDrafts}));
      await load();
      setMessage("Terméksorok mentve.");
    } catch (e: any) {
      showError(e?.message || "A terméksorok mentése nem sikerült.");
    } finally {
      setSavingRows(false);
    }
  }

  async function saveSingleRow(rowId: string) {
    if (!detail) return;
    setSavingRowId(rowId);
    setMessage("");
    try {
      const row = detail.rows.find((x: any) => x.id === rowId);
      if (row) await apiAifUpdateImportRow(rowId, rowPayload(row));
      await reloadDetail(detail.item.id);
      await load();
      setMessage("Terméksor mentve.");
    } catch (e: any) {
      showError(e?.message || "A terméksor mentése nem sikerült.");
    } finally {
      setSavingRowId(null);
    }
  }

  useEffect(() => {
    if (!rowErrorTarget) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("[data-aif-error-dialog]")) return;
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeRowErrorModal();
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [rowErrorTarget, closeRowErrorModal]);

  useEffect(() => {
    const rowId = String(rowErrorTarget?.id || '').trim();
    if (!rowId) {
      setRowColorResolution(null);
      setRowColorChoice(null);
      setRowColorResolutionActionError("");
      setRowColorResolutionLoading(false);
      return;
    }
    let cancelled = false;
    setRowColorResolution(null);
    setRowColorChoice(null);
    setRowColorResolutionActionError("");
    setRowColorResolutionLoading(true);
    void fetchAifJsonLocal<any>(`/import-rows/${encodeURIComponent(rowId)}/barcode-color-resolution`)
      .then((data) => {
        if (!cancelled && data?.canResolve) setRowColorResolution(data);
      })
      .catch(() => {
        // Nem minden hiba színütközés, ettől a normál hibamodal még működik.
      })
      .finally(() => {
        if (!cancelled) setRowColorResolutionLoading(false);
      });
    return () => { cancelled = true; };
  }, [rowErrorTarget?.id]);

  async function resolveBarcodeColorAndCommit(resolution: 'keep_existing' | 'use_incoming') {
    if (!detail || !rowErrorTarget?.id || rowColorResolutionBusy) return;
    const rowId = String(rowErrorTarget.id);
    setRowColorResolutionBusy(true);
    setRowColorResolutionActionError("");
    setMessage('');
    try {
      await fetchAifJsonLocal(`/import-rows/${encodeURIComponent(rowId)}/barcode-color-resolution`, {
        method: 'POST',
        body: JSON.stringify({ resolution }),
      });
      // Ha a színegyeztetés mellett az eladási ár is eltér, azt külön
      // jóvá kell hagyni. Egy színválasztás nem jelent árváltozási hozzájárulást.
      const review = await apiAifPreviewReceptionPrices(detail.item.id, [rowId]);
      if (review.items.length) {
        setPriceReview({ ...review, receptionId: String(detail.item.id), rowIds: [rowId] });
        setPriceReviewChoices({});
        setPriceReviewError('');
        closeRowErrorModal();
        setMessage('A színt egyeztettem. Az árkülönbség miatt még ár-választás szükséges a készletre vétel előtt.');
        return;
      }
      await apiAifCommitReceptionRows(detail.item.id, [rowId], { requirePriceChoice: true });
      const next = await reloadDetail(detail.item.id);
      await load();
      const freshRow = (next?.rows || []).find((row: any) => String(row.id) === rowId);
      if (freshRow?.status === 'committed') {
        closeRowErrorModal();
        setMessage(
          resolution === 'keep_existing'
            ? 'Készletre véve. A meglévő színnév maradt, az új darabok ehhez a variánshoz kerültek.'
            : 'Készletre véve. A meglévő variáns színe az új receptió szerinti színre lett átnevezve.'
        );
      } else if (freshRow) {
        setRowErrorTarget(freshRow);
        setMessage('A színválasztást elmentettem, de a sornál maradt másik ellenőrizendő hiba.');
      }
    } catch (e: any) {
      try {
        const next = await reloadDetail(detail.item.id);
        const freshRow = (next?.rows || []).find((row: any) => String(row.id) === rowId);
        if (freshRow) setRowErrorTarget(freshRow);
      } catch {}
      const actionError = e?.message || 'A színválasztás és készletre vétel nem sikerült.';
      setRowColorResolutionActionError('');
      showError(actionError);
    } finally {
      setRowColorResolutionBusy(false);
    }
  }

  // Központi véglegesítés: az ár kizárólag az egyeztetés jóváhagyása után
  // módosulhat. A szerver minden variánsnál ismét ellenőrzi az eredeti árat.
  async function commitReceptionWithPrices(
    receptionId: string,
    rowIds: string[],
    priceChoices: Record<string, AifIncomingPriceChoice> = {},
  ) {
    setCommittingRows(true);
    setPriceReviewError('');
    setMessage('');
    try {
      const chosenDate = String(receptionDraft.receptionDate || "").trim();
      if (!chosenDate) throw new Error('Válaszd ki a bevételezés dátumát.');
      if (String(detail?.item.id) !== receptionId) throw new Error('A megnyitott receptió megváltozott. Nyisd meg újra a véglegesítést.');
      await apiAifUpdateReception(receptionId, { receptionDate: chosenDate } as any);
      const result: any = await apiAifCommitReceptionRows(receptionId, rowIds, {
        priceChoices,
        requirePriceChoice: true,
      });
      const next = await reloadDetail(receptionId);
      await load();
      const failedRows = (Array.isArray(result?.batches) ? result.batches : [])
        .flatMap((batch: any) => Array.isArray(batch?.failedRows) ? batch.failedRows : []);
      const failedIds = new Set(failedRows.map((row: any) => String(row?.id || '')).filter(Boolean));
      const firstError = (next?.rows || []).find((row: any) =>
        (failedIds.size ? failedIds.has(String(row.id)) : rowIds.includes(String(row.id))) &&
        row.status !== 'committed' && (row.status === 'error' || receptionRowErrorMessages(row).length)
      );
      setPriceReview(null);
      setPriceReviewChoices({});
      if (firstError) setRowErrorTarget(firstError);
      if (failedRows.length || firstError) {
        if (firstError) {
          setMessage(`${Number(result?.committed || 0)} sor készletre véve; ${failedRows.length || 1} sor hibás.`);
        } else {
          const reasons = [...new Set(failedRows.map((row: any) => String(row.error || '').trim()).filter(Boolean))];
          showError([`${Number(result?.committed || 0)} sor készletre véve; ${failedRows.length} sor hibás.`, ...reasons].join('\n'));
        }
      } else {
        setMessage(`${Number(result?.committed || 0)} terméksor készletre véve.`);
      }
    } catch (error: any) {
      const errorText = error?.message || 'A kijelölt terméksorok készletre vétele nem sikerült.';
      setPriceReviewError('');
      showError(errorText);
    } finally {
      setCommittingRows(false);
    }
  }

  async function commitSelectedRows() {
    if (!detail || committingRows) return;
    const receptionId = String(detail.item.id);
    const ids = Array.from(selectedRows).filter((id) =>
      visibleRows.some((row: any) => String(row.id) === id && rowCanWork(row) && !receptionRowHasActiveError(row))
    );
    if (!ids.length) {
      showError('Nincs kijelölt készletre vehető terméksor.');
      return;
    }
    setCommittingRows(true);
    setMessage('');
    try {
      // Csak a kijelölt, még nyitott sorokat mentjük; a korábban véglegesített
      // sorok árait és történetét egy újabb kattintás nem írhatja felül.
      const updates = ids.map((id) => {
        const row = detail.rows.find((entry: any) => String(entry.id) === id);
        if (!row) throw new Error('Egy kijelölt sor már nem található.');
        return { id, payload: rowPayload(row) };
      });
      for (const { id, payload } of updates) await apiAifUpdateImportRow(id, payload);
      const review = await apiAifPreviewReceptionPrices(receptionId, ids);
      if (review.items.length) {
        setPriceReview({ ...review, receptionId, rowIds: ids });
        setPriceReviewChoices({});
        setPriceReviewError('');
      } else {
        await commitReceptionWithPrices(receptionId, ids);
      }
    } catch (error: any) {
      showError(error?.message || 'Az ár-egyeztetés nem sikerült. Nem történt készletre vétel.');
    } finally {
      setCommittingRows(false);
    }
  }

  async function applyReviewedPrices() {
    if (!priceReview || committingRows) return;
    if (priceReview.items.some((item) => !priceReviewChoices[item.variantId])) {
      showError('Minden árváltozásnál válassz a régi és az új ár között.');
      return;
    }
    const choices: Record<string,AifIncomingPriceChoice> = {};
    for (const item of priceReview.items) {
      for (const rowId of item.rowIds) {
        choices[rowId] = {
          choice: priceReviewChoices[item.variantId],
          variantId: item.variantId,
          oldPrice: Number(item.oldPrice),
          incomingPrice: Number(item.incomingPrice),
        };
      }
    }
    await commitReceptionWithPrices(priceReview.receptionId, priceReview.rowIds, choices);
  }

  async function refreshPriceReview() {
    if (!priceReview || committingRows) return;
    setCommittingRows(true);
    setPriceReviewError('');
    try {
      const review = await apiAifPreviewReceptionPrices(priceReview.receptionId, priceReview.rowIds);
      if (!review.items.length) {
        setPriceReview(null);
        setPriceReviewChoices({});
        setMessage('Már nincs egyeztetendő ár. A készletre vételt újra elindíthatod.');
      } else {
        setPriceReview({ ...review, receptionId: priceReview.receptionId, rowIds: priceReview.rowIds });
        setPriceReviewChoices({});
      }
    } catch(error: any) {
      showError(error?.message || 'Az ár-egyeztetés frissítése nem sikerült.');
    } finally {
      setCommittingRows(false);
    }
  }

  async function ignoreRow(rowId: string) {
    if (!detail) return;
    setBusy(true);
    setMessage("");
    try {
      await apiAifIgnoreImportRow(rowId);
      await reloadDetail(detail.item.id);
      await load();
      setMessage("Terméksor kihagyva.");
    } catch (e: any) {
      showError(e?.message || "A terméksor kihagyása nem sikerült.");
    } finally {
      setBusy(false);
    }
  }


  return (
    <div className={page}>
      <div className={wrap}>
        <header className={headerCard}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[220px] border-l-4 border-[#7bd7d4]/70 pl-3">
              <p className="text-[11px] uppercase tracking-[0.18em] leading-none text-[#cffffd]/70">AllInFashion</p>
              <h1 className="mt-1 text-xl leading-tight tracking-tight text-white">Receptiók</h1>
              <p className="mt-0.5 text-[11px] leading-snug text-white/52">Számlás bevételezések, export és részletezés.</p>
            </div>
            <div className="ml-auto flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1.5">
              <button
                className={purchaseValuesVisible ? headerPrimaryBtn : headerBtnSoft}
                onClick={() => setPurchaseValuesVisible((current) => !current)}
                type="button"
                aria-label="Beszerzési értékek megjelenítése"
                aria-pressed={purchaseValuesVisible}
                title={purchaseValuesVisible ? "Beszerzési értékek elrejtése" : "Beszerzési értékek megjelenítése"}
              >
                {purchaseValuesVisible ? <EyeOff size={15} /> : <Eye size={15} />} {purchaseValuesVisible ? "Beszerzés látszik" : "Beszerzés rejtve"}
              </button>
              <button className={headerBtnSoft} onClick={() => void exportFilteredReceptionsPdf()} disabled={busy || !listReady} type="button" title="A jelenlegi szűrés PDF exportja">
                <img src={RECEPTIONS_PDF_ICON_URL} alt="" className="h-[17px] w-[17px] shrink-0 object-contain" /> PDF
              </button>
              <button className={headerBtnSoft} onClick={() => void load()} disabled={busy} type="button"><RefreshCw size={15} /> Frissítés</button>
              <button className={headerBtnSoft} onClick={() => setAvizSettingsOpen(true)} disabled={avizSettingsLoading} type="button" title={`Következő Aviz: ${avizSettings.previewNumber || "-"}`}>
                <Settings size={15} /> Aviz
              </button>
              <button className={headerBtnSoft} onClick={() => setSalesTvaModalOpen(true)} disabled={salesTvaSettingsLoading} type="button">Eladási TVA {salesTvaShort(salesTvaSettings)}</button>
              <button className={headerPrimaryBtn} onClick={() => (window.location.hash = "#allinincoming")} type="button"><FileText size={15} /> Új bevételezés</button>
              <button className={`${headerBtn} ml-2 border-white/30 bg-[#263246] px-3`} onClick={() => (window.location.hash = "#allin")} type="button" title="Kezdőlap"><Home size={15} /> Kezdőlap</button>
            </div>
          </div>
        </header>

        {message && <div className="rounded-xl border border-white/18 bg-[#354153] px-3 py-2 text-sm text-white/86">{message}</div>}

        <section className={card}>
          <SectionTitle icon={<Search size={16} />} title="Szűrés és keresés" />
          <div className="space-y-4 p-4">
            <div className="grid gap-3 lg:grid-cols-4">
            <label className={`${label} lg:col-span-2`}>
              Keresés
              <input className={input} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Számlaszám, UIT kód, beszállító, márka, cél hely" onKeyDown={(e)=>{if(e.key === "Enter" && !busy){e.preventDefault();applyListFilters();}}} />
            </label>
            <div className={label}>
              <span>Időszak kezdete</span>
              <HungarianDatePicker value={from} ariaLabel="Időszak kezdete" onChange={setFrom} />
            </div>
            <div className={label}>
              <span>Időszak vége</span>
              <HungarianDatePicker value={to} ariaLabel="Időszak vége" onChange={setTo} />
            </div>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-5">
            <label className={`${label} min-w-0`}>
              Beszállító
              <SmartSelect
                value={supplier}
                onChange={setSupplier}
                placeholder="Összes beszállító"
                options={[{ value: "", label: "Összes beszállító" }, ...(meta?.suppliers || []).map((s) => ({ value: s.id, label: s.name }))]}
              />
            </label>
            <label className={`${label} min-w-0`}>
              Márka
              <SmartSelect
                value={brand}
                onChange={setBrand}
                ariaLabel="Termék márkája"
                placeholder="Összes márka"
                options={[{value:"",label:"Összes márka"},...(meta?.brands || []).map(b=>({value:b.id,label:b.name}))]}
              />
            </label>
            <label className={`${label} min-w-0`}>
              Cél hely
              <SmartSelect
                value={location}
                onChange={setLocation}
                placeholder="Összes helyszín"
                options={[{ value: "", label: "Összes helyszín" }, ...(meta?.locations || []).map((l) => ({ value: l.id, label: l.name }))]}
              />
            </label>
            <label className={label}>
              Pénznem
              <SmartSelect
                value={currency}
                onChange={setCurrency}
                placeholder="Összes pénznem"
                options={[{ value: "", label: "Összes pénznem" }, ...(meta?.currencies || []).map((c) => ({ value: c.code, label: `${c.code} - ${c.name}` }))]}
              />
            </label>
            <label className={label}>
              Állapot
              <SmartSelect
                value={status}
                onChange={setStatus}
                placeholder="Minden állapot"
                options={[
                  { value: "", label: "Minden állapot" },
                  { value: "draft", label: "Vázlat" },
                  { value: "parsed", label: "Ellenőrizve" },
                  { value: "needs_review", label: "Ellenőrzés szükséges" },
                  { value: "review", label: "Folyamatban" },
                  { value: "committed", label: "Készletre véve" },
                ]}
              />
            </label>
            </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={primaryBtn} onClick={applyListFilters} disabled={busy} type="button"><Search size={15} /> Keresés</button>
              <button className={neutralBtn} onClick={resetFilters} disabled={busy} type="button"><X size={15} /> Alaphelyzet</button>
            </div>
          </div>
        </section>

        <section className={card}>
          <SectionTitle icon={<CalendarDays size={16} />} title="Áttekintés" />
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className={statCard}><p className="text-xs uppercase tracking-[0.06em] text-white/62">Receptiók</p><p className="mt-0.5 text-lg text-white">{listReady ? totals.count : "–"}</p></div>
            <div className={statCard}><p className="text-xs uppercase tracking-[0.06em] text-white/62">Terméksor</p><p className="mt-0.5 text-lg text-white">{listReady ? totals.lines : "–"}</p></div>
            <div className={statCard}><p className="text-xs uppercase tracking-[0.06em] text-white/62">Darab</p><p className="mt-0.5 text-lg text-white">{listReady ? totals.qty : "–"}</p></div>
            <div className={statCard}><p className="text-xs uppercase tracking-[0.06em] text-white/62">Számlák bruttó értéke</p><div className="mt-0.5 text-lg text-white"><ReceptionAmountTotals ready={listReady} visible={purchaseValuesVisible} value={selectedPaymentBucket.gross} /></div></div>
            <div className={statCard}><p className="text-xs uppercase tracking-[0.06em] text-white/62">Jelenlegi eladási érték</p><p className="mt-0.5 text-lg text-[#d7fffd]">{listReady ? money(totals.salesValueRon, "RON") : "–"}</p></div>
            <div className="rounded-xl border border-[#2a8d8b]/55 bg-[#2a8d8b] px-2.5 py-1.5"><p className="text-xs uppercase tracking-[0.06em] text-white/72">Eladási TVA</p><p className="mt-0.5 text-lg text-white">{salesTvaText}</p></div>
          </div>
        </section>

        <section className={`${card} aif-reception-list`}>
          <style>{receptionListLayoutCss}</style>
          <div className="aif-reception-payment-head border-b border-white/12 bg-[#404a5b] px-4 py-3">
            <div className="aif-reception-payment-summary">
              <div className="min-w-0 shrink-0">
                <p className="text-xs uppercase tracking-[0.18em] text-white/40">AllInFashion</p>
                <h2 className="mt-1 text-base font-normal text-white">Receptió lista</h2>
              </div>
              <div className="min-w-0 border-l-2 pl-3" style={{borderColor:paymentStatusFilter === "paid" ? "#108D8B" : "#E21C2A"}} aria-live="polite">
                <p className="text-[10px] text-white/68">{paymentStatusFilter === "paid" ? "Kifizetett összeg" : "Fizetendő összesen"}</p>
                <div className="mt-0.5 text-[18px] font-medium leading-tight text-white">
                  <ReceptionAmountTotals ready={listReady} visible={purchaseValuesVisible} value={paymentStatusFilter === "paid" ? selectedPaymentBucket.paid : selectedPaymentBucket.due} />
                </div>
              </div>
            </div>
            <div className="aif-reception-payment-tabs" role="group" aria-label="Fizetési állapot szerinti szűrés">
              {([ ["all", "Összes"], ["unpaid", "Fizetetlen"], ["partial", "Részben fizetve"], ["paid", "Kifizetve"] ] as const).map(([value,labelText]) => {
                const active = paymentStatusFilter === value;
                const accent = value === "all" ? "#108D8B" : RECEPTION_PAYMENT_COLORS[value];
                const bucket = paymentBuckets[value];
                const amount = value === "all" ? bucket.gross : value === "paid" ? bucket.paid : bucket.due;
                const hint = value === "all" ? "Bruttó számlaérték" : value === "paid" ? "Kifizetett összeg" : "Fennmaradó tartozás";
                return <button key={value} type="button" onClick={() => setPaymentStatusFilter(value)} disabled={!listReady || busy}
                  aria-pressed={active} title={hint}
                  style={active ? {borderColor:accent,backgroundColor:value === "all" ? "#108D8B" : `${accent}20`,boxShadow:`inset 0 0 0 1px ${accent}44`} : undefined}
                  className={`flex min-h-[58px] flex-col justify-center gap-1 rounded-xl border px-2.5 py-2 text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7bd7d4]/60 disabled:opacity-50 ${active ? "" : "border-white/20 bg-[#293548] hover:border-white/55 hover:bg-[#3b485a]"}`}>
                  <span className="flex w-full min-w-0 items-center gap-1.5 text-[11px] font-medium leading-[1.25]">
                    {value !== "all" && <span className="h-2 w-2 shrink-0 rounded-full" style={{backgroundColor:accent,boxShadow:`0 0 0 2px ${accent}22`}} />}
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{labelText}</span>
                    <span className="shrink-0 rounded-md bg-white/12 px-1.5 py-0.5 tabular-nums">{listReady ? bucket.count : "–"}</span>
                  </span>
                  <span className="w-full text-[13px] font-medium leading-tight"><ReceptionAmountTotals ready={listReady} visible={purchaseValuesVisible} value={amount} /></span>
                </button>;
              })}
            </div>
          </div>
          <div className="min-w-0">
            <div className="aif-reception-list-desktop" aria-label="Receptiólista">
              <table className="aif-reception-list-table text-left text-[12px]">
                <colgroup>
                  {receptionListColumns.map((width, idx) =>
                    <col key={idx} style={{ width }} />)}
                </colgroup>
                <thead className="bg-[#293448] text-[10px] font-medium uppercase tracking-[0.025em] text-white/85 [&_th]:font-medium">
                  <tr className="[&_th]:px-2 [&_th]:py-3">
                    <th className="!px-1 text-center">
                      <button type="button" onClick={() => setReceptionListNumberDescending((current) => !current)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#8fe9e5]/45 bg-[#2a8d8b] text-white transition hover:bg-[#319c99]"
                        title="Sorszámozás irányának megfordítása" aria-label="Sorszámozás irányának megfordítása">
                        {receptionListNumberDescending ? <ChevronDown size={14}/> : <ChevronUp size={14}/>}
                      </button>
                    </th>
                    <th>Számlaszám</th>
                    <th>Beszállító</th>
                    <th>Számla / bevételezés</th>
                    <th className="text-right">Beszerzési érték</th>
                    <th className="text-right text-[#baf7f3]">Eladási érték (RON)</th>
                    <th className="text-center">Db</th>
                    <th className="text-center">Készlet</th>
                    <th className="text-center">Fizetés</th>
                    <th className="text-center"><span className="sr-only">Műveletek</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.085]">
                  {visibleReceptions.map((r, index) => {
                    const displayReceptionNo = receptionListNumberDescending ? visibleReceptions.length - index : index + 1;
                    return <tr key={r.id} className="group/rec transition-colors hover:bg-[#617286]/25">
                      <td className="px-1 py-2.5 text-center text-[10px] font-normal tabular-nums text-white">{displayReceptionNo}</td>
                      <td className="min-w-0 px-2 py-2.5"><span className="block break-words [overflow-wrap:anywhere] text-[12px] font-medium leading-[1.4] text-white" title={cell(r.invoice_number)}>{cell(r.invoice_number)}</span></td>
                      <td className="px-2 py-2.5">
                        <span className="block break-words [overflow-wrap:anywhere] text-[12px] font-medium leading-5 text-white" title={supplierDisplayName(r.supplier_name)}>{supplierDisplayName(r.supplier_name)}</span>
                        <span className="mt-0.5 block [overflow-wrap:anywhere] text-[10px] font-normal text-white">{cell(r.location_name)}</span>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="space-y-1 tabular-nums">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5"><span className="text-[10px] font-normal text-white">Számla</span><span className="whitespace-nowrap text-[12px] font-normal text-white">{dateText(r.invoice_date)}</span></div>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5"><span className="text-[10px] font-normal text-white">Bevét.</span><span className="whitespace-nowrap text-[12px] font-normal text-white">{dateText(r.reception_date)}</span></div>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">
                        <span className="block whitespace-normal text-[12px] font-medium text-white"><ReceptionPurchaseValue visible={purchaseValuesVisible} value={r.invoice_gross} currency={r.currency_code} /></span>
                        <span className="mt-1 block whitespace-normal text-[10px] font-normal text-white">Nettó: <ReceptionPurchaseValue visible={purchaseValuesVisible} value={receptionNetInvoiceValue(r)} currency={r.currency_code} /></span>
                      </td>
                      <td className="whitespace-normal px-2 py-2.5 text-right text-[12px] font-medium tabular-nums text-white">{money(receptionCurrentSalesTotalRon(r), "RON")}</td>
                      <td className="px-1 py-2.5 text-center text-[12px] font-medium tabular-nums text-white">{r.total_qty || 0}</td>
                      <td className="px-1 py-2.5 text-center"><span className={`inline-flex max-w-full items-center justify-center whitespace-normal rounded-full border border-transparent px-2 py-1 leading-4 text-[11px] font-medium ${receptionStatusBadgeClass(r.status)}`}>{statusText(r.status)}</span></td>
                      <td className="px-1 py-2.5"><ReceptionPaymentBadge item={r} purchaseValuesVisible={purchaseValuesVisible} disabled={paymentSaving || r.status === "cancelled"} onClick={() => openReceptionPayment(r)}/></td>
                      <td className="py-2 pl-2 pr-[18px]"><div className="flex w-full items-center justify-end gap-1.5">
                        <button className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/12 bg-white/[0.045] text-white/75 transition hover:border-[#7bd7d4]/35 hover:bg-[#2a8d8b]/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7bd7d4]/60 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => openDetail(r.id)} disabled={busy} type="button" title={r.status === "committed" ? "Adatok" : "Folytatás"} aria-label="Receptió megnyitása"><Eye size={13}/></button>
                        <ReceptionActionsMenu disabled={busy} canDelete={Boolean(r.can_delete)} onVerification={() => void exportReceptionVerificationPdf(r.id)} onPdf={() => void exportReceptionPdf(r.id)} onDelete={() => setDeleteTarget(r)} />
                      </div></td>
                    </tr>;
                  })}
                  {!visibleReceptions.length && <tr><td className="px-2 py-8 text-center text-white" colSpan={10}>{!listReady ? (busy ? "Receptiók betöltése…" : "A lista nem tölthető be. Frissítsd a keresést.") : "Nincs receptió a kiválasztott szűrésben."}</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="aif-reception-list-cards gap-3 p-3">
              {visibleReceptions.map((r, index) => {
                const displayReceptionNo = receptionListNumberDescending ? visibleReceptions.length - index : index + 1;
                return (
                <div key={r.id} className="min-w-0 rounded-2xl border border-white/12 bg-white/[0.05] p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-[200px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border border-[#7bd7d4]/24 bg-[#2a8d8b]/14 px-1.5 text-[10px] tabular-nums text-[#d7fffd]">{displayReceptionNo}</span>
                        <p className="min-w-0 break-words [overflow-wrap:anywhere] text-sm font-semibold text-white">{cell(r.invoice_number)}</p>
                      </div>
                      <p className="mt-1 [overflow-wrap:anywhere] text-[12px] font-medium text-white">{supplierDisplayName(r.supplier_name)} • {cell(r.location_name)}</p>
                    </div>
                    <span className={`inline-flex max-w-full items-center justify-center whitespace-normal [overflow-wrap:anywhere] rounded-full border px-2.5 py-1 text-[11px] ${receptionStatusBadgeClass(r.status)}`}>{statusText(r.status)}</span>
                  </div>
                  <div className="mt-2 grid min-w-0 grid-cols-2 gap-2 text-xs [&>div]:min-w-0 [&>div]:[overflow-wrap:anywhere]">
                    <div className={statCard}><p className="text-[12px] uppercase text-white">Számla dátuma</p><p>{dateText(r.invoice_date)}</p><p className="mt-1.5 text-[12px] font-medium text-white">Bevételezés: {dateText(r.reception_date)}</p></div>
                    <div className={statCard}><p className="text-[12px] uppercase text-white">Nettó érték</p><p><ReceptionPurchaseValue visible={purchaseValuesVisible} value={receptionNetInvoiceValue(r)} currency={r.currency_code} /></p></div>
                    <div className={statCard}><p className="text-[12px] uppercase text-white">Végösszeg</p><p><ReceptionPurchaseValue visible={purchaseValuesVisible} value={r.invoice_gross} currency={r.currency_code} /></p></div>
                    <div className={statCard}><p className="text-[12px] uppercase text-white">Darab</p><p>{r.total_qty || 0}</p></div>
                    <div className="col-span-2 rounded-2xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/12 p-4"><p className="text-[11px] uppercase text-[#cffffd]/70">Jelenlegi eladási érték (RON)</p><p className="mt-1 text-base tabular-nums text-[#eaffff]">{money(receptionCurrentSalesTotalRon(r), "RON")}</p>{Math.round(receptionCurrentSalesTotalRon(r) * 100) !== Math.round(receptionSalesTotalRon(r) * 100) ? <p className="mt-1 text-[12px] text-white">Receptiókori: {money(receptionSalesTotalRon(r), "RON")}</p> : null}</div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <ReceptionPaymentBadge compact item={r} purchaseValuesVisible={purchaseValuesVisible} disabled={paymentSaving || r.status === "cancelled"} onClick={() => openReceptionPayment(r)}/>
                    <div className="flex min-w-0 items-center gap-2">
                    <button
                            className={r.status === "committed" ? tinyIconBtn : tinyBtn}
                            onClick={() => openDetail(r.id)}
                            disabled={busy}
                            type="button"
                            title={r.status === "committed" ? "Adatok" : "Folytatás"}
                            aria-label={r.status === "committed" ? "Adatok" : "Folytatás"}
                          >
                            <Eye size={13} />
                            {r.status === "committed" ? null : "Folytatás"}
                          </button>
                    <ReceptionActionsMenu
                      disabled={busy}
                      canDelete={Boolean(r.can_delete)}
                      onVerification={() => void exportReceptionVerificationPdf(r.id)}
                      onPdf={() => void exportReceptionPdf(r.id)}
                      onDelete={() => setDeleteTarget(r)}
                    />
                    </div>
                  </div>
                </div>
                );
              })}
              {!visibleReceptions.length && <p className="rounded-xl border border-white/12 bg-[#354153] px-3 py-5 text-center text-sm text-white/65">{!listReady ? (busy ? "Receptiók betöltése…" : "A lista nem tölthető be. Frissítsd a keresést.") : "Nincs receptió a megadott szűrés szerint."}</p>}
            </div>
          </div>
        </section>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b111c]/84 p-1.5 backdrop-blur-[7px] sm:p-2">
          <div className="flex max-h-[98vh] w-full max-w-[1760px] flex-col overflow-hidden rounded-[22px] border border-[#9be9e5]/30 bg-[#253143] text-white shadow-[0_34px_120px_rgba(0,0,0,0.74)] ring-1 ring-white/[0.05]">
            <header className="relative shrink-0 overflow-hidden border-b border-white/10 bg-gradient-to-r from-[#203244] via-[#24525a] to-[#2a8d8b] px-4 py-4 sm:px-5">
              <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-white/[0.06] blur-2xl" />
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/[0.09] text-[#dffffd] shadow-[0_10px_30px_rgba(0,0,0,0.16)]">
                    <FileText size={23} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[9px] uppercase tracking-[0.18em] text-white/50">Receptió részletei</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-xl font-medium tracking-tight text-white sm:text-2xl">{cell(detail.item.invoice_number)}</h2>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] ${receptionStatusBadgeClass(detail.item.status)}`}>
                        {statusText(detail.item.status)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/62">
                      <span>{supplierDisplayName(detail.item.supplier_name)}</span>
                      <span className="text-white/25">•</span>
                      <span>{cell(detail.item.location_name)}</span>
                      <span className="text-white/25">•</span>
                      <span>{dateText(detail.item.reception_date)}</span>
                      {(detail.item as any).aviz_number ? (
                        <>
                          <span className="text-white/25">•</span>
                          <span className="font-mono text-[#d7fffd]">AVIZ {String((detail.item as any).aviz_number)}</span>
                        </>
                      ) : null}
                      {((detail.item as any).uit_code || (detail.item as any).uitCode) ? (
                        <>
                          <span className="text-white/25">•</span>
                          <span className="font-mono text-[#d7fffd]">UIT {String((detail.item as any).uit_code || (detail.item as any).uitCode)}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {String(detail.item.status || "").toLowerCase() === "committed" ? (
                    <button className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/16 bg-black/10 px-3 text-xs text-white/90 transition hover:bg-white/[0.09]" type="button" disabled={busy || savingHeader} onClick={() => void (async () => { try { await reloadDetail(detail.item.id); await load(); } catch (error: any) { showError(error?.message || "Az aktuális árak frissítése nem sikerült."); } })()} title="A Raktárban jóváhagyott eladási árak újraolvasása"><RefreshCw size={15} /> Árak frissítése</button>
                  ) : null}
                  <button
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#9be9e5]/36 bg-[#2a8d8b] px-3 text-xs text-white shadow-[0_8px_20px_rgba(42,141,139,0.18)] transition hover:bg-[#319c99]"
                    onClick={() => setReceptionDocumentEditOpen(true)}
                    disabled={busy || savingHeader}
                    type="button"
                    title="Aviz szám és tényleges receptió dátuma"
                  >
                    <CalendarDays size={15} /> Aviz / dátum
                  </button>
                  <button className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/16 bg-black/10 px-3 text-xs text-white/90 transition hover:bg-white/[0.09]" onClick={() => exportReceptionVerificationPdf(detail.item.id)} disabled={busy} type="button">
                    <CheckCircle size={15} /> Ellenőrző PDF
                  </button>
                  <button className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/16 bg-black/10 px-3 text-xs text-white/90 transition hover:bg-white/[0.09]" onClick={() => exportReceptionPdf(detail.item.id)} disabled={busy} type="button">
                    <FileText size={15} /> PDF
                  </button>
                  <button className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/[0.08] px-3 text-xs text-white transition hover:bg-white/[0.13]" onClick={() => setDetail(null)} disabled={savingHeader} type="button">
                    <X size={15} /> Bezárás
                  </button>
                </div>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#2d394b] to-[#263143] p-2.5 pr-3 sm:p-3 sm:pr-4 [&::-webkit-scrollbar]:w-3 [&::-webkit-scrollbar-track]:bg-[#1b2533] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-[#1b2533] [&::-webkit-scrollbar-thumb]:bg-[#39a9a5]" style={{ scrollbarColor: "#39a9a5 #1b2533", scrollbarWidth: "auto", scrollbarGutter: "stable" }}>
              <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.3fr_0.76fr_0.65fr_0.82fr_0.9fr]">
                <div className="relative overflow-hidden rounded-[24px] border border-[#a9f3ef]/36 bg-gradient-to-br from-[#2a8d8b] to-[#216e70] p-4 shadow-[0_16px_36px_rgba(42,141,139,0.20)]">
                  <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/[0.08] blur-xl" />
                  <p className="relative text-[9px] uppercase tracking-[0.14em] text-[#eaffff]/64">Számla bruttó végösszeg</p>
                  <p className="relative mt-1 text-3xl tracking-tight text-white sm:text-4xl">{money(detail.item.invoice_gross, detail.item.currency_code)}</p>
                  <div className="relative mt-3 flex flex-wrap gap-2 text-[10px] text-white/78">
                    <span className="rounded-full border border-white/15 bg-black/10 px-2.5 py-1">Nettó {money((detail.item as any).invoice_net ?? receptionNetInvoiceValue(detail.item), detail.item.currency_code)}</span>
                    {n((detail.item as any).invoice_vat) > 0 ? <span className="rounded-full border border-white/15 bg-black/10 px-2.5 py-1">TVA {money((detail.item as any).invoice_vat, detail.item.currency_code)}</span> : null}
                    <span className="rounded-full border border-white/15 bg-black/10 px-2.5 py-1">{cell(detail.item.currency_code)}</span>
                    <span className="rounded-full border border-white/15 bg-black/10 px-2.5 py-1">Árfolyam {compactReceptionDecimal(detail.item.exchange_rate_to_ron) || "-"}</span>
                    {detail.item.purchase_order_id ? (
                      <button className="rounded-full border border-orange-100/25 bg-orange-300/12 px-2.5 py-1 text-orange-50 transition hover:bg-orange-300/18" onClick={() => openLinkedPurchaseOrder(detail.item.purchase_order_id)} type="button">
                        {detail.item.purchase_order_number || "Kapcsolt rendelés"}
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-[24px] border border-white/10 bg-[#344155]/90 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.12)]">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-white/46">Számla nettó</p>
                  <p className="mt-2 text-2xl tracking-tight text-white">{money((detail.item as any).invoice_net ?? receptionNetInvoiceValue(detail.item), detail.item.currency_code)}</p>
                  <p className="mt-2 text-[10px] text-white/46">A számla pénzügyi fejadata</p>
                </div>

                <div className="rounded-[24px] border border-white/10 bg-[#344155]/90 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.12)]">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-white/40">Mennyiség</p>
                  <div className="mt-2 flex items-end gap-2">
                    <p className="text-3xl tracking-tight text-white">{detail.item.total_qty || 0}</p>
                    <span className="pb-1 text-xs text-white/42">db</span>
                  </div>
                  <p className="mt-2 text-[10px] text-white/38">{detail.item.line_count || 0} terméksor</p>
                </div>

                <div className="rounded-[24px] border border-[#7bd7d4]/30 bg-[#24545a] p-4 shadow-[0_12px_28px_rgba(0,0,0,0.12)]">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-[#cffffd]/70">Jelenlegi eladási érték</p>
                  <p className="mt-2 text-2xl tabular-nums tracking-tight text-[#eaffff]">{money(receptionCurrentSalesTotalRon(detail.item), "RON")}</p>
                  <p className="mt-2 text-[10px] text-white/56">Az aktuális raktári eladási árak × a receptió darabszámai.</p>
                  {Math.round(receptionCurrentSalesTotalRon(detail.item) * 100) !== Math.round(receptionSalesTotalRon(detail.item) * 100) ? <p className="mt-1 text-[10px] text-[#cffffd]/75">Receptiókori érték: {money(receptionSalesTotalRon(detail.item), "RON")}</p> : null}
                </div>

                <div className="rounded-[24px] border border-[#7bd7d4]/22 bg-[#29464f] p-4 shadow-[0_12px_28px_rgba(0,0,0,0.12)]">
                  <p className="text-[9px] uppercase tracking-[0.14em] text-[#cffffd]/48">Eladási TVA</p>
                  <p className="mt-2 text-2xl tracking-tight text-[#eaffff]">{salesTvaText}</p>
                  <button className="mt-3 text-[10px] text-[#bdf8f5] underline decoration-[#7bd7d4]/30 underline-offset-4" onClick={() => setSalesTvaModalOpen(true)} disabled={salesTvaSettingsLoading} type="button">
                    Központi beállítás
                  </button>
                </div>
              </section>

              {detailBalance ? (
                <section className={`mt-3 overflow-hidden rounded-[18px] border ${
                  detailBalance.isOk
                    ? "border-[#69d7d0]/24 bg-[#2a8d8b]/8"
                    : detailBalance.isSmallDifference
                      ? "border-amber-200/26 bg-amber-400/[0.07]"
                      : "border-rose-200/28 bg-rose-500/[0.08]"
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${detailBalance.ledClassName}`} />
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-[0.13em] text-white/48">Számla egyeztetés</p>
                        <p className="mt-0.5 text-[15px] text-white/92">
                          Különbözet: <span className={detailBalance.isOk ? "text-[#d7fffd]" : detailBalance.isSmallDifference ? "text-amber-50" : "text-rose-50"}>{money(detailBalance.diff, detail.item.currency_code)}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-white/72">
                      <span className="rounded-lg border border-white/10 bg-black/10 px-2.5 py-1.5">{detailBalance.invoiceAmountLabel} {money(detailBalance.enteredInvoiceAmount, detail.item.currency_code)}</span>
                      <span className="rounded-lg border border-white/10 bg-black/10 px-2.5 py-1.5">Eredeti sorok {money(detailBalance.originalRowsValue, detail.item.currency_code)}</span>
                      {detailBalance.movedRowsValue > 0 ? <span className="rounded-lg border border-sky-200/20 bg-sky-300/[0.08] px-2.5 py-1.5 text-sky-50">Áthelyezve +{money(detailBalance.movedRowsValue, detail.item.currency_code)}</span> : null}
                      {detailBalance.movedRowsValue > 0 ? <span className="rounded-lg border border-white/10 bg-black/10 px-2.5 py-1.5">Minden termék {money(detailBalance.rowsValue, detail.item.currency_code)}</span> : null}
                      {Math.abs(detailBalance.shipping) > 0.0001 ? <span className="rounded-lg border border-white/10 bg-black/10 px-2.5 py-1.5">Szállítás {money(detailBalance.shipping, detail.item.currency_code)}</span> : null}
                      <span className={`rounded-full border px-2.5 py-1.5 ${detailBalance.badgeClassName}`}>{detailBalance.status}</span>
                    </div>
                  </div>
                  {detailBalance.movedRowsValue > 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-100/10 bg-sky-300/[0.045] px-4 py-2.5 text-[11px] text-sky-50/82">
                      <span>{detailBalance.movedRowsCount} áthelyezett sor • {detailBalance.movedQty} db • +{money(detailBalance.movedRowsValue, detail.item.currency_code)}. Ezek látszanak a receptióban, de az eredeti számla egyeztetésébe nem számítanak bele.</span>
                      <span className="rounded-full border border-sky-100/16 bg-black/10 px-2.5 py-1 text-[10px] text-sky-50/76">Nyomkövetett áthelyezés</span>
                    </div>
                  ) : null}
                </section>
              ) : null}

              <details className="group mt-3 overflow-hidden rounded-[20px] border border-white/9 bg-[#303c4f]/72" open={String(detail.item.status || "").toLowerCase() !== "committed"}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-white/[0.025] [&::-webkit-details-marker]:hidden">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.14em] text-white/38">Receptió fejadatai</p>
                    <p className="mt-0.5 text-sm text-white/82">Számlaadatok és beszerzési beállítások</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className="hidden h-9 items-center gap-2 rounded-xl border border-[#7bd7d4]/34 bg-[#2a8d8b]/16 px-3 text-xs text-[#d7fffd] hover:bg-[#2a8d8b]/24 sm:inline-flex" onClick={(event) => { event.preventDefault(); void saveReceptionHeader(); }} disabled={busy || savingHeader} type="button">
                      <Save size={14} /> Mentés
                    </button>
                    <ChevronDown size={17} className="text-white/42 transition-transform group-open:rotate-180" />
                  </div>
                </summary>
                <div className="border-t border-white/8 bg-[#2b3749]/76 p-4">
                  <style>{receptionHeaderGridCss}</style>
                  <fieldset disabled={savingHeader} className="aif-rec-head-layout space-y-3.5 border-0 p-0 m-0">
                    <div className="aif-rec-head-row1">
                      <label className={lightLabel}>Számlaszám<input className={lightInput} value={receptionDraft.invoiceNumber || ""} onChange={(e) => updateReceptionDraft("invoiceNumber", e.target.value)} /></label>
                      <label className={lightLabel}>Aviz szám<input className={`${lightInput} font-mono tracking-[0.03em]`} value={receptionDraft.avizNumber || ""} onChange={(e) => updateReceptionDraft("avizNumber", e.target.value.toUpperCase().replace(/\s+/g, "").slice(0, 80))} placeholder={avizSettings.previewNumber || "pl. AVZ/2026/000001"} /></label>
                      <label className={lightLabel}>UIT kód<input className={`${lightInput} font-mono tracking-[0.04em]`} maxLength={64} value={receptionDraft.uitCode || ""} onChange={(e) => updateReceptionDraft("uitCode", e.target.value.toUpperCase().replace(/\s+/g, "").slice(0, 64))} placeholder="UIT kód" /></label>
                      <div className={lightLabel}><span>Számla dátuma</span><HungarianDatePicker compact disabled={savingHeader} value={receptionDraft.invoiceDate || ""} ariaLabel="Számla dátuma" onChange={(v)=>updateReceptionDraft("invoiceDate",v)} /></div>
                      <div className={lightLabel}><span>Receptió dátuma</span><div className="flex min-w-0 flex-wrap items-center gap-1"><div className="min-w-[118px] flex-1"><HungarianDatePicker compact disabled={savingHeader} value={receptionDraft.receptionDate || ""} ariaLabel="Receptió dátuma" onChange={(v)=>updateReceptionDraft("receptionDate",v)} /></div><button type="button" className={`${tinyBtn} h-10 px-2`} disabled={savingHeader || committingRows} onClick={() => updateReceptionDraft("receptionDate", receptionQuickDate(-1))}>Tegnap</button><button type="button" className={`${tinyBtn} h-10 px-2`} disabled={savingHeader || committingRows} onClick={() => updateReceptionDraft("receptionDate", receptionQuickDate(0))}>Ma</button></div></div>
                    </div>
                    <div className="aif-rec-head-row2">
                      <div className={lightLabel}><span>Pénznem</span><SmartSelect shortLabel ariaLabel="Pénznem" disabled={savingHeader} value={receptionDraft.currencyCode || ""} onChange={(v)=>updateReceptionDraft("currencyCode",v)} options={(meta?.currencies || []).map(c=>({value:c.code,label:`${c.code} · ${c.name}`}))} /></div>
                      <label className={lightLabel}>Árfolyam RON<input className={`${lightInput} text-right tabular-nums`} inputMode="decimal" value={receptionDraft.exchangeRateToRon || ""} onBlur={()=>updateReceptionDraft("exchangeRateToRon",compactReceptionDecimal(receptionDraft.exchangeRateToRon))} onChange={(e) => updateReceptionDraft("exchangeRateToRon", e.target.value)} /></label>
                      <div className={lightLabel}><span>Beszerzési TVA</span><SmartSelect ariaLabel="Beszerzési TVA" disabled={savingHeader} value={receptionDraft.tvaMode || "no_tva"} onChange={(v)=>updateReceptionDraft("tvaMode",v)} options={[{value:"no_tva",label:"Nincs beszerzési TVA"},{value:"without_tva",label:"Nettó vételár + TVA"},{value:"with_tva",label:"Bruttó vételár, TVA benne van"}]} /></div>
                      <label className={lightLabel}>TVA %<input className={`${lightInput} text-right tabular-nums !px-2`} inputMode="decimal" disabled={receptionDraft.tvaMode === "no_tva"} value={receptionDraft.tvaMode === "no_tva" ? "0" : (receptionDraft.tvaRate || "")} onBlur={()=>updateReceptionDraft("tvaRate",compactReceptionDecimal(receptionDraft.tvaRate))} onChange={(e) => updateReceptionDraft("tvaRate", e.target.value)} /></label>
                      <label className={lightLabel}>Szállítás<input className={`${lightInput} text-right tabular-nums`} inputMode="decimal" value={receptionDraft.shippingCost || ""} onChange={(e) => updateReceptionDraft("shippingCost", e.target.value)} /></label>
                      <label className={lightLabel}>{receptionDraft.tvaMode === "without_tva" ? "Számla nettó összege" : receptionDraft.tvaMode === "with_tva" ? "Számla bruttó összege" : "Számla összege"}<input className={`${lightInput} text-right tabular-nums`} value={receptionDraft.invoiceGross || ""} onChange={(e) => updateReceptionDraft("invoiceGross", e.target.value)} /></label>
                      <div className={`${lightLabel} aif-rec-foreign-group`}><span className="text-[#d5eeed]">Számla devizaösszege</span><div className="flex min-w-0 gap-1.5"><input aria-label="Számla devizaösszege" className={`${lightInput} !w-0 flex-1 text-right tabular-nums`} inputMode="decimal" maxLength={64} placeholder="" value={receptionDraft.foreignAmount || ""} onChange={(e)=>updateReceptionDraft("foreignAmount",e.target.value)} onBlur={()=>{try{updateReceptionDraft("foreignAmount",formatReceptionForeignAmount(receptionForeignAmount(receptionDraft.foreignAmount || "")));}catch{}}} /><div className="w-[78px] shrink-0"><SmartSelect shortLabel ariaLabel="Deviza" disabled={savingHeader} value={receptionDraft.foreignCurrency || ""} options={RECEPTION_FOREIGN_OPTIONS} onChange={(v)=>updateReceptionDraft("foreignCurrency",v)} /></div></div></div>
                      <div className={`${lightLabel} aif-rec-bnr`}><span className="truncate text-[#d5eeed]" title={bnrReference.quote ? `BNR · ${bnrReference.quote.rateDate}${bnrReference.quote.exactDate ? "" : " · utolsó elérhető jegyzés"}` : "BNR árfolyam"}>BNR árfolyam{bnrReference.quote ? ` · ${huDate(bnrReference.quote.rateDate)}` : ""}</span><div role="status" aria-live="polite" className="flex h-10 min-w-0 items-center justify-between gap-1.5 rounded-xl border border-[#7bd7d4]/24 bg-[#243747] px-2.5 text-xs tabular-nums text-[#ddfafa]" title={bnrReference.quote ? `${bnrReference.quote.multiplier} ${bnrReference.quote.currency} = ${bnrReference.quote.rate.replace(".",",")} RON · ${bnrReference.quote.rateDate}` : undefined}><span className="min-w-0 truncate">{bnrReference.loading ? "Betöltés…" : bnrReference.quote ? `${bnrReference.quote.multiplier} ${bnrReference.quote.currency} = ${bnrReference.quote.rate.replace(".", ",")} RON` : bnrReference.error || "–"}</span><Lock size={13} className="shrink-0 text-[#91d6d3]" /></div></div>
                    </div>
                    <div className="aif-rec-head-row3">
                      <label className={lightLabel}>Megjegyzés<input className={lightInput} value={receptionDraft.note || ""} onChange={(e) => updateReceptionDraft("note", e.target.value)} /></label>
                    </div>
                    <div className="flex items-end sm:hidden"><button className={primaryBtn} onClick={saveReceptionHeader} disabled={busy || savingHeader} type="button"><Save size={14} /> Mentés</button></div>
                  </fieldset>
                </div>
              </details>

              <section className="mt-3 overflow-hidden rounded-[18px] border border-[#7bd7d4]/14 bg-[#253244] shadow-[0_16px_38px_rgba(0,0,0,0.16)]">
                <div className="flex flex-col gap-3 border-b border-white/8 bg-gradient-to-r from-[#26384a] to-[#294b52] px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[11px] uppercase tracking-[0.13em] text-[#d9fffd]/78">Terméksorok</p>
                      <span className="rounded-full border border-white/10 bg-black/10 px-2.5 py-1 text-[10px] text-white/58">{visibleRows.length} sor</span>
                      {selectedVisibleCount ? <span className="rounded-full border border-[#9be9e5]/30 bg-[#2a8d8b]/18 px-2.5 py-1 text-[10px] text-[#d7fffd]">{selectedVisibleCount} kijelölve</span> : null}
                    </div>
                    
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" aria-pressed={rowStatusFilter === 'error'}
                      className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs ${rowStatusFilter === 'error' ? 'border-rose-200/60 bg-rose-500/20 text-rose-50' : 'border-white/25 bg-white/5 text-white/90'}`}
                      onClick={() => setRowStatusFilter(rowStatusFilter === 'error' ? 'all' : 'error')}>
                      <AlertTriangle size={14} /> Csak hibás sorok ({errorRowCount})
                    </button>
                    <div className="w-[190px] min-w-0"><SmartSelect compact ariaLabel="Terméksorok szűrése" value={rowStatusFilter} onChange={setRowStatusFilter} options={[{value:"active",label:"Még dolgozandó sorok"},{value:"all",label:"Minden sor"},{value:"committed",label:"Készletre vett"},{value:"error",label:`Hibás (${errorRowCount})`},{value:"ignored",label:"Kihagyott"}]} /></div>
                    <button className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-3 text-[11px] text-white/78 hover:bg-white/[0.08]" onClick={selectReadyRows} disabled={busy || savingRows || committingRows} type="button">Kész sorok kijelölése</button>
                    <button className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-3 text-[11px] text-white/78 hover:bg-white/[0.08]" onClick={saveRowEdits} disabled={busy || savingRows || committingRows || !visibleRows.length} type="button"><Save size={13} /> Sorok mentése</button>
                    <button className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#9be9e5]/36 bg-[#2a8d8b] px-3 text-[11px] text-white shadow-[0_8px_20px_rgba(42,141,139,0.18)] hover:bg-[#319c99] disabled:opacity-40" onClick={commitSelectedRows} disabled={busy || savingRows || committingRows || !selectedVisibleCount} type="button"><CheckCircle size={14} /> Kijelöltek készletre</button>
                  </div>
                </div>

                <div className="hidden xl:block">
                  <div className="p-2.5">
                    <div className="sticky top-0 z-20 grid grid-cols-[32px_44px_minmax(390px,2.2fr)_54px_126px_46px_104px_112px_106px_118px_98px] items-center gap-1.5 rounded-t-[14px] border border-white/[0.08] bg-[#263b4f]/[0.995] px-3 py-2.5 text-[10px] font-normal uppercase tracking-[0.055em] text-white/[0.74] shadow-[0_10px_26px_rgba(0,0,0,0.28)] backdrop-blur-xl">
                      <span className="text-center">✓</span>
                      <span className="flex justify-center">
                        <button
                          type="button"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#8fe9e5]/45 bg-[#2a8d8b] text-white shadow-[0_4px_12px_rgba(42,141,139,0.22)] transition hover:bg-[#319c99]"
                          onClick={() => setRowNumberDescending((current) => !current)}
                          title={rowNumberDescending ? `Kattintás: 1 → ${visibleRows.length} számozás` : `Kattintás: ${visibleRows.length} → 1 számozás`}
                          aria-label="Terméksorok számozási irányának megfordítása"
                        >
                          {rowNumberDescending ? <ChevronDown size={14} strokeWidth={2.4} /> : <ChevronUp size={14} strokeWidth={2.4} />}
                        </button>
                      </span>
                      <span>Termék / azonosítók</span>
                      <span className="text-center">Méret</span>
                      <span>Szín</span>
                      <span className="text-center">Db</span>
                      <span className="text-right">Vételár / db</span>
                      <span className="text-right text-[#dffefd]">Vételár össz.</span>
                      <span className="text-right" title="Készletre vett soroknál a Raktár aktuális eladási ára látható; az eredeti ár történeti adatként megmarad.">Jelenlegi ár / db</span>
                      <span className="text-right text-[#aef5f1]">Eladási érték <span className="block text-[8px] normal-case tracking-normal text-[#8fe9e5]/70">TVA {salesTvaShort(salesTvaSettings)}</span></span>
                      <span className="text-center"><span className="sr-only">Műveletek</span></span>
                    </div>

                    <div className="overflow-hidden rounded-b-[14px] border-x border-b border-white/[0.12] bg-[#30465a]">
                      {visibleRows.map((r) => {
                        const originalIndex = (detail.rows || []).indexOf(r);
                        const displayRowNo = rowNumberDescending ? detail.rows.length - originalIndex : originalIndex + 1;
                        const draft: any = rowDrafts[r.id] || r.normalized || {};
                        const editable = rowCanEdit(r);
                        const canCommitOrMove = rowCanWork(r);
                        const checked = canCommitOrMove && selectedRows.has(r.id);
                        const exchangeRate = n(receptionDraft.exchangeRateToRon || detail.item.exchange_rate_to_ron) || 1;
                        const sourceCurrency = String(receptionDraft.currencyCode || detail.item.currency_code || "RON").toUpperCase() || "RON";
                        const rowQty = n(draft.qty ?? r.qty ?? r.normalized?.qty);
                        const buyUnitPrice = n(draft.buyPrice ?? r.buy_price);
                        const buyLineTotal = rowQty * buyUnitPrice;
                        const buyPriceRonPreview = buyUnitPrice * exchangeRate;
                        const buyLineTotalRon = buyLineTotal * exchangeRate;
                        const sellUnitPriceRon = rowSellGrossPriceRon(r, draft, salesTvaSettings);
                        const sellLineTotalRon = rowQty * sellUnitPriceRon;
                        const showBuyConversion = sourceCurrency !== "RON" || Math.abs(exchangeRate - 1) > 0.0001;
                        const hasRowError = receptionRowHasActiveError(r);
                        const resolvedColorName = receptionResolvedColorName(r, draft, meta);
                        const resolvedColorCode = receptionRowColorCode(r, draft);
                        const displayColorName = String(draft.colorName || resolvedColorName || "").trim();
                        const colorSwatch = receptionColorSwatch(displayColorName);
                        const moveMeta = receptionRowMoveMeta(r, rowDrafts);
                        const rowTone = r.status === "committed"
                          ? "bg-[#344d62] hover:bg-[#3b586f]"
                          : r.status === "ignored"
                            ? "bg-[#2b3e50]/[0.72] opacity-60"
                            : hasRowError
                              ? "bg-rose-500/[0.11] hover:bg-rose-500/[0.16]"
                              : checked
                                ? "bg-[#35646a] hover:bg-[#3b7076]"
                                : "bg-[#385066] hover:bg-[#405d75]";
                        const statusDot = r.status === "committed" ? "bg-[#4fd1c5]" : r.status === "ignored" ? "bg-slate-400" : hasRowError ? "bg-rose-400" : "bg-amber-300";
                        const statusLabel = r.status === "committed" ? "Kész" : r.status === "ignored" ? "Kihagyva" : hasRowError ? "Hiba" : "Nyitott";
                        return (
                          <article
                            key={r.id}
                            className={`relative grid min-h-[88px] grid-cols-[32px_44px_minmax(390px,2.2fr)_54px_126px_46px_104px_112px_106px_118px_98px] items-center gap-1.5 border-b border-white/[0.10] px-3 py-2.5 transition-colors last:border-b-0 ${rowTone}`}
                          >
                            <span className={`absolute inset-y-0 left-0 w-[3px] ${r.status === "committed" ? "bg-[#2a8d8b]" : hasRowError ? "bg-rose-400" : checked ? "bg-[#7bd7d4]" : "bg-transparent"}`} />

                            <div className="flex justify-center">
                              <input
                                type="checkbox"
                                className="h-4 w-4 rounded accent-[#2a8d8b]"
                                checked={checked}
                                disabled={!canCommitOrMove || hasRowError}
                                onChange={() => toggleRow(r.id)}
                                aria-label={`Sor ${displayRowNo} kijelölése`}
                              />
                            </div>

                            <div className="min-w-0 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <span className={`h-2 w-2 rounded-full ${statusDot}`} />
                                <span className="text-[13px] tabular-nums text-white/[0.96]">{displayRowNo}</span>
                              </div>
                              {hasRowError ? (
                                <button
                                  type="button"
                                  onClick={() => setRowErrorTarget(r)}
                                  className="mt-1 rounded-md border border-rose-300/[0.22] bg-rose-500/[0.15] px-1.5 py-0.5 text-[9px] uppercase tracking-[0.04em] text-rose-50 hover:bg-rose-500/[0.24]"
                                >
                                  Hiba
                                </button>
                              ) : (
                                <span className="mt-1 block text-[9px] uppercase tracking-[0.045em] text-white/[0.58]">{statusLabel}</span>
                              )}
                            </div>

                            <div className="min-w-0 pr-1">
                              {hasRowError && <button type="button" onClick={() => setRowErrorTarget(r)}
                                className="mb-1 block w-full text-left text-xs leading-5 text-rose-100 hover:underline">
                                {humanReceptionRowError(receptionRowErrorMessages(r)[0] || 'A sor ellenőrzést igényel.', r)}
                              </button>}
                              <div className="flex min-w-0 items-center gap-2">
                                <input
                                  className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 text-[15px] tracking-[0.003em] text-white outline-none placeholder:text-white/[0.28] focus:text-[#eaffff] disabled:text-white/[0.90] disabled:opacity-100"
                                  value={String(draft.titleRo ?? "")}
                                  disabled={!editable}
                                  onChange={(e) => updateRowDraft(r.id, "titleRo", e.target.value)}
                                  title={String(draft.titleRo ?? "")}
                                  placeholder="Terméknév"
                                />
                                {moveMeta ? <span className="shrink-0 rounded-md border border-sky-200/20 bg-sky-300/[0.09] px-2 py-1 text-[9px] uppercase tracking-[0.05em] text-sky-50/86" title="Másik receptióból áthelyezett sor">Áthelyezett</span> : null}
                              </div>
                              <div className="mt-2.5 grid min-w-0 grid-cols-[minmax(0,1.08fr)_minmax(0,0.78fr)_minmax(0,1.48fr)] gap-4">
                                <label className="flex min-w-0 items-center gap-2 border-r border-white/[0.10] pr-3">
                                  <span className="shrink-0 text-[11px] uppercase tracking-[0.065em] text-[#bffbf8]/[0.88]">Kód</span>
                                  <input
                                    className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] text-white outline-none focus:text-[#eaffff] disabled:opacity-100"
                                    value={String(draft.supplierProductCode ?? "")}
                                    disabled={!editable}
                                    onChange={(e) => updateRowDraft(r.id, "supplierProductCode", e.target.value)}
                                    title={String(draft.supplierProductCode ?? "")}
                                  />
                                </label>
                                <label className="flex min-w-0 items-center gap-2 border-r border-white/[0.10] pr-3">
                                  <span className="shrink-0 text-[11px] uppercase tracking-[0.065em] text-[#bffbf8]/[0.88]">S/N</span>
                                  <input
                                    className="min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-[14px] text-white outline-none focus:text-[#eaffff] disabled:opacity-100"
                                    value={String(draft.snCod ?? draft.sn_cod ?? "")}
                                    disabled={!editable}
                                    onChange={(e) => updateRowDraft(r.id, "snCod", e.target.value)}
                                    title={String(draft.snCod ?? draft.sn_cod ?? "")}
                                  />
                                </label>
                                <label className="flex min-w-0 items-center gap-2">
                                  <span className="shrink-0 text-[11px] uppercase tracking-[0.065em] text-[#d1fffd]/[0.96]">EAN</span>
                                  <input
                                    className="min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-[14px] tracking-[0.018em] text-[#efffff] outline-none focus:text-white disabled:opacity-100"
                                    value={String(draft.barcode ?? receptionRowBarcode(r) ?? "")}
                                    disabled={!editable}
                                    onChange={(e) => updateRowDraft(r.id, "barcode", e.target.value)}
                                    title={String(draft.barcode ?? receptionRowBarcode(r) ?? "")}
                                  />
                                </label>
                              </div>
                            </div>

                            <div className="flex justify-center">
                              <input
                                className="h-9 w-[50px] rounded-lg border border-white/[0.14] bg-[#263a4e] px-1 text-center text-[13px] text-white outline-none focus:border-[#7bd7d4]/[0.55] focus:ring-1 focus:ring-[#7bd7d4]/[0.16] disabled:opacity-100"
                                value={String(draft.size ?? "")}
                                disabled={!editable}
                                onChange={(e) => updateRowDraft(r.id, "size", e.target.value)}
                              />
                            </div>

                            <div className="min-w-0">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="h-4 w-4 shrink-0 rounded-full border border-white/[0.38] shadow-[0_0_0_2px_rgba(255,255,255,0.045),0_2px_8px_rgba(0,0,0,0.28)]"
                                  style={{ backgroundColor: colorSwatch }}
                                />
                                <input
                                  className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[12px] text-white/[0.95] outline-none placeholder:text-white/[0.34] focus:text-white disabled:opacity-100"
                                  value={displayColorName}
                                  disabled={!editable}
                                  onChange={(e) => updateRowDraft(r.id, "colorName", e.target.value)}
                                  title={displayColorName}
                                  placeholder="Nincs színnév"
                                />
                              </div>
                              <div className="mt-1.5 flex items-center gap-1.5">
                                <span className="text-[9px] uppercase tracking-[0.06em] text-white/[0.52]">Kód</span>
                                <input
                                  className="h-6 w-[76px] rounded-md border border-white/[0.12] bg-[#263a4e] px-1.5 text-center font-mono text-[11px] text-white/[0.86] outline-none focus:border-[#7bd7d4]/[0.42] disabled:opacity-100"
                                  value={String(draft.colorCode || resolvedColorCode || "")}
                                  disabled={!editable}
                                  onChange={(e) => updateRowDraft(r.id, "colorCode", e.target.value)}
                                />
                              </div>
                            </div>

                            <div className="flex justify-center">
                              <input
                                className="h-9 w-[44px] rounded-lg border border-white/[0.14] bg-[#263a4e] px-1 text-center text-[13px] tabular-nums text-white outline-none focus:border-[#7bd7d4]/[0.55] focus:ring-1 focus:ring-[#7bd7d4]/[0.16] disabled:opacity-100"
                                value={String(draft.qty ?? "")}
                                disabled={!canCommitOrMove}
                                onChange={(e) => updateRowDraft(r.id, "qty", e.target.value)}
                              />
                            </div>

                            <div className="min-w-0">
                              <div className="relative">
                                <input
                                  className="h-9 w-full rounded-lg border border-white/[0.14] bg-[#263a4e] pr-8 pl-2 text-right text-[12px] tabular-nums text-white outline-none focus:border-[#7bd7d4]/[0.48] focus:ring-1 focus:ring-[#7bd7d4]/[0.14] disabled:opacity-100"
                                  value={String(draft.buyPrice ?? "")}
                                  disabled={!editable}
                                  onChange={(e) => updateRowDraft(r.id, "buyPrice", e.target.value)}
                                  title="Vételár darabonként"
                                />
                                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[8px] uppercase tracking-[0.03em] text-white/[0.48]">{sourceCurrency}</span>
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="flex min-h-9 items-center justify-end rounded-lg border border-white/[0.14] bg-[#20384b] px-2 text-right text-[13px] tabular-nums text-[#f4ffff]">
                                {money(buyLineTotal, sourceCurrency)}
                              </div>
                              {showBuyConversion ? <p className="mt-1 text-right text-[9px] tabular-nums text-[#d9fffd]/[0.68]">≈ {money(buyLineTotalRon, "RON")}</p> : null}
                            </div>

                            <div className="min-w-0">
                              <div className="relative">
                                <input
                                  className="h-9 w-full rounded-lg border border-[#8ee6e2]/[0.22] bg-[#285159] pr-8 pl-2 text-right text-[12px] tabular-nums text-[#f0ffff] outline-none focus:border-[#7bd7d4]/[0.58] focus:ring-1 focus:ring-[#7bd7d4]/[0.16] disabled:opacity-100"
                                  value={receptionLiveUnitPriceRon(r) === null ? String(draft.sellPrice ?? "") : money(receptionLiveUnitPriceRon(r))}
                                  disabled={!editable || r.status === "committed"}
                                  onChange={(e) => updateRowSellPrice(r.id, e.target.value)}
                                  title={r.status === "committed" ? "Jelenlegi raktári eladási ár (TVA-val). A receptiókori ár megmarad a bizonylaton." : "Eladási ár darabonként"}
                                />
                                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[8px] uppercase tracking-[0.03em] text-[#d9fffd]/[0.60]">RON</span>
                              </div>
                              {receptionPrpInput(r, draft, editable)}
                              {receptionPriceDiffers(r, draft, salesTvaSettings) ? <p className="mt-0.5 text-right text-[9px] tabular-nums text-amber-100/85" title="A lezárt receptióban mentett, változatlan eredeti ár">Receptiókor: {money(rowSellGrossPriceRon(r, draft, salesTvaSettings, true))}</p> : null}
                            </div>

                            <div className="min-w-0">
                              <div className="flex min-h-9 items-center justify-end rounded-lg border border-[#7bd7d4]/[0.30] bg-[#236169] px-2 text-right text-[13px] tabular-nums text-[#f1ffff]">
                                {money(sellLineTotalRon, "RON")}
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-1">
                              <button
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#a4efeb]/[0.40] bg-[#2a8d8b] text-white transition hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-40"
                                onClick={() => saveSingleRow(r.id)}
                                disabled={!editable || busy || savingRows || committingRows || savingRowId === r.id}
                                type="button"
                                title={savingRowId === r.id ? "Mentés folyamatban" : "Sor mentése"}
                              >
                                <Save size={14} />
                              </button>
                              <button
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.22] bg-[#43566b] text-white/[0.84] transition hover:bg-[#3a4a5f] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                                onClick={() => void openMoveReception(r)}
                                disabled={!canCommitOrMove || busy || savingRowId === r.id}
                                type="button"
                                title="Áthelyezés másik receptióba"
                              >
                                <MoveRight size={14} />
                              </button>
                              <button
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/[0.28] bg-rose-500/[0.18] text-rose-100 transition hover:bg-rose-500/[0.28] disabled:cursor-not-allowed disabled:opacity-35"
                                onClick={() => ignoreRow(r.id)}
                                disabled={!canCommitOrMove || busy || savingRowId === r.id}
                                type="button"
                                title="Sor kihagyása"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                      {!visibleRows.length ? <div className="px-4 py-10 text-center text-sm text-white/[0.42]">{rowStatusFilter === 'error' ? 'Nincs hibás sor.' : 'Nincs sor ebben a nézetben.'}</div> : null}
                    </div>
                  </div>
                </div>

                <div className="grid gap-2 bg-[#344b60] p-2.5 xl:hidden">
                  {visibleRows.map((r) => {
                    const originalIndex = (detail.rows || []).indexOf(r);
                        const displayRowNo = rowNumberDescending ? detail.rows.length - originalIndex : originalIndex + 1;
                    const draft: any = rowDrafts[r.id] || r.normalized || {};
                    const editable = rowCanEdit(r);
                    const canCommitOrMove = rowCanWork(r);
                    const checked = canCommitOrMove && selectedRows.has(r.id);
                    const exchangeRate = n(receptionDraft.exchangeRateToRon || detail.item.exchange_rate_to_ron) || 1;
                    const sourceCurrency = String(receptionDraft.currencyCode || detail.item.currency_code || "RON").toUpperCase() || "RON";
                    const rowQty = n(draft.qty ?? r.qty ?? r.normalized?.qty);
                    const buyUnitPrice = n(draft.buyPrice ?? r.buy_price);
                    const buyLineTotal = rowQty * buyUnitPrice;
                    const buyPriceRonPreview = buyUnitPrice * exchangeRate;
                    const buyLineTotalRon = buyLineTotal * exchangeRate;
                    const sellLineTotalRon = rowQty * rowSellGrossPriceRon(r, draft, salesTvaSettings);
                    const showBuyConversion = sourceCurrency !== "RON" || Math.abs(exchangeRate - 1) > 0.0001;
                    const hasRowError = receptionRowHasActiveError(r);
                    const resolvedColorName = receptionResolvedColorName(r, draft, meta);
                    const resolvedColorCode = receptionRowColorCode(r, draft);
                    const displayColorName = String(draft.colorName || resolvedColorName || "").trim();
                    const colorSwatch = receptionColorSwatch(displayColorName);
                    const moveMeta = receptionRowMoveMeta(r, rowDrafts);
                    return (
                      <article key={r.id} className={`overflow-hidden rounded-[20px] border ${checked ? "border-[#7bd7d4]/28 bg-[#2a8d8b]/10" : hasRowError ? "border-rose-300/24 bg-rose-500/[0.07]" : "border-white/[0.12] bg-[#3a5268]"}`}>
                        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-3 py-2.5">
                          <label className="inline-flex items-center gap-2 text-[12px] text-white/92"><input type="checkbox" className="h-4 w-4 accent-[#2a8d8b]" checked={checked} disabled={!canCommitOrMove || hasRowError} onChange={() => toggleRow(r.id)} /><span>Sor {displayRowNo}</span></label>
                          {hasRowError ? <button type="button" onClick={() => setRowErrorTarget(r)} className="rounded-full border border-rose-300/20 bg-rose-500/14 px-2 py-1 text-[10px] text-rose-50">Hiba részletei</button> : <span className="rounded-full bg-black/10 px-2 py-1 text-[10px] text-white/44">{statusText(r.status)}</span>}
                        </div>
                        <div className="p-3">
                          <div className="flex items-center gap-2">
                            <input className={`${rowCompactInput} h-10 flex-1 text-[14px]`} value={String(draft.titleRo ?? "")} disabled={!editable} onChange={(e) => updateRowDraft(r.id, "titleRo", e.target.value)} />
                            {moveMeta ? <span className="shrink-0 rounded-md border border-sky-200/20 bg-sky-300/[0.09] px-2 py-1 text-[9px] uppercase tracking-[0.05em] text-sky-50/86">Áthelyezett</span> : null}
                          </div>
                          <div className="mt-2 grid gap-2 sm:grid-cols-3">
                            {[
                              ["Kód", String(draft.supplierProductCode ?? ""), "supplierProductCode", false],
                              ["S/N", String(draft.snCod ?? draft.sn_cod ?? ""), "snCod", true],
                              ["EAN", String(draft.barcode ?? receptionRowBarcode(r) ?? ""), "barcode", true],
                            ].map(([labelText, fieldValue, key, mono]) => (
                              <label key={String(key)} className="rounded-xl border border-white/[0.06] bg-[#2b4054] px-2.5 py-2">
                                <span className="text-[10px] uppercase tracking-[0.08em] text-[#b8faf7]/72">{labelText}</span>
                                <input className={`mt-1 w-full bg-transparent text-[12px] text-white/92 outline-none ${mono ? "font-mono" : ""}`} value={String(fieldValue)} disabled={!editable} onChange={(e) => updateRowDraft(r.id, String(key), e.target.value)} />
                              </label>
                            ))}
                          </div>
                          <div className="mt-2 grid grid-cols-[72px_minmax(0,1fr)_72px] gap-2">
                            <label className={rowLabel}>Méret<input className={`${rowCompactInput} text-center`} value={String(draft.size ?? "")} disabled={!editable} onChange={(e) => updateRowDraft(r.id, "size", e.target.value)} /></label>
                            <div>
                              <span className="text-[9px] uppercase tracking-[0.05em] text-white/42">Szín</span>
                              <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#2b4054] px-2.5 py-2">
                                <span className="h-4 w-4 shrink-0 rounded-full border border-white/35" style={{ backgroundColor: colorSwatch }} />
                                <input className="min-w-0 flex-1 bg-transparent text-[11px] text-white/94 outline-none" value={displayColorName} disabled={!editable} onChange={(e) => updateRowDraft(r.id, "colorName", e.target.value)} placeholder="Nincs színnév" />
                                <input className="w-[54px] rounded-md bg-black/10 px-1.5 py-0.5 text-center font-mono text-[10px] text-white/76 outline-none" value={String(draft.colorCode || resolvedColorCode || "")} disabled={!editable} onChange={(e) => updateRowDraft(r.id, "colorCode", e.target.value)} />
                              </div>
                            </div>
                            <label className={rowLabel}>Db<input className={`${rowCompactInput} text-center`} value={String(draft.qty ?? "")} disabled={!canCommitOrMove} onChange={(e) => updateRowDraft(r.id, "qty", e.target.value)} /></label>
                          </div>
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            <div className="rounded-xl border border-white/[0.08] bg-[#2b4054] p-2.5">
                              <p className="text-[10px] uppercase tracking-[0.06em] text-white/58">Vételár</p>
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                <label className="grid gap-1 text-[9px] uppercase tracking-[0.05em] text-white/46">Darabár<div className="relative"><input className={`${rowCompactInput} pr-10 text-right text-[12px]`} value={String(draft.buyPrice ?? "")} disabled={!editable} onChange={(e) => updateRowDraft(r.id, "buyPrice", e.target.value)} /><span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[8px] text-white/42">{sourceCurrency}</span></div></label>
                                <div className="grid gap-1 text-[9px] uppercase tracking-[0.05em] text-white/46"><span>Összesen</span><div className="flex h-8 items-center justify-end rounded-lg border border-white/[0.12] bg-[#20384b] px-2 text-[12px] normal-case tabular-nums tracking-normal text-white">{money(buyLineTotal, sourceCurrency)}</div>{showBuyConversion ? <span className="text-right text-[9px] normal-case tracking-normal text-[#cffffd]/62">≈ {money(buyLineTotalRon, "RON")}</span> : null}</div>
                              </div>
                            </div>
                            <div className="rounded-xl border border-[#7bd7d4]/[0.14] bg-[#2c4d59] p-2.5">
                              <p className="text-[10px] uppercase tracking-[0.06em] text-[#d9fffd]/72">Eladás <span className="normal-case tracking-normal text-[#8fe9e5]/60">TVA {salesTvaShort(salesTvaSettings)}</span></p>
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                <label className="grid gap-1 text-[9px] uppercase tracking-[0.05em] text-white/46">Darabár<div className="relative"><input className={`${rowCompactInput} bg-[#2a8d8b]/10 pr-10 text-right text-[12px]`} value={receptionLiveUnitPriceRon(r) === null ? String(draft.sellPrice ?? "") : money(receptionLiveUnitPriceRon(r))} disabled={!editable || r.status === "committed"} onChange={(e) => updateRowSellPrice(r.id, e.target.value)} title={r.status === "committed" ? "Aktuális raktári eladási ár" : "Receptiósor eladási ára"} /><span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[8px] text-[#cffffd]/50">RON</span></div>{receptionPriceDiffers(r, draft, salesTvaSettings) ? <span className="text-[9px] normal-case tracking-normal text-amber-100/85">Receptiókor: {money(rowSellGrossPriceRon(r, draft, salesTvaSettings, true))}</span> : null}</label>
                                <div className="grid gap-1 text-[9px] uppercase tracking-[0.05em] text-white/46"><span>Összesen</span><div className="flex h-8 items-center justify-end rounded-lg border border-[#7bd7d4]/[0.26] bg-[#236169] px-2 text-[12px] normal-case tabular-nums tracking-normal text-[#f1ffff]">{money(sellLineTotalRon, "RON")}</div></div>
                              </div>
                              {receptionPrpInput(r, draft, editable)}
                            </div>
                          </div>
                          <div className="mt-3 flex justify-end gap-1.5 border-t border-white/[0.06] pt-3">
                            <button className={rowPrimaryBtn} onClick={() => saveSingleRow(r.id)} disabled={!editable || busy || savingRows || committingRows || savingRowId === r.id} type="button" title="Sor mentése"><Save size={14} /></button>
                            <button className={rowNeutralBtn} onClick={() => void openMoveReception(r)} disabled={!canCommitOrMove || busy || savingRowId === r.id} type="button" title="Áthelyezés"><MoveRight size={14} /></button>
                            <button className={rowDangerBtn} onClick={() => ignoreRow(r.id)} disabled={!canCommitOrMove || busy || savingRowId === r.id} type="button" title="Kihagy"><X size={14} /></button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                  {!visibleRows.length ? <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/42">{rowStatusFilter === 'error' ? 'Nincs hibás sor.' : 'Nincs sor ebben a nézetben.'}</div> : null}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {detail && receptionDocumentEditOpen && (
        <div
          className="fixed inset-0 z-[115] grid place-items-center bg-slate-950/72 p-3 backdrop-blur-[5px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reception-document-edit-title"
          onMouseDown={(event) => { if (event.currentTarget === event.target) setReceptionDocumentEditOpen(false); }}
        >
          <div className="w-full max-w-xl overflow-hidden rounded-[24px] border border-[#9be9e5]/34 bg-[#303a4c] text-white shadow-[0_30px_100px_rgba(0,0,0,0.68)] ring-1 ring-white/[0.05]" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#203244] via-[#24525a] to-[#2a8d8b] px-5 py-4">
              <div>
                <p className="text-[9px] uppercase tracking-[0.16em] text-white/52">Receptió bizonylat</p>
                <h2 id="reception-document-edit-title" className="mt-1 text-xl text-white">Aviz szám és receptió dátuma</h2>
                <p className="mt-1 text-xs text-white/62">Régebben készletre vett receptiónál is módosítható. A számla dátuma ettől külön marad.</p>
              </div>
              <button className={neutralBtn} type="button" onClick={() => setReceptionDocumentEditOpen(false)}><X size={14} /> Bezárás</button>
            </div>
            <div className="space-y-4 p-5">
              <div className="rounded-2xl border border-white/10 bg-[#263246] px-4 py-3 text-xs text-white/68">
                <span className="text-white/42">Számla:</span> <strong className="text-white">{cell(detail.item.invoice_number)}</strong>
                <span className="mx-2 text-white/22">•</span>
                <span className="text-white/42">Számla dátuma:</span> <strong className="text-white">{pdfDate(detail.item.invoice_date)}</strong>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={lightLabel}>
                  Aviz szám
                  <input
                    className={`${lightInput} font-mono tracking-[0.035em]`}
                    value={receptionDraft.avizNumber || ""}
                    onChange={(e) => updateReceptionDraft("avizNumber", e.target.value.toUpperCase().replace(/\s+/g, "").slice(0, 80))}
                    placeholder={avizSettings.previewNumber || "pl. AVZ/2026/000001"}
                    autoFocus
                  />
                </label>
                <label className={lightLabel}>
                  Receptió dátuma
                  <HungarianDatePicker compact disabled={savingHeader} value={receptionDraft.receptionDate || ""} ariaLabel="Receptió dátuma" onChange={(v)=>updateReceptionDraft("receptionDate",v)} /><span className="mt-1 flex gap-2"><button type="button" className={neutralBtn} disabled={savingHeader || committingRows} onClick={() => updateReceptionDraft("receptionDate", receptionQuickDate(-1))}>Tegnap</button><button type="button" className={neutralBtn} disabled={savingHeader || committingRows} onClick={() => updateReceptionDraft("receptionDate", receptionQuickDate(0))}>Ma</button></span>
                </label>
              </div>
              <div className="rounded-2xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/10 px-4 py-3 text-xs leading-5 text-white/72">
                Ez a dátum kerül a PDF-ekre <strong className="text-white">Data recepției</strong> néven. Korábbi nap is választható, ha belefér a sorszámok dátumsorrendjébe. A számla keltezése változatlan marad.
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-white/10 bg-[#293548] px-5 py-4">
              <button className={neutralBtn} type="button" onClick={() => setReceptionDocumentEditOpen(false)} disabled={savingHeader}>Mégse</button>
              <button className={primaryBtn} type="button" onClick={() => void saveReceptionDocumentIdentity()} disabled={savingHeader}>
                {savingHeader ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                {savingHeader ? "Mentés…" : "Mentés"}
              </button>
            </div>
          </div>
        </div>
      )}

      {rowErrorTarget && (() => {
        const draft: any = rowDrafts[rowErrorTarget.id] || rowErrorTarget.normalized || {};
        const errors = receptionRowErrorMessages(rowErrorTarget);
        const barcode = receptionRowBarcode(rowErrorTarget);
        const title = String(draft.titleRo || draft.productName || rowErrorTarget.normalized?.titleRo || rowErrorTarget.supplier_product_code || "Ismeretlen termék");
        const productCode = String(rowErrorTarget.supplier_product_code || draft.supplierProductCode || draft.modelCode || "-");
        const snCod = String(rowErrorTarget.sn_cod || draft.snCod || draft.sn_cod || "-");
        const size = String(rowErrorTarget.supplier_size || draft.size || "-");
        const color = String(draft.colorName || rowErrorTarget.supplier_color_code || "-");
        const isBarcodeConflict = /vonalk[oó]d|barcode/i.test(errors.join(" "));
        return (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/72 p-3 backdrop-blur-[4px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reception-row-error-title"
            onMouseDown={(event) => {
              if (event.currentTarget === event.target) closeRowErrorModal();
            }}
          >
            <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border border-rose-200/28 bg-[#303a4c] text-white shadow-[0_28px_90px_rgba(0,0,0,0.62)] ring-1 ring-rose-400/10" onMouseDown={(event) => event.stopPropagation()}>
              <div className="flex items-start gap-3 border-b border-rose-200/16 bg-gradient-to-r from-[#3b2633] via-[#3a3040] to-[#303a4c] px-4 py-4">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-rose-200/28 bg-rose-500/16 text-rose-100 shadow-[0_0_24px_rgba(244,63,94,0.14)]">
                  <AlertTriangle size={21} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-rose-100/58">Készletre vétel megállt</p>
                  <h2 id="reception-row-error-title" className="mt-1 text-xl text-white">
                    {rowColorResolution?.canResolve ? "Szín egyeztetés szükséges" : receptionRowErrorTitle(rowErrorTarget)}
                  </h2>
                  <p className="mt-1 text-sm text-white/58">Nr. {rowErrorTarget.row_no || "?"} • {title}</p>
                </div>
                <button
                  className={neutralBtn}
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    closeRowErrorModal();
                  }}
                  aria-label="Bezárás"
                >
                  <X size={15} /> Bezárás
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-white/12 bg-[#263246] px-3 py-2">
                    <p className="text-[9px] uppercase tracking-[0.1em] text-white/38">Termékkód</p>
                    <p className="mt-1 truncate text-xs text-white" title={productCode}>{productCode}</p>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-[#263246] px-3 py-2">
                    <p className="text-[9px] uppercase tracking-[0.1em] text-white/38">Vonalkód</p>
                    <p className="mt-1 truncate font-mono text-xs text-[#cffffd]" title={barcode || "-"}>{barcode || "-"}</p>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-[#263246] px-3 py-2">
                    <p className="text-[9px] uppercase tracking-[0.1em] text-white/38">Méret / szín</p>
                    <p className="mt-1 truncate text-xs text-white">{size} • {color}</p>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-[#263246] px-3 py-2">
                    <p className="text-[9px] uppercase tracking-[0.1em] text-white/38">S/N/COD</p>
                    <p className="mt-1 truncate text-xs text-white" title={snCod}>{snCod}</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-rose-200/24 bg-rose-500/[0.09] p-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-rose-100/64">Mi a hiba?</p>
                  <div className="mt-2 space-y-2">
                    {(errors.length ? errors : ["A terméksort a rendszer nem tudta készletre venni."]).map((error: string, index: number) => (
                      <div key={`${index}-${error}`} className="flex items-start gap-2 text-sm leading-5 text-rose-50">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-300" />
                        <span>{humanReceptionRowError(error, rowErrorTarget)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {rowColorResolutionLoading ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-4 text-sm text-white/55">
                    <RefreshCw size={15} className="animate-spin text-[#8ee6e2]" /> Régi termék és színadat ellenőrzése…
                  </div>
                ) : rowColorResolution?.canResolve ? (
                  <div className="rounded-2xl border border-[#7bd7d4]/30 bg-[#233f49] p-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-[#cffffd]/62">Szín egyeztetés</p>
                        <p className="mt-1 text-base text-white">Mit szeretnél megtartani ennél a terméknél?</p>
                        <p className="mt-1 text-sm leading-5 text-white/65">
                          A vonalkód és a méret egyezik, tehát ugyanarról a fizikai variánsról van szó.
                          Csak a régi és az új színmegnevezés tér el.
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/14 bg-white/[0.06] px-2.5 py-1 text-[10px] text-white/58">
                        Jelenlegi készlet: {Number(rowColorResolution.existing?.totalQty || 0)} db
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={rowColorResolutionBusy}
                        onClick={() => setRowColorChoice('keep_existing')}
                        aria-pressed={rowColorChoice === 'keep_existing'}
                        className={`relative rounded-2xl border p-4 text-left disabled:opacity-50 ${
                          rowColorChoice === 'keep_existing'
                            ? 'border-[#8fe7e3] bg-[#2a8d8b] text-white shadow-[0_10px_26px_rgba(42,141,139,0.28)]'
                            : 'border-white/16 bg-[#354153] text-white hover:border-white/30 hover:bg-[#3d4a5e]'
                        }`}
                      >
                        <span className={`absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full border ${
                          rowColorChoice === 'keep_existing'
                            ? 'border-white/70 bg-white text-[#176b69]'
                            : 'border-white/20 bg-white/[0.05] text-transparent'
                        }`}>
                          <Check size={16} strokeWidth={3} />
                        </span>
                        <p className={`pr-10 text-[10px] uppercase tracking-[0.12em] ${
                          rowColorChoice === 'keep_existing' ? 'text-white/80' : 'text-white/48'
                        }`}>
                          Régi szín marad
                        </p>
                        <p className="mt-2 pr-10 text-xl font-medium text-white">
                          {rowColorResolution.existing?.colorName || 'Nincs színnév'}
                          {rowColorResolution.existing?.colorCode ? (
                            <span className={`ml-2 text-sm ${rowColorChoice === 'keep_existing' ? 'text-white/80' : 'text-white/48'}`}>
                              / {rowColorResolution.existing.colorCode}
                            </span>
                          ) : null}
                        </p>
                        <p className={`mt-3 text-xs leading-5 ${
                          rowColorChoice === 'keep_existing' ? 'text-white/82' : 'text-white/58'
                        }`}>
                          A most érkező darabok a meglévő színű variánshoz kerülnek.
                          A régi szín neve és kódja nem változik.
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={rowColorResolutionBusy}
                        onClick={() => setRowColorChoice('use_incoming')}
                        aria-pressed={rowColorChoice === 'use_incoming'}
                        className={`relative rounded-2xl border p-4 text-left disabled:opacity-50 ${
                          rowColorChoice === 'use_incoming'
                            ? 'border-[#8fe7e3] bg-[#2a8d8b] text-white shadow-[0_10px_26px_rgba(42,141,139,0.28)]'
                            : 'border-white/16 bg-[#354153] text-white hover:border-white/30 hover:bg-[#3d4a5e]'
                        }`}
                      >
                        <span className={`absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full border ${
                          rowColorChoice === 'use_incoming'
                            ? 'border-white/70 bg-white text-[#176b69]'
                            : 'border-white/20 bg-white/[0.05] text-transparent'
                        }`}>
                          <Check size={16} strokeWidth={3} />
                        </span>
                        <p className={`pr-10 text-[10px] uppercase tracking-[0.12em] ${
                          rowColorChoice === 'use_incoming' ? 'text-white/80' : 'text-white/48'
                        }`}>
                          Új szín legyen
                        </p>
                        <p className="mt-2 pr-10 text-xl font-medium text-white">
                          {rowColorResolution.incoming?.colorName || 'Nincs színnév'}
                          {rowColorResolution.incoming?.colorCode ? (
                            <span className={`ml-2 text-sm ${rowColorChoice === 'use_incoming' ? 'text-white/80' : 'text-white/48'}`}>
                              / {rowColorResolution.incoming.colorCode}
                            </span>
                          ) : null}
                        </p>
                        <p className={`mt-3 text-xs leading-5 ${
                          rowColorChoice === 'use_incoming' ? 'text-white/82' : 'text-white/58'
                        }`}>
                          A meglévő variáns színét átnevezi az új receptió szerinti értékre,
                          majd az érkező darabokat erre veszi készletre.
                        </p>
                      </button>
                    </div>

                    <div className="mt-3 rounded-xl border border-white/12 bg-[#263246] px-3 py-2">
                      {rowColorChoice ? (
                        <div className="flex items-center gap-2 text-sm text-white">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#2a8d8b] text-white">
                            <Check size={14} strokeWidth={3} />
                          </span>
                          <span>
                            Kiválasztva: <strong>
                              {rowColorChoice === 'keep_existing'
                                ? `régi szín marad – ${rowColorResolution.existing?.colorName || 'nincs színnév'}${rowColorResolution.existing?.colorCode ? ` / ${rowColorResolution.existing.colorCode}` : ''}`
                                : `új szín lesz – ${rowColorResolution.incoming?.colorName || 'nincs színnév'}${rowColorResolution.incoming?.colorCode ? ` / ${rowColorResolution.incoming.colorCode}` : ''}`}
                            </strong>
                          </span>
                        </div>
                      ) : (
                        <p className="text-sm text-white/55">Válaszd ki a két lehetőség egyikét. Addig semmi nem változik.</p>
                      )}
                    </div>
                  </div>
                ) : null}

                <div className="rounded-2xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/10 px-3 py-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#cffffd]/62">Mit kell tenni?</p>
                  <p className="mt-1.5 text-sm leading-5 text-white/76">
                    {rowColorResolution?.canResolve
                      ? <>Válaszd ki fent, hogy a régi szín maradjon-e, vagy az új szín legyen a terméken. Ezután az alsó zöld gombbal külön jóváhagyod a műveletet.</>
                      : isBarcodeConflict
                        ? <>Ellenőrizd a <strong className="text-white">{barcode || "megadott"}</strong> vonalkódot a Raktárban. Ha már egy másik mérethez vagy variánshoz tartozik, előbb azt a kapcsolatot kell tisztázni. A rendszer szándékosan nem készít néma duplikált terméket.</>
                        : <>Javítsd a piros sor adatait, mentsd el a sort, majd indítsd újra a készletre vételt. Ennél a sornál addig nem történik készletmozgás.</>}
                  </p>
                </div>

                {errors.length ? (
                  <details className="rounded-xl border border-white/10 bg-black/10 px-3 py-2 text-[11px] text-white/48">
                    <summary className="cursor-pointer select-none text-white/58">Technikai részlet</summary>
                    <div className="mt-2 space-y-1 font-mono leading-5">
                      {errors.map((error: string, index: number) => <p key={`${index}-technical`}>{stripReceptionRowErrorPrefix(error)}</p>)}
                    </div>
                  </details>
                ) : null}

                {rowColorResolutionActionError ? (
                  <div className="rounded-2xl border border-red-300/45 bg-red-500/14 px-3 py-3 text-sm leading-5 text-red-50 shadow-[0_0_18px_rgba(239,68,68,0.16)]">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-200" />
                      <div>
                        <p className="font-medium text-white">A művelet nem sikerült</p>
                        <p className="mt-1 text-red-50/86">{rowColorResolutionActionError}</p>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="sticky bottom-0 z-10 -mx-4 -mb-4 mt-3 flex flex-wrap justify-end gap-2 border-t border-white/10 bg-[#303a4c]/98 px-4 py-3 shadow-[0_-12px_28px_rgba(15,23,42,0.28)] backdrop-blur">
                  {rowColorResolution?.canResolve ? (
                    <>
                      <button
                        className={neutralBtn}
                        type="button"
                        disabled={rowColorResolutionBusy}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          closeRowErrorModal();
                        }}
                      >
                        <X size={15} /> Mégse
                      </button>
                      <button
                        className={primaryBtn}
                        type="button"
                        disabled={!rowColorChoice || rowColorResolutionBusy}
                        onClick={() => {
                          if (!rowColorChoice) return;
                          void resolveBarcodeColorAndCommit(rowColorChoice);
                        }}
                      >
                        {rowColorResolutionBusy ? (
                          <RefreshCw size={15} className="animate-spin" />
                        ) : (
                          <Check size={15} />
                        )}
                        {rowColorResolutionBusy ? "Mentés és készletre vétel…" : "Kiválasztás alkalmazása és készletre vétel"}
                      </button>
                    </>
                  ) : (
                    <button
                      className={primaryBtn}
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        closeRowErrorModal();
                      }}
                    >
                      <Check size={15} /> Értem, javítom
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {avizSettingsOpen && (
        <div className="fixed inset-0 z-[78] grid place-items-center bg-slate-950/66 p-3 backdrop-blur-[5px]" role="dialog" aria-modal="true" aria-labelledby="aviz-settings-title">
          <div className="w-full max-w-2xl overflow-hidden rounded-[22px] border border-[#8fe9e5]/32 bg-[#2d394b] text-white shadow-[0_32px_95px_rgba(0,0,0,0.68)] ring-1 ring-white/[0.05]">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#233747] via-[#24575c] to-[#2a8d8b] px-4 py-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/[0.08] text-[#dffffd]">
                  <Settings size={20} />
                </span>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.16em] text-white/55">Receptió dokumentum</p>
                  <h2 id="aviz-settings-title" className="mt-1 text-xl text-white">Aviz számozás</h2>
                  <p className="mt-1 text-xs text-white/62">A kiosztott szám a receptióhoz rögzül, később ugyanaz marad mindkét PDF-en.</p>
                </div>
              </div>
              <button className={neutralBtn} onClick={() => setAvizSettingsOpen(false)} type="button"><X size={14} /> Bezárás</button>
            </div>

            <div className="space-y-4 p-4">
              <div className="rounded-2xl border border-[#7bd7d4]/24 bg-[#234750] p-4">
                <p className="text-[9px] uppercase tracking-[0.14em] text-[#cffffd]/55">Következő bizonylatszám</p>
                <p className="mt-1 font-mono text-2xl tracking-tight text-[#eaffff]">{avizSettings.previewNumber || "-"}</p>
                <p className="mt-1 text-[11px] text-white/50">A már kiosztott Aviz számokat ez a beállítás nem írja át.</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className={label}>Széria
                  <input className={input} value={avizSeries} onChange={(e) => setAvizSeries(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 20))} placeholder="AVZ" />
                </label>
                <label className={label}>Következő szám
                  <input className={input} inputMode="numeric" value={avizNextNumber} onChange={(e) => setAvizNextNumber(e.target.value.replace(/[^0-9]/g, "").slice(0, 12))} placeholder="1" />
                </label>
                <label className={label}>Számjegyek
                  <input className={input} inputMode="numeric" value={avizDigits} onChange={(e) => setAvizDigits(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} placeholder="6" />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#354153] px-3 py-3 text-sm text-white/82">
                  <input className="h-4 w-4 accent-[#2a8d8b]" type="checkbox" checked={avizIncludeYear} onChange={(e) => setAvizIncludeYear(e.target.checked)} />
                  Év szerepeljen a számban
                </label>
                <label className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#354153] px-3 py-3 text-sm text-white/82">
                  <input className="h-4 w-4 accent-[#2a8d8b]" type="checkbox" checked={avizYearlyReset} onChange={(e) => setAvizYearlyReset(e.target.checked)} />
                  Év elején induljon újra 1-ről
                </label>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/10 px-3 py-2 text-[11px] leading-5 text-white/55">
                A számla dátuma és a receptió dátuma külön adat. A PDF-ek a <strong className="text-white/82">Receptió dátuma</strong> mezőt használják az áru tényleges átvételi dátumaként.
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-white/10 bg-[#263246] px-4 py-3">
              <button className={neutralBtn} onClick={() => setAvizSettingsOpen(false)} disabled={avizSettingsSaving} type="button">Mégse</button>
              <button className={primaryBtn} onClick={() => void saveAvizSettings()} disabled={avizSettingsSaving || avizSettingsLoading} type="button">
                <Save size={14} /> {avizSettingsSaving ? "Mentés..." : "Beállítás mentése"}
              </button>
            </div>
          </div>
        </div>
      )}

      {salesTvaModalOpen && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/62 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="sales-tva-title">
          <div className="w-full max-w-lg rounded-2xl border border-white/24 bg-[#404a5b] p-4 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p id="sales-tva-title" className="text-lg font-normal">Eladási ár / TVA beállítás</p>
                <p className="mt-1 text-sm text-white/70">Ez központi beállítás. Mentés után minden gépen és telefonon ugyanaz lesz.</p>
              </div>
              <button className={neutralBtn} onClick={() => setSalesTvaModalOpen(false)} type="button"><X size={14} /> Bezárás</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className={label}>Eladási TVA %<input className={`${input} w-full`} value={salesTvaRate} onChange={(e) => setSalesTvaRate(e.target.value)} placeholder="pl. 21" /></label>
              <label className="flex items-center gap-2 rounded-xl border border-white/14 bg-[#354153] px-3 py-2 text-sm text-white/82">
                <input className="h-4 w-4 accent-[#2a8d8b]" type="checkbox" checked={salesPriceIncludesTva} onChange={(e) => setSalesPriceIncludesTva(e.target.checked)} />
                A megadott eladási ár már tartalmazza a TVA-t
              </label>
            </div>
            <div className="mt-3 rounded-xl border border-[#2a8d8b]/35 bg-[#2a8d8b]/10 px-3 py-2 text-sm text-white/82">
              {salesPriceIncludesTva
                ? `Példa: 100 RON megadva → 100 RON végár, ebből számolja vissza a ${salesTvaRate || 0}% TVA-t.`
                : `Példa: 100 RON megadva → ${money(100 * (1 + n(salesTvaRate) / 100), "RON")} végár, mert a rendszer ráteszi a ${salesTvaRate || 0}% TVA-t.`}
              {salesTvaUpdatedAt && <span className="mt-1 block text-white/45">Utolsó központi mentés: {String(salesTvaUpdatedAt).slice(0, 16).replace("T", " ")}{salesTvaUpdatedBy ? ` • ${salesTvaUpdatedBy}` : ""}</span>}
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button className={neutralBtn} onClick={() => setSalesTvaModalOpen(false)} type="button">Mégse</button>
              <button className={primaryBtn} onClick={saveSalesTvaSettings} disabled={salesTvaSettingsSaving || salesTvaSettingsLoading} type="button"><Save size={14} /> {salesTvaSettingsSaving ? "Mentés..." : "Központi beállítás mentése"}</button>
            </div>
          </div>
        </div>
      )}

      {moveTarget && detail && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/62 p-3 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/24 bg-[#404a5b] p-4 shadow-2xl">
            <h2 className="text-base text-white font-normal">Terméksor áthelyezése</h2>
            <p className="mt-2 text-sm text-white/76">
              A sima áthelyezés a cél receptiót Vázlat állapotba teszi. Az „Áthelyezés + készletre vétel” egyetlen biztonságos műveletben átteszi és rögtön készletre veszi a sort; ha bármi hibázik, az áthelyezés is visszavonódik.
            </p>
            <div className="mt-2 rounded-xl border border-white/12 bg-[#354153] p-2.5 text-xs text-white">
              {cell((moveTarget.normalized || {}).titleRo)} • {cell(moveTarget.supplier_product_code || (moveTarget.normalized || {}).supplierProductCode)} • S/N/COD: {cell((moveTarget as any).sn_cod || (moveTarget.normalized || {}).snCod || (moveTarget.normalized || {}).sn_cod)}
            </div>
            <label className={`${label} mt-3`}>
              Cél receptió
              <SmartSelect
                value={moveToReceptionId}
                onChange={setMoveToReceptionId}
                disabled={moveReceptionOptionsLoading}
                placeholder={moveReceptionOptionsLoading ? "Betöltés..." : "Válassz receptiót"}
                options={moveReceptionOptions.map((r) => {
                  const isCurrent = r.id === detail.item.id;
                  const currentStatus = String(r.status || "").toLowerCase();
                  const stateLabel = isCurrent
                    ? "Jelenlegi"
                    : currentStatus === "committed"
                      ? "Készletre véve • újranyílik"
                      : statusText(r.status);
                  return {
                    value: r.id,
                    disabled: isCurrent,
                    label: `${cell(r.invoice_number)} • ${supplierDisplayName(r.supplier_name)} • ${dateText(r.reception_date)} • ${stateLabel}`,
                  };
                })}
              />
            </label>
            <div className="mt-3 rounded-xl border border-amber-200/25 bg-amber-400/10 px-3 py-2 text-xs leading-5 text-amber-50">
              Ha csak áthelyezed, a „Vázlat” állapot a még nyitott sorral együtt a cél receptióra kerül. Mindkettő csak akkor lesz lezárt, amikor a sor készletre került vagy ki lett hagyva.
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button className={neutralBtn} onClick={() => setMoveTarget(null)} disabled={busy} type="button"><X size={15} /> Mégse</button>
              <button
                className={neutralBtn}
                onClick={() => moveRowToReception(false)}
                disabled={busy || moveReceptionOptionsLoading || !moveToReceptionId}
                type="button"
                title="Csak áthelyezi a sort; a cél receptió Vázlat lesz."
              >
                <MoveRight size={15} /> Csak áthelyezés
              </button>
              <button
                className={primaryBtn}
                onClick={() => moveRowToReception(true)}
                disabled={busy || moveReceptionOptionsLoading || !moveToReceptionId}
                type="button"
                title="Áthelyezés és készletre vétel egy tranzakcióban. Hiba esetén semmi nem mozdul el."
              >
                <CheckCircle size={15} /> Áthelyezés + készletre vétel
              </button>
            </div>
          </div>
        </div>
      )}

      {priceReview && (
        <div className="fixed inset-0 z-[165] flex items-center justify-center bg-[#08111c]/85 p-3 backdrop-blur-[7px]" role="dialog" aria-modal="true" aria-label="Eladási ár egyeztetése">
          <div className="flex max-h-[94vh] w-full max-w-[950px] flex-col overflow-hidden rounded-[25px] border border-[#7bd7d4]/35 bg-[#303a4c] text-white shadow-[0_35px_110px_rgba(0,0,0,.68)]">
            <div className="flex items-start justify-between gap-4 border-b border-white/12 bg-gradient-to-r from-[#203244] via-[#24555b] to-[#2a8d8b] px-5 py-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.15em] text-[#d5fffd]/64">Receptió • készletre vétel előtt</p>
                <h3 className="mt-1 text-xl text-white">Melyik eladási ár maradjon?</h3>
                <p className="mt-1.5 text-xs leading-5 text-white/70">A régi készlet és az új áru ugyanahhoz a variánshoz tartozik. Minden érintett terméknél külön választhatsz. Addig semmilyen készletre vétel vagy árváltozás nem történik.</p>
              </div>
              <button className="h-9 w-9 shrink-0 rounded-xl border border-white/18 bg-white/[0.08] hover:bg-white/[0.15]" type="button" disabled={committingRows} onClick={() => {setPriceReview(null);setPriceReviewChoices({});setPriceReviewError('');}} aria-label="Bezárás"><X className="mx-auto" size={16}/></button>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-white/10 bg-[#263246] p-3 sm:p-4">
              <div className="rounded-xl border border-white/10 bg-[#354153] p-3"><p className="text-[10px] text-white/52">Kijelölt importsor</p><p className="mt-1 text-xl tabular-nums">{priceReview.selectedRowCount}</p></div>
              <div className="rounded-xl border border-white/10 bg-[#354153] p-3"><p className="text-[10px] text-white/52">Érkező darab</p><p className="mt-1 text-xl tabular-nums">{priceReview.selectedQty} db</p></div>
              <div className="rounded-xl border border-[#7bd7d4]/22 bg-[#245259] p-3"><p className="text-[10px] text-[#d8fffd]/72">Eltérő árú termék</p><p className="mt-1 text-xl tabular-nums">{priceReview.items.length}</p></div>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
              {priceReview.items.map((item) => {
                const selection = priceReviewChoices[item.variantId];
                const oldPrice = Number(item.oldPrice || 0);
                const newPrice = Number(item.incomingPrice || 0);
                const oldQty = Math.max(0,Number(item.currentQty || 0));
                const newQty = Math.max(0,Number(item.incomingQty || 0));
                return (
                  <section key={`${item.variantId}-${newPrice}`} className="overflow-hidden rounded-2xl border border-white/14 bg-[#3b485b]">
                    <div className="border-b border-white/10 px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0"><p className="truncate text-[14px] text-white" title={item.productTitle || undefined}>{item.productTitle || item.productCode || 'Termék'}</p><p className="mt-1 text-[10px] text-white/54">{[item.brandName,item.productCode,item.colorName,item.size].filter(Boolean).join(' • ')}</p></div>
                        <span className="rounded-full border border-[#8fe9e5]/28 bg-[#2a8d8b]/16 px-2.5 py-1 text-[10px] text-[#d7fffd]">{item.incomingRowCount} import sor • {newQty} db érkezik</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                        <span className="rounded-lg border border-white/10 bg-[#263246] px-2.5 py-1.5">Régi készlet: <strong className="text-white">{oldQty} db</strong></span>
                        <span className="rounded-lg border border-white/10 bg-[#263246] px-2.5 py-1.5">Új áru: <strong className="text-white">{newQty} db</strong></span>
                        <span className="rounded-lg border border-[#7bd7d4]/20 bg-[#245259] px-2.5 py-1.5">Végső készlet: <strong className="text-white">{oldQty+newQty} db</strong></span>
                        {item.stockLocations?.length ? <span className="text-white/42">{item.stockLocations.map((s) => `${s.location||'Hely'}: ${s.qty||0} db`).join(' • ')}</span> : null}
                      </div>
                    </div>
                    <div className="grid gap-2 p-3 sm:grid-cols-2">
                      <button type="button" disabled={committingRows} onClick={() => setPriceReviewChoices((current) => ({...current,[item.variantId]:'keep_existing'}))} aria-pressed={selection==='keep_existing'} className={`rounded-xl border p-3 text-left transition ${selection==='keep_existing'?'border-[#8fe7e3] bg-[#2a8d8b]':'border-white/14 bg-[#303a4c] hover:border-white/30'}`}>
                        <p className="flex items-center justify-between text-[11px] text-white/72">Régi ár megtartása {selection==='keep_existing' ? <CheckCircle size={16}/> : null}</p>
                        <p className="mt-1 text-[22px] tabular-nums text-white">{money(oldPrice,'RON')}</p>
                        <p className="mt-2 text-[11px] leading-4 text-white/68">A {oldQty} régi és {newQty} új darab is ezen az áron marad. A régieket nem kell átcímkézni. Az új receptiósor(ok) eladási értéke: {money(newQty*oldPrice,"RON")}.</p>
                      </button>
                      <button type="button" disabled={committingRows} onClick={() => setPriceReviewChoices((current) => ({...current,[item.variantId]:'use_incoming'}))} aria-pressed={selection==='use_incoming'} className={`rounded-xl border p-3 text-left transition ${selection==='use_incoming'?'border-[#8fe7e3] bg-[#2a8d8b]':'border-white/14 bg-[#303a4c] hover:border-white/30'}`}>
                        <p className="flex items-center justify-between text-[11px] text-white/72">Új ár alkalmazása {selection==='use_incoming' ? <CheckCircle size={16}/> : null}</p>
                        <p className="mt-1 text-[22px] tabular-nums text-white">{money(newPrice,'RON')}</p>
                        <p className="mt-2 text-[11px] leading-4 text-white/68">Az új árat mind a {oldQty+newQty} darab kapja. A {oldQty} régi darabhoz új címke szükséges. Az új receptiósor(ok) eladási értéke: {money(newQty*newPrice,"RON")}.</p>
                      </button>
                    </div>
                  </section>
                );
              })}
              {priceReviewError ? <div className="rounded-xl border border-rose-300/35 bg-rose-500/12 px-3 py-2.5 text-xs text-rose-50"><AlertTriangle size={14} className="mr-1.5 inline"/>{priceReviewError}</div> : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 bg-[#263246] px-4 py-3">
              <p className="text-[11px] text-white/54">{Object.keys(priceReviewChoices).length} / {priceReview.items.length} ár kiválasztva • A döntést az importnál mentjük.</p>
              <div className="flex flex-wrap gap-2">
                <button className={neutralBtn} disabled={committingRows} type="button" onClick={() => void refreshPriceReview()}><RefreshCw size={14}/> Frissítés</button>
                <button className={neutralBtn} disabled={committingRows} type="button" onClick={() => {setPriceReview(null);setPriceReviewChoices({});setPriceReviewError('');}}>Mégse</button>
                <button className={primaryBtn} disabled={committingRows || priceReview.items.some((item)=>!priceReviewChoices[item.variantId])} type="button" onClick={() => void applyReviewedPrices()}>{committingRows ? <RefreshCw size={15} className="animate-spin"/> : <CheckCircle size={15}/>} {committingRows?'Feldolgozás…':'Árak jóváhagyása és készletre vétel'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {paymentTarget && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center bg-[#081521]/88 p-3 backdrop-blur-[9px]"
          role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target && !paymentSaving) setPaymentTarget(null); }}>
          <section role="dialog" aria-modal="true" aria-label="Beszállítói számla fizetési állapota"
            className="w-full max-w-[570px] overflow-hidden rounded-[24px] border border-white/35 bg-[#303a4c] text-white shadow-[0_34px_105px_rgba(0,0,0,0.74)]">
            <header className="relative border-b border-white/20 bg-gradient-to-r from-[#1e3849] via-[#235f65] to-[#108D8B] px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/35 bg-white/15"><WalletCards size={22}/></span>
                  <div><p className="text-[11px] font-semibold uppercase tracking-widest text-white">Beszállítói számla</p><h3 className="mt-0.5 text-xl font-semibold">Fizetési állapot</h3></div>
                </div>
                <button type="button" disabled={paymentSaving} onClick={() => setPaymentTarget(null)} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/30 bg-black/10 transition hover:bg-white/15" aria-label="Bezárás"><X size={18}/></button>
              </div>
            </header>
            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
              <div className="border-b border-white/20 pb-3">
                <p className="text-[13px] font-semibold text-white">{supplierDisplayName(paymentTarget.supplier_name)}</p>
                <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[15px] font-semibold text-white">{cell(paymentTarget.invoice_number)}</span>
                  <strong className="text-[19px] font-semibold tabular-nums text-white">{money(paymentTarget.invoice_gross, paymentTarget.currency_code)}</strong>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Fizetési állapot kiválasztása">
                {(["unpaid","partial","paid"] as const).map((state) => {
                  const chosen = paymentDraftStatus === state;
                  const color = RECEPTION_PAYMENT_COLORS[state];
                  return <button key={state} type="button" disabled={paymentSaving}
                    onClick={() => {setPaymentDraftStatus(state);setPaymentError("");}}
                    aria-pressed={chosen}
                    style={chosen ? {backgroundColor:color,borderColor:color,color:state==="partial" ? "#172033" : "#FFFFFF"} : undefined}
                    className={`flex min-h-[58px] items-center justify-center gap-2 rounded-xl border px-2 py-2 text-center text-[13px] font-semibold leading-4 transition active:scale-[0.985] disabled:opacity-50 ${chosen ? "shadow-[0_5px_16px_rgba(0,0,0,0.20)]" : "border-white/30 bg-[#3d4a5d] text-white hover:bg-[#48576d]"}`}>
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current">
                      {chosen ? <Check size={11} strokeWidth={3}/> : <span className="h-2 w-2 rounded-full" style={{backgroundColor:color}}/>}
                    </span>
                    {RECEPTION_PAYMENT_LABELS[state]}
                  </button>;
                })}
              </div>
              {paymentDraftStatus === "partial" && <div className="space-y-3 rounded-xl border border-[#FACC15]/65 bg-[#252f3e] p-4">
                <label htmlFor="aif-reception-paid-amount" className="block text-[13px] font-semibold text-white">Eddig kifizetett összeg ({paymentTarget.currency_code || "RON"})</label>
                <input id="aif-reception-paid-amount" type="text" inputMode="decimal" autoComplete="off" disabled={paymentSaving}
                  value={paymentDraftAmount} onChange={(event) => {setPaymentDraftAmount(event.target.value);setPaymentError("");}}
                  placeholder="Például: 1500,00"
                  className="h-12 w-full rounded-xl border border-white/55 bg-[#3f4c60] px-3 text-[16px] font-semibold tabular-nums text-white outline-none placeholder:text-white/60 focus:border-[#FACC15] focus:ring-2 focus:ring-[#FACC15]/25"/>
                {(() => {
                  const entered = parseReceptionPaymentAmount(paymentDraftAmount);
                  const gross = n(paymentTarget.invoice_gross);
                  const valid = entered !== null && entered > 0 && entered < gross;
                  return <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-white/25 pt-2.5">
                    <span className="text-[13px] font-medium text-white">Fennmaradó tartozás</span>
                    <strong className="text-[18px] font-bold tabular-nums" style={{color:valid ? "#FACC15" : "#FFFFFF"}}>{valid ? money(gross-entered, paymentTarget.currency_code) : "–"}</strong>
                  </div>;
                })()}
              </div>}
              {paymentDraftStatus === "paid" && <div className="flex flex-wrap items-baseline justify-between gap-2 border-l-[3px] border-[#108D8B] pl-3">
                <span className="text-[13px] font-medium text-white">Teljesen kifizetett összeg</span>
                <strong className="text-[16px] font-semibold tabular-nums text-white">{money(paymentTarget.invoice_gross, paymentTarget.currency_code)}</strong>
              </div>}
              {paymentDraftStatus !== "unpaid" && <div className="space-y-2">
                <label className="flex items-center gap-2 text-[13px] font-semibold text-white"><CalendarDays size={17} className="text-[#FACC15]"/> Utolsó kifizetés tényleges dátuma</label>
                <HungarianDatePicker value={paymentDraftDate} onChange={setPaymentDraftDate} maxDate={receptionQuickDate(0)} ariaLabel="Kifizetés dátuma" />
              </div>}
              {paymentDraftStatus === "unpaid" && <p className="border-l-[3px] border-[#E21C2A] pl-3 text-[13px] font-medium text-white">Nincs rögzített kifizetett összeg. A számla teljes összege nyitott marad.</p>}
              {paymentTarget.payment_updated_by && <p className="text-[12px] font-medium text-white">
                Utoljára módosította: {paymentTarget.payment_updated_by}
                {paymentTarget.payment_updated_at ? ` · ${new Date(paymentTarget.payment_updated_at).toLocaleString("hu-HU",{timeZone:"Europe/Bucharest",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})}` : ""}
              </p>}
              {paymentError && <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#E21C2A] bg-[#E21C2A]/25 px-3 py-3 text-[13px] font-semibold leading-5 text-white"><AlertTriangle size={17} className="mt-0.5 shrink-0 text-[#E21C2A]"/>{paymentError}</div>}
            </div>
            <footer className="flex items-center justify-end gap-2 border-t border-white/20 bg-[#253144] px-5 py-3.5">
              <button type="button" disabled={paymentSaving} onClick={() => setPaymentTarget(null)} className={neutralBtn}>Mégse</button>
              <button type="button" disabled={paymentSaving || (paymentDraftStatus !== "unpaid" && !paymentDraftDate)} onClick={() => void saveReceptionPayment()}
                className="inline-flex h-11 min-w-[164px] items-center justify-center gap-2 rounded-xl border border-[#108D8B] bg-[#108D8B] px-4 text-[13px] font-semibold text-white transition hover:bg-[#159d99] disabled:cursor-not-allowed disabled:opacity-50">
                {paymentSaving ? <RefreshCw size={17} className="animate-spin"/> : <Check size={17}/>}
                {paymentSaving ? "Mentés…" : "Mentés"}
              </button>
            </footer>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/62 p-3 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/24 bg-[#404a5b] p-4 shadow-2xl">
            <h2 className="text-base text-white font-normal">Receptió törlése</h2>
            <p className="mt-2 text-sm text-white/76">A törlés a receptióhoz tartozó mentett import sorokat is eltávolítja, ha még nem történt készletre vétel.</p>
            <div className="mt-2 rounded-xl border border-white/12 bg-[#354153] p-2.5 text-xs text-white">
              {cell(deleteTarget.invoice_number)} • {supplierDisplayName(deleteTarget.supplier_name)} • {money(deleteTarget.invoice_gross, deleteTarget.currency_code)}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className={neutralBtn} onClick={() => setDeleteTarget(null)} disabled={busy} type="button"><X size={15} /> Mégse</button>
              <button className={dangerBtn} onClick={deleteReception} disabled={busy} type="button"><Trash2 size={15} /> Törlés</button>
            </div>
          </div>
        </div>
      )}
      <AifOperationErrorDialog message={operationError} onClose={closeOperationError} />
    </div>
  );
}
