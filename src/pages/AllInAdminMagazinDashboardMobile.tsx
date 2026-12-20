import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  type LucideIcon,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Bookmark,
  Building2,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Filter,
  Home,
  Image as ImageIcon,
  Landmark,
  Loader2,
  Percent,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Store,
  Trash2,
  TrendingUp,
  UsersRound,
  WalletCards,
  Wrench,
  X,
} from "lucide-react";
import {
  apiAifAdminDeleteShopSaleLine,
  apiAifAdminShopOverview,
  apiAifShopShiftDayOverview,
  type AifAdminShopOverviewResponse,
  type AifShopShiftDayOverview,
  type AifAdminShopRankingItem,
  type AifAdminShopRecentSale,
  type AifAdminShopSaleLineDeleteMode,
} from "../lib/aif/api";
import AllInAdminShopWorkflows, { type AllInAdminShopWorkflowMode } from "./AllInAdminShopWorkflows";
import { AllInExchangeDetails, AllInTransactionToggle, exchangeDifferenceLabel } from "../components/AllInShopTransactions";
import AllInAdminShiftRepair from "./AllInAdminShiftRepair";


export type AllInAdminMagazinDashboardMobileProps = {
  actor?: string;
  role?: "admin" | "shop";
  locationCode: string;
  locationName: string;
  cityName: string;
  otherLocationCode: string;
  otherLocationName: string;
  otherCityName: string;
};

type PeriodPreset = "today" | "yesterday" | "last7" | "month" | "lastMonth" | "custom";
type Scope = "all" | "primary" | "other";
type StoreKey = Exclude<Scope, "all">;

type FilterState = {
  from: string;
  to: string;
  employee: string;
  paymentStatus: string;
  saleType: string;
  brand: string;
  category: string;
  snCod: string;
  search: string;
};

type StoreDataset = {
  key: StoreKey;
  cityName: string;
  locationName: string;
  data: AifAdminShopOverviewResponse | null;
  shiftData: AifShopShiftDayOverview | null;
};

type EmployeeRow = AifAdminShopOverviewResponse["employees"][number] & {
  storeKey: StoreKey;
  storeName: string;
};

type MobileSale = AifAdminShopRecentSale & {
  storeKey: StoreKey;
  storeName: string;
  locationName: string;
  originalSoldAt?: string | null;
  settlementAmount?: number | null;
  settlementPaymentId?: string | null;
  customerPaymentId?: string | null;
  settlementLineCount?: number | null;
  stockEffect?: number | null;
};

type DeleteTarget = {
  sale: MobileSale;
};

type CombinedSummary = {
  revenue: number;
  netRevenue: number;
  salesBeforeDiscount: number;
  transactions: number;
  itemsSold: number;
  averageBasket: number;
  discountTotal: number;
  paidTotal: number;
  unpaidTotal: number;
  unpaidSales: number;
  estimatedCost: number;
  grossProfit: number;
  grossMargin: number;
  costFallbackQty: number;
  costMissingQty: number;
};

type SelectOption = { value: string; label: string; paymentIcon?: "cash" | "card" | "bank_transfer" | "mixed" | "cash_card"; indent?: boolean };

const panel = "rounded-[22px] border border-white/14 bg-[#344154] shadow-[0_14px_34px_rgba(15,23,42,0.18)]";
const inputClass = "h-10 w-full min-w-0 rounded-xl border border-white/16 bg-[#293649] px-3 text-[13px] font-normal text-white outline-none placeholder:text-white/34 focus:border-[#7bd7d4]/60 focus:ring-2 focus:ring-[#7bd7d4]/15 [color-scheme:dark]";

function localIsoDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function presetDates(preset: PeriodPreset) {
  const today = localIsoDate(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const yesterday = addDays(today, -1);
    return { from: yesterday, to: yesterday };
  }
  if (preset === "last7") return { from: addDays(today, -6), to: today };
  if (preset === "month") {
    return {
      from: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`,
      to: today,
    };
  }
  if (preset === "lastMonth") {
    const firstThisMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12));
    const lastPrevious = new Date(firstThisMonth);
    lastPrevious.setUTCDate(0);
    const firstPrevious = new Date(Date.UTC(lastPrevious.getUTCFullYear(), lastPrevious.getUTCMonth(), 1, 12));
    return {
      from: firstPrevious.toISOString().slice(0, 10),
      to: lastPrevious.toISOString().slice(0, 10),
    };
  }
  return { from: today, to: today };
}

function detectPreset(from: string, to: string): PeriodPreset {
  const candidates: Exclude<PeriodPreset, "custom">[] = ["today", "yesterday", "last7", "month", "lastMonth"];
  const match = candidates.find((candidate) => {
    const dates = presetDates(candidate);
    return dates.from === from && dates.to === to;
  });
  return match || "custom";
}

function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: unknown) {
  return `${numberValue(value).toLocaleString("ro-RO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} RON`;
}

function compactMoney(value: unknown) {
  const amount = numberValue(value);
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toLocaleString("ro-RO", { maximumFractionDigits: 2 })} M RON`;
  }
  if (Math.abs(amount) >= 10_000) {
    return `${(amount / 1_000).toLocaleString("ro-RO", { maximumFractionDigits: 1 })}k RON`;
  }
  return money(amount);
}

function integer(value: unknown) {
  return Math.round(numberValue(value)).toLocaleString("ro-RO");
}

function dateTime(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("hu-HU", {
    timeZone: "Europe/Bucharest",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function timeOnly(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleTimeString("hu-HU", {
    timeZone: "Europe/Bucharest",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortDate(iso: string) {
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("hu-HU", { month: "short", day: "numeric" });
}

function percentChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function paymentLabel(value: string) {
  if (value === "paid") return "Kifizetve";
  if (value === "partial") return "Részben fizetve";
  if (value === "unpaid") return "Nincs fizetve";
  if (value === "credit") return "Hitel";
  return value || "Ismeretlen";
}

function saleTypeLabel(value: string) {
  if (value === "sale") return "Eladás";
  if (value === "reservation") return "Félretett";
  if (value === "credit") return "Hitel";
  if (value === "exchange") return "Csere";
  return value || "-";
}

function saleStatusLabel(value: string) {
  if (value === "completed") return "Lezárt";
  if (value === "draft") return "Nyitott";
  if (value === "cancelled") return "Törölt";
  if (value === "refunded") return "Visszáru";
  return value || "-";
}

function paymentBadge(value: string) {
  if (value === "paid") return "border-emerald-200/25 bg-emerald-400/12 text-emerald-50";
  if (value === "partial") return "border-amber-200/30 bg-amber-400/14 text-amber-50";
  if (value === "credit") return "border-[#ff9aa4] bg-[#E21C2A] text-white shadow-[0_5px_14px_rgba(226,28,42,0.30)]";
  if (value === "unpaid") return "border-rose-200/30 bg-rose-500/16 text-rose-50";
  return "border-white/16 bg-white/[0.06] text-white/65";
}

function saleTypeDisplayLabel(value: string, balanceDue?: unknown) {
  if (value === "credit") {
    return numberValue(balanceDue) > 0.005 ? "Hitel" : "Rendezett hitel";
  }
  return saleTypeLabel(value);
}

function saleTypeBadge(value: string, balanceDue?: unknown) {
  if (value === "credit" && numberValue(balanceDue) > 0.005) {
    return "border-[#ff9aa4] bg-[#E21C2A] text-white shadow-[0_5px_14px_rgba(226,28,42,0.30)]";
  }
  if (value === "credit") {
    return "border-emerald-200/35 bg-emerald-400/14 text-emerald-50";
  }
  return "border-white/12 bg-white/[0.05] text-white/62";
}

function isPaymentSettlement(sale: AifAdminShopRecentSale) {
  return String((sale as any)?.recordType || "") === "payment_settlement";
}

function PaymentMethodIcon({
  method,
  compact = false,
}: {
  method?: string | null;
  compact?: boolean;
}) {
  const normalized = String(method || "").trim().toLowerCase();
  const size = compact ? 13 : 14;
  const shell = compact ? "h-7 w-7 rounded-lg" : "h-8 w-8 rounded-xl";

  if (normalized === "cash") {
    return (
      <span
        title="Készpénz"
        aria-label="Készpénz"
        className={`${shell} inline-flex shrink-0 items-center justify-center border border-[#8ce7e2]/48 bg-[#2a8d8b] text-white shadow-[0_5px_14px_rgba(42,141,139,0.22)]`}
      >
        <Banknote size={size} strokeWidth={2.1} />
      </span>
    );
  }

  if (normalized === "card") {
    return (
      <span
        title="Kártya"
        aria-label="Kártya"
        className={`${shell} inline-flex shrink-0 items-center justify-center border border-[#9bc8ff]/50 bg-[#3978b9] text-white shadow-[0_5px_14px_rgba(57,120,185,0.22)]`}
      >
        <CreditCard size={size} strokeWidth={2.1} />
      </span>
    );
  }

  if (normalized === "bank_transfer") {
    return (
      <span
        title="Átutalás"
        aria-label="Átutalás"
        className={`${shell} inline-flex shrink-0 items-center justify-center border border-[#c5b6ff]/42 bg-[#6657a8] text-white shadow-[0_5px_14px_rgba(102,87,168,0.20)]`}
      >
        <Landmark size={size} strokeWidth={2.1} />
      </span>
    );
  }

  if (normalized === "cash_card") {
    return <span className="inline-flex shrink-0 items-center justify-center gap-[3px]" title="Készpénz + Kártya" aria-label="Készpénz + Kártya">
      <span className="inline-flex h-[25px] w-[25px] shrink-0 items-center justify-center rounded-lg border border-[#8ce7e2]/48 bg-[#2a8d8b] text-white"><Banknote size={14} strokeWidth={2}/></span>
      <span className="inline-flex h-[25px] w-[25px] shrink-0 items-center justify-center rounded-lg border border-[#9bc8ff]/50 bg-[#3978b9] text-white"><CreditCard size={14} strokeWidth={2}/></span>
    </span>;
  }
  if (normalized === "mixed") {
    return (
      <span
        title="Vegyes fizetés"
        aria-label="Vegyes fizetés"
        className={`${shell} inline-flex shrink-0 items-center justify-center border border-white/24 bg-[#3a475a] text-[#d7fffd]`}
      >
        <WalletCards size={size} strokeWidth={2.1} />
      </span>
    );
  }

  return null;
}

function statusBadge(value: string) {
  if (value === "completed") return "border-[#7bd7d4]/28 bg-[#2a8d8b]/18 text-[#d5fffd]";
  if (value === "draft") return "border-amber-200/30 bg-amber-400/14 text-amber-50";
  if (value === "cancelled") return "border-rose-200/30 bg-rose-500/16 text-rose-50";
  if (value === "refunded") return "border-violet-200/30 bg-violet-400/14 text-violet-50";
  return "border-white/16 bg-white/[0.06] text-white/65";
}

function emptySummary(): CombinedSummary {
  return {
    revenue: 0,
    netRevenue: 0,
    salesBeforeDiscount: 0,
    transactions: 0,
    itemsSold: 0,
    averageBasket: 0,
    discountTotal: 0,
    paidTotal: 0,
    unpaidTotal: 0,
    unpaidSales: 0,
    estimatedCost: 0,
    grossProfit: 0,
    grossMargin: 0,
    costFallbackQty: 0,
    costMissingQty: 0,
  };
}

function combineSummaries(
  datasets: Array<AifAdminShopOverviewResponse | null>,
  key: "summary" | "previousSummary",
): CombinedSummary {
  const result = emptySummary();
  datasets.forEach((dataset) => {
    const source = dataset?.[key];
    const sourceAny = source as any;
    const estimatedCost = numberValue(sourceAny?.estimatedCost);
    const grossProfit = numberValue(source?.grossProfit);
    const netRevenue = numberValue(sourceAny?.netRevenue) || (grossProfit + estimatedCost);

    result.revenue += numberValue(source?.revenue);
    result.netRevenue += netRevenue;
    result.salesBeforeDiscount += numberValue(source?.salesBeforeDiscount);
    result.transactions += numberValue(source?.transactions);
    result.itemsSold += numberValue(source?.itemsSold);
    result.discountTotal += numberValue(source?.discountTotal);
    result.paidTotal += numberValue(source?.paidTotal);
    result.unpaidTotal += numberValue(source?.unpaidTotal);
    result.unpaidSales += numberValue(source?.unpaidSales);
    result.estimatedCost += estimatedCost;
    result.grossProfit += grossProfit;
    result.costFallbackQty += numberValue(sourceAny?.costFallbackQty);
    result.costMissingQty += numberValue(sourceAny?.costMissingQty);
  });
  result.averageBasket = result.transactions > 0 ? result.revenue / result.transactions : 0;
  result.grossMargin = result.netRevenue > 0 ? result.grossProfit / result.netRevenue * 100 : 0;
  return result;
}

function mergeRankings(
  datasets: Array<AifAdminShopOverviewResponse | null>,
  key: "brands" | "categories" | "products",
) {
  const map = new Map<string, AifAdminShopRankingItem>();
  datasets.forEach((dataset) => {
    (dataset?.[key] || []).forEach((item) => {
      const name = String(item.name || "Ismeretlen").trim() || "Ismeretlen";
      const identity = name;
      const previous = map.get(identity);
      map.set(identity, {
        ...item,
        name,
        revenue: numberValue(previous?.revenue) + numberValue(item.revenue),
        qty: numberValue(previous?.qty) + numberValue(item.qty),
      });
    });
  });
  return Array.from(map.values());
}

function uniqueOptions(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.map((value) => String(value || "").trim()).filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, "hu"));
}

const FILTER_MONTHS = [
  "január", "február", "március", "április", "május", "június",
  "július", "augusztus", "szeptember", "október", "november", "december",
] as const;
const FILTER_WEEKDAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"] as const;

function filterDateParts(value?: string | null) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
  return { year, month, day, date };
}

function filterIsoFromUtcDate(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function filterDateLabel(value?: string | null) {
  const parsed = filterDateParts(value);
  if (!parsed) return "Dátum";
  return `${parsed.year}. ${String(parsed.month).padStart(2, "0")}. ${String(parsed.day).padStart(2, "0")}.`;
}

function FilterDatePicker({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const parsed = filterDateParts(value);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed?.year || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState((parsed?.month || new Date().getMonth() + 1) - 1);
  const [position, setPosition] = useState<{ width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const todayIso = localIsoDate(new Date());

  const updatePosition = useCallback(() => {
    if (typeof window === "undefined") return;
    const edge = 18;
    const width = Math.min(286, Math.max(260, window.innerWidth - edge * 2));
    setPosition({ width });
  }, []);

  useEffect(() => {
    if (!open) return;
    const current = filterDateParts(value);
    if (current) {
      setViewYear(current.year);
      setViewMonth(current.month - 1);
    }
    updatePosition();

    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const reposition = () => updatePosition();

    document.addEventListener("mousedown", outside, true);
    window.addEventListener("keydown", escape);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", outside, true);
      window.removeEventListener("keydown", escape);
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
        onClick={() => {
          if (!open) updatePosition();
          setOpen((current) => !current);
        }}
        className={`flex h-9 w-full min-w-0 items-center justify-between rounded-xl border px-2.5 text-left text-[11px] font-normal text-white outline-none transition ${
          open
            ? "border-[#8ce7e2]/62 bg-[#30465a] ring-2 ring-[#7bd7d4]/12"
            : "border-white/16 bg-[#293649] hover:border-[#7bd7d4]/38"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <CalendarDays size={14} className="shrink-0 text-[#8fe9e5]" />
          <span className="truncate">{filterDateLabel(value)}</span>
        </span>
        <ChevronDown size={13} className={`shrink-0 text-white/48 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && position && typeof document !== "undefined" ? createPortal(
        <div
          ref={popupRef}
          data-allin-filter-date-picker="open"
          role="dialog"
          aria-label={`${ariaLabel} naptár`}
          className="overflow-hidden rounded-[18px] border border-[#8ce7e2]/38 bg-[#202c3d]/[0.995] p-2 text-white shadow-[0_28px_70px_rgba(2,6,23,0.72)] backdrop-blur-xl"
          style={{
            position: "fixed",
            zIndex: 2147483300,
            left: "50%",
            top: "50%",
            width: position.width,
            maxHeight: "78dvh",
            transform: "translate(-50%, -50%)",
          }}
        >
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#29374b] px-2 py-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/72 active:scale-[0.97]"
              aria-label="Előző hónap"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="text-center">
              <p className="text-[8px] uppercase tracking-[0.14em] text-[#cffffd]/44">Dátum</p>
              <p className="mt-0.5 text-[13px] text-white">{viewYear}. {FILTER_MONTHS[viewMonth]}</p>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/72 active:scale-[0.97]"
              aria-label="Következő hónap"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-0.5">
            {FILTER_WEEKDAYS.map((day, index) => (
              <div key={day} className={`py-0.5 text-center text-[9px] uppercase ${index >= 5 ? "text-rose-100/52" : "text-[#cffffd]/56"}`}>
                {day}
              </div>
            ))}
            {days.map((day) => {
              const iso = filterIsoFromUtcDate(day);
              const inMonth = day.getUTCMonth() === viewMonth;
              const selected = iso === value;
              const today = iso === todayIso;
              const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => chooseDate(iso)}
                  className={`relative flex h-[30px] items-center justify-center rounded-lg border text-[10px] transition active:scale-[0.96] ${
                    selected
                      ? "border-[#bff8f5]/62 bg-[#2a8d8b] text-white shadow-[0_5px_14px_rgba(42,141,139,0.28)]"
                      : inMonth
                        ? weekend
                          ? "border-transparent bg-white/[0.025] text-rose-50/68 hover:bg-white/[0.07]"
                          : "border-transparent bg-white/[0.025] text-white/86 hover:bg-white/[0.07]"
                        : "border-transparent text-white/22 hover:bg-white/[0.04]"
                  }`}
                >
                  {day.getUTCDate()}
                  {today && !selected ? <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#7bd7d4]" /> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-end border-t border-white/8 pt-2">
            <button
              type="button"
              onClick={() => chooseDate(todayIso)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#8ce7e2]/26 bg-[#2a8d8b]/16 px-3 text-[10px] text-[#d8fffd] active:scale-[0.98]"
            >
              <CalendarDays size={12} /> Ma
            </button>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function normalizePickerText(value: unknown) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function MobileSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
}) {
  const [open, setOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const selected = options.find((option) => String(option.value) === String(value)) || options[0] || null;
  const showSearch = options.length > 12;
  const searchKey = normalizePickerText(pickerSearch);
  const visibleOptions = searchKey
    ? options.filter((option) => normalizePickerText(option.label).includes(searchKey))
    : options;

  const closePicker = useCallback(() => {
    setOpen(false);
    setPickerSearch("");
  }, []);

  const updateMenuPosition = useCallback(() => {
    if (typeof window === "undefined") return;
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const viewportPadding = 10;
    const gap = 6;
    const minWidth = 190;
    const width = Math.min(
      Math.max(rect.width, minWidth),
      Math.max(minWidth, window.innerWidth - viewportPadding * 2),
    );
    const desiredHeight = Math.min(310, 18 + (showSearch ? 48 : 0) + Math.max(1, options.length) * 34);
    const roomBelow = Math.max(0, window.innerHeight - rect.bottom - viewportPadding);
    const roomAbove = Math.max(0, rect.top - viewportPadding);
    const openUp = roomBelow < Math.min(170, desiredHeight) && roomAbove > roomBelow;
    const maxHeight = Math.max(110, Math.min(desiredHeight, openUp ? roomAbove - gap : roomBelow - gap));
    const left = Math.min(
      Math.max(viewportPadding, rect.left),
      Math.max(viewportPadding, window.innerWidth - width - viewportPadding),
    );

    setMenuStyle({
      position: "fixed",
      left,
      top: openUp ? Math.max(viewportPadding, rect.top - gap) : Math.min(window.innerHeight - viewportPadding, rect.bottom + gap),
      width,
      maxHeight,
      transform: openUp ? "translateY(-100%)" : "none",
      zIndex: 2147483200,
    });
  }, [options.length, showSearch]);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const frame = window.requestAnimationFrame(updateMenuPosition);
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target || buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closePicker();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePicker();
    };
    const onMove = () => updateMenuPosition();
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, closePicker, updateMenuPosition]);

  useEffect(() => {
    if (open) updateMenuPosition();
  }, [open, pickerSearch, visibleOptions.length, updateMenuPosition]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-2.5 text-left text-[11px] text-white outline-none transition focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/20 ${
          open
            ? "border-[#7bd7d4]/55 bg-[#3f4959] shadow-[0_0_0_1px_rgba(123,215,212,0.08),0_8px_20px_rgba(15,23,42,0.18)]"
            : "border-white/18 bg-[#3f4959] hover:bg-[#475365]"
        }`}
        onClick={() => {
          if (open) closePicker();
          else {
            setPickerSearch("");
            updateMenuPosition();
            setOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={selected?.label || ""}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selected?.paymentIcon ? <PaymentMethodIcon method={selected.paymentIcon} compact /> : null}
          <span className="min-w-0 flex-1 truncate">{selected?.label || "-"}</span>
        </span>
        <ChevronDown size={14} className={`shrink-0 text-white/58 transition ${open ? "rotate-180 text-[#d7fffd]" : ""}`} />
      </button>

      {open && typeof document !== "undefined" ? createPortal(
        <div
          ref={menuRef}
          data-allin-filter-select="open"
          className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[#7bd7d4]/30 bg-[#293344] text-white shadow-[0_24px_70px_rgba(2,6,23,0.72)]"
          style={menuStyle}
          role="listbox"
        >
          {showSearch ? (
            <div className="shrink-0 border-b border-white/10 bg-[#303a4c] p-1.5">
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/42" />
                <input
                  className="h-8 w-full rounded-xl border border-white/16 bg-[#202b3b] pl-8 pr-8 text-[11px] text-white outline-none placeholder:text-white/38 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/20"
                  value={pickerSearch}
                  onChange={(event) => setPickerSearch(event.target.value)}
                  placeholder="Keresés..."
                  autoFocus
                />
                {pickerSearch ? (
                  <button
                    type="button"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-white/45 hover:bg-white/10 hover:text-white"
                    onClick={() => setPickerSearch("")}
                    aria-label="Keresés törlése"
                  >
                    <X size={11} />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 [scrollbar-gutter:stable]">
            <div className="grid gap-1">
              {visibleOptions.map((option) => {
                const active = String(option.value) === String(value);
                return (
                  <button
                    key={option.value || "__all"}
                    type="button"
                    className={`flex min-h-8 w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition ${
                      active
                        ? "border-[#7bd7d4]/60 bg-[#2a8d8b] text-white shadow-[0_8px_20px_rgba(42,141,139,0.18)]"
                        : "border-transparent bg-[#303a4c] text-white/78 hover:border-white/10 hover:bg-[#3b485d] hover:text-white"
                    }`}
                    onClick={() => {
                      onChange(option.value);
                      closePicker();
                    }}
                    role="option"
                    aria-selected={active}
                  >
                    {option.paymentIcon ? <PaymentMethodIcon method={option.paymentIcon} compact /> : null}
                    <span className={`min-w-0 flex-1 truncate ${option.indent && !option.paymentIcon ? "pl-6" : ""}`}>{option.label}</span>
                    {active ? <CheckCircle2 size={13} className="shrink-0 text-[#d7fffd]" /> : null}
                  </button>
                );
              })}
            </div>
            {!visibleOptions.length ? (
              <div className="px-3 py-4 text-center text-[11px] text-white/45">Nincs találat.</div>
            ) : null}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function DeltaPill({ current, previous }: { current: number; previous: number }) {
  const delta = percentChange(current, previous);
  const positive = delta > 0.01;
  const negative = delta < -0.01;
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : TrendingUp;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[10px] ${
      positive
        ? "border-emerald-100/25 bg-emerald-300/13 text-emerald-50"
        : negative
          ? "border-rose-100/25 bg-rose-300/13 text-rose-50"
          : "border-white/16 bg-white/[0.06] text-white/56"
    }`}>
      <Icon size={11} />
      {delta > 0 ? "+" : ""}{delta.toFixed(1)}%
    </span>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "normal",
  onClick,
  actionLabel,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tone?: "normal" | "danger" | "warning" | "success";
  onClick?: () => void;
  actionLabel?: string;
}) {
  const toneClass = tone === "danger"
    ? "border-rose-200/22 bg-gradient-to-br from-[#533543] to-[#344154]"
    : tone === "warning"
      ? "border-amber-200/22 bg-gradient-to-br from-[#544c39] to-[#344154]"
      : tone === "success"
        ? "border-emerald-200/22 bg-gradient-to-br from-[#27665b] to-[#344154]"
        : "border-white/14 bg-[#344154]";
  const baseClass = `min-w-0 rounded-[20px] border p-3.5 text-left shadow-[0_12px_30px_rgba(15,23,42,0.14)] ${toneClass}`;
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] uppercase tracking-[0.12em] text-white/48">{label}</p>
          <p className="mt-2 truncate text-[17px] leading-tight text-white" title={value}>{value}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {actionLabel ? (
            <span className="rounded-full border border-white/14 bg-black/10 px-2 py-1 text-[9px] text-white/62">
              {actionLabel}
            </span>
          ) : null}
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/14 bg-white/[0.06] text-[#bff8f5]">
            <Icon size={15} />
          </span>
        </div>
      </div>
      <p className="mt-2 truncate text-[10px] text-white/44" title={hint}>{hint}</p>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} w-full transition active:scale-[0.99]`}
      >
        {content}
      </button>
    );
  }

  return <article className={baseClass}>{content}</article>;
}


function StorePerformanceCard({
  cityName,
  locationName,
  data,
  shiftData,
  totalRevenue,
  active,
  onClick,
}: {
  cityName: string;
  locationName: string;
  data: AifAdminShopOverviewResponse | null;
  shiftData: AifShopShiftDayOverview | null;
  totalRevenue: number;
  active: boolean;
  onClick: () => void;
}) {
  const revenue = numberValue(data?.summary.revenue);
  const share = totalRevenue > 0 ? revenue / totalRevenue * 100 : 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full min-w-0 rounded-[20px] border p-3.5 text-left shadow-[0_12px_30px_rgba(15,23,42,0.15)] transition active:scale-[0.99] ${
        active
          ? "border-[#8ce7e2]/48 bg-gradient-to-br from-[#276c69] via-[#315d63] to-[#344154]"
          : "border-white/14 bg-[#344154]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[12px] text-white/76">{cityName}</p>
          <p className="mt-0.5 truncate text-[9px] text-white/38" title={locationName}>{locationName}</p>
          <p className="mt-2 truncate text-[clamp(1rem,5vw,1.25rem)] text-white" title={money(revenue)}>{compactMoney(revenue)}</p>
        </div>
        {active
          ? <CheckCircle2 size={18} className="shrink-0 text-[#bff8f5]" />
          : <Store size={18} className="shrink-0 text-white/38" />}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#263244]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#2a8d8b] to-[#70e2dd]"
          style={{ width: `${Math.max(revenue > 0 ? 5 : 0, share)}%` }}
        />
      </div>
      <div className="mt-2.5 space-y-1 text-[10px] text-white/52">
        <div className="flex items-center justify-between gap-2">
          <span>{share.toFixed(1)}%</span>
          <span>{integer(data?.summary.itemsSold)} db</span>
        </div>
        <p className="truncate">{integer(data?.summary.transactions)} eladás • hitel nélkül</p>
      </div>
    </button>
  );
}

function RankingList({
  title,
  items,
  mode,
}: {
  title: string;
  items: AifAdminShopRankingItem[];
  mode: "money" | "qty";
}) {
  const sorted = [...items]
    .sort((a, b) => mode === "money"
      ? numberValue(b.revenue) - numberValue(a.revenue)
      : numberValue(b.qty) - numberValue(a.qty))
    .slice(0, 6);
  const max = Math.max(1, ...sorted.map((item) => mode === "money" ? numberValue(item.revenue) : numberValue(item.qty)));

  return (
    <div className="rounded-2xl border border-white/10 bg-[#2b3749] p-3.5">
      <p className="text-[10px] uppercase tracking-[0.12em] text-white/46">{title}</p>
      <div className="mt-3 space-y-3">
        {sorted.map((item, index) => {
          const value = mode === "money" ? numberValue(item.revenue) : numberValue(item.qty);
          return (
            <div key={`${item.name}-${index}`}>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="min-w-0 truncate text-white/78">{index + 1}. {item.name}</span>
                <span className="shrink-0 text-white">{mode === "money" ? compactMoney(value) : `${integer(value)} db`}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#212c3d]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2a8d8b] to-[#6ee7df]"
                  style={{ width: `${Math.max(4, value / max * 100)}%` }}
                />
              </div>
            </div>
          );
        })}
        {!sorted.length ? <p className="py-4 text-center text-xs text-white/40">Nincs rangsorolható adat.</p> : null}
      </div>
    </div>
  );
}

function SaleImage({
  src,
  alt,
  onOpen,
}: {
  src?: string | null;
  alt: string;
  onOpen: () => void;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return (
      <div className="grid h-[66px] w-[66px] shrink-0 place-items-center rounded-2xl border border-white/12 bg-[#263244] text-white/30">
        <ImageIcon size={20} />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-[66px] w-[66px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/14 bg-white shadow-sm active:scale-[0.98]"
      aria-label="Termékkép nagyítása"
    >
      <img src={src} alt={alt} className="h-full w-full object-contain" loading="lazy" onError={() => setFailed(true)} />
    </button>
  );
}

export default function AllInAdminMagazinDashboardMobile({
  actor = "ADMIN",
  locationCode,
  locationName,
  cityName,
  otherLocationCode,
  otherLocationName,
  otherCityName,
}: AllInAdminMagazinDashboardMobileProps) {
  const initialDates = useMemo(() => presetDates("today"), []);
  const initialFilters = useMemo<FilterState>(() => ({
    from: initialDates.from,
    to: initialDates.to,
    employee: "",
    paymentStatus: "",
    saleType: "",
    brand: "",
    category: "",
    snCod: "",
    search: "",
  }), [initialDates.from, initialDates.to]);

  const [preset, setPreset] = useState<PeriodPreset>("today");
  const [scope, setScope] = useState<Scope>("all");
  const [draft, setDraft] = useState<FilterState>(initialFilters);
  const [applied, setApplied] = useState<FilterState>(initialFilters);
  const [primaryData, setPrimaryData] = useState<AifAdminShopOverviewResponse | null>(null);
  const [otherData, setOtherData] = useState<AifAdminShopOverviewResponse | null>(null);
  const [primaryShiftData, setPrimaryShiftData] = useState<AifShopShiftDayOverview | null>(null);
  const [otherShiftData, setOtherShiftData] = useState<AifShopShiftDayOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [marginView, setMarginView] = useState<"percent" | "money">("percent");
  const [filterError, setFilterError] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [showAllEmployees, setShowAllEmployees] = useState(false);
  const [expandedExchangeKey, setExpandedExchangeKey] = useState<string | null>(null);
  const [showAllSales, setShowAllSales] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ src: string; alt: string } | null>(null);
  const [shopWorkflowMode, setShopWorkflowMode] = useState<AllInAdminShopWorkflowMode | null>(null);
  const [shiftRepairOpen, setShiftRepairOpen] = useState(false);
  const loadIdRef = useRef(0);

  const load = useCallback(async () => {
    const loadId = ++loadIdRef.current;
    setLoading(true);
    setError("");

    const [primaryResult, otherResult, primaryShiftResult, otherShiftResult] = await Promise.allSettled([
      apiAifAdminShopOverview({ location: locationCode, ...applied }),
      apiAifAdminShopOverview({ location: otherLocationCode, ...applied }),
      apiAifShopShiftDayOverview({ location: locationCode, date: applied.to || localIsoDate(new Date()) }),
      apiAifShopShiftDayOverview({ location: otherLocationCode, date: applied.to || localIsoDate(new Date()) }),
    ]);

    if (loadId !== loadIdRef.current) return;

    const messages: string[] = [];
    if (primaryResult.status === "fulfilled") {
      setPrimaryData(primaryResult.value);
    } else {
      setPrimaryData(null);
      messages.push(`${cityName} adatai nem tölthetők be.`);
    }

    if (otherResult.status === "fulfilled") {
      setOtherData(otherResult.value);
    } else {
      setOtherData(null);
      messages.push(`${otherCityName} adatai nem tölthetők be.`);
    }

    setPrimaryShiftData(primaryShiftResult.status === "fulfilled" ? primaryShiftResult.value : null);
    setOtherShiftData(otherShiftResult.status === "fulfilled" ? otherShiftResult.value : null);

    if (messages.length === 2) {
      const reason = primaryResult.status === "rejected"
        ? primaryResult.reason
        : otherResult.status === "rejected"
          ? otherResult.reason
          : null;
      setError(reason?.message || "Az üzleti adatok nem tölthetők be.");
    } else if (messages.length === 1) {
      setError(`${messages[0]} A másik üzlet adatai ettől még láthatók.`);
    }

    setLoading(false);
  }, [applied, cityName, locationCode, otherCityName, otherLocationCode]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const modalOpen = filtersOpen || Boolean(deleteTarget) || Boolean(imagePreview) || shopWorkflowMode !== null;
    if (!modalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [deleteTarget, filtersOpen, imagePreview, shopWorkflowMode]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[data-allin-filter-date-picker="open"], [data-allin-filter-select="open"]')) return;
      if (imagePreview) setImagePreview(null);
      else if (shopWorkflowMode) setShopWorkflowMode(null);
      else if (deleteTarget && !deleteSaving) setDeleteTarget(null);
      else if (filtersOpen) setFiltersOpen(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [deleteSaving, deleteTarget, filtersOpen, imagePreview, shopWorkflowMode]);

  const stores = useMemo<StoreDataset[]>(() => [
    {
      key: "primary",
      cityName,
      locationName,
      data: primaryData,
      shiftData: primaryShiftData,
    },
    {
      key: "other",
      cityName: otherCityName,
      locationName: otherLocationName,
      data: otherData,
      shiftData: otherShiftData,
    },
  ], [cityName, locationName, otherCityName, otherData, otherLocationName, otherShiftData, primaryData, primaryShiftData]);

  const scopedStores = useMemo(() => {
    if (scope === "all") return stores;
    return stores.filter((store) => store.key === scope);
  }, [scope, stores]);

  const scopedData = useMemo(() => scopedStores.map((store) => store.data), [scopedStores]);
  const summary = useMemo(() => combineSummaries(scopedData, "summary"), [scopedData]);
  const previousSummary = useMemo(() => combineSummaries(scopedData, "previousSummary"), [scopedData]);
  const networkRevenue = numberValue(primaryData?.summary.revenue) + numberValue(otherData?.summary.revenue);
  const showCreditRowsInEventLog = applied.saleType === "credit" || applied.paymentStatus === "credit";
  const scopeLabel = scope === "all" ? "Mindkét üzlet" : scope === "primary" ? cityName : otherCityName;
  const periodLabel = applied.from === applied.to
    ? shortDate(applied.from)
    : `${shortDate(applied.from)} – ${shortDate(applied.to)}`;
  const marginHint = summary.costMissingQty > 0
    ? `${integer(summary.costMissingQty)} db terméknél nincs vételár-adat`
    : summary.costFallbackQty > 0
      ? `${integer(summary.costFallbackQty)} db jelenlegi vételárral becsülve`
      : "TVA nélkül, eladáskori vételár alapján";

  const filterOptions = useMemo(() => ({
    employees: uniqueOptions([
      ...(primaryData?.filterOptions.employees || []),
      ...(otherData?.filterOptions.employees || []),
    ]),
    brands: uniqueOptions([
      ...(primaryData?.filterOptions.brands || []),
      ...(otherData?.filterOptions.brands || []),
    ]),
    categories: uniqueOptions([
      ...(primaryData?.filterOptions.categories || []),
      ...(otherData?.filterOptions.categories || []),
    ]),
  }), [otherData, primaryData]);

  const activeAdvancedFilterCount = [
    applied.employee,
    applied.paymentStatus,
    applied.saleType,
    applied.brand,
    applied.category,
    applied.snCod,
    applied.search,
  ].filter(Boolean).length + (preset === "custom" ? 1 : 0);

  const employees = useMemo<EmployeeRow[]>(() => {
    return scopedStores
      .flatMap((store) => (store.data?.employees || []).map((employee) => ({
        ...employee,
        storeKey: store.key,
        storeName: store.cityName,
      })))
      .sort((a, b) => numberValue(b.revenue) - numberValue(a.revenue));
  }, [scopedStores]);

  const recentSales = useMemo<MobileSale[]>(() => {
    return scopedStores
      .flatMap((store) => (store.data?.recentSales || []).map((sale) => ({
        ...sale,
        storeKey: store.key,
        storeName: store.cityName,
        locationName: store.locationName,
      })))
      .filter((sale) =>
        showCreditRowsInEventLog
        || isPaymentSettlement(sale)
        || String(sale.saleType || "").toLowerCase() !== "credit"
      )
      .sort((a, b) => {
        const aTime = new Date(a.soldAt || 0).getTime();
        const bTime = new Date(b.soldAt || 0).getTime();
        return bTime - aTime;
      });
  }, [scopedStores, showCreditRowsInEventLog]);

  const brands = useMemo(() => mergeRankings(scopedData, "brands"), [scopedData]);
  const categories = useMemo(() => mergeRankings(scopedData, "categories"), [scopedData]);
  const products = useMemo(() => mergeRankings(scopedData, "products"), [scopedData]);

  const paymentTotals = useMemo(() => {
    const map = new Map<string, { method: string; label: string; amount: number }>();
    scopedData.forEach((dataset) => {
      (dataset?.payments || []).forEach((item) => {
        const key = String(item.method || item.label || "unknown");
        const previous = map.get(key);
        map.set(key, {
          method: key,
          label: item.label || previous?.label || key,
          amount: numberValue(previous?.amount) + numberValue(item.amount),
        });
      });
    });
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [scopedData]);

  const visibleEmployees = showAllEmployees ? employees : employees.slice(0, 6);
  const visibleSales = showAllSales ? recentSales : recentSales.slice(0, 12);
  const maxEmployeeRevenue = Math.max(1, ...employees.map((item) => numberValue(item.revenue)));

  function applyPreset(nextPreset: Exclude<PeriodPreset, "custom">) {
    const dates = presetDates(nextPreset);
    const next = { ...draft, ...dates };
    setPreset(nextPreset);
    setDraft(next);
    setApplied(next);
    setFilterError("");
    setShowAllSales(false);
  }

  function applyInstantFilter(patch: Partial<FilterState>) {
    const next: FilterState = { ...draft, ...patch };
    if (!next.from || !next.to) {
      setFilterError("Az időszak kezdete és vége kötelező.");
      return;
    }
    if (next.from > next.to) {
      setFilterError("A kezdő dátum nem lehet későbbi a záró dátumnál.");
      return;
    }
    setDraft(next);
    setApplied({
      ...next,
      snCod: next.snCod.trim(),
      search: next.search.trim(),
    });
    setPreset(detectPreset(next.from, next.to));
    setFilterError("");
    setShowAllSales(false);
  }

  function applyTextFilters() {
    applyInstantFilter({
      snCod: draft.snCod.trim(),
      search: draft.search.trim(),
    });
  }

  useEffect(() => {
    const nextSnCod = draft.snCod.trim();
    const nextSearch = draft.search.trim();

    if (nextSnCod === applied.snCod && nextSearch === applied.search) return;

    const timer = window.setTimeout(() => {
      setApplied((current) => ({
        ...current,
        snCod: nextSnCod,
        search: nextSearch,
      }));
      setPreset("custom");
      setFilterError("");
      setShowAllSales(false);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [draft.snCod, draft.search, applied.snCod, applied.search]);

  function resetFilters() {
    const dates = presetDates("today");
    const next: FilterState = {
      from: dates.from,
      to: dates.to,
      employee: "",
      paymentStatus: "",
      saleType: "",
      brand: "",
      category: "",
      snCod: "",
      search: "",
    };
    setPreset("today");
    setDraft(next);
    setApplied(next);
    setFilterError("");
    setShowAllSales(false);
  }

  async function deleteSaleLine(mode: AifAdminShopSaleLineDeleteMode) {
    if (!deleteTarget || deleteSaving) return;
    setDeleteSaving(true);
    setError("");
    try {
      await apiAifAdminDeleteShopSaleLine(deleteTarget.sale.lineId, mode);
      setDeleteTarget(null);
      await load();
    } catch (deleteError: any) {
      setError(deleteError?.message || "Az eladási sor törlése nem sikerült.");
    } finally {
      setDeleteSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#5a6575] via-[#505b6b] to-[#454f5e] text-white">
      <div className="mx-auto w-full max-w-[760px] pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <header className="sticky top-0 z-40 border-b border-white/12 bg-[#2d394b]/96 px-3 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] shadow-[0_14px_34px_rgba(15,23,42,0.28)] backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#8ce7e2]/34 bg-[#2a8d8b]/22 text-[#d7fffd]">
              <Building2 size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[9px] uppercase tracking-[0.16em] text-[#bff8f5]/58">Vezetői eladások</p>
              <h1 className="mt-0.5 truncate text-lg leading-tight text-white">AllInFashion</h1>
              <p className="mt-0.5 truncate text-[11px] text-white/48">{periodLabel} • {actor}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => { setFilterError(""); setFiltersOpen(true); }}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/14 bg-white/[0.055] text-white active:scale-[0.97]"
                aria-label="Szűrők"
              >
                <Filter size={17} />
                {activeAdvancedFilterCount > 0 ? (
                  <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border border-[#2d394b] bg-[#2a8d8b] px-1 text-[9px] text-white">
                    {activeAdvancedFilterCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => void load()}
                disabled={loading}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/14 bg-white/[0.055] text-white active:scale-[0.97] disabled:opacity-45"
                aria-label="Frissítés"
              >
                <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              </button>
              <button
                type="button"
                onClick={() => { window.location.hash = "#home"; }}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/14 bg-white/[0.055] text-white active:scale-[0.97]"
                aria-label="Kezdőlap"
              >
                <Home size={17} />
              </button>
            </div>
          </div>

          <div className="mt-3 flex w-full gap-1.5 pb-0.5">
            {([
              ["today", "Ma"],
              ["yesterday", "Tegnap"],
              ["last7", "7 nap"],
              ["month", "Hónap"],
              ["lastMonth", "Előző hónap"],
            ] as Array<[Exclude<PeriodPreset, "custom">, string]>).map(([value, label], index, items) => (
              <button
                key={value}
                type="button"
                onClick={() => applyPreset(value)}
                className={`h-9 min-w-0 rounded-xl border px-3 text-[11px] transition active:scale-[0.98] ${
                  index === items.length - 1 ? "flex-1" : "shrink-0"
                } ${
                  preset === value
                    ? "border-[#8ce7e2]/44 bg-[#2a8d8b] text-white"
                    : "border-white/12 bg-white/[0.045] text-white/58"
                }`}
              >
                <span className="whitespace-nowrap">{label}</span>
              </button>
            ))}
          </div>
        </header>

        <div className="space-y-3 px-3 py-3">
          {error ? (
            <div className="rounded-2xl border border-rose-200/28 bg-rose-500/14 px-3.5 py-3 text-sm leading-relaxed text-rose-50">
              {error}
            </div>
          ) : null}

          <section className="overflow-hidden rounded-[24px] border border-[#9be9e5]/30 bg-gradient-to-br from-[#227c72] via-[#2d6968] to-[#344154] p-4 shadow-[0_18px_42px_rgba(15,23,42,0.24)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#d7fffd]/62">{scopeLabel} forgalma • hitel nélkül</p>
                <p className="mt-2 break-words text-[clamp(1.75rem,8.7vw,2.5rem)] leading-none tracking-tight text-white">{money(summary.revenue)}</p>
              </div>
              <DeltaPill current={summary.revenue} previous={previousSummary.revenue} />
            </div>
            <div className="mt-4 grid grid-cols-2 divide-x divide-white/14 rounded-2xl border border-white/12 bg-black/10 py-3 text-center">
              <div className="min-w-0 px-2">
                <p className="text-[9px] uppercase tracking-[0.09em] text-white/45">Eladás</p>
                <p className="mt-1 truncate text-base text-white">{integer(summary.transactions)}</p>
              </div>
              <div className="min-w-0 px-2">
                <p className="text-[9px] uppercase tracking-[0.09em] text-white/45">Darab</p>
                <p className="mt-1 truncate text-base text-white">{integer(summary.itemsSold)}</p>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-end justify-between gap-3 px-0.5">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Üzletek összehasonlítása</p>
                <h2 className="mt-0.5 text-base text-white">Melyik üzlet mennyit árult?</h2>
              </div>
              <button
                type="button"
                onClick={() => setScope("all")}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] ${scope === "all" ? "border-[#8ce7e2]/40 bg-[#2a8d8b] text-white" : "border-white/12 bg-white/[0.04] text-white/52"}`}
              >
                Mindkettő
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <StorePerformanceCard
                cityName={cityName}
                locationName={locationName}
                data={primaryData}
                shiftData={primaryShiftData}
                totalRevenue={networkRevenue}
                active={scope === "primary"}
                onClick={() => setScope((current) => current === "primary" ? "all" : "primary")}
              />
              <StorePerformanceCard
                cityName={otherCityName}
                locationName={otherLocationName}
                data={otherData}
                shiftData={otherShiftData}
                totalRevenue={networkRevenue}
                active={scope === "other"}
                onClick={() => setScope((current) => current === "other" ? "all" : "other")}
              />
            </div>
          </section>

          {stores.some((store) => {
            const accepted = (store.shiftData?.handovers || []).some((handover) => String(handover.status || "").toLowerCase() === "accepted");
            return Boolean(store.shiftData?.dayClosure || accepted);
          }) ? (
            <section className="grid gap-1.5">
              {stores.map((store) => {
                const closure = store.shiftData?.dayClosure || null;
                const acceptedHandovers = [...(store.shiftData?.handovers || [])]
                  .filter((handover) => String(handover.status || "").toLowerCase() === "accepted")
                  .sort((a, b) => {
                    const aTime = new Date(a.acceptedAt || a.createdAt || a.cutoffAt || 0).getTime();
                    const bTime = new Date(b.acceptedAt || b.createdAt || b.cutoffAt || 0).getTime();
                    return bTime - aTime;
                  });
                const handover = acceptedHandovers[0] || null;
                const closureAt = closure?.closedAt || closure?.createdAt || null;
                const handoverAt = handover?.acceptedAt || handover?.createdAt || handover?.cutoffAt || null;
                const closureSnapshot = (closure?.snapshot || {}) as Record<string, any>;
                const closureCashBalance = (closureSnapshot.cashBalance || {}) as Record<string, any>;
                const closureAtMs = closureAt ? new Date(closureAt).getTime() : Number.POSITIVE_INFINITY;
                const closureOpeningHandover = acceptedHandovers.find((item) => {
                  const value = item.acceptedAt || item.createdAt || item.cutoffAt || null;
                  if (!value) return false;
                  const at = new Date(value).getTime();
                  return Number.isFinite(at) && at <= closureAtMs;
                }) || null;
                const closureOpeningCash = numberValue(
                  closureOpeningHandover?.countedCash
                    ?? closureOpeningHandover?.expectedCash
                    ?? closureCashBalance.baselineCash
                    ?? closureSnapshot.openingCash
                    ?? 0,
                );
                const handoverOpeningCash = numberValue(handover?.snapshot?.openingCash ?? 0);

                if (!closure && !handover) return null;

                return (
                  <div key={`${store.key}-day-status`} className="grid gap-1.5">
                    {closure ? (
                      <div className="relative overflow-hidden rounded-[16px] border border-white/45 bg-[#E21C2A] px-3 py-2.5 shadow-[0_8px_20px_rgba(226,28,42,0.18)]">
                        <span className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/32 bg-black/10 text-white"><CheckCircle2 size={15} /></span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[8px] uppercase tracking-[0.13em] text-white/64">{store.cityName} • napzárás</p>
                            <p className="mt-0.5 truncate text-[13px] text-white">Üzlet lezárva</p>
                          </div>
                        </div>
                        <div className="mt-2 grid grid-cols-[72px_minmax(0,1fr)] gap-1.5 border-t border-white/15 pt-2">
                          <div className="rounded-lg bg-black/10 px-2 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.1em] text-white/55">Idő</p>
                            <p className="mt-0.5 text-[10px] text-white">{timeOnly(closureAt)}</p>
                          </div>
                          <div className="min-w-0 rounded-lg bg-black/10 px-2 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.1em] text-white/55">Lezárta</p>
                            <p className="mt-0.5 truncate text-[10px] text-white" title={closure.actor || "-"}>{closure.actor || "-"}</p>
                          </div>
                        </div>
                        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                          <div className="min-w-0 rounded-lg border border-white/14 bg-black/10 px-1.5 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.08em] text-white/52">Kezdő kassza</p>
                            <p className="mt-0.5 truncate text-[9px] text-white" title={money(closureOpeningCash)}>{money(closureOpeningCash)}</p>
                          </div>
                          <div className="min-w-0 rounded-lg border border-white/14 bg-black/10 px-1.5 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.08em] text-white/52">Záró kassza</p>
                            <p className="mt-0.5 truncate text-[9px] text-white" title={money(closure.countedCash)}>{money(closure.countedCash)}</p>
                          </div>
                          <div className="min-w-0 rounded-lg border border-white/14 bg-black/10 px-1.5 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.08em] text-white/52">Eltérés</p>
                            <p className="mt-0.5 truncate text-[9px] text-white" title={money(closure.cashDifference)}>{money(closure.cashDifference)}</p>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {handover ? (
                      <div className="relative overflow-hidden rounded-[16px] border border-[#8ce7e2]/46 bg-[#2a8d8b] px-3 py-2.5 shadow-[0_8px_20px_rgba(42,141,139,0.18)]">
                        <span className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#d7fffd]/70 to-transparent" />
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/26 bg-black/10 text-white"><WalletCards size={15} /></span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[8px] uppercase tracking-[0.13em] text-[#e8fffd]/64">{store.cityName} • műszakátadás • {acceptedHandovers.length}</p>
                            <p className="mt-0.5 truncate text-[13px] text-white">{handover.fromActor || "-"} → {handover.toActor || "-"}</p>
                          </div>
                        </div>
                        <div className="mt-2 grid grid-cols-[72px_minmax(0,1fr)] gap-1.5 border-t border-white/14 pt-2">
                          <div className="rounded-lg bg-black/10 px-2 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.1em] text-[#e8fffd]/55">Idő</p>
                            <p className="mt-0.5 text-[10px] text-white">{timeOnly(handoverAt)}</p>
                          </div>
                          <div className="min-w-0 rounded-lg bg-black/10 px-2 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.1em] text-[#e8fffd]/55">Átvette</p>
                            <p className="mt-0.5 truncate text-[10px] text-white" title={handover.acceptedBy || handover.toActor || "-"}>{handover.acceptedBy || handover.toActor || "-"}</p>
                          </div>
                        </div>
                        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                          <div className="min-w-0 rounded-lg border border-white/13 bg-black/10 px-1.5 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.08em] text-[#e8fffd]/52">Kezdő kassza</p>
                            <p className="mt-0.5 truncate text-[9px] text-white" title={money(handoverOpeningCash)}>{money(handoverOpeningCash)}</p>
                          </div>
                          <div className="min-w-0 rounded-lg border border-white/13 bg-black/10 px-1.5 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.08em] text-[#e8fffd]/52">Kassza</p>
                            <p className="mt-0.5 truncate text-[9px] text-white" title={money(handover.countedCash ?? handover.expectedCash ?? 0)}>{money(handover.countedCash ?? handover.expectedCash ?? 0)}</p>
                          </div>
                          <div className="min-w-0 rounded-lg border border-white/13 bg-black/10 px-1.5 py-1.5 text-center">
                            <p className="text-[7px] uppercase tracking-[0.08em] text-[#e8fffd]/52">Eltérés</p>
                            <p className="mt-0.5 truncate text-[9px] text-white" title={money(handover.cashDifference || 0)}>{money(handover.cashDifference || 0)}</p>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </section>
          ) : null}

          <section className={`${panel} p-3.5`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Üzleti felügyelet</p>
                <h2 className="mt-0.5 text-base text-white">Foglalások, visszáru, kassza</h2>
              </div>
              <WalletCards size={18} className="text-[#8ee6e2]" />
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-1.5">
              {[
                { key: "reservations" as const, label: "Félretett", icon: Bookmark },
                { key: "returns" as const, label: "Visszáru", icon: RotateCcw },
                { key: "shifts" as const, label: "Műszakátadás", icon: WalletCards },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setShopWorkflowMode(item.key)}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/12 px-3 text-xs text-[#d7fffd] active:scale-[0.98]"
                  >
                    <Icon size={15} /> {item.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShiftRepairOpen(true)}
                className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/70 bg-[#E21C2A] px-3 text-xs text-white shadow-[0_8px_18px_rgba(226,28,42,0.30)] transition hover:bg-[#C91522] active:scale-[0.98]"
              >
                <Wrench size={15} /> Műszak javítás
              </button>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-2.5">
            <KpiCard
              label="Fizetve"
              value={compactMoney(summary.paidTotal)}
              hint="Rögzített befizetés"
              icon={CircleDollarSign}
              tone="success"
            />
            <KpiCard
              label="Kintlévőség"
              value={compactMoney(summary.unpaidTotal)}
              hint={`${integer(summary.unpaidSales)} nyitott fizetés • koppints a hiteles sorokhoz`}
              icon={WalletCards}
              tone={summary.unpaidTotal > 0 ? "danger" : "normal"}
              onClick={() => applyInstantFilter({ paymentStatus: "credit", saleType: "credit" })}
              actionLabel={applied.paymentStatus === "credit" && applied.saleType === "credit" ? "Aktív" : "Hitel"}
            />
            <KpiCard
              label="Kedvezmény"
              value={compactMoney(summary.discountTotal)}
              hint={`${summary.salesBeforeDiscount > 0 ? (summary.discountTotal / summary.salesBeforeDiscount * 100).toFixed(1) : "0.0"}% a listaárból`}
              icon={Percent}
              tone={summary.discountTotal > 0 ? "warning" : "normal"}
            />
            <KpiCard
              label="Becsült árrés"
              value={marginView === "percent" ? `${summary.grossMargin.toFixed(1)}%` : compactMoney(summary.grossProfit)}
              hint={marginHint}
              icon={TrendingUp}
              tone="success"
              onClick={() => setMarginView((current) => current === "percent" ? "money" : "percent")}
              actionLabel={marginView === "percent" ? "RON" : "%"}
            />
          </section>

          <section className={`${panel} overflow-hidden`}>
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Csapat</p>
                <h2 className="mt-0.5 text-base text-white">Ki mennyit adott el? • hitel nélkül</h2>
              </div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 text-[#bff8f5]">
                <UsersRound size={17} />
              </span>
            </div>

            <div className="divide-y divide-white/8">
              {visibleEmployees.map((item, index) => {
                const revenue = numberValue(item.revenue);
                return (
                  <div key={`${item.storeKey}-${item.actor}-${index}`} className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-white/12 bg-[#293649] text-sm text-[#bff8f5]">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="min-w-0 flex-1 truncate text-sm text-white">{item.actor || "Névtelen eladó"}</p>
                          <span className="shrink-0 rounded-full border border-white/12 bg-white/[0.045] px-2 py-0.5 text-[9px] text-white/52">{item.storeName}</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#253143]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#2a8d8b] to-[#6ee7df]"
                            style={{ width: `${Math.max(revenue > 0 ? 4 : 0, revenue / maxEmployeeRevenue * 100)}%` }}
                          />
                        </div>
                        <p className="mt-1.5 text-[10px] text-white/42">
                          {integer(item.transactions)} eladás • {integer(item.itemsSold)} db
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-sm text-white">{compactMoney(revenue)}</p>
                    </div>
                  </div>
                );
              })}

              {!employees.length ? (
                <div className="px-4 py-9 text-center text-xs text-white/42">Nincs eladói teljesítményadat ebben az időszakban.</div>
              ) : null}
            </div>

            {employees.length > 6 ? (
              <button
                type="button"
                onClick={() => setShowAllEmployees((current) => !current)}
                className="flex w-full items-center justify-center gap-2 border-t border-white/10 bg-[#2d394b] px-4 py-3 text-xs text-[#bff8f5] active:bg-[#334256]"
              >
                {showAllEmployees ? "Kevesebb eladó" : `Minden eladó (${employees.length})`}
                <ChevronDown size={14} className={showAllEmployees ? "rotate-180" : ""} />
              </button>
            ) : null}
          </section>

          <section className={`${panel} overflow-hidden`}>
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Eladási napló</p>
                <h2 className="mt-0.5 text-base text-white">Eladott termékek és fizetési események</h2>
              </div>
              <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[10px] text-white/52">{recentSales.length} sor</span>
            </div>

            <div className="space-y-2 p-2.5">
              {visibleSales.map((sale) => {
                const settlement = isPaymentSettlement(sale);
                const isExchange = !settlement && (sale.recordType === "exchange" || sale.saleType === "exchange");
                const returnOnly = sale.exchangeReturnOnly === true;
                const exchangeId = String(sale.exchangeId || sale.saleId || "");
                const storeCode = sale.storeKey === "primary" ? locationCode : otherLocationCode;
                const key = `${storeCode}:${exchangeId}:${sale.lineId}`;
                const panelId = `mobile-exchange-${sale.storeKey}-${sale.lineId}`;
                const expanded = isExchange && expandedExchangeKey === key;
                const difference = numberValue(sale.exchangeDifference ?? sale.total);
                return (
                <article
                  key={`${sale.storeKey}-${sale.lineId}`}
                  className={`rounded-[20px] border p-3 shadow-[0_8px_22px_rgba(15,23,42,0.14)] ${
                    settlement
                      ? "border-[#9bc8ff]/28 bg-[#2d455d]"
                      : "border-white/11 bg-[#2a3648]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[10px] text-white/44">
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <Store size={12} className="shrink-0 text-[#8ee6e2]" />
                      <span className="truncate">{sale.storeName}</span>
                    </span>
                    <span className="shrink-0">{dateTime(sale.soldAt)}</span>
                  </div>
                  {settlement && sale.originalSoldAt ? (
                    <div className="mt-1 flex items-center justify-between gap-3 text-[9px] text-[#cfe5ff]/64">
                      <span>Korábbi vásárlás fizetése</span>
                      <span className="shrink-0">Eladás: {dateTime(sale.originalSoldAt)}</span>
                    </div>
                  ) : null}

                  <div className="mt-2.5 flex items-start gap-3">
                    <SaleImage
                      src={sale.imageUrl}
                      alt={sale.productTitle || sale.saleNumber}
                      onOpen={() => {
                        if (sale.imageUrl) setImagePreview({ src: sale.imageUrl, alt: sale.productTitle || sale.saleNumber });
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[14px] leading-snug text-white">{sale.productTitle || "Nincs mentett terméknév"}</p>
                      <p className="mt-1 line-clamp-1 text-[10px] text-white/46">
                        {[sale.brandName, sale.subcategoryName, sale.colorName, sale.size].filter(Boolean).join(" • ") || "Nincs további termékadat"}
                      </p>
                      <p className="mt-1 line-clamp-1 text-[10px] text-[#9be9e5]/64">
                        {[sale.productCode ? `Kód: ${sale.productCode}` : "", sale.barcode ? `Vonalkód: ${sale.barcode}` : ""].filter(Boolean).join(" • ")}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-flex min-w-10 justify-center rounded-xl border border-[#7bd7d4]/24 bg-[#2a8d8b]/14 px-2 py-1.5 text-sm text-[#d5fffd]">{integer(sale.quantity)} db</span>
                      <p className={`mt-2 text-sm ${settlement ? "text-[#d9ecff]" : "text-white"}`}>
                        {money(settlement ? sale.settlementAmount : sale.lineTotal)}
                      </p>
                      {settlement ? <p className="mt-1 text-[9px] text-white/38">fizetési esemény</p> : null}
                    </div>
                  </div>

                  <div className="mt-3 overflow-hidden rounded-2xl border border-white/8 bg-[#263244] text-[10px]">
                    <div className="flex min-w-0 items-center justify-between gap-4 px-3 py-2.5">
                      <span className="shrink-0 text-white/42">Kliens</span>
                      <span className={`min-w-0 flex-1 truncate text-right ${sale.customerName ? "text-white/86" : "text-white/48"}`}>
                        {sale.customerName || "Nincs kliens"}
                      </span>
                    </div>
                    <div className="flex min-w-0 items-center justify-between gap-4 border-t border-white/7 px-3 py-2.5">
                      <span className="shrink-0 text-white/42">Eladó</span>
                      <span className="min-w-0 flex-1 truncate text-right text-white/86">{sale.actor || "-"}</span>
                    </div>
                    <div className="flex min-w-0 items-center justify-between gap-4 border-t border-white/7 px-3 py-2">
                      <span className="shrink-0 text-white/34">Bizonylat</span>
                      <span className="min-w-0 flex-1 truncate text-right text-white/62">{sale.saleNumber}</span>
                    </div>
                    <div className="flex min-w-0 items-center justify-between gap-4 border-t border-white/7 px-3 py-2">
                      <span className="shrink-0 text-white/50">{isExchange ? "Esemény" : "Eladás típusa"}</span>
                      {isExchange ? (
                        <AllInTransactionToggle returnOnly={returnOnly} expanded={expanded} panelId={panelId}
                          onToggle={() => setExpandedExchangeKey(expanded ? null : key)} />
                      ) : (
                        <span className={`min-w-0 flex-1 text-right ${sale.saleType === "credit" ? "" : "truncate"}`}>
                          <span className={`inline-flex rounded-full border px-2 py-1 text-[9px] ${
                            settlement
                              ? "border-[#9bc8ff]/42 bg-[#3978b9]/18 text-[#d9ecff]"
                              : saleTypeBadge(sale.saleType, sale.balanceDue)
                          }`}>
                            {settlement ? "Korábbi vásárlás fizetése" : saleTypeDisplayLabel(sale.saleType, sale.balanceDue)}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {sale.cashCardPayment ? <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#d7fffd]"><span className="text-white/50">Bizonylat:</span><span className="inline-flex items-center gap-1"><Banknote size={13}/>{money(sale.cashCardPayment.cash)}</span><span className="inline-flex items-center gap-1"><CreditCard size={13} className="text-[#9bc8ff]"/>{money(sale.cashCardPayment.card)}</span></div>:null}
                  {(numberValue(sale.balanceDue) > 0 || numberValue(sale.lineDiscountAmount) > 0) ? (
                    <div className="mt-2.5 flex flex-wrap gap-2 text-[10px]">
                      {numberValue(sale.balanceDue) > 0 ? (
                        <span className="rounded-full border border-rose-200/25 bg-rose-500/14 px-2.5 py-1 text-rose-50">Hátralévő: {money(sale.balanceDue)}</span>
                      ) : null}
                      {numberValue(sale.lineDiscountAmount) > 0 ? (
                        <span className="rounded-full border border-amber-200/25 bg-amber-400/12 px-2.5 py-1 text-amber-50">Kedvezmény: {money(sale.lineDiscountAmount)}</span>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/8 pt-3">
                    <div className="flex min-w-0 flex-wrap gap-1.5">
                      {isExchange ? (
                        <span className="text-xs text-white/80">{exchangeDifferenceLabel(difference, returnOnly)}</span>
                      ) : settlement ? (
                        <span className="rounded-full border border-[#9bc8ff]/40 bg-[#3978b9]/16 px-2 py-1 text-[9px] text-[#d9ecff]">
                          Fizetési esemény
                        </span>
                      ) : (
                        <span className={`rounded-full border px-2 py-1 text-[9px] ${statusBadge(sale.status)}`}>{saleStatusLabel(sale.status)}</span>
                      )}
                      {!isExchange && (() => {
                        const method = String(
                          (sale as MobileSale & { paymentMethod?: string | null }).paymentMethod
                            || sale.settlementMethod
                            || ""
                        ).trim().toLowerCase();

                        if (sale.paymentStatus === "paid" && method) {
                          return sale.cashCardPayment ? <span className="inline-flex" title={`Bizonylat: KP ${money(sale.cashCardPayment.cash)} + kártya ${money(sale.cashCardPayment.card)}`}><PaymentMethodIcon method="cash_card" compact /></span> : <PaymentMethodIcon method={method} compact />;
                        }

                        return (
                          <span className={`rounded-full border px-2 py-1 text-[9px] ${paymentBadge(sale.paymentStatus)}`}>
                            {paymentLabel(sale.paymentStatus)}
                          </span>
                        );
                      })()}
                    </div>
                    {settlement ? (
                      <span className="inline-flex min-h-9 shrink-0 items-center rounded-xl border border-[#9bc8ff]/30 bg-[#3978b9]/14 px-3 text-[10px] text-[#d9ecff]">
                        Készletmozgás: 0 db
                      </span>
                    ) : isExchange ? (
                      <span className="shrink-0 text-sm font-medium tabular-nums text-[#bdf8f5]">{money(Math.abs(difference))}</span>
                    ) : sale.deletable !== false ? (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ sale })}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/70 bg-[#E21C2A] px-3 text-[11px] text-white transition hover:bg-[#C91522] active:scale-[0.98]"
                      >
                        <Trash2 size={13} /> Törlés
                      </button>
                    ) : null}
                  </div>
                  {expanded ? (
                    <div className="mt-3" id={panelId} role="region" aria-label={returnOnly ? "Visszáru részletei" : "Csere részletei"}>
                      <AllInExchangeDetails key={key} locationCode={storeCode} exchangeId={exchangeId} returnOnly={returnOnly}
                        renderImage={(src, title) => <SaleImage src={src} alt={title} onOpen={() => {
                          if (src) setImagePreview({ src, alt: title });
                        }} />} />
                    </div>
                  ) : null}
                </article>
                );
              })}

              {!recentSales.length ? (
                <div className="px-3 py-10 text-center">
                  <ReceiptText className="mx-auto text-[#7bd7d4]/52" size={28} />
                  <p className="mt-2 text-sm text-white">Nincs eladási vagy fizetési esemény ebben az időszakban.</p>
                  <p className="mt-1 text-xs text-white/40">A kiválasztott üzlet és szűrés alapján nincs megjeleníthető termék- vagy fizetési esemény.</p>
                </div>
              ) : null}
            </div>

            {recentSales.length > 12 ? (
              <button
                type="button"
                onClick={() => setShowAllSales((current) => !current)}
                className="flex w-full items-center justify-center gap-2 border-t border-white/10 bg-[#2d394b] px-4 py-3 text-xs text-[#bff8f5] active:bg-[#334256]"
              >
                {showAllSales ? "Kevesebb eladás" : `Minden eladási sor (${recentSales.length})`}
                <ChevronDown size={14} className={showAllSales ? "rotate-180" : ""} />
              </button>
            ) : null}
          </section>

          <section className={`${panel} overflow-hidden`}>
            <button
              type="button"
              onClick={() => setDetailsOpen((current) => !current)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-white/[0.035]"
            >
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Másodlagos adatok</p>
                <h2 className="mt-0.5 text-base text-white">Fizetések és toplisták</h2>
              </div>
              <ChevronDown size={18} className={`text-white/48 transition ${detailsOpen ? "rotate-180" : ""}`} />
            </button>

            {detailsOpen ? (
              <div className="space-y-3 border-t border-white/10 p-3">
                <div className="rounded-2xl border border-white/10 bg-[#2b3749] p-3.5">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-white/46">Fizetési megoszlás</p>
                  <div className="mt-3 space-y-2">
                    {paymentTotals.slice(0, 8).map((item) => (
                      <div key={item.method} className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.035] px-3 py-2.5 text-xs">
                        <span className="flex min-w-0 items-center gap-2 text-white/68">
                          <PaymentMethodIcon method={item.method} compact />
                          <span className="min-w-0 truncate">{item.label}</span>
                        </span>
                        <span className="shrink-0 text-white">{money(item.amount)}</span>
                      </div>
                    ))}
                    {!paymentTotals.length ? <p className="py-4 text-center text-xs text-white/40">Nincs rögzített fizetés.</p> : null}
                  </div>
                </div>
                <RankingList title="Márkák forgalom szerint • hitel nélkül" items={brands} mode="money" />
                <RankingList title="Alkategóriák darab szerint • hitel nélkül" items={categories} mode="qty" />
                <RankingList title="Top termékek forgalom szerint • hitel nélkül" items={products} mode="money" />
              </div>
            ) : null}
          </section>

          <section className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setScope("all")}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-[#8ce7e2]/30 bg-[#2a8d8b] px-3 text-xs text-white active:scale-[0.98]"
            >
              <Store size={15} /> Mindkét üzlet
            </button>
            <button
              type="button"
              onClick={() => { window.location.hash = "#home"; }}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/14 bg-[#344154] px-3 text-xs text-white active:scale-[0.98]"
            >
              <ArrowLeft size={15} /> Kezdőlap
            </button>
          </section>
        </div>
      </div>

      <AllInAdminShopWorkflows
        open={shopWorkflowMode !== null}
        initialMode={shopWorkflowMode || "reservations"}
        actor={actor}
        onClose={() => setShopWorkflowMode(null)}
      />

      <AllInAdminShiftRepair
        open={shiftRepairOpen}
        actor={actor}
        locations={[
          { code: locationCode, name: locationName, cityName },
          { code: otherLocationCode, name: otherLocationName, cityName: otherCityName },
        ]}
        initialLocationCode={scope === "primary" ? locationCode : scope === "other" ? otherLocationCode : ""}
        onClose={() => setShiftRepairOpen(false)}
        onRepaired={() => load()}
      />

      {filtersOpen ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/72 p-3 backdrop-blur-sm"
          onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
            if (event.currentTarget === event.target) setFiltersOpen(false);
          }}
        >
          <section className="max-h-[84dvh] w-[calc(100%-28px)] max-w-[356px] overflow-y-auto rounded-[24px] border border-white/18 bg-[#303c4f] shadow-[0_28px_90px_rgba(0,0,0,0.54)]">
            <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#303c4f]/96 px-3.5 py-3 backdrop-blur-xl">
              <div>
                <p className="text-[8px] uppercase tracking-[0.14em] text-white/42">Részletes szűrés</p>
                <h2 className="mt-0.5 text-[16px] text-white">Szűrés</h2>
              </div>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/14 bg-white/[0.05] text-white active:scale-[0.97]"
                aria-label="Bezárás"
              >
                <X size={17} />
              </button>
            </header>

            <div className="space-y-2 p-2.5">
              {filterError ? (
                <div className="rounded-xl border border-rose-200/28 bg-rose-500/14 px-3 py-2 text-[12px] text-rose-50">{filterError}</div>
              ) : null}

              <div className="rounded-2xl border border-white/10 bg-[#2b3749] p-2">
                <p className="mb-2 text-[8px] uppercase tracking-[0.12em] text-white/42">Időszak</p>
                <div className="grid min-w-0 grid-cols-2 gap-1.5">
                  <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                    Ettől
                    <FilterDatePicker
                      value={draft.from}
                      onChange={(value) => {
                        const nextTo = draft.to && draft.to < value ? value : draft.to;
                        applyInstantFilter({ from: value, to: nextTo });
                      }}
                      ariaLabel="Kezdő dátum"
                    />
                  </label>
                  <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                    Eddig
                    <FilterDatePicker
                      value={draft.to}
                      onChange={(value) => {
                        const nextFrom = draft.from && draft.from > value ? value : draft.from;
                        applyInstantFilter({ to: value, from: nextFrom });
                      }}
                      ariaLabel="Záró dátum"
                    />
                  </label>
                </div>
              </div>

              <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                Eladó
                <MobileSelect
                  value={draft.employee}
                  onChange={(value) => applyInstantFilter({ employee: value })}
                  options={[{ value: "", label: "Minden eladó" }, ...filterOptions.employees.map((value) => ({ value, label: value }))]}
                />
              </label>

              <div className="grid min-w-0 grid-cols-2 gap-1.5">
                <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                  Fizetés
                  <MobileSelect
                    value={draft.paymentStatus}
                    onChange={(value) => applyInstantFilter({ paymentStatus: value })}
                    options={[
                      { value: "", label: "Minden fizetés" },
                      { value: "paid", label: "Kifizetve" },
                      { value: "cash", label: "Készpénz (nem megosztott)", paymentIcon: "cash", indent: true },
                      { value: "card", label: "Kártya (nem megosztott)", paymentIcon: "card", indent: true },
                    { value: "cash_card", label: "Készpénz + Kártya", paymentIcon: "cash_card", indent: true },
                      { value: "partial", label: "Részben fizetve" },
                      { value: "unpaid", label: "Nincs fizetve" },
                      { value: "credit", label: "Hitel" },
                      { value: "exchange", label: "Csere" },
                    ]}
                  />
                </label>
                <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                  Típus
                  <MobileSelect
                    value={draft.saleType}
                    onChange={(value) => applyInstantFilter({ saleType: value })}
                    options={[
                      { value: "", label: "Minden eladás" },
                      { value: "sale", label: "Normál eladás" },
                      { value: "reservation", label: "Félretett" },
                      { value: "credit", label: "Hitel" },
                    ]}
                  />
                </label>
              </div>

              <div className="grid min-w-0 grid-cols-2 gap-1.5">
                <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                  Márka
                  <MobileSelect
                    value={draft.brand}
                    onChange={(value) => applyInstantFilter({ brand: value })}
                    options={[{ value: "", label: "Minden márka" }, ...filterOptions.brands.map((value) => ({ value, label: value }))]}
                  />
                </label>
                <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                  Alkategória
                  <MobileSelect
                    value={draft.category}
                    onChange={(value) => applyInstantFilter({ category: value })}
                    options={[{ value: "", label: "Minden alkategória" }, ...filterOptions.categories.map((value) => ({ value, label: value }))]}
                  />
                </label>
              </div>

              <div className="grid min-w-0 grid-cols-2 gap-1.5">
                <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                  S/N/COD
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 text-white/34" size={15} />
                    <input
                      className={`${inputClass} pl-9`}
                      value={draft.snCod}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, snCod: event.target.value })}
                      onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
                        if (event.key === "Enter") applyTextFilters();
                      }}
                      placeholder="CAM007"
                      autoComplete="off"
                    />
                  </div>
                </label>

                <label className="grid min-w-0 gap-1 text-[8px] uppercase tracking-[0.09em] text-white/46">
                  Keresés
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 text-white/34" size={15} />
                    <input
                      className={`${inputClass} pl-9`}
                      value={draft.search}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, search: event.target.value })}
                      onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
                        if (event.key === "Enter") applyTextFilters();
                      }}
                      placeholder="Kliens, termék..."
                    />
                  </div>
                </label>
              </div>
            </div>

            <footer className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-white/10 bg-[#293548]/98 px-2.5 py-2 backdrop-blur-xl">
              <span className="min-w-0 text-[9px] leading-tight text-white/42">
                A szűrés választás után azonnal frissül.
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="h-10 shrink-0 rounded-xl border border-white/14 bg-white/[0.05] px-3 text-[11px] text-white active:scale-[0.98]"
              >
                Alaphelyzet
              </button>
            </footer>
          </section>
        </div>
      ) : null}

      {deleteTarget ? (
        <div
          className="fixed inset-0 z-[260] flex items-end bg-slate-950/82 backdrop-blur-sm"
          onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
            if (event.currentTarget === event.target && !deleteSaving) setDeleteTarget(null);
          }}
        >
          <section className="w-full rounded-t-[28px] border-x border-t border-white/18 bg-[#303a4c] pb-[env(safe-area-inset-bottom)] shadow-[0_-30px_90px_rgba(0,0,0,0.58)]">
            <header className="flex items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#4b2834] to-[#303a4c] px-4 py-4">
              <div className="min-w-0">
                <p className="text-[9px] uppercase tracking-[0.14em] text-rose-100/58">Eladási sor törlése</p>
                <h3 className="mt-1 line-clamp-2 text-lg leading-snug text-white">{deleteTarget.sale.productTitle || deleteTarget.sale.saleNumber}</h3>
                <p className="mt-1 text-[11px] text-white/48">{deleteTarget.sale.storeName} • {dateTime(deleteTarget.sale.soldAt)} • {integer(deleteTarget.sale.quantity)} db</p>
              </div>
              <button
                type="button"
                disabled={deleteSaving}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/14 bg-white/[0.05] text-white disabled:opacity-45"
                aria-label="Bezárás"
              >
                <X size={18} />
              </button>
            </header>

            <div className="space-y-2.5 p-4">
              <p className="pb-1 text-sm text-white/72">Mit csináljon a rendszer a készlettel?</p>
              <button
                type="button"
                disabled={deleteSaving}
                onClick={() => void deleteSaleLine("restore_stock")}
                className="flex w-full items-start gap-3 rounded-2xl border border-[#9be9e5]/42 bg-[#2a8d8b] p-4 text-left text-white active:scale-[0.99] disabled:opacity-50"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/24 bg-black/10">
                  {deleteSaving ? <Loader2 size={19} className="animate-spin" /> : <RotateCcw size={19} />}
                </span>
                <span>
                  <strong className="block text-sm font-normal">Törlés + készlet visszaállítása</strong>
                  <span className="mt-1 block text-xs leading-relaxed text-white/72">{integer(deleteTarget.sale.quantity)} db visszakerül a(z) {deleteTarget.sale.locationName} készletébe.</span>
                </span>
              </button>

              <button
                type="button"
                disabled={deleteSaving}
                onClick={() => void deleteSaleLine("permanent")}
                className="flex w-full items-start gap-3 rounded-2xl border border-white/70 bg-[#E21C2A] p-4 text-left text-white transition hover:bg-[#C91522] active:scale-[0.99] disabled:opacity-50"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/24 bg-black/10">
                  {deleteSaving ? <Loader2 size={19} className="animate-spin" /> : <Trash2 size={19} />}
                </span>
                <span>
                  <strong className="block text-sm font-normal">Végleges törlés</strong>
                  <span className="mt-1 block text-xs leading-relaxed text-white/76">Az eladási sor eltűnik, a jelenlegi készlethez a rendszer nem nyúl.</span>
                </span>
              </button>

              <p className="rounded-xl border border-white/10 bg-[#273243] px-3 py-2.5 text-[11px] leading-relaxed text-white/48">
                Többtermékes bizonylatnál csak ez a terméksor törlődik. Az utolsó terméksor törlésekor maga a bizonylat is megszűnik.
              </p>
            </div>
          </section>
        </div>
      ) : null}

      {imagePreview ? (
        <div
          className="fixed inset-0 z-[300] grid place-items-center bg-slate-950/94 p-4 backdrop-blur-sm"
          onClick={() => setImagePreview(null)}
        >
          <button
            type="button"
            onClick={() => setImagePreview(null)}
            className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/18 bg-white/[0.08] text-white"
            aria-label="Bezárás"
          >
            <X size={20} />
          </button>
          <div className="w-full max-w-[560px]" onClick={(event: ReactMouseEvent<HTMLDivElement>) => event.stopPropagation()}>
            <div className="grid max-h-[72dvh] min-h-[260px] place-items-center overflow-hidden rounded-[24px] border border-white/16 bg-white p-3 shadow-2xl">
              <img src={imagePreview.src} alt={imagePreview.alt} className="max-h-[68dvh] max-w-full object-contain" />
            </div>
            <p className="mt-3 line-clamp-2 text-center text-sm text-white/72">{imagePreview.alt}</p>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="fixed inset-0 z-[180] grid place-items-center bg-slate-950/28 backdrop-blur-[2px]">
          <div className="flex items-center gap-3 rounded-2xl border border-white/18 bg-[#263348] px-5 py-4 shadow-2xl">
            <Loader2 className="animate-spin text-[#8ee6e2]" size={22} />
            <span className="text-sm text-white">Eladási adatok betöltése...</span>
          </div>
        </div>
      ) : null}
    </main>
  );
}
