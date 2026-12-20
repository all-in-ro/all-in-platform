import { warehousePrp, WarehousePrpLine } from "../components/AllInWarehousePrp";
import { priceShopCart } from "../../api/lib/aifSalePricing.js";
import { useSmsCoupon } from "../components/aif/sms/SmsCouponBox";
import AllInSellerTransfers from "./AllInSellerTransfers";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Banknote,
  Barcode,
  CheckCircle2,
  Clock3,
  CreditCard,
  ChevronDown,
  Filter,
  Landmark,
  KeyRound,
  Loader2,
  LogOut,
  Minus,
  PackageSearch,
  Plus,
  Receipt,
  Gift,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  X,
  Percent,
  Save,
  Phone,
  Mail,
  MapPin,
} from "lucide-react";
import {
  apiAifCompleteShopSale,
  apiAifCreateShopCustomer,
  apiAifListRomaniaCounties,
  apiAifListRomaniaLocalities,
  apiAifListShopCustomers,
  apiAifShopSaleCatalog,
  type AifRomaniaCounty,
  type AifRomaniaLocality,
  type AifShopCustomer,
  type AifShopSaleCatalogItem,
  type AifShopSalePaymentMethod,
  type AifCashCardPayment,
  type AifShopSaleResult,
} from "../lib/aif/api";
import { useAifCategorySizeRules, aifCategoryIsChildOf, aifMatchesCategory, aifSizeTypesForCategory, aifSizeMatchesType, aifSizeKey, aifHasConfiguredSizeLink, aifFallbackSizeLabels } from "../lib/aif/subcategorySizeFilters";

type Props = {
  locationCode: string;
  locationName: string;
  cityName: string;
  homeHash: string;
  shopId?: string;
  defaultCountyCode?: string;
  administrationEnabled?: boolean;
  actor?: string;
  role?: "admin" | "shop";
  onLogout?: () => void | Promise<void>;
};

type CartLine = Omit<AifShopSaleCatalogItem, "prpRon"> & {
  quantity: number;
  discountPercent: number;
};

type CustomerDraft = {
  fullName: string;
  phone: string;
  email: string;
  countyCode: string;
  localityCode: string;
  postalCode: string;
  address: string;
  note: string;
};

type DiscountEditor = {
  variantId: string;
  value: string;
};

type CustomerModalMode = "search" | "new";
type SaleVoucherInfo = {
  code: string; language: "HU" | "RO"; status: string;
  balance: string | number; issued_value: string | number; expires_on?: string | null;
};

type SaleErrorDialog = {
  title: string;
  message: string;
  hint?: string | null;
  code?: string | null;
};

const EMPTY_CUSTOMER: CustomerDraft = {
  fullName: "",
  phone: "",
  email: "",
  countyCode: "",
  localityCode: "",
  postalCode: "",
  address: "",
  note: "",
};

const PAYMENT_OPTIONS: Array<{
  method: AifShopSalePaymentMethod | "cash_card";
  label: string;
  description: string;
  icon: typeof Banknote;
}> = [
  { method: "cash", label: "Készpénz", description: "Teljes összeg készpénzben", icon: Banknote },
  { method: "card", label: "Bankkártya", description: "POS terminálos fizetés", icon: CreditCard },
  { method: "cash_card", label: "Készpénz + Bankkártya", description: "Vegyes fizetés", icon: Banknote },
  { method: "bank_transfer", label: "Átutalás", description: "Banki átutalással rendezve", icon: Landmark },
  { method: "credit", label: "Utólag fizet", description: "Hitelként, vevőhöz kapcsolva", icon: Clock3 },
];

function formatMoney(value: number) {
  return new Intl.NumberFormat("ro-RO", {
    style: "currency",
    currency: "RON",
    minimumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function moneyInputValue(value: unknown) {
  const normalized = String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(",", ".");
  if (!normalized) return 0;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function roundMoney(value: number) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function priceCart(cart: CartLine[], credit: boolean) {
  return priceShopCart(cart.map(line => ({
    variantId: line.variantId,
    quantity: line.quantity,
    listPrice: numberValue(line.sellPrice),
    discountPercent: line.discountPercent,
  })), credit);
}

function createRequestKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sale-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function catalogIdentity(item: AifShopSaleCatalogItem) {
  return String(item.variantId || "");
}

function productCode(item: AifShopSaleCatalogItem) {
  return item.productCode || item.modelCode || item.internalSku || item.barcode || "–";
}

function preferredCountyCode(locationCode: Props["locationCode"]) {
  if (locationCode === "magazin_targu_secuiesc") return "CV";
  if (locationCode === "main_warehouse") return "HR";
  return "";
}

function customerAddressLabel(customer: AifShopCustomer) {
  const locality = customer.localityName || customer.city || "";
  const county = customer.countyName || "";
  return [[locality, county].filter(Boolean).join(", "), customer.address, customer.postalCode]
    .filter(Boolean)
    .join(" • ");
}

function exactCatalogMatch(item: AifShopSaleCatalogItem, query: string) {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return false;
  return [item.barcode, item.internalSku, item.productCode]
    .filter(Boolean)
    .some((value) => String(value).trim().toLowerCase() === wanted);
}

const SHOP_ADMIN_UNLOCK_TTL_MS = 10 * 60 * 1000;

function shopAdministrationUnlockKey(shopId: string) {
  return `allin:shop-administration-unlock:${shopId}`;
}

function normalizeEmployeeAccessCode(value: string) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  const prefixed = normalized.match(/^AIF-(?:C|K)-([A-Z0-9]{4,64})$/);
  return (prefixed?.[1] || normalized.replace(/[^A-Z0-9]/g, "")).slice(0, 64);
}

function saleErrorDialogFrom(caught: unknown): SaleErrorDialog {
  const error = caught as Error & { code?: string; status?: number; statusCode?: number };
  const code = String(error?.code || "");
  const message = caught instanceof Error
    ? caught.message
    : "Az eladás lezárása nem sikerült.";


  if (code === "shop_day_closed") {
    return {
      title: "A nap le van zárva",
      message,
      hint: "Hívd az Admint. A Műszakátadásoknál a Hibás napzárás javítása gombbal tudja helyreállítani.",
      code,
    };
  }
  if (code === "shift_handover_incoming_pending") {
    return {
      title: "Műszakátadás vár rád",
      message,
      hint: "Nyisd meg az Adminisztrációt, számold meg a készpénzt és fogadd el az átadást.",
      code,
    };
  }
  if (code === "shift_handover_outgoing_pending") {
    return {
      title: "A műszakod átadásra vár",
      message,
      hint: "Az átvevőnek kell elfogadnia a kasszát. Ha mégsem váltotok, vond vissza az átadást az Adminisztrációban.",
      code,
    };
  }
  if (code === "shift_handover_location_pending") {
    return {
      title: "Műszakátadás folyamatban",
      message,
      hint: "A kassza átvételét be kell fejezni, addig új eladás nem rögzíthető.",
      code,
    };
  }

  const status = Number(error?.status || error?.statusCode || 0);
  return {
    title: status === 403 ? "Nincs jogosultság" : "Az eladás nem rögzíthető",
    message,
    hint: status >= 500 ? "Próbáld újra. Ha ismét jelentkezik, jelezd az Adminnak." : null,
    code: code || null,
  };
}

// AIF_CASH_CARD_PAYMENT_20261202
// Separate the entered value from the calculated complement. No float addition
// or independently rounded second amount can change the total.
function splitInputBani(value: string) {
  const raw = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{0,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
function validCashCardPayment(split: AifCashCardPayment | null, total: number) {
  if (!split) return false;
  const cash = splitInputBani(String(split.cash)), card = splitInputBani(String(split.card));
  return cash !== null && card !== null && cash > 0 && card > 0 && cash + card === Math.round(total * 100);
}
function CashCardPaymentDialog({ total, initial, onConfirm, onClose }: {
  total: number; initial: AifCashCardPayment | null;
  onConfirm: (split: AifCashCardPayment) => void; onClose: () => void;
}) {
  const [edited, setEdited] = useState<"cash" | "card">("cash");
  const [value, setValue] = useState(initial ? initial.cash.toFixed(2).replace(".", ",") : "");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLFormElement | null>(null);
  const totalBani = Math.round(total * 100);
  const entered = splitInputBani(value);
  const remaining = entered !== null && entered <= totalBani ? totalBani - entered : null;
  const cash = edited === "cash" ? entered : remaining;
  const card = edited === "card" ? entered : remaining;
  const valid = cash !== null && card !== null && cash > 0 && card > 0 && cash + card === totalBani;
  const amountText = (n: number | null) => n === null ? "" : (n / 100).toFixed(2).replace(".", ",");
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus(); inputRef.current?.select();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialogRef.current) return;
      const nodes = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'));
      if (!nodes.length) return;
      const first=nodes[0], last=nodes[nodes.length-1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last.focus();}
      if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}
    };
    window.addEventListener("keydown",trap,true);
    return () => {window.removeEventListener("keydown",trap,true);document.body.style.overflow=overflow;before?.focus();};
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[16000] flex items-center justify-center bg-[#111827]/80 p-4 backdrop-blur-md" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
      <form ref={dialogRef} role="dialog" aria-modal="true" aria-label="Vegyes fizetés" onSubmit={event=>{event.preventDefault();if(valid)onConfirm({cash:cash/100,card:card/100});}}
        className="max-h-[92dvh] w-full max-w-[500px] overflow-y-auto rounded-[26px] border border-[#9be9e5]/45 bg-[#303a4c] text-white shadow-[0_35px_110px_rgba(0,0,0,0.65)]">
        <header style={{ color: "#ffffff" }} className="flex items-center gap-3 border-b border-white/12 bg-gradient-to-r from-[#224e59] via-[#27656b] to-[#2a8d8b] px-5 py-4 !text-white [&_p]:!text-white [&_h2]:!text-white [&_span]:!text-white [&_button]:!text-white [&_svg]:!text-white">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-0.5 rounded-xl border border-white/25 bg-black/10 !text-white"><Banknote size={16}/><CreditCard size={16}/></span>
          <div className="min-w-0 flex-1"><p className="text-[9px] uppercase tracking-[0.16em] !text-white">Vegyes fizetés</p><h2 className="text-lg !text-white">Készpénz + Bankkártya</h2></div>
          <button type="button" onClick={onClose} aria-label="Bezárás" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/22 bg-black/10 !text-white hover:bg-white/10"><X size={17}/></button>
        </header>
        <div className="space-y-4 p-5">
          <div className="text-center"><p className="text-xs text-white/55">Fizetendő összeg</p><p className="mt-1 text-[32px] leading-tight tabular-nums text-[#d7fffd]">{formatMoney(total)}</p></div>
          <div className="grid grid-cols-2 gap-3">
            {(["cash","card"] as const).map(method=>{
              const isCash=method==="cash", Icon=isCash?Banknote:CreditCard;
              return <label key={method} style={{ color: "#ffffff" }} className="min-w-0 rounded-2xl border border-[#8ce7e2]/40 bg-[#25595c] p-3 !text-white [&_span]:!text-white [&_input]:!text-white [&_svg]:!text-white">
                <span className="flex items-center gap-1.5 text-xs !text-white"><Icon size={16} className="shrink-0 !text-white"/>{isCash?"Készpénz":"Bankkártya"}</span>
                <div className="mt-3 flex items-center gap-1 rounded-xl border border-white/18 bg-[#202d3f] px-2.5 focus-within:border-[#a4efeb]/70">
                  <input ref={isCash?inputRef:undefined} type="text" inputMode="decimal" aria-label={isCash?"Készpénz összege":"Bankkártya összege"}
                    value={edited===method?value:amountText(isCash?cash:card)} placeholder="0,00" autoComplete="off" onFocus={event=>event.target.select()}
                    onChange={event=>{setEdited(method);setValue(event.target.value);}}
                    className="h-12 w-full min-w-0 bg-transparent text-right text-xl tabular-nums !text-white outline-none placeholder:!text-white/70"/>
                  <span className="text-[10px] !text-white">RON</span>
                </div>
              </label>;
            })}
          </div>
          <p role="status" className={`flex min-h-[32px] items-center justify-center gap-1.5 text-center text-xs ${valid?"!text-[#bff8f5]":"!text-white"}`}>{valid?<><CheckCircle2 size={15} className="shrink-0"/> A fizetendő összeg egyezik.</>:"Írd be bármelyik összeget. A másikat a rendszer automatikusan kiszámolja."}</p>
          {value.trim() && !valid ? <p className="text-center text-xs !text-rose-200">Mindkét rész legyen pozitív, legfeljebb két tizedessel.</p>:null}
          <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-3 text-sm !text-white">
            <span className="!text-white">Összesen</span>
            <span className="text-base tabular-nums !text-white">{!value.trim() ? formatMoney(0) : cash !== null && card !== null ? formatMoney(total) : "–"}</span>
          </div>
        </div>
        <footer className="flex gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
          <button type="button" onClick={onClose} className="h-11 rounded-xl border border-white/18 px-4 text-sm !text-white hover:bg-white/8">Mégse</button>
          <button type="submit" disabled={!valid} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#a4efeb]/50 bg-[#108D8B] text-sm !text-white [&_svg]:!text-white hover:bg-[#259b98] disabled:cursor-not-allowed disabled:opacity-40"><CheckCircle2 size={17}/> Jóváhagyás</button>
        </footer>
      </form>
    </div>,document.body);
}

export default function AllInMagazinSale({
  locationCode,
  locationName,
  cityName,
  homeHash,
  shopId: shopIdProp,
  defaultCountyCode: defaultCountyCodeProp,
  administrationEnabled = true,
  actor = "Üzleti felhasználó",
  role = "shop",
  onLogout,
}: Props) {
  const categorySizeRules = useAifCategorySizeRules();
  const storageKey = `allin:shop-sale-cart:${locationCode}`;
  const extraDiscountStorageKey = `${storageKey}:extra-discount`;
  const shopId = shopIdProp || (
    locationCode === "main_warehouse"
      ? "csikszereda"
      : locationCode === "magazin_targu_secuiesc"
        ? "kezdivasarhely"
        : locationCode
  );
  const defaultCountyCode = defaultCountyCodeProp ?? preferredCountyCode(locationCode);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<AifShopSaleCatalogItem[]>([]);
  const [saleFiltersOpen, setSaleFiltersOpen] = useState(false);
  const [saleCategoryFilter, setSaleCategoryFilter] = useState("");
  const [saleSubcategoryFilter, setSaleSubcategoryFilter] = useState("");
  const [saleSizeFilter, setSaleSizeFilter] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [cart, setCart] = useState<CartLine[]>(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [paymentMethod, setPaymentMethod] = useState<AifShopSalePaymentMethod | "cash_card">("cash");
  const [cashCardPayment, setCashCardPayment] = useState<AifCashCardPayment | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [voucherScan, setVoucherScan] = useState("");
  const [voucherInfo, setVoucherInfo] = useState<SaleVoucherInfo | null>(null);
  const [voucherAmountText, setVoucherAmountText] = useState("");
  const [voucherChecking, setVoucherChecking] = useState(false);
  const [voucherError, setVoucherError] = useState("");
  const voucherCheckIdRef = useRef(0);
  const [selectedCustomer, setSelectedCustomer] = useState<AifShopCustomer | null>(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerModalMode, setCustomerModalMode] = useState<CustomerModalMode>("search");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<AifShopCustomer[]>([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerSaving, setCustomerSaving] = useState(false);
  const [customerDraft, setCustomerDraft] = useState<CustomerDraft>(EMPTY_CUSTOMER);
  const [counties, setCounties] = useState<AifRomaniaCounty[]>([]);
  const [localities, setLocalities] = useState<AifRomaniaLocality[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [administrationAccessOpen, setAdministrationAccessOpen] = useState(false);
  const [administrationCode, setAdministrationCode] = useState("");
  const [administrationBusy, setAdministrationBusy] = useState(false);
  const [administrationError, setAdministrationError] = useState("");
  const [discountEditor, setDiscountEditor] = useState<DiscountEditor | null>(null);
  const [extraDiscountInput, setExtraDiscountInput] = useState(() => {
    try {
      return sessionStorage.getItem(extraDiscountStorageKey) || "";
    } catch {
      return "";
    }
  });
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [saleErrorDialog, setSaleErrorDialog] = useState<SaleErrorDialog | null>(null);
  const [success, setSuccess] = useState<AifShopSaleResult | null>(null);
  const requestKeyRef = useRef("");
  const saleSubmittingRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const cartScrollRef = useRef<HTMLDivElement | null>(null);
  const automaticLookupTimerRef = useRef<number | null>(null);
  const searchRequestIdRef = useRef(0);
  const administrationScanTimerRef = useRef<number | null>(null);
  const administrationUnlockingRef = useRef(false);

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(cart));
  }, [cart, storageKey]);

  useEffect(() => {
    try {
      if (extraDiscountInput) sessionStorage.setItem(extraDiscountStorageKey, extraDiscountInput);
      else sessionStorage.removeItem(extraDiscountStorageKey);
    } catch {}
  }, [extraDiscountInput, extraDiscountStorageKey]);

  useEffect(() => {
    if (!cart.length && extraDiscountInput) setExtraDiscountInput("");
  }, [cart.length, extraDiscountInput]);

  // Do not carry a previous customer's split into a new, same-price basket.
  useEffect(() => {
    if (cart.length === 0) {
      setCashCardPayment(null);
      setSplitOpen(false);
      setPaymentMethod(method => method === "cash_card" ? "cash" : method);
    }
  }, [cart.length]);

  useEffect(() => {
    cancelAutomaticLookup();
    searchRequestIdRef.current += 1;
    setLoading(false);
    setQuery("");
    setProducts([]);
    setHasSearched(false);
    setExtraDiscountInput("");
    setVoucherScan("");setVoucherInfo(null);setVoucherAmountText("");setVoucherError("");
    setCashCardPayment(null);setSplitOpen(false);setPaymentMethod("cash");
    voucherCheckIdRef.current += 1;
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
  }, [locationCode]);

  useEffect(() => {
    cancelAutomaticLookup();
    const value = query.trim();
    const looksLikeScannedCode = value.length >= 8 && !/\s/.test(value);
    if (!looksLikeScannedCode || customerModalOpen || discountEditor || administrationAccessOpen || splitOpen) return;

    automaticLookupTimerRef.current = window.setTimeout(() => {
      automaticLookupTimerRef.current = null;
      void runSearch(value, true);
    }, 180);

    return () => cancelAutomaticLookup();
  }, [administrationAccessOpen, customerModalOpen, discountEditor, locationCode, query, splitOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (splitOpen) { if (event.key === "Escape") {event.preventDefault();closeSplitPayment();} return; }
      if (event.key === "Escape") {
        if (saleErrorDialog) {
          setSaleErrorDialog(null);
          return;
        }
        if (administrationAccessOpen) {
          setAdministrationAccessOpen(false);
          setAdministrationCode("");
          setAdministrationError("");
          return;
        }
        if (discountEditor) {
          setDiscountEditor(null);
          return;
        }
        if (customerModalOpen) {
          setCustomerModalOpen(false);
          return;
        }
        if (success) {
          setSuccess(null);
          window.setTimeout(() => searchInputRef.current?.focus(), 0);
          return;
        }
        resetSearchResults();
      }
      if (event.key === "F2" && !customerModalOpen && !discountEditor && !administrationAccessOpen) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [administrationAccessOpen, customerModalOpen, discountEditor, homeHash, saleErrorDialog, success, splitOpen]);

  useEffect(() => {
    if (!customerModalOpen && !discountEditor && !administrationAccessOpen && !saleErrorDialog) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [administrationAccessOpen, customerModalOpen, discountEditor, saleErrorDialog]);


  useEffect(() => {
    if (!administrationAccessOpen || administrationBusy) return;
    const code = normalizeEmployeeAccessCode(administrationCode);
    if (code.length < 8) return;

    if (administrationScanTimerRef.current !== null) {
      window.clearTimeout(administrationScanTimerRef.current);
    }
    administrationScanTimerRef.current = window.setTimeout(() => {
      administrationScanTimerRef.current = null;
      void unlockAdministration(code);
    }, 160);

    return () => {
      if (administrationScanTimerRef.current !== null) {
        window.clearTimeout(administrationScanTimerRef.current);
        administrationScanTimerRef.current = null;
      }
    };
  }, [administrationAccessOpen, administrationBusy, administrationCode]);

  // Az eladói oldalon a szűrők CSAK a betöltött keresési találatokat szűkítik.
  // A vonalkód / SKU pontos találata továbbra is automatikusan kosárba kerül.
  const saleCategoryOptions = useMemo(() => {
    if (categorySizeRules?.categories?.length) return categorySizeRules.categories
      .filter((row) => row.is_active !== false && !(row.parent_id || row.parentId))
      .map((row) => ({ value: String(row.name_ro || row.code), label: String(row.name_hu || row.name_ro || row.code) }))
      .sort((a, b) => a.label.localeCompare(b.label, "hu"));
    return [...new Set(products.map((row) => String(row.categoryName || "").trim()).filter(Boolean))]
      .map((value) => ({ value, label: value })).sort((a, b) => a.label.localeCompare(b.label, "hu"));
  }, [categorySizeRules, products]);
  const saleSubcategoryOptions = useMemo(() => {
    if (categorySizeRules?.categories?.length) return categorySizeRules.categories
      .filter((row) => row.is_active !== false && Boolean(row.parent_id || row.parentId))
      .filter((row) => aifCategoryIsChildOf(categorySizeRules, String(row.id), saleCategoryFilter))
      .map((row) => ({ value: String(row.name_hu || row.name_ro || row.code), label: String(row.name_hu || row.name_ro || row.code) }))
      .sort((a, b) => a.label.localeCompare(b.label, "hu"));
    return [...new Set(products.filter((row) => aifMatchesCategory(categorySizeRules, row.categoryName, saleCategoryFilter))
      .map((row) => String(row.subcategoryName || "").trim()).filter(Boolean))]
      .map((value) => ({ value, label: value })).sort((a, b) => a.label.localeCompare(b.label, "hu"));
  }, [categorySizeRules, products, saleCategoryFilter]);
  const scopedSaleProducts = useMemo(() => products.filter((row) =>
    aifMatchesCategory(categorySizeRules, row.categoryName, saleCategoryFilter) &&
    aifMatchesCategory(categorySizeRules, row.subcategoryName, saleSubcategoryFilter)),
    [products, categorySizeRules, saleCategoryFilter, saleSubcategoryFilter]);
  const saleSizeOptions = useMemo(() => {
    const sizes = [...new Set(scopedSaleProducts.map((row) => String(row.size || "").trim()).filter(Boolean))];
    const allowed = aifSizeTypesForCategory(categorySizeRules, saleCategoryFilter, saleSubcategoryFilter, sizes);
    const mapped = allowed.map((row) => String(row.name || row.code || "").trim()).filter(Boolean);
    if (!aifHasConfiguredSizeLink(categorySizeRules, saleCategoryFilter, saleSubcategoryFilter)) mapped.push(...aifFallbackSizeLabels(categorySizeRules, saleCategoryFilter, saleSubcategoryFilter, sizes));
    return [...new Set(mapped)].sort((a, b) => a.localeCompare(b, "hu", { numeric: true, sensitivity: "base" }));
  }, [categorySizeRules, saleCategoryFilter, saleSubcategoryFilter, scopedSaleProducts]);
  const displayedProducts = useMemo(() => scopedSaleProducts.filter((row) => {
    if (!saleSizeFilter) return true;
    const selectedType = categorySizeRules?.sizeTypes?.find((size) => aifSizeMatchesType(saleSizeFilter, size));
    return selectedType ? aifSizeMatchesType(row.size, selectedType) : aifSizeKey(row.size) === aifSizeKey(saleSizeFilter);
  }), [scopedSaleProducts, saleSizeFilter, categorySizeRules]);

  // Opening the mixed-payment dialog already previews the amount to collect.
  const creditPricing = paymentMethod === "credit" && !splitOpen;
  const pricing = useMemo(() => priceCart(cart, creditPricing), [cart, creditPricing]);
  const { subtotal, percentDiscountedTotal } = pricing;
  const percentDiscountTotal = Math.max(0, roundMoney(subtotal - percentDiscountedTotal));
  const requestedExtraDiscount = Math.max(0, roundMoney(moneyInputValue(extraDiscountInput)));
  const extraDiscountTooLarge = requestedExtraDiscount > percentDiscountedTotal + 0.005;
  const extraDiscountAmount = extraDiscountTooLarge
    ? requestedExtraDiscount
    : Math.min(requestedExtraDiscount, percentDiscountedTotal);
  const beforeCoupon = extraDiscountTooLarge
    ? percentDiscountedTotal
    : roundMoney(percentDiscountedTotal - extraDiscountAmount);
  const smsCoupon = useSmsCoupon({
    location: locationCode, customerId: selectedCustomer?.id,
    lines: cart.map(line => ({variantId: line.variantId, quantity: line.quantity, discountPercent: line.discountPercent})),
    manualDiscount: extraDiscountAmount, beforeCoupon, credit: creditPricing, locked: submitting,
    onChange: invalidateRequestKey,
  });
  const total = roundMoney(Math.max(0, beforeCoupon - smsCoupon.discount));
  const discountTotal = Math.max(
    0,
    roundMoney(percentDiscountTotal + (extraDiscountTooLarge ? 0 : extraDiscountAmount) + smsCoupon.discount),
  );
  const voucherBalance = voucherInfo ? Math.max(0, numberValue(voucherInfo.balance)) : 0;
  const voucherDefaultAmount = roundMoney(Math.min(total, voucherBalance));
  const voucherDesiredAmount = voucherAmountText.trim() ? moneyInputValue(voucherAmountText) : voucherDefaultAmount;
  const voucherAmountInvalid = Boolean(voucherInfo && (!Number.isFinite(voucherDesiredAmount) || voucherDesiredAmount<=0 ||
    voucherDesiredAmount>voucherBalance+0.005 || voucherDesiredAmount>total+0.005));
  const voucherUsed = voucherInfo && !voucherAmountInvalid ? roundMoney(voucherDesiredAmount) : 0;
  const cashRemaining = roundMoney(Math.max(0,total-voucherUsed));
  const splitReady = paymentMethod !== "cash_card" || (!voucherInfo && !voucherScan.trim() && validCashCardPayment(cashCardPayment,total));
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const selectedQuickDiscount = useMemo(() => {
    if (!cart.length) return null;
    const first = Number(cart[0]?.discountPercent || 0);
    return cart.every((line) => Number(line.discountPercent || 0) === first) ? first : null;
  }, [cart]);

  const editingDiscountLine = useMemo(
    () => discountEditor ? cart.find((line) => line.variantId === discountEditor.variantId) || null : null,
    [cart, discountEditor],
  );
  const editingDiscountValue = Math.round(Math.max(0, Math.min(100, numberValue(discountEditor?.value))) * 1000) / 1000;
  const editingDiscountOriginal = editingDiscountLine
    ? roundMoney(numberValue(editingDiscountLine.sellPrice) * editingDiscountLine.quantity)
    : 0;
  const editingDiscountFinal = useMemo(() => {
    if (!editingDiscountLine) return 0;
    const index = cart.indexOf(editingDiscountLine);
    const preview = cart.slice();
    preview[index] = { ...editingDiscountLine, discountPercent: editingDiscountValue };
    return priceCart(preview, creditPricing).lines[index].baseLineTotal;
  }, [cart, creditPricing, editingDiscountLine, editingDiscountValue]);

  function cancelAutomaticLookup() {
    if (automaticLookupTimerRef.current !== null) {
      window.clearTimeout(automaticLookupTimerRef.current);
      automaticLookupTimerRef.current = null;
    }
  }

  function resetSearchResults() {
    cancelAutomaticLookup();
    searchRequestIdRef.current += 1;
    setLoading(false);
    setQuery("");
    setProducts([]);
    setHasSearched(false);
    setError("");
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
  }

  function invalidateRequestKey() {
    requestKeyRef.current = "";
  }

  function openAdministrationAccess() {
    if (!administrationEnabled) return;
    if (role === "admin") {
      window.location.hash = homeHash;
      return;
    }
    if (administrationScanTimerRef.current !== null) {
      window.clearTimeout(administrationScanTimerRef.current);
      administrationScanTimerRef.current = null;
    }
    administrationUnlockingRef.current = false;
    setAdministrationCode("");
    setAdministrationError("");
    setAdministrationAccessOpen(true);
  }

  async function unlockAdministration(rawValue = administrationCode) {
    if (administrationBusy || administrationUnlockingRef.current) return;
    const code = normalizeEmployeeAccessCode(rawValue);
    if (!code) {
      setAdministrationError("Olvasd be a saját kártyádat vagy írd be a belépőkódodat.");
      return;
    }

    if (administrationScanTimerRef.current !== null) {
      window.clearTimeout(administrationScanTimerRef.current);
      administrationScanTimerRef.current = null;
    }
    administrationUnlockingRef.current = true;
    setAdministrationBusy(true);
    setAdministrationError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ kind: "shop", shopId, code, reauthenticate: true }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.reauthenticated !== true) {
        throw new Error(String(body?.error || body?.message || `HTTP ${response.status}: A munkamenet feloldása nem igazolt.`));
      }

      window.sessionStorage.setItem(shopAdministrationUnlockKey(shopId), JSON.stringify({
        shopId,
        verifiedAt: Date.now(),
        expiresAt: Date.now() + SHOP_ADMIN_UNLOCK_TTL_MS,
      }));
      setAdministrationAccessOpen(false);
      setAdministrationCode("");
      window.location.hash = homeHash;
      window.location.reload();
    } catch (caught) {
      setAdministrationError(caught instanceof Error ? caught.message : "A kód ellenőrzése nem sikerült.");
    } finally {
      administrationUnlockingRef.current = false;
      setAdministrationBusy(false);
    }
  }

  function clearVoucher() {
    voucherCheckIdRef.current += 1;
    setVoucherScan("");setVoucherInfo(null);setVoucherAmountText("");setVoucherError("");
    invalidateRequestKey();
  }

  async function lookupVoucher(raw: string, fromCatalog = false): Promise<boolean> {
    const code=String(raw||"").trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._-]{7,63}$/.test(code)) {
      if (!fromCatalog) setVoucherError("A beolvasott utalványkód nem érvényes.");
      return false;
    }
    const id=++voucherCheckIdRef.current;
    setVoucherChecking(true);
    if (!fromCatalog) setVoucherError("");
    try {
      const response=await fetch(`/api/aif/vouchers/balance/${encodeURIComponent(code)}`, {
        credentials:"include", cache:"no-store", headers:{Accept:"application/json"},
      });
      if (response.status===404) {
        if (!fromCatalog) setVoucherError("Ez a sorszám nincs nyilvántartva.");
        return false;
      }
      const data=await response.json().catch(()=>null);
      if (!response.ok || !data?.ok) throw new Error(String(data?.error||`HTTP ${response.status}`));
      if (voucherCheckIdRef.current!==id) return true;
      const found=data.item as SaleVoucherInfo;
      if (found.status==='blank') {
        // Az ures papir nem fizetoeszkoz. Az aktivacio a kulon utalvanymodulban tortenik.
        try {
          sessionStorage.setItem("allin:vouchers:return",window.location.hash);
          sessionStorage.setItem("allin:vouchers:scan",code);
        } catch {}
        window.location.hash="#vouchers";
        return true;
      }
      if (!['active','partial'].includes(found.status)||Number(found.balance)<=0) {
        setVoucherError("Ez az utalvány nem beváltható: " + found.status);
        return true;
      }
      invalidateRequestKey();
      setVoucherScan(code);setVoucherInfo(found);setVoucherAmountText("");setVoucherError("");
      if (paymentMethod==='credit') setPaymentMethod('cash');
      return true;
    } catch(e) {
      if (voucherCheckIdRef.current===id) setVoucherError(e instanceof Error?e.message:'Utalványellenőrzési hiba.');
      return !fromCatalog;
    } finally {
      if (voucherCheckIdRef.current===id) setVoucherChecking(false);
    }
  }

  async function runSearch(value = query, autoAddExact = false) {
    cancelAutomaticLookup();
    const searchValue = value.trim();
    if (!searchValue) {
      resetSearchResults();
      return;
    }

    const requestId = ++searchRequestIdRef.current;
    setLoading(true);
    setHasSearched(true);
    setError("");
    try {
      const response = await apiAifShopSaleCatalog({
        location: locationCode,
        search: searchValue,
        limit: 80,
      });
      if (requestId !== searchRequestIdRef.current) return;

      const items = response.items || [];
      // Ha ez nem ruha vonalkod, akkor megnezzuk a kozponti utalvany-regiszterben.
      if (!items.length && /^[A-Za-z0-9][A-Za-z0-9._-]{7,63}$/.test(searchValue)) {
        if (await lookupVoucher(searchValue,true)) {
          if (requestId===searchRequestIdRef.current) resetSearchResults();
          return;
        }
      }
      if (requestId!==searchRequestIdRef.current) return;
      setProducts(items);
      if (autoAddExact) {
        const exact = items.filter((item) => exactCatalogMatch(item, searchValue));
        if (exact.length === 1) {
          addToCart(exact[0]);
          setQuery("");
          setProducts([]);
          setHasSearched(false);
          window.setTimeout(() => searchInputRef.current?.focus(), 0);
        }
      }
    } catch (caught) {
      if (requestId === searchRequestIdRef.current) {
        setError(caught instanceof Error ? caught.message : "A termékek betöltése nem sikerült.");
      }
    } finally {
      if (requestId === searchRequestIdRef.current) setLoading(false);
    }
  }

  function addToCart({ prpRon: _displayOnly, ...item }: AifShopSaleCatalogItem) {
    const available = numberValue(item.availableQty);
    const openingSaleBridge = item.openingInventorySaleBridge === true;
    if (available <= 0 && !openingSaleBridge) {
      setError("Ebből a termékből nincs eladható készlet ebben az üzletben.");
      return;
    }
    invalidateRequestKey();
    setError("");
    setCart((current) => {
      const id = catalogIdentity(item);
      const existing = current.find((line) => catalogIdentity(line) === id);
      if (existing) {
        if (!openingSaleBridge && existing.quantity >= available) {
          setError(`Legfeljebb ${available} db adható a kosárhoz.`);
          return current;
        }
        const updated: CartLine = {
          ...existing,
          ...item,
          quantity: existing.quantity + 1,
          discountPercent: existing.discountPercent,
        };
        return [updated, ...current.filter((line) => catalogIdentity(line) !== id)];
      }
      return [{ ...item, quantity: 1, discountPercent: 0 }, ...current];
    });

    // A legutóbb csippantott / hozzáadott tétel mindig a kosár tetején legyen látható.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        cartScrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
      });
    });
  }

  function setQuantity(variantId: string, nextQuantity: number) {
    invalidateRequestKey();
    setCart((current) => current.flatMap((line) => {
      if (catalogIdentity(line) !== variantId) return [line];
      if (nextQuantity <= 0) return [];
      if (line.openingInventorySaleBridge === true) {
        return [{ ...line, quantity: Math.min(9999, nextQuantity) }];
      }
      const maximum = Math.max(0, numberValue(line.availableQty));
      return [{ ...line, quantity: Math.min(maximum, nextQuantity) }];
    }));
  }

  function setDiscount(variantId: string, value: number) {
    invalidateRequestKey();
    const safe = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    setCart((current) => current.map((line) =>
      catalogIdentity(line) === variantId ? { ...line, discountPercent: safe } : line,
    ));
  }

  function applyDiscountToAll(value: number) {
    invalidateRequestKey();
    setCart((current) => current.map((line) => ({ ...line, discountPercent: value })));
  }

  function openDiscountEditor(line: CartLine) {
    setDiscountEditor({
      variantId: line.variantId,
      value: String(line.discountPercent || 0),
    });
  }

  function applyDiscountEditor() {
    if (!discountEditor) return;
    setDiscount(discountEditor.variantId, editingDiscountValue);
    setDiscountEditor(null);
  }

  async function loadCustomers(value = customerQuery) {
    setCustomerLoading(true);
    setError("");
    try {
      const response = await apiAifListShopCustomers({
        search: value.trim(),
        limit: 60,
      });
      setCustomerResults(response.items || []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A kliensek betöltése nem sikerült.");
    } finally {
      setCustomerLoading(false);
    }
  }

  async function loadLocalities(countyCode: string, selectedCode = "") {
    if (!countyCode) {
      setLocalities([]);
      return;
    }
    setGeoLoading(true);
    try {
      const response = await apiAifListRomaniaLocalities({ countyCode, limit: 1000 });
      setLocalities(response.items || []);
      if (selectedCode && !(response.items || []).some((item) => item.code === selectedCode)) {
        setCustomerDraft((current) => ({ ...current, localityCode: "", postalCode: "" }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A helységek nem tölthetők be.");
      setLocalities([]);
    } finally {
      setGeoLoading(false);
    }
  }

  async function loadCountiesForForm() {
    try {
      const response = await apiAifListRomaniaCounties();
      setCounties(response.items || []);
      return response.items || [];
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A megyék nem tölthetők be.");
      return [];
    }
  }

  function changeCustomerCounty(countyCode: string) {
    setCustomerDraft((current) => ({ ...current, countyCode, localityCode: "", postalCode: "" }));
    void loadLocalities(countyCode);
  }

  function changeCustomerLocality(localityCode: string) {
    const locality = localities.find((item) => item.code === localityCode);
    setCustomerDraft((current) => ({
      ...current,
      localityCode,
      postalCode: locality?.postalCode || current.postalCode || "",
    }));
  }

  function openCustomerModal(mode: CustomerModalMode = "search") {
    setCustomerModalMode(mode);
    setCustomerModalOpen(true);
    setError("");
    if (mode === "search") {
      setCustomerQuery("");
      void loadCustomers("");
    } else {
      setCustomerDraft({ ...EMPTY_CUSTOMER, countyCode: defaultCountyCode });
      setLocalities([]);
      void loadLocalities(defaultCountyCode);
      if (!counties.length) void loadCountiesForForm();
    }
  }

  function chooseCustomer(customer: AifShopCustomer) {
    invalidateRequestKey();
    setSelectedCustomer(customer);
    setCustomerModalOpen(false);
    setCustomerModalMode("search");
    setError("");
  }

  function clearSelectedCustomer() {
    invalidateRequestKey();
    setSelectedCustomer(null);
    setError("");
  }

  async function saveNewCustomer() {
    const fullName = customerDraft.fullName.trim();
    const phone = customerDraft.phone.trim();
    if (!fullName) {
      setError("Új kliensnél a név kötelező.");
      return;
    }
    if (!customerDraft.countyCode || !customerDraft.localityCode) {
      setError("Új kliensnél a megye és a helység kiválasztása kötelező.");
      return;
    }

    setCustomerSaving(true);
    setError("");
    try {
      const response = await apiAifCreateShopCustomer({
        fullName,
        phone,
        email: customerDraft.email.trim() || null,
        countryCode: "RO",
        countyCode: customerDraft.countyCode,
        localityCode: customerDraft.localityCode,
        postalCode: customerDraft.postalCode.trim() || null,
        address: customerDraft.address.trim() || null,
        note: customerDraft.note.trim() || null,
      });
      chooseCustomer(response.item);
      setCustomerDraft(EMPTY_CUSTOMER);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A kliens mentése nem sikerült.");
    } finally {
      setCustomerSaving(false);
    }
  }

  // V3.1: Single tenders are mutually exclusive. Only the dedicated mixed
  // button opens the dialog, and the previous selection survives cancellation.
  function closeSplitPayment() {
    setSplitOpen(false);
  }
  function selectSinglePayment(method: AifShopSalePaymentMethod) {
    if (paymentMethod !== method || cashCardPayment) invalidateRequestKey();
    setCashCardPayment(null);setSplitOpen(false);setPaymentMethod(method);setError("");
    if (method === "credit" && !selectedCustomer) openCustomerModal("search");
  }
  function choosePayment(method: AifShopSalePaymentMethod | "cash_card") {
    if (saleSubmittingRef.current || (voucherInfo && method === "credit")) return;
    if (method !== "cash_card") {
      selectSinglePayment(method);
      return;
    }
    // V2 supports only one additional tender when a voucher is used.
    if (voucherInfo || voucherScan.trim() || voucherChecking) return;
    if (extraDiscountTooLarge || smsCoupon.blocked || smsCoupon.loading || Math.round(total*100)<2) {
      setSaleErrorDialog({title:"A fizetendő összeg még nem osztható meg",message:"Előbb ellenőrizd a kedvezményeket és a kosár végösszegét. Legalább 0,02 RON fizetendő szükséges."});return;
    }
    cancelAutomaticLookup();searchRequestIdRef.current += 1;setLoading(false);
    setSplitOpen(true);
  }
  function approveSplitPayment(split: AifCashCardPayment) {
    if (saleSubmittingRef.current) return;
    if (!validCashCardPayment(split,total) || voucherInfo || voucherScan.trim() || voucherChecking || extraDiscountTooLarge || smsCoupon.blocked || smsCoupon.loading) {
      setSplitOpen(false);
      setSaleErrorDialog({title:"A fizetési bontást ellenőrizni kell",message:"A fizetendő összeg vagy a fizetési feltételek megváltoztak. Ellenőrizd a kosarat, majd nyisd meg újra a vegyes fizetést."});
      return;
    }
    if (paymentMethod !== "cash_card" || !cashCardPayment || cashCardPayment.cash !== split.cash || cashCardPayment.card !== split.card) invalidateRequestKey();
    setCashCardPayment(split);setPaymentMethod("cash_card");setSplitOpen(false);setError("");
  }
  function resetSplitPayment() {
    setCashCardPayment(null);setSplitOpen(false);
    setPaymentMethod(method=>method === "cash_card" ? "cash" : method);
  }

  function clearCart() {
    if (saleSubmittingRef.current) return;
    smsCoupon.reset();
    invalidateRequestKey();
    setCart([]);
    resetSplitPayment();
    setSelectedCustomer(null);
    setExtraDiscountInput("");
    setNote("");
    clearVoucher();
    setError("");
  }

  async function completeSale() {
    if (saleSubmittingRef.current) return;
    if (!cart.length) {
      setError("");
      setSaleErrorDialog({
        title: "Az eladás nem zárható le",
        message: "A kosár üres. Adj hozzá legalább egy terméket az eladás lezárása előtt.",
      });
      return;
    }
    if (paymentMethod === "credit" && !selectedCustomer) {
      setError("Utólagos fizetésnél válassz ki egy klienst.");
      openCustomerModal("search");
      return;
    }
    if (extraDiscountTooLarge) {
      setError("");
      setSaleErrorDialog({
        title: "Túl nagy plusz kedvezmény",
        message: `A plusz kedvezmény legfeljebb ${formatMoney(percentDiscountedTotal)} lehet ennél a kosárnál.`,
        hint: "A százalékos kedvezmény után fennmaradó összeg nem mehet 0 RON alá.",
      });
      return;
    }

    if (voucherInfo && (voucherAmountInvalid || voucherUsed<=0)) {
      setSaleErrorDialog({title:"Hibás utalványösszeg",message:"Az utalványból levonni kívánt összeg legyen pozitív, és ne legyen nagyobb a vásárlásnál vagy a rendelkezésre álló egyenlegnél."});
      return;
    }
    if (voucherScan.trim() && !voucherInfo) {
      setSaleErrorDialog({title:"Utalvány nincs ellenőrizve",message:"Előbb ellenőrizd az utalvány egyenlegét, vagy töröld a sorszámot."});
      return;
    }
    if (voucherInfo && paymentMethod==='credit') {
      setSaleErrorDialog({title:"Utalvány + hitel nem támogatott",message:"Válassz készpénzt, bankkártyát vagy átutalást a fennmaradó rész rendezéséhez."});
      return;
    }
    if (smsCoupon.blocked || smsCoupon.loading) {
      setSaleErrorDialog({title: "A kupon még nincs ellenőrizve", message: "Ellenőrizd a kuponkódot a jelenlegi klienshez és kosárhoz, vagy töröld a kódot az eladásból."});
      return;
    }
    if (!splitReady) {
      setSaleErrorDialog({title:"A fizetési bontást ellenőrizni kell",message:"A készpénz és a kártya összege egyezzen a jelenlegi fizetendő összeggel. Utalvány mellett csak egy ráfizetési mód használható."});return;
    }
    saleSubmittingRef.current = true;
    setSubmitting(true);
    setError("");
    if (!requestKeyRef.current) requestKeyRef.current = createRequestKey();

    try {
      const result = await apiAifCompleteShopSale({
        location: locationCode,
        paymentMethod,
        ...(paymentMethod === "cash_card" && cashCardPayment ? {cashCardPayment} : {}),
        voucherCode: voucherInfo?.code || undefined,
        voucherAmount: voucherInfo ? voucherUsed : undefined,
        idempotencyKey: requestKeyRef.current,
        expectedTotal: total,
        extraDiscountAmount,
        couponCode: smsCoupon.valid ? smsCoupon.code : undefined,
        couponExpectedDiscount: smsCoupon.expectedDiscount,
        note: note.trim() || null,
        customer: selectedCustomer
          ? {
              id: selectedCustomer.id,
              fullName: selectedCustomer.fullName,
              phone: selectedCustomer.phone || "",
              email: selectedCustomer.email || null,
              address: selectedCustomer.address || null,
              countryCode: selectedCustomer.countryCode || "RO",
              countyCode: selectedCustomer.countyCode || null,
              localityCode: selectedCustomer.localityCode || null,
              postalCode: selectedCustomer.postalCode || null,
              note: selectedCustomer.notes || null,
            }
          : undefined,
        lines: cart.map((line) => ({
          variantId: line.variantId,
          quantity: line.quantity,
          discountPercent: line.discountPercent,
        })),
      });
      setSuccess(result);
      smsCoupon.reset();
      setCart([]);
      resetSplitPayment();
      setSelectedCustomer(null);
      setExtraDiscountInput("");
      setNote("");
      clearVoucher();
      requestKeyRef.current = "";
      resetSearchResults();
    } catch (caught) {
      setError("");
      setSaleErrorDialog(saleErrorDialogFrom(caught));
    } finally {
      saleSubmittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#6a7585] via-[#5e6979] to-[#515b6a] p-2 text-white sm:p-3 lg:p-4">
      <div className="mx-auto max-w-[1720px] space-y-3">
        <header className="rounded-[24px] border border-white/18 bg-[#303a4c] px-4 py-3 shadow-[0_18px_48px_rgba(15,23,42,0.28)]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#7bd7d4]/40 bg-[#2a8d8b]/22 text-[#cffffd]">
              <Store size={28} strokeWidth={1.8} />
            </span>
            <div className="min-w-[240px] border-l-4 border-[#2a8d8b] pl-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#cffffd]/65">AllInFashion • értékesítés</p>
              <h1 className="mt-1 text-2xl tracking-tight sm:text-3xl">Új eladás</h1>
              <p className="mt-1 text-sm text-white/58">{cityName} • {locationName}</p>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <div className="hidden rounded-2xl border border-white/12 bg-white/[0.06] px-3 py-2 md:block">
                <p className="text-[9px] uppercase tracking-[0.12em] text-white/42">Eladó</p>
                <p className="mt-1 flex items-center gap-2 text-sm text-white">
                  <UserRound size={15} className="text-[#8ee6e2]" />
                  {actor}
                  {role === "admin" ? <span className="text-white/45">• admin előnézet</span> : null}
                </p>
              </div>
              {administrationEnabled ? (
                <button
                  type="button"
                  onClick={openAdministrationAccess}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/18 bg-[#354153] px-4 text-sm transition hover:border-[#7bd7d4]/45 hover:bg-[#3e4d63] active:scale-[0.98]"
                >
                  <ShieldCheck size={18} /> Adminisztráció
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void onLogout?.()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/48 bg-[#2a8d8b] px-4 text-sm font-normal text-white shadow-[0_10px_22px_rgba(42,141,139,0.20)] transition hover:bg-[#319c99] active:scale-[0.98]"
              >
                <LogOut size={18} /> Kilépés
              </button>
            </div>
          </div>
        </header>

        {/* Az eladók az Új eladás képernyőn dolgoznak; itt is mindig kapják a jóváhagyási értesítést. */}
        <div className="rounded-2xl border border-[#7bd7d4]/25 bg-[#344357] px-4 py-2.5">
          <AllInSellerTransfers locationCode={locationCode} actor={actor} role={role} />
        </div>

        {error ? (
          <div className="rounded-2xl border border-red-400 bg-red-600 px-4 py-3 text-sm text-white">
            {error}
          </div>
        ) : null}

        <div className="grid gap-3 xl:grid-cols-[minmax(0,1.45fr)_minmax(420px,0.72fr)]">
          <section className="min-w-0 rounded-[24px] border border-white/18 bg-[#3a4557] p-3 shadow-[0_16px_36px_rgba(15,23,42,0.18)] sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-white/45">Gyors termékfelvétel</p>
                <h2 className="mt-1 text-xl">Keresés és vonalkódolvasás</h2>
              </div>
              <span className="rounded-full border border-[#8de7e3]/30 bg-[#2a8d8b]/18 px-3 py-1 text-xs text-[#d5fffd]">
                F2 • kereső fókusz
              </span>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
              <label className="relative block">
                <Barcode className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#91e5e1]" size={23} />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      cancelAutomaticLookup();
                      void runSearch(event.currentTarget.value, true);
                    }
                  }}
                  autoFocus
                  placeholder="Olvasd be a vonalkódot, vagy keress név, kód, méret alapján…"
                  className="h-16 w-full rounded-2xl border border-white/20 bg-[#283243] pl-14 pr-4 text-lg text-white outline-none transition placeholder:text-white/35 focus:border-[#72d8d4] focus:ring-4 focus:ring-[#2a8d8b]/20"
                />
              </label>
              <button
                type="button"
                onClick={() => void runSearch(query, true)}
                disabled={loading}
                className="inline-flex h-16 min-w-[150px] touch-manipulation items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-base transition hover:bg-[#319c99] active:scale-[0.98] disabled:opacity-60"
              >
                {loading ? <Loader2 className="animate-spin" size={21} /> : <Search size={21} />}
                Keresés
              </button>
            </div>

            <div className="mt-3 rounded-2xl border border-white/12 bg-[#303b4d]/80 px-3 py-2.5">
              <button type="button" onClick={() => setSaleFiltersOpen((open) => !open)} className="flex w-full items-center justify-between gap-3 text-left text-xs text-white/75">
                <span className="inline-flex items-center gap-2"><Filter size={15} className="text-[#91e5e1]" />Kategória / méret szűrők
                  {saleCategoryFilter || saleSubcategoryFilter || saleSizeFilter ? <span className="rounded-lg border border-[#7bd7d4]/38 bg-[#2a8d8b]/26 px-2 py-0.5 text-[10px] text-[#d7fffd]">Aktív</span> : null}
                </span>
                <ChevronDown size={15} className={`transition-transform ${saleFiltersOpen ? "rotate-180" : ""}`} />
              </button>
              {saleFiltersOpen ? (
                <div className="mt-3 grid gap-2 border-t border-white/10 pt-3 sm:grid-cols-3">
                  <label className="grid gap-1 text-[10px] text-white/60">Főkategória
                    <select className="h-10 w-full rounded-xl border border-white/20 bg-[#283648] px-2 text-xs text-white outline-none" value={saleCategoryFilter}
                      onChange={(event) => { setSaleCategoryFilter(event.target.value); setSaleSubcategoryFilter(""); setSaleSizeFilter(""); }}>
                      <option value="">Minden főkategória</option>{saleCategoryOptions.map((row) => <option key={row.value} value={row.value}>{row.label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-[10px] text-white/60">Alkategória
                    <select className="h-10 w-full rounded-xl border border-white/20 bg-[#283648] px-2 text-xs text-white outline-none" value={saleSubcategoryFilter}
                      onChange={(event) => { setSaleSubcategoryFilter(event.target.value); setSaleSizeFilter(""); }}>
                      <option value="">Minden alkategória</option>{saleSubcategoryOptions.map((row) => <option key={row.value} value={row.value}>{row.label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-[10px] text-white/60">Méret
                    <select className="h-10 w-full rounded-xl border border-white/20 bg-[#283648] px-2 text-xs text-white outline-none" value={saleSizeFilter}
                      onChange={(event) => setSaleSizeFilter(event.target.value)}>
                      <option value="">Minden méret</option>{saleSizeOptions.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/43">
                    <span>A szűrők a keresés találatait szűkítik. Pontos vonalkódolvasást nem akadályoznak.</span>
                    <button type="button" onClick={() => { setSaleCategoryFilter(""); setSaleSubcategoryFilter(""); setSaleSizeFilter(""); }} className="rounded-lg border border-white/16 px-2.5 py-1.5 text-white/75 hover:bg-white/10">Szűrők törlése</button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <p className="text-sm text-white/60">
                {hasSearched ? `Találatok: ${displayedProducts.length}${displayedProducts.length !== products.length ? ` / ${products.length}` : ""}` : "A termékek csak keresés vagy vonalkódolvasás után jelennek meg"}
              </p>
              {hasSearched || query.trim() ? (
                <button
                  type="button"
                  onClick={resetSearchResults}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/14 bg-white/[0.06] px-3 text-xs text-white/70 hover:bg-white/[0.1]"
                >
                  <RotateCcw size={15} /> Találatok törlése
                </button>
              ) : null}
            </div>

            {loading ? (
              <div className="flex min-h-[420px] items-center justify-center gap-3 text-white/60">
                <Loader2 className="animate-spin" /> Termékek betöltése…
              </div>
            ) : displayedProducts.length ? (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
                {displayedProducts.map((item) => (
                  <button
                    key={item.variantId}
                    type="button"
                    onClick={() => addToCart(item)}
                    className="group grid min-h-[132px] touch-manipulation grid-cols-[78px_1fr] gap-3 rounded-[20px] border border-white/15 bg-[#465266] p-3 text-left transition hover:border-[#77dcd8]/50 hover:bg-[#4d5b70] active:scale-[0.985]"
                  >
                    <span className="flex h-[78px] w-[78px] items-center justify-center overflow-hidden rounded-2xl border border-white/14 bg-white/90">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <PackageSearch size={30} className="text-[#506174]" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-base text-white">{item.title}</span>
                      <span className="mt-1 block truncate text-xs text-white/56">
                        {[item.brandName, item.colorName, item.size].filter(Boolean).join(" • ")}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-white/12 bg-black/10 px-2 py-1 text-[10px] text-white/65">
                          {productCode(item)}
                        </span>
                        <span className="rounded-full border border-[#7bd7d4]/28 bg-[#2a8d8b]/20 px-2 py-1 text-[10px] text-[#d7fffd]">
                          {item.openingInventorySaleBridge ? "Leltár • eladható" : `${numberValue(item.availableQty)} db`}
                        </span>
                      </span>
                      <span className="mt-2 block text-lg text-[#d7fffd]">{formatMoney(numberValue(item.sellPrice))}</span>
                      {numberValue(item.sellPrice) > 0 && <WarehousePrpLine value={warehousePrp(item)} />}
                    </span>
                  </button>
                ))}
              </div>
            ) : hasSearched ? (
              <div className="mt-3 flex min-h-[320px] flex-col items-center justify-center rounded-[22px] border border-dashed border-white/15 bg-black/5 px-6 text-center">
                <PackageSearch size={40} className="text-white/35" />
                <p className="mt-3 text-lg text-white/75">Nincs találat</p>
                <p className="mt-1 max-w-md text-sm text-white/45">Ellenőrizd a kódot, a méretet vagy a termék nevét.</p>
              </div>
            ) : (
              <div className="mt-3 flex min-h-[320px] flex-col items-center justify-center rounded-[22px] border border-dashed border-[#7bd7d4]/18 bg-[#273243]/45 px-6 text-center">
                <Barcode size={44} className="text-[#8ee6e2]/55" />
                <p className="mt-3 text-lg text-white/78">Olvasd be a termék vonalkódját</p>
                <p className="mt-1 max-w-lg text-sm leading-relaxed text-white/45">A teljes készletlista nem foglalja el a képernyőt. A találatok csak akkor jelennek meg, amikor valóban keresel valamit.</p>
              </div>
            )}
          </section>

          <aside className="min-w-0 rounded-[24px] border border-white/18 bg-[#303a4c] p-3 shadow-[0_18px_44px_rgba(15,23,42,0.25)] sm:p-4 xl:sticky xl:top-3 xl:self-start">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7bd7d4]/35 bg-[#2a8d8b]/20 text-[#d7fffd]">
                  <ShoppingCart size={24} />
                </span>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/42">Aktuális kosár</p>
                  <h2 className="mt-1 text-xl">{itemCount} db • {cart.length} tétel</h2>
                </div>
              </div>
              {cart.length ? (
                <button
                  type="button"
                  onClick={clearCart}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-red-300/70 bg-red-600 px-3 text-xs text-white shadow-[0_8px_18px_rgba(220,38,38,0.28)] hover:bg-red-500"
                >
                  <Trash2 size={15} /> Ürítés
                </button>
              ) : null}
            </div>

            <div className={`mt-3 rounded-[18px] border p-3 shadow-[0_10px_24px_rgba(15,23,42,0.16)] ${selectedCustomer ? "border-[#9be9e5]/46 bg-[#247f7d]" : "border-[#9be9e5]/58 bg-gradient-to-r from-[#2a8d8b] to-[#237a78]"}`}>
              {selectedCustomer ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#7bd7d4]/30 bg-[#2a8d8b]/20 text-[#d7fffd]">
                    <UserRound size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-white">{selectedCustomer.fullName}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/48">
                      {selectedCustomer.phone ? <span>{selectedCustomer.phone}</span> : null}
                      <span>{numberValue(selectedCustomer.saleCount)} korábbi vásárlás</span>
                      {numberValue(selectedCustomer.openBalance) > 0 ? <span className="text-rose-100">Hátralék: {formatMoney(numberValue(selectedCustomer.openBalance))}</span> : null}
                    </p>
                    {customerAddressLabel(selectedCustomer) ? <p className="mt-1 truncate text-[10px] text-white/62">{customerAddressLabel(selectedCustomer)}</p> : null}
                    <p className="mt-1 text-[10px] text-[#bdf8f5]/70">Ez a vásárlás is bekerül a kliens előzményeibe.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCustomerModal("search")}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs text-white/72 hover:bg-white/[0.1]"
                  >
                    <Users size={15} /> Másik kliens
                  </button>
                  <button
                    type="button"
                    onClick={clearSelectedCustomer}
                    aria-label="Kliens törlése az eladásból"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-400 bg-red-600 text-white hover:bg-red-500"
                  >
                    <X size={17} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openCustomerModal("search")}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-1 text-left text-white transition hover:bg-white/[0.08]"
                >
                  <span className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/28 bg-white/14 text-white"><Users size={20} /></span>
                    <span>
                      <span className="block text-sm">Vásárló hozzárendelése</span>
                      <span className="mt-1 block text-[10px] text-white/72">Hűség, kedvezmény és vásárlási előzmény alapja</span>
                    </span>
                  </span>
                  <span className={`rounded-full border px-2 py-1 text-[10px] ${paymentMethod === "credit" ? "border-amber-100/55 bg-amber-300/22 text-amber-50" : "border-white/28 bg-white/12 text-white/85"}`}>
                    {paymentMethod === "credit" ? "Kötelező" : "Opcionális"}
                  </span>
                </button>
              )}
            </div>

            <div ref={cartScrollRef} className="mt-3 max-h-[43vh] space-y-2 overflow-y-auto pr-1">
              {cart.length ? cart.map((line, index) => {
                const lineTotal = pricing.lines[index].baseLineTotal;
                return (
                  <div key={line.variantId} className="rounded-[18px] border border-white/13 bg-[#3b475a] p-3">
                    <div className="grid grid-cols-[52px_1fr_auto] gap-2">
                      <span className="flex h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-xl border border-white/12 bg-white/90">
                        {line.imageUrl ? <img src={line.imageUrl} alt="" className="h-full w-full object-contain" /> : <PackageSearch className="text-[#526173]" size={22} />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm text-white">{line.title}</p>
                        <p className="mt-1 truncate text-[11px] text-white/50">
                          {[line.colorName, line.size, productCode(line)].filter(Boolean).join(" • ")}
                        </p>
                        <p className="mt-1 text-sm text-[#d7fffd]">{formatMoney(lineTotal)}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Tétel törlése"
                        onClick={() => setQuantity(line.variantId, 0)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-300/70 bg-red-600 text-white shadow-[0_8px_18px_rgba(220,38,38,0.24)] hover:bg-red-500"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
                      <div className="inline-grid grid-cols-[42px_50px_42px] overflow-hidden rounded-xl border border-white/16 bg-[#273243]">
                        <button type="button" onClick={() => setQuantity(line.variantId, line.quantity - 1)} className="inline-flex h-11 items-center justify-center hover:bg-white/[0.08]"><Minus size={17} /></button>
                        <span className="inline-flex h-11 items-center justify-center border-x border-white/12 text-base">{line.quantity}</span>
                        <button type="button" onClick={() => setQuantity(line.variantId, line.quantity + 1)} className="inline-flex h-11 items-center justify-center hover:bg-white/[0.08]"><Plus size={17} /></button>
                      </div>
                      <button
                        type="button"
                        onClick={() => openDiscountEditor(line)}
                        className={`flex h-11 min-w-0 items-center justify-between gap-2 rounded-xl border px-3 text-left transition ${line.discountPercent > 0 ? "border-[#9be9e5]/55 bg-[#2a8d8b] text-white shadow-[0_8px_18px_rgba(42,141,139,0.18)]" : "border-white/14 bg-[#273243] text-white/62 hover:border-[#72d8d4]/40"}`}
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate text-xs">
                          <Percent size={15} className={line.discountPercent > 0 ? "text-[#d7fffd]" : "text-[#8ee6e2]"} />
                          Kedvezmény
                        </span>
                        <span className={`shrink-0 rounded-lg border px-2 py-1 text-sm text-white ${
                          line.discountPercent > 0
                            ? "border-white/24 bg-white/12"
                            : "border-white/12 bg-black/10"
                        }`}>
                          {line.discountPercent.toLocaleString("ro-RO", { maximumFractionDigits: 3 })}%
                        </span>
                      </button>
                    </div>
                  </div>
                );
              }) : (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-[20px] border border-dashed border-white/14 bg-black/5 px-5 text-center">
                  <ShoppingCart size={38} className="text-white/28" />
                  <p className="mt-3 text-base text-white/65">A kosár még üres</p>
                  <p className="mt-1 text-xs text-white/40">Olvass be egy vonalkódot vagy válassz terméket balról.</p>
                </div>
              )}
            </div>

            {cart.length ? (
              <>
                <div className="mt-3 rounded-[18px] border border-white/12 bg-black/10 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-white/48">Gyors kedvezmény minden tételre</span>
                    <div className="flex gap-1">
                      {[0, 5, 10, 15].map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => applyDiscountToAll(value)}
                          className={`min-h-9 rounded-xl border px-3 text-xs transition ${
                            selectedQuickDiscount === value
                              ? "border-[#9be9e5]/55 bg-[#2a8d8b] text-white shadow-[0_6px_16px_rgba(42,141,139,0.18)]"
                              : "border-white/13 bg-white/[0.05] text-white/72 hover:border-[#72d8d4]/45 hover:bg-[#2a8d8b]/16"
                          }`}
                        >
                          {value}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_150px]">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.11em] text-white/45">Plusz kedvezmény összegben</p>
                        <p className="mt-1 text-[10px] leading-relaxed text-white/38">
                          A százalékos kedvezmény mellé is adható. Például 98,50 RON helyett 95,00 RON.
                        </p>
                      </div>
                      <label className={`grid h-12 grid-cols-[1fr_auto] overflow-hidden rounded-xl border bg-[#273243] ${
                        extraDiscountTooLarge ? "border-red-400 ring-2 ring-red-500/25" : "border-[#7bd7d4]/32 focus-within:border-[#72d8d4]"
                      }`}>
                        <input
                          value={extraDiscountInput}
                          onChange={(event) => {
                            invalidateRequestKey();
                            const raw = event.target.value.replace(/[^0-9.,]/g, "");
                            const separatorIndex = raw.search(/[.,]/);
                            const cleaned = separatorIndex < 0
                              ? raw
                              : `${raw.slice(0, separatorIndex)},${raw.slice(separatorIndex + 1).replace(/[.,]/g, "").slice(0, 2)}`;
                            setExtraDiscountInput(cleaned);
                            setError("");
                          }}
                          onFocus={(event) => event.currentTarget.select()}
                          inputMode="decimal"
                          placeholder="0,00"
                          className="min-w-0 bg-transparent px-3 text-right text-lg text-white outline-none placeholder:text-white/26"
                        />
                        <span className="inline-flex items-center border-l border-white/10 bg-white/[0.04] px-3 text-xs text-white/50">RON</span>
                      </label>
                    </div>

                    {extraDiscountTooLarge ? (
                      <div className="mt-2 rounded-xl border border-red-400/70 bg-red-600/24 px-3 py-2 text-[11px] text-red-50">
                        Maximum: {formatMoney(percentDiscountedTotal)}
                      </div>
                    ) : null}

                    <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-sm">
                      <div className="flex justify-between text-white/58"><span>Eredeti összeg</span><span>{formatMoney(subtotal)}</span></div>
                      <div className="flex justify-between text-amber-100/82"><span>Százalékos kedvezmény</span><span>-{formatMoney(percentDiscountTotal)}</span></div>
                      <div className="flex justify-between text-amber-100"><span>Plusz kedvezmény</span><span>-{formatMoney(extraDiscountTooLarge ? 0 : extraDiscountAmount)}</span></div>
                      {smsCoupon.discount > 0 ? <div className="flex justify-between text-[#9be9e5]"><span>SMS-kupon</span><span>-{formatMoney(smsCoupon.discount)}</span></div> : null}
                      <div className="flex justify-between border-t border-white/10 pt-2 text-amber-50"><span>Összes kedvezmény</span><span>-{formatMoney(discountTotal)}</span></div>
                      <div className="flex items-end justify-between pt-1"><span className="text-base text-white/75">Fizetendő</span><span className="text-3xl tracking-tight text-[#d7fffd]">{formatMoney(total)}</span></div>
                    </div>
                  </div>
                </div>

                {smsCoupon.box}

                <section className="mt-3 rounded-[18px] border border-[#9be9e5]/25 bg-[#243749] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm text-[#d7fffd]"><Gift size={18}/> Ajándékutalvánnyal fizet</p>
                    {voucherInfo ? <button type="button" onClick={clearVoucher} className="rounded-lg border border-rose-200/30 px-2.5 py-1.5 text-xs text-rose-100 hover:bg-rose-500/10">Törlés</button> : null}
                  </div>
                  <form onSubmit={event=>{event.preventDefault();void lookupVoucher(voucherScan);}} className="mt-3 flex gap-2">
                    <input value={voucherScan} onChange={e=>{voucherCheckIdRef.current+=1;setVoucherScan(e.target.value);setVoucherInfo(null);setVoucherError("");invalidateRequestKey();}}
                      autoComplete="off" placeholder="Csippantsd be az utalványt…"
                      className="h-12 min-w-0 flex-1 rounded-xl border border-[#8ee6e2]/30 bg-[#273243] px-3 text-sm text-white outline-none focus:border-[#8ee6e2]"/>
                    <button type="submit" disabled={!voucherScan.trim()||voucherChecking} className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#9be9e5]/40 bg-[#2a8d8b] px-3 text-xs disabled:opacity-40">
                      {voucherChecking?<Loader2 size={16} className="animate-spin"/>:<Barcode size={16}/>} Ellenőrzés
                    </button>
                  </form>
                  {voucherError?<p role="alert" className="mt-2 text-xs text-rose-200">{voucherError}</p>:null}
                  {voucherInfo ? <div className="mt-3 space-y-2 rounded-xl border border-[#8ee6e2]/28 bg-[#1c4350] p-3">
                    <div className="flex items-center justify-between gap-2 text-sm"><span>Rendelkezésre áll</span><span className="text-[#d7fffd]">{formatMoney(voucherBalance)}</span></div>
                    <div className="flex items-center gap-2"><label className="flex-1 text-xs text-white/70">Felhasznált összeg (RON)<input
                      value={voucherAmountText} onChange={e=>{setVoucherAmountText(e.target.value.replace(/[^0-9,.]/g,''));invalidateRequestKey();}}
                      inputMode="decimal" placeholder={voucherDefaultAmount.toFixed(2).replace('.',',')}
                      className="mt-1 h-11 w-full rounded-lg border border-white/20 bg-[#273243] px-3 text-right text-base outline-none"/></label></div>
                    {voucherAmountInvalid?<p className="text-xs text-rose-200">Az összeg túl nagy vagy érvénytelen.</p>:null}
                    <div className="flex justify-between border-t border-white/15 pt-2 text-sm"><span>Ráfizetendő</span><span className="text-lg text-[#d7fffd]">{formatMoney(cashRemaining)}</span></div>
                  </div> : <p className="mt-2 text-[11px] leading-5 text-white/45">A rendszer a teljes összegből vagy annak egy részéből levonja a kiválasztott utalvány egyenlegét. A fennmaradó összeg készpénzben, kártyával vagy átutalással fizethető.</p>}
                </section>

                <div className="mt-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/42">Fizetési mód</p>
                  <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Fizetési mód">
                    {PAYMENT_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      const mixed = option.method === "cash_card";
                      const active = paymentMethod === option.method;
                      const disabled = submitting || Boolean(voucherInfo && option.method === "credit") || (mixed && Boolean(voucherInfo || voucherScan.trim() || voucherChecking));
                      return (
                        <button
                          key={option.method}
                          type="button"
                          onClick={() => choosePayment(option.method)}
                          aria-pressed={active}
                          aria-haspopup={mixed ? "dialog" : undefined}
                          disabled={disabled}
                          style={{ color: "#ffffff" }}
                          className={`touch-manipulation rounded-2xl border p-3 text-left !text-white [&_span]:!text-white [&_svg]:!text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${mixed ? "col-span-2 flex min-h-[66px] items-center justify-between gap-2" : "min-h-[78px]"} ${active ? "border-[#9be9e5]/60 bg-[#2a8d8b] shadow-[0_10px_22px_rgba(42,141,139,0.20)] ring-1 ring-[#7bd7d4]/25" : "border-white/13 bg-white/[0.05] hover:bg-white/[0.08]"}`}
                        >
                          <span className="block min-w-0">
                            <span className="flex items-center gap-2 text-sm !text-white">
                              <Icon size={18} className="shrink-0 !text-white" />
                              {mixed ? <CreditCard size={18} className="-ml-1 shrink-0 !text-white" /> : null}
                              <span className="!text-white">{option.label}</span>
                              {active && !mixed ? <CheckCircle2 size={15} className="ml-auto shrink-0 !text-white" /> : null}
                            </span>
                            <span className="mt-1 block text-[10px] leading-snug !text-white">
                              {mixed && active ? (splitReady && cashCardPayment ? `${formatMoney(cashCardPayment.cash)} készpénz + ${formatMoney(cashCardPayment.card)} kártya` : "A fizetési bontás újbóli jóváhagyása szükséges.") : option.description}
                            </span>
                          </span>
                          {mixed ? <span className="flex shrink-0 items-center gap-1.5 !text-white">{active && splitReady ? <CheckCircle2 size={16} className="!text-white"/> : null}<ChevronDown size={18} className="-rotate-90 !text-white" /></span> : null}
                        </button>
                      );
                    })}
                  </div>
                  {(voucherInfo || voucherScan.trim()) ? <p className="mt-1.5 text-[10px] !text-white">Utalvány mellett csak egy ráfizetési mód választható.</p> : null}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[#9be9e5]/30 bg-[#244f55] px-3 py-2.5 text-xs !text-white [&_span]:!text-white" aria-live="polite">
                    <span className="!text-white">Kiválasztott fizetés</span>
                    <span className="ml-auto text-right tabular-nums !text-white">
                      {paymentMethod === "cash_card"
                        ? (splitReady && cashCardPayment ? `${formatMoney(cashCardPayment.cash)} KP + ${formatMoney(cashCardPayment.card)} kártya` : "Bontás jóváhagyása szükséges")
                        : `${PAYMENT_OPTIONS.find(option => option.method === paymentMethod)?.label || ""} · ${formatMoney(voucherInfo ? cashRemaining : total)}`}
                    </span>
                  </div>
                </div>

                {paymentMethod === "credit" && !selectedCustomer ? (
                  <div className="mt-3 rounded-xl border border-amber-200/28 bg-amber-500/10 px-3 py-2 text-xs text-amber-50">
                    Utólagos fizetéshez előbb válassz klienst a kosár tetején.
                  </div>
                ) : null}

                <input
                  value={note}
                  onChange={(event) => { invalidateRequestKey(); setNote(event.target.value); }}
                  placeholder="Eladási megjegyzés (opcionális)"
                  className="mt-3 h-11 w-full rounded-xl border border-white/14 bg-[#273243] px-3 text-sm outline-none focus:border-[#72d8d4]"
                />

                <button
                  type="button"
                  onClick={() => void completeSale()}
                  disabled={submitting || !splitReady || splitOpen || total < 0 || extraDiscountTooLarge || smsCoupon.blocked || smsCoupon.loading || voucherChecking || voucherAmountInvalid || Boolean(voucherScan && !voucherInfo)}
                  className="mt-3 inline-flex min-h-16 w-full touch-manipulation items-center justify-center gap-3 rounded-[20px] border border-[#a4efeb]/55 bg-gradient-to-r from-[#2a8d8b] to-[#207572] px-5 text-lg !text-white [&_svg]:!text-white shadow-[0_12px_28px_rgba(22,120,117,0.28)] transition hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="animate-spin" size={24} /> : <Receipt size={24} />}
                  {submitting ? "Eladás mentése…" : voucherInfo ? `Eladás lezárása • Ráfizetés: ${formatMoney(cashRemaining)}` : `Eladás lezárása • ${formatMoney(total)}`}
                </button>
              </>
            ) : null}
          </aside>
        </div>
      </div>

      {saleErrorDialog && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[340] flex items-center justify-center bg-slate-950/86 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setSaleErrorDialog(null);
          }}
        >
          <section className="w-full max-w-[620px] overflow-hidden rounded-[26px] border-2 border-red-500 bg-[#303a4c] text-white shadow-[0_34px_110px_rgba(0,0,0,0.62)]">
            <header className="flex items-start justify-between gap-3 border-b border-red-500 bg-red-600 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-red-300 bg-red-700 text-white">
                  <AlertTriangle size={23} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-white/80">Eladás leállítva</p>
                  <h2 className="mt-1 text-xl font-normal text-white">{saleErrorDialog.title}</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSaleErrorDialog(null)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-300 bg-red-700 text-white transition hover:bg-red-500"
                aria-label="Hibaablak bezárása"
              >
                <X size={18} />
              </button>
            </header>

            <div className="space-y-3 p-5">
              <p className="text-[15px] leading-relaxed text-white">{saleErrorDialog.message}</p>
              {saleErrorDialog.hint ? (
                <div className="rounded-2xl border border-white/12 bg-[#273243] px-4 py-3 text-sm leading-relaxed text-white/78">
                  {saleErrorDialog.hint}
                </div>
              ) : null}
            </div>

            <footer className="flex justify-end border-t border-white/12 bg-[#293548] px-5 py-4">
              <button
                type="button"
                onClick={() => setSaleErrorDialog(null)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-red-400 bg-red-600 px-5 text-sm text-white transition hover:bg-red-500 active:scale-[0.98]"
              >
                <X size={16} /> Bezárás
              </button>
            </footer>
          </section>
        </div>,
        document.body,
      ) : null}

      {administrationAccessOpen && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[260] flex items-center justify-center bg-[#111827]/82 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.currentTarget === event.target && !administrationBusy) setAdministrationAccessOpen(false); }}>
          <section className="w-full max-w-[500px] overflow-hidden rounded-[28px] border border-[#9be9e5]/38 bg-[#303a4c] text-white shadow-[0_36px_110px_rgba(0,0,0,0.55)]">
            <header className="flex items-start justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#25354a] to-[#28565c] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#9be9e5]/32 bg-[#2a8d8b]/22 text-[#d7fffd]"><ShieldCheck size={21} /></span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-white/45">Védett menü</p>
                  <h2 className="mt-1 text-xl font-normal text-white">Adminisztráció megnyitása</h2>
                </div>
              </div>
              <button type="button" disabled={administrationBusy} onClick={() => setAdministrationAccessOpen(false)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] text-white hover:bg-white/[0.1] disabled:opacity-50"><X size={18} /></button>
            </header>
            <div className="px-5 py-5">
              <p className="text-sm leading-relaxed text-white/62">Olvasd be a saját belépőkártyádat. A rendszer automatikusan megnyitja az adminisztrációt.</p>
              <label className="mt-4 block">
                <span className="mb-2 block text-[10px] uppercase tracking-[0.12em] text-white/45">Belépőkód</span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8ee6e2]" size={19} />
                  <input
                    autoFocus
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={administrationCode}
                    onChange={(event) => setAdministrationCode(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") void unlockAdministration(event.currentTarget.value); }}
                    placeholder="Olvasd be a kártyát…"
                    className="h-14 w-full rounded-2xl border border-white/18 bg-[#273243] pl-12 pr-4 text-lg text-white outline-none placeholder:text-white/35 focus:border-[#72d8d4] focus:ring-4 focus:ring-[#2a8d8b]/16"
                  />
                </div>
              </label>
              {administrationError ? <div className="mt-3 rounded-xl border border-red-400 bg-red-600 px-3 py-2.5 text-sm text-white">{administrationError}</div> : null}
              <div className="mt-3 rounded-xl border border-[#7bd7d4]/18 bg-[#2a8d8b]/10 px-3 py-2 text-[11px] leading-relaxed text-[#d7fffd]/72">Beolvasás után automatikusan megnyílik. A feloldás 10 percig érvényes ezen a gépen.</div>
            </div>
            <footer className="flex justify-end gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
              <button type="button" disabled={administrationBusy} onClick={() => setAdministrationAccessOpen(false)} className="inline-flex h-11 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm text-white hover:bg-white/[0.1] disabled:opacity-50">Mégse</button>
              <button type="button" disabled={administrationBusy} onClick={() => void unlockAdministration()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#9be9e5]/48 bg-[#2a8d8b] px-5 text-sm text-white hover:bg-[#319c99] disabled:opacity-55">
                {administrationBusy ? <Loader2 className="animate-spin" size={17} /> : <ShieldCheck size={17} />}
                {administrationBusy ? "Ellenőrzés…" : "Megnyitás"}
              </button>
            </footer>
          </section>
        </div>,
        document.body,
      ) : null}

      {discountEditor && editingDiscountLine && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[220] flex items-center justify-center bg-[#111827]/78 p-4 backdrop-blur-sm">
          <div style={{ color: "#ffffff" }} className="w-full max-w-[620px] overflow-hidden rounded-[28px] border border-[#9be9e5]/40 bg-[#303a4c] text-white [&_button]:!text-white [&_input]:!text-white [&_label]:!text-white [&_span]:!text-white [&_p]:!text-white [&_h2]:!text-white shadow-[0_34px_100px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#25354a] to-[#28565c] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#9be9e5]/35 bg-[#2a8d8b]/24 text-[#d7fffd]"><Percent size={22} /></span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.15em] text-white/42">Tételkedvezmény</p>
                  <h2 className="mt-1 truncate text-xl text-white">{editingDiscountLine.title}</h2>
                </div>
              </div>
              <button type="button" onClick={() => setDiscountEditor(null)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.06] hover:bg-white/[0.1]"><X size={18} /></button>
            </div>

            <div className="p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-[#273243] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/38">Eredeti egységár</p><p className="mt-2 text-lg text-white">{formatMoney(numberValue(editingDiscountLine.sellPrice))}</p></div>
                <div className="rounded-2xl border border-white/10 bg-[#273243] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/38">Darabszám</p><p className="mt-2 text-lg text-white">{editingDiscountLine.quantity} db</p></div>
                <div className="rounded-2xl border border-white/10 bg-[#273243] p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-white/38">Eredeti összeg</p><p className="mt-2 text-lg text-white">{formatMoney(editingDiscountOriginal)}</p></div>
              </div>

              <label className="mt-4 block">
                <span className="text-[10px] uppercase tracking-[0.12em] text-white/48">Kedvezmény százalékban</span>
                <div className="mt-2 grid grid-cols-[1fr_auto] overflow-hidden rounded-2xl border border-[#7bd7d4]/40 bg-[#253144] focus-within:ring-4 focus-within:ring-[#2a8d8b]/18">
                  <input
                    autoFocus
                    type="text"
                    inputMode="decimal"
                    value={discountEditor.value}
                    onChange={(event) => setDiscountEditor((current) => current ? { ...current, value: event.target.value.replace(/[^0-9.,]/g, "").replace(",", ".") } : current)}
                    onFocus={(event) => event.currentTarget.select()}
                    onClick={(event) => event.currentTarget.select()}
                    onKeyDown={(event) => { if (event.key === "Enter") applyDiscountEditor(); }}
                    className="h-16 min-w-0 bg-transparent px-5 text-right text-3xl text-white caret-[#8ee6e2] outline-none selection:bg-[#2a8d8b] selection:text-white"
                    placeholder="0"
                  />
                  <span className="inline-flex h-16 min-w-16 items-center justify-center border-l border-white/12 bg-white/[0.04] text-xl text-white/58">%</span>
                </div>
              </label>

              <div className="mt-3 flex flex-wrap gap-2">
                {[0, 5, 10, 15, 20, 25, 30].map((value) => (
                  <button key={value} type="button" onClick={() => setDiscountEditor((current) => current ? { ...current, value: String(value) } : current)} className={`h-10 rounded-xl border px-4 text-sm transition ${editingDiscountValue === value ? "border-[#9be9e5]/55 bg-[#2a8d8b] text-white" : "border-white/14 bg-white/[0.05] text-white hover:bg-white/[0.09]"}`}>{value}%</button>
                ))}
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-amber-200/20 bg-amber-400/10 p-3"><p className="text-[9px] uppercase tracking-[0.1em] text-amber-100/60">Kedvezmény</p><p className="mt-2 text-lg text-amber-50">-{formatMoney(editingDiscountOriginal - editingDiscountFinal)}</p></div>
                <div className="rounded-2xl border border-[#7bd7d4]/20 bg-[#2a8d8b]/10 p-3 sm:col-span-2"><p className="text-[9px] uppercase tracking-[0.1em] text-[#d7fffd]/55">Új tételösszeg</p><p className="mt-2 text-2xl text-[#d7fffd]">{formatMoney(editingDiscountFinal)}</p></div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
              <button type="button" onClick={() => setDiscountEditor(null)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm text-white hover:bg-white/[0.09]"><X size={17} /> Mégse</button>
              <button type="button" onClick={applyDiscountEditor} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-sm text-white hover:bg-[#319c99]"><CheckCircle2 size={17} /> Alkalmazás</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      {customerModalOpen && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-[#111827]/80 p-3 backdrop-blur-sm sm:p-5">
          <div style={{ color: "#ffffff" }} className="flex max-h-[92vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[30px] border border-[#9be9e5]/38 bg-[#303a4c] text-white [&_button]:!text-white [&_input]:!text-white [&_textarea]:!text-white [&_label]:!text-white [&_p]:!text-white [&_h2]:!text-white [&_h3]:!text-white shadow-[0_36px_110px_rgba(0,0,0,0.55)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#25354a] to-[#28565c] px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#9be9e5]/35 bg-[#2a8d8b]/24 text-[#d7fffd]"><Users size={24} /></span>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-white/42">Vevői nyilvántartás</p>
                  <h2 className="mt-1 text-xl text-white">Vásárló hozzárendelése</h2>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => { setCustomerModalMode("search"); setCustomerQuery(""); void loadCustomers(""); }} className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs text-white ${customerModalMode === "search" ? "border-[#9be9e5]/45 bg-[#2a8d8b]" : "border-white/15 bg-white/[0.05]"}`}><Search size={15} /> Keresés</button>
                <button type="button" onClick={() => { setCustomerModalMode("new"); setCustomerDraft({ ...EMPTY_CUSTOMER, countyCode: defaultCountyCode }); setLocalities([]); void loadLocalities(defaultCountyCode); if (!counties.length) void loadCountiesForForm(); setError(""); }} className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs text-white ${customerModalMode === "new" ? "border-[#9be9e5]/45 bg-[#2a8d8b]" : "border-white/15 bg-white/[0.05]"}`}><UserPlus size={15} /> Új kliens</button>
                <button type="button" onClick={() => setCustomerModalOpen(false)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] text-white hover:bg-white/[0.1]"><X size={18} /></button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {customerModalMode === "search" ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                    <label className="relative block">
                      <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8ee6e2]" size={20} />
                      <input
                        autoFocus
                        value={customerQuery}
                        onChange={(event) => setCustomerQuery(event.target.value)}
                        onKeyDown={(event) => { if (event.key === "Enter") void loadCustomers(customerQuery); }}
                        placeholder="Keresés név, telefonszám vagy e-mail alapján…"
                        className="h-14 w-full rounded-2xl border border-white/18 bg-[#273243] pl-12 pr-4 text-base text-white outline-none placeholder:text-white/48 focus:border-[#72d8d4] focus:ring-4 focus:ring-[#2a8d8b]/16"
                      />
                    </label>
                    <button type="button" onClick={() => void loadCustomers(customerQuery)} className="inline-flex h-14 min-w-[140px] items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-sm text-white hover:bg-[#319c99]">{customerLoading ? <Loader2 className="animate-spin" size={18} /> : <Search size={18} />} Keresés</button>
                  </div>

                  <div className="mt-4 grid gap-2 lg:grid-cols-2">
                    {customerLoading ? (
                      <div className="col-span-full flex min-h-[260px] items-center justify-center gap-3 text-white/55"><Loader2 className="animate-spin" /> Kliensek betöltése…</div>
                    ) : customerResults.length ? customerResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => chooseCustomer(item)}
                        className={`group rounded-[20px] border p-4 text-left text-white transition hover:border-[#72d8d4]/50 hover:bg-[#3c4a5f] ${selectedCustomer?.id === item.id ? "border-[#9be9e5]/55 bg-[#2a8d8b]/20" : "border-white/13 bg-[#374357]"}`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#7bd7d4]/28 bg-[#2a8d8b]/16 text-[#d7fffd]"><UserRound size={20} /></span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <p className="truncate text-base text-white">{item.fullName}</p>
                              {selectedCustomer?.id === item.id ? <span className="rounded-full border border-[#9be9e5]/40 bg-[#2a8d8b] px-2 py-1 text-[10px]">Kijelölve</span> : null}
                            </div>
                            <div className="mt-2 space-y-1 text-xs text-white/52">
                              {item.phone ? <p className="flex items-center gap-2"><Phone size={13} className="text-[#8ee6e2]" />{item.phone}</p> : null}
                              {item.email ? <p className="flex items-center gap-2 truncate"><Mail size={13} className="text-[#8ee6e2]" />{item.email}</p> : null}
                              {customerAddressLabel(item) ? <p className="flex items-center gap-2 truncate"><MapPin size={13} className="text-[#8ee6e2]" />{customerAddressLabel(item)}</p> : null}
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2 text-[10px]">
                              <span className="rounded-full border border-white/12 bg-black/10 px-2 py-1">{numberValue(item.saleCount)} vásárlás</span>
                              <span className={`rounded-full border px-2 py-1 ${numberValue(item.openBalance) > 0 ? "border-red-400 bg-red-600 text-white" : "border-emerald-300/22 bg-emerald-400/10 text-emerald-50"}`}>Hátralék: {formatMoney(numberValue(item.openBalance))}</span>
                            </div>
                          </div>
                        </div>
                      </button>
                    )) : (
                      <div className="col-span-full flex min-h-[260px] flex-col items-center justify-center rounded-[22px] border border-dashed border-white/15 bg-black/5 px-5 text-center">
                        <Users size={38} className="text-white/28" />
                        <p className="mt-3 text-base text-white/68">Nincs találat</p>
                        <p className="mt-1 text-xs text-white/42">Keress másképp, vagy rögzíts új klienst.</p>
                        <button type="button" onClick={() => { setCustomerModalMode("new"); setCustomerDraft({ ...EMPTY_CUSTOMER, fullName: customerQuery, countyCode: defaultCountyCode }); setLocalities([]); void loadLocalities(defaultCountyCode); if (!counties.length) void loadCountiesForForm(); }} className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl border border-[#9be9e5]/40 bg-[#2a8d8b] px-4 text-sm text-white"><UserPlus size={17} /> Új kliens</button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="mx-auto max-w-[760px]">
                  <div className="rounded-[22px] border border-white/13 bg-[#374357] p-4 sm:p-5">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#7bd7d4]/28 bg-[#2a8d8b]/16 text-[#d7fffd]"><UserPlus size={20} /></span>
                      <div><p className="text-[10px] uppercase tracking-[0.13em] text-white/42">Új kliens</p><h3 className="mt-1 text-lg text-white">Adatok rögzítése</h3></div>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48">Név *<input autoFocus value={customerDraft.fullName} onChange={(event) => setCustomerDraft((current) => ({ ...current, fullName: event.target.value }))} className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 text-sm normal-case tracking-normal text-white outline-none placeholder:text-white/42 focus:border-[#72d8d4]" /></label>
                      <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48">Telefonszám <span className="normal-case tracking-normal text-white/35">(opcionális)</span><input value={customerDraft.phone} onChange={(event) => setCustomerDraft((current) => ({ ...current, phone: event.target.value }))} className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 text-sm normal-case tracking-normal text-white outline-none placeholder:text-white/42 focus:border-[#72d8d4]" /></label>
                      <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48">E-mail<input type="email" value={customerDraft.email} onChange={(event) => setCustomerDraft((current) => ({ ...current, email: event.target.value }))} className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 text-sm normal-case tracking-normal text-white outline-none placeholder:text-white/42 focus:border-[#72d8d4]" /></label>
                      <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48">Megye *<select value={customerDraft.countyCode} onChange={(event) => changeCustomerCounty(event.target.value)} className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 text-sm normal-case tracking-normal text-white outline-none focus:border-[#72d8d4]"><option value="">Válassz megyét</option>{counties.map((county) => <option key={county.code} value={county.code}>{county.name}</option>)}</select></label>
                      <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48">Helység *<select value={customerDraft.localityCode} onChange={(event) => changeCustomerLocality(event.target.value)} disabled={!customerDraft.countyCode || geoLoading} className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 text-sm normal-case tracking-normal text-white outline-none focus:border-[#72d8d4] disabled:cursor-not-allowed disabled:opacity-50"><option value="">{geoLoading ? "Helységek betöltése…" : "Válassz helységet"}</option>{localities.map((locality) => <option key={locality.code} value={locality.code}>{locality.name}</option>)}</select></label>
                      <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48">Irányítószám<input value={customerDraft.postalCode} onChange={(event) => setCustomerDraft((current) => ({ ...current, postalCode: event.target.value.replace(/[^0-9]/g, "").slice(0, 6) }))} placeholder="Automatikusan kitöltődik" className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 text-sm normal-case tracking-normal text-white outline-none placeholder:text-white/42 focus:border-[#72d8d4]" /></label>
                      <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48 sm:col-span-2">Pontos cím<input value={customerDraft.address} onChange={(event) => setCustomerDraft((current) => ({ ...current, address: event.target.value }))} placeholder="Utca, házszám, tömbház, lépcsőház, lakás…" className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 text-sm normal-case tracking-normal text-white outline-none placeholder:text-white/42 focus:border-[#72d8d4]" /></label>
                    </div>
                    <label className="mt-3 grid gap-1.5 text-[10px] uppercase tracking-[0.1em] text-white/48">Megjegyzés<textarea value={customerDraft.note} onChange={(event) => setCustomerDraft((current) => ({ ...current, note: event.target.value }))} rows={3} className="resize-none rounded-xl border border-white/16 bg-[#273243] px-3 py-3 text-sm normal-case tracking-normal text-white outline-none placeholder:text-white/42 focus:border-[#72d8d4]" /></label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
              <p className="text-xs text-white/42">A kiválasztott kliens minden fizetési módnál hozzákapcsolódik a vásárláshoz.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setCustomerModalOpen(false)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm hover:bg-white/[0.09]"><X size={17} /> Mégse</button>
                {customerModalMode === "new" ? <button type="button" onClick={() => void saveNewCustomer()} disabled={customerSaving} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-sm text-white hover:bg-[#319c99] disabled:opacity-60">{customerSaving ? <Loader2 className="animate-spin" size={17} /> : <Save size={17} />} Mentés és kiválasztás</button> : null}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      {splitOpen && <CashCardPaymentDialog total={total} initial={paymentMethod === "cash_card" ? cashCardPayment : null} onConfirm={approveSplitPayment} onClose={closeSplitPayment}/> }

      {success ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111827]/76 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[560px] rounded-[28px] border border-[#9be9e5]/45 bg-[#303a4c] p-5 text-center shadow-[0_30px_90px_rgba(0,0,0,0.45)] sm:p-7">
            <span className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-full border border-[#9be9e5]/45 bg-[#2a8d8b]/28 text-[#d7fffd]">
              <CheckCircle2 size={42} />
            </span>
            <p className="mt-4 text-[10px] uppercase tracking-[0.18em] text-white/45">Eladás rögzítve</p>
            <h2 className="mt-2 text-2xl text-white">{success.saleNumber}</h2>
            <p className="mt-2 text-4xl tracking-tight text-[#d7fffd]">{formatMoney(success.total)}</p>
            {success.cashCardPayment ? <div className="mt-3 grid grid-cols-2 gap-2 text-sm !text-white [&_span]:!text-white [&_p]:!text-white [&_svg]:!text-white"><div className="rounded-xl border border-[#8ce7e2]/40 bg-[#25595c] p-3"><span className="flex items-center justify-center gap-2 text-xs !text-white"><Banknote size={16}/> Készpénz</span><p className="mt-1 text-lg tabular-nums !text-white">{formatMoney(success.cashCardPayment.cash)}</p></div><div className="rounded-xl border border-[#8ce7e2]/40 bg-[#25595c] p-3"><span className="flex items-center justify-center gap-2 text-xs !text-white"><CreditCard size={16}/> Bankkártya</span><p className="mt-1 text-lg tabular-nums !text-white">{formatMoney(success.cashCardPayment.card)}</p></div></div>:null}
            {success.voucher ? <div className="mt-3 rounded-xl border border-[#8ee6e2]/35 bg-[#244f55] p-3 text-sm">
              <p>Utalvány: {success.voucher.code}</p>
              <p>Beváltva: {formatMoney(success.voucher.used)} • Maradt: {formatMoney(success.voucher.balanceAfter)}</p>
              <p>Új pénzbevétel: {formatMoney(success.voucher.cashCollected)}</p>
            </div>:null}
            <div className="mt-4 grid grid-cols-3 gap-2 text-left">
              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3"><p className="text-[9px] uppercase text-white/38">Tételek</p><p className="mt-1 text-lg">{success.lineCount}</p></div>
              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3"><p className="text-[9px] uppercase text-white/38">Darab</p><p className="mt-1 text-lg">{success.itemCount}</p></div>
              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3"><p className="text-[9px] uppercase text-white/38">Állapot</p><p className="mt-1 text-sm">{success.paymentStatus === "credit" ? "Utólag fizet" : "Kifizetve"}</p></div>
            </div>
            <button
              type="button"
              onClick={() => { setSuccess(null); window.setTimeout(() => searchInputRef.current?.focus(), 0); }}
              className="mt-5 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-base hover:bg-[#319c99]"
            >
              <Plus size={20} /> Következő eladás
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
