import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDollarSign,
  Database,
  Filter,
  Gauge,
  Gift,
  Home,
  Info,
  Layers3,
  Loader2,
  PackageSearch,
  Percent,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tags,
  Target,
  Trash2,
  TrendingUp,
  UserRound,
  Users,
  WalletCards,
  X,
  Zap,
} from "lucide-react";
import {
  apiAifCreateSalesHistoryImport,
  apiAifFinancialNotes,
  apiAifSalesCommandCenterOverview,
  type AifSalesCommandDetailItem,
  type AifSalesCommandDimensionItem,
  type AifSalesCommandDimensionKey,
  type AifSalesCommandMetricRow,
  type AifSalesCommandOverviewResponse,
  type AifSalesHistoryInputRow,
} from "../lib/aif/api";
import { useAifCategorySizeRules, aifCategoryIsChildOf, aifNarrowAvailableSizeLabels } from "../lib/aif/subcategorySizeFilters";

type SourceFilter = "all" | "live" | "history";
type BucketFilter = "auto" | "day" | "week" | "month";
type ChartMetric =
  | "revenue"
  | "grossProfit"
  | "itemsSold"
  | "transactions"
  | "discountTotal"
  | "unpaidTotal";
type QuickPreset = "month" | "lastMonth" | "fullYear" | "previousYear";
type PeriodMode = "month" | "range";

type FiltersState = {
  from: string;
  to: string;
  compareFrom: string;
  compareTo: string;
  location: string;
  employee: string;
  brand: string;
  category: string;
  subcategory: string;
  gender: string;
  size: string;
  color: string;
  payment: string;
  product: string;
  snCod: string;
  search: string;
  source: SourceFilter;
  bucket: BucketFilter;
};

type SelectOption = { value: string; label: string; hint?: string };

type ManualHistoryDraft = {
  month: string;
  location: string;
  actor: string;
  revenue: string;
  quantity: string;
  transactions: string;
  estimatedCost: string;
  discountTotal: string;
  unpaidTotal: string;
  note: string;
};


type FinancialNoteItem = {
  id: string;
  kind: "day_close" | "daily_note" | "cash_movement" | "shift_handover" | "shift_acceptance" | "customer_payment";
  title: string;
  note: string;
  date: string;
  happenedAt?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  actor?: string | null;
  amount?: number | null;
  status?: string | null;
  reference?: string | null;
  meta?: string | null;
};


const panel =
  "rounded-[22px] border border-white/16 bg-gradient-to-br from-[#39475b] via-[#344154] to-[#303b4d] shadow-[0_16px_36px_rgba(15,23,42,0.20)]";
const control =
  "h-11 min-w-0 w-full rounded-[13px] border border-white/18 bg-gradient-to-b from-[#2d394b] to-[#293548] px-3 text-sm font-normal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] outline-none placeholder:text-white/38 transition hover:border-white/28 focus:border-[#7bd7d4]/65 focus:ring-2 focus:ring-[#7bd7d4]/15 [color-scheme:dark]";
const buttonBase =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-3 text-xs text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45";
const primaryButton = `${buttonBase} border-[#9be9e5]/48 bg-gradient-to-r from-[#238985] to-[#2a9a96] shadow-[0_8px_20px_rgba(42,141,139,0.18)] hover:brightness-110`;
const neutralButton = `${buttonBase} border-white/18 bg-[#3a475a]/90 hover:border-[#8ce7e2]/28 hover:bg-[#445369]`;

const dimensionLabels: Record<AifSalesCommandDimensionKey, string> = {
  brand: "Márkák",
  category: "Főkategóriák",
  subcategory: "Alkategóriák",
  product: "Termékek",
  size: "Méretek",
  color: "Színek",
  store: "Üzletek",
  payment: "Fizetési módok",
  gender: "Nem",
};

const chartMetricConfig: Record<
  ChartMetric,
  { label: string; short: string; format: (value: number) => string }
> = {
  revenue: { label: "Forgalom", short: "Forgalom", format: money },
  grossProfit: { label: "Bruttó nyereség", short: "Nyereség", format: money },
  itemsSold: { label: "Eladott darab", short: "Darab", format: (value) => `${integer(value)} db` },
  transactions: { label: "Tranzakció", short: "Tranzakció", format: integer },
  discountTotal: { label: "Kedvezmény", short: "Kedvezmény", format: money },
  unpaidTotal: { label: "Kintlévőség", short: "Kintlévőség", format: money },
};


function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function nullableNumber(value: unknown) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let raw = String(value)
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, "")
    .replace(/RON|LEI/gi, "")
    .replace(/%$/, "");
  const comma = raw.lastIndexOf(",");
  const dot = raw.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    raw = comma > dot ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/,/g, "");
  } else if (comma >= 0) {
    raw = raw.replace(/\./g, "").replace(",", ".");
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

// A penzugyi riport a voucher sajat naplojabol jon, NEM az aruforgalombol.
// A jelentest csak admin szerezheti meg; a szurok az idoszakra, bolt-ra es eladora vonatkoznak.
type VoucherFinanceReport = {
  ok: true;
  from: string;
  to: string;
  location: string;
  employee: string | null;
  issuedTotal: number;
  redeemedTotal: number;
  restoredTotal: number;
  issuedByMethod: { cash: number; card: number; bank_transfer: number };
  issuedCount: number;
  redeemedCount: number;
  restoredCount: number;
  outstandingAsOf: number;
};

// AIF_SALES_CENTER_SCOPE_V2_20261203: do not display data from another filter or failed request.
const overviewScopeFields = [
  "from", "to", "compareFrom", "compareTo", "location", "employee", "brand", "category",
  "subcategory", "gender", "size", "color", "payment", "product", "snCod", "search", "source",
] as const;

function overviewFilterKey(filters: FiltersState) {
  return JSON.stringify([...overviewScopeFields.map(key => String(filters[key] ?? "").trim()), filters.bucket]);
}

function validReportNumber(value: unknown): boolean {
  return (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) && Number.isFinite(Number(value));
}

function assertOverviewScope(response: AifSalesCommandOverviewResponse, expected: FiltersState) {
  const scope = response?.scope as unknown as Record<string, unknown> | undefined;
  if (!response || response.ok !== true || !scope || overviewScopeFields.some(key =>
    String(scope[key] ?? "").trim() !== String(expected[key] ?? "").trim())) {
    throw new Error("A szerver más időszakhoz vagy szűréshez tartozó adatot küldött. Nem jelenítjük meg.");
  }
  const required = ["revenue", "netRevenue", "grossProfit", "profitPercent", "itemsSold", "transactions",
    "discountTotal", "unpaidTotal", "liveRevenue", "historyRevenue", "liveRows", "historyRows"];
  for (const summary of [response.summary, response.comparisonSummary]) {
    const values = summary as unknown as Record<string, unknown> | undefined;
    if (!values || required.some(key => !validReportNumber(values[key])) ||
      !validReportNumber(values.tvaAmount ?? values.tvaPayable)) {
      throw new Error("A pénzügyi összesítő hiányos. A hiányzó értékeket nem helyettesítjük nullával.");
    }
  }
  if (!Number.isFinite(Date.parse(response.generatedAt)) || !response.salesTva || !response.filterOptions ||
      !Array.isArray(response.filterOptions.locations) || !Array.isArray(response.filterOptions.employees) ||
      !response.coverage?.current || !response.coverage?.comparison ||
      !response.dimensions || !Object.keys(dimensionLabels).every(key => Array.isArray(response.dimensions[key as AifSalesCommandDimensionKey])) ||
      !Array.isArray(response.details) || !Array.isArray(response.employees) ||
      !Array.isArray(response.trend?.current) || !Array.isArray(response.trend?.comparison) ||
      !Array.isArray(response.heatmap?.months) || !Array.isArray(response.heatmap?.rows)) {
    throw new Error("A vezetői kimutatás nem teljes. Frissítsd az adatokat.");
  }
}

async function loadVoucherFinanceReport(options: {
  from: string; to: string; location: string; employee?: string;
}, signal: AbortSignal): Promise<VoucherFinanceReport> {
  const params = new URLSearchParams({ from: options.from, to: options.to, location: options.location });
  if (options.employee) params.set('employee', options.employee);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  let timedOut = false;
  const timer = window.setTimeout(() => { timedOut = true; controller.abort(); }, 12000);
  try {
    const response = await fetch(`/api/aif/vouchers/finance-report?${params.toString()}`, {
      credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal,
    });
    const data: unknown = await response.json().catch(() => null);
    if (timedOut) throw new Error("Az utalvány pénzügyi lekérése időkorlátba ütközött.");
    const payload = data as Partial<VoucherFinanceReport> & { error?: string } | null;
    if (!response.ok || !payload || payload.ok !== true) {
      throw new Error(String(payload?.error || `Az utalvány pénzügyi kimutatása nem érhető el (HTTP ${response.status}).`));
    }
    if (String(payload.from ?? "").slice(0, 10) !== options.from || String(payload.to ?? "").slice(0, 10) !== options.to ||
        String(payload.location ?? "").trim() !== options.location ||
        String(payload.employee ?? "").trim().toLowerCase() !== String(options.employee ?? "").trim().toLowerCase()) {
      throw new Error("Az utalványjelentés időszaka vagy szűrése eltér a kiválasztottól.");
    }
    const numericFields = ['issuedTotal', 'redeemedTotal', 'restoredTotal', 'outstandingAsOf', 'issuedCount', 'redeemedCount', 'restoredCount'] as const;
    for (const field of numericFields) {
      if (!validReportNumber(payload[field])) throw new Error(`Hiányos utalvány pénzügyi adat: ${field}.`);
    }
    for (const field of ['cash', 'card', 'bank_transfer'] as const) {
      if (!payload.issuedByMethod || !validReportNumber(payload.issuedByMethod[field])) {
        throw new Error(`Hiányos utalvány fizetési bontás: ${field}.`);
      }
    }
    return {
      ...payload,
      ...Object.fromEntries(numericFields.map(field => [field, Number(payload[field])])),
      issuedByMethod: {
        cash: Number(payload.issuedByMethod!.cash), card: Number(payload.issuedByMethod!.card), bank_transfer: Number(payload.issuedByMethod!.bank_transfer),
      },
    } as VoucherFinanceReport;
  } catch (error) {
    if (timedOut) throw new Error("Az utalvány pénzügyi lekérése időkorlátba ütközött.");
    throw error;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}


function money(value: unknown) {
  return `${numberValue(value).toLocaleString("ro-RO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} RON`;
}

function integer(value: unknown) {
  return Math.round(numberValue(value)).toLocaleString("ro-RO");
}

function compactNumber(value: number) {
  return new Intl.NumberFormat("hu-HU", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(numberValue(value));
}

function percentage(value: unknown, digits = 1) {
  return `${numberValue(value).toLocaleString("hu-HU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

function localIsoDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function monthStart(iso: string) {
  return `${iso.slice(0, 7)}-01`;
}

function shiftYear(iso: string, amount: number) {
  const [year, month, day] = iso.split("-").map(Number);
  const targetYear = year + amount;
  const maxDay = new Date(Date.UTC(targetYear, month, 0, 12)).getUTCDate();
  return `${targetYear}-${String(month).padStart(2, "0")}-${String(Math.min(day, maxDay)).padStart(2, "0")}`;
}

function previousMonthRange(today: string) {
  const date = new Date(`${monthStart(today)}T12:00:00Z`);
  date.setUTCDate(0);
  const to = date.toISOString().slice(0, 10);
  return { from: monthStart(to), to };
}

function presetFilters(preset: QuickPreset, current = localIsoDate()): Pick<FiltersState, "from" | "to" | "compareFrom" | "compareTo"> {
  const year = Number(current.slice(0, 4));
  if (preset === "month") {
    return {
      from: monthStart(current),
      to: current,
      compareFrom: shiftYear(monthStart(current), -1),
      compareTo: shiftYear(current, -1),
    };
  }
  if (preset === "lastMonth") {
    const range = previousMonthRange(current);
    return {
      ...range,
      compareFrom: shiftYear(range.from, -1),
      compareTo: shiftYear(range.to, -1),
    };
  }
  if (preset === "previousYear") {
    return {
      from: `${year - 1}-01-01`,
      to: `${year - 1}-12-31`,
      compareFrom: `${year - 2}-01-01`,
      compareTo: `${year - 2}-12-31`,
    };
  }
  return {
    from: `${year}-01-01`,
    to: current,
    compareFrom: `${year - 1}-01-01`,
    compareTo: shiftYear(current, -1),
  };
}

function automaticComparison(filters: FiltersState): FiltersState {
  return {
    ...filters,
    compareFrom: shiftYear(filters.from, -1),
    compareTo: shiftYear(filters.to, -1),
  };
}

function monthSelectionRange(value: string, current = localIsoDate()) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})$/);
  const fallback = current.slice(0, 7);
  const safe = match ? value : fallback;
  const [year, month] = safe.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const fullTo = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  const to = safe === current.slice(0, 7) ? current : fullTo;
  return { from, to };
}

function monthDisplayLabel(value: string) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1, 12));
  return new Intl.DateTimeFormat("hu-HU", { year: "numeric", month: "long" }).format(date);
}

function huDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("hu-HU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function dateTime(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("hu-HU", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}


function localDateKey(value?: string | null) {
  if (!value) return "";
  const raw = String(value).trim();
  const plain = raw.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (plain) return plain[1];
  const isoPrefix = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s]/);
  if (isoPrefix && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) return isoPrefix[1];
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return date.toLocaleDateString("en-CA", { timeZone: "Europe/Bucharest" });
}


function metricValue(row: Partial<AifSalesCommandMetricRow> | undefined, metric: ChartMetric) {
  return numberValue(row?.[metric]);
}

function deltaValue(current: number, comparison: number) {
  if (Math.abs(comparison) < 0.000001) return Math.abs(current) < 0.000001 ? 0 : null;
  return ((current - comparison) / Math.abs(comparison)) * 100;
}

function sourceLabel(source: string) {
  if (source === "live_sale") return "Élő eladás";
  if (source === "live_exchange") return "Csere új termék";
  if (source === "live_exchange_return") return "Csere visszavétel";
  if (source === "history") return "Történeti adat";
  return source || "Ismeretlen";
}

function sourceBadge(source: string) {
  if (source === "history") return "border-white/16 bg-white/[0.055] text-white/72";
  if (source === "live_exchange" || source === "live_exchange_return") return "border-white/16 bg-[#3b485b] text-white/76";
  return "border-[#8ce7e2]/24 bg-[#2a8d8b]/14 text-[#d7fffd]";
}

function paymentLabel(value?: string | null) {
  const key = String(value || "").toLowerCase();
  if (key === "cash") return "Készpénz";
  if (key === "card") return "Kártya";
  if (key === "bank_transfer") return "Banki átutalás";
  if (key === "credit") return "Hitel";
  if (key === "cash_card") return "Készpénz + Kártya";
  if (key === "mixed") return "Vegyes";
  if (key === "voucher") return "Ajándékutalvány";
  if (key === "exchange") return "Csere";
  return value || "Nincs adat";
}

const SALES_STORE_CODES = new Set(["main_warehouse", "magazin_targu_secuiesc"]);

function friendlyLocationLabel(code?: string | null, name?: string | null) {
  const key = String(code || "").trim().toLowerCase();
  if (key === "main_warehouse") return "Csíkszereda";
  if (key === "magazin_targu_secuiesc") return "Kézdivásárhely";
  return String(name || code || "Ismeretlen üzlet").trim() || "Ismeretlen üzlet";
}

function dimensionItemLabel(dimension: AifSalesCommandDimensionKey, item: AifSalesCommandDimensionItem) {
  if (dimension === "store") return friendlyLocationLabel(item.meta || item.key, item.name);
  if (dimension === "payment") return paymentLabel(item.rawName || item.key || item.name);
  return item.name;
}

function normalizedFilterValue(value?: string | null) {
  return String(value || "").trim().toLocaleLowerCase("hu-HU");
}

function closeOnEscape(active: boolean, close: () => void) {
  useEffect(() => {
    if (!active) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, [active, close]);
}

function FloatingHint({ children, content }: { children: ReactNode; content: ReactNode }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    width: number;
    placement: "top" | "bottom";
  } | null>(null);

  const update = useCallback(() => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;

    const edge = 16;
    const gap = 10;
    const width = Math.min(320, Math.max(220, window.innerWidth - edge * 2));
    const triggerCenter = rect.left + rect.width / 2;

    // A képernyő jobb felén lévő elemnél a tooltip balra, befelé nyíljon,
    // a bal felén pedig jobbra. Így soha nem a monitor széle felé próbál terjeszkedni.
    let left = triggerCenter >= window.innerWidth / 2
      ? rect.right - width
      : rect.left;
    left = Math.max(edge, Math.min(left, window.innerWidth - width - edge));

    const placement: "top" | "bottom" = rect.top >= 170 ? "top" : "bottom";
    const top = placement === "top" ? rect.top - gap : rect.bottom + gap;

    setPosition({ left, top, width, placement });
  }, []);

  useEffect(() => {
    if (!open) return;
    update();
    const listener = () => update();
    window.addEventListener("resize", listener);
    window.addEventListener("scroll", listener, true);
    return () => {
      window.removeEventListener("resize", listener);
      window.removeEventListener("scroll", listener, true);
    };
  }, [open, update]);

  return (
    <>
      <span
        ref={ref}
        className="inline-flex"
        onMouseEnter={() => {
          update();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => {
          update();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
      >
        {children}
      </span>
      {open && position
        ? createPortal(
            <div
              className="pointer-events-none fixed z-[1200] rounded-xl border border-[#7bd7d4]/28 bg-[#111b2a]/[0.98] px-3 py-2.5 text-xs leading-5 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl"
              style={{
                left: position.left,
                top: position.top,
                width: position.width,
                color: "#ffffff",
                transform: position.placement === "top" ? "translateY(-100%)" : "none",
              }}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function SelectControl({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((item) => item.value === value);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const edge = 10;
    const gap = 8;
    const desiredHeight = Math.min(350, 58 + Math.max(1, options.length) * 46);
    const width = Math.min(Math.max(rect.width, 250), window.innerWidth - edge * 2);
    const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
    const roomBelow = window.innerHeight - rect.bottom - edge;
    const roomAbove = rect.top - edge;
    const openUpward = roomBelow < Math.min(desiredHeight, 240) && roomAbove > roomBelow;

    if (openUpward) {
      setPosition({ left, width, bottom: Math.max(edge, window.innerHeight - rect.top + gap) });
    } else {
      setPosition({ left, width, top: Math.min(window.innerHeight - edge, rect.bottom + gap) });
    }
  }, [options.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const reposition = () => updatePosition();
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className={`group flex h-11 min-w-0 w-full items-center justify-between gap-2 overflow-hidden rounded-[13px] border px-3 text-left text-sm font-normal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] outline-none transition disabled:opacity-45 ${
          open
            ? "border-[#8ce7e2]/72 bg-gradient-to-b from-[#315268] to-[#2b4054] ring-2 ring-[#7bd7d4]/14"
            : "border-white/18 bg-gradient-to-b from-[#2d394b] to-[#293548] hover:border-[#7bd7d4]/35 hover:from-[#324157] hover:to-[#2c3a4e]"
        }`}
        onClick={() => {
          if (!open) updatePosition();
          setOpen((current) => !current);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className={`h-2 w-2 shrink-0 rounded-full transition ${open ? "bg-[#8ff4ee] shadow-[0_0_12px_rgba(123,215,212,0.9)]" : selected ? "bg-[#63d8d3]" : "bg-white/28"}`} />
          <span title={selected?.label || placeholder} className="min-w-0 flex-1 truncate" style={{ color: selected?.label ? "#ffffff" : "rgba(255,255,255,0.55)" }}>
            {selected?.label || placeholder}
          </span>
        </span>
        <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${open ? "border-[#9be9e5]/48 bg-[#2a8d8b]/34 text-[#d7fffd]" : "border-white/10 bg-white/[0.035] text-white/62 group-hover:border-[#7bd7d4]/25 group-hover:text-white"}`}>
          <ChevronDown size={14} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && position ? createPortal(
        <div
          ref={menuRef}
          className="overflow-hidden rounded-[18px] border border-[#7bd7d4]/42 bg-[#202c3d]/[0.99] p-2 shadow-[0_28px_70px_rgba(2,6,23,0.72)] backdrop-blur-xl"
          style={{ position: "fixed", zIndex: 1120, left: position.left, width: position.width, top: position.top, bottom: position.bottom, color: "#ffffff" }}
          role="listbox"
        >
          <div className="max-h-[310px] space-y-1 overflow-y-auto pr-0.5">
            {options.map((option) => {
              const active = option.value === value;
              return (
                <button
                  key={option.value || "__all"}
                  type="button"
                  className={`group/item flex min-h-10 w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-sm font-normal transition ${
                    active
                      ? "border-[#8ce7e2]/44 bg-gradient-to-r from-[#2a8d8b] to-[#287b82] shadow-[0_8px_18px_rgba(42,141,139,0.18)]"
                      : "border-transparent bg-[#2e3b4f] hover:border-white/10 hover:bg-[#3a4a61]"
                  }`}
                  style={{ color: "#ffffff" }}
                  onClick={() => { onChange(option.value); setOpen(false); }}
                  role="option"
                  aria-selected={active}
                >
                  <span className={`h-6 w-1 shrink-0 rounded-full transition ${active ? "bg-[#bff8f5]" : "bg-white/0 group-hover/item:bg-white/18"}`} />
                  <span className="min-w-0 flex-1 truncate" style={{ color: active ? "#ffffff" : "rgba(255,255,255,0.88)" }}>{option.label}</span>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center">
                    {active ? <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#d8fffd] text-[#176b69] shadow-[0_4px_12px_rgba(0,0,0,0.18)]"><Check size={17} strokeWidth={2.8} /></span> : null}
                  </span>
                </button>
              );
            })}
          </div>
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

function isoDateParts(value?: string | null) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day, date };
}

function isoFromUtcDate(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function huDateLabel(value?: string | null) {
  const parsed = isoDateParts(value);
  if (!parsed) return "Dátum választása";
  return `${parsed.year}. ${String(parsed.month).padStart(2, "0")}. ${String(parsed.day).padStart(2, "0")}.`;
}

function HungarianDatePicker({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [yearMode, setYearMode] = useState(false);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; width: number } | null>(null);
  const parsed = isoDateParts(value);
  const [viewYear, setViewYear] = useState(parsed?.year || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState((parsed?.month || new Date().getMonth() + 1) - 1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const todayIso = localIsoDate();
  const currentYear = Number(todayIso.slice(0, 4));
  const yearChoices = Array.from({ length: 16 }, (_, index) => currentYear + 1 - index);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const edge = 10;
    const gap = 8;
    const width = Math.min(336, window.innerWidth - edge * 2);
    const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
    const estimatedHeight = 410;
    const roomBelow = window.innerHeight - rect.bottom - edge;
    const roomAbove = rect.top - edge;
    if (roomBelow < estimatedHeight && roomAbove > roomBelow) {
      setPosition({ left, width, bottom: Math.max(edge, window.innerHeight - rect.top + gap) });
    } else {
      setPosition({ left, width, top: Math.max(edge, rect.bottom + gap) });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const current = isoDateParts(value);
    if (current) {
      setViewYear(current.year);
      setViewMonth(current.month - 1);
    }
    setYearMode(false);
    updatePosition();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const reposition = () => updatePosition();
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition, value]);

  const firstOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1, 12));
  const mondayOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const gridStart = new Date(firstOfMonth);
  gridStart.setUTCDate(1 - mondayOffset);
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(gridStart);
    day.setUTCDate(gridStart.getUTCDate() + index);
    return day;
  });

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1, 12));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  }

  function chooseDate(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { if (!open) updatePosition(); setOpen((current) => !current); }}
        className={`group flex h-11 w-full items-center justify-between rounded-[13px] border px-3 text-left text-sm font-normal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] outline-none transition ${
          open
            ? "border-[#8ce7e2]/72 bg-gradient-to-b from-[#315268] to-[#2b4054] ring-2 ring-[#7bd7d4]/14"
            : "border-white/18 bg-gradient-to-b from-[#2d394b] to-[#293548] hover:border-[#7bd7d4]/38 hover:from-[#324157] hover:to-[#2c3a4e]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5"><CalendarDays size={16} className="shrink-0 text-[#8fe9e5]" /><span className="truncate tracking-[0.02em]">{huDateLabel(value)}</span></span>
        <ChevronDown size={14} className={`shrink-0 text-white/52 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && position ? createPortal(
        <div
          ref={menuRef}
          role="dialog"
          aria-label={`${ariaLabel} naptár`}
          className="fixed z-[1140] overflow-hidden rounded-[20px] border border-[#8ce7e2]/42 bg-[#202c3d]/[0.995] p-3 text-white shadow-[0_30px_80px_rgba(2,6,23,0.76)] backdrop-blur-xl"
          style={{ left: position.left, width: position.width, top: position.top, bottom: position.bottom }}
        >
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#29374b] px-2 py-2">
            <button type="button" onClick={() => shiftMonth(-1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 transition hover:border-[#7bd7d4]/35 hover:bg-[#2a8d8b]/18 hover:text-white" aria-label="Előző hónap"><ChevronLeft size={17} /></button>
            <button type="button" onClick={() => setYearMode((current) => !current)} className={`min-w-[170px] rounded-lg border px-3 py-1.5 text-center transition ${yearMode ? "border-[#8ce7e2]/42 bg-[#2a8d8b]/24" : "border-transparent hover:border-white/10 hover:bg-white/[0.04]"}`} title="Év kiválasztása">
              <p className="text-[9px] uppercase tracking-[0.16em] text-[#cffffd]/48">{yearMode ? "Év kiválasztása" : "Naptár"}</p>
              <p className="mt-0.5 text-sm font-medium text-white">{viewYear}. {yearMode ? "" : HU_MONTHS[viewMonth]}</p>
            </button>
            <button type="button" onClick={() => shiftMonth(1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 transition hover:border-[#7bd7d4]/35 hover:bg-[#2a8d8b]/18 hover:text-white" aria-label="Következő hónap"><ChevronRight size={17} /></button>
          </div>

          {yearMode ? (
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {yearChoices.map((year) => (
                <button key={year} type="button" onClick={() => { setViewYear(year); setYearMode(false); }} className={`h-10 rounded-lg border text-xs transition ${year === viewYear ? "border-[#bff8f5]/60 bg-[#2a8d8b] text-white" : "border-white/8 bg-[#2e3b4f] text-white/76 hover:border-[#7bd7d4]/28 hover:bg-[#3a4a61] hover:text-white"}`}>{year}</button>
              ))}
            </div>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-7 gap-1">
                {HU_WEEKDAYS.map((day, index) => <div key={day} className={`py-1 text-center text-[10px] font-medium uppercase tracking-[0.05em] ${index >= 5 ? "text-rose-100/55" : "text-[#cffffd]/60"}`}>{day}</div>)}
                {days.map((day) => {
                  const iso = isoFromUtcDate(day);
                  const inMonth = day.getUTCMonth() === viewMonth;
                  const selected = iso === value;
                  const today = iso === todayIso;
                  const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
                  return (
                    <button key={iso} type="button" onClick={() => chooseDate(iso)} className={`relative flex h-9 items-center justify-center rounded-lg border text-xs transition ${selected ? "border-[#bff8f5]/70 bg-gradient-to-br from-[#2a9a96] to-[#247b82] font-semibold text-white shadow-[0_6px_16px_rgba(42,141,139,0.30)]" : inMonth ? weekend ? "border-transparent bg-white/[0.025] text-rose-50/72 hover:border-[#7bd7d4]/22 hover:bg-white/[0.08] hover:text-white" : "border-transparent bg-white/[0.025] text-white/88 hover:border-[#7bd7d4]/22 hover:bg-white/[0.08] hover:text-white" : "border-transparent text-white/24 hover:bg-white/[0.04] hover:text-white/48"}`}>
                      {day.getUTCDate()}{today && !selected ? <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#7bd7d4]" /> : null}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/8 pt-3"><span className="text-[10px] text-white/40">Az évre kattintva közvetlenül válthatsz évet.</span><button type="button" onClick={() => chooseDate(todayIso)} className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#8ce7e2]/30 bg-[#2a8d8b]/18 px-3 text-[11px] text-[#d8fffd] transition hover:bg-[#2a8d8b]/32"><CalendarDays size={13} />Ma</button></div>
            </>
          )}
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function HungarianMonthPicker({ value, onChange, ariaLabel }: { value: string; onChange: (value: string) => void; ariaLabel: string }) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})$/);
  const initialYear = match ? Number(match[1]) : new Date().getFullYear();
  const [open, setOpen] = useState(false);
  const [yearMode, setYearMode] = useState(false);
  const [year, setYear] = useState(initialYear);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; width: number } | null>(null);
  const currentYear = Number(localIsoDate().slice(0, 4));
  const yearChoices = Array.from({ length: 16 }, (_, index) => currentYear + 1 - index);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const edge = 10;
    const gap = 8;
    const width = Math.min(360, window.innerWidth - edge * 2);
    const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));
    const roomBelow = window.innerHeight - rect.bottom - edge;
    const roomAbove = rect.top - edge;
    if (roomBelow < 350 && roomAbove > roomBelow) setPosition({ left, width, bottom: Math.max(edge, window.innerHeight - rect.top + gap) });
    else setPosition({ left, width, top: Math.max(edge, rect.bottom + gap) });
  }, []);

  useEffect(() => {
    if (!open) return;
    const current = String(value || "").match(/^(\d{4})-(\d{2})$/);
    if (current) setYear(Number(current[1]));
    setYearMode(false);
    updatePosition();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const reposition = () => updatePosition();
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition, value]);

  const selectedMonth = match ? Number(match[2]) - 1 : -1;
  const selectedYear = match ? Number(match[1]) : -1;
  const label = match ? `${match[1]}. ${HU_MONTHS[Number(match[2]) - 1]}` : "Hónap választása";

  return (
    <>
      <button ref={triggerRef} type="button" aria-label={ariaLabel} onClick={() => { if (!open) updatePosition(); setOpen((current) => !current); }} className={`group flex h-11 w-full items-center justify-between rounded-[13px] border px-3 text-left text-sm font-normal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] transition ${open ? "border-[#8ce7e2]/72 bg-gradient-to-b from-[#315268] to-[#2b4054] ring-2 ring-[#7bd7d4]/14" : "border-white/18 bg-gradient-to-b from-[#2d394b] to-[#293548] hover:border-[#7bd7d4]/38 hover:from-[#324157] hover:to-[#2c3a4e]"}`}>
        <span className="flex min-w-0 items-center gap-2.5"><CalendarDays size={16} className="shrink-0 text-[#8fe9e5]" /><span className="truncate">{label}</span></span><ChevronDown size={14} className={`shrink-0 text-white/52 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && position ? createPortal(
        <div ref={menuRef} className="fixed z-[1140] overflow-hidden rounded-[20px] border border-[#8ce7e2]/42 bg-[#202c3d]/[0.995] p-3 text-white shadow-[0_30px_80px_rgba(2,6,23,0.76)] backdrop-blur-xl" style={{ left: position.left, width: position.width, top: position.top, bottom: position.bottom }}>
          <div className="flex items-center justify-between rounded-xl border border-white/8 bg-[#29374b] px-2 py-2">
            <button type="button" onClick={() => setYear((current) => current - 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 transition hover:border-[#7bd7d4]/35 hover:bg-[#2a8d8b]/18"><ChevronLeft size={17} /></button>
            <button type="button" onClick={() => setYearMode((current) => !current)} className={`min-w-[150px] rounded-lg border px-3 py-1.5 text-sm font-medium transition ${yearMode ? "border-[#8ce7e2]/42 bg-[#2a8d8b]/24" : "border-transparent hover:border-white/10 hover:bg-white/[0.04]"}`}>{year}</button>
            <button type="button" onClick={() => setYear((current) => current + 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 transition hover:border-[#7bd7d4]/35 hover:bg-[#2a8d8b]/18"><ChevronRight size={17} /></button>
          </div>
          {yearMode ? (
            <div className="mt-3 grid grid-cols-4 gap-1.5">{yearChoices.map((candidate) => <button key={candidate} type="button" onClick={() => { setYear(candidate); setYearMode(false); }} className={`h-10 rounded-lg border text-xs transition ${candidate === year ? "border-[#bff8f5]/60 bg-[#2a8d8b] text-white" : "border-white/8 bg-[#2e3b4f] text-white/76 hover:border-[#7bd7d4]/28 hover:bg-[#3a4a61]"}`}>{candidate}</button>)}</div>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-2">{HU_MONTHS.map((month, index) => { const active = selectedYear === year && selectedMonth === index; return <button key={month} type="button" onClick={() => { onChange(`${year}-${String(index + 1).padStart(2, "0")}`); setOpen(false); }} className={`min-h-12 rounded-xl border px-2 text-xs transition ${active ? "border-[#bff8f5]/60 bg-[#2a8d8b] text-white" : "border-white/8 bg-[#2e3b4f] text-white/76 hover:border-[#7bd7d4]/28 hover:bg-[#3a4a61] hover:text-white"}`}>{month}</button>; })}</div>
          )}
          <p className="mt-3 border-t border-white/8 pt-3 text-[10px] text-white/40">Az évszámra kattintva közvetlenül választhatsz évet.</p>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function DateControl({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="grid min-w-0 gap-1.5 text-[9px] uppercase tracking-[0.11em] text-white/42">
      <span>{label}</span>
      <HungarianDatePicker value={value} onChange={onChange} ariaLabel={label} />
    </div>
  );
}

function DeltaPill({ value, inverse = false }: { value: number | null | undefined; inverse?: boolean }) {
  const neutral = value === null || value === undefined || Math.abs(value) < 0.05;
  const rawPositive = !neutral && numberValue(value) > 0;
  const positive = inverse ? !rawPositive : rawPositive;
  const Icon = neutral ? Activity : rawPositive ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[9px] ${
        neutral
          ? "border-white/10 bg-white/[0.04] text-white/46"
          : positive
            ? "border-emerald-200/20 bg-emerald-400/10 text-emerald-50"
            : "border-rose-200/20 bg-rose-400/10 text-rose-50"
      }`}
    >
      <Icon size={10} />
      {value === null || value === undefined ? "új" : `${value > 0 ? "+" : ""}${numberValue(value).toFixed(1)}%`}
    </span>
  );
}

function MetricCard({
  title,
  value,
  comparison,
  delta,
  icon: Icon,
  hint,
  active = false,
  onClick,
  warning,
  comparisonAvailable = true,
}: {
  title: string;
  value: string;
  comparison: string;
  delta: number | null | undefined;
  icon: ComponentType<{ size?: number; className?: string }>;
  hint: string;
  active?: boolean;
  onClick?: () => void;
  warning?: string;
  comparisonAvailable?: boolean;
}) {
  // Egységes AllIn kártyaszín. A szín itt nem díszítő kategóriajelző.
  const toneClass = "from-[#405067] via-[#38465a] to-[#303b4d] border-white/16";

  const content = (
    <>
      <span className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[#bff8f5]/45 to-transparent" />
      <span className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-[#7bd7d4]/[0.07] blur-2xl" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[9px] uppercase tracking-[0.14em] text-white/54">{title}</p>
            {warning ? (
              <FloatingHint content={warning}>
                <span tabIndex={0} className="inline-flex cursor-help text-amber-100/75"><AlertTriangle size={12} /></span>
              </FloatingHint>
            ) : null}
          </div>
          <p className="mt-2 truncate text-[clamp(1.05rem,1.45vw,1.5rem)] font-medium tracking-tight text-white" title={value}>{value}</p>
        </div>
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${active ? "border-[#bff8f5]/48 bg-[#2a8d8b]/34 text-[#d8fffd]" : "border-white/12 bg-white/[0.045] text-[#bff8f5]"}`}>
          <Icon size={17} />
        </span>
      </div>
      <div className="relative mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[10px] text-white/42" title={hint}>{hint}</p>
          <p className="mt-1 truncate text-[9px] text-white/36" title={comparisonAvailable ? comparison : "Nincs előző évi adat"}>
            {comparisonAvailable ? `Előző év: ${comparison}` : "Előző év: nincs adat"}
          </p>
        </div>
        {comparisonAvailable ? <DeltaPill value={delta} inverse={title === "Kedvezmény" || title === "Kintlévőség"} /> : null}
      </div>
    </>
  );

  const className = `relative min-w-0 overflow-hidden rounded-[20px] border bg-gradient-to-br p-3.5 text-left shadow-[0_14px_34px_rgba(2,6,23,0.22)] ${toneClass} ${active ? "ring-2 ring-[#7bd7d4]/22" : ""}`;
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${className} w-full transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0`}>
        {content}
      </button>
    );
  }
  return <article className={className}>{content}</article>;
}

function smoothPath(points: Array<{ x: number; y: number }>) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const midX = (previous.x + current.x) / 2;
    path += ` C ${midX} ${previous.y}, ${midX} ${current.y}, ${current.x} ${current.y}`;
  }
  return path;
}

function CompareChart({
  data,
  metric,
  onMetricChange,
  currentLabel,
  comparisonLabel,
  comparisonAvailable,
}: {
  data: AifSalesCommandOverviewResponse["trend"];
  metric: ChartMetric;
  onMetricChange: (metric: ChartMetric) => void;
  currentLabel: string;
  comparisonLabel: string;
  comparisonAvailable: boolean;
}) {
  const width = 980;
  const height = 360;
  const padding = { left: 62, right: 26, top: 28, bottom: 54 };
  const current = data.current || [];
  const comparison = comparisonAvailable ? (data.comparison || []) : [];
  const count = Math.max(current.length, comparison.length, 1);
  const values = [
    ...current.map((item) => metricValue(item, metric)),
    ...comparison.map((item) => metricValue(item, metric)),
  ];
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (Math.abs(max - min) < 0.000001) max = min + 1;

  // Darab és tranzakció darabszámok: a tengelyen nincs 0,8 póló vagy 2,3 tranzakció.
  // Ezeknél mindig egész léptékű, emberileg értelmes skálát használunk.
  const integerAxis = metric === "itemsSold" || metric === "transactions";
  const niceIntegerStep = (span: number) => {
    if (span <= 5) return 1;
    const rough = Math.max(1, span / 5);
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const normalized = rough / magnitude;
    const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    return Math.max(1, factor * magnitude);
  };

  let axisMin = min;
  let axisMax = max;
  let yTicks: number[];

  if (integerAxis) {
    const integerMin = Math.floor(min);
    const integerMax = Math.ceil(max);
    const step = niceIntegerStep(Math.max(1, integerMax - integerMin));
    axisMin = Math.min(0, Math.floor(integerMin / step) * step);
    axisMax = Math.max(step, Math.ceil(integerMax / step) * step);
    if (axisMax <= axisMin) axisMax = axisMin + step;

    yTicks = [];
    for (let value = axisMin; value <= axisMax + step * 0.001; value += step) {
      yTicks.push(Math.round(value));
    }
  } else {
    yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => axisMin + (axisMax - axisMin) * ratio);
  }

  const usableWidth = width - padding.left - padding.right;
  const usableHeight = height - padding.top - padding.bottom;
  const xAt = (index: number) => count <= 1
    ? padding.left + usableWidth / 2
    : padding.left + (index / (count - 1)) * usableWidth;
  const yAt = (value: number) => padding.top + ((axisMax - value) / (axisMax - axisMin)) * usableHeight;
  const zeroY = yAt(0);
  const currentPoints = current.map((item, index) => ({
    x: xAt(index),
    y: yAt(metricValue(item, metric)),
    item,
    value: metricValue(item, metric),
  }));
  const comparisonPoints = comparison.map((item, index) => ({
    x: xAt(index),
    y: yAt(metricValue(item, metric)),
    item,
    value: metricValue(item, metric),
  }));
  const currentLine = smoothPath(currentPoints);
  const comparisonLine = smoothPath(comparisonPoints);
  const currentArea = currentPoints.length
    ? `${currentLine} L ${currentPoints[currentPoints.length - 1].x} ${zeroY} L ${currentPoints[0].x} ${zeroY} Z`
    : "";
  const comparisonArea = comparisonPoints.length
    ? `${comparisonLine} L ${comparisonPoints[comparisonPoints.length - 1].x} ${zeroY} L ${comparisonPoints[0].x} ${zeroY} Z`
    : "";

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const metricConfig = chartMetricConfig[metric];
  const labelStep = Math.max(1, Math.ceil(count / 9));
  const empty = values.every((value) => Math.abs(value) < 0.000001);

  useEffect(() => {
    setHoverIndex(null);
    setPinnedIndex(null);
  }, [data]);

  const activeIndex = pinnedIndex ?? hoverIndex;
  const activeCurrent = activeIndex === null ? undefined : current[activeIndex];
  const activeComparison = activeIndex === null ? undefined : comparison[activeIndex];
  const activeX = activeIndex === null ? 0 : xAt(activeIndex);
  const activeAnchor = activeIndex === null ? 50 : (activeX / width) * 100;
  const tooltipStyle: React.CSSProperties = activeAnchor < 28
    ? { left: 12 }
    : activeAnchor > 72
      ? { right: 12 }
      : { left: `${activeAnchor}%`, transform: "translateX(-50%)" };

  function hitBounds(index: number) {
    if (count <= 1) return { x: padding.left, width: usableWidth };
    const center = xAt(index);
    const previous = index === 0 ? padding.left : (xAt(index - 1) + center) / 2;
    const next = index === count - 1 ? width - padding.right : (center + xAt(index + 1)) / 2;
    return { x: previous, width: Math.max(1, next - previous) };
  }

  function togglePinned(index: number) {
    setPinnedIndex((currentPinned) => currentPinned === index ? null : index);
    setHoverIndex(index);
  }

  return (
    <section className={`${panel} overflow-hidden p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[9px] uppercase tracking-[0.16em] text-[#bff8f5]/44">Idősoros összehasonlítás</p>
          <h2 className="mt-1 text-lg text-white">{metricConfig.label} alakulása</h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(chartMetricConfig) as ChartMetric[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onMetricChange(key)}
              className={`h-8 rounded-lg border px-2.5 text-[10px] transition ${
                metric === key
                  ? "border-[#9be9e5]/46 bg-[#2a8d8b] text-white"
                  : "border-white/10 bg-white/[0.035] text-white/52 hover:border-white/20 hover:text-white"
              }`}
            >
              {chartMetricConfig[key].short}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/48">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-5 rounded-full bg-[#58d7d0]" />{currentLabel}</span>
          {comparisonAvailable ? (
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-5 rounded-full bg-[#9aa7b7]" />{comparisonLabel}</span>
          ) : (
            <span className="inline-flex items-center gap-2 text-white/34"><span className="h-2.5 w-5 rounded-full bg-white/18" />Előző év: nincs adat</span>
          )}
        </div>
        <span>{pinnedIndex === null ? "Vidd az egeret a diagramra • kattintással rögzítheted az értéket" : "Az érték rögzítve van • kattints másik napra vagy zárd be"}</span>
      </div>

      <div className="relative mt-3 overflow-hidden rounded-2xl border border-white/8 bg-[#111c2b]/70">
        {empty ? (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
            <div className="rounded-2xl border border-white/10 bg-[#162235]/94 px-5 py-4 text-center shadow-xl">
              <BarChart3 className="mx-auto text-[#7bd7d4]" size={26} />
              <p className="mt-2 text-sm text-white">Ebben a két időszakban nincs megjeleníthető adat.</p>
            </div>
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[330px] w-full sm:h-[360px]"
          onMouseLeave={() => setHoverIndex(null)}
          role="img"
          aria-label={`${metricConfig.label} összehasonlító diagram`}
        >
          <defs>
            <linearGradient id="commandCurrentArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#58d7d0" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#58d7d0" stopOpacity="0.015" />
            </linearGradient>
            <linearGradient id="commandComparisonArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9aa7b7" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#9aa7b7" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((value) => {
            const y = yAt(value);
            return (
              <g key={`y-${value}`}>
                <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="rgba(255,255,255,0.075)" />
                <text x={padding.left - 10} y={y + 4} fill="rgba(255,255,255,0.35)" fontSize="10" textAnchor="end">
                  {integerAxis ? integer(value) : compactNumber(value)}
                </text>
              </g>
            );
          })}

          {axisMin < 0 && axisMax > 0 ? <line x1={padding.left} x2={width - padding.right} y1={zeroY} y2={zeroY} stroke="rgba(255,255,255,0.18)" /> : null}
          {comparisonArea ? <path d={comparisonArea} fill="url(#commandComparisonArea)" pointerEvents="none" /> : null}
          {currentArea ? <path d={currentArea} fill="url(#commandCurrentArea)" pointerEvents="none" /> : null}
          {comparisonLine ? <path d={comparisonLine} fill="none" stroke="#9aa7b7" strokeWidth="3" strokeLinecap="round" pointerEvents="none" /> : null}
          {currentLine ? <path d={currentLine} fill="none" stroke="#58d7d0" strokeWidth="4" strokeLinecap="round" pointerEvents="none" /> : null}

          {comparisonPoints.map((point, index) => Math.abs(point.value) < 0.000001 ? null : (
            <circle key={`comparison-dot-${index}`} cx={point.x} cy={point.y} r="2.8" fill="#cbd5df" opacity="0.72" pointerEvents="none" />
          ))}
          {currentPoints.map((point, index) => Math.abs(point.value) < 0.000001 ? null : (
            <circle key={`current-dot-${index}`} cx={point.x} cy={point.y} r="3.2" fill="#a9fffa" stroke="#2a8d8b" strokeWidth="1.5" opacity="0.92" pointerEvents="none" />
          ))}

          {Array.from({ length: count }, (_, index) => {
            const item = current[index] || comparison[index];
            if (!item || (index % labelStep !== 0 && index !== count - 1)) return null;
            return (
              <text key={index} x={xAt(index)} y={height - 17} fill="rgba(255,255,255,0.42)" fontSize="10" textAnchor="middle" pointerEvents="none">
                {item.label}
              </text>
            );
          })}

          {activeIndex !== null ? (
            <g pointerEvents="none">
              <line x1={activeX} x2={activeX} y1={padding.top} y2={height - padding.bottom} stroke={pinnedIndex === activeIndex ? "rgba(169,255,250,0.58)" : "rgba(255,255,255,0.30)"} strokeDasharray="4 5" />
              {activeCurrent ? <circle cx={activeX} cy={yAt(metricValue(activeCurrent, metric))} r={pinnedIndex === activeIndex ? 7 : 6} fill="#d8fffd" stroke="#2a8d8b" strokeWidth="3" /> : null}
              {activeComparison ? <circle cx={activeX} cy={yAt(metricValue(activeComparison, metric))} r={pinnedIndex === activeIndex ? 6 : 5} fill="#f4f7fa" stroke="#9aa7b7" strokeWidth="3" /> : null}
            </g>
          ) : null}

          {Array.from({ length: count }, (_, index) => {
            const bounds = hitBounds(index);
            return (
              <rect
                key={`hit-${index}`}
                x={bounds.x}
                y={padding.top}
                width={bounds.width}
                height={usableHeight}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIndex(index)}
                onClick={() => togglePinned(index)}
              />
            );
          })}
        </svg>

        {activeIndex !== null ? (
          <div
            className={`absolute top-4 z-20 w-[238px] rounded-xl border border-[#7bd7d4]/24 bg-[#0e1826]/[0.97] p-3 text-xs text-white shadow-[0_18px_45px_rgba(0,0,0,0.55)] backdrop-blur-xl ${pinnedIndex === null ? "pointer-events-none" : "pointer-events-auto"}`}
            style={tooltipStyle}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-[0.13em]" style={{ color: "rgba(255,255,255,0.62)" }}>{metricConfig.label}</p>
                {pinnedIndex !== null ? <p className="mt-0.5 text-[9px] text-[#9ff3ee]">Rögzített érték</p> : null}
              </div>
              {pinnedIndex !== null ? (
                <button
                  type="button"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/12 bg-white/[0.05] text-white/70 transition hover:bg-white/[0.10] hover:text-white"
                  onClick={() => { setPinnedIndex(null); setHoverIndex(null); }}
                  title="Bezárás"
                >
                  <X size={12} />
                </button>
              ) : null}
            </div>

            <div className="mt-2 space-y-2">
              <div>
                <div className="flex items-center justify-between gap-3"><span className="text-[#9ff3ee]">Vizsgált</span><strong className="font-medium text-white">{metricConfig.format(metricValue(activeCurrent, metric))}</strong></div>
                <p className="mt-0.5 text-[9px]" style={{ color: "rgba(255,255,255,0.62)" }}>{activeCurrent ? `${huDate(activeCurrent.start)} – ${huDate(activeCurrent.end)}` : "Nincs időszak"}</p>
              </div>
              {comparisonAvailable ? (
                <>
                  <div>
                    <div className="flex items-center justify-between gap-3"><span style={{ color: "rgba(255,255,255,0.72)" }}>Előző év</span><strong className="font-medium text-white">{metricConfig.format(metricValue(activeComparison, metric))}</strong></div>
                    <p className="mt-0.5 text-[9px]" style={{ color: "rgba(255,255,255,0.58)" }}>{activeComparison ? `${huDate(activeComparison.start)} – ${huDate(activeComparison.end)}` : "Nincs adat"}</p>
                  </div>
                  <div className="border-t border-white/8 pt-2">
                    <DeltaPill value={deltaValue(metricValue(activeCurrent, metric), metricValue(activeComparison, metric))} inverse={metric === "discountTotal" || metric === "unpaidTotal"} />
                  </div>
                </>
              ) : (
                <p className="border-t border-white/8 pt-2 text-[10px]" style={{ color: "rgba(255,255,255,0.66)" }}>Az előző év azonos időszakához még nincs rögzített adat.</p>
              )}
              {pinnedIndex === null ? <p className="border-t border-white/8 pt-2 text-[9px]" style={{ color: "rgba(255,255,255,0.48)" }}>Kattints, ha ezt az értéket a képernyőn akarod tartani.</p> : <p className="border-t border-white/8 pt-2 text-[9px]" style={{ color: "rgba(255,255,255,0.48)" }}>Másik napra kattintva azonnal átvált. Nem módosítja a teljes oldal szűrését.</p>}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function EmployeeRanking({
  rows,
  metric,
  selected,
  onSelect,
  comparisonAvailable,
}: {
  rows: AifSalesCommandOverviewResponse["employees"];
  metric: ChartMetric;
  selected: string;
  onSelect: (actor: string) => void;
  comparisonAvailable: boolean;
}) {
  const visible = rows.slice(0, 12);
  const max = Math.max(
    1,
    ...visible.flatMap((row) => comparisonAvailable
      ? [Math.abs(metricValue(row.current, metric)), Math.abs(metricValue(row.comparison, metric))]
      : [Math.abs(metricValue(row.current, metric))]),
  );
  return (
    <section className={`${panel} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[9px] uppercase tracking-[0.16em] text-[#bff8f5]/44">Csapatrangsor</p>
          <h2 className="mt-1 text-lg text-white">Eladók teljesítménye</h2>
        </div>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 text-[#cffffd]"><Users size={18} /></span>
      </div>
      <div className="mt-4 space-y-2.5">
        {visible.map((row) => {
          const currentValue = metricValue(row.current, metric);
          const comparisonValue = metricValue(row.comparison, metric);
          const active = selected.toLocaleLowerCase("hu-HU") === row.actor.toLocaleLowerCase("hu-HU");
          return (
            <button
              key={row.actor}
              type="button"
              onClick={() => onSelect(active ? "" : row.actor)}
              className={`group w-full rounded-2xl border p-3 text-left transition ${
                active
                  ? "border-[#8ce7e2]/46 bg-[#2a8d8b]/18 ring-1 ring-[#7bd7d4]/15"
                  : "border-white/8 bg-white/[0.025] hover:border-white/16 hover:bg-white/[0.05]"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border text-[10px] ${row.rank === 1 ? "border-amber-200/30 bg-amber-400/14 text-amber-50" : "border-white/10 bg-white/[0.04] text-white/52"}`}>{row.rank}</span>
                  <span className="truncate text-xs text-white/84">{row.actor}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-white">{chartMetricConfig[metric].format(currentValue)}</span>
                  {comparisonAvailable ? <DeltaPill value={row.deltaPercent?.[metric]} inverse={metric === "discountTotal" || metric === "unpaidTotal"} /> : null}
                </span>
              </div>
              <div className="mt-2.5 space-y-1">
                <div className="h-2 overflow-hidden rounded-full bg-[#101a28]">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#2a8d8b] to-[#64ddd7]" style={{ width: `${Math.max(currentValue === 0 ? 0 : 3, Math.abs(currentValue) / max * 100)}%` }} />
                </div>
                {comparisonAvailable ? (
                  <div className="h-1 overflow-hidden rounded-full bg-[#2b3749]">
                    <div className="h-full rounded-full bg-[#9aa7b7]/75" style={{ width: `${Math.max(comparisonValue === 0 ? 0 : 2, Math.abs(comparisonValue) / max * 100)}%` }} />
                  </div>
                ) : null}
              </div>
              <div className="mt-2 flex items-center justify-between text-[9px] text-white/34">
                <span>{integer(row.current.itemsSold)} db • {integer(row.current.transactions)} eladás</span>
                <span>{comparisonAvailable ? `Előző év: ${chartMetricConfig[metric].format(comparisonValue)}` : "Előző év: nincs adat"}</span>
              </div>
            </button>
          );
        })}
        {!visible.length ? <div className="rounded-2xl border border-dashed border-white/10 px-4 py-10 text-center text-xs text-white/38">Nincs rangsorolható eladói adat.</div> : null}
      </div>
    </section>
  );
}

function DimensionPanel({
  dimensions,
  activeDimension,
  onDimensionChange,
  metric,
  onDrill,
  comparisonAvailable,
  selectedValue,
  onClearSelected,
}: {
  dimensions: AifSalesCommandOverviewResponse["dimensions"];
  activeDimension: AifSalesCommandDimensionKey;
  onDimensionChange: (dimension: AifSalesCommandDimensionKey) => void;
  metric: ChartMetric;
  onDrill: (dimension: AifSalesCommandDimensionKey, item: AifSalesCommandDimensionItem) => void;
  comparisonAvailable: boolean;
  selectedValue?: string;
  onClearSelected: () => void;
}) {
  const items = dimensions?.[activeDimension] || [];
  const max = Math.max(1, ...items.flatMap((item) => comparisonAvailable
    ? [Math.abs(metricValue(item.current, metric)), Math.abs(metricValue(item.comparison, metric))]
    : [Math.abs(metricValue(item.current, metric))]));
  const selectedNormalized = normalizedFilterValue(selectedValue);
  const filteredProducts = activeDimension === "gender" && selectedNormalized
    ? (dimensions?.product || []).slice(0, 12)
    : [];
  const filteredProductMax = Math.max(
    1,
    ...filteredProducts.flatMap((item) => comparisonAvailable
      ? [Math.abs(metricValue(item.current, metric)), Math.abs(metricValue(item.comparison, metric))]
      : [Math.abs(metricValue(item.current, metric))]),
  );

  return (
    <section className={`${panel} overflow-hidden`}>
      <div className="border-b border-white/8 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[9px] uppercase tracking-[0.16em] text-[#bff8f5]/44">Értékesítési bontás</p>
            <h2 className="mt-1 text-lg text-white">Eladások részletes bontása</h2>
          </div>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 text-[#cffffd]"><Layers3 size={18} /></span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(Object.keys(dimensionLabels) as AifSalesCommandDimensionKey[]).map((dimension) => (
            <button
              key={dimension}
              type="button"
              onClick={() => onDimensionChange(dimension)}
              className={`h-8 rounded-lg border px-2.5 text-[10px] transition ${
                activeDimension === dimension
                  ? "border-[#9be9e5]/44 bg-[#2a8d8b] text-white"
                  : "border-white/10 bg-white/[0.03] text-white/48 hover:border-white/18 hover:text-white"
              }`}
            >
              {dimensionLabels[dimension]}
            </button>
          ))}

          {selectedValue ? (
            <button
              type="button"
              onClick={onClearSelected}
              className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#8ce7e2]/28 bg-[#2a8d8b]/14 px-2.5 text-[10px] text-[#d7fffd] transition hover:bg-[#2a8d8b]/26"
              title="Aktív szűrő törlése"
            >
              <span className="max-w-[220px] truncate">
                Szűrő: {activeDimension === "payment" ? paymentLabel(selectedValue) : activeDimension === "store" ? friendlyLocationLabel(selectedValue) : selectedValue}
              </span>
              <X size={11} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-2 p-4 md:grid-cols-2">
        {items.slice(0, 16).map((item) => {
          const currentValue = metricValue(item.current, metric);
          const comparisonValue = metricValue(item.comparison, metric);
          const displayName = dimensionItemLabel(activeDimension, item);
          const filterValue =
            activeDimension === "store"
              ? String(item.meta || item.key || item.rawName || item.name)
              : activeDimension === "product"
                ? String(item.meta || item.rawName || item.name)
                : String(item.rawName || item.key || item.name);
          const selected = Boolean(selectedNormalized) && normalizedFilterValue(filterValue) === selectedNormalized;
          const metaText = activeDimension === "store" || activeDimension === "payment"
            ? `${integer(item.current.itemsSold)} db • ${integer(item.current.transactions)} tranzakció`
            : item.meta || `${integer(item.current.itemsSold)} db • ${integer(item.current.transactions)} tranzakció`;

          return (
            <button
              key={`${activeDimension}:${item.key}`}
              type="button"
              onClick={() => selected ? onClearSelected() : onDrill(activeDimension, item)}
              className={`group rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 active:translate-y-0 ${
                selected
                  ? "border-[#9be9e5]/52 bg-[#2a8d8b]/18 ring-1 ring-[#7bd7d4]/18"
                  : "border-white/8 bg-white/[0.025] hover:border-[#7bd7d4]/28 hover:bg-white/[0.05]"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-xs text-white/84" title={displayName}>{item.rank}. {displayName}</span>
                    {selected ? <span className="inline-flex h-5 items-center gap-1 rounded-full border border-[#8ce7e2]/32 bg-[#2a8d8b]/22 px-1.5 text-[8px] text-[#d7fffd]">aktív <X size={9} /></span> : null}
                  </span>
                  <span className="mt-1 block truncate text-[9px] text-white/34">{metaText}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-xs text-white">{chartMetricConfig[metric].format(currentValue)}</span>
                  {comparisonAvailable ? <span className="mt-1 inline-flex"><DeltaPill value={item.deltaPercent?.[metric]} inverse={metric === "discountTotal" || metric === "unpaidTotal"} /></span> : null}
                </span>
              </div>
              <div className="mt-2.5 space-y-1">
                <div className="h-2 overflow-hidden rounded-full bg-[#101a28]"><div className="h-full rounded-full bg-gradient-to-r from-[#2a8d8b] to-[#64ddd7]" style={{ width: `${Math.max(currentValue === 0 ? 0 : 3, Math.abs(currentValue) / max * 100)}%` }} /></div>
                {comparisonAvailable ? <div className="h-1 overflow-hidden rounded-full bg-[#2b3749]"><div className="h-full rounded-full bg-[#9aa7b7]/70" style={{ width: `${Math.max(comparisonValue === 0 ? 0 : 2, Math.abs(comparisonValue) / max * 100)}%` }} /></div> : null}
              </div>
            </button>
          );
        })}
        {!items.length ? <div className="col-span-full rounded-2xl border border-dashed border-white/10 px-4 py-12 text-center text-xs text-white/38">Ebben a bontásban nincs megjeleníthető adat.</div> : null}
      </div>

      {activeDimension === "gender" && selectedValue ? (
        <div className="border-t border-white/8 bg-[#2f3a4c]/34 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[9px] uppercase tracking-[0.14em] text-[#bff8f5]/44">Szűrt termékek</p>
              <h3 className="mt-1 text-sm text-white">Csak a(z) {selectedValue} termékek</h3>
            </div>
            <span className="inline-flex h-7 items-center rounded-full border border-[#8ce7e2]/28 bg-[#2a8d8b]/14 px-2.5 text-[9px] text-[#d7fffd]">
              {filteredProducts.length} termékcsoport
            </span>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            {filteredProducts.map((item) => {
              const currentValue = metricValue(item.current, metric);
              const comparisonValue = metricValue(item.comparison, metric);
              const displayName = dimensionItemLabel("product", item);
              const metaText = item.meta || `${integer(item.current.itemsSold)} db • ${integer(item.current.transactions)} tranzakció`;

              return (
                <button
                  key={`gender-product:${item.key}`}
                  type="button"
                  onClick={() => onDrill("product", item)}
                  className="group rounded-2xl border border-white/8 bg-white/[0.025] p-3 text-left transition hover:-translate-y-0.5 hover:border-[#7bd7d4]/28 hover:bg-white/[0.05] active:translate-y-0"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="truncate text-xs text-white/84" title={displayName}>{item.rank}. {displayName}</span>
                      <span className="mt-1 block truncate text-[9px] text-white/34">{metaText}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-xs text-white">{chartMetricConfig[metric].format(currentValue)}</span>
                      {comparisonAvailable ? <span className="mt-1 inline-flex"><DeltaPill value={item.deltaPercent?.[metric]} inverse={metric === "discountTotal" || metric === "unpaidTotal"} /></span> : null}
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-1">
                    <div className="h-2 overflow-hidden rounded-full bg-[#101a28]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2a8d8b] to-[#64ddd7]"
                        style={{ width: `${Math.max(currentValue === 0 ? 0 : 3, Math.abs(currentValue) / filteredProductMax * 100)}%` }}
                      />
                    </div>
                    {comparisonAvailable ? (
                      <div className="h-1 overflow-hidden rounded-full bg-[#2b3749]">
                        <div
                          className="h-full rounded-full bg-[#9aa7b7]/70"
                          style={{ width: `${Math.max(comparisonValue === 0 ? 0 : 2, Math.abs(comparisonValue) / filteredProductMax * 100)}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                </button>
              );
            })}

            {!filteredProducts.length ? (
              <div className="col-span-full rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-xs text-white/38">
                Ehhez a nemhez nincs megjeleníthető termék a kiválasztott időszakban.
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Heatmap({
  heatmap,
  metric,
  onCellClick,
  comparisonAvailable,
}: {
  heatmap: AifSalesCommandOverviewResponse["heatmap"];
  metric: "revenue" | "itemsSold" | "transactions" | "grossProfit";
  onCellClick: (actor: string, month: AifSalesCommandOverviewResponse["heatmap"]["months"][number]) => void;
  comparisonAvailable: boolean;
}) {
  const values = heatmap.rows.flatMap((row) => row.values.map((value) => Math.abs(metricValue(value.current, metric))));
  const max = Math.max(1, ...values);
  const label = chartMetricConfig[metric].label;
  return (
    <section className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/8 p-4">
        <div>
          <p className="text-[9px] uppercase tracking-[0.16em] text-[#bff8f5]/44">Havi eladói teljesítmény</p>
          <h2 className="mt-1 text-lg text-white">Eladók havi összehasonlítása</h2>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-white/38">
          <span>Alacsonyabb</span><span className="h-2.5 w-20 rounded-full bg-gradient-to-r from-[#172334] via-[#235d61] to-[#5ce0d9]" /><span>Magasabb</span>
        </div>
      </div>
      <div className="p-4">
        <div className="w-full">
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `minmax(135px,1.25fr) repeat(${Math.max(1, heatmap.months.length)}, minmax(0,1fr))` }}>
            <div className="px-2 py-2 text-[9px] uppercase tracking-[0.12em] text-white/34">Eladó</div>
            {heatmap.months.map((month) => <div key={month.index} className="truncate px-1 py-2 text-center text-[8px] text-white/44" title={month.label}>{month.label}</div>)}
            {heatmap.rows.slice(0, 20).map((row) => (
              <div key={row.actor} className="contents">
                <div className="flex items-center gap-2 rounded-xl border border-white/7 bg-white/[0.025] px-3 py-2.5 text-xs text-white/76"><UserRound size={13} className="text-[#8ee6e2]" /><span className="truncate">{row.actor}</span></div>
                {heatmap.months.map((month, index) => {
                  const value = row.values[index];
                  const currentValue = metricValue(value?.current, metric);
                  const ratio = Math.min(1, Math.abs(currentValue) / max);
                  const negative = currentValue < 0;
                  const background = negative
                    ? `rgba(225, 65, 92, ${0.12 + ratio * 0.65})`
                    : `rgba(42, 141, 139, ${0.08 + ratio * 0.78})`;
                  return (
                    <FloatingHint
                      key={`${row.actor}:${month.index}`}
                      content={
                        <div>
                          <p className="font-medium text-white">{row.actor} • {month.label}</p>
                          <p className="mt-1 text-[#aef4f0]">{label}: {chartMetricConfig[metric].format(currentValue)}</p>
                          {comparisonAvailable ? <p style={{ color: "rgba(255,255,255,0.72)" }}>Előző év: {chartMetricConfig[metric].format(metricValue(value?.comparison, metric))}</p> : <p style={{ color: "rgba(255,255,255,0.62)" }}>Előző év: nincs adat</p>}
                          <p className="mt-1" style={{ color: "rgba(255,255,255,0.58)" }}>{month.currentStart ? `${huDate(month.currentStart)} – ${huDate(month.currentEnd)}` : "Nincs vizsgált hónap"}</p>
                        </div>
                      }
                    >
                      <button
                        type="button"
                        onClick={() => onCellClick(row.actor, month)}
                        className="flex min-h-11 w-full items-center justify-center rounded-xl border border-white/7 px-2 text-[10px] text-white transition hover:border-[#bff8f5]/38 hover:brightness-125"
                        style={{ background }}
                      >
                        <span className="truncate">{currentValue === 0 ? "–" : chartMetricConfig[metric].format(currentValue)}</span>
                      </button>
                    </FloatingHint>
                  );
                })}
              </div>
            ))}
          </div>
          {!heatmap.rows.length ? <div className="rounded-2xl border border-dashed border-white/10 px-4 py-12 text-center text-xs text-white/38">Nincs hőtérképre tehető alkalmazotti adat.</div> : null}
        </div>
      </div>
    </section>
  );
}

function CoverageStrip({ data }: { data: AifSalesCommandOverviewResponse }) {
  const comparisonAvailable = numberValue(data.comparisonSummary?.liveRows) + numberValue(data.comparisonSummary?.historyRows) > 0;
  const items = [
    {
      label: "Vételár-lefedettség",
      current: data.coverage.current.cost,
      comparison: data.coverage.comparison.cost,
      hint: "A nyereség csak azoknál a soroknál teljesen biztos, ahol van eladáskori vagy jelenlegi vételár.",
    },
    {
      label: "Nettó-lefedettség",
      current: data.coverage.current.net,
      comparison: data.coverage.comparison.net,
      hint: "A történeti sorok nettó értékéhez nettó forgalom vagy TVA-kulcs szükséges.",
    },
    {
      label: "Történeti részletezettség",
      current: data.coverage.current.historyDetail,
      comparison: data.coverage.comparison.historyDetail,
      hint: "A márka-, méret- és termékbontás csak a részletesen rögzített történeti forgalomra értelmezhető.",
    },
  ];
  return (
    <section className={`${panel} p-3.5`}>
      <div className="grid gap-3 lg:grid-cols-[180px_repeat(3,1fr)] lg:items-center">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#7bd7d4]/20 bg-[#2a8d8b]/10 text-[#cffffd]"><ShieldCheck size={17} /></span>
          <div><p className="text-[9px] uppercase tracking-[0.13em] text-white/38">Adatbiztonság</p><p className="mt-1 text-xs text-white/70">Mit tudunk biztosan?</p></div>
        </div>
        {items.map((item) => (
          <FloatingHint key={item.label} content={item.hint}>
            <div className="w-full rounded-xl border border-white/7 bg-white/[0.025] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[9px]"><span className="truncate text-white/48">{item.label}</span><span className="text-white/76">{percentage(item.current, 0)}</span></div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#101a28]"><div className={`h-full rounded-full ${item.current >= 99 ? "bg-[#54d7ce]" : item.current >= 75 ? "bg-amber-400" : "bg-rose-500"}`} style={{ width: `${Math.max(0, Math.min(100, item.current))}%` }} /></div>
              <p className="mt-1.5 text-[8px] text-white/28">{comparisonAvailable ? `Előző év: ${percentage(item.comparison, 0)}` : "Előző év: nincs adat"}</p>
            </div>
          </FloatingHint>
        ))}
      </div>
    </section>
  );
}

function DetailDrawer({ item, onClose }: { item: AifSalesCommandDetailItem | null; onClose: () => void }) {
  closeOnEscape(Boolean(item), onClose);
  useEffect(() => {
    if (!item) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [item]);
  if (!item) return null;
  const rows = [
    ["Forrás", sourceLabel(item.source)],
    ["Dátum", huDate(item.date)],
    ["Üzlet", friendlyLocationLabel(item.locationCode, item.locationName)],
    ["Eladó", item.actor || "–"],
    ["Bizonylat", item.documentNumber || "Havi összesítő"],
    ["Márka", item.brandName || "–"],
    ["Főkategória", item.categoryName || "–"],
    ["Alkategória", item.subcategoryName || "–"],
    ["Termék", item.productTitle || "Összesített adat"],
    ["Termékkód", item.productCode || "–"],
    ["Szín", item.colorName || "–"],
    ["Méret", item.size || "–"],
    ["Fizetési mód", paymentLabel(item.paymentMethod)],
  ];
  return createPortal(
    <div className="fixed inset-0 z-[1100] bg-slate-950/72 backdrop-blur-sm" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-[560px] flex-col border-l border-[#7bd7d4]/24 bg-[#172334] text-white shadow-[-24px_0_80px_rgba(0,0,0,0.55)]">
        <header className="flex items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#1c2d42] to-[#20505a] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[9px] uppercase tracking-[0.15em] text-white/60">Részletes adatkártya</p>
            <h3 className="mt-1 truncate text-xl text-white">{item.productTitle || item.documentNumber || "Történeti összesítő"}</h3>
            <p className="mt-1 text-xs text-white/60">{huDate(item.date)} • {item.actor}</p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/14 bg-white/[0.05] text-white hover:bg-white/[0.1]"><X size={18} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2">
            {[
              ["Forgalom", money(item.revenue), "text-white"],
              ["Nettó", money(item.netRevenue), "text-[#bff8f5]"],
              ["Profit", money(item.grossProfit), item.grossProfit >= 0 ? "text-emerald-100" : "text-rose-100"],
              ["Profit %", item.costCovered && Math.abs(numberValue(item.estimatedCost)) > 0.000001 ? percentage(numberValue(item.grossProfit) / Math.abs(numberValue(item.estimatedCost)) * 100) : "–", "text-[#bff8f5]"],
              ["Darab", `${integer(item.quantity)} db`, "text-white"],
              ["Kedvezmény", money(item.discountTotal), "text-amber-50"],
              ["TVA", money(numberValue(item.revenue) - numberValue(item.netRevenue)), "text-[#bff8f5]"],
              ["Kintlévőség", money(item.unpaidTotal), "text-rose-50"],
            ].map(([label, value, tone]) => (
              <div key={String(label)} className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/60">{label}</p><p className={`mt-1.5 text-sm ${tone}`}>{value}</p></div>
            ))}
          </div>
          <div className="mt-4 overflow-hidden rounded-2xl border border-white/8">
            {rows.map(([label, value]) => <div key={label} className="grid grid-cols-[130px_1fr] gap-3 border-t border-white/7 px-4 py-3 first:border-t-0"><span className="text-[10px] uppercase tracking-[0.08em] text-white/60">{label}</span><span className="text-sm text-white">{value}</span></div>)}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className={`rounded-xl border px-3 py-3 ${item.costCovered ? "border-emerald-200/18 bg-emerald-400/8" : "border-amber-200/18 bg-amber-400/8"}`}><p className="text-[9px] uppercase tracking-[0.1em] text-white/60">Vételár</p><p className="mt-1 text-xs text-white/80">{item.costCovered ? `${money(item.estimatedCost)} • lefedett` : "Nincs biztos vételár-adat"}</p></div>
            <div className={`rounded-xl border px-3 py-3 ${item.netCovered ? "border-emerald-200/18 bg-emerald-400/8" : "border-amber-200/18 bg-amber-400/8"}`}><p className="text-[9px] uppercase tracking-[0.1em] text-white/60">Nettó érték</p><p className="mt-1 text-xs text-white/80">{item.netCovered ? "TVA-kezelés lefedett" : "A történeti TVA-adat hiányos"}</p></div>
          </div>
          {item.note ? <div className="mt-4 rounded-2xl border border-white/8 bg-white/[0.025] px-4 py-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/60">Megjegyzés</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/90">{item.note}</p></div> : null}
        </div>
      </aside>
    </div>,
    document.body,
  );
}

function ProductThumb({ src, alt }: { src?: string | null; alt: string }) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    setFailed(false);
    setOpen(false);
  }, [src]);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const previewWidth = 290;
    const previewHeight = 330;
    const gap = 12;
    const left = window.innerWidth - rect.right >= previewWidth + gap
      ? rect.right + gap
      : Math.max(gap, rect.left - previewWidth - gap);
    const top = Math.max(gap, Math.min(rect.top - 14, window.innerHeight - previewHeight - gap));
    setPosition({ left, top });
  }, []);

  useEffect(() => {
    if (!open) return;
    const reposition = () => updatePosition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  if (!src || failed) {
    return (
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#2b3749] text-white/28">
        <PackageSearch size={17} />
      </div>
    );
  }

  return (
    <>
      <div
        ref={triggerRef}
        className="flex h-12 w-12 shrink-0 cursor-zoom-in items-center justify-center overflow-hidden rounded-xl border border-white/14 bg-white shadow-sm"
        onMouseEnter={() => { updatePosition(); setOpen(true); }}
        onMouseLeave={() => setOpen(false)}
      >
        <img src={src} alt={alt} className="h-full w-full object-contain" loading="lazy" onError={() => setFailed(true)} />
      </div>
      {open && position ? createPortal(
        <div
          className="pointer-events-none fixed z-[1250] overflow-hidden rounded-2xl border border-[#7bd7d4]/36 bg-[#253449] p-2.5 shadow-[0_26px_70px_rgba(2,6,23,0.68)]"
          style={{ left: position.left, top: position.top, width: 290 }}
        >
          <div className="grid h-[270px] place-items-center overflow-hidden rounded-xl bg-white">
            <img src={src} alt={alt} className="max-h-full max-w-full object-contain" />
          </div>
          <p className="mt-2 truncate px-1 text-[11px] text-white/76">{alt}</p>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function DetailsTable({
  rows,
  onOpen,
}: {
  rows: AifSalesCommandDetailItem[];
  onOpen: (item: AifSalesCommandDetailItem) => void;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [rowNumberDescending, setRowNumberDescending] = useState(true);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const visible = rows.slice(startIndex, startIndex + pageSize);

  useEffect(() => {
    setPage(1);
  }, [rows, pageSize]);

  function goToPage(nextPage: number) {
    const normalized = Math.max(1, Math.min(totalPages, nextPage));
    setPage(normalized);
    window.requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
    });
  }

  return (
    <section ref={sectionRef} className={`${panel} scroll-mt-3 overflow-hidden`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/8 p-4">
        <div>
          <p className="text-[9px] uppercase tracking-[0.16em] text-[#bff8f5]/44">Részletes eladási adatok</p>
          <h2 className="mt-1 text-lg text-white">Eladási tételek</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] text-white/44">{rows.length} sor</span>
          <button
            type="button"
            onClick={() => setRowNumberDescending((current) => !current)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#8fe9e5]/45 bg-[#2a8d8b] text-white shadow-[0_4px_12px_rgba(42,141,139,0.22)] transition hover:bg-[#319c99]"
            title={rowNumberDescending ? `Kattintás: 1 → ${rows.length} számozás` : `Kattintás: ${rows.length} → 1 számozás`}
            aria-label="Eladási tételek számozási irányának megfordítása"
          >
            {rowNumberDescending ? <ChevronDown size={14} strokeWidth={2.4} /> : <ChevronUp size={14} strokeWidth={2.4} />}
          </button>
        </div>
      </div>

      <div className="divide-y divide-white/8">
        {visible.map((item, index) => {
          const imageUrl = String((item as any).imageUrl || "").trim() || null;
          const absoluteIndex = startIndex + index;
          const rowNumber = rowNumberDescending ? rows.length - absoluteIndex : absoluteIndex + 1;
          return (
            <article
              key={`${item.source}:${item.id}`}
              className="grid gap-3 px-4 py-3 transition hover:bg-white/[0.035] md:grid-cols-[46px_minmax(0,2.15fr)_minmax(130px,0.8fr)_78px_minmax(105px,0.7fr)_minmax(105px,0.7fr)_38px] md:items-center"
            >
              <div className="flex items-center md:justify-center">
                <span className="inline-flex min-w-[34px] items-center justify-center rounded-full border border-white/10 bg-black/12 px-2 py-1 text-[11px] leading-none text-white/70">
                  {rowNumber}
                </span>
              </div>

              <div className="flex min-w-0 items-start gap-3">
                <ProductThumb src={imageUrl} alt={item.productTitle || item.productCode || "Termék"} />
                <div className="min-w-0">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className={`inline-flex shrink-0 rounded-full border px-2 py-1 text-[8px] ${sourceBadge(item.source)}`}>{sourceLabel(item.source)}</span>
                    <span className="text-[9px] text-white/40">{huDate(item.date)}{item.documentNumber ? ` • ${item.documentNumber}` : ""}</span>
                  </div>
                  <p className="mt-1.5 truncate text-sm text-white/92" title={item.productTitle || "Összesített adat"}>{item.productTitle || "Összesített havi adat"}</p>
                  <p className="mt-1 truncate text-[10px] text-white/48" title={[item.brandName, item.subcategoryName, item.colorName, item.size].filter(Boolean).join(" • ")}>
                    {[item.brandName, item.subcategoryName, item.colorName, item.size].filter(Boolean).join(" • ") || item.granularity}
                  </p>
                  {item.productCode ? <p className="mt-1 truncate text-[10px] text-[#9be9e5]/65">Kód: {item.productCode}</p> : null}
                </div>
              </div>

              <div className="min-w-0 md:border-l md:border-white/8 md:pl-3">
                <p className="truncate text-xs text-white/80">{item.actor}</p>
                <p className="mt-1 truncate text-[10px] text-white/38">{friendlyLocationLabel(item.locationCode, item.locationName)}</p>
              </div>

              <div className="flex items-center justify-between gap-2 md:block md:text-center">
                <span className="text-[9px] uppercase tracking-[0.08em] text-white/34 md:hidden">Darab</span>
                <span className="inline-flex min-w-10 justify-center rounded-lg border border-[#7bd7d4]/18 bg-[#2a8d8b]/10 px-2 py-1.5 text-xs text-[#d5fffd]">{integer(item.quantity)}</span>
              </div>

              <div className="flex items-end justify-between gap-2 md:block md:text-right">
                <span className="text-[9px] uppercase tracking-[0.08em] text-white/34 md:hidden">Forgalom</span>
                <div>
                  <p className="whitespace-nowrap text-xs text-white">{money(item.revenue)}</p>
                  {numberValue(item.discountTotal) > 0 ? <p className="mt-1 whitespace-nowrap text-[9px] text-white/40">Kedv.: {money(item.discountTotal)}</p> : null}
                </div>
              </div>

              <div className="flex items-end justify-between gap-2 md:block md:text-right">
                <span className="text-[9px] uppercase tracking-[0.08em] text-white/34 md:hidden">Nyereség</span>
                <div>
                  <p className={`whitespace-nowrap text-xs ${item.grossProfit >= 0 ? "text-emerald-100" : "text-rose-100"}`}>{money(item.grossProfit)}</p>
                  <p className="mt-1 whitespace-nowrap text-[9px] text-white/36">Nettó: {money(item.netRevenue)}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpen(item)}
                className="inline-flex h-9 w-9 items-center justify-center justify-self-end rounded-lg border border-white/10 bg-white/[0.035] text-white/52 transition hover:border-[#7bd7d4]/28 hover:bg-[#2a8d8b]/16 hover:text-white"
                title="Részletek"
              >
                <ChevronRight size={15} />
              </button>
            </article>
          );
        })}

        {!rows.length ? (
          <div className="px-4 py-14 text-center">
            <PackageSearch className="mx-auto text-[#7bd7d4]/62" size={28} />
            <p className="mt-2 text-sm text-white/66">Nincs részletes adat a kiválasztott feltételekkel.</p>
          </div>
        ) : null}
      </div>

      {rows.length ? (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#303b4d] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-white/46">
            <span>Oldalanként</span>
            <div className="w-[128px]">
              <SelectControl
                value={String(pageSize)}
                onChange={(value) => setPageSize(Math.max(1, Number(value) || 20))}
                options={[20, 50, 100].map((value) => ({ value: String(value), label: `${value} termék` }))}
                placeholder="20 termék"
              />
            </div>
            <span>{startIndex + 1}–{Math.min(startIndex + pageSize, rows.length)} / {rows.length}</span>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" className={neutralButton} disabled={safePage <= 1} onClick={() => goToPage(safePage - 1)}><ChevronLeft size={15} />Előző</button>
            <span className="min-w-[86px] text-center text-[10px] text-white/58">{safePage} / {totalPages}. oldal</span>
            <button type="button" className={neutralButton} disabled={safePage >= totalPages} onClick={() => goToPage(safePage + 1)}>Következő<ChevronRight size={15} /></button>
          </div>
        </footer>
      ) : null}
    </section>
  );
}

function FieldLabel({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="grid min-w-0 gap-1.5 text-[9px] uppercase tracking-[0.1em] text-white/42"><span className="flex items-center gap-1.5">{label}{hint ? <FloatingHint content={hint}><Info size={11} className="cursor-help text-white/36" /></FloatingHint> : null}</span>{children}</label>;
}

function HistoryModal({
  open,
  onClose,
  data,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  data: AifSalesCommandOverviewResponse | null;
  onChanged: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const today = localIsoDate();
  const defaultMonth = today.slice(0, 7);
  const defaultLocation = data?.filterOptions.locations.find((location) => location.code === "main_warehouse")?.code
    || data?.filterOptions.locations[0]?.code
    || "main_warehouse";
  const [manualRows, setManualRows] = useState<AifSalesHistoryInputRow[]>([]);
  const [manualDraft, setManualDraft] = useState<ManualHistoryDraft>({
    month: defaultMonth,
    location: defaultLocation,
    actor: "",
    revenue: "",
    quantity: "",
    transactions: "",
    estimatedCost: "",
    discountTotal: "",
    unpaidTotal: "",
    note: "",
  });

  useEffect(() => {
    if (!open) return;
    setError("");
    setSuccess("");
  }, [open]);

  useEffect(() => {
    if (!data) return;
    const location = data.filterOptions.locations.find((item) => item.code === "main_warehouse")?.code
      || data.filterOptions.locations[0]?.code
      || defaultLocation;
    setManualDraft((current) => ({ ...current, location: current.location || location }));
  }, [data, defaultLocation]);

  closeOnEscape(open, onClose);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  const locationOptions = useMemo<SelectOption[]>(() => {
    const fromServer = (data?.filterOptions.locations || [])
      .filter((location) => SALES_STORE_CODES.has(String(location.code || "")))
      .map((location) => ({
        value: location.code,
        label: friendlyLocationLabel(location.code, location.name),
      }));
    if (fromServer.length) return fromServer;
    return [
      { value: "main_warehouse", label: "Csíkszereda" },
      { value: "magazin_targu_secuiesc", label: "Kézdivásárhely" },
    ];
  }, [data?.filterOptions.locations]);

  const historyEmployeeOptions = useMemo<SelectOption[]>(() => {
    const byLocation = ((data?.filterOptions as any)?.employeesByLocation || {}) as Record<string, string[]>;
    const locationEmployees = Array.isArray(byLocation[manualDraft.location]) ? byLocation[manualDraft.location] : [];
    const allEmployees = Array.isArray(data?.filterOptions.employees) ? data!.filterOptions.employees : [];
    const values = Array.from(new Set<string>((locationEmployees.length ? locationEmployees : allEmployees).map((value) => String(value || "").trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, "hu"));
    return values.map((value) => ({ value, label: value }));
  }, [data, manualDraft.location]);

  function addManualRow() {
    setError("");
    setSuccess("");
    const revenue = nullableNumber(manualDraft.revenue);
    if (!manualDraft.month || !manualDraft.location || !manualDraft.actor.trim() || revenue === null) {
      setError("A hónap, üzlet, eladó és forgalom kötelező.");
      return;
    }
    const row: AifSalesHistoryInputRow = {
      rowNo: manualRows.length + 1,
      soldOn: `${manualDraft.month}-01`,
      location: manualDraft.location,
      actor: manualDraft.actor.trim(),
      sourceGranularity: "monthly",
      revenue,
      quantity: nullableNumber(manualDraft.quantity),
      transactions: nullableNumber(manualDraft.transactions),
      estimatedCost: nullableNumber(manualDraft.estimatedCost),
      discountTotal: nullableNumber(manualDraft.discountTotal),
      unpaidTotal: nullableNumber(manualDraft.unpaidTotal),
      tvaRate: data?.salesTva.rate ?? 21,
      priceIncludesTva: data?.salesTva.priceIncludesTva !== false,
      note: manualDraft.note.trim() || null,
    };
    setManualRows((current) => [...current, row]);
    setManualDraft((current) => ({
      ...current,
      revenue: "",
      quantity: "",
      transactions: "",
      estimatedCost: "",
      discountTotal: "",
      unpaidTotal: "",
      note: "",
    }));
  }

  async function saveManualRows() {
    if (!manualRows.length || saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const firstMonth = String(manualRows[0]?.soldOn || "").slice(0, 7);
      const lastMonth = String(manualRows[manualRows.length - 1]?.soldOn || "").slice(0, 7);
      await apiAifCreateSalesHistoryImport({
        sourceName: firstMonth === lastMonth
          ? `Kézi történeti adat ${firstMonth}`
          : `Kézi történeti adatok ${firstMonth} – ${lastMonth}`,
        sourceKind: "manual",
        rows: manualRows,
      });
      setSuccess(`${manualRows.length} havi sor elmentve. Az elemzések frissültek.`);
      setManualRows([]);
      await onChanged();
    } catch (saveError: any) {
      setError(saveError?.message || "A visszamenőleges adatok mentése nem sikerült.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] bg-slate-950/78 p-2 backdrop-blur-md sm:p-4"
      onMouseDown={(event) => { if (event.currentTarget === event.target && !saving) onClose(); }}
    >
      <section className="mx-auto flex h-full max-h-[94vh] w-full max-w-[1320px] flex-col overflow-hidden rounded-[28px] border border-[#8ce7e2]/26 bg-[#303a4c] text-white shadow-[0_38px_130px_rgba(0,0,0,0.70)]">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#25354a] via-[#2f3b4f] to-[#28565c] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#9be9e5]/32 bg-[#2a8d8b]/22 text-[#d7fffd]"><Database size={22} /></span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.16em] text-white/42">Belső kézi adatbevitel • készlet és pénztár módosítása nélkül</p>
              <h2 className="mt-1 truncate text-xl text-white sm:text-2xl">Visszamenőleges eladások</h2>
            </div>
          </div>
          <button type="button" disabled={saving} onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/14 bg-white/[0.05] text-white hover:bg-white/[0.1]"><X size={18} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {error ? <div className="mb-4 whitespace-pre-line rounded-2xl border border-rose-300/28 bg-rose-500/13 px-4 py-3 text-sm leading-6 text-rose-50"><AlertTriangle size={17} className="mr-2 inline" />{error}</div> : null}
          {success ? <div className="mb-4 rounded-2xl border border-emerald-200/24 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-50"><Check size={17} className="mr-2 inline" />{success}</div> : null}

          <div className="grid gap-4 xl:grid-cols-[0.9fr_1.35fr]">
            <section className={`${panel} p-4`}>
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-[9px] uppercase tracking-[0.14em] text-white/36">Egy hónap / egy eladó</p><h3 className="mt-1 text-base">Havi összesítő rögzítése</h3></div>
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#7bd7d4]/20 bg-[#2a8d8b]/10 text-[#cffffd]"><CalendarDays size={17} /></span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <FieldLabel label="Hónap"><HungarianMonthPicker value={manualDraft.month} onChange={(value) => setManualDraft({ ...manualDraft, month: value })} ariaLabel="Visszamenőleges eladás hónapja" /></FieldLabel>
                <FieldLabel label="Üzlet"><SelectControl value={manualDraft.location} onChange={(value) => setManualDraft({ ...manualDraft, location: value, actor: "" })} options={locationOptions} placeholder="Válassz üzletet" /></FieldLabel>
                <FieldLabel label="Eladó"><SelectControl value={manualDraft.actor} onChange={(value) => setManualDraft({ ...manualDraft, actor: value })} options={historyEmployeeOptions} placeholder="Válassz eladót" /></FieldLabel>
                <FieldLabel label="Forgalom"><input inputMode="decimal" className={control} value={manualDraft.revenue} onChange={(event) => setManualDraft({ ...manualDraft, revenue: event.target.value })} placeholder="0,00" /></FieldLabel>
                <FieldLabel label="Darab"><input inputMode="decimal" className={control} value={manualDraft.quantity} onChange={(event) => setManualDraft({ ...manualDraft, quantity: event.target.value })} placeholder="0" /></FieldLabel>
                <FieldLabel label="Tranzakció"><input inputMode="decimal" className={control} value={manualDraft.transactions} onChange={(event) => setManualDraft({ ...manualDraft, transactions: event.target.value })} placeholder="0" /></FieldLabel>
                <FieldLabel label="Beszerzési érték" hint="Ebből számolható a történeti nyereség."><input inputMode="decimal" className={control} value={manualDraft.estimatedCost} onChange={(event) => setManualDraft({ ...manualDraft, estimatedCost: event.target.value })} placeholder="0,00" /></FieldLabel>
                <FieldLabel label="Kedvezmény"><input inputMode="decimal" className={control} value={manualDraft.discountTotal} onChange={(event) => setManualDraft({ ...manualDraft, discountTotal: event.target.value })} placeholder="0,00" /></FieldLabel>
                <FieldLabel label="Kintlévőség"><input inputMode="decimal" className={control} value={manualDraft.unpaidTotal} onChange={(event) => setManualDraft({ ...manualDraft, unpaidTotal: event.target.value })} placeholder="0,00" /></FieldLabel>
                <FieldLabel label="Megjegyzés"><input className={control} value={manualDraft.note} onChange={(event) => setManualDraft({ ...manualDraft, note: event.target.value })} placeholder="Opcionális" /></FieldLabel>
              </div>
              <button type="button" className={`${primaryButton} mt-4 w-full`} onClick={addManualRow}><Check size={15} />Hozzáadás</button>
            </section>

            <section className={`${panel} overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 p-4">
                <div><p className="text-[9px] uppercase tracking-[0.14em] text-white/36">Mentés előtt ellenőrizhető</p><h3 className="mt-1 text-base">Rögzítendő havi adatok</h3></div>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] text-white/44">{manualRows.length} sor</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-xs">
                  <thead className="bg-[#142033] text-[9px] uppercase tracking-[0.08em] text-white/34"><tr><th className="px-3 py-3 text-left">Hónap</th><th className="px-3 py-3 text-left">Üzlet</th><th className="px-3 py-3 text-left">Eladó</th><th className="px-3 py-3 text-right">Forgalom</th><th className="px-3 py-3 text-center">Darab</th><th className="px-3 py-3 text-center">Tranzakció</th><th className="px-3 py-3 text-right">Költség</th><th className="w-12"></th></tr></thead>
                  <tbody>{manualRows.map((row, index) => <tr key={`${row.soldOn}:${row.actor}:${index}`} className="border-t border-white/7"><td className="px-3 py-3">{String(row.soldOn).slice(0, 7)}</td><td className="px-3 py-3 text-white/62">{locationOptions.find((item) => item.value === String(row.location))?.label || String(row.location)}</td><td className="px-3 py-3">{String(row.actor)}</td><td className="px-3 py-3 text-right">{money(row.revenue)}</td><td className="px-3 py-3 text-center">{integer(row.quantity)}</td><td className="px-3 py-3 text-center">{integer(row.transactions)}</td><td className="px-3 py-3 text-right">{row.estimatedCost === null ? "–" : money(row.estimatedCost)}</td><td className="px-2 py-3"><button type="button" onClick={() => setManualRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-300/18 bg-rose-500/8 text-rose-100 hover:bg-rose-500/18"><Trash2 size={14} /></button></td></tr>)}</tbody>
                </table>
                {!manualRows.length ? <div className="px-4 py-16 text-center"><CalendarDays className="mx-auto text-[#7bd7d4]/55" size={28} /><p className="mt-3 text-sm text-white/55">A bal oldalon add hozzá a hónapokat.</p></div> : null}
              </div>
              <div className="flex justify-end border-t border-white/8 p-4"><button type="button" className={primaryButton} disabled={!manualRows.length || saving} onClick={() => void saveManualRows()}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Database size={15} />}Mentés az elemzésekhez</button></div>
            </section>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}


function FinancialNotesModal({
  open,
  loading,
  error,
  items,
  from,
  to,
  onClose,
  onReload,
}: {
  open: boolean;
  loading: boolean;
  error: string;
  items: FinancialNoteItem[];
  from: string;
  to: string;
  onClose: () => void;
  onReload: () => void;
}) {
  closeOnEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1180] flex items-center justify-center bg-[#0f172a]/88 p-3 backdrop-blur-md sm:p-5"
      onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}
    >
      <section className="flex max-h-[92vh] w-full max-w-[1120px] flex-col overflow-hidden rounded-[30px] border border-[#9be9e5]/42 bg-[#303a4c] text-white shadow-[0_44px_140px_rgba(0,0,0,0.72)]">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#203d4c] via-[#246263] to-[#2a8d8b] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/28 bg-white/10 text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)]">
              <ReceiptText size={23} />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.16em] text-white/55">Vezetői pénzügyi audit</p>
              <h3 className="mt-1 truncate text-xl text-white sm:text-2xl">Pénzügyi megjegyzések</h3>
              <p className="mt-1 text-[11px] text-white/58">{huDate(from)} – {huDate(to)} • a fejléc szűrését követi</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/18 bg-black/10 px-3 py-1.5 text-[10px] text-white/68">{items.length} megjegyzés</span>
            <button type="button" onClick={onReload} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-black/10 px-3 text-xs text-white transition hover:bg-white/10 disabled:opacity-45">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Frissítés
            </button>
            <button type="button" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-black/10 text-white transition hover:bg-white/10" aria-label="Pénzügyi megjegyzések bezárása">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {error ? (
            <div className="mb-4 rounded-2xl border border-rose-300/35 bg-rose-500/14 px-4 py-3 text-sm text-rose-50">{error}</div>
          ) : null}

          {loading && !items.length ? (
            <div className="flex min-h-[360px] items-center justify-center gap-3 text-white/55">
              <Loader2 size={21} className="animate-spin text-[#8ee6e2]" /> Pénzügyi megjegyzések betöltése…
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => (
                <article key={`${item.kind}:${item.id}`} className="overflow-hidden rounded-[22px] border border-[#9be9e5]/18 bg-[#344055] shadow-[0_12px_30px_rgba(15,23,42,0.16)]">
                  <div className="grid gap-3 p-4 md:grid-cols-[220px_minmax(0,1fr)_190px] md:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2 py-1 text-[9px] ${
                          item.kind === "day_close" || item.kind === "daily_note"
                            ? "border-[#8ce7e2]/32 bg-[#2a8d8b]/18 text-[#d7fffd]"
                            : "border-amber-200/24 bg-amber-400/10 text-amber-50"
                        }`}>
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-white">{huDate(item.date)}</p>
                      <p className="mt-1 text-[11px] text-white/48">{item.happenedAt ? dateTime(item.happenedAt) : ""}</p>
                    </div>

                    <div className="min-w-0 rounded-2xl border border-white/10 bg-[#293548] px-4 py-3.5">
                      <p className="text-[9px] uppercase tracking-[0.12em] text-[#bff8f5]/55">Megjegyzés</p>
                      <p className="mt-2 whitespace-pre-wrap break-words text-[14px] leading-6 text-white">{item.note}</p>
                      {item.meta ? <p className="mt-2 border-t border-white/8 pt-2 text-[10px] text-white/46">{item.meta}</p> : null}
                    </div>

                    <div className="min-w-0 md:text-right">
                      <p className="text-[10px] text-[#d7fffd]">{friendlyLocationLabel(item.locationCode, item.locationName)}</p>
                      <p className="mt-1 text-[12px] text-white/78">{item.actor || "–"}</p>
                      {item.amount != null ? <p className="mt-2 text-lg tabular-nums text-white">{money(item.amount)}</p> : null}
                      {item.reference ? <p className="mt-1 truncate text-[10px] text-white/40">Ref.: {item.reference}</p> : null}
                    </div>
                  </div>
                </article>
              ))}

              {!loading && !items.length && !error ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center rounded-[24px] border border-dashed border-white/12 text-center text-white/42">
                  <ReceiptText size={32} className="text-[#7bd7d4]/65" />
                  <p className="mt-3 text-sm text-white/64">A kiválasztott időszakban nincs pénzügyi megjegyzés.</p>
                  <p className="mt-1 text-xs text-white/36">Napzárás, pénzmozgások, műszakok, tartozásrendezések és a boltok önálló megjegyzései.</p>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}


export default function AllInSalesCommandCenter({ actor = "ADMIN" }: { actor?: string; role?: "admin" | "shop" }) {
  const categorySizeRules = useAifCategorySizeRules();
  const initial = useMemo<FiltersState>(() => ({
    ...presetFilters("month"),
    location: "all",
    employee: "",
    brand: "",
    category: "",
    subcategory: "",
    gender: "",
    size: "",
    color: "",
    payment: "",
    product: "",
    snCod: "",
    search: "",
    source: "all",
    bucket: "auto",
  }), []);
  const [draft, setDraft] = useState<FiltersState>(initial);
  const [applied, setApplied] = useState<FiltersState>(initial);
  const [activePreset, setActivePreset] = useState<QuickPreset | "custom">("month");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [overviewState, setOverviewState] = useState<{
    key: string; phase: "loading" | "ready" | "error"; data: AifSalesCommandOverviewResponse | null; error: string;
  }>({ key: "", phase: "loading", data: null, error: "" });
  const [optionData, setOptionData] = useState<AifSalesCommandOverviewResponse | null>(null);
  const [voucherState, setVoucherState] = useState<{
    key: string; loading: boolean; current: VoucherFinanceReport | null; comparison: VoucherFinanceReport | null; error: string;
  }>({ key: "", loading: false, current: null, comparison: null, error: "" });
  const requestId = useRef(0);
  const requestTail = useRef<Promise<void>>(Promise.resolve());
  const voucherAbortRef = useRef<AbortController | null>(null);
  const draftKey = overviewFilterKey(draft);
  const appliedKey = overviewFilterKey(applied);
  const scopeCurrent = draftKey === appliedKey && overviewState.key === draftKey;
  const data = scopeCurrent && overviewState.phase === "ready" ? overviewState.data : null;
  const loading = !scopeCurrent || overviewState.phase === "loading";
  const error = scopeCurrent && overviewState.phase === "error" ? overviewState.error : "";
  const voucherCurrent = Boolean(data) && voucherState.key === draftKey;
  const voucherReport = voucherCurrent ? voucherState.current : null;
  const voucherCompare = voucherCurrent ? voucherState.comparison : null;
  const voucherError = voucherCurrent ? voucherState.error : "";
  const voucherLoading = Boolean(data) && (!voucherCurrent || voucherState.loading);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [chartMetric, setChartMetric] = useState<ChartMetric>("revenue");
  const [dimension, setDimension] = useState<AifSalesCommandDimensionKey>("brand");
  const [heatmapMetric, setHeatmapMetric] = useState<"revenue" | "itemsSold" | "transactions" | "grossProfit">("revenue");
  const [detailTarget, setDetailTarget] = useState<AifSalesCommandDetailItem | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [financialNotesOpen, setFinancialNotesOpen] = useState(false);
  const [financialNotesLoading, setFinancialNotesLoading] = useState(false);
  const [financialNotesError, setFinancialNotesError] = useState("");
  const [financialNotesRaw, setFinancialNotes] = useState<FinancialNoteItem[]>([]);
  const [notesLoadedKey, setNotesLoadedKey] = useState("");
  const notesRequestId = useRef(0);
  const notesKey = JSON.stringify([applied.from, applied.to, applied.location, applied.employee]);
  const financialNotes = notesLoadedKey === notesKey && draftKey === appliedKey ? financialNotesRaw : [];
  const filterSectionRef = useRef<HTMLElement | null>(null);

  const load = useCallback((): Promise<void> => {
    const id = ++requestId.current;
    const key = overviewFilterKey(applied);
    const isCurrent = () => requestId.current === id;
    voucherAbortRef.current?.abort();
    setOverviewState({ key, phase: "loading", data: null, error: "" });
    setVoucherState({ key, loading: false, current: null, comparison: null, error: "" });
    setDetailTarget(null);

    const run = async () => {
      if (!isCurrent()) return;
      try {
        const response = await apiAifSalesCommandCenterOverview(applied);
        if (!isCurrent()) return;
        assertOverviewScope(response, applied);
        setOptionData(response); // Options only: never render these old metrics for a new scope.
        setVoucherState({ key, loading: true, current: null, comparison: null, error: "" });
        setOverviewState({ key, phase: "ready", data: response, error: "" });
      } catch (loadError: unknown) {
        if (isCurrent()) setOverviewState({ key, phase: "error", data: null,
          error: loadError instanceof Error ? loadError.message : "A vezetői eladási központ nem tölthető be." });
        return;
      }
      if (!isCurrent()) return;
      // Do not run three reporting endpoints in parallel on a shared sales database.
      // A voucher failure is not an overview failure; keep the valid sales report.
      const controller = new AbortController();
      voucherAbortRef.current = controller;
      const location = applied.location || "all";
      const employee = applied.employee || undefined;
      let current: VoucherFinanceReport | null = null;
      try {
        current = await loadVoucherFinanceReport({ from: applied.from, to: applied.to, location, employee }, controller.signal);
        if (!isCurrent()) return;
        setVoucherState({ key, loading: true, current, comparison: null, error: "" });
        const comparison = await loadVoucherFinanceReport({ from: applied.compareFrom, to: applied.compareTo, location, employee }, controller.signal);
        if (isCurrent()) setVoucherState({ key, loading: false, current, comparison, error: "" });
      } catch (caught: unknown) {
        if (isCurrent()) setVoucherState({ key, loading: false, current, comparison: null,
          error: `${current ? "Előző évi utalványjelentés" : "Utalványjelentés"}: ${caught instanceof Error ? caught.message : "nem elérhető"}` });
      } finally {
        if (voucherAbortRef.current === controller) voucherAbortRef.current = null;
      }
    };
    // One running overview per mounted page. Discard superseded queued jobs before they start.
    // The existing shared API helper has no supplied AbortSignal contract, so never pretend that its SQL has been cancelled.
    const task = requestTail.current.then(run, run);
    requestTail.current = task.catch(() => {});
    return task;
  }, [applied]);

  useEffect(() => {
    void load();
    return () => { ++requestId.current; voucherAbortRef.current?.abort(); };
  }, [load]);

  const loadFinancialNotes = useCallback(async () => {
    const id = ++notesRequestId.current;
    setFinancialNotesLoading(true);
    setFinancialNotesError("");
    setFinancialNotes([]);
    setNotesLoadedKey("");
    try {
      const response = await apiAifFinancialNotes({
        from: applied.from,
        to: applied.to,
        location: applied.location || "all",
        employee: applied.employee || undefined,
      });

      const next: FinancialNoteItem[] = (response.items || [])
        .map((item) => ({
          id: String(item.id || ""),
          kind: item.kind as FinancialNoteItem["kind"],
          title:
            item.kind === "day_close" ? "Napi kasszazárás"
              : item.kind === "daily_note" ? "Bolti megjegyzés"
              : item.kind === "shift_handover" ? "Műszakátadás"
                : item.kind === "shift_acceptance" ? "Műszakátvétel"
                  : item.kind === "customer_payment" ? "Tartozásrendezés"
                    : item.meta === "Bankbefizetés" ? "Bankbefizetés"
                      : "Készpénzátadás",
          note: String(item.note || "").trim(),
          date: String(item.date || "").slice(0, 10),
          happenedAt: item.happenedAt || null,
          locationCode: item.locationCode || null,
          locationName: item.locationName || null,
          actor: item.actor || null,
          amount: item.amount == null ? null : numberValue(item.amount),
          status: item.status || null,
          reference: item.reference || null,
          meta: item.meta || null,
        }))
        .filter((item) => item.id && item.note && item.date);

      if (notesRequestId.current === id) { setFinancialNotes(next); setNotesLoadedKey(notesKey); }
    } catch (caught: any) {
      if (notesRequestId.current === id) {
        setFinancialNotes([]);
        setFinancialNotesError(caught?.message || "A pénzügyi megjegyzések nem tölthetők be.");
      }
    } finally {
      if (notesRequestId.current === id) setFinancialNotesLoading(false);
    }
  }, [applied.employee, applied.from, applied.location, applied.to, notesKey]);

  useEffect(() => {
    setFinancialNotesOpen(false);
    setFinancialNotesError("");
    setFinancialNotesLoading(false);
    setFinancialNotes([]);
    setNotesLoadedKey("");
    return () => { ++notesRequestId.current; };
  }, [notesKey]);

  function openFinancialNotes() {
    setFinancialNotesOpen(true);
    void loadFinancialNotes();
  }

  // A szűrők azonnal élnek. Szöveges keresésnél csak egy rövid debounce van,
  // hogy gépelés közben ne lőjünk ki minden billentyűre külön lekérdezést.
  useEffect(() => {
    const delay = draft.search || draft.product || draft.snCod ? 280 : 120;
    const timer = window.setTimeout(() => setApplied(current => overviewFilterKey(current) === overviewFilterKey(draft) ? current : draft), delay);
    return () => window.clearTimeout(timer);
  }, [draft]);

  function applyPreset(preset: QuickPreset) {
    const next = automaticComparison({ ...draft, ...presetFilters(preset) });
    setPeriodMode(preset === "month" || preset === "lastMonth" ? "month" : "range");
    setDraft(next);
    setActivePreset(preset);
  }

  function switchPeriodMode(mode: PeriodMode) {
    setPeriodMode(mode);
    if (mode === "month") {
      const range = monthSelectionRange(draft.from.slice(0, 7));
      setDraft(automaticComparison({ ...draft, ...range }));
    }
    setActivePreset("custom");
  }

  function setSelectedMonth(value: string) {
    const range = monthSelectionRange(value);
    const next = automaticComparison({ ...draft, ...range });
    setDraft(next);
    setActivePreset(value === localIsoDate().slice(0, 7) ? "month" : "custom");
  }

  const scrollToFilterSection = useCallback(() => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = filterSectionRef.current;
        if (!target) return;
        const top = target.getBoundingClientRect().top + window.scrollY - 10;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      });
    });
  }, []);

  function applyPatch(patch: Partial<FiltersState>, bringFiltersIntoView = true) {
    let next = { ...draft, ...patch };
    // Kategóriaváltáskor egy korábbi ruhaméret ne szűrje ki a cipős adatokat.
    if (patch.category !== undefined && patch.category !== draft.category) {
      if (patch.subcategory === undefined) next.subcategory = "";
      if (patch.size === undefined) next.size = "";
    } else if (patch.subcategory !== undefined && patch.subcategory !== draft.subcategory && patch.size === undefined) {
      next.size = "";
    }
    if (patch.from !== undefined || patch.to !== undefined) next = automaticComparison(next);
    setDraft(next);
    setActivePreset("custom");
    if (bringFiltersIntoView) scrollToFilterSection();
  }

  function clearDrillFilters() {
    applyPatch({ employee: "", brand: "", category: "", subcategory: "", gender: "", size: "", color: "", payment: "", product: "", snCod: "", location: "all", search: "", source: "all" });
  }

  function drillDimension(active: AifSalesCommandDimensionKey, item: AifSalesCommandDimensionItem) {
    if (active === "brand") applyPatch({ brand: item.rawName || item.name });
    else if (active === "category") applyPatch({ category: item.rawName || item.name });
    else if (active === "subcategory") applyPatch({ subcategory: item.rawName || item.name });
    else if (active === "gender") applyPatch({ gender: item.rawName || item.name }, false);
    else if (active === "size") applyPatch({ size: item.rawName || item.name });
    else if (active === "color") applyPatch({ color: item.rawName || item.name });
    else if (active === "payment") applyPatch({ payment: item.rawName || item.key });
    else if (active === "store") applyPatch({ location: item.meta || item.key || item.rawName || item.name });
    else if (active === "product") applyPatch({ product: item.meta || item.rawName || item.name });
  }

  const activeChips = useMemo(() => {
    const values: Array<{ key: keyof FiltersState; label: string }> = [];
    if (draft.location !== "all") values.push({ key: "location", label: friendlyLocationLabel(draft.location, optionData?.filterOptions.locations.find((item) => item.code === draft.location || item.id === draft.location)?.name) });
    if (draft.employee) values.push({ key: "employee", label: draft.employee });
    if (draft.brand) values.push({ key: "brand", label: draft.brand });
    if (draft.category) values.push({ key: "category", label: draft.category });
    if (draft.subcategory) values.push({ key: "subcategory", label: draft.subcategory });
    if (draft.gender) values.push({ key: "gender", label: `Nem: ${draft.gender}` });
    if (draft.size) values.push({ key: "size", label: `Méret: ${draft.size}` });
    if (draft.color) values.push({ key: "color", label: draft.color });
    if (draft.payment) values.push({ key: "payment", label: paymentLabel(draft.payment) });
    if (draft.product) values.push({ key: "product", label: draft.product });
    if (draft.snCod) values.push({ key: "snCod", label: `S/N/COD: ${draft.snCod}` });
    if (draft.search) values.push({ key: "search", label: `Keresés: ${draft.search}` });
    if (draft.source !== "all") values.push({ key: "source", label: draft.source === "live" ? "Csak élő" : "Csak történeti" });
    return values;
  }, [draft, optionData?.filterOptions.locations]);

  const summary = data?.summary;
  const comparison = data?.comparisonSummary;
  const delta = data?.deltaPercent;
  const currentPeriodLabel = data ? `${huDate(data.scope.from)} – ${huDate(data.scope.to)}` : `${huDate(applied.from)} – ${huDate(applied.to)}`;
  const comparisonPeriodLabel = data ? `${huDate(data.scope.compareFrom)} – ${huDate(data.scope.compareTo)}` : `${huDate(applied.compareFrom)} – ${huDate(applied.compareTo)}`;
  const comparisonAvailable = numberValue(comparison?.liveRows) + numberValue(comparison?.historyRows) > 0;
  const targetProfitPercent = numberValue((data as any)?.pricingRule?.targetProfitPercent || 65);
  const salesTvaRate = numberValue(data?.salesTva?.rate || 21);
  const currentProfitPercent = numberValue((summary as any)?.profitPercent);
  const comparisonProfitPercent = numberValue((comparison as any)?.profitPercent);
  const currentTvaAmount = numberValue((summary as any)?.tvaAmount ?? (summary as any)?.tvaPayable);
  const comparisonTvaAmount = numberValue((comparison as any)?.tvaAmount ?? (comparison as any)?.tvaPayable);
  const profitPercentDelta = comparisonAvailable ? deltaValue(currentProfitPercent, comparisonProfitPercent) : null;
  const tvaDelta = comparisonAvailable ? deltaValue(currentTvaAmount, comparisonTvaAmount) : null;

  const locationOptions = useMemo<SelectOption[]>(() => [
    { value: "all", label: "Minden üzlet" },
    ...(optionData?.filterOptions.locations || [
      { id: "", code: "main_warehouse", name: "Csíkszereda" },
      { id: "", code: "magazin_targu_secuiesc", name: "Kézdivásárhely" },
    ])
      .filter((item) => SALES_STORE_CODES.has(String(item.code || "")))
      .map((item) => ({ value: item.code, label: friendlyLocationLabel(item.code, item.name) })),
  ], [optionData?.filterOptions.locations]);
  const employeeOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden eladó" }, ...(optionData?.filterOptions.employees || []).map((value) => ({ value, label: value }))], [optionData?.filterOptions.employees]);
  const brandOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden márka" }, ...(optionData?.filterOptions.brands || []).map((value) => ({ value, label: value }))], [optionData?.filterOptions.brands]);
  const categoryOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden főkategória" }, ...(optionData?.filterOptions.categories || []).map((value) => ({ value, label: value }))], [optionData?.filterOptions.categories]);
  const subcategoryOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden alkategória" }, ...(optionData?.filterOptions.subcategories || [])
    .filter((value) => aifCategoryIsChildOf(categorySizeRules, value, draft.category))
    .map((value) => ({ value, label: value }))], [optionData?.filterOptions.subcategories, draft.category, categorySizeRules]);
  const genderOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden nem" }, ...(optionData?.filterOptions.genders || []).map((value) => ({ value, label: value }))], [optionData?.filterOptions.genders]);
  const sizeOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden méret" }, ...aifNarrowAvailableSizeLabels(categorySizeRules, draft.category, draft.subcategory, optionData?.filterOptions.sizes || [])
    .map((value) => ({ value, label: value }))], [optionData?.filterOptions.sizes, draft.category, draft.subcategory, categorySizeRules]);
  const colorOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden szín" }, ...(optionData?.filterOptions.colors || []).map((value) => ({ value, label: value }))], [optionData?.filterOptions.colors]);
  const paymentOptions = useMemo<SelectOption[]>(() => [{ value: "", label: "Minden fizetési mód" }, ...Array.from(new Map((optionData?.dimensions.payment || []).map((item) => [item.rawName || item.key, { value: item.rawName || item.key, label: paymentLabel(item.rawName || item.key || item.name) }])).values())], [optionData?.dimensions.payment]);

  const selectedDimensionValue = useMemo(() => {
    if (dimension === "brand") return draft.brand;
    if (dimension === "category") return draft.category;
    if (dimension === "subcategory") return draft.subcategory;
    if (dimension === "gender") return draft.gender;
    if (dimension === "product") return draft.product;
    if (dimension === "size") return draft.size;
    if (dimension === "color") return draft.color;
    if (dimension === "payment") return draft.payment;
    if (dimension === "store") return draft.location === "all" ? "" : draft.location;
    return "";
  }, [dimension, draft]);

  function clearActiveDimensionFilter() {
    if (dimension === "brand") applyPatch({ brand: "" });
    else if (dimension === "category") applyPatch({ category: "" });
    else if (dimension === "subcategory") applyPatch({ subcategory: "" });
    else if (dimension === "gender") applyPatch({ gender: "" }, false);
    else if (dimension === "product") applyPatch({ product: "" });
    else if (dimension === "size") applyPatch({ size: "" });
    else if (dimension === "color") applyPatch({ color: "" });
    else if (dimension === "payment") applyPatch({ payment: "" });
    else if (dimension === "store") applyPatch({ location: "all" });
  }

  return (
    <main
      className="min-h-screen bg-[#4e5969] p-3 text-white sm:p-4 lg:p-6"
      style={{
        backgroundImage:
          "radial-gradient(circle at 14% 8%, rgba(42,141,139,0.18), transparent 24%), radial-gradient(circle at 88% 12%, rgba(104,221,216,0.08), transparent 22%), linear-gradient(135deg, #5c6878 0%, #535f70 42%, #46515f 100%)",
      }}
    >
      <div className="mx-auto max-w-[1760px] space-y-3.5">
        <header className="relative overflow-hidden rounded-[28px] border border-[#9be9e5]/20 bg-gradient-to-r from-[#263448] via-[#2f3b4f] to-[#294a51] px-4 py-4 shadow-[0_22px_62px_rgba(15,23,42,0.30)] sm:px-5">
          <span className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-[#bff8f5]/72 to-transparent" />
          <span className="pointer-events-none absolute -right-14 -top-20 h-48 w-48 rounded-full bg-[#7bd7d4]/[0.11] blur-3xl" />
          <div className="relative flex flex-wrap items-center gap-4">
            <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#8ce7e2]/38 bg-[#2a8d8b]/24 text-[#d8fffd] shadow-[0_0_36px_rgba(42,141,139,0.20)]"><Gauge size={28} /></span>
            <div className="min-w-[260px] border-l-4 border-[#2a8d8b] pl-3">
              <div className="flex flex-wrap items-center gap-2"><p className="text-[9px] uppercase tracking-[0.19em] text-[#cffffd]/60">AllInFashion • vezetői elemzés</p><span className="rounded-full border border-[#7bd7d4]/20 bg-[#2a8d8b]/10 px-2 py-0.5 text-[8px] uppercase tracking-[0.1em] text-[#cffffd]/64">Élő + történeti</span></div>
              <h1 className="mt-1 text-2xl tracking-tight sm:text-3xl">Vezetői eladási központ</h1>
              <p className="mt-1 text-xs text-white/42">Forgalom, eladók, termékek és időszakok összehasonlítása.</p>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <span className="hidden rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[10px] text-white/46 xl:inline-flex xl:items-center xl:gap-2"><Zap size={13} className="text-[#8ee6e2]" />{data?.generatedAt ? `Frissítve: ${dateTime(data.generatedAt)}` : loading ? "Betöltés…" : `Nincs hiteles frissítés · ${actor}`}</span>
              <button type="button" className={primaryButton} disabled={draftKey !== appliedKey} onClick={openFinancialNotes}>
                <ReceiptText size={15} />
                Pénzügyi megjegyzések
                {financialNotes.length ? <span className="inline-flex min-w-5 items-center justify-center rounded-full border border-white/20 bg-black/10 px-1.5 text-[9px]">{financialNotes.length}</span> : null}
              </button>
              <button type="button" className={primaryButton} disabled={!optionData} onClick={() => setHistoryOpen(true)}><Database size={15} />Eladási előzmények</button>
              <button type="button" className={neutralButton} onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? "animate-spin" : ""} />Frissítés</button>
              <button type="button" className={neutralButton} onClick={() => { window.location.hash = "#allin"; }}><Home size={15} />Kezdőlap</button>
            </div>
          </div>
        </header>

        <section ref={filterSectionRef} className={`${panel} scroll-mt-3 overflow-visible p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#7bd7d4]/20 bg-[#2a8d8b]/10 text-[#cffffd]"><Target size={17} /></span>
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/36">Időszak és szűrés</p>
                <h2 className="mt-0.5 text-base">Mit nézzünk?</h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <div className="flex rounded-lg border border-white/10 bg-[#2d394b]/70 p-0.5">
                <button type="button" onClick={() => switchPeriodMode("month")} className={`h-8 rounded-md px-3 text-[10px] transition ${periodMode === "month" ? "bg-[#2a8d8b] text-white" : "text-white/46 hover:text-white"}`}>Hónap</button>
                <button type="button" onClick={() => switchPeriodMode("range")} className={`h-8 rounded-md px-3 text-[10px] transition ${periodMode === "range" ? "bg-[#2a8d8b] text-white" : "text-white/46 hover:text-white"}`}>Egyedi időszak</button>
              </div>
              {[
                ["month", "Ez a hónap"],
                ["lastMonth", "Előző hónap"],
                ["fullYear", "Teljes év"],
                ["previousYear", "Előző év"],
              ].map(([key, label]) => (
                <button key={key} type="button" onClick={() => applyPreset(key as QuickPreset)} className={`h-8 rounded-lg border px-3 text-[10px] transition ${activePreset === key ? "border-[#9be9e5]/44 bg-[#2a8d8b] text-white" : "border-white/10 bg-white/[0.025] text-white/48 hover:border-white/18 hover:text-white"}`}>{label}</button>
              ))}
              <button
                type="button"
                onClick={() => setFiltersOpen((current) => !current)}
                className={`inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-[10px] transition ${filtersOpen ? "border-[#9be9e5]/44 bg-[#2a8d8b] text-white" : "border-white/12 bg-white/[0.035] text-white/60 hover:border-[#7bd7d4]/28 hover:text-white"}`}
                title="Részletes szűrők"
              >
                <Filter size={13} />
                Szűrők
                {activeChips.length ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-white/14 px-1 text-[9px] text-white">{activeChips.length}</span> : null}
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(380px,1.65fr)_minmax(210px,0.55fr)_minmax(210px,0.55fr)] lg:items-end">
            {periodMode === "month" ? (
              <div className="rounded-2xl border border-white/14 bg-[#354153]/55 p-3">
                <FieldLabel label="Hónap"><HungarianMonthPicker value={draft.from.slice(0, 7)} onChange={setSelectedMonth} ariaLabel="Vizsgált hónap" /></FieldLabel>
                <p className="mt-2 text-[10px] text-white/40">{monthDisplayLabel(draft.from.slice(0, 7))} ↔ {monthDisplayLabel(shiftYear(draft.from, -1).slice(0, 7))}</p>
              </div>
            ) : (
              <div className="grid gap-2 rounded-2xl border border-white/14 bg-[#354153]/55 p-3 sm:grid-cols-2"><DateControl label="Ettől" value={draft.from} onChange={(value) => setDraft(automaticComparison({ ...draft, from: value, to: draft.to < value ? value : draft.to }))} /><DateControl label="Eddig" value={draft.to} onChange={(value) => setDraft(automaticComparison({ ...draft, to: value, from: draft.from > value ? value : draft.from }))} /></div>
            )}
            <FieldLabel label="Üzlet"><SelectControl value={draft.location} onChange={(value) => setDraft({ ...draft, location: value })} options={locationOptions} placeholder="Minden üzlet" /></FieldLabel>
            <FieldLabel label="Eladó"><SelectControl value={draft.employee} onChange={(value) => setDraft({ ...draft, employee: value })} options={employeeOptions} placeholder="Minden eladó" /></FieldLabel>
          </div>

          <div className="mt-2 text-[9px] text-white/34">{periodMode === "month" ? "A kiválasztás azonnal szűr. A hónapot az előző év azonos hónapjával hasonlítjuk." : "A kiválasztás azonnal szűr. Az időszakot az előző év azonos időszakával hasonlítjuk."}</div>

          {filtersOpen ? (
            <div className="mt-3 rounded-2xl border border-white/10 bg-[#2d394b]/45 p-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.12em] text-white/38">Részletes szűrők</p>
                  <p className="mt-0.5 text-[10px] text-white/48">Minden választás azonnal érvényesül.</p>
                </div>
                {activeChips.length ? <button type="button" onClick={clearDrillFilters} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.035] px-2.5 text-[10px] text-white/58 hover:border-[#7bd7d4]/24 hover:text-white"><X size={12} />Szűrők törlése</button> : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5">
                <FieldLabel label="Márka"><SelectControl value={draft.brand} onChange={(value) => setDraft({ ...draft, brand: value })} options={brandOptions} placeholder="Minden márka" /></FieldLabel>
                <FieldLabel label="Főkategória"><SelectControl value={draft.category} onChange={(value) => setDraft({ ...draft, category: value, subcategory: "", size: "" })} options={categoryOptions} placeholder="Minden" /></FieldLabel>
                <FieldLabel label="Alkategória"><SelectControl value={draft.subcategory} onChange={(value) => setDraft({ ...draft, subcategory: value, size: "" })} options={subcategoryOptions} placeholder="Minden" /></FieldLabel>
                <FieldLabel label="Nem"><SelectControl value={draft.gender} onChange={(value) => setDraft({ ...draft, gender: value })} options={genderOptions} placeholder="Minden" /></FieldLabel>
                <FieldLabel label="Méret"><SelectControl value={draft.size} onChange={(value) => setDraft({ ...draft, size: value })} options={sizeOptions} placeholder="Minden" /></FieldLabel>
                <FieldLabel label="Szín"><SelectControl value={draft.color} onChange={(value) => setDraft({ ...draft, color: value })} options={colorOptions} placeholder="Minden" /></FieldLabel>
                <FieldLabel label="Fizetési mód"><SelectControl value={draft.payment} onChange={(value) => setDraft({ ...draft, payment: value })} options={paymentOptions} placeholder="Minden" /></FieldLabel>
                <FieldLabel label="Adatforrás"><SelectControl value={draft.source} onChange={(value) => setDraft({ ...draft, source: value as SourceFilter })} options={[{ value: "all", label: "Élő + történeti" }, { value: "live", label: "Csak élő eladások" }, { value: "history", label: "Csak történeti adatok" }]} placeholder="Minden" /></FieldLabel>
                <FieldLabel label="Grafikon bontása"><SelectControl value={draft.bucket} onChange={(value) => setDraft({ ...draft, bucket: value as BucketFilter })} options={[{ value: "auto", label: "Automatikus" }, { value: "day", label: "Nap" }, { value: "week", label: "Hét" }, { value: "month", label: "Hónap" }]} placeholder="Automatikus" /></FieldLabel>
                <FieldLabel label="Termék"><input className={control} value={draft.product} onChange={(event) => setDraft({ ...draft, product: event.target.value })} placeholder="Név vagy kód" /></FieldLabel>
                <FieldLabel label="S/N/COD"><input className={control} value={draft.snCod} onChange={(event) => setDraft({ ...draft, snCod: event.target.value })} placeholder="Pl. CAM007" autoComplete="off" /></FieldLabel>
                <FieldLabel label="Szabad keresés"><div className="relative"><Search size={14} className="pointer-events-none absolute left-3 top-3.5 text-white/32" /><input className={`${control} pl-9`} value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} placeholder="Bizonylat, márka, termék..." /></div></FieldLabel>
              </div>
            </div>
          ) : null}

          {activeChips.length ? <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-3"><span className="mr-1 text-[9px] uppercase tracking-[0.1em] text-white/28">Aktív:</span>{activeChips.map((chip) => <button key={String(chip.key)} type="button" onClick={() => applyPatch({ [chip.key]: chip.key === "location" ? "all" : chip.key === "source" ? "all" : "" } as Partial<FiltersState>)} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#7bd7d4]/18 bg-[#2a8d8b]/9 px-2.5 text-[9px] text-[#d7fffd]/72 hover:bg-[#2a8d8b]/18"><span className="max-w-[180px] truncate">{chip.label}</span><X size={10} /></button>)}<button type="button" onClick={clearDrillFilters} className="ml-1 h-7 rounded-full border border-white/10 px-2.5 text-[9px] text-white/42 hover:text-white">Összes törlése</button></div> : null}
        </section>

        {loading ? (
          <section aria-live="polite" className={`${panel} flex min-h-[220px] flex-col items-center justify-center gap-2 p-6 text-center`}>
            <Loader2 className="animate-spin text-[#8ee6e2]" size={27} />
            <p className="mt-1 text-sm text-white">Vezetői adatok betöltése…</p>
            <p className="text-xs text-white/55">{huDate(draft.from)} – {huDate(draft.to)} · Az előző kimutatás nem jelenik meg más időszak alatt.</p>
          </section>
        ) : error ? (
          <section role="alert" className={`${panel} border-rose-300/35 p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div><p className="text-sm font-medium text-rose-100"><AlertTriangle size={18} className="mr-2 inline" />A kimutatás nem tölthető be</p>
                <p className="mt-2 text-xs text-white/70">{huDate(draft.from)} – {huDate(draft.to)} · {friendlyLocationLabel(draft.location, draft.location === "all" ? "Minden üzlet" : null)}{draft.employee ? ` · ${draft.employee}` : ""}</p>
                <p className="mt-2 break-words text-xs text-white/80">{error}</p>
                <p className="mt-2 text-xs text-white/55">Sem régi összegeket, sem helyettesítő nullákat nem jelenítünk meg. Ez nem igazolja az adatok hiányát.</p>
              </div>
              <button type="button" className={primaryButton} onClick={() => void load()}><RefreshCw size={15} />Újrapróbálás</button>
            </div>
          </section>
        ) : null}

        {data ? <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-4">
          <MetricCard title="Forgalom" value={money(summary?.revenue)} comparison={money(comparison?.revenue)} delta={delta?.revenue} icon={CircleDollarSign} hint={`${money(summary?.liveRevenue)} élő • ${money(summary?.historyRevenue)} történeti`} active={chartMetric === "revenue"} onClick={() => setChartMetric("revenue")} comparisonAvailable={comparisonAvailable} />
          <MetricCard title="Profit érték" value={money(summary?.grossProfit)} comparison={money(comparison?.grossProfit)} delta={delta?.grossProfit} icon={TrendingUp} hint="Kedvezmény után: nettó eladás − vételár" active={chartMetric === "grossProfit"} onClick={() => setChartMetric("grossProfit")} warning={numberValue(summary?.costCoveragePercent) < 99 ? `A vizsgált forgalom vételár-lefedettsége ${percentage(summary?.costCoveragePercent)}. A hiányzó költségadatok miatt a profit becslés.` : undefined} comparisonAvailable={comparisonAvailable} />
          <MetricCard title="Profit %" value={percentage(currentProfitPercent)} comparison={percentage(comparisonProfitPercent)} delta={profitPercentDelta} icon={Percent} hint={`Alapképlet: vételár + ${integer(targetProfitPercent)}% profit + ${integer(salesTvaRate)}% TVA`} warning={numberValue(summary?.costCoveragePercent) < 99 ? "A profit százalék a rendelkezésre álló vételár-adatokból számolódik." : undefined} comparisonAvailable={comparisonAvailable} />
          <MetricCard title="Eladott darab" value={`${integer(summary?.itemsSold)} db`} comparison={`${integer(comparison?.itemsSold)} db`} delta={delta?.itemsSold} icon={ShoppingBag} hint="Eladás és csere nettó darabszáma" active={chartMetric === "itemsSold"} onClick={() => setChartMetric("itemsSold")} comparisonAvailable={comparisonAvailable} />
          <MetricCard title="Tranzakció" value={integer(summary?.transactions)} comparison={integer(comparison?.transactions)} delta={delta?.transactions} icon={ReceiptText} hint="Egyedi bizonylatok és havi összesítések" active={chartMetric === "transactions"} onClick={() => setChartMetric("transactions")} comparisonAvailable={comparisonAvailable} />
          <MetricCard title="Kedvezmény" value={money(summary?.discountTotal)} comparison={money(comparison?.discountTotal)} delta={delta?.discountTotal} icon={Tags} hint="A tényleges eladási árból levont kedvezmény" active={chartMetric === "discountTotal"} onClick={() => setChartMetric("discountTotal")} comparisonAvailable={comparisonAvailable} />
          <MetricCard title="Kintlévőség" value={money(summary?.unpaidTotal)} comparison={money(comparison?.unpaidTotal)} delta={delta?.unpaidTotal} icon={WalletCards} hint="Nyitott fizetési összeg" active={chartMetric === "unpaidTotal"} onClick={() => setChartMetric("unpaidTotal")} comparisonAvailable={comparisonAvailable} />
          <MetricCard title="Befizetendő TVA" value={money(currentTvaAmount)} comparison={money(comparisonTvaAmount)} delta={tvaDelta} icon={ReceiptText} hint={`Kedvezmény utáni eladási TVA (${integer(salesTvaRate)}%) • levonható beszerzési TVA nélkül`} comparisonAvailable={comparisonAvailable} />
        </section>

        <section className={`${panel} p-4`} aria-label="Ajándékutalványok pénzügyi kimutatása">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/14 bg-white/[0.05] text-[#bff8f5]"><Gift size={19} /></span>
              <div><p className="text-[9px] uppercase tracking-[0.12em] text-white/45">Külön pénzügyi napló</p><h2 className="mt-1 text-base text-white">Ajándékutalványok</h2></div>
            </div>
            <span className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[10px] text-white/48">Termékforgalomtól elkülönítve • csak asztali nézet</span>
          </div>
          {voucherError ? (
            <p role="alert" className="mt-3 rounded-xl border border-rose-300/25 bg-rose-500/10 p-3 text-xs text-rose-50">{voucherError} • Nem írunk nullát a hiányzó auditadat helyére.</p>
          ) : null}
          {voucherReport ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
              {[
                {name:"Értékesített utalvány",value:voucherReport.issuedTotal,previous:voucherCompare?.issuedTotal,info:`${voucherReport.issuedCount} aktiválás · új pénz`},
                {name:"Beváltott érték",value:voucherReport.redeemedTotal,previous:voucherCompare?.redeemedTotal,info:`${voucherReport.redeemedCount} felhasználás · nem új pénz`},
                {name:"Utalványra visszaírva",value:voucherReport.restoredTotal,previous:voucherCompare?.restoredTotal,info:`${voucherReport.restoredCount} visszáru · nem új pénz`},
                {name:"Készpénzes utalványeladás",value:voucherReport.issuedByMethod.cash,previous:voucherCompare?.issuedByMethod.cash,info:"A tényleges kasszabevételben szerepel"},
                {name:"Kártyás és átutalásos kiadás",value:voucherReport.issuedByMethod.card+voucherReport.issuedByMethod.bank_transfer,previous:voucherCompare ? voucherCompare.issuedByMethod.card+voucherCompare.issuedByMethod.bank_transfer:undefined,info:"Banki pénzmozgás"},
                {name:"Fennálló utalványegyenleg",value:voucherReport.outstandingAsOf,previous:voucherCompare?.outstandingAsOf,info:"Az időszak végén, összes eladó"},
              ].map(item => <div key={item.name} className="min-w-0 rounded-xl border border-white/10 bg-[#293548] px-3 py-3">
                <p className="text-[9px] uppercase tracking-[0.08em] text-white/46">{item.name}</p>
                <p className="mt-2 truncate text-[17px] tabular-nums text-white" title={money(item.value)}>{money(item.value)}</p>
                <p className="mt-1 truncate text-[9px] text-white/40" title={item.previous===undefined?"":"Előző év: "+money(item.previous)}>{item.previous===undefined?(voucherLoading?"Előző év: betöltés…":"Előző év: nem elérhető"):"Előző év: "+money(item.previous)}</p>
                <p className="mt-1.5 text-[9px] leading-4 text-white/48">{item.info}</p>
              </div>)}
            </div>
          ) : voucherLoading ? <p className="mt-3 text-xs text-white/50">Utalványadatok ellenőrzése…</p> : null}
          <p className="mt-3 text-[10px] leading-5 text-white/45">Az utalvány eladása pénzbevétel és utalványkötelezettség, nem új árueladás. A beváltás a megvásárolt áru teljes forgalmában már szerepel, új pénzbevételnek nem számít. A kártyás és készpénzes ráfizetést az eredeti eladás rögzíti. Csak az időszak, az üzlet és az eladó szűri az utalványeseményeket; a fennálló egyenlegre az eladószűrő nem hat.</p>
        </section>

        {data ? <CoverageStrip data={data} /> : null}

        <section className="grid gap-3 2xl:grid-cols-[1.72fr_0.88fr]">
          <CompareChart data={data?.trend || { current: [], comparison: [] }} metric={chartMetric} onMetricChange={setChartMetric} currentLabel={currentPeriodLabel} comparisonLabel={comparisonPeriodLabel} comparisonAvailable={comparisonAvailable} />
          <EmployeeRanking rows={data?.employees || []} metric={chartMetric} selected={applied.employee} onSelect={(employee) => applyPatch({ employee })} comparisonAvailable={comparisonAvailable} />
        </section>

        <DimensionPanel dimensions={data?.dimensions || ({ brand: [], category: [], subcategory: [], product: [], size: [], color: [], store: [], payment: [], gender: [] } as AifSalesCommandOverviewResponse["dimensions"])} activeDimension={dimension} onDimensionChange={setDimension} metric={chartMetric} onDrill={drillDimension} comparisonAvailable={comparisonAvailable} selectedValue={selectedDimensionValue} onClearSelected={clearActiveDimensionFilter} />

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {(["revenue", "itemsSold", "transactions", "grossProfit"] as const).map((key) => <button key={key} type="button" onClick={() => setHeatmapMetric(key)} className={`h-7 rounded-lg border px-2.5 text-[9px] transition ${heatmapMetric === key ? "border-[#8ce7e2]/40 bg-[#2a8d8b] text-white" : "border-white/9 bg-white/[0.025] text-white/42 hover:text-white"}`}>{chartMetricConfig[key].short}</button>)}
          </div>
          <Heatmap heatmap={data?.heatmap || { months: [], rows: [] }} metric={heatmapMetric} comparisonAvailable={comparisonAvailable} onCellClick={(employee, month) => { if (!month.currentStart || !month.currentEnd) return; applyPatch({ employee, from: month.currentStart, to: month.currentEnd }); }} />
        </section>

        <DetailsTable rows={data.details || []} onOpen={setDetailTarget} />
        </> : null}
      </div>

      <DetailDrawer item={data ? detailTarget : null} onClose={() => setDetailTarget(null)} />
      <FinancialNotesModal
        open={financialNotesOpen}
        loading={financialNotesLoading}
        error={financialNotesError}
        items={financialNotes}
        from={applied.from}
        to={applied.to}
        onClose={() => setFinancialNotesOpen(false)}
        onReload={() => void loadFinancialNotes()}
      />
      <HistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} data={optionData} onChanged={load} />


    </main>
  );
}
