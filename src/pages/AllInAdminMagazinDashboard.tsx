import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  BarChart3,
  Banknote,
  Bookmark,
  Boxes,
  CalendarDays,
  Check,
  CheckCircle2,
  CreditCard,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDollarSign,
  Clock3,
  Filter,
  Home,
  Landmark,
  Gift,
  Layers3,
  Loader2,
  Mail,
  MoreVertical,
  PackageCheck,
  Percent,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
  Tags,
  Trash2,
  RotateCcw,
  TrendingUp,
  UserRound,
  WalletCards,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  apiAifAdminDeleteShopSaleLine,
  apiAifShopSaleDetail,
  apiAifAdminCorrectedShopPaymentLines,
  type AifShopSaleDetailResponse,
  apiAifShopDailyAuditPdfUrl,
  apiAifDownloadShopDailyAuditExcel,
  apiAifAdminShopOverview,
  apiAifAdminCustomersOverview,
  type AifAdminCustomersOverviewResponse,
  apiAifCreateShopSaleLineNote,
  apiAifDeleteShopSaleLineNote,
  apiAifShopSaleLineNotes,
  apiAifShopShiftDayOverview,
  type AifAdminShopOverviewResponse,
  type AifShopShiftDayOverview,
  type AifAdminShopRankingItem,
  type AifAdminShopRecentSale,
  type AifAdminShopSaleLineDeleteMode,
  type AifShopSaleLineNoteThread,
} from "../lib/aif/api";
import AllInAdminShopWorkflows, { type AllInAdminShopWorkflowMode } from "./AllInAdminShopWorkflows";
import AllInAdminShiftRepair from "./AllInAdminShiftRepair";
import AllInSettlementAttribution, { SettlementActors } from "../components/AllInSettlementAttribution";


export type AllInAdminMagazinDashboardProps = {
  actor?: string;
  role?: "admin" | "shop";
  locationCode: string;
  locationName: string;
  cityName: string;
  otherCityHash: string;
  otherCityName: string;
};


type SelectOption = { value: string; label: string; paymentIcon?: "cash" | "card" | "bank_transfer" | "cash_card"; indent?: boolean };
type PeriodPreset = "today" | "yesterday" | "last7" | "month" | "lastMonth" | "custom";

const AIF_PDF_ICON = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/PDF.png";
const AIF_EXCEL_ICON = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/excel_icon_4.jpg";

const card = "rounded-[22px] border border-white/16 bg-gradient-to-br from-[#39475b] via-[#344154] to-[#303b4d] shadow-[0_16px_36px_rgba(15,23,42,0.20)]";
const button = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-3 text-xs text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45";
const neutralButton = `${button} border-white/18 bg-[#3a475a]/90 hover:border-[#8ce7e2]/28 hover:bg-[#445369]`;
const inputClass = "h-11 min-w-0 w-full rounded-[13px] border border-white/18 bg-gradient-to-b from-[#2d394b] to-[#293548] px-3 text-sm font-normal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] outline-none placeholder:text-white/38 transition hover:border-white/28 focus:border-[#7bd7d4]/65 focus:ring-2 focus:ring-[#7bd7d4]/15 [color-scheme:dark]";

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
    const from = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
    return { from, to: today };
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

function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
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

async function loadVoucherFinanceReport(options: {
  from: string; to: string; location: string; employee?: string;
}): Promise<VoucherFinanceReport> {
  const params = new URLSearchParams({ from: options.from, to: options.to, location: options.location });
  if (options.employee) params.set('employee', options.employee);
  const response = await fetch(`/api/aif/vouchers/finance-report?${params.toString()}`, {
    credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' },
  });
  const data: unknown = await response.json().catch(() => null);
  const payload = data as Partial<VoucherFinanceReport> & { error?: string } | null;
  if (!response.ok || !payload || payload.ok !== true) {
    throw new Error(String(payload?.error || `Az utalvány pénzügyi kimutatása nem érhető el (HTTP ${response.status}).`));
  }
  for (const field of ['issuedTotal', 'redeemedTotal', 'restoredTotal', 'outstandingAsOf'] as const) {
    if (!Number.isFinite(Number(payload[field]))) throw new Error(`Hiányos utalvány pénzügyi adat: ${field}.`);
  }
  for (const field of ['cash', 'card', 'bank_transfer'] as const) {
    if (!payload.issuedByMethod || !Number.isFinite(Number(payload.issuedByMethod[field]))) {
      throw new Error(`Hiányos utalvány fizetési bontás: ${field}.`);
    }
  }
  return payload as VoucherFinanceReport;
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
  if (value === "credit") return "border-[#ff9aa4] bg-[#E21C2A] text-white shadow-[0_6px_16px_rgba(226,28,42,0.30)]";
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
    return "border-[#ff9aa4] bg-[#E21C2A] text-white shadow-[0_6px_16px_rgba(226,28,42,0.30)]";
  }
  if (value === "credit") {
    return "border-emerald-200/35 bg-emerald-400/14 text-emerald-50";
  }
  return "border-white/12 bg-white/[0.05] text-white";
}


type AdminRecentSaleExtended = AifAdminShopRecentSale & {
  settlementOriginalActor?: string | null;
  settlementReceiptActor?: string | null;
  originalSoldAt?: string | null;
  exchangeReturnOnly?: boolean;
  settlementAmount?: number | null;
  settlementPaymentId?: string | null;
  customerPaymentId?: string | null;
  settlementLineCount?: number | null;
  settlementApproximate?: boolean;
  stockEffect?: number | null;
  paymentMethod?: string | null;
  moneyTransferredFrom?: string | null;
  moneyTransferredTo?: string | null;
  moneyTransferAcceptedAt?: string | null;
};

function settlementInfo(sale: AifAdminShopRecentSale) {
  return sale as AdminRecentSaleExtended;
}

function isPaymentSettlement(sale: AifAdminShopRecentSale) {
  return String((sale as any)?.recordType || "") === "payment_settlement";
}

function isReturnOnly(sale: AifAdminShopRecentSale) {
  return settlementInfo(sale).exchangeReturnOnly === true;
}

function settlementTypeLabel(sale: AifAdminShopRecentSale) {
  return isPaymentSettlement(sale) ? "Hitelbefizetés" : saleTypeDisplayLabel(sale.saleType, sale.balanceDue);
}

function SalePriceBreakdown({
  sale,
  compact = false,
}: {
  sale: AifAdminShopRecentSale;
  compact?: boolean;
}) {
  const settlement = isPaymentSettlement(sale);
  const settlementMeta = settlementInfo(sale);
  const quantity = Math.max(0, numberValue(sale.quantity));
  const discount = Math.max(0, numberValue(sale.lineDiscountAmount));
  const finalTotal = numberValue(sale.lineTotal);
  const listPriceTotal = numberValue(sale.listPrice) * quantity;
  // Settlement quantity may cover only part of the line; the returned price/discount totals describe the sale line.
  const regularTotal = settlement ? finalTotal + discount : listPriceTotal > 0.005 ? listPriceTotal : finalTotal + discount;
  const discountPercent = Math.max(0, numberValue(sale.lineDiscountPercent));
  const fullyPaid = String(sale.paymentStatus || "").toLowerCase() === "paid" && numberValue(sale.balanceDue) <= 0.005;
  const finalLabel = !settlement && fullyPaid ? "Fizetett" : "Végső ár";
  const discountText = discount > 0.005
    ? `${discountPercent > 0.005 ? `−${discountPercent.toFixed(1)}% • ` : ""}−${money(discount)}`
    : "Nincs";

  if (isReturnOnly(sale)) return (
    <div className={`${compact ? "w-[184px]" : "w-[210px]"} ml-auto overflow-hidden rounded-xl border border-white/10 bg-[#293548]/72 text-[10px]`}>
      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        <span className="text-white/55">Visszahozott érték</span>
        <span className="whitespace-nowrap tabular-nums text-white">{money(sale.lineTotal)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-2.5 py-2">
        <span className="text-[#bff8f5]/70">Különbözet</span>
        <span className="whitespace-nowrap tabular-nums text-[#d7fffd]">{money(sale.exchangeDifference ?? sale.total)}</span>
      </div>
    </div>
  );

  return (
    <div className={`${compact ? "w-[184px]" : "w-[210px]"} ml-auto overflow-hidden rounded-xl border border-white/10 bg-[#293548]/72 text-[10px] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]`}>
      <div className="flex items-center justify-between gap-3 px-2.5 py-1.5">
        <span className="uppercase tracking-[0.08em] text-white/50" title="Rendes eladási ár kedvezmény előtt">Listaár</span>
        <span className="whitespace-nowrap tabular-nums text-white/88">{money(regularTotal)}</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-white/7 px-2.5 py-1.5">
        <span className="uppercase tracking-[0.08em] text-white/38">Akció</span>
        <span className={`whitespace-nowrap tabular-nums ${discount > 0.005 ? "text-amber-100" : "text-white/48"}`}>{discountText}</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[#7bd7d4]/16 bg-[#2a8d8b]/8 px-2.5 py-1.5">
        <span className="uppercase tracking-[0.08em] text-[#bff8f5]/62">{finalLabel}</span>
        <span className="whitespace-nowrap text-[12px] tabular-nums text-[#d7fffd]">{money(finalTotal)}</span>
      </div>
      {settlement && <div className="flex items-center justify-between gap-3 border-t border-[#9bc8ff]/22 bg-[#31506a]/24 px-2.5 py-2">
        <span className="text-[9px] uppercase tracking-[0.08em] text-[#cfe5ff]/55" title={settlementMeta.settlementApproximate ? "Régi befizetés: terméksori allokáció hiányában arányosan felosztva" : "Az adott befizetés termékszinten rögzített összege"}>{settlementMeta.settlementApproximate ? "Arányos rész" : "Befizetés"}</span>
        <span className="whitespace-nowrap text-[12px] tabular-nums text-[#d9ecff]">{money(settlementMeta.settlementAmount)}</span>
      </div>}
    </div>
  );
}

function PaymentMethodIcon({
  method,
  compact = false,
}: {
  method?: string | null;
  compact?: boolean;
}) {
  const normalized = String(method || "").trim().toLowerCase();
  const size = compact ? 14 : 15;

  if (normalized === "cash") {
    return (
      <span
        title="Készpénz"
        aria-label="Készpénz"
        className={`${compact ? "h-7 w-7 rounded-lg" : "h-8 w-8 rounded-xl"} inline-flex shrink-0 items-center justify-center border border-[#8ce7e2]/48 bg-[#2a8d8b] text-white shadow-[0_6px_16px_rgba(42,141,139,0.20)]`}
      >
        <Banknote size={size} strokeWidth={2} />
      </span>
    );
  }

  if (normalized === "card") {
    return (
      <span
        title="Kártya"
        aria-label="Kártya"
        className={`${compact ? "h-7 w-7 rounded-lg" : "h-8 w-8 rounded-xl"} inline-flex shrink-0 items-center justify-center border border-[#9bc8ff]/50 bg-[#3978b9] text-white shadow-[0_6px_16px_rgba(57,120,185,0.22)]`}
      >
        <CreditCard size={size} strokeWidth={2} />
      </span>
    );
  }

  if (normalized === "bank_transfer") {
    return (
      <span
        title="Átutalás"
        aria-label="Átutalás"
        className={`${compact ? "h-7 w-7 rounded-lg" : "h-8 w-8 rounded-xl"} inline-flex shrink-0 items-center justify-center border border-[#c5b6ff]/42 bg-[#6657a8] text-white shadow-[0_6px_16px_rgba(102,87,168,0.20)]`}
      >
        <Landmark size={size} strokeWidth={2} />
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
        className={`${compact ? "h-7 w-7 rounded-lg" : "h-8 w-8 rounded-xl"} inline-flex shrink-0 items-center justify-center border border-white/24 bg-[#3a475a] text-[#d7fffd]`}
      >
        <WalletCards size={size} strokeWidth={2} />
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

function SmartSelect({
  value,
  options,
  onChange,
  placeholder,
  className = "",
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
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
      setPosition({
        left,
        width,
        bottom: Math.max(edge, window.innerHeight - rect.top + gap),
      });
    } else {
      setPosition({
        left,
        width,
        top: Math.min(window.innerHeight - edge, rect.bottom + gap),
      });
    }
  }, [options.length]);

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

  return (
    <div className={className}>
      <button
        ref={triggerRef}
        type="button"
        className={`group flex h-11 min-w-0 w-full items-center justify-between gap-2 overflow-hidden rounded-[13px] border px-3 text-left text-sm font-normal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] outline-none transition ${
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
          {selected?.paymentIcon ? (
            <PaymentMethodIcon method={selected.paymentIcon} compact />
          ) : (
            <span
              className={`h-2 w-2 shrink-0 rounded-full transition ${
                open
                  ? "bg-[#8ff4ee] shadow-[0_0_12px_rgba(123,215,212,0.9)]"
                  : value
                    ? "bg-[#63d8d3]"
                    : "bg-white/28"
              }`}
            />
          )}
          <span
            title={selected?.label || placeholder}
            className="min-w-0 flex-1 truncate"
            style={{ color: selected?.label ? "#ffffff" : "rgba(255,255,255,0.55)" }}
          >
            {selected?.label || placeholder}
          </span>
        </span>
        <span
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
            open
              ? "border-[#9be9e5]/48 bg-[#2a8d8b]/34 text-[#d7fffd]"
              : "border-white/10 bg-white/[0.035] text-white/62 group-hover:border-[#7bd7d4]/25 group-hover:text-white"
          }`}
        >
          <ChevronDown size={14} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && position && createPortal(
        <div
          ref={menuRef}
          className="overflow-hidden rounded-[18px] border border-[#7bd7d4]/42 bg-[#202c3d]/[0.99] p-2 shadow-[0_28px_70px_rgba(2,6,23,0.72)] backdrop-blur-xl"
          style={{
            position: "fixed",
            zIndex: 900,
            left: position.left,
            width: position.width,
            top: position.top,
            bottom: position.bottom,
            color: "#ffffff",
          }}
          role="listbox"
        >
          <div className="mb-1.5 flex items-center justify-between gap-3 px-2 py-1.5">
            <span className="text-[9px] uppercase tracking-[0.16em]" style={{ color: "rgba(215,255,253,0.64)" }}>
              Válassz
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.045] px-2 py-0.5 text-[9px]" style={{ color: "rgba(255,255,255,0.52)" }}>
              {options.length} lehetőség
            </span>
          </div>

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
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  role="option"
                  aria-selected={active}
                >
                  <span
                    className={`h-6 w-1 shrink-0 rounded-full transition ${
                      active ? "bg-[#bff8f5]" : "bg-white/0 group-hover/item:bg-white/18"
                    }`}
                  />
                  {option.paymentIcon ? <PaymentMethodIcon method={option.paymentIcon} compact /> : null}
                  <span
                    className={`min-w-0 flex-1 truncate ${option.indent && !option.paymentIcon ? "pl-7" : ""}`}
                    style={{ color: active ? "#ffffff" : "rgba(255,255,255,0.88)" }}
                  >
                    {option.label}
                  </span>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center">
                    {active ? (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#d8fffd] text-[#176b69] shadow-[0_4px_12px_rgba(0,0,0,0.18)]">
                        <Check size={17} strokeWidth={2.8} />
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </div>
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
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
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

// AIF_CALENDAR_VIEWPORT_V4_20261205
// All coordinates are in viewport CSS pixels, not page coordinates. If neither
// side fits, overlap the trigger rather than clip the month header or footer.
function calendarPopupPosition(
  anchor: { left: number; top: number; bottom: number },
  viewport: { left: number; top: number; width: number; height: number },
  naturalHeight: number,
) {
  const edgeX = Math.min(10, Math.max(0, (viewport.width - 1) / 2));
  const edgeY = Math.min(10, Math.max(0, (viewport.height - 1) / 2));
  const gap = 8;
  const minLeft = viewport.left + edgeX;
  const minTop = viewport.top + edgeY;
  const maxRight = viewport.left + viewport.width - edgeX;
  const maxBottom = viewport.top + viewport.height - edgeY;
  const width = Math.max(1, Math.min(336, maxRight - minLeft));
  const maxHeight = Math.max(1, maxBottom - minTop);
  const height = Math.min(maxHeight, Math.max(1, naturalHeight));
  const below = anchor.bottom + gap;
  const above = anchor.top - gap - height;
  const fitsBelow = below >= minTop && below + height <= maxBottom;
  const fitsAbove = above >= minTop && above + height <= maxBottom;
  const preferred = fitsBelow ? below : fitsAbove ? above
    : maxBottom - below >= anchor.top - gap - minTop ? below : above;
  return {
    left: Math.max(minLeft, Math.min(anchor.left, maxRight - width)),
    top: Math.max(minTop, Math.min(preferred, maxBottom - height)),
    width,
    maxHeight,
  };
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
  const [position, setPosition] = useState<ReturnType<typeof calendarPopupPosition> | null>(null);
  const parsed = isoDateParts(value);
  const [viewYear, setViewYear] = useState(parsed?.year || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState((parsed?.month || new Date().getMonth() + 1) - 1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const todayIso = localIsoDate(new Date());

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vv = window.visualViewport;
    const viewport = {
      left: vv?.offsetLeft ?? 0,
      top: vv?.offsetTop ?? 0,
      width: vv?.width ?? (document.documentElement.clientWidth || window.innerWidth),
      height: vv?.height ?? (document.documentElement.clientHeight || window.innerHeight),
    };
    const menu = menuRef.current;
    // scrollHeight also includes content when the popup is height-limited.
    const height = menu ? Math.max(menu.getBoundingClientRect().height,
      menu.scrollHeight + Math.max(0, menu.offsetHeight - menu.clientHeight)) : 440;
    const next = calendarPopupPosition(rect, viewport, height);
    setPosition(current => current && current.left === next.left && current.top === next.top &&
      current.width === next.width && current.maxHeight === next.maxHeight ? current : next);
  }, []);

  // Measure the real portal after mount, before paint, and again if its
  // month/year content or width changes (e.g. zoom, fonts or small screen).
  useLayoutEffect(() => {
    if (open && position) updatePosition();
  }, [open, position?.width, position?.maxHeight, viewYear, viewMonth, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const current = isoDateParts(value);
    if (current) {
      setViewYear(current.year);
      setViewMonth(current.month - 1);
    }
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
    const vv = window.visualViewport;
    vv?.addEventListener("resize", reposition);
    vv?.addEventListener("scroll", reposition);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reposition) : null;
    if (observer && menuRef.current) observer.observe(menuRef.current);
    return () => {
      document.removeEventListener("mousedown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      vv?.removeEventListener("resize", reposition);
      vv?.removeEventListener("scroll", reposition);
      observer?.disconnect();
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
        className={`group flex h-11 w-full items-center justify-between rounded-[13px] border px-3 text-left text-sm font-normal text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] outline-none transition ${
          open
            ? "border-[#8ce7e2]/72 bg-gradient-to-b from-[#315268] to-[#2b4054] ring-2 ring-[#7bd7d4]/14"
            : "border-white/18 bg-gradient-to-b from-[#2d394b] to-[#293548] hover:border-[#7bd7d4]/38 hover:from-[#324157] hover:to-[#2c3a4e]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <CalendarDays size={16} className="shrink-0 text-[#8fe9e5]" />
          <span className="truncate tracking-[0.02em]">{huDateLabel(value)}</span>
        </span>
        <ChevronDown size={14} className={`shrink-0 text-white/52 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && position && createPortal(
        <div
          ref={menuRef}
          role="dialog"
          aria-label={`${ariaLabel} naptár`}
          className="box-border overflow-x-hidden overflow-y-auto overscroll-contain rounded-[20px] border border-[#8ce7e2]/42 bg-[#202c3d]/[0.995] p-3 text-white shadow-[0_30px_80px_rgba(2,6,23,0.76)] backdrop-blur-xl"
          style={{
            position: "fixed",
            zIndex: 940,
            left: position.left,
            width: position.width,
            top: position.top,
            maxHeight: position.maxHeight,
          }}
        >
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#29374b] px-2 py-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 transition hover:border-[#7bd7d4]/35 hover:bg-[#2a8d8b]/18 hover:text-white"
              aria-label="Előző hónap"
            >
              <ChevronLeft size={17} />
            </button>
            <div className="text-center">
              <p className="text-[9px] uppercase tracking-[0.16em] text-[#cffffd]/48">Naptár</p>
              <p className="mt-0.5 text-sm font-medium text-white">{viewYear}. {HU_MONTHS[viewMonth]}</p>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/76 transition hover:border-[#7bd7d4]/35 hover:bg-[#2a8d8b]/18 hover:text-white"
              aria-label="Következő hónap"
            >
              <ChevronRight size={17} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1">
            {HU_WEEKDAYS.map((day, index) => (
              <div
                key={day}
                className={`py-1 text-center text-[10px] font-medium uppercase tracking-[0.05em] ${index >= 5 ? "text-rose-100/55" : "text-[#cffffd]/60"}`}
              >
                {day}
              </div>
            ))}

            {days.map((day) => {
              const iso = isoFromUtcDate(day);
              const inMonth = day.getUTCMonth() === viewMonth;
              const selected = iso === value;
              const today = iso === todayIso;
              const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => chooseDate(iso)}
                  className={`relative flex h-9 items-center justify-center rounded-lg border text-xs transition ${
                    selected
                      ? "border-[#bff8f5]/70 bg-gradient-to-br from-[#2a9a96] to-[#247b82] font-semibold text-white shadow-[0_6px_16px_rgba(42,141,139,0.30)]"
                      : inMonth
                        ? weekend
                          ? "border-transparent bg-white/[0.025] text-rose-50/72 hover:border-[#7bd7d4]/22 hover:bg-white/[0.08] hover:text-white"
                          : "border-transparent bg-white/[0.025] text-white/88 hover:border-[#7bd7d4]/22 hover:bg-white/[0.08] hover:text-white"
                        : "border-transparent text-white/24 hover:bg-white/[0.04] hover:text-white/48"
                  }`}
                >
                  {day.getUTCDate()}
                  {today && !selected ? <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#7bd7d4]" /> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/8 pt-3">
            <span className="text-[10px] text-white/40">A hét hétfővel kezdődik.</span>
            <button
              type="button"
              onClick={() => chooseDate(todayIso)}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#8ce7e2]/30 bg-[#2a8d8b]/18 px-3 text-[11px] text-[#d8fffd] transition hover:bg-[#2a8d8b]/32"
            >
              <CalendarDays size={13} /> Ma
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}


function AdminExchangeDetails({ locationCode, exchangeId }: { locationCode: string; exchangeId: string }) {
  const [detail, setDetail] = useState<AifShopSaleDetailResponse | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setDetail(null);
    setError("");
    apiAifShopSaleDetail({ location: locationCode, id: exchangeId, recordType: "exchange" })
      .then(result => {
        if (!active) return;
        if (!result.exchange) throw new Error("A csere részletei nem érhetők el.");
        setDetail(result);
      })
      .catch(caught => { if (active) setError(caught instanceof Error ? caught.message : "A csere részletei nem tölthetők be."); });
    return () => { active = false; };
  }, [locationCode, exchangeId, retry]);

  if (error) return <div role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-100">
    {error} <button type="button" className="ml-3 rounded-lg border border-white/15 px-3 py-1 text-white" onClick={() => setRetry(value => value + 1)}>Újrapróbálás</button>
  </div>;
  if (!detail?.exchange) return <p role="status" className="p-3 text-sm text-white/60">Csere részleteinek betöltése…</p>;
  const exchange = detail.exchange;
  const returned = detail.returnedLines || (detail.returnedLine ? [{ ...detail.returnedLine, quantity: exchange.returnedQty, lineTotal: exchange.returnCredit }] : []);
  const difference = numberValue(exchange.difference);
  const productList = (title: string, lines: typeof detail.lines) => (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-black/10 p-3">
      <h4 className="mb-2 flex items-center gap-2 text-sm text-[#bdf8f5]"><ArrowRightLeft size={15} />{title}</h4>
      {lines.length ? lines.map((line, index) => (
        <div key={`${line.id}-${index}`} className="flex gap-3 border-t border-white/[0.08] py-3 first:border-t-0">
          <ProductThumb src={line.imageUrl} alt={line.productTitle || "Termék"} />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm text-white">{line.productTitle || "Ismeretlen termék"}</p>
            <p className="mt-1 text-xs text-white/55">{[line.colorName, line.size, line.barcode || line.productCode].filter(Boolean).join(" • ")}</p>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-white/70">
              <span>{line.quantity} db × {money(line.unitPrice)}</span>
              <span className="text-sm tabular-nums text-white">{money(line.lineTotal)}</span>
            </div>
            {numberValue(line.listPrice) > numberValue(line.unitPrice) + 0.005 ? <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-white/85">
              <span>Listaár {money(line.listPrice)} / db</span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#93efe8]/70 bg-[#108D8B] px-2 py-1 font-semibold text-white">
                Kedvezmény <span className="rounded bg-white px-1.5 text-sm font-bold tabular-nums text-[#075957]">
                  {(numberValue(line.discountPercent) || (1 - numberValue(line.unitPrice) / numberValue(line.listPrice)) * 100).toLocaleString("ro-RO", { maximumFractionDigits: 2 })}%
                </span>
                {money(numberValue(line.listPrice) * numberValue(line.quantity) - numberValue(line.lineTotal))}
              </span>
            </p> : null}
          </div>
        </div>
      )) : <p className="py-2 text-xs text-white/50">Nincs megjeleníthető terméksor.</p>}
    </section>
  );
  return <div className="space-y-3 rounded-2xl border border-[#8ee6e2]/15 bg-[#243245] p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/55">
      <span>{detail.saleNumber} · {dateTime(detail.soldAt)}</span>
      {detail.actor ? <span>Rögzítette: {detail.actor}</span> : null}
    </div>
    <div className="grid gap-3 xl:grid-cols-2">
      {productList("Visszahozott termékek", returned)}
      {productList("Elvitt termékek", detail.lines)}
    </div>
    <div className="grid gap-2 sm:grid-cols-3">
      {[
        ["Visszahozott érték", exchange.returnCredit],
        ["Elvitt érték kedvezmény után", exchange.replacementTotal],
        [difference > 0.005 ? "Különbözet · vevő ráfizetése" : difference < -0.005 ? "Különbözet · vevő javára" : detail.lines.length ? "Értékazonos csere" : "Pénzügyi különbözet", Math.abs(difference)],
      ].map(([label, amount]) => <div key={String(label)} className="rounded-xl bg-white/[0.04] px-3 py-2">
        <p className="text-[11px] text-white/55">{label}</p><p className="mt-1 text-lg tabular-nums text-white">{money(Number(amount))}</p>
      </div>)}
    </div>
    {detail.lines.length > 0 && Math.abs(difference) < 0.005 && !numberValue(exchange.settlementAmount) &&
      !numberValue(exchange.voucherRestored) ? <p className="text-sm font-medium text-[#95efe4]">Nincs pénzmozgás.</p> : null}
    {numberValue(exchange.settlementAmount) > 0.005 ? <p className="text-xs text-[#bdf8f5]">
      {exchange.settlementDirection === "out" ? "Visszafizetve a vevőnek" : "Vevőtől átvéve"}: {money(exchange.settlementAmount)} · {detail.paymentLabel}
    </p> : null}
    {numberValue(exchange.voucherRestored) > 0.005 ? <p className="text-xs text-[#bdf8f5]">Utalványra visszaírva: {money(exchange.voucherRestored)}</p> : null}
    {detail.note ? <p className="text-xs text-white/55">{detail.note}</p> : null}
  </div>;
}

function adminSaleDeleteMessage(error: any) {
  const code = String(error?.code || "");
  if (code === "sale_line_has_customer_payment_allocations" || code === "sale_line_has_linked_customer_payment") {
    return "Ehhez az eladáshoz már kliens-tartozásbefizetés kapcsolódik. A rendszer pénzügyi védelem miatt nem engedi vakon törölni, mert a kliens befizetési előzménye is sérülne.";
  }
  if (code === "sale_line_restore_requires_completed_sale") {
    return "Ehhez a sorhoz készlet-visszaállítás nem használható, mert az eladás nincs lezárt állapotban. Próbáld a készletmódosítás nélküli végleges törlést.";
  }
  if (code === "sale_line_variant_missing") {
    return "Ehhez a régi eladási sorhoz nincs biztonságosan visszaállítható termékváltozat. Készlet-visszaállítás helyett csak végleges törlés használható.";
  }
  if (Number(error?.status || error?.statusCode) === 403) {
    return "A jelenlegi munkamenet nem jogosult erre a törlésre. Lépj be adminisztrátorként, majd próbáld újra.";
  }
  if (Number(error?.status || error?.statusCode) === 404) {
    return "Az eladási sor nem található, vagy már korábban törölték. Frissítsd az oldalt.";
  }
  return String(error?.message || error || "Az eladási sor törlése nem sikerült.");
}


type SaleRowActionMenuProps = {
  sale: AifAdminShopRecentSale;
  onReceipt: (sale: AifAdminShopRecentSale) => void;
  onDelete: (sale: AifAdminShopRecentSale) => void;
};

function SaleRowActionMenu({ sale, onReceipt, onDelete }: SaleRowActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const settlement = isPaymentSettlement(sale);
  const canDelete = sale.deletable !== false && sale.recordType !== "exchange" && !settlement;

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;

    const rect = triggerRef.current.getBoundingClientRect();
    const edge = 8;
    const gap = 7;
    const width = Math.min(190, window.innerWidth - edge * 2);
    const menuHeight = menuRef.current?.offsetHeight || 96;
    const roomBelow = window.innerHeight - rect.bottom;
    const roomAbove = rect.top;
    const openUpward = roomBelow < menuHeight + gap + edge && roomAbove > roomBelow;
    const left = Math.max(
      edge,
      Math.min(rect.right - width, window.innerWidth - width - edge),
    );

    if (openUpward) {
      setPosition({
        left,
        width,
        bottom: Math.max(edge, window.innerHeight - rect.top + gap),
      });
      return;
    }

    setPosition({
      left,
      width,
      top: Math.max(
        edge,
        Math.min(rect.bottom + gap, window.innerHeight - menuHeight - edge),
      ),
    });
  }, []);

  useEffect(() => {
    if (!open) return;

    updatePosition();

    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const reposition = () => updatePosition();

    document.addEventListener("pointerdown", closeOutside, true);
    window.addEventListener("keydown", closeWithEscape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);

    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      window.removeEventListener("keydown", closeWithEscape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  if (settlement) {
    return (
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#9bc8ff]/38 bg-[#3978b9]/18 text-[#cfe5ff]"
        title="Hiteles vásárlás fizetési eseménye • nincs új készletmozgás"
        aria-label="Fizetési esemény"
      >
        <WalletCards size={15} />
      </span>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) updatePosition();
          setOpen((current) => !current);
        }}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-white transition active:scale-[0.96] ${
          open
            ? "border-[#8ce7e2]/50 bg-[#2a8d8b]"
            : "border-white/16 bg-white/[0.045] hover:border-white/30 hover:bg-white/[0.09]"
        }`}
        title="Műveletek"
        aria-label="Eladási sor műveletei"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreVertical size={16} />
      </button>

      {open && position && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={`${sale.saleNumber} műveletei`}
          className="overflow-hidden rounded-xl border border-[#7bd7d4]/38 bg-[#253449] p-1.5 shadow-[0_18px_46px_rgba(2,6,23,0.62)]"
          style={{
            position: "fixed",
            zIndex: 760,
            left: position.left,
            width: position.width,
            top: position.top,
            bottom: position.bottom,
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onReceipt(sale);
            }}
            className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs transition hover:bg-[#34465d]"
            style={{ color: "#ffffff" }}
          >
            <ReceiptText size={15} className="shrink-0 text-[#9be9e5]" />
            <span style={{ color: "#ffffff" }}>Bizonylat</span>
          </button>

          {canDelete ? (
            <>
              <div className="my-1 border-t border-white/9" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onDelete(sale);
                }}
                className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs transition hover:bg-rose-500/18"
                style={{ color: "#ff6478" }}
              >
                <Trash2 size={15} className="shrink-0" style={{ color: "#ff6478" }} />
                <span style={{ color: "#ff6478" }}>Törlés</span>
              </button>
            </>
          ) : null}
        </div>,
        document.body,
      )}
    </>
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
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = 270;
    const height = 310;
    const gap = 12;
    const roomRight = window.innerWidth - rect.right;
    const left = roomRight >= width + gap
      ? rect.right + gap
      : Math.max(gap, rect.left - width - gap);
    const top = Math.max(gap, Math.min(rect.top - 10, window.innerHeight - height - gap));
    setPosition({ left, top });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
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
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/12 bg-[#2b3748] text-[9px] text-white/42">
        Nincs kép
      </div>
    );
  }

  return (
    <>
      <div
        ref={triggerRef}
        className="relative flex h-12 w-12 shrink-0 cursor-zoom-in items-center justify-center overflow-hidden rounded-xl border border-white/14 bg-[#253345] shadow-sm"
        onMouseEnter={() => {
          updatePosition();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
      >
        <img
          src={src}
          alt={alt}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </div>

      {open && position && createPortal(
        <div
          className="pointer-events-none fixed overflow-hidden rounded-2xl border border-[#7bd7d4]/38 bg-[#253449] p-2.5 shadow-[0_26px_70px_rgba(2,6,23,0.68)]"
          style={{ zIndex: 700, left: position.left, top: position.top, width: 270 }}
        >
          <div className="grid h-[250px] place-items-center overflow-hidden rounded-xl bg-[#1f2a39]">
            <img src={src} alt={alt} className="max-h-full max-w-full object-contain" />
          </div>
          <p className="mt-2 truncate px-1 text-[11px] text-white/76">{alt}</p>
        </div>,
        document.body,
      )}
    </>
  );
}

function DeltaBadge({ current, previous }: { current: number; previous: number }) {
  const delta = percentChange(current, previous);
  const positive = delta > 0.01;
  const negative = delta < -0.01;
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : TrendingUp;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] ${
      positive
        ? "border-emerald-200/22 bg-emerald-400/10 text-emerald-50"
        : negative
          ? "border-rose-200/22 bg-rose-400/10 text-rose-50"
          : "border-white/12 bg-white/[0.05] text-white/50"
    }`}>
      <Icon size={11} />
      {delta > 0 ? "+" : ""}{delta.toFixed(1)}%
    </span>
  );
}

function MetricCard({
  title,
  value,
  hint,
  icon: Icon,
  current,
  previous,
  tone = "normal",
  onClick,
  actionLabel,
  showDelta = true,
}: {
  title: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  current: number;
  previous: number;
  tone?: "normal" | "warning" | "danger" | "success" | "accent";
  onClick?: () => void;
  actionLabel?: string;
  showDelta?: boolean;
}) {
  const toneClass =
    tone === "danger"
      ? "border-[#ff9aa4]/42 bg-gradient-to-br from-[#cf142b] via-[#e21c2a] to-[#95131f]"
      : tone === "warning"
        ? "border-amber-200/24 bg-gradient-to-br from-[#5a5039] to-[#3d4452]"
        : tone === "success"
          ? "border-emerald-200/32 bg-gradient-to-br from-[#1f7b68] via-[#256c64] to-[#334357]"
          : tone === "accent"
            ? "border-[#8ce7e2]/34 bg-gradient-to-br from-[#286874] via-[#315c6b] to-[#344154]"
            : "border-white/16 bg-gradient-to-br from-[#405067] via-[#38465a] to-[#303b4d]";
  const baseClass = `relative flex min-h-[136px] h-full min-w-0 flex-col overflow-hidden rounded-[20px] border p-3.5 text-left shadow-[0_14px_32px_rgba(15,23,42,0.18)] ${toneClass}`;

  const content = (
    <>
      <span className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-[#a8f5f1]/45 to-transparent" />
      <span className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full bg-[#7bd7d4]/[0.075] blur-2xl" />
      <div className="relative flex min-h-[36px] min-w-0 items-start justify-between gap-2.5">
        <p className="min-w-0 pt-0.5 text-[9px] uppercase leading-[1.15] tracking-[0.14em] text-white/60">{title}</p>
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#baf7f3]/32 bg-[#d7fffd]/[0.075] text-[#d8fffd] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <Icon size={17} />
        </span>
      </div>
      <div className="relative flex min-h-[34px] items-start">
        <p className="whitespace-nowrap text-[clamp(1.05rem,1.35vw,1.44rem)] font-medium leading-tight tracking-tight text-white">{value}</p>
      </div>
      <div className="relative mt-auto flex min-h-[28px] min-w-0 items-end justify-between gap-2">
        <span className="min-w-0 truncate pb-0.5 text-[10px] leading-none text-white/58" title={hint}>{hint}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {actionLabel ? (
            <span className="rounded-full border border-white/16 bg-black/10 px-2 py-1 text-[9px] text-white/68">
              {actionLabel}
            </span>
          ) : null}
          {showDelta ? <DeltaBadge current={current} previous={previous} /> : null}
        </span>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} w-full transition hover:-translate-y-0.5 ${tone === "danger" ? "hover:border-[#ffb0b8]/70" : "hover:border-[#9be9e5]/48 hover:brightness-110"} active:translate-y-0 active:scale-[0.99]`}
      >
        {content}
      </button>
    );
  }

  return <article className={baseClass}>{content}</article>;
}

// Compact, single-purpose statistic tiles. The header, value and switch hint
// have their own rows, so narrow six-column dashboards cannot overlap them.
function SalesVolumeMetricButton({
  label, icon: MetricIcon, view, value, delta, onClick, title,
}: {
  label: string;
  icon: LucideIcon;
  view: "value" | "percent";
  value: string | number;
  delta: number;
  onClick: () => void;
  title: string;
}) {
  const signedPercent = (n: number) => `${n > 0.01 ? "+" : ""}${n.toFixed(1)}%`;
  const color = delta > 0.01 ? "text-emerald-100" : delta < -0.01 ? "text-rose-100" : "text-white";
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 flex-col rounded-xl border border-white/14 bg-[#253448]/45 px-2 py-2 text-left transition hover:border-[#7bd7d4]/45 hover:bg-[#2a8d8b]/16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7bd7d4]/45 active:scale-[0.985]"
      title={title}
      aria-label={`${label}: ${view === "value" ? value : signedPercent(delta)}. Kattintás a váltáshoz.`}
    >
      <div className="flex min-h-[27px] min-w-0 items-start gap-1.5">
        <MetricIcon size={12} className="mt-px shrink-0 text-[#8ee6e2]" />
        <span className="min-w-0 text-[9px] uppercase leading-[1.35] tracking-[0.005em] text-white/75">{label}</span>
      </div>
      <div className="flex min-h-[28px] min-w-0 items-end pt-1">
        <span className={`block max-w-full break-words text-[clamp(0.96rem,1.2vw,1.2rem)] leading-none tabular-nums ${view === "value" ? "text-white" : color}`}>
          {view === "value" ? value : signedPercent(delta)}
        </span>
      </div>
      <div className="mt-2 flex min-h-[16px] items-center justify-end border-t border-white/12 pt-1.5">
        <span className="text-[9px] leading-none text-[#d7fffd]/70">{view === "value" ? "Mutasd: %" : "Mutasd: db"}</span>
      </div>
    </button>
  );
}

function SalesVolumeCard({
  transactions, itemsSold, previousTransactions, previousItemsSold, settledCreditItems,
}: {
  transactions: number;
  itemsSold: number;
  previousTransactions: number;
  previousItemsSold: number;
  settledCreditItems: number;
}) {
  const [transactionsView, setTransactionsView] = useState<"value" | "percent">("value");
  const [itemsView, setItemsView] = useState<"value" | "percent">("value");
  return (
    <article className="relative flex h-full min-h-[174px] min-w-0 flex-col overflow-hidden rounded-[20px] border border-white/16 bg-gradient-to-br from-[#405067] via-[#38465a] to-[#303b4d] p-3 text-left shadow-[0_14px_32px_rgba(15,23,42,0.18)]">
      <span className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-[#a8f5f1]/45 to-transparent" />
      <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_32px] items-start gap-2.5">
        <p className="min-w-0 pt-1 text-[9px] uppercase leading-4 tracking-[0.06em] text-white/70" title="Eladások / termék">Eladások / termék</p>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#baf7f3]/32 bg-[#d7fffd]/[0.075] text-[#d8fffd]">
          <ShoppingBag size={16} />
        </span>
      </div>
      <div className="relative mt-auto grid min-w-0 grid-cols-2 gap-2 pt-2">
        <SalesVolumeMetricButton
          label="Új eladások"
          icon={ReceiptText}
          view={transactionsView}
          value={integer(transactions)}
          delta={percentChange(transactions, previousTransactions)}
          onClick={() => setTransactionsView((current) => current === "value" ? "percent" : "value")}
          title="Új eladások / százalékos változás (a hitelbefizetés nem új tranzakció)"
        />
        <SalesVolumeMetricButton
          label="Eladott termékek"
          icon={ShoppingBag}
          view={itemsView}
          value={`${integer(itemsSold)} db`}
          delta={percentChange(itemsSold, previousItemsSold)}
          onClick={() => setItemsView((current) => current === "value" ? "percent" : "value")}
          title="Eladott darabszám, a teljesen rendezett hiteles termékekkel együtt / százalékos változás"
        />
      </div>
      {settledCreditItems > 0 ? <p className="relative mt-2 text-[10px] leading-tight text-[#bff8f5]/75" title="A hiteles termék teljes rendezésekor egyszer kerül a darabszámba">Ebből rendezett hitel: {integer(settledCreditItems)} db</p> : null}
    </article>
  );
}

// The main card is a PERIOD filter, the separate client button is navigation.
// Using two sibling buttons (rather than nested buttons) preserves both actions.
function DebtOverviewCard({
  periodValue, periodLabel, allTimeValue, allTimeError, allTimeYear,
  filterActive, onToggleFilter, onOpenClients,
}: {
  periodValue: number;
  periodLabel: string;
  allTimeValue: number | null;
  allTimeError: string;
  allTimeYear: number | null;
  filterActive: boolean;
  onToggleFilter: () => void;
  onOpenClients: () => void;
}) {
  return (
    <article className="relative flex h-full min-h-[174px] min-w-0 flex-col overflow-hidden rounded-[20px] border border-rose-300/55 bg-gradient-to-br from-[#df1b31] via-[#ca152a] to-[#961627] p-3 text-left shadow-[0_14px_32px_rgba(15,23,42,0.18)]">
      <span className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-rose-100/60 to-transparent" />
      <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_32px] items-start gap-2">
        <p className="min-w-0 pt-1 text-[9px] uppercase leading-4 tracking-[0.055em] text-white/85">Kintlévőség</p>
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-100/50 bg-white/10 text-white"><WalletCards size={16} /></span>
      </div>
      <button
        type="button"
        onClick={onToggleFilter}
        aria-pressed={filterActive}
        title="Kattintás: a kiválasztott nap/időszak hiteles eladásainak megjelenítése az eseménynaplóban"
        className={`relative mt-1 min-w-0 rounded-lg px-1 py-1.5 text-left transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/55 ${filterActive ? "bg-white/13 ring-1 ring-white/35" : ""}`}
      >
        <span className="block text-[9px] leading-tight text-white/78">{periodLabel}</span>
        <span className="mt-1 block break-words text-[clamp(1rem,1.30vw,1.35rem)] leading-tight tracking-tight tabular-nums text-white">{money(periodValue)}</span>
        <span className="mt-1 block text-[9px] leading-tight text-white/70">{filterActive ? "Hitelnapló aktív · kattints a visszaállításhoz" : "Kattints a napi hiteles eladásokhoz"}</span>
      </button>
      <div className="relative mt-auto flex min-w-0 items-end justify-between gap-1.5 border-t border-white/24 pt-2">
        <div className="min-w-0 flex-1" title={allTimeValue === null ? allTimeError : "Az üzlet összes jelenleg fennálló tartozása, a dátumszűrőtől függetlenül"}>
          <span className="block text-[9px] leading-tight text-white/75">Összes jelenlegi {allTimeYear ? `(${allTimeYear})` : ""}</span>
          <span className="block break-words text-[11px] leading-snug tabular-nums text-white">{allTimeValue === null ? "Ellenőrzendő" : money(allTimeValue)}</span>
        </div>
        <button
          type="button"
          onClick={onOpenClients}
          className="inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-lg border border-white/60 bg-white/13 px-2 text-[10px] text-white transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/65"
          title="Üzleti kliensek és tartozásaik megnyitása"
        >
          <UserRound size={12} /> Kliensek
        </button>
      </div>
    </article>
  );
}

function RevenueChart({ data }: { data: AifAdminShopOverviewResponse["trend"] }) {
  const width = 840;
  const height = 290;
  const paddingX = 44;
  const paddingTop = 24;
  const paddingBottom = 44;
  const maxValue = Math.max(1, ...data.map((item) => numberValue(item.revenue)));
  const usableWidth = width - paddingX * 2;
  const usableHeight = height - paddingTop - paddingBottom;
  const points = data.map((item, index) => {
    const x = data.length <= 1 ? width / 2 : paddingX + index * (usableWidth / (data.length - 1));
    const y = paddingTop + usableHeight - (numberValue(item.revenue) / maxValue) * usableHeight;
    return { x, y, item };
  });
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");
  const area = points.length
    ? `${line} L ${points[points.length - 1].x.toFixed(2)} ${(paddingTop + usableHeight).toFixed(2)} L ${points[0].x.toFixed(2)} ${(paddingTop + usableHeight).toFixed(2)} Z`
    : "";
  const labelStep = Math.max(1, Math.ceil(data.length / 7));

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#2a3547] p-3">
      {!data.length || data.every((item) => numberValue(item.revenue) === 0) ? (
        <div className="absolute inset-0 z-10 grid place-items-center">
          <div className="rounded-2xl border border-white/12 bg-[#253144]/90 px-5 py-4 text-center shadow-xl">
            <BarChart3 className="mx-auto text-[#7bd7d4]" size={26} />
            <p className="mt-2 text-sm text-white">Még nincs eladási adat ebben az időszakban.</p>
            <p className="mt-1 text-xs text-white/45">A grafikon az első üzleti eladások után automatikusan megtelik.</p>
          </div>
        </div>
      ) : null}
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[280px] w-full" role="img" aria-label="Forgalmi trend">
        <defs>
          <linearGradient id="revenueArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#49d2ca" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#49d2ca" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="revenueLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#7bd7d4" />
            <stop offset="100%" stopColor="#2dd4bf" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = paddingTop + usableHeight - ratio * usableHeight;
          return (
            <g key={ratio}>
              <line x1={paddingX} x2={width - paddingX} y1={y} y2={y} stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
              <text x={paddingX - 8} y={y + 4} fill="rgba(255,255,255,0.38)" fontSize="10" textAnchor="end">
                {Math.round(maxValue * ratio).toLocaleString("ro-RO")}
              </text>
            </g>
          );
        })}

        {area ? <path d={area} fill="url(#revenueArea)" /> : null}
        {line ? <path d={line} fill="none" stroke="url(#revenueLine)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /> : null}

        {points.map((point, index) => (
          <g key={point.item.date}>
            <circle cx={point.x} cy={point.y} r="4.5" fill="#d8fffd" stroke="#2a8d8b" strokeWidth="3" />
            {index % labelStep === 0 || index === points.length - 1 ? (
              <text x={point.x} y={height - 14} fill="rgba(255,255,255,0.48)" fontSize="10" textAnchor="middle">
                {point.item.label}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </div>
  );
}

function RankingBars({
  title,
  subtitle,
  items,
  valueMode = "money",
  icon: Icon,
  selectedName = "",
  filterLabel = "Márkaszűrő",
  selectLabel = "szűrés erre a márkára",
  onSelect,
  onClear,
}: {
  title: string;
  subtitle: string;
  items: AifAdminShopRankingItem[];
  valueMode?: "money" | "qty";
  selectedName?: string;
  filterLabel?: string;
  selectLabel?: string;
  onSelect?: (item: AifAdminShopRankingItem) => void;
  onClear?: () => void;
  icon: ComponentType<{ size?: number | string; className?: string }>;
}) {
  const max = Math.max(1, ...items.map((item) => valueMode === "money" ? numberValue(item.revenue) : numberValue(item.qty)));
  return (
    <section className={`${card} p-4`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">{subtitle}</p>
          <h3 className="mt-1 text-base text-white">{title}</h3>
        </div>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 text-[#bff8f5]">
          <Icon size={17} />
        </span>
      </div>
      {selectedName && onClear ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-[#2a8d8b]/20 px-2.5 py-2 text-xs text-[#bff8f5]">
          <span className="truncate" title={selectedName}>{selectedName}</span>
          <button type="button" onClick={onClear} aria-label={`${filterLabel} törlése`}
            className="shrink-0 rounded-md p-1 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#63d8d3]">
            <X size={14} />
          </button>
        </div>
      ) : null}
      <div className="mt-4 space-y-3">
        {items.slice(0, 7).map((item, index) => {
          const value = valueMode === "money" ? numberValue(item.revenue) : numberValue(item.qty);
          const content = (
            <>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                <span className="truncate text-white/78">{index + 1}. {item.name}</span>
                <span className="shrink-0 text-white">{valueMode === "money" ? money(value) : `${integer(value)} db`}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#273244]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2a8d8b] to-[#63d8d3]"
                  style={{ width: `${Math.max(4, value / max * 100)}%` }}
                />
              </div>
            </>
          );
          return onSelect ? (
            <button key={`${item.name}-${index}`} type="button"
              onClick={() => onSelect(item)} aria-pressed={selectedName === item.name}
              aria-label={`${item.name}: ${selectedName === item.name ? `${filterLabel.toLocaleLowerCase("hu-HU")} törlése` : selectLabel}`}
              className={`block w-full rounded-lg px-2 py-2 text-left transition hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#63d8d3] ${selectedName === item.name ? "bg-[#2a8d8b]/20 ring-1 ring-[#63d8d3]/60" : ""}`}>
              {content}
            </button>
          ) : <div key={`${item.name}-${index}`}>{content}</div>;
        })}
        {!items.length ? (
          <div className="rounded-2xl border border-dashed border-white/14 bg-white/[0.03] px-4 py-8 text-center text-xs text-white/42">
            Nincs rangsorolható eladási adat.
          </div>
        ) : null}
      </div>
    </section>
  );
}

// AIF_FILTERED_PRODUCT_CARD_V1_20261205
// The date range is the normal scope of Top products, not a drill-down filter.
function hasProductDrilldown(filters: {
  employee: string; paymentStatus: string; saleType: string; brand: string;
  category: string; snCod: string; search: string;
}, historicalCredit: boolean) {
  return historicalCredit || [filters.employee, filters.paymentStatus, filters.saleType,
    filters.brand, filters.category, filters.snCod, filters.search].some(value => Boolean(value.trim()));
}

// AIF_GROUPED_FILTERED_CARDS_V2_20261205
// AIF_PRODUCT_MODEL_ALIASES_V3_20261205: reporting only; original codes are preserved.
// All drill-down cards use the exact same visible event rows, not independent
// ranking queries. A payment is not automatically an additional physical sale.
type FilteredGroup = {
  key: string; name: string; filterValue: string; code: string;
  brands: string[]; categories: string[]; productCodes: string[];
  cents: number; qty: number; creditQty: number; settledQty: number;
  paymentCents: number; includedPaymentCents: number; paymentCount: number;
  unverifiedPaymentCount: number; returnCents: number; returnQty: number;
  exchangeQty: number; invalidCount: number; warning: boolean;
};

function groupText(value: unknown) {
  return String(value ?? "").trim();
}
function groupKey(value: unknown) {
  return groupText(value).toLocaleLowerCase("hu-HU");
}
// AIF_PRODUCT_MODEL_ALIASES_V4_20261205: collect evidence for each stable code.
// A missing snapshot title/category is not conflicting evidence. A unique
// shared model is enough to link old and new codes; two competing shared
// models are ambiguous and cannot bridge unrelated model groups.
function modelText(value: unknown) {
  return groupText(value).normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/g, " ").trim();
}
function modelKeyPart(value: unknown) {
  return modelText(value).toLocaleLowerCase("hu-HU");
}
function filteredProductIdentity(sale: AifAdminShopRecentSale, index: number) {
  const code = groupText(sale.productCode);
  const variant = groupText(sale.variantId);
  const barcode = groupText(sale.barcode);
  return JSON.stringify([
    "identity", modelKeyPart(sale.brandName), code ? "code" : variant ? "variant" : barcode ? "barcode" : "row",
    modelKeyPart(code || variant || barcode || sale.lineId || sale.id || `unknown-${index}`),
  ]);
}
function filteredProductModelKey(sale: AifAdminShopRecentSale) {
  const brand = modelKeyPart(sale.brandName);
  const category = modelKeyPart(sale.subcategoryName);
  const name = modelKeyPart(sale.productTitle);
  if (!groupText(sale.productCode) || !brand || !category || !name ||
    ["ismeretlen", "ismeretlen márka", "nincs márka", "-", "–"].includes(brand) ||
    ["ismeretlen", "nincs alkategória", "-", "–"].includes(category) ||
    ["ismeretlen", "ismeretlen termék", "nincs mentett termék", "termék", "-", "–"].includes(name) ||
    name === modelKeyPart(sale.productCode)) return null;
  return JSON.stringify(["model", brand, category, name]);
}
function groupCents(value: unknown) {
  return Math.round(numberValue(value) * 100);
}
function groupedSettlementSource(sale: AifAdminShopRecentSale) {
  // The backend uses payment:<payment id>:<original sale line id>.
  const match = groupText(sale.lineId || sale.id).match(/^payment:[^:]+:([^:]+)$/);
  return match?.[1] || "";
}
function groupFilteredEvents(sales: AifAdminShopRecentSale[], by: "product" | "category") {
  const events: AifAdminShopRecentSale[] = [];
  const seen = new Set<string>();
  for (const sale of sales) {
    const id = groupText(sale.lineId || sale.id);
    const key = `${sale.recordType || "sale"}:${id}`;
    if (id && seen.has(key)) continue;
    if (id) seen.add(key);
    events.push(sale);
  }
  const visibleIssues = new Set(events.filter(sale => !isPaymentSettlement(sale) &&
    String(sale.recordType || "sale") === "sale" && sale.status === "completed")
    .map(sale => groupText(sale.lineId || sale.id)).filter(Boolean));
  // Resolve all identities first; keep monetary/credit logic below unchanged.
  const modelByIdentity = new Map<string, string>();
  const titleByModel = new Map<string, string>();
  const modelsByIdentity = new Map<string, Set<string>>();
  const identitiesByModel = new Map<string, Set<string>>();
  const identities = by === "product" ? events.map(filteredProductIdentity) : [];
  if (by === "product") {
    events.forEach((sale, index) => {
      const identity = identities[index];
      const model = filteredProductModelKey(sale);
      // Incomplete historical metadata cannot invalidate the good snapshots.
      if (!model) return;
      if (!titleByModel.has(model)) titleByModel.set(model, modelText(sale.productTitle));
      const candidates = modelsByIdentity.get(identity) || new Set<string>();
      candidates.add(model);
      modelsByIdentity.set(identity, candidates);
      const codes = identitiesByModel.get(model) || new Set<string>();
      codes.add(identity);
      identitiesByModel.set(model, codes);
    });
    for (const [identity, candidates] of modelsByIdentity) {
      const shared = [...candidates].filter(model => (identitiesByModel.get(model)?.size || 0) > 1);
      // Example: one old code has GRAMMY + a stale historical title, while
      // the new code has GRAMMY. The common exact model wins for both codes.
      // Never use a code that matches TWO different shared models as a bridge.
      // Two historical names can be equivalent aliases if they identify
      // exactly the same set of stable codes. Resolve those deterministically,
      // without joining codes through competing, different sets of models.
      const sameMembers = shared.length > 1 && shared.every(model => {
        const members = identitiesByModel.get(model)!;
        const first = identitiesByModel.get(shared[0])!;
        return members.size === first.size && [...members].every(member => first.has(member));
      });
      const resolved = shared.length === 1 ? shared[0]
        : sameMembers ? [...shared].sort((a, b) => {
          const an = titleByModel.get(a) || "", bn = titleByModel.get(b) || "";
          return an.length - bn.length || a.localeCompare(b, "hu");
        })[0]
        : candidates.size === 1 ? [...candidates][0] : null;
      if (resolved) modelByIdentity.set(identity, resolved);
    }
  }
  const groups = new Map<string, FilteredGroup>();
  const credits = new Map<string, { group: FilteredGroup; cents: number; target: number; qty: number; valid: boolean; count: number }>();
  for (const [index, sale] of events.entries()) {
    const code = groupText(sale.productCode);
    const brand = groupText(sale.brandName);
    const category = groupText(sale.subcategoryName) || "Nincs alkategória";
    const name = groupText(sale.productTitle) || code || "Nincs mentett termék";
    const barcode = groupText(sale.barcode);
    const key = by === "category" ? groupKey(category) : (modelByIdentity.get(identities[index]) || identities[index]);
    let group = groups.get(key);
    if (!group) {
      const modelName = by === "product" ? titleByModel.get(key) : undefined;
      group = { key, name: by === "category" ? category : modelName || name,
        filterValue: by === "category" ? category : code || barcode || (name === "Nincs mentett termék" ? "" : name),
        code: by === "product" ? code : "", brands: [], categories: [], productCodes: [],
        cents: 0, qty: 0, creditQty: 0, settledQty: 0, paymentCents: 0,
        includedPaymentCents: 0, paymentCount: 0, unverifiedPaymentCount: 0,
        returnCents: 0, returnQty: 0, exchangeQty: 0, invalidCount: 0, warning: false };
      groups.set(key, group);
    }
    if (by === "product" && code && !group.productCodes.some(value => modelKeyPart(value) === modelKeyPart(code))) {
      group.productCodes.push(code);
      // A name search retains both the old and new codes, unlike a code-only search.
      if (group.productCodes.length > 1) group.filterValue = group.name;
    }
    if (brand && !group.brands.some(value => groupKey(value) === groupKey(brand))) group.brands.push(brand);
    if (!group.categories.some(value => groupKey(value) === groupKey(category))) group.categories.push(category);
    group.warning ||= sale.historyComplete === false;
    const qty = Math.max(0, numberValue(sale.quantity));
    const cents = groupCents(sale.lineTotal);
    if (isPaymentSettlement(sale)) {
      const meta = settlementInfo(sale);
      const payment = groupCents(meta.settlementAmount);
      const source = groupedSettlementSource(sale);
      group.paymentCount += 1;
      group.paymentCents += payment;
      // If the original credit issue is visible, its full value and quantity
      // already include this payment. Show the payment as a separate detail.
      if (source && visibleIssues.has(source)) {
        group.includedPaymentCents += payment;
        continue;
      }
      group.cents += payment;
      if (!source || meta.settlementApproximate || sale.historyComplete === false || payment <= 0 || cents <= 0 || qty <= 0) {
        group.unverifiedPaymentCount += 1;
        continue;
      }
      const entry = credits.get(source);
      if (entry) {
        entry.valid &&= entry.group === group && entry.target === cents && entry.qty === qty;
        entry.cents += payment;
        entry.count += 1;
      } else {
        credits.set(source, { group, cents: payment, target: cents, qty, valid: true, count: 1 });
      }
      continue;
    }
    if (sale.status === "cancelled" || sale.status === "refunded") {
      group.invalidCount += 1;
      continue;
    }
    if (isReturnOnly(sale)) {
      group.returnQty += qty;
      group.returnCents += Math.abs(cents);
      // Only a return-only row exposes its own returned product. A swap's
      // hidden source product cannot be reconstructed from the visible list.
      group.cents -= Math.abs(cents);
      continue;
    }
    if (sale.status !== "completed") { group.invalidCount += 1; continue; }
    group.cents += cents;
    group.qty += qty;
    if (sale.dailyCategory === "credit" || sale.saleType === "credit") group.creditQty += qty;
    if (sale.recordType === "exchange" || sale.saleType === "exchange") group.exchangeQty += qty;
  }
  // Count a settled credit line once ONLY when the exact payments visible in
  // the current scope cover its full line value. A partial/legacy payment or
  // a final instalment with earlier payments outside the scope is not proof.
  for (const entry of credits.values()) {
    if (entry.valid && entry.cents === entry.target) {
      entry.group.qty += entry.qty;
      entry.group.settledQty += entry.qty;
    } else entry.group.unverifiedPaymentCount += entry.count;
  }
  return Array.from(groups.values()).sort((a,b) => b.cents-a.cents || b.qty-a.qty || a.name.localeCompare(b.name,"hu"));
}

function FilteredGroupRow({ group, categoryRow = false, active, onSelect }: {
  group: FilteredGroup; categoryRow?: boolean; active: boolean; onSelect: (value: string) => void;
}) {
  const codeLabel = group.productCodes.length > 1 ? `${integer(group.productCodes.length)} cikkszám` : group.code;
  const details = categoryRow ? "" : [...group.brands, ...group.categories, codeLabel].filter(Boolean).join(" · ");
  const detailsTitle = categoryRow ? undefined : [...group.brands, ...group.categories, ...group.productCodes].filter(Boolean).join(" · ") || undefined;
  const content = <>
    <div className="flex min-w-0 items-start justify-between gap-2 text-xs">
      <span className="min-w-0 break-words leading-relaxed text-white/90" title={group.name}>{group.name}</span>
      <span className="shrink-0 whitespace-nowrap tabular-nums text-[#d7fffd]">{money(group.cents / 100)}</span>
    </div>
    <div className="mt-1 flex min-w-0 items-start justify-between gap-2 text-[10px] leading-snug text-white/50">
      <span className="min-w-0 break-words" title={detailsTitle}>{details}</span>
      <span className="shrink-0 text-right tabular-nums text-[#d7fffd]/85">{integer(group.qty)} db</span>
    </div>
    {(group.paymentCount > 0 || group.creditQty > 0 || group.returnQty > 0 || group.exchangeQty > 0 || group.invalidCount > 0 || group.warning) ?
      <div className="mt-2 space-y-0.5 border-t border-white/[0.07] pt-1.5 text-[10px] leading-relaxed text-white/55">
        {group.creditQty > 0 ? <p>Hiteles elvitel: {integer(group.creditQty)} db</p> : null}
        {group.paymentCount > 0 ? <p className="text-[#cfe5ff]/85">Hitelbefizetés: {money(group.paymentCents/100)}{group.settledQty > 0 ? ` · ebből ${integer(group.settledQty)} db igazoltan rendezve` : ""}{group.includedPaymentCents > 0 ? ` · már a tételértékben: ${money(group.includedPaymentCents/100)}` : ""}</p> : null}
        {group.unverifiedPaymentCount > 0 ? <p>{integer(group.unverifiedPaymentCount)} befizetés · külön darabszám nem igazolható</p> : null}
        {group.exchangeQty > 0 ? <p>Csere: {integer(group.exchangeQty)} db elvitt termék</p> : null}
        {group.returnQty > 0 ? <p className="text-amber-100/85">Visszáru: {integer(group.returnQty)} db · −{money(group.returnCents/100)}</p> : null}
        {group.invalidCount > 0 ? <p className="text-amber-100/85">{integer(group.invalidCount)} nem lezárt / törölt / visszatérített sor (nem összesítve)</p> : null}
        {group.warning ? <p className="text-amber-100">Történeti adat ellenőrzendő</p> : null}
      </div> : null}
  </>;
  const className = `block w-full min-w-0 rounded-lg border px-2.5 py-2.5 text-left ${active ? "border-[#63d8d3]/60 bg-[#2a8d8b]/20" : "border-white/10 bg-[#293548]/65"}`;
  return group.filterValue ? <button type="button" aria-pressed={active} onClick={() => onSelect(group.filterValue)} className={`${className} transition hover:border-[#63d8d3]/35 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#63d8d3]`}>{content}</button>
    : <div className={className}>{content}</div>;
}

function FilteredProductsCard({ sales, brand, category, search, pending, unavailable, capped, onSelect, onClear }: {
  sales: AifAdminShopRecentSale[];
  brand: string; category: string; search: string;
  pending: boolean; unavailable: boolean; capped: boolean;
  onSelect: (name: string) => void; onClear: () => void;
}) {
  const groups = useMemo(() => groupFilteredEvents(sales, "product"), [sales]);
  const context = [brand, category].filter(Boolean).join(" · ");
  return (
    <section className={`${card} min-w-0 p-4`} aria-label="Szűrt termékek" aria-busy={pending}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Eseménynapló · modell szerint összevonva</p>
          <h3 className="mt-1 text-base text-white">Szűrt termékek</h3>
        </div>
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 text-[#bff8f5]">
          <ShoppingBag size={17} />
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        {context ? <span className="min-w-0 truncate text-[#bff8f5]" title={context}>{context}</span> : <span className="text-white/50">A napló aktuális találatai</span>}
        {!pending && !unavailable ? <span className="shrink-0 rounded-lg border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 px-2 py-1 text-[10px] tabular-nums text-[#bff8f5]">{integer(groups.length)} termék</span> : null}
      </div>
      {search ? <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#2a8d8b]/20 px-2.5 py-2 text-xs text-[#bff8f5]">
        <span className="min-w-0 truncate" title={search}>{groups.find(group => groupKey(group.filterValue) === groupKey(search))?.name || search}</span>
        <button type="button" onClick={onClear} aria-label="Termékkeresés törlése" className="shrink-0 rounded-md p-1 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#63d8d3]"><X size={14} /></button>
      </div> : null}
      {pending ? <div role="status" className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-8 text-xs text-white/55"><Loader2 size={16} className="animate-spin text-[#8ee6e2]" /> Szűrt termékek betöltése…</div>
      : unavailable ? <div role="status" className="mt-4 rounded-xl border border-white/12 px-3 py-8 text-center text-xs text-white/55">A szűrt terméklista nem tölthető be.</div>
      : groups.length ? <div className="mt-3 max-h-[440px] space-y-1.5 overflow-y-auto pr-1" aria-label="Modell szerint összevont tételek">
        {groups.map(group => <FilteredGroupRow key={group.key} group={group} active={Boolean(search && groupKey(search) === groupKey(group.filterValue))} onSelect={onSelect} />)}
      </div> : <div className="mt-4 rounded-2xl border border-dashed border-white/14 bg-white/[0.03] px-4 py-8 text-center text-xs text-white/50">Nincs a szűrésnek megfelelő tétel.</div>}
      {!pending && !unavailable && groups.some(group => group.exchangeQty > 0 || group.creditQty > 0 || group.returnQty > 0) ? <p className="mt-2 text-[10px] leading-relaxed text-white/50">A látható tételek és befizetések értéke; a csere elvitt értéke nem azonos a pénzügyi különbözettel.</p> : null}
      {!pending && !unavailable && capped ? <p className="mt-2 text-[10px] leading-relaxed text-amber-100/85">Részösszeg: a szervertől kapott, legfeljebb 500 eseménysor alapján. Szűkítsd az időszakot.</p> : null}
    </section>
  );
}

function CategoryTotalsCard({ sales, ranking, filtered, selected, pending, unavailable, capped, onSelect, onClear }: {
  sales: AifAdminShopRecentSale[]; ranking: AifAdminShopRankingItem[];
  filtered: boolean; selected: string; pending: boolean; unavailable: boolean; capped: boolean;
  onSelect: (name: string) => void; onClear: () => void;
}) {
  const groups = useMemo(() => groupFilteredEvents(sales, "category"), [sales]);
  const rows: FilteredGroup[] = filtered ? groups : ranking.slice(0,7).map(item => ({
    key: groupKey(item.name), name: item.name, filterValue: item.name, code: "", brands: [], categories: [], productCodes: [],
    cents: groupCents(item.revenue), qty: numberValue(item.qty), creditQty: 0, settledQty: 0,
    paymentCents: 0, includedPaymentCents: 0, paymentCount: 0, unverifiedPaymentCount: 0,
    returnCents: 0, returnQty: 0, exchangeQty: 0, invalidCount: 0, warning: false,
  }));
  return <section className={`${card} min-w-0 p-4`} aria-label="Alkategóriák" aria-busy={pending}>
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0"><p className="text-[9px] uppercase tracking-[0.14em] text-white/42">{filtered ? "Eseménynapló · szűrt összérték és darab" : "Forgalom és darab · rendezett hitelekkel"}</p><h3 className="mt-1 text-base text-white">{filtered ? "Szűrt alkategóriák" : "Alkategóriák"}</h3></div>
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 text-[#bff8f5]"><Layers3 size={17} /></span>
    </div>
    {selected ? <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-[#2a8d8b]/20 px-2.5 py-2 text-xs text-[#bff8f5]">
      <span className="truncate" title={selected}>{selected}</span>
      <button type="button" onClick={onClear} aria-label="Alkategória-szűrő törlése" className="shrink-0 rounded-md p-1 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#63d8d3]"><X size={14} /></button>
    </div> : null}
    {pending ? <div role="status" className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-8 text-xs text-white/55"><Loader2 size={16} className="animate-spin text-[#8ee6e2]" /> Alkategóriák betöltése…</div>
      : unavailable ? <p role="status" className="mt-4 py-8 text-center text-xs text-white/55">Az alkategóriák nem tölthetők be.</p>
      : rows.length ? <div className="mt-3 max-h-[440px] space-y-1.5 overflow-y-auto pr-1">{rows.map(group => <FilteredGroupRow key={group.key} group={group} categoryRow active={Boolean(selected && groupKey(selected) === groupKey(group.name))} onSelect={onSelect} />)}</div>
      : <div className="mt-4 rounded-2xl border border-dashed border-white/14 bg-white/[0.03] px-4 py-8 text-center text-xs text-white/50">Nincs a szűrésnek megfelelő alkategória.</div>}
    {!pending && !unavailable && filtered && capped ? <p className="mt-2 text-[10px] leading-relaxed text-amber-100/85">Részösszeg: legfeljebb 500 eseménysor alapján.</p> : null}
  </section>;
}

function PaymentDonut({
  items,
  summary,
}: {
  items: AifAdminShopOverviewResponse["payments"];
  summary?: AifAdminShopOverviewResponse["summary"];
}) {
  const colors = ["#36d8ca", "#67aaf9", "#f4b24c", "#f06478", "#aa8df3", "#9ca9b9"];
  const total = items.reduce((sum, item) => sum + numberValue(item.amount), 0);
  const totalMagnitude = items.reduce((sum, item) => sum + Math.abs(numberValue(item.amount)), 0);
  const grossValue = numberValue(summary?.salesBeforeDiscount);
  const discountValue = numberValue(summary?.discountTotal);
  const discountRate = grossValue > 0 ? discountValue / grossValue * 100 : 0;
  let cursor = 0;
  const parts = items.map((item, index) => {
    const share = totalMagnitude > 0 ? Math.abs(numberValue(item.amount)) / totalMagnitude * 100 : 0;
    const start = cursor;
    const end = cursor + share;
    cursor = end;
    return `${colors[index % colors.length]} ${start}% ${end}%`;
  });
  const background = parts.length
    ? `conic-gradient(from -90deg, ${parts.join(", ")})`
    : "conic-gradient(from -90deg, #526071 0 100%)";
  const totalText = money(total);

  return (
    <section className={`${card} overflow-hidden p-4`}>
      <div>
        <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Pénzmozgás</p>
        <h3 className="mt-1 text-base text-white">Fizetési megoszlás</h3>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="relative overflow-hidden rounded-2xl border border-[#8ce7e2]/20 bg-gradient-to-br from-[#244f59] via-[#2b5962] to-[#2c3d50] px-3 py-3">
          <span className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[#bff8f5]/52 to-transparent" />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[8px] uppercase tracking-[0.12em] text-[#d7fffd]/55">Bruttó érték</p>
            <CircleDollarSign size={14} className="text-[#8ee6e2]" />
          </div>
          <p className="mt-2 whitespace-nowrap text-[clamp(0.98rem,1.25vw,1.22rem)] font-medium tracking-tight text-white">{money(grossValue)}</p>
          <p className="mt-1 text-[9px] text-white/38">Kedvezmény előtti érték</p>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[#ffc39f]/22 bg-gradient-to-br from-[#51392f] via-[#4a3b3e] to-[#303b4d] px-3 py-3">
          <span className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[#ffd9c1]/48 to-transparent" />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[8px] uppercase tracking-[0.12em] text-white/52">Kedvezmény</p>
            <Percent size={14} className="text-[#ffc39f]" />
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <p className="text-[clamp(1.05rem,1.3vw,1.3rem)] font-medium leading-none text-white">{discountRate.toFixed(1)}%</p>
            <p className="whitespace-nowrap text-[11px] text-[#ffd9c1]">{money(discountValue)}</p>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/18">
            <div className="h-full rounded-full bg-[#ff8a4c]" style={{ width: `${Math.min(100, Math.max(0, discountRate))}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-white/8 pt-5">
        <div className="grid gap-5 sm:grid-cols-[176px_1fr] sm:items-center">
          <div className="relative mx-auto grid h-40 w-40 place-items-center">
            <div
              className="absolute inset-0 rounded-full shadow-[0_16px_34px_rgba(7,14,26,0.24),inset_0_0_0_1px_rgba(255,255,255,0.05)]"
              style={{ background }}
            />
            <div className="absolute inset-[13px] rounded-full border border-white/10 bg-[#344154] shadow-[inset_0_10px_24px_rgba(9,18,30,0.16)]" />
            <div className="absolute inset-[18px] rounded-full border border-white/[0.045]" />
            <div className="relative z-10 flex max-w-[124px] flex-col items-center justify-center text-center">
              <p className="text-[9px] uppercase tracking-[0.16em] text-white/44">Fizetve</p>
              <p
                className="mt-1.5 max-w-full whitespace-nowrap text-[clamp(0.72rem,1.05vw,0.92rem)] font-medium leading-none tracking-[-0.025em] text-white"
                title={totalText}
              >
                {totalText}
              </p>
              <span className="mt-2 h-px w-8 bg-gradient-to-r from-transparent via-[#8ce7e2]/50 to-transparent" />
            </div>
          </div>
          <div className="space-y-2">
            {items.slice(0, 6).map((item, index) => (
              <div key={item.method} className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.035] px-3 py-2">
                <span className="flex min-w-0 items-center gap-2 text-xs text-white/70">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_10px_rgba(255,255,255,0.05)]"
                    style={{ backgroundColor: colors[index % colors.length] }}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="whitespace-nowrap text-xs text-white">{money(item.amount)}</span>
              </div>
            ))}
            {!items.length ? <p className="py-4 text-center text-xs text-white/42">Nincs rögzített fizetés.</p> : null}
          </div>
        </div>
      </div>
    </section>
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
      <section role="dialog" aria-modal="true" aria-label="PDF audit típusa" className="w-full max-w-[550px] overflow-hidden rounded-[26px] border border-[#8ce7e2]/45 bg-[#303a4c] text-white shadow-[0_35px_115px_rgba(0,0,0,0.65)]">
        <header className="flex items-center gap-3 border-b border-white/12 bg-gradient-to-r from-[#224e59] via-[#27656b] to-[#2a8d8b] px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-black/10">
            <img src={AIF_PDF_ICON} alt="" className="h-7 w-7 object-contain" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.15em] text-[#d7fffd]/70">AllInFashion • Időszaki audit</p>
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
            <p className="mt-2 text-xs leading-5 text-white/70">Bruttó, időszaki bevétel, készpénz, bankkártya, kassza/műszak és megjegyzések.</p>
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

export default function AllInAdminMagazinDashboard({
  actor = "ADMIN",
  locationCode,
  locationName,
  cityName,
  otherCityHash,
  otherCityName,
}: AllInAdminMagazinDashboardProps) {
  const initialDates = useMemo(() => presetDates("today"), []);
  const [preset, setPreset] = useState<PeriodPreset>("today");
  const [draft, setDraft] = useState({
    from: initialDates.from,
    to: initialDates.to,
    employee: "",
    paymentStatus: "",
    saleType: "",
    brand: "",
    category: "",
    snCod: "",
    search: "",
  });
  const [applied, setApplied] = useState(draft);
  const [data, setData] = useState<AifAdminShopOverviewResponse | null>(null);
  const overviewKey = JSON.stringify([locationCode, applied]);
  const [loadedOverviewKey, setLoadedOverviewKey] = useState("");
  const overviewRequestRef = useRef(0);
  // A kétféle fizetéssel rendezett bizonylatoknál az ikon terméksori legyen.
  const [correctedLineMethods, setCorrectedLineMethods] = useState<Record<string, "cash" | "card">>({});
  // A fő kintlévőség az Üzleti kliensek oldal aktuális összesítését használja,
  // nem az időszaki hiteles eladások eladásnapi történeti értékét.
  const [liveDebt, setLiveDebt] = useState<{ amount: number; year: number } | null>(null);
  const [liveDebtError, setLiveDebtError] = useState("");
  const [shiftDay, setShiftDay] = useState<AifShopShiftDayOverview | null>(null);
  const [voucherReport, setVoucherReport] = useState<VoucherFinanceReport | null>(null);
  const [voucherReportError, setVoucherReportError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dailyPdfChoice, setDailyPdfChoice] = useState<{from: string; to: string; employee: string | null} | null>(null);
  const [excelDownloadBusy, setExcelDownloadBusy] = useState(false);
  const [discountView, setDiscountView] = useState<"money" | "percent">("money");
  const [marginView, setMarginView] = useState<"percent" | "money">("percent");
  const [showHistoricalCreditRows, setShowHistoricalCreditRows] = useState(false);
  const [eventLogRowNumberDescending, setEventLogRowNumberDescending] = useState(true);
  const [expandedExchangeKey, setExpandedExchangeKey] = useState<string | null>(null);
  const [expandedSettlementKey, setExpandedSettlementKey] = useState<string | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<AifAdminShopRecentSale | null>(null);
  const [saleLineNoteThreads, setSaleLineNoteThreads] = useState<Record<string, AifShopSaleLineNoteThread>>({});
  const [saleLineNoteTarget, setSaleLineNoteTarget] = useState<AifAdminShopRecentSale | null>(null);
  const [saleLineNoteDraft, setSaleLineNoteDraft] = useState("");
  const [saleLineNoteSaving, setSaleLineNoteSaving] = useState(false);
  const [saleLineNoteDeleteBusyId, setSaleLineNoteDeleteBusyId] = useState<string | null>(null);
  const [saleLineNoteDeleteConfirmId, setSaleLineNoteDeleteConfirmId] = useState<string | null>(null);
  const [saleLineNoteError, setSaleLineNoteError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AifAdminShopRecentSale | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [shopWorkflowMode, setShopWorkflowMode] = useState<AllInAdminShopWorkflowMode | null>(null);
  const [shiftRepairOpen, setShiftRepairOpen] = useState(false);

  function openAdminPdfChoice(employee: string | null = null) {
    // Freeze date range when the selection modal opens. A later filter change
    // must not silently alter the export while its confirmation is open.
    setDailyPdfChoice({from:applied.from,to:applied.to,employee});
  }

  function chooseAdminPdfMode(mode: "summary" | "full") {
    if (!dailyPdfChoice) return;
    window.open(apiAifShopDailyAuditPdfUrl({
      location:locationCode,date:dailyPdfChoice.to,
      from:dailyPdfChoice.from,to:dailyPdfChoice.to,scope:"all",
      ...(dailyPdfChoice.employee ? {employee:dailyPdfChoice.employee} : {}),mode,
    }),"_blank","noopener,noreferrer");
    setDailyPdfChoice(null);
  }

  async function downloadAdminDailyExcel(employee: string | null = null) {
    if (excelDownloadBusy) return;
    setExcelDownloadBusy(true);
    setError("");
    try {
      await apiAifDownloadShopDailyAuditExcel({
        location:locationCode,date:applied.to,
        from:applied.from,to:applied.to,scope:"all",
        ...(employee ? {employee} : {}),
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Az időszaki Excel letöltése sikertelen.");
    } finally {
      setExcelDownloadBusy(false);
    }
  }

  const load = useCallback(async () => {
    const requestId = ++overviewRequestRef.current;
    setLoading(true);
    setError("");
    setCorrectedLineMethods({});
    try {
      const debtYear = Number(localIsoDate(new Date()).slice(0, 4));
      const [response, shiftResponse, customerResult, voucherResult, correctedPayments] = await Promise.all([
        apiAifAdminShopOverview({
          location: locationCode,
          ...applied,
        }),
        apiAifShopShiftDayOverview({
          location: locationCode,
          date: applied.to || localIsoDate(new Date()),
        }).catch(() => null),
        // Ugyanaz az API és summary.currentOpenBalance mező, mint az Üzleti kliensekben.
        // A főösszeg szándékosan NEM követi a dashboard napi/termékszűrőit.
        apiAifAdminCustomersOverview({
          location: locationCode,
          year: debtYear,
          activity: "all",
          topTen: false,
          limit: 1000,
        }).then((result: AifAdminCustomersOverviewResponse) => ({
          result,
          error: "",
        })).catch((caught: unknown) => ({
          result: null as AifAdminCustomersOverviewResponse | null,
          error: caught instanceof Error ? caught.message : "A kliens-kintlévőség lekérése sikertelen.",
        })),
        loadVoucherFinanceReport({
          from: applied.from, to: applied.to, location: locationCode, employee: applied.employee || undefined,
        }).then((result) => ({ result, error: "" })).catch((caught: unknown) => ({
          result: null as VoucherFinanceReport | null,
          error: caught instanceof Error ? caught.message : "A voucher napló nem ellenőrizhető.",
        })),
        apiAifAdminCorrectedShopPaymentLines({
          location: locationCode, from: applied.from, to: applied.to,
        }).catch(() => ({ ok: true as const, methods: {} as Record<string, "cash" | "card"> })),
      ]);
      if (requestId !== overviewRequestRef.current) return;
      setCorrectedLineMethods(correctedPayments.methods || {});
      setData(response);
      setLoadedOverviewKey(overviewKey);
      setShiftDay(shiftResponse);
      setVoucherReport(voucherResult.result);
      setVoucherReportError(voucherResult.error);

      const total = customerResult.result?.summary?.currentOpenBalance;
      const validTotal = total !== null && total !== undefined &&
        Number.isFinite(Number(total)) && Number(total) >= 0;
      // Az éves kliens-összesítő nem lehet kisebb, mint az abba tartozó
      // részidőszaki, MA IS nyitott adósság. Eltérés esetén nincs hamis 0.
      const sameYearPeriod = applied.from >= `${debtYear}-01-01` &&
        applied.to <= `${debtYear}-12-31`;
      const periodOpen = Number(response.summary?.currentUnpaidTotal ?? 0);
      const mismatch = validTotal && sameYearPeriod && Number.isFinite(periodOpen) &&
        periodOpen > Number(total) + 0.01;
      if (validTotal && !mismatch) {
        setLiveDebt({ amount: Number(total), year: debtYear });
        setLiveDebtError("");
      } else {
        setLiveDebt(null);
        setLiveDebtError(mismatch
          ? "Az éves kliensösszesítő és az időszaki nyitott tartozás eltér. Ellenőrzés szükséges."
          : customerResult.error || "A jelenlegi tartozás adata nem ellenőrizhető.");
      }
    } catch (loadError: any) {
      if (requestId !== overviewRequestRef.current) return;
      setData(null);
      setLoadedOverviewKey(overviewKey);
      setCorrectedLineMethods({});
      setVoucherReport(null);
      setVoucherReportError("A pénzügyi adatok lekérése nem sikerült.");
      setLiveDebt(null);
      setLiveDebtError("A jelenlegi tartozás lekérése sikertelen.");
      setError(loadError?.message || "Az üzleti vezérlőpult adatai nem tölthetők be.");
    } finally {
      if (requestId === overviewRequestRef.current) setLoading(false);
    }
  }, [locationCode, applied, overviewKey]);

  useEffect(() => {
    void load();
    return () => { overviewRequestRef.current += 1; };
  }, [load]);

  useEffect(() => {
    const lineIds = Array.from(new Set(
      (data?.recentSales || [])
        .filter((sale) => !isPaymentSettlement(sale) && String(sale.recordType || "sale") === "sale")
        .map((sale) => String(sale.lineId || "").trim())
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
  }, [data?.recentSales, locationCode]);

  function applyPreset(nextPreset: PeriodPreset) {
    const dates = presetDates(nextPreset);
    const next = { ...draft, ...dates };
    setPreset(nextPreset);
    setDraft(next);
    setApplied(next);
  }

  function applyInstantFilter(patch: Partial<typeof draft>) {
    const next = { ...draft, ...patch };
    setPreset("custom");
    setDraft(next);
    setApplied(next);
  }

  function applyTextFilters() {
    const next = {
      ...draft,
      snCod: draft.snCod.trim(),
      search: draft.search.trim(),
    };
    setPreset("custom");
    setDraft(next);
    setApplied(next);
  }

  useEffect(() => {
    const nextSnCod = draft.snCod.trim();
    const nextSearch = draft.search.trim();

    if (
      nextSnCod === applied.snCod &&
      nextSearch === applied.search
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setPreset("custom");
      setApplied((current) => ({
        ...current,
        snCod: nextSnCod,
        search: nextSearch,
      }));
    }, 350);

    return () => window.clearTimeout(timer);
  }, [draft.snCod, draft.search, applied.snCod, applied.search]);

  function closeSaleLineNote() {
    if (saleLineNoteSaving || saleLineNoteDeleteBusyId) return;
    setSaleLineNoteTarget(null);
    setSaleLineNoteDraft("");
    setSaleLineNoteDeleteConfirmId(null);
    setSaleLineNoteError("");
  }

  function openSaleLineNote(sale: AifAdminShopRecentSale) {
    setSaleLineNoteTarget(sale);
    setSaleLineNoteDraft("");
    setSaleLineNoteDeleteConfirmId(null);
    setSaleLineNoteError("");
  }

  async function saveSaleLineNote() {
    const sale = saleLineNoteTarget;
    const note = saleLineNoteDraft.trim();
    if (!sale || !note || saleLineNoteSaving) return;
    const lineId = String(sale.lineId || "").trim();
    if (!lineId) return;

    setSaleLineNoteSaving(true);
    setSaleLineNoteError("");
    try {
      const response = await apiAifCreateShopSaleLineNote({ location: locationCode, lineId, note });
      setSaleLineNoteThreads((current) => {
        const existing = current[lineId] || {
          lineId,
          saleId: String(sale.saleId || ""),
          lineNo: numberValue(sale.lineNo),
          saleNumber: sale.saleNumber || null,
          soldAt: sale.soldAt || null,
          saleActor: sale.actor || null,
          saleNote: null,
          notes: [],
        };
        return {
          ...current,
          [lineId]: { ...existing, notes: [...(existing.notes || []), response.item] },
        };
      });
      setSaleLineNoteDraft("");
    } catch (caught: any) {
      setSaleLineNoteError(caught?.message || "A megjegyzés mentése nem sikerült.");
    } finally {
      setSaleLineNoteSaving(false);
    }
  }

  async function deleteSaleLineNote(noteId: string) {
    const sale = saleLineNoteTarget;
    const cleanId = String(noteId || "").trim();
    if (!sale || !cleanId || saleLineNoteDeleteBusyId) return;
    const lineId = String(sale.lineId || "").trim();
    if (!lineId) return;

    setSaleLineNoteDeleteBusyId(cleanId);
    setSaleLineNoteError("");
    try {
      await apiAifDeleteShopSaleLineNote({ location: locationCode, noteId: cleanId });
      setSaleLineNoteThreads((current) => {
        const existing = current[lineId];
        if (!existing) return current;
        return {
          ...current,
          [lineId]: {
            ...existing,
            notes: (existing.notes || []).filter((item) => String(item.id) !== cleanId),
          },
        };
      });
      setSaleLineNoteDeleteConfirmId(null);
    } catch (caught: any) {
      setSaleLineNoteError(caught?.message || "A megjegyzés törlése nem sikerült.");
    } finally {
      setSaleLineNoteDeleteBusyId(null);
    }
  }

  async function deleteSaleLine(mode: AifAdminShopSaleLineDeleteMode) {
    if (!deleteTarget || deleteSaving) return;
    if (!deleteTarget.lineId) {
      setDeleteError("Ehhez az eladási sorhoz a szerver nem küldött sorazonosítót. Frissítsd az oldalt; ha megmarad, a backend overview válaszát kell javítani.");
      return;
    }
    setDeleteSaving(true);
    setDeleteError("");
    setError("");
    try {
      await apiAifAdminDeleteShopSaleLine(deleteTarget.lineId, mode);
      setDeleteTarget(null);
      setDeleteError("");
      await load();
    } catch (deleteFailure: any) {
      setDeleteError(adminSaleDeleteMessage(deleteFailure));
    } finally {
      setDeleteSaving(false);
    }
  }

  const receiptLines = useMemo(() => {
    if (!receiptTarget) return [] as AifAdminShopRecentSale[];
    const matching = (data?.recentSales || []).filter(
      (sale) => !isPaymentSettlement(sale) && sale.saleId === receiptTarget.saleId
        && (sale.recordType || "sale") === (receiptTarget.recordType || "sale"),
    );
    return matching.length ? matching : [receiptTarget];
  }, [data?.recentSales, receiptTarget]);
  const receiptVisibleQty = receiptLines.reduce(
    (sum, line) => sum + numberValue(line.quantity),
    0,
  );
  const receiptVisibleDiscount = receiptLines.reduce(
    (sum, line) => sum + numberValue(line.lineDiscountAmount),
    0,
  );
  const receiptVisibleTotal = receiptLines.reduce(
    (sum, line) => sum + numberValue(line.lineTotal),
    0,
  );
  const receiptHiddenLines = receiptTarget
    ? Math.max(0, numberValue(receiptTarget.lineCount) - receiptLines.length)
    : 0;

  useEffect(() => {
    if (!receiptTarget) return;

    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setReceiptTarget(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeWithEscape, true);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeWithEscape, true);
    };
  }, [receiptTarget]);

  useEffect(() => {
    if (!saleLineNoteTarget) return;
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saleLineNoteSaving) closeSaleLineNote();
    };
    window.addEventListener("keydown", closeWithEscape, true);
    return () => window.removeEventListener("keydown", closeWithEscape, true);
  }, [saleLineNoteSaving, saleLineNoteTarget]);

  const summary = data?.summary;
  const previous = data?.previousSummary;
  const stock = data?.stockSnapshot;
  const estimatedPriceVariants = Number((stock as { estimatedPriceVariants?: number } | undefined)?.estimatedPriceVariants || 0);
  const historicalCreditSales = useMemo(
    () => (data?.recentSales || []).filter((sale) =>
      !isPaymentSettlement(sale)
      && String(sale.recordType || "sale") === "sale"
      && String(sale.saleType || "").toLowerCase() === "credit"
    ),
    [data?.recentSales],
  );
  const historicalCreditSaleNumbers = useMemo(
    () => new Set(historicalCreditSales.map((sale) => String(sale.saleNumber || "").trim()).filter(Boolean)),
    [historicalCreditSales],
  );
  // The backend uses exactly the same audited, selected-day reconstruction as
  // the seller's daily summary. Never calculate historical debt from current line totals.
  const historicalCreditTotal = numberValue(summary?.unpaidTotal);
  const periodOpenDebt = numberValue(summary?.currentUnpaidTotal);
  const periodDebtDecrease = Math.max(0, Math.round((historicalCreditTotal - periodOpenDebt) * 100) / 100);
  const historicalCreditItems = numberValue(data?.history?.creditItems ??
    historicalCreditSales.reduce((sum, sale) => sum + numberValue(sale.quantity), 0));
  const historicalCreditSalesCount = numberValue(data?.history?.creditSales ?? historicalCreditSaleNumbers.size);
  const historyComplete = data?.history?.complete !== false;
  const showCreditRowsInEventLog = showHistoricalCreditRows || applied.saleType === "credit" || applied.paymentStatus === "credit";
  const eventLogSales = useMemo(
    () => (data?.recentSales || []).filter((sale) => {
      if (showHistoricalCreditRows) {
        return !isPaymentSettlement(sale)
          && String(sale.recordType || "sale") === "sale"
          && String(sale.saleType || "").toLowerCase() === "credit";
      }
      return showCreditRowsInEventLog
        || isPaymentSettlement(sale)
        || String(sale.saleType || "").toLowerCase() !== "credit";
    }),
    [data?.recentSales, showCreditRowsInEventLog, showHistoricalCreditRows],
  );
  const productDrilldownActive = hasProductDrilldown(applied, showHistoricalCreditRows);
  const productCardPending = loading || loadedOverviewKey !== overviewKey;
  const eventLogProductCount = useMemo(
    () => eventLogSales.filter((sale) => !isPaymentSettlement(sale) && !isReturnOnly(sale)).length,
    [eventLogSales],
  );
  const eventLogRowNumbers = useMemo(() => {
    const numbers = new Map<string, number>();
    let ordinal = 0;
    for (const sale of eventLogSales) {
      if (isPaymentSettlement(sale) || isReturnOnly(sale)) continue;
      ordinal += 1;
      numbers.set(
        String(sale.lineId || sale.id || ordinal),
        eventLogRowNumberDescending ? eventLogProductCount - ordinal + 1 : ordinal,
      );
    }
    return numbers;
  }, [eventLogProductCount, eventLogRowNumberDescending, eventLogSales]);
  const dayClosure = shiftDay?.dayClosure || null;
  const dayClosureAt = dayClosure?.closedAt || dayClosure?.createdAt || null;
  const dayClosureDate = shiftDay?.date || dayClosure?.date || applied.to;
  const acceptedHandovers = useMemo(() => {
    return [...(shiftDay?.handovers || [])]
      .filter((item) => String(item.status || "").toLowerCase() === "accepted")
      .sort((a, b) => {
        const aTime = new Date(a.acceptedAt || a.createdAt || a.cutoffAt || 0).getTime();
        const bTime = new Date(b.acceptedAt || b.createdAt || b.cutoffAt || 0).getTime();
        return bTime - aTime;
      });
  }, [shiftDay]);
  const latestHandover = acceptedHandovers[0] || null;
  const latestHandoverAt = latestHandover?.acceptedAt || latestHandover?.createdAt || latestHandover?.cutoffAt || null;
  const latestHandoverOpeningCash = numberValue(latestHandover?.snapshot?.openingCash ?? 0);
  const latestHandoverCash = latestHandover?.countedCash ?? latestHandover?.expectedCash ?? 0;
  const dayClosureSnapshot = (dayClosure?.snapshot || {}) as Record<string, any>;
  const dayClosureCashBalance = (dayClosureSnapshot.cashBalance || {}) as Record<string, any>;
  const dayClosureAtMs = dayClosureAt ? new Date(dayClosureAt).getTime() : Number.POSITIVE_INFINITY;
  const closureOpeningHandover = acceptedHandovers.find((item) => {
    const value = item.acceptedAt || item.createdAt || item.cutoffAt || null;
    if (!value) return false;
    const at = new Date(value).getTime();
    return Number.isFinite(at) && at <= dayClosureAtMs;
  }) || null;
  const dayClosureOpeningCash = numberValue(
    closureOpeningHandover?.countedCash
      ?? closureOpeningHandover?.expectedCash
      ?? dayClosureCashBalance.baselineCash
      ?? dayClosureSnapshot.openingCash
      ?? 0,
  );
  const discountPercent = numberValue(summary?.salesBeforeDiscount) > 0
    ? numberValue(summary?.discountTotal) / numberValue(summary?.salesBeforeDiscount) * 100
    : 0;
  const previousDiscountPercent = numberValue(previous?.salesBeforeDiscount) > 0
    ? numberValue(previous?.discountTotal) / numberValue(previous?.salesBeforeDiscount) * 100
    : 0;
  const creditFilterActive = showHistoricalCreditRows;
  const stockSnapshotHistorical = applied.to < localIsoDate(new Date());
  const marginCostMissingQty = numberValue((summary as any)?.costMissingQty);
  const marginCostFallbackQty = numberValue((summary as any)?.costFallbackQty);
  const marginHint = marginCostMissingQty > 0
    ? `${integer(marginCostMissingQty)} db terméknél nincs vételár-adat`
    : marginCostFallbackQty > 0
      ? `${integer(marginCostFallbackQty)} db jelenlegi vételárral becsülve`
      : "TVA nélkül, eladáskori vételár alapján";

  return (
    <main
      className="min-h-screen bg-[#4e5969] p-3 text-white sm:p-4 lg:p-6"
      style={{
        backgroundImage:
          "radial-gradient(circle at 14% 8%, rgba(42,141,139,0.18), transparent 24%), radial-gradient(circle at 88% 12%, rgba(104,221,216,0.08), transparent 22%), linear-gradient(135deg, #5c6878 0%, #535f70 42%, #46515f 100%)",
      }}
    >
      <div className="mx-auto max-w-[1580px] space-y-3.5">
        <header className="relative overflow-hidden rounded-[28px] border border-[#9be9e5]/20 bg-gradient-to-r from-[#263448] via-[#2f3b4f] to-[#294a51] px-4 py-4 shadow-[0_22px_62px_rgba(15,23,42,0.30)] sm:px-5">
          <span className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[#bff8f5]/60 to-transparent" />
          <span className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-[#7bd7d4]/[0.08] blur-3xl" />
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#7bd7d4]/38 bg-[#2a8d8b]/22 text-[#cffffd]">
              <Store size={28} />
            </span>
            <div className="min-w-[280px] border-l-4 border-[#2a8d8b] pl-3">
              <p className="text-[10px] uppercase tracking-[0.19em] text-[#cffffd]/62">AllInFashion • admin üzletmonitor</p>
              <h1 className="mt-1 text-2xl tracking-tight sm:text-3xl">{cityName}</h1>
              <p className="mt-1 text-sm text-white/52">{locationName} • teljes értékesítési áttekintés</p>
            </div>

            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <span className="hidden rounded-2xl border border-white/14 bg-white/[0.055] px-3 py-2 text-xs text-white/58 lg:inline-flex lg:items-center lg:gap-2">
                <UserRound size={14} className="text-[#8ee6e2]" />
                {actor}
              </span>
              <button className={neutralButton} type="button" onClick={() => { window.location.hash = otherCityHash; }}>
                <Store size={15} />
                {otherCityName}
              </button>
              <button className={neutralButton} type="button" onClick={() => void load()} disabled={loading}>
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
                Frissítés
              </button>
              <button className={neutralButton} type="button" onClick={() => { window.location.hash = "#home"; }}>
                <Home size={15} />
                Kezdőlap
              </button>
            </div>
          </div>
        </header>

        {(dayClosure || latestHandover) ? (
          <section className="grid gap-1.5">
            {dayClosure ? (
              <div className="relative overflow-hidden rounded-[16px] border border-white/45 bg-[#E21C2A] px-3 py-2.5 shadow-[0_9px_22px_rgba(226,28,42,0.20)]">
                <span className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                <div className="grid min-w-0 grid-cols-[34px_minmax(220px,1.28fr)_82px_minmax(135px,0.82fr)_minmax(135px,0.78fr)_minmax(135px,0.78fr)_minmax(100px,0.58fr)] items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/35 bg-black/10 text-white">
                    <CheckCircle2 size={16} />
                  </span>

                  <div className="min-w-0">
                    <p className="text-[8px] uppercase tracking-[0.15em] text-white/66">Napzárás • {huDateLabel(dayClosureDate)}</p>
                    <p className="mt-0.5 truncate text-[14px] leading-tight text-white">Üzlet lezárva</p>
                  </div>

                  <div className="min-w-0 border-l border-white/18 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-white/58">Idő</p>
                    <p className="mt-0.5 whitespace-nowrap text-[14px] leading-tight text-white">{timeOnly(dayClosureAt)}</p>
                  </div>

                  <div className="min-w-0 border-l border-white/18 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-white/58">Lezárta</p>
                    <p className="mt-0.5 truncate text-[13px] leading-tight text-white" title={dayClosure.actor || "-"}>{dayClosure.actor || "-"}</p>
                  </div>

                  <div className="min-w-0 border-l border-white/18 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-white/58">Kezdő kassza</p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] leading-tight text-white">{money(dayClosureOpeningCash)}</p>
                  </div>

                  <div className="min-w-0 border-l border-white/18 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-white/58">Záró kassza</p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] leading-tight text-white">{money(dayClosure.countedCash)}</p>
                  </div>

                  <div className="min-w-0 border-l border-white/18 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-white/58">Eltérés</p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] leading-tight text-white">{money(dayClosure.cashDifference)}</p>
                  </div>
                </div>
              </div>
            ) : null}

            {latestHandover ? (
              <div className="relative overflow-hidden rounded-[16px] border border-[#8ce7e2]/48 bg-[#2a8d8b] px-3 py-2.5 shadow-[0_9px_22px_rgba(42,141,139,0.20)]">
                <span className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[#d7fffd]/70 to-transparent" />
                <div className="grid min-w-0 grid-cols-[34px_minmax(220px,1.28fr)_82px_minmax(135px,0.82fr)_minmax(135px,0.78fr)_minmax(135px,0.78fr)_minmax(100px,0.58fr)] items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/28 bg-black/10 text-white">
                    <WalletCards size={16} />
                  </span>

                  <div className="min-w-0">
                    <p className="text-[8px] uppercase tracking-[0.15em] text-[#e8fffd]/68">Műszakátadás • {acceptedHandovers.length} átadás</p>
                    <p className="mt-0.5 truncate text-[14px] leading-tight text-white" title={`${latestHandover.fromActor || "-"} → ${latestHandover.toActor || "-"}`}>
                      {latestHandover.fromActor || "-"} → {latestHandover.toActor || "-"}
                    </p>
                  </div>

                  <div className="min-w-0 border-l border-white/16 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-[#e8fffd]/58">Idő</p>
                    <p className="mt-0.5 whitespace-nowrap text-[14px] leading-tight text-white">{timeOnly(latestHandoverAt)}</p>
                  </div>

                  <div className="min-w-0 border-l border-white/16 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-[#e8fffd]/58">Átvette</p>
                    <p className="mt-0.5 truncate text-[13px] leading-tight text-white" title={latestHandover.acceptedBy || latestHandover.toActor || "-"}>
                      {latestHandover.acceptedBy || latestHandover.toActor || "-"}
                    </p>
                  </div>

                  <div className="min-w-0 border-l border-white/16 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-[#e8fffd]/58">Kezdő kassza</p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] leading-tight text-white">{money(latestHandoverOpeningCash)}</p>
                  </div>

                  <div className="min-w-0 border-l border-white/16 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-[#e8fffd]/58">Kassza</p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] leading-tight text-white">{money(latestHandoverCash)}</p>
                  </div>

                  <div className="min-w-0 border-l border-white/16 px-3 text-center">
                    <p className="text-[8px] uppercase tracking-[0.12em] text-[#e8fffd]/58">Eltérés</p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] leading-tight text-white">{money(latestHandover.cashDifference || 0)}</p>
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { key: "reservations" as const, label: "Félretett termékek", hint: "Lejáratok és kliensfoglalások", icon: Bookmark },
            { key: "returns" as const, label: "Visszáru", hint: "Cserék, visszavételek, árfeloldások", icon: RotateCcw },
            { key: "shifts" as const, label: "Műszakátadások", hint: "Kasszaátadás és eltérések", icon: WalletCards },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setShopWorkflowMode(item.key)}
                className="group flex min-h-[74px] items-center gap-3 rounded-[20px] border border-white/15 bg-gradient-to-br from-[#3b485c] to-[#313d4f] px-4 text-left shadow-[0_12px_28px_rgba(15,23,42,0.16)] transition hover:-translate-y-0.5 hover:border-[#8ce7e2]/38 hover:from-[#3f5266] hover:to-[#34465a] active:translate-y-0 active:scale-[0.99]"
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#7bd7d4]/28 bg-[#2a8d8b]/14 text-[#cffffd]">
                  <Icon size={19} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm text-white">{item.label}</span>
                  <span className="mt-1 block truncate text-[10px] text-white/43">{item.hint}</span>
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShiftRepairOpen(true)}
            className="group relative flex min-h-[74px] items-center gap-3 overflow-hidden rounded-[20px] border border-[#ff8792]/70 bg-[#d91f32] px-4 text-left shadow-[0_14px_34px_rgba(217,31,50,0.34),0_0_24px_rgba(217,31,50,0.12)] transition hover:-translate-y-0.5 hover:border-[#ffb0b8]/85 hover:bg-[#ef2940] hover:shadow-[0_16px_38px_rgba(239,41,64,0.42),0_0_30px_rgba(239,41,64,0.18)] active:translate-y-0 active:scale-[0.99]"
          >
            <span className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent" />
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/34 bg-black/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <Wrench size={19} />
            </span>
            <span className="relative min-w-0">
              <span className="block text-sm text-white">Műszak javítás</span>
              <span className="mt-1 block truncate text-[10px] text-white/76">Hibás napzárás feloldása</span>
            </span>
          </button>
        </section>

        <section className={`${card} overflow-visible border-[#9be9e5]/20 bg-gradient-to-br from-[#37475c] via-[#334154] to-[#2d394b] p-4 shadow-[0_18px_42px_rgba(15,23,42,0.20)]`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Filter size={17} className="text-[#8ee6e2]" />
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Időszak és szűrés</p>
                <h2 className="mt-0.5 text-base">Mit nézzünk?</h2>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button"
                onClick={() => {
                  openAdminPdfChoice();
                }}
                title="Teljes üzleti PDF a kiválasztott időszakra: minden eladó, külön bontásban"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#B5EDE9]/40 bg-[#2a8d8b] px-2.5 text-xs text-white hover:bg-[#319c99]">
                <img src={AIF_PDF_ICON} alt="" className="h-5 w-5 object-contain" /> Teljes PDF
              </button>
              <button type="button"
                onClick={() => void downloadAdminDailyExcel()}
                disabled={excelDownloadBusy}
                title="Egyetlen teljes XLSX munkafüzet a kiválasztott időszak összes auditadatával"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#B5EDE9]/36 bg-[#344154] px-2.5 text-xs text-white transition hover:bg-[#46556B] disabled:opacity-45">
                {excelDownloadBusy ? <Loader2 size={15} className="animate-spin" /> : <img src={AIF_EXCEL_ICON} alt="" className="h-5 w-5 rounded object-contain" />}
                Teljes XLS
              </button>
              {applied.employee ? (
                <button type="button" onClick={() => {
                  openAdminPdfChoice(applied.employee);
                }} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#B5EDE9]/36 bg-[#344154] px-2.5 text-xs text-white hover:bg-[#46556B]" title={`${applied.employee} időszaki auditja`}>
                  <img src={AIF_PDF_ICON} alt="" className="h-5 w-5 object-contain" /> Eladó PDF
                </button>
              ) : null}
              {applied.employee ? (
                <button type="button" disabled={excelDownloadBusy}
                  onClick={() => void downloadAdminDailyExcel(applied.employee)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#B5EDE9]/30 bg-[#344154] px-2.5 text-xs text-white transition hover:bg-[#46556B] disabled:opacity-45"
                  title={`${applied.employee} időszaki auditja Excelben`}>
                  <img src={AIF_EXCEL_ICON} alt="" className="h-5 w-5 rounded object-contain" /> Eladó XLS
                </button>
              ) : null}
              {[
                ["today", "Ma"],
                ["yesterday", "Tegnap"],
                ["last7", "7 nap"],
                ["month", "Hónap"],
                ["lastMonth", "Előző hónap"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => applyPreset(value as PeriodPreset)}
                  className={`h-8 rounded-lg border px-3 text-[11px] transition ${
                    preset === value
                      ? "border-[#a8f5f1]/55 bg-gradient-to-r from-[#238985] to-[#2a9a96] text-white shadow-[0_6px_16px_rgba(42,141,139,0.22)]"
                      : "border-white/14 bg-[#2d394b]/72 text-white/70 hover:border-[#7bd7d4]/28 hover:bg-[#39475c]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-[170px_170px_minmax(190px,1fr)_minmax(190px,1fr)_minmax(190px,1fr)]">
              <div className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                <span>Ettől</span>
                <HungarianDatePicker
                  value={draft.from}
                  ariaLabel="Kezdő dátum"
                  onChange={(value) => {
                    const nextTo = draft.to && draft.to < value ? value : draft.to;
                    applyInstantFilter({ from: value, to: nextTo });
                  }}
                />
              </div>
              <div className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                <span>Eddig</span>
                <HungarianDatePicker
                  value={draft.to}
                  ariaLabel="Záró dátum"
                  onChange={(value) => {
                    const nextFrom = draft.from && draft.from > value ? value : draft.from;
                    applyInstantFilter({ to: value, from: nextFrom });
                  }}
                />
              </div>
              <label className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                Eladó
                <SmartSelect
                  value={draft.employee}
                  onChange={(value) => applyInstantFilter({ employee: value })}
                  placeholder="Minden eladó"
                  options={[{ value: "", label: "Minden eladó" }, ...(data?.filterOptions.employees || []).map((value) => ({ value, label: value }))]}
                />
              </label>
              <label className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                Fizetés
                <SmartSelect
                  value={draft.paymentStatus}
                  onChange={(value) => applyInstantFilter({ paymentStatus: value })}
                  placeholder="Minden fizetés"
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
              <label className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                Típus
                <SmartSelect
                  value={draft.saleType}
                  onChange={(value) => applyInstantFilter({ saleType: value })}
                  placeholder="Minden eladás"
                  options={[
                    { value: "", label: "Minden eladás" },
                    { value: "sale", label: "Normál eladás" },
                    { value: "reservation", label: "Félretett" },
                    { value: "credit", label: "Hitel" },
                  ]}
                />
              </label>
            </div>

            <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-[minmax(190px,0.8fr)_minmax(190px,0.8fr)_minmax(190px,0.8fr)_minmax(320px,1.8fr)]">
              <label className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                Márka
                <SmartSelect
                  value={draft.brand}
                  onChange={(value) => applyInstantFilter({ brand: value })}
                  placeholder="Minden márka"
                  options={[{ value: "", label: "Minden márka" }, ...(data?.filterOptions.brands || []).map((value) => ({ value, label: value }))]}
                />
              </label>
              <label className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                Alkategória
                <SmartSelect
                  value={draft.category}
                  onChange={(value) => applyInstantFilter({ category: value })}
                  placeholder="Minden alkategória"
                  options={[{ value: "", label: "Minden alkategória" }, ...(data?.filterOptions.categories || []).map((value) => ({ value, label: value }))]}
                />
              </label>
              <label className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                S/N/COD
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 text-white/38" size={15} />
                  <input
                    className={`${inputClass} pl-9`}
                    value={draft.snCod}
                    onChange={(event) => setDraft({ ...draft, snCod: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") applyTextFilters();
                    }}
                    placeholder="Pl. CAM007"
                    autoComplete="off"
                  />
                </div>
              </label>

              <label className="grid min-w-0 gap-1 text-[9px] uppercase tracking-[0.1em] text-white/48">
                Keresés
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 text-white/38" size={15} />
                  <input
                    className={`${inputClass} pl-9`}
                    value={draft.search}
                    onChange={(event) => setDraft({ ...draft, search: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") applyTextFilters();
                    }}
                    placeholder="Bizonylat, kliens, termék..."
                  />
                </div>
              </label>
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-2xl border border-rose-200/30 bg-rose-500/14 px-4 py-3 text-sm text-rose-50">
            {error}
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <MetricCard
            title="Bruttó"
            value={money(summary?.salesBeforeDiscount)}
            hint="Kedvezmény előtt • hitelbefizetésekkel"
            icon={CircleDollarSign}
            current={numberValue(summary?.salesBeforeDiscount)}
            previous={numberValue(previous?.salesBeforeDiscount)}
            tone="accent"
          />
          <MetricCard
            title="Napi bevétel"
            value={money(summary?.revenue)}
            hint="TVA-val, kedvezmény után • befizetésekkel"
            icon={CircleDollarSign}
            current={numberValue(summary?.revenue)}
            previous={numberValue(previous?.revenue)}
            tone="success"
          />
          <SalesVolumeCard
            transactions={numberValue(summary?.transactions)}
            itemsSold={numberValue(summary?.itemsSold)}
            previousTransactions={numberValue(previous?.transactions)}
            previousItemsSold={numberValue(previous?.itemsSold)}
            settledCreditItems={numberValue((summary as (AifAdminShopOverviewResponse["summary"] & { settledCreditItems?: number }) | undefined)?.settledCreditItems)}
          />
          <MetricCard
            title="Kedvezmény"
            value={discountView === "percent" ? `${discountPercent.toFixed(1)}%` : money(summary?.discountTotal)}
            hint={discountView === "percent" ? `${money(summary?.discountTotal)} összes kedvezmény` : "Kattints a százalékos nézethez"}
            icon={Percent}
            current={discountView === "percent" ? discountPercent : numberValue(summary?.discountTotal)}
            previous={discountView === "percent" ? previousDiscountPercent : numberValue(previous?.discountTotal)}
            tone="accent"
            onClick={() => setDiscountView((current) => current === "money" ? "percent" : "money")}
            actionLabel={discountView === "percent" ? "RON" : "%"}
          />
          <DebtOverviewCard
            periodValue={numberValue(summary?.currentUnpaidTotal)}
            periodLabel={applied.from === applied.to
              ? (applied.to === localIsoDate(new Date()) ? "Mai kintlévőség" : "A kiválasztott napból még nyitott")
              : "Az időszakból még nyitott"}
            allTimeValue={liveDebt?.amount ?? null}
            allTimeError={liveDebtError}
            allTimeYear={liveDebt?.year ?? null}
            filterActive={showHistoricalCreditRows}
            onToggleFilter={() => setShowHistoricalCreditRows((current) => !current)}
            onOpenClients={() => { window.location.hash = "#allinadminclients"; }}
          />
          <MetricCard
            title="Becsült árrés"
            value={marginView === "percent" ? `${numberValue(summary?.grossMargin).toFixed(1)}%` : money(summary?.grossProfit)}
            hint={marginHint}
            icon={TrendingUp}
            current={marginView === "percent" ? numberValue(summary?.grossMargin) : numberValue(summary?.grossProfit)}
            previous={marginView === "percent" ? numberValue(previous?.grossMargin) : numberValue(previous?.grossProfit)}
            tone="success"
            onClick={() => setMarginView((current) => current === "percent" ? "money" : "percent")}
            actionLabel={marginView === "percent" ? "RON" : "%"}
          />
        </section>

        <section className={`${card} p-4`} aria-label="Ajándékutalvány pénzügyi naplója">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/14 bg-white/[0.05] text-[#bff8f5]"><Gift size={19} /></span>
              <div>
                <p className="text-[9px] uppercase tracking-[0.12em] text-white/48">Külön pénzügyi nyilvántartás</p>
                <h2 className="mt-0.5 text-base text-white">Ajándékutalványok • {applied.employee || "minden eladó"}</h2>
              </div>
            </div>
            <span className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[10px] text-white/55">A ruhaforgalom nem változik</span>
          </div>
          {voucherReportError ? (
            <div role="alert" className="mt-3 rounded-xl border border-rose-300/28 bg-rose-500/10 p-3 text-xs text-rose-50">{voucherReportError} • A hiányzó adatot nem mutatjuk nulla bevételnek.</div>
          ) : voucherReport ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
              {[
                ["Értékesített utalvány", money(voucherReport.issuedTotal), `${voucherReport.issuedCount} aktiválás`],
                ["Beváltott érték", money(voucherReport.redeemedTotal), "Nem új pénzbevétel"],
                ["Utalványra visszaírva", money(voucherReport.restoredTotal), `${voucherReport.restoredCount} visszáru · nem pénz`],
                ["Készpénzes kiadás", money(voucherReport.issuedByMethod.cash), "Kasszába befolyt"],
                ["Kártyás / átutalásos", money(voucherReport.issuedByMethod.card + voucherReport.issuedByMethod.bank_transfer), "Banki pénzbevétel"],
                ["Fennálló egyenleg", money(voucherReport.outstandingAsOf), `Az időszak végén • teljes üzlet`],
              ].map(([label, value, hint]) => (
                <div key={label} className="min-w-0 rounded-xl border border-white/10 bg-[#293548] p-3">
                  <p className="text-[9px] uppercase tracking-[0.10em] text-white/48">{label}</p>
                  <p className="mt-2 truncate text-[17px] tabular-nums text-white" title={value}>{value}</p>
                  <p className="mt-1 text-[10px] text-white/45">{hint}</p>
                </div>
              ))}
            </div>
          ) : <p className="mt-3 text-xs text-white/55">Utalványadatok ellenőrzése…</p>}
          <p className="mt-3 text-[10px] leading-5 text-white/46">A kiválasztott időszak és eladó szerinti kiadás/beváltás a külön utalványnaplóból származik. A fennálló egyenleg üzletszintű, az eladószűrőtől független. A beváltott összeg már része a termék eladási értékének, új befizetésnek nem számít.</p>
        </section>

        <section className={`${card} flex flex-wrap items-center gap-3 px-4 py-3`} aria-label="Hitelállomány időszaki egyeztetése">
          <div className="min-w-[160px] flex-1">
            <p className="text-[9px] uppercase tracking-[0.10em] text-white/48">Időszaki hiteles elvitel</p>
            <p className="mt-1 text-[15px] tabular-nums text-white/90">{historyComplete ? money(historicalCreditTotal) : "Ellenőrzendő"}</p>
            <p className="mt-1 text-[10px] text-white/45">Eladásnapon fennálló tartozás • nem a mai kintlévőség</p>
          </div>
          <div className="min-w-[160px] flex-1 border-l border-white/12 pl-3">
            <p className="text-[9px] uppercase tracking-[0.10em] text-white/48">Ebből ma is nyitott</p>
            <p className="mt-1 text-[15px] tabular-nums text-[#d7fffd]">{historyComplete ? money(periodOpenDebt) : "Ellenőrzendő"}</p>
            <p className="mt-1 text-[10px] text-white/45">A kiválasztott időszak eladásainak jelenlegi tartozása</p>
          </div>
          <div className="min-w-[145px] flex-1 border-l border-white/12 pl-3">
            <p className="text-[9px] uppercase tracking-[0.10em] text-white/48">Azóta csökkent</p>
            <p className="mt-1 text-[15px] tabular-nums text-white/90">{historyComplete ? money(periodDebtDecrease) : "Ellenőrzendő"}</p>
            <p className="mt-1 text-[10px] text-white/45">Későbbi fizetés, visszáru vagy engedmény</p>
          </div>
          <button
            type="button"
            onClick={() => setShowHistoricalCreditRows((current) => !current)}
            className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-xl border border-[#8ce7e2]/35 bg-[#2a8d8b]/18 px-3 text-[11px] text-[#d7fffd] transition hover:bg-[#2a8d8b]/35"
            title="A kiválasztott időszak történeti hiteles eladásai az eseménynaplóban"
          >
            <ReceiptText size={14} /> {creditFilterActive ? "Hitelnapló bezárása" : "Időszaki hitelnapló"}
          </button>
        </section>

        <section className="grid gap-3 lg:grid-cols-[1.35fr_1fr]">
          <div className={`${card} p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">
                  {stockSnapshotHistorical ? "Visszaszámolt készletpillanat" : "Élő készletpillanat"}
                </p>
                <h2 className="mt-1 text-base">
                  {stockSnapshotHistorical ? `Az üzlet készlete ${huDateLabel(applied.to)} zárásakor` : "Az üzlet jelenlegi állapota"}
                </h2>
              </div>
              <span className="rounded-full border border-[#7bd7d4]/22 bg-[#2a8d8b]/10 px-3 py-1 text-[10px] text-[#cffffd]/70">
                {data?.location.name || locationName}{stockSnapshotHistorical ? ` • ${huDateLabel(applied.to)}` : ""}
              </span>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              {[
                ["Készlet", `${integer(stock?.totalQty)} db`, Boxes],
                ["Elérhető", `${integer(stock?.availableQty)} db`, PackageCheck],
                ["Foglalt", `${integer(stock?.reservedQty)} db`, Clock3],
                [stockSnapshotHistorical ? "Készletérték" : "Szabad készletérték", money(stock?.retailValue), CircleDollarSign],
                ["Alacsony készlet", integer(stock?.lowStockVariants), AlertTriangle],
              ].map(([title, value, Icon]) => (
                <div key={String(title)} className="rounded-2xl border border-white/10 bg-[#2b3749] px-3 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[9px] uppercase tracking-[0.1em] text-white/42">{String(title)}</p>
                    <Icon size={14} className="text-[#8ee6e2]" />
                  </div>
                  <p className="mt-2 text-lg text-white">{String(value)}</p>
                  {["Szabad készletérték", "Készletérték"].includes(String(title)) ? (
                    <p className="mt-1 text-[10px] leading-4 text-white/52" title={stockSnapshotHistorical ? "A múltbeli foglalás nem rekonstruálható; a teljes visszaszámolt készlet értéke." : "Elérhető darabszám × aktuális eladási ár. A vásárlói kedvezmény nem árazza át a bent maradt készletet."}>
                      {stockSnapshotHistorical
                        ? estimatedPriceVariants > 0 ? `Becsült ár: ${estimatedPriceVariants} változat • korabeli foglalás nélkül` : "Korabeli árak • korabeli foglalás nélkül"
                        : "Aktuális eladási áron • foglalt nélkül"}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className={`${card} p-4`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Értékesítési kép</p>
                <h2 className="mt-1 text-base">Csak a kiválasztott üzleti eladások</h2>
              </div>
              <span className="rounded-full border border-[#7bd7d4]/22 bg-[#2a8d8b]/10 px-3 py-1 text-[10px] text-[#cffffd]/70">
                Rendezett hitelekkel
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {[
                ["Eladott • rendezett hitelekkel", `${integer(summary?.itemsSold)} db`, "text-[#bff8f5]"],
                ["Eladások • új tranzakciók", integer(summary?.transactions), "text-white"],
                ["Fizetve", money(summary?.paidTotal), "text-emerald-100"],
                ["Kedvezmény", money(summary?.discountTotal), "text-amber-50"],
              ].map(([title, value, tone]) => (
                <div key={String(title)} className="min-w-0 rounded-2xl border border-white/10 bg-[#2b3749] px-3 py-3">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-white/42">{String(title)}</p>
                  <p className={`mt-2 truncate text-base ${String(tone)}`} title={String(value)}>{String(value)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-3 xl:grid-cols-[2fr_1fr]">
          <div className={`${card} p-4`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Forgalmi grafikon</p>
                <h2 className="mt-1 text-base">Napi forgalom alakulása</h2>
              </div>
              <div className="flex items-center gap-4 text-[10px] text-white/48">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#49d2ca]" /> Forgalom • befizetésekkel</span>
                <span>{data?.period.from} → {data?.period.to}</span>
              </div>
            </div>
            <RevenueChart data={data?.trend || []} />
          </div>

          <PaymentDonut items={data?.payments || []} summary={summary} />
        </section>

        <section className="grid gap-3 xl:grid-cols-3">
          <p className="col-span-full text-xs text-white/60">
            A hitelbefizetés összege a befizetés napján jelenik meg. A hiteles termék darabszáma a terméksor teljes rendezésekor, egyszer számít bele. A napi új eladások száma ettől külön érték.
          </p>
          <RankingBars title="Márkák teljesítménye" subtitle="Forgalom • hitelbefizetésekkel együtt" items={data?.brands || []} icon={Tags}
            selectedName={applied.brand}
            onSelect={(item) => applyInstantFilter({ brand: applied.brand === item.name ? "" : item.name })}
            onClear={() => applyInstantFilter({ brand: "" })}
          />
          <CategoryTotalsCard sales={eventLogSales} ranking={data?.categories || []} filtered={productDrilldownActive}
            selected={applied.category} pending={productCardPending} unavailable={!data} capped={(data?.recentSales?.length || 0) >= 500}
            onSelect={(name) => applyInstantFilter({ category: groupKey(applied.category) === groupKey(name) ? "" : name })}
            onClear={() => applyInstantFilter({ category: "" })}
          />
          {productDrilldownActive ? (
            <FilteredProductsCard sales={eventLogSales} brand={applied.brand} category={applied.category} search={applied.search}
              pending={productCardPending} unavailable={!data} capped={(data?.recentSales?.length || 0) >= 500}
              onSelect={(name) => applyInstantFilter({ search: groupKey(applied.search) === groupKey(name) ? "" : name })}
              onClear={() => applyInstantFilter({ search: "" })}
            />
          ) : (
            <RankingBars title="Top termékek" subtitle="Forgalom • hitelbefizetésekkel együtt" items={productCardPending ? [] : data?.products || []} icon={ShoppingBag}
              filterLabel="Termékkeresés" selectLabel="szűrés erre a termékre"
              selectedName={applied.search}
              onSelect={(item) => applyInstantFilter({ search: applied.search === item.name ? "" : item.name })}
              onClear={() => applyInstantFilter({ search: "" })}
            />
          )}
        </section>

        {/* Independent read-only ledger; never used as an input to the financial cards. */}
        <AllInSettlementAttribution key={locationCode} locationCode={locationCode} from={applied.from} to={applied.to} employee={applied.employee || undefined} admin refreshKey={data?.generatedAt} />

        <section className="grid gap-3">
          <div className={`${card} overflow-hidden`}>
            <div className="border-b border-white/10 px-4 py-3">
              <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Csapat</p>
              <h2 className="mt-1 text-base">Eladók teljesítménye • rendezett hitelekkel</h2>
              <p className="mt-1.5 text-[11px] leading-5 text-white/60">A hitelbefizetés forgalma és a teljesen rendezett hiteles termék darabszáma a fizetés napján, a befizetést elszámoló eladónál jelenik meg. Az eredeti hiteles elvitel a kiadó eladónál marad. Ez nem új tranzakció. A fenti befizetéskövetés külön tájékoztatás, nem hozzáadandó forgalom.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-xs">
                <thead className="bg-[#293548] text-[9px] uppercase tracking-[0.08em] text-white/45">
                  <tr>
                    <th className="px-3 py-3 text-left">Eladó</th>
                    <th className="px-3 py-3 text-right">Forgalom</th>
                    <th className="px-3 py-3 text-center">Eladás</th>
                    <th className="px-3 py-3 text-center">Darab</th>
                    <th className="px-3 py-3 text-right">Kedvezmény</th>
                    <th className="px-3 py-3 text-right" title="Az eladás napján fennálló időszaki hitel, nem a mai tényleges kintlévőség">Eladásnapi hitel</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.employees || []).map((item) => (
                    <tr key={item.actor} className="border-t border-white/8 hover:bg-white/[0.035]">
                      <td className="px-3 py-3"><span className="flex items-center gap-2"><UserRound size={14} className="text-[#8ee6e2]" />{item.actor}<button type="button" title={`${item.actor} napi auditja PDF-ben`} aria-label={`${item.actor} PDF export`} onClick={() => {
                        openAdminPdfChoice(item.actor);
                      }} className="ml-2 inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#8ce7e2]/30 bg-[#2a8d8b]/18 px-2 text-white hover:bg-[#2a8d8b]/40"><img src={AIF_PDF_ICON} alt="" className="h-5 w-5 object-contain" /><span className="text-[10px]">PDF</span></button></span></td>
                      <td className="px-3 py-3 text-right">{money(item.revenue)}</td>
                      <td className="px-3 py-3 text-center">{integer(item.transactions)}</td>
                      <td className="px-3 py-3 text-center">{integer(item.itemsSold)}</td>
                      <td className="px-3 py-3 text-right text-amber-50">{money(item.discountTotal)}</td>
                      <td className="px-3 py-3 text-right text-rose-50">{money(item.unpaidTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data?.employees.length ? <div className="px-4 py-10 text-center text-xs text-white/42">Nincs eladói teljesítményadat.</div> : null}
            </div>
          </div>

          <div className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div>
                <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Eseménynapló</p>
                <h2 className="mt-1 text-base">{showHistoricalCreditRows ? "Napi hiteles elvitelek" : "Eladott termékek és fizetési események"}</h2>
              </div>
              <span className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[10px] text-white/50">
                {showHistoricalCreditRows
                  ? `${integer(historicalCreditItems)} db hitellel elvive • ${historicalCreditSalesCount} bizonylat`
                  : `${integer(summary?.itemsSold)} db eladva • ${eventLogSales.length} sor`}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1280px] border-collapse text-xs">
                <thead className="bg-[#293548] text-[9px] uppercase tracking-[0.08em] text-white/45">
                  <tr>
                    <th className="w-[54px] min-w-[54px] px-2 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setEventLogRowNumberDescending((current) => !current)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#8fe9e5]/45 bg-[#2a8d8b] text-white shadow-[0_4px_12px_rgba(42,141,139,0.22)] transition hover:bg-[#319c99]"
                        title={eventLogRowNumberDescending ? `Kattintás: 1 → ${eventLogProductCount} számozás` : `Kattintás: ${eventLogProductCount} → 1 számozás`}
                        aria-label="Eladott terméksorok számozási irányának megfordítása"
                      >
                        {eventLogRowNumberDescending ? <ChevronDown size={14} strokeWidth={2.4} /> : <ChevronUp size={14} strokeWidth={2.4} />}
                      </button>
                    </th>
                    <th className="px-3 py-3 text-left">Termék</th>
                    <th className="whitespace-nowrap px-3 py-3 text-left">Időpont</th>
                    <th className="px-3 py-3 text-left">Eladó / kliens</th>
                    <th className="min-w-[130px] px-2 py-3 text-center">Típus</th>
                    <th className="px-3 py-3 text-center">Darab</th>
                    <th className="min-w-[205px] px-3 py-3 text-right">Árazás</th>
                    <th className="px-3 py-3 text-right">{showHistoricalCreditRows ? "Aznap fennálló / most" : "Hátralévő"}</th>
                    <th className="min-w-[142px] px-2 py-3 text-center">Állapot</th>
                    <th className="sticky right-0 z-20 w-[46px] min-w-[46px] max-w-[46px] border-l border-white/8 bg-[#293548] px-1 py-3 text-center shadow-[-6px_0_12px_rgba(15,23,42,0.12)]">
                      <span className="sr-only">Műveletek</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {eventLogSales.map((sale, index) => {
                    const settlement = isPaymentSettlement(sale);
                    const settlementMeta = settlementInfo(sale);
                    const lineNoteThread = !settlement ? saleLineNoteThreads[String(sale.lineId || "")] || null : null;
                    const productNoteText = String(lineNoteThread?.notes?.slice(-1)[0]?.note || lineNoteThread?.saleNote || "").trim();
                    const hasProductNote = Boolean(productNoteText || lineNoteThread?.notes?.length);
                    const returnOnly = isReturnOnly(sale);
                    const rowNumber = settlement || returnOnly
                      ? null
                      : eventLogRowNumbers.get(String(sale.lineId || sale.id || index)) ?? null;
                    const isExchange = !settlement && (sale.recordType === "exchange" || sale.saleType === "exchange");
                    const exchangeId = String(sale.exchangeId || sale.saleId || "");
                    const exchangeKey = `${locationCode}:${applied.from}:${applied.to}:${applied.employee}:${exchangeId}:${sale.lineId || index}`;
                    const exchangeExpanded = expandedExchangeKey === exchangeKey;
                    const exchangeRegionId = `admin-exchange-${sale.lineId || sale.id || index}`;
                    const settlementKey = `${locationCode}:${applied.from}:${applied.to}:${sale.lineId || sale.id || index}`;
                    const settlementExpanded = settlement && expandedSettlementKey === settlementKey;
                    const settlementRegionId = `admin-settlement-${sale.lineId || sale.id || index}`;
                    return (
                    <Fragment key={`${sale.recordType || "sale"}:${sale.lineId || sale.id || index}`}>
                    <tr
                      className={`group border-t align-top ${
                        settlement
                          ? "border-[#9bc8ff]/18 bg-[#31506a]/24 hover:bg-[#365974]/32"
                          : "border-white/8 hover:bg-white/[0.035]"
                      }`}
                    >
                      <td className="w-[54px] min-w-[54px] px-2 py-3 text-center align-middle">
                        {rowNumber !== null ? (
                          <span
                            className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl border border-[#7bd7d4]/28 bg-[#2a8d8b]/14 px-2 text-[12px] font-medium tabular-nums text-[#d7fffd]"
                            title={`${rowNumber}. eladott terméksor`}
                            aria-label={`${rowNumber}. eladott terméksor`}
                          >
                            {rowNumber}
                          </span>
                        ) : returnOnly ? (
                          <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl border border-amber-200/25 bg-amber-400/10 px-2 text-[9px] text-amber-100" title="Visszáru, nem új termékeladás">VÁ</span>
                        ) : (
                          <span
                            className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl border border-[#9bc8ff]/30 bg-[#3978b9]/14 px-2 text-[9px] text-[#d9ecff]"
                            title="Fizetési esemény, nem új termékeladás"
                            aria-label="Fizetési esemény"
                          >
                            FIZ
                          </span>
                        )}
                      </td>
                      <td className="min-w-[300px] px-3 py-3">
                        <div className="flex items-start gap-3">
                          <ProductThumb
                            src={sale.imageUrl}
                            alt={sale.productTitle || sale.saleNumber}
                          />
                          <div className="min-w-0 pt-0.5">
                            <p className="max-w-[275px] truncate text-white" title={sale.productTitle || "Nincs mentett termék"}>
                              {sale.productTitle || "Nincs mentett termék"}
                            </p>
                            <p className="mt-1 max-w-[275px] truncate text-[10px] text-white/50" title={[sale.brandName, sale.subcategoryName, sale.colorName, sale.size].filter(Boolean).join(" • ")}>
                              {[sale.brandName, sale.subcategoryName, sale.colorName, sale.size].filter(Boolean).join(" • ") || "–"}
                            </p>
                            <p className="mt-1 max-w-[275px] truncate text-[10px] text-[#9be9e5]/70" title={[sale.productCode, sale.barcode].filter(Boolean).join(" • ")}>
                              {[sale.productCode ? `Kód: ${sale.productCode}` : "", sale.barcode ? `Vonalkód: ${sale.barcode}` : ""].filter(Boolean).join(" • ") || ""}
                            </p>
                            {settlement ? (
                              <div className="mt-2 flex max-w-[268px] items-start gap-1.5 rounded-lg border border-[#9bc8ff]/25 bg-[#3978b9]/12 px-2 py-1.5 text-[10px] leading-[1.45] text-[#d9ecff]">
                                <WalletCards size={12} className="mt-0.5 shrink-0 text-[#9bc8ff]" />
                                <span className="min-w-0 break-words">{settlementMeta.originalSoldAt && sale.soldAt && localIsoDate(new Date(settlementMeta.originalSoldAt)) === localIsoDate(new Date(sale.soldAt)) ? "Aznapi hitel rendezése." : "Korábbi vásárlás befizetése."} Nem új eladás, nincs készletmozgás.</span>
                              </div>
                            ) : sale.dailyCategory === "credit" ? (
                              <div className="mt-2 flex max-w-[268px] items-start gap-1.5 rounded-lg border border-rose-200/22 bg-rose-500/8 px-2 py-1.5 text-[10px] leading-[1.45] text-rose-100/85">
                                <WalletCards size={12} className="mt-0.5 shrink-0" />
                                <span className="min-w-0 break-words">
                                  Hiteles elvitel · aznapi állapot
                                  {numberValue(sale.returnedLaterQty) > 0 ? ` · később ${integer(sale.returnedLaterQty)} db visszahozva` : ""}
                                  {sale.paidLaterAt ? " · később rendezve" : ""}
                                  {sale.historyComplete === false ? " · audit ellenőrzendő" : ""}
                                </span>
                              </div>
                            ) : null}
                            {hasProductNote ? (
                              <div className="mt-2 flex max-w-[268px] items-start gap-1.5 rounded-lg border border-[#7bd7d4]/26 bg-[#2a8d8b]/12 px-2 py-1.5 text-[10px] leading-[1.4] text-[#d7fffd]/90" title={productNoteText}>
                                <Mail size={12} className="mt-0.5 shrink-0" />
                                <span className="min-w-0 line-clamp-2 break-words">{productNoteText || "Megjegyzés"}</span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-white/62">
                        <p>{dateTime(sale.soldAt)}</p>
                        {settlementMeta.originalSoldAt ? (
                          <p className="mt-1 text-[10px] text-[#cfe5ff]/62">Eladás: {dateTime(settlementMeta.originalSoldAt)}</p>
                        ) : null}
                      </td>
                      <td className="min-w-[145px] px-3 py-3">
                        {settlement ? <SettlementActors originalActor={settlementMeta.settlementOriginalActor}
                          receiptActor={settlementMeta.settlementReceiptActor} reportActor={sale.actor}
                          originalSoldAt={settlementMeta.originalSoldAt} paidAt={sale.soldAt} approximate={settlementMeta.settlementApproximate} /> : <p>{sale.actor || "-"}</p>}
                        {sale.transferId ? (
                          <p className="mt-1 rounded-lg border border-[#9be9e5]/30 bg-[#2a8d8b]/15 px-2 py-1 text-[10px] text-[#bff8f5]" title="Elfogadott eladói elszámolási átvezetés, nem új készletmozgás">
                            Átvezetve: {sale.transferredFrom || sale.originalActor || "-"} → {sale.transferredTo || sale.actor}
                            {sale.transferDecidedAt ? ` • Jóváhagyva: ${dateTime(sale.transferDecidedAt)}` : ""}
                          </p>
                        ) : null}
                        {settlementInfo(sale).moneyTransferredFrom ? (
                          <p className="mt-1 rounded-lg border border-[#9be9e5]/30 bg-[#108D8B]/12 px-2 py-1 text-[10px] text-[#bff8f5]"
                            title="Csak az eladói pénzelszámolás változott, a termék és az eredeti bizonylat változatlan">
                            Pénz: {settlementInfo(sale).moneyTransferredFrom} → {settlementInfo(sale).moneyTransferredTo}
                            {settlementInfo(sale).moneyTransferAcceptedAt ? ` • Jóváhagyva: ${dateTime(settlementInfo(sale).moneyTransferAcceptedAt)}` : ""}
                          </p>
                        ) : null}
                        <p className="mt-1 text-[10px] text-white/42">{sale.customerName || "Nincs kliens megadva"}</p>
                      </td>
                      <td className="min-w-[130px] px-2 py-3 text-center align-middle">
                        {isExchange ? (
                          <button type="button" aria-expanded={exchangeExpanded} aria-controls={exchangeRegionId}
                            onClick={() => setExpandedExchangeKey(exchangeExpanded ? null : exchangeKey)}
                            className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-[#8ee6e2]/20 bg-[#2a8d8b]/20 px-2.5 text-xs text-[#cffffd] transition hover:bg-[#2a8d8b]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8ee6e2]">
                            <ArrowRightLeft size={13} />{returnOnly ? "Visszáru" : "Csere"}<ChevronDown size={13} className={exchangeExpanded ? "rotate-180" : ""} />
                          </button>
                        ) : settlement ? (
                          <button type="button" aria-expanded={settlementExpanded} aria-controls={settlementRegionId}
                            onClick={() => setExpandedSettlementKey(settlementExpanded ? null : settlementKey)}
                            className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-[#9bc8ff]/35 bg-[#3978b9]/15 px-2 text-[10px] text-[#d9ecff] transition hover:bg-[#3978b9]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#9bc8ff]">
                            <WalletCards size={12} /> Hitelbefizetés <ChevronDown size={12} className={settlementExpanded ? "rotate-180" : ""} />
                          </button>
                        ) : <span
                          className={`inline-flex max-w-full items-center justify-center rounded-lg border px-2 py-1.5 text-[10px] leading-tight ${settlement
                            ? "whitespace-nowrap border-[#9bc8ff]/35 bg-[#3978b9]/15 text-[#d9ecff]"
                            : saleTypeBadge(sale.saleType, sale.balanceDue)}`}
                          title={settlement ? "Hiteles vásárlás tartozásának befizetése" : settlementTypeLabel(sale)}
                        >
                          {settlementTypeLabel(sale)}
                        </span>}
                      </td>
                      <td className="px-3 py-3 text-center"><span className="inline-flex min-w-10 justify-center rounded-lg border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 px-2 py-1.5 text-[#d5fffd]">{integer(sale.quantity)}</span></td>
                      <td className="min-w-[205px] px-3 py-2.5 text-right">
                        <SalePriceBreakdown sale={sale} compact />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right text-rose-50">
                        {sale.historyComplete === false ? "Ellenőrzendő" : money(sale.balanceDue)}
                        {sale.dailyCategory === "credit" && sale.currentBalanceDue != null ? (
                          <span className="mt-1 block text-[9px] text-white/46">
                            Most: {numberValue(sale.currentBalanceDue) > 0.005 ? money(sale.currentBalanceDue) : "rendezve"}
                          </span>
                        ) : null}
                      </td>
                      <td className="w-[142px] min-w-[142px] px-2 py-3 align-middle">
                        <div className="flex min-w-0 flex-col items-center justify-center gap-2">
                          {returnOnly ? (
                            <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-200/25 bg-amber-400/10 px-2 py-1 text-[10px] text-amber-100"><RotateCcw size={12} /> Visszavéve</span>
                          ) : settlement ? (
                            <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#9bc8ff]/38 bg-[#3978b9]/14 px-2 py-1 text-center text-[10px] leading-[1.3] text-[#d9ecff]" title="Hiteles vásárlás befizetési eseménye, nem új eladás">
                              <CheckCircle2 size={12} className="shrink-0" /> Rögzítve
                            </span>
                          ) : (
                            <span className={`inline-flex items-center justify-center rounded-lg border px-2 py-1 text-center text-[10px] leading-[1.3] ${statusBadge(sale.status)}`}>
                              {saleStatusLabel(sale.status)}
                            </span>
                          )}
                          {(() => {
                            const method = String(
                              correctedLineMethods[String(sale.lineId || "")]
                                || (sale as AifAdminShopRecentSale & { paymentMethod?: string | null }).paymentMethod
                                || sale.settlementMethod || ""
                            ).trim().toLowerCase();

                            if (returnOnly) return <span className="text-[10px] text-white/55">{numberValue(sale.exchangeDifference) === 0 ? "0 pénzügyi különbözet" : "Részletek a lenyílóban"}</span>;
                            if (sale.dailyCategory === "credit") {
                              return (
                                <span className="inline-flex items-center justify-center rounded-lg border border-red-300/40 bg-[#E21C2A] px-2 py-1 text-center text-[10px] leading-[1.3] text-white">
                                  {sale.historyComplete === false ? "Ellenőrzendő" : "Hitel aznap"}
                                </span>
                              );
                            }
                            // The payment icon gets its own row; it must not push the status off screen.
                            if (method && (settlement || sale.paymentStatus === "paid")) {
                              return sale.cashCardPayment ? <span className="inline-flex" title={`Bizonylat: KP ${money(sale.cashCardPayment.cash)} + kártya ${money(sale.cashCardPayment.card)}`}><PaymentMethodIcon method="cash_card"/></span> : <PaymentMethodIcon method={method} />;
                            }
                            return (
                              <span className={`inline-flex items-center justify-center rounded-lg border px-2 py-1 text-center text-[10px] leading-[1.3] ${paymentBadge(sale.paymentStatus)}`}>
                                {paymentLabel(sale.paymentStatus)}
                              </span>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="sticky right-0 z-10 w-[46px] min-w-[46px] max-w-[46px] border-l border-white/8 bg-[#344154] px-1 py-2.5 text-center shadow-[-6px_0_12px_rgba(15,23,42,0.12)] transition-colors group-hover:bg-[#39475a]">
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          <SaleRowActionMenu
                            sale={sale}
                            onReceipt={(selected) => {
                              if (returnOnly) setExpandedExchangeKey(exchangeKey);
                              else setReceiptTarget(selected);
                            }}
                            onDelete={(sale) => {
                              setDeleteError("");
                              setDeleteTarget(sale);
                            }}
                          />
                          {!settlement && String(sale.recordType || "sale") === "sale" ? (
                            <button
                              type="button"
                              onClick={() => openSaleLineNote(sale)}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition active:scale-[0.95] ${
                                hasProductNote
                                  ? "border-[#8ce7e2]/48 bg-[#2a8d8b] text-white shadow-[0_6px_16px_rgba(42,141,139,0.24)] hover:border-[#bff8f5]/72 hover:bg-[#319c99]"
                                  : "border-[#8ce7e2]/30 bg-[#2a8d8b]/10 text-[#bff8f5] hover:border-[#8ce7e2]/58 hover:bg-[#2a8d8b]/22"
                              }`}
                              title={hasProductNote ? "Termékmegjegyzések" : "Megjegyzés hozzáadása"}
                              aria-label={hasProductNote ? "Termékmegjegyzések" : "Megjegyzés hozzáadása"}
                            >
                              {hasProductNote ? <Mail size={14} strokeWidth={2.1} /> : <Plus size={15} strokeWidth={2.4} />}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    {settlementExpanded ? (
                      <tr className="border-t border-[#9bc8ff]/15 bg-[#293548]">
                        <td colSpan={10} className="p-3">
                          <div id={settlementRegionId} role="region" aria-label="Hitelbefizetés részletei" className="rounded-2xl border border-[#9bc8ff]/20 bg-[#243245] p-3 sm:p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#cfe5ff]">
                              <span className="flex items-center gap-2"><WalletCards size={15} /> {sale.saleNumber} · {sale.productTitle || "Termék"}</span>
                              <span>{sale.customerName || "Nincs kliens megadva"}</span>
                            </div>
                            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                              {[["Eredeti eladás", dateTime(settlementMeta.originalSoldAt)], ["Befizetés", dateTime(sale.soldAt)], [settlementMeta.settlementApproximate ? "Becsült terméksori rész" : "Terméksori befizetés", money(settlementMeta.settlementAmount)], ["Eredetileg kiadta", settlementMeta.settlementOriginalActor || "Nem ismert"], ["Pénzt átvette", settlementMeta.settlementReceiptActor || "Nem ismert"], ["Befizetés elszámolása", sale.actor || "Nem ismert"]].map(([label,value]) => (
                                <div key={label} className="min-w-0 rounded-xl bg-white/[0.04] px-3 py-2"><p className="text-[10px] text-white/55">{label}</p><p className="mt-1 break-words text-sm tabular-nums text-white">{value}</p></div>
                              ))}
                            </div>
                            <p className="mt-2 text-[11px] text-white/55">{settlementMeta.settlementApproximate ? "Régi befizetés: arányos terméksori felosztás. " : ""}A befizetés nem új eladás és nem mozgat készletet.</p>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                    {isExchange && exchangeExpanded ? (
                      <tr className="border-t border-[#8ee6e2]/10 bg-[#293548]">
                        <td colSpan={10} className="p-3">
                          <div id={exchangeRegionId} role="region" aria-label="Csere részletei">
                            <AdminExchangeDetails key={exchangeKey} locationCode={locationCode} exchangeId={exchangeId} />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                    );
                  })}
                </tbody>
              </table>
              {!eventLogSales.length ? (
                <div className="px-4 py-12 text-center">
                  <ReceiptText className="mx-auto text-[#7bd7d4]/70" size={28} />
                  <p className="mt-2 text-sm text-white">Nincs eladási vagy fizetési esemény ebben az időszakban.</p>
                  <p className="mt-1 text-xs text-white/42">{showHistoricalCreditRows ? "Itt az adott nap hitellel elvitt termékei látszanak, a későbbi rendezések nélkül." : "A lista az eladásokat, cseréket, visszárukat és az aznapi vagy későbbi hitelbefizetéseket is mutatja."}</p>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </div>

      {saleLineNoteTarget ? (() => {
        const lineId = String(saleLineNoteTarget.lineId || "");
        const thread = saleLineNoteThreads[lineId] || null;
        const notes = thread?.notes || [];
        return (
          <div
            className="fixed inset-0 z-[315] grid place-items-center bg-slate-950/82 px-4 py-6 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.currentTarget === event.target) closeSaleLineNote();
            }}
          >
            <section className="flex max-h-[88vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[24px] border border-[#8ce7e2]/30 bg-[#303a4c] shadow-[0_34px_110px_rgba(0,0,0,0.62)]">
              <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#214a50] via-[#27666a] to-[#2a8d8b] px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/28 bg-black/10 text-white">
                    {notes.length ? <Mail size={20} /> : <Plus size={21} />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#d7fffd]/66">Termékmegjegyzés</p>
                    <h3 className="mt-1 truncate text-lg text-white">{saleLineNoteTarget.productTitle || saleLineNoteTarget.saleNumber}</h3>
                    <p className="mt-1 text-[11px] text-white/58">
                      {saleLineNoteTarget.saleNumber} • {dateTime(saleLineNoteTarget.soldAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saleLineNoteSaving || Boolean(saleLineNoteDeleteBusyId)}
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
                      <p className="mt-2 text-[10px] text-white/38">{thread.saleActor || saleLineNoteTarget.actor || "-"}</p>
                    </div>
                  ) : null}

                  {notes.map((item) => {
                    const deleteConfirm = saleLineNoteDeleteConfirmId === item.id;
                    const deleting = saleLineNoteDeleteBusyId === item.id;
                    return (
                      <div key={item.id} className="rounded-2xl border border-[#8ce7e2]/22 bg-[#203f49] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                        <p className="whitespace-pre-wrap break-words text-[13px] leading-5 text-white">{item.note}</p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/42">
                          <span>{item.actor || "-"}</span>
                          <span className="flex items-center gap-2">
                            <span>{item.createdAt ? dateTime(item.createdAt) : ""}</span>
                            {deleteConfirm ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deleting}
                                  onClick={() => setSaleLineNoteDeleteConfirmId(null)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/14 bg-white/[0.04] text-white/60 transition hover:bg-white/[0.09] disabled:opacity-40"
                                  title="Mégse"
                                  aria-label="Megjegyzés törlésének megszakítása"
                                >
                                  <X size={13} />
                                </button>
                                <button
                                  type="button"
                                  disabled={deleting}
                                  onClick={() => void deleteSaleLineNote(item.id)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#ff8792] bg-[#E21C2A] px-3 text-[10px] font-medium text-white shadow-[0_6px_16px_rgba(226,28,42,0.34)] transition hover:bg-[#c91522] hover:shadow-[0_8px_20px_rgba(226,28,42,0.44)] active:scale-[0.97] disabled:opacity-40"
                                  title="Megjegyzés végleges eltávolítása"
                                >
                                  {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                                  Törlés
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={Boolean(saleLineNoteDeleteBusyId)}
                                onClick={() => setSaleLineNoteDeleteConfirmId(item.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#ff8792] bg-[#E21C2A] text-white shadow-[0_6px_16px_rgba(226,28,42,0.32)] transition hover:bg-[#c91522] hover:shadow-[0_8px_20px_rgba(226,28,42,0.42)] active:scale-[0.96] disabled:opacity-35"
                                title="Megjegyzés törlése"
                                aria-label="Megjegyzés törlése"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}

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
          </div>
        );
      })() : null}

      {receiptTarget ? (
        <div
          className="fixed inset-0 z-[310] grid place-items-center bg-slate-950/82 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setReceiptTarget(null);
          }}
        >
          <section className="flex max-h-[90vh] w-full max-w-[860px] flex-col overflow-hidden rounded-[26px] border border-[#9be9e5]/28 bg-[#303a4c] shadow-[0_34px_110px_rgba(0,0,0,0.62)]">
            <header className="flex items-start justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#25354a] to-[#28565c] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#9be9e5]/32 bg-[#2a8d8b]/22 text-[#d7fffd]">
                  <ReceiptText size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-white/45">{receiptTarget.saleType === "exchange" ? "Cserebizonylat" : "Eladási bizonylat"}</p>
                  <h3 className="mt-1 truncate text-xl text-white">{receiptTarget.saleNumber}</h3>
                  <p className="mt-1 text-xs text-white/48">{dateTime(receiptTarget.soldAt)} • {locationName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] text-white transition hover:bg-white/[0.1]"
                aria-label="Bizonylat bezárása"
              >
                <X size={18} />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Eladó", receiptTarget.transferId
                    ? `${receiptTarget.actor || "-"} (átvezetve: ${receiptTarget.transferredFrom || receiptTarget.originalActor || "-"} → ${receiptTarget.actor || "-"})`
                    : (receiptTarget.actor || "-")],
                  ["Kliens", receiptTarget.customerName || "Nincs kliens"],
                  ["Eladás típusa", saleTypeDisplayLabel(receiptTarget.saleType, receiptTarget.balanceDue)],
                  ["Fizetés", paymentLabel(receiptTarget.paymentStatus)],
                ].map(([label, value]) => (
                  <div key={String(label)} className="min-w-0 rounded-xl border border-white/10 bg-[#293548] px-3 py-2.5">
                    <p className="text-[9px] uppercase tracking-[0.1em] text-white/38">{String(label)}</p>
                    <p className="mt-1 truncate text-sm text-white/84" title={String(value)}>{String(value)}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className={`rounded-full border px-2.5 py-1 text-[10px] ${statusBadge(receiptTarget.status)}`}>
                  {saleStatusLabel(receiptTarget.status)}
                </span>
                <span className={`rounded-full border px-2.5 py-1 text-[10px] ${paymentBadge(receiptTarget.paymentStatus)}`}>
                  {paymentLabel(receiptTarget.paymentStatus)}
                </span>
              </div>

              {receiptTarget.cashCardPayment ? <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl border border-[#9be9e5]/25 bg-[#244f55] px-4 py-3 text-xs"><span className="text-white/60">Bizonylat fizetési bontása</span><span className="inline-flex items-center gap-2"><Banknote size={16} className="text-[#8ce7e2]"/>{money(receiptTarget.cashCardPayment.cash)}</span><span className="inline-flex items-center gap-2"><CreditCard size={16} className="text-[#9bc8ff]"/>{money(receiptTarget.cashCardPayment.card)}</span></div>:null}
              {receiptTarget.saleType === "exchange" ? (
                <div className="mt-4 rounded-2xl border border-[#9be9e5]/28 bg-[#2a8d8b]/14 px-4 py-3">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-[#d7fffd]/58">Csere pénzügyi különbözete</p>
                  <p className="mt-1 text-lg text-white">{money(receiptTarget.exchangeDifference ?? receiptTarget.total)}</p>
                  <p className="mt-1 text-[10px] text-white/48">A terméksorok lent a saját teljes eladási árukkal látszanak; ez az összeg csak a kliens által fizetett vagy visszakapott különbözet.</p>
                </div>
              ) : null}

              <section className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#293548]">
                <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.12em] text-white/38">Tételek</p>
                    <p className="mt-0.5 text-sm text-white">{receiptLines.length} terméksor • {integer(receiptVisibleQty)} db</p>
                  </div>
                  <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[10px] text-white/50">
                    {money(receiptVisibleTotal)}
                  </span>
                </div>

                <div className="divide-y divide-white/8">
                  {receiptLines.map((line, index) => (
                    <div key={`${line.lineId}-${index}`} className="flex items-start gap-3 px-4 py-3">
                      <ProductThumb src={line.imageUrl} alt={line.productTitle || line.saleNumber} />
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="truncate text-sm text-white" title={line.productTitle || "Nincs mentett termék"}>
                          {line.productTitle || "Nincs mentett termék"}
                        </p>
                        <p className="mt-1 truncate text-[10px] text-white/45" title={[line.brandName, line.subcategoryName, line.colorName, line.size].filter(Boolean).join(" • ")}>
                          {[line.brandName, line.subcategoryName, line.colorName, line.size].filter(Boolean).join(" • ") || "–"}
                        </p>
                        <p className="mt-1 truncate text-[10px] text-[#9be9e5]/65">
                          {[line.productCode ? `Kód: ${line.productCode}` : "", line.barcode ? `Vonalkód: ${line.barcode}` : ""].filter(Boolean).join(" • ")}
                        </p>
                        {line.transferId ? (
                          <p className="mt-1 text-[10px] text-[#bff8f5]">
                            Eladói átvezetés: {line.transferredFrom || line.originalActor || "-"} → {line.transferredTo || line.actor}
                          </p>
                        ) : null}
                      </div>
                      <div className="shrink-0">
                        <div className="mb-2 flex justify-end">
                          <span className="inline-flex min-w-10 justify-center rounded-lg border border-[#7bd7d4]/22 bg-[#2a8d8b]/12 px-2 py-1 text-[11px] text-[#d5fffd]">{integer(line.quantity)} db</span>
                        </div>
                        <SalePriceBreakdown sale={line} compact />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {receiptHiddenLines > 0 ? (
                <div className="mt-3 rounded-xl border border-amber-200/24 bg-amber-400/10 px-3 py-2.5 text-xs text-amber-50/82">
                  A jelenlegi szűrés miatt még {integer(receiptHiddenLines)} bizonylatsor nincs benne ebben az előnézetben.
                </div>
              ) : null}

              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {[
                  ["Látható darab", `${integer(receiptVisibleQty)} db`, "text-white"],
                  ["Kedvezmény", money(receiptVisibleDiscount), "text-amber-50"],
                  ["Látható összeg", money(receiptVisibleTotal), "text-[#d7fffd]"],
                ].map(([label, value, tone]) => (
                  <div key={String(label)} className="rounded-xl border border-white/10 bg-[#293548] px-3 py-2.5">
                    <p className="text-[9px] uppercase tracking-[0.1em] text-white/38">{String(label)}</p>
                    <p className={`mt-1 text-sm ${String(tone)}`}>{String(value)}</p>
                  </div>
                ))}
              </div>

              {numberValue(receiptTarget.balanceDue) > 0 ? (
                <div className="mt-3 rounded-xl border border-rose-200/24 bg-rose-500/12 px-3 py-2.5 text-sm text-rose-50">
                  Hátralévő összeg: <strong className="font-normal">{money(receiptTarget.balanceDue)}</strong>
                </div>
              ) : null}
            </div>

            <footer className="flex justify-end border-t border-white/12 bg-[#293548] px-5 py-4">
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm text-white transition hover:bg-white/[0.1]"
              >
                <X size={16} /> Bezárás
              </button>
            </footer>
          </section>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className="fixed inset-0 z-[320] grid place-items-center bg-slate-950/82 px-4 backdrop-blur-sm">
          <section className="w-full max-w-[620px] overflow-hidden rounded-[26px] border border-white/18 bg-[#303a4c] shadow-[0_34px_110px_rgba(0,0,0,0.62)]">
            <header className="flex items-start justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#4b2834] to-[#303a4c] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-rose-200/30 bg-rose-500/16 text-rose-50"><Trash2 size={20} /></span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-rose-100/60">Eladási sor törlése</p>
                  <h3 className="mt-1 truncate text-xl text-white">{deleteTarget.productTitle || deleteTarget.saleNumber}</h3>
                  <p className="mt-1 text-xs text-white/48">{dateTime(deleteTarget.soldAt)} • {deleteTarget.saleNumber} • {integer(deleteTarget.quantity)} db</p>
                </div>
              </div>
              <button type="button" disabled={deleteSaving} onClick={() => { setDeleteTarget(null); setDeleteError(""); }} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] text-white hover:bg-white/[0.1] disabled:opacity-50"><X size={18} /></button>
            </header>

            <div className="space-y-3 p-5">
              <p className="text-sm text-white/78">Mit csináljon a rendszer a készlettel?</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={deleteSaving}
                  onClick={() => void deleteSaleLine("restore_stock")}
                  className="min-h-[126px] rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] p-4 text-left text-white transition hover:bg-[#319c99] active:scale-[0.99] disabled:opacity-55"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-black/10"><RotateCcw size={19} /></span>
                  <strong className="mt-3 block text-base font-normal">Törlés + készlet visszaállítása</strong>
                  <span className="mt-1 block text-xs leading-relaxed text-white/72">A sor törlődik, és {integer(deleteTarget.quantity)} db visszakerül a(z) {locationName} készletébe.</span>
                </button>

                <button
                  type="button"
                  disabled={deleteSaving}
                  onClick={() => void deleteSaleLine("permanent")}
                  className="min-h-[126px] rounded-2xl border border-rose-300/55 bg-rose-600 p-4 text-left text-white transition hover:bg-rose-500 active:scale-[0.99] disabled:opacity-55"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-black/10"><Trash2 size={19} /></span>
                  <strong className="mt-3 block text-base font-normal">Végleges törlés</strong>
                  <span className="mt-1 block text-xs leading-relaxed text-white/76">A sor eltűnik az eladásokból, de a jelenlegi raktárkészlethez a rendszer nem nyúl.</span>
                </button>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#273243] px-3 py-2.5 text-xs text-white/52">
                Többtermékes bizonylatnál csak ez a terméksor törlődik. Ha ez az utolsó terméksor, maga a bizonylat is megszűnik.
              </div>
              {deleteError ? (
                <div className="rounded-xl border border-rose-300/35 bg-rose-600/18 px-3 py-3 text-sm leading-5 text-rose-50">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={17} className="mt-0.5 shrink-0 text-rose-200" />
                    <div>
                      <p className="font-medium text-white">A törlés most nem hajtható végre</p>
                      <p className="mt-1 text-xs leading-5 text-rose-50/82">{deleteError}</p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <footer className="flex justify-end border-t border-white/12 bg-[#293548] px-5 py-4">
              <button type="button" disabled={deleteSaving} onClick={() => { setDeleteTarget(null); setDeleteError(""); }} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm text-white hover:bg-white/[0.1] disabled:opacity-50">
                <X size={16} /> Mégse
              </button>
            </footer>
          </section>
        </div>
      ) : null}

      <AllInAdminShopWorkflows
        open={shopWorkflowMode !== null}
        initialMode={shopWorkflowMode || "reservations"}
        actor={actor}
        onClose={() => setShopWorkflowMode(null)}
      />

      <AllInAdminShiftRepair
        open={shiftRepairOpen}
        actor={actor}
        locations={[{ code: locationCode, name: locationName, cityName }]}
        initialLocationCode={locationCode}
        onClose={() => setShiftRepairOpen(false)}
        onRepaired={() => load()}
      />

      {dailyPdfChoice ? <AifAuditPdfChoiceDialog
        date={dailyPdfChoice.from===dailyPdfChoice.to ? huDateLabel(dailyPdfChoice.from) : `${huDateLabel(dailyPdfChoice.from)} – ${huDateLabel(dailyPdfChoice.to)}`}
        subject={dailyPdfChoice.employee || cityName}
        onClose={() => setDailyPdfChoice(null)}
        onChoose={chooseAdminPdfMode}
      /> : null}

      {loading ? (
        <div className="fixed inset-0 z-[300] grid place-items-center bg-slate-950/28 backdrop-blur-[2px]">
          <div className="flex items-center gap-3 rounded-2xl border border-white/18 bg-[#263348] px-5 py-4 shadow-2xl">
            <Loader2 className="animate-spin text-[#8ee6e2]" size={22} />
            <span className="text-sm text-white">Üzleti adatok betöltése...</span>
          </div>
        </div>
      ) : null}
    </main>
  );
}
