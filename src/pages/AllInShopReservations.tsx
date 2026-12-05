import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Banknote,
  Barcode,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  ChevronDown,
  History,
  Landmark,
  Loader2,
  Minus,
  PackageSearch,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  apiAifCreateShopReservation,
  apiAifFulfillShopReservation,
  apiAifListShopCustomers,
  apiAifReleaseShopReservation,
  apiAifShopReservations,
  apiAifShopSaleCatalog,
  type AifShopCustomer,
  type AifReservationDiscountChoice,
  type AifReservationDiscountPricing,
  type AifShopReservation,
  type AifShopSaleCatalogItem,
  type AifShopSalePaymentMethod,
  type AifCashCardPayment,
} from "../lib/aif/api";

type Props = {
  open: boolean;
  actor: string;
  locationCode: "main_warehouse" | "magazin_targu_secuiesc";
  locationName: string;
  onClose: () => void;
};

type DraftLine = AifShopSaleCatalogItem & { quantity: number };
type ViewMode = "active" | "new" | "history";
type DiscountDraft = { mode: "percent" | "amount"; value: string };
const NO_DISCOUNT: DiscountDraft = { mode: "percent", value: "" };

// Same per-unit cent arithmetic as shopReservations.js, with editable decimal text.
function reservationDiscountPreview(item: AifShopReservation | null, drafts: Record<string, DiscountDraft>) {
  const rows = (item?.lines || []).map(line => {
    const draft = drafts[line.id] || NO_DISCOUNT;
    const raw = draft.value.trim().replace(",", ".");
    const value = raw === "" ? 0 : Number(raw);
    const list = Math.round(Number(line.unitPrice) * 100);
    const qty = Number(line.quantity);
    const cents = Math.round(value * 100);
    const valid = Number.isSafeInteger(list) && list >= 0 && list <= 99999999999999 &&
      Number.isSafeInteger(qty) && qty > 0 && Number.isSafeInteger(list * qty) && list * qty <= 99999999999999 &&
      (raw === "" || /^\d+(?:\.\d{1,2})?$/.test(raw)) && Number.isSafeInteger(cents) && cents >= 0 &&
      (draft.mode === "percent" ? cents <= 10000 : cents <= list);
    const factor = 10000 - (valid && draft.mode === "percent" ? cents : 0);
    const base = Math.floor(list / 10000) * factor + Math.ceil((list % 10000) * factor / 10000);
    const unit = base - (valid && draft.mode === "amount" ? cents : 0);
    const choice: AifReservationDiscountChoice = { lineId: line.id, quantity: qty, expectedListPrice: list / 100, mode: draft.mode, value: valid ? cents / 100 : 0 };
    return { line, draft, valid, choice, listCents: list * qty, netCents: unit * qty, unitPrice: unit / 100, discount: (list - unit) * qty / 100 };
  });
  const gross = rows.reduce((sum, row) => sum + row.listCents, 0);
  const net = rows.reduce((sum, row) => sum + row.netCents, 0);
  const valid = rows.length > 0 && rows.every(row => row.valid) && Number.isSafeInteger(gross) && gross <= 99999999999999;
  const pricing: AifReservationDiscountPricing = { version: 1, lines: rows.map(row => row.choice), expectedTotal: net / 100 };
  return { rows, valid, pricing, subtotal: gross / 100, total: net / 100, discount: (gross - net) / 100 };
}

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

function numberValue(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(value: unknown) {
  return `${numberValue(value).toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RON`;
}

function formatDateTime(value?: string | null) {
  if (!value) return "–";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "–";
  return d.toLocaleString("hu-HU", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function formatDateOnly(value?: string | null) {
  const iso = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "–";
  const [year, month, day] = iso.split("-");
  return `${year}. ${month}. ${day}.`;
}

function bucharestDate() {
  try {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function currentMonth() {
  return bucharestDate().slice(0, 7);
}

function createRequestKey(prefix = "reservation") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function exactMatch(item: AifShopSaleCatalogItem, query: string) {
  const wanted = query.trim().toLowerCase();
  return [item.barcode, item.internalSku, item.productCode].filter(Boolean).some((value) => String(value).trim().toLowerCase() === wanted);
}

function reservationCustomerName(item?: AifShopReservation | null) {
  return String(item?.customer?.name || "").trim() || "Név nélkül félretéve";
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

export default function AllInShopReservations({ open, actor, locationCode, locationName, onClose }: Props) {
  const [mode, setMode] = useState<ViewMode>("active");
  const [items, setItems] = useState<AifShopReservation[]>([]);
  const [historyItems, setHistoryItems] = useState<AifShopReservation[]>([]);
  const [historyMonth, setHistoryMonth] = useState(currentMonth());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<AifShopSaleCatalogItem[]>([]);
  const [productLoading, setProductLoading] = useState(false);
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customers, setCustomers] = useState<AifShopCustomer[]>([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<AifShopCustomer | null>(null);
  const [expiresOn, setExpiresOn] = useState(bucharestDate());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState<AifShopReservation | null>(null);
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [fulfillTarget, setFulfillTarget] = useState<AifShopReservation | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<AifShopSalePaymentMethod | "cash_card">("cash");
  const [cashCardPayment, setCashCardPayment] = useState<AifCashCardPayment | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [fulfillCustomerQuery, setFulfillCustomerQuery] = useState("");
  const [fulfillCustomers, setFulfillCustomers] = useState<AifShopCustomer[]>([]);
  const [fulfillCustomer, setFulfillCustomer] = useState<AifShopCustomer | null>(null);
  const [fulfillCustomerLoading, setFulfillCustomerLoading] = useState(false);
  const [fulfillBusy, setFulfillBusy] = useState(false);
  const [discountDrafts, setDiscountDrafts] = useState<Record<string, DiscountDraft>>({});
  const [fulfillError, setFulfillError] = useState("");
  const fulfillLockRef = useRef(false);
  const fulfillPayloadRef = useRef<Parameters<typeof apiAifFulfillShopReservation>[1] | null>(null);
  const [clock, setClock] = useState(Date.now());
  const searchRef = useRef<HTMLInputElement | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const autoAddInFlightRef = useRef("");
  const requestKeyRef = useRef("");

  const today = useMemo(() => bucharestDate(), [clock]);
  const draftTotal = useMemo(() => draftLines.reduce((sum, line) => sum + numberValue(line.sellPrice) * line.quantity, 0), [draftLines]);
  const draftQty = draftLines.reduce((sum, line) => sum + line.quantity, 0);
  const fulfillPreview = useMemo(() => reservationDiscountPreview(fulfillTarget, discountDrafts), [fulfillTarget, discountDrafts]);
  const fulfillCreditZero = paymentMethod === "credit" && fulfillPreview.total === 0;
  const splitReady = paymentMethod !== "cash_card" || (fulfillPreview.valid && validCashCardPayment(cashCardPayment, fulfillPreview.total));
  // If a response was lost, retry the same payload rather than silently changing the amount.
  const [fulfillRetry, setFulfillRetry] = useState(false);
  const fulfillInputsLocked = fulfillBusy || fulfillRetry;

  function openFulfill(item: AifShopReservation) {
    requestKeyRef.current = "";
    fulfillPayloadRef.current = null;
    setFulfillRetry(false);
    setDiscountDrafts({});
    setFulfillError("");
    setPaymentMethod("cash");
    setCashCardPayment(null); setSplitOpen(false);
    setFulfillCustomer(null); setFulfillCustomerQuery(""); setFulfillCustomers([]);
    setFulfillTarget(item);
  }
  function closeFulfill() {
    if (fulfillLockRef.current) return;
    setFulfillTarget(null); setFulfillCustomer(null); setFulfillCustomerQuery(""); setFulfillCustomers([]);
    setDiscountDrafts({}); setFulfillError(""); setFulfillRetry(false);
    setCashCardPayment(null); setSplitOpen(false); setPaymentMethod("cash");
    fulfillPayloadRef.current = null; requestKeyRef.current = "";
    void loadActive();
  }
  function editDiscount(id: string, patch: Partial<DiscountDraft>) {
    if (fulfillLockRef.current || fulfillRetry) return;
    setDiscountDrafts(current => ({ ...current, [id]: { ...(current[id] || NO_DISCOUNT), ...patch } }));
    // Any price edit requires a fresh mixed-payment approval, even after reverting.
    setCashCardPayment(null);
    setFulfillError("");
  }

  function choosePayment(method: AifShopSalePaymentMethod | "cash_card") {
    if (fulfillLockRef.current || fulfillRetry) return;
    if (method === "cash_card") {
      if (!fulfillPreview.valid || Math.round(fulfillPreview.total * 100) < 2) {
        setFulfillError("Előbb ellenőrizd a kedvezményeket. Vegyes fizetéshez legalább 0,02 RON szükséges.");
        return;
      }
      setSplitOpen(true);
      return;
    }
    setCashCardPayment(null); setSplitOpen(false); setPaymentMethod(method); setFulfillError("");
  }
  function approveSplitPayment(split: AifCashCardPayment) {
    if (fulfillLockRef.current || fulfillRetry) return;
    if (!fulfillPreview.valid || !validCashCardPayment(split, fulfillPreview.total)) {
      setSplitOpen(false);
      setFulfillError("A fizetendő összeg megváltozott. Ellenőrizd a kedvezményeket és nyisd meg újra a vegyes fizetést.");
      return;
    }
    setCashCardPayment(split); setPaymentMethod("cash_card"); setSplitOpen(false); setFulfillError("");
  }

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setMode("active");
    setError("");
    setSuccess("");
    void loadActive();
  }, [open, locationCode]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (splitOpen) { event.preventDefault(); setSplitOpen(false); return; }
      if (releaseTarget) { if (!releaseBusy) setReleaseTarget(null); return; }
      if (fulfillTarget) { if (!fulfillBusy) closeFulfill(); return; }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [fulfillBusy, fulfillTarget, onClose, open, releaseBusy, releaseTarget, splitOpen]);

  useEffect(() => {
    if (!open || mode !== "new") return;
    if (scanTimerRef.current !== null) window.clearTimeout(scanTimerRef.current);
    const value = query.trim();
    if (value.length < 8 || /\s/.test(value)) return;
    scanTimerRef.current = window.setTimeout(() => {
      scanTimerRef.current = null;
      void searchProducts(value, true);
    }, 180);
    return () => {
      if (scanTimerRef.current !== null) window.clearTimeout(scanTimerRef.current);
    };
  }, [mode, open, query]);

  async function loadActive() {
    setLoading(true);
    setError("");
    try {
      const response = await apiAifShopReservations({ location: locationCode, mode: "active" });
      setItems(response.items || []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A félretett termékek nem tölthetők be.");
    } finally {
      setLoading(false);
    }
  }

  async function loadHistory(month = historyMonth) {
    setLoading(true);
    setError("");
    try {
      const response = await apiAifShopReservations({ location: locationCode, mode: "history", month });
      setHistoryItems(response.items || []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A félretételi előzmény nem tölthető be.");
    } finally {
      setLoading(false);
    }
  }

  function openNew() {
    setMode("new");
    setQuery("");
    setProducts([]);
    setDraftLines([]);
    setCustomerQuery("");
    setCustomers([]);
    setSelectedCustomer(null);
    setExpiresOn(today);
    setNote("");
    setError("");
    setSuccess("");
    window.setTimeout(() => searchRef.current?.focus(), 0);
  }

  async function searchProducts(value = query, autoAdd = false) {
    const search = value.trim();
    if (!search) return;

    // A vonalkódolvasó tipikusan Entert is küld. Közben a 180 ms-os automatikus
    // felismerés is elindulhat ugyanarra a kódra, ezért ugyanazt a fizikai csippantást
    // két párhuzamos kérés nem teheti kétszer a félretételi listába.
    const autoAddKey = autoAdd ? search.toLowerCase() : "";
    if (autoAdd && autoAddInFlightRef.current === autoAddKey) return;
    if (autoAdd) autoAddInFlightRef.current = autoAddKey;

    setProductLoading(true);
    setError("");
    try {
      const response = await apiAifShopSaleCatalog({ location: locationCode, search, limit: 60 });
      const next = response.items || [];
      setProducts(next);
      if (autoAdd) {
        const exact = next.filter((item) => exactMatch(item, search));
        if (exact.length === 1) {
          addLine(exact[0]);
          setQuery("");
          setProducts([]);
          window.setTimeout(() => searchRef.current?.focus(), 0);
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A termékkeresés nem sikerült.");
    } finally {
      if (autoAdd && autoAddInFlightRef.current === autoAddKey) autoAddInFlightRef.current = "";
      setProductLoading(false);
    }
  }

  function addLine(item: AifShopSaleCatalogItem) {
    const available = numberValue(item.availableQty);
    if (available <= 0) return setError("Ebből a termékből nincs szabad készlet.");
    setDraftLines((current) => {
      const existing = current.find((line) => line.variantId === item.variantId);
      if (!existing) return [...current, { ...item, quantity: 1 }];
      if (existing.quantity >= available) {
        setError(`Legfeljebb ${available} db tehető félre ebből a termékből.`);
        return current;
      }
      return current.map((line) => line.variantId === item.variantId ? { ...line, quantity: line.quantity + 1 } : line);
    });
  }

  function setQty(variantId: string, qty: number) {
    setDraftLines((current) => current.flatMap((line) => {
      if (line.variantId !== variantId) return [line];
      if (qty <= 0) return [];
      return [{ ...line, quantity: Math.min(numberValue(line.availableQty), qty) }];
    }));
  }

  async function searchCustomers(value = customerQuery) {
    setCustomerLoading(true);
    setError("");
    try {
      const response = await apiAifListShopCustomers({ location: locationCode, search: value.trim(), limit: 60 });
      setCustomers(response.items || []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A klienslista nem tölthető be.");
    } finally {
      setCustomerLoading(false);
    }
  }

  async function searchFulfillCustomers(value = fulfillCustomerQuery) {
    setFulfillCustomerLoading(true);
    setError("");
    try {
      const response = await apiAifListShopCustomers({ location: locationCode, search: value.trim(), limit: 60 });
      setFulfillCustomers(response.items || []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A klienslista nem tölthető be.");
    } finally {
      setFulfillCustomerLoading(false);
    }
  }

  async function saveReservation() {

    if (!draftLines.length) return setError("Adj hozzá legalább egy terméket.");
    if (!expiresOn) return setError("Add meg, meddig tartjuk félre.");
    setSaving(true);
    setError("");
    try {
      const response = await apiAifCreateShopReservation({
        location: locationCode,
        customerId: selectedCustomer?.id || null,
        expiresOn,
        note: note.trim() || null,
        lines: draftLines.map((line) => ({ variantId: line.variantId, quantity: line.quantity })),
      });
      setSuccess(selectedCustomer
        ? `${response.item.reservationNumber} félretétel rögzítve ${selectedCustomer.fullName} részére.`
        : `${response.item.reservationNumber} félretétel rögzítve név nélkül.`);
      setMode("active");
      await loadActive();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A félretétel nem menthető.");
    } finally {
      setSaving(false);
    }
  }

  async function releaseReservation() {
    if (!releaseTarget) return;
    setReleaseBusy(true);
    setError("");
    try {
      await apiAifReleaseShopReservation(releaseTarget.id, { location: locationCode });
      setSuccess(`${releaseTarget.reservationNumber} visszakerült a szabad készletbe.`);
      setReleaseTarget(null);
      await loadActive();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "A félretétel feloldása nem sikerült.");
    } finally {
      setReleaseBusy(false);
    }
  }

  async function fulfillReservation() {
    if (!fulfillTarget || fulfillLockRef.current || splitOpen) return;
    const existingCustomerId = String(fulfillTarget.customer?.id || "").trim();
    const creditCustomerId = existingCustomerId || String(fulfillCustomer?.id || "").trim();
    if (!fulfillPreview.valid) return setFulfillError("Ellenőrizd a kedvezményeket.");
    if (!splitReady) return setFulfillError("A fizetési bontást újra jóvá kell hagyni.");
    if (fulfillCreditZero) return setFulfillError("0 RON-os eladáshoz válassz másik fizetési módot.");
    if (paymentMethod === "credit" && !creditCustomerId) return setFulfillError("Hitelre történő eladáshoz válassz klienst.");
    fulfillLockRef.current = true;
    setFulfillBusy(true);
    setError(""); setFulfillError("");
    if (!requestKeyRef.current) requestKeyRef.current = createRequestKey("reservation-sale");
    const input = fulfillPayloadRef.current || {
      location: locationCode, paymentMethod,
      ...(paymentMethod === "cash_card" && cashCardPayment ? { cashCardPayment } : {}),
      customerId: paymentMethod === "credit" ? creditCustomerId : null,
      idempotencyKey: requestKeyRef.current,
      discountPricing: fulfillPreview.pricing,
    };
    fulfillPayloadRef.current = input;
    try {
      const result = await apiAifFulfillShopReservation(fulfillTarget.id, input);
      setSuccess(`${result.saleNumber} eladás rögzítve • ${formatMoney(result.total)}${result.cashCardPayment ? ` • KP: ${formatMoney(result.cashCardPayment.cash)} • Kártya: ${formatMoney(result.cashCardPayment.card)}` : ""} • ${result.attributedTo || actor} nevére.`);
      requestKeyRef.current = ""; fulfillPayloadRef.current = null;
      setFulfillRetry(false); setDiscountDrafts({}); setFulfillTarget(null);
      setCashCardPayment(null); setSplitOpen(false); setPaymentMethod("cash");
      setFulfillCustomer(null); setFulfillCustomerQuery(""); setFulfillCustomers([]);
      await loadActive();
    } catch (caught) {
      const status = (caught as { status?: number })?.status;
      // Known validation errors are rolled back; an uncertain result keeps its request key.
      const uncertain = !status || status >= 500 || status === 408;
      setFulfillRetry(uncertain);
      if (!uncertain) { fulfillPayloadRef.current = null; requestKeyRef.current = ""; }
      setFulfillError((caught instanceof Error ? caught.message : "A félretett termék eladása nem sikerült.") +
        (uncertain ? " Ismételd meg ugyanazt a kérést, vagy zárd be és ellenőrizd az előzményeket." : ""));
    } finally {
      fulfillLockRef.current = false; setFulfillBusy(false);
    }
  }

  if (!open || typeof document === "undefined") return null;

  const shownItems = mode === "history" ? historyItems : items;

  return createPortal(
    <div className="fixed inset-0 z-[245] flex items-center justify-center bg-[#111827]/82 p-3 backdrop-blur-sm sm:p-5">
      <section className="flex max-h-[95vh] w-full max-w-[1380px] flex-col overflow-hidden rounded-[30px] border border-[#9be9e5]/36 bg-[#303a4c] text-white shadow-[0_36px_110px_rgba(0,0,0,0.6)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#25354a] to-[#28565c] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#9be9e5]/35 bg-[#2a8d8b]/24 text-[#d7fffd]"><PackageSearch size={24} /></span>
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-white/45">Üzleti foglalások</p>
              <h2 className="mt-1 text-xl">Félretett termékek</h2>
              <p className="mt-1 text-xs text-white/45">{locationName} • {actor}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { setMode("active"); void loadActive(); }} className={`h-10 rounded-xl border px-3 text-xs ${mode === "active" ? "border-[#9be9e5]/45 bg-[#2a8d8b]" : "border-white/14 bg-white/[0.05]"}`}>Aktív</button>
            <button type="button" onClick={openNew} className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs ${mode === "new" ? "border-[#9be9e5]/45 bg-[#2a8d8b]" : "border-white/14 bg-white/[0.05]"}`}><Plus size={15} /> Új félretétel</button>
            <button type="button" onClick={() => { setMode("history"); void loadHistory(); }} className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs ${mode === "history" ? "border-[#9be9e5]/45 bg-[#2a8d8b]" : "border-white/14 bg-white/[0.05]"}`}><History size={15} /> Előzmény</button>
            <button type="button" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05]"><X size={18} /></button>
          </div>
        </header>

        {error ? <div className="mx-5 mt-4 rounded-2xl border border-rose-300/35 bg-rose-500/16 px-4 py-3 text-sm text-rose-50">{error}</div> : null}
        {success ? <div className="mx-5 mt-4 flex items-center gap-2 rounded-2xl border border-emerald-300/30 bg-emerald-500/14 px-4 py-3 text-sm text-emerald-50"><CheckCircle2 size={18} />{success}</div> : null}

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {mode === "new" ? (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(360px,0.75fr)]">
              <div className="rounded-[24px] border border-white/14 bg-[#374357] p-4">
                <div className="flex items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[0.14em] text-white/42">1. Termékek</p><h3 className="mt-1 text-lg">Szkenneld vagy keresd ki</h3></div><span className="rounded-full border border-[#7bd7d4]/25 bg-[#2a8d8b]/12 px-3 py-1 text-xs text-[#d7fffd]">{draftQty} db • {formatMoney(draftTotal)}</span></div>
                <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                  <label className="relative block"><Barcode className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8ee6e2]" size={21} /><input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (scanTimerRef.current !== null) { window.clearTimeout(scanTimerRef.current); scanTimerRef.current = null; } void searchProducts(e.currentTarget.value, true); } }} placeholder="Vonalkód, termékkód, név…" className="h-14 w-full rounded-2xl border border-white/18 bg-[#273243] pl-12 pr-3 text-base outline-none focus:border-[#72d8d4]" /></label>
                  <button type="button" onClick={() => { if (scanTimerRef.current !== null) { window.clearTimeout(scanTimerRef.current); scanTimerRef.current = null; } void searchProducts(query, true); }} className="inline-flex h-14 items-center gap-2 rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-sm">{productLoading ? <Loader2 className="animate-spin" size={18} /> : <Search size={18} />} Keresés</button>
                </div>
                {products.length ? <div className="mt-3 grid gap-2 md:grid-cols-2">{products.slice(0, 20).map((item) => <button key={item.variantId} type="button" onClick={() => addLine(item)} className="grid grid-cols-[64px_1fr] gap-3 rounded-2xl border border-white/12 bg-[#2c384a] p-3 text-left hover:border-[#72d8d4]/45"><span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-white/95">{item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-contain" /> : <ShoppingBag className="text-slate-500" />}</span><span className="min-w-0"><span className="block truncate text-sm">{item.title}</span><span className="mt-1 block text-xs text-white/50">{[item.colorName, item.size, item.productCode].filter(Boolean).join(" • ")}</span><span className="mt-2 block text-xs text-[#d7fffd]">{item.availableQty} db szabad • {formatMoney(item.sellPrice)}</span></span></button>)}</div> : null}
                <div className="mt-4 space-y-2">{draftLines.length ? draftLines.map((line) => <div key={line.variantId} className="grid grid-cols-[58px_1fr_auto] items-center gap-3 rounded-2xl border border-white/12 bg-[#293548] p-3"><span className="flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-xl bg-white/95">{line.imageUrl ? <img src={line.imageUrl} alt="" className="h-full w-full object-contain" /> : <ShoppingBag className="text-slate-500" />}</span><div className="min-w-0"><p className="truncate text-sm">{line.title}</p><p className="mt-1 text-xs text-white/48">{[line.colorName, line.size, line.productCode].filter(Boolean).join(" • ")}</p><p className="mt-1 text-sm text-[#d7fffd]">{formatMoney(numberValue(line.sellPrice) * line.quantity)}</p></div><div className="flex items-center gap-2"><div className="inline-grid grid-cols-[38px_42px_38px] overflow-hidden rounded-xl border border-white/14 bg-[#253144]"><button onClick={() => setQty(line.variantId, line.quantity - 1)} className="grid h-10 place-items-center"><Minus size={15} /></button><span className="grid h-10 place-items-center border-x border-white/10">{line.quantity}</span><button onClick={() => setQty(line.variantId, line.quantity + 1)} className="grid h-10 place-items-center"><Plus size={15} /></button></div><button onClick={() => setQty(line.variantId, 0)} className="grid h-10 w-10 place-items-center rounded-xl border border-rose-300/50 bg-rose-600"><Trash2 size={15} /></button></div></div>) : <div className="rounded-2xl border border-dashed border-white/14 py-10 text-center text-sm text-white/40">Még nincs kiválasztott termék.</div>}</div>
              </div>

              <aside className="space-y-3">
                <div className="rounded-[24px] border border-white/14 bg-[#374357] p-4"><div className="flex items-center justify-between gap-2"><p className="text-[10px] uppercase tracking-[0.14em] text-white/42">2. Kliens <span className="text-[#8ee6e2]">• opcionális</span></p>{!selectedCustomer ? <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-white/45">Név nélkül is menthető</span> : null}</div><p className="mt-2 text-xs leading-relaxed text-white/48">Félretételhez nem kötelező. Csak hitelre történő eladásnál kell klienst választani.</p>{selectedCustomer ? <div className="mt-3 flex items-center gap-3 rounded-2xl border border-[#7bd7d4]/30 bg-[#2a8d8b]/14 p-3"><UserRound className="text-[#8ee6e2]" /><div className="min-w-0 flex-1"><p className="truncate">{selectedCustomer.fullName}</p><p className="text-xs text-white/50">{selectedCustomer.phone || "–"}</p></div><button onClick={() => setSelectedCustomer(null)} className="grid h-9 w-9 place-items-center rounded-xl border border-white/14"><X size={15} /></button></div> : <><div className="mt-3 grid grid-cols-[1fr_auto] gap-2"><input value={customerQuery} onChange={(e) => setCustomerQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void searchCustomers(e.currentTarget.value); }} placeholder="Név vagy telefonszám" className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 outline-none focus:border-[#72d8d4]" /><button onClick={() => void searchCustomers()} className="grid h-12 w-12 place-items-center rounded-xl border border-[#9be9e5]/40 bg-[#2a8d8b]">{customerLoading ? <Loader2 className="animate-spin" size={17} /> : <Search size={17} />}</button></div><div className="mt-2 max-h-[230px] space-y-1 overflow-y-auto">{customers.map((customer) => <button key={customer.id} onClick={() => setSelectedCustomer(customer)} className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-[#293548] px-3 py-2 text-left hover:border-[#72d8d4]/35"><UserRound size={15} className="text-[#8ee6e2]" /><span className="min-w-0"><span className="block truncate text-sm">{customer.fullName}</span><span className="block text-[11px] text-white/45">{customer.phone || "–"}</span></span></button>)}</div></>}</div>
                <div className="rounded-[24px] border border-white/14 bg-[#374357] p-4"><p className="text-[10px] uppercase tracking-[0.14em] text-white/42">3. Meddig tartjuk?</p><label className="mt-3 block"><span className="mb-1.5 block text-xs text-white/50">Lejárat dátuma</span><input type="date" min={today} value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} className="h-12 w-full rounded-xl border border-white/16 bg-[#273243] px-3 outline-none focus:border-[#72d8d4]" /></label><label className="mt-3 block"><span className="mb-1.5 block text-xs text-white/50">Megjegyzés</span><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="w-full resize-none rounded-xl border border-white/16 bg-[#273243] px-3 py-3 outline-none focus:border-[#72d8d4]" placeholder="Pl. délután jön érte…" /></label><div className="mt-3 rounded-xl border border-[#7bd7d4]/20 bg-[#2a8d8b]/10 px-3 py-2 text-xs leading-relaxed text-[#d7fffd]/75">A lejárat napján pirosra vált, de a rendszer nem teszi vissza automatikusan készletre. A félretett darab addig nem eladható másnak.</div></div>
                <button type="button" onClick={() => void saveReservation()} disabled={saving || !draftLines.length || !expiresOn} className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 text-base disabled:opacity-45">{saving ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Félretétel rögzítése</button>
              </aside>
            </div>
          ) : mode === "history" ? (
            <div><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[0.14em] text-white/42">Visszanézés</p><h3 className="mt-1 text-lg">Korábbi félretételek</h3></div><div className="flex gap-2"><input type="month" value={historyMonth} onChange={(e) => setHistoryMonth(e.target.value)} className="h-11 rounded-xl border border-white/16 bg-[#293548] px-3" /><button onClick={() => void loadHistory(historyMonth)} className="h-11 rounded-xl border border-[#9be9e5]/40 bg-[#2a8d8b] px-4 text-sm">Betöltés</button></div></div>{loading ? <div className="py-20 text-center text-white/50"><Loader2 className="mx-auto animate-spin" /></div> : <ReservationGrid reservations={shownItems} today={today} history />}</div>
          ) : loading ? (
            <div className="py-20 text-center text-white/50"><Loader2 className="mx-auto animate-spin" /></div>
          ) : (
            <ReservationGrid reservations={shownItems} today={today} onFulfill={openFulfill} onRelease={setReleaseTarget} />
          )}
        </div>
      </section>

      {releaseTarget ? <div className="fixed inset-0 z-[270] grid place-items-center bg-slate-950/78 px-4 backdrop-blur-sm"><section className="w-full max-w-[520px] overflow-hidden rounded-[26px] border border-rose-300/35 bg-[#303a4c] text-white"><header className="border-b border-white/12 bg-gradient-to-r from-[#4a2632] to-[#303a4c] px-5 py-4"><h3 className="text-xl">Vissza a szabad készletbe?</h3><p className="mt-1 text-xs text-white/50">{releaseTarget.reservationNumber} • {reservationCustomerName(releaseTarget)}</p></header><div className="p-5 text-sm text-white/70">A termékek újra eladhatók lesznek. A félretétel előzménye megmarad.</div><footer className="flex justify-end gap-2 border-t border-white/12 px-5 py-4"><button disabled={releaseBusy} onClick={() => setReleaseTarget(null)} className="h-11 rounded-xl border border-white/16 px-4">Mégse</button><button disabled={releaseBusy} onClick={() => void releaseReservation()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-rose-300/50 bg-rose-600 px-5">{releaseBusy ? <Loader2 className="animate-spin" size={17} /> : <Trash2 size={17} />} Vissza készletre</button></footer></section></div> : null}

      {fulfillTarget ? (
        <div className="fixed inset-0 z-[270] grid place-items-center bg-slate-950/80 px-4 backdrop-blur-sm">
          <section className="flex max-h-[94vh] w-full max-w-[780px] flex-col overflow-hidden rounded-[28px] border border-[#9be9e5]/38 bg-[#303a4c] text-white">
            <header className="border-b border-white/12 bg-gradient-to-r from-[#1f5557] to-[#2a8d8b] px-5 py-4">
              <p className="text-[10px] uppercase tracking-[0.15em] text-white/60">Félretett termék átvétele</p>
              <h3 className="mt-1 text-xl">{reservationCustomerName(fulfillTarget)}</h3>
              <p className="mt-1 text-sm text-white/70">{fulfillTarget.totalQty} db • {formatMoney(fulfillTarget.totalValue)}</p>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="rounded-2xl border border-[#7bd7d4]/22 bg-[#2a8d8b]/10 p-3 text-sm">
                <p>Az eladás és a fizetés <strong>{actor}</strong> nevére kerül.</p>
                <p className="mt-1 text-xs text-white/55">Félretette: {fulfillTarget.createdBy || "–"}. Az eredeti félretétel megmarad a naplóban.</p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div><p className="text-[10px] uppercase tracking-[0.12em] text-white/45">Termékek és kedvezmények</p><p className="mt-1 text-xs text-white/55">A félretételkor rögzített egységárból számolunk.</p></div>
                <button type="button" disabled={fulfillInputsLocked} onClick={() => { setDiscountDrafts({}); setCashCardPayment(null); setFulfillError(""); }} className="rounded-lg border border-white/12 px-3 py-1.5 text-xs text-white/65 disabled:opacity-40">Kedvezmények törlése</button>
              </div>
              <div className="mt-2 space-y-2">
                {fulfillPreview.rows.map(({ line, draft, valid, unitPrice, discount, netCents }) => (
                  <div key={line.id} className="rounded-2xl border border-white/12 bg-[#293548] p-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/95">{line.imageUrl ? <img src={line.imageUrl} alt="" className="h-full w-full object-contain" /> : <ShoppingBag size={21} className="text-slate-500" />}</span>
                      <div className="min-w-0 flex-1"><p className="text-sm leading-snug">{line.title}</p><p className="mt-1 text-xs text-white/50">{[line.brandName, line.colorName, line.size, line.barcode].filter(Boolean).join(" • ")}</p></div>
                      <div className="shrink-0 text-right"><p className="text-sm">{line.quantity} db</p><p className="text-xs text-white/55">{formatMoney(line.unitPrice)} / db</p></div>
                    </div>
                    <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
                      <div><label className="mb-1.5 block text-[11px] text-white/55" htmlFor={`reservation-discount-${line.id}`}>Kedvezmény {draft.mode === "amount" ? "(RON / db)" : "(%)"}</label>
                        <div className="flex gap-1.5">
                          {(["percent", "amount"] as const).map(mode => <button key={mode} type="button" disabled={fulfillInputsLocked} aria-pressed={draft.mode === mode} onClick={() => editDiscount(line.id, { mode, value: "" })} className={`h-10 shrink-0 rounded-lg border px-2.5 text-xs disabled:opacity-45 ${draft.mode === mode ? "border-[#9be9e5]/45 bg-[#2a8d8b] text-white" : "border-white/12 bg-[#253144] text-white/60"}`}>{mode === "percent" ? "%" : "RON/db"}</button>)}
                          <input id={`reservation-discount-${line.id}`} type="text" inputMode="decimal" autoComplete="off" value={draft.value} placeholder="0" disabled={fulfillInputsLocked} aria-invalid={!valid} onFocus={e => e.currentTarget.select()} onChange={e => editDiscount(line.id, { value: e.target.value })} className={`h-10 min-w-0 w-full rounded-lg border bg-[#253144] px-2 text-right tabular-nums outline-none ${valid ? "border-white/16 focus:border-[#72d8d4]" : "border-rose-300/70"}`} />
                        </div>
                      </div>
                      <div className="text-right"><p className="text-[11px] text-white/45">Kedvezményes egységár</p><p className="text-sm tabular-nums text-[#d7fffd]">{valid ? formatMoney(unitPrice) : "–"}</p></div>
                    </div>
                    {valid ? <div className="mt-2 flex justify-between text-xs tabular-nums"><span className="text-white/50">Kedvezmény: −{formatMoney(discount)}</span><span className="text-white/85">Tétel: {formatMoney(netCents / 100)}</span></div> : <p className="mt-2 text-xs text-rose-200">0–{draft.mode === "percent" ? "100%" : formatMoney(line.unitPrice) + "/db"}, legfeljebb két tizedessel.</p>}
                  </div>
                ))}
              </div>
                <div className="mt-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/42">Fizetési mód</p>
                  <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Fizetési mód">
                    {PAYMENT_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      const mixed = option.method === "cash_card";
                      const active = paymentMethod === option.method;
                      const disabled = fulfillInputsLocked;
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
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[#9be9e5]/30 bg-[#244f55] px-3 py-2.5 text-xs !text-white [&_span]:!text-white" aria-live="polite">
                    <span className="!text-white">Kiválasztott fizetés</span>
                    <span className="ml-auto text-right tabular-nums !text-white">
                      {paymentMethod === "cash_card"
                        ? (splitReady && cashCardPayment ? `${formatMoney(cashCardPayment.cash)} KP + ${formatMoney(cashCardPayment.card)} kártya` : "Bontás jóváhagyása szükséges")
                        : `${PAYMENT_OPTIONS.find(option => option.method === paymentMethod)?.label || ""} · ${formatMoney(fulfillPreview.total)}`}
                    </span>
                  </div>
                </div>

              {paymentMethod === "credit" ? (
                String(fulfillTarget.customer?.id || "").trim() ? (
                  <div className="mt-4 rounded-2xl border border-emerald-300/25 bg-emerald-500/10 p-3">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-emerald-100/60">Hitelhez kapcsolt kliens</p>
                    <p className="mt-1 text-sm text-emerald-50">{reservationCustomerName(fulfillTarget)}</p>
                    <p className="mt-0.5 text-xs text-emerald-100/55">{fulfillTarget.customer.phone || "Telefonszám nélkül"}</p>
                  </div>
                ) : (
                  <div className="mt-4 rounded-2xl border border-[#f8cb2e]/40 bg-[#f8cb2e]/10 p-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="mt-0.5 shrink-0 text-[#f8cb2e]" size={19} />
                      <div>
                        <p className="text-sm font-medium text-[#fff3b0]">Hitelhez kliens szükséges</p>
                        <p className="mt-1 text-xs leading-relaxed text-white/55">A félretétel maradhat név nélküli. Klienst csak most, a hiteles eladás lezárásakor kell kiválasztani.</p>
                      </div>
                    </div>
                    {fulfillCustomer ? (
                      <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#7bd7d4]/30 bg-[#2a8d8b]/14 p-3">
                        <UserRound className="text-[#8ee6e2]" size={18} />
                        <div className="min-w-0 flex-1"><p className="truncate text-sm">{fulfillCustomer.fullName}</p><p className="text-xs text-white/50">{fulfillCustomer.phone || "–"}</p></div>
                        <button type="button" disabled={fulfillInputsLocked} onClick={() => setFulfillCustomer(null)} className="grid h-9 w-9 place-items-center rounded-xl border border-white/14"><X size={15} /></button>
                      </div>
                    ) : (
                      <>
                        <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                          <input disabled={fulfillInputsLocked} value={fulfillCustomerQuery} onChange={(e) => setFulfillCustomerQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void searchFulfillCustomers(e.currentTarget.value); }} placeholder="Kliens neve vagy telefonszáma" className="h-12 rounded-xl border border-white/16 bg-[#273243] px-3 outline-none focus:border-[#72d8d4]" />
                          <button type="button" disabled={fulfillInputsLocked} onClick={() => void searchFulfillCustomers()} className="grid h-12 w-12 place-items-center rounded-xl border border-[#9be9e5]/40 bg-[#2a8d8b]">{fulfillCustomerLoading ? <Loader2 className="animate-spin" size={17} /> : <Search size={17} />}</button>
                        </div>
                        <div className="mt-2 max-h-[180px] space-y-1 overflow-y-auto">
                          {fulfillCustomers.map((customer) => <button key={customer.id} type="button" disabled={fulfillInputsLocked} onClick={() => setFulfillCustomer(customer)} className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-[#293548] px-3 py-2 text-left hover:border-[#72d8d4]/35"><UserRound size={15} className="text-[#8ee6e2]" /><span className="min-w-0"><span className="block truncate text-sm">{customer.fullName}</span><span className="block text-[11px] text-white/45">{customer.phone || "–"}</span></span></button>)}
                        </div>
                      </>
                    )}
                  </div>
                )
              ) : null}
            </div>
            <footer className="shrink-0 border-t border-white/12 bg-[#293548] px-4 py-3 sm:px-5">
              {fulfillError ? <p role="alert" className="mb-2 rounded-xl border border-rose-300/30 bg-rose-500/10 p-2 text-xs text-rose-100">{fulfillError}</p> : null}
              {fulfillCreditZero ? <p className="mb-2 text-xs text-rose-200">0 RON-os eladáshoz válassz másik fizetési módot.</p> : null}
              <div className="grid grid-cols-3 gap-3 tabular-nums">
                <div><p className="text-[11px] text-white/50">Eredeti érték</p><p className="mt-1 text-sm">{formatMoney(fulfillPreview.subtotal)}</p></div>
                <div><p className="text-[11px] text-white/50">Kedvezmény</p><p className="mt-1 text-sm text-amber-100">{fulfillPreview.valid ? `−${formatMoney(fulfillPreview.discount)}` : "–"}</p></div>
                <div className="text-right"><p className="text-[11px] text-white/55">{paymentMethod === "credit" ? "Tartozás" : "Fizetendő"}</p><p className="mt-1 text-lg text-[#d7fffd]">{fulfillPreview.valid ? formatMoney(fulfillPreview.total) : "–"}</p></div>
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" disabled={fulfillBusy} onClick={closeFulfill} className="h-11 rounded-xl border border-white/16 px-4 disabled:opacity-45">Mégse</button>
                <button type="button" disabled={fulfillBusy || splitOpen || !splitReady || !fulfillPreview.valid || fulfillCreditZero || (paymentMethod === "credit" && !String(fulfillTarget.customer?.id || fulfillCustomer?.id || "").trim())} onClick={() => void fulfillReservation()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-5 disabled:cursor-not-allowed disabled:opacity-45">{fulfillBusy ? <Loader2 className="animate-spin" size={17} /> : <CheckCircle2 size={17} />} {fulfillRetry ? "Azonos kérés újra" : "Eladás lezárása"}</button>
              </div>
            </footer>
          </section>
        </div>
      ) : null}
      {fulfillTarget && splitOpen && <CashCardPaymentDialog total={fulfillPreview.total} initial={paymentMethod === "cash_card" && splitReady ? cashCardPayment : null} onConfirm={approveSplitPayment} onClose={() => setSplitOpen(false)} />}
    </div>,
    document.body,
  );
}

function ReservationGrid({ reservations, today, history = false, onFulfill, onRelease }: { reservations: AifShopReservation[]; today: string; history?: boolean; onFulfill?: (item: AifShopReservation) => void; onRelease?: (item: AifShopReservation) => void }) {
  if (!reservations.length) return <div className="flex min-h-[360px] flex-col items-center justify-center rounded-[24px] border border-dashed border-white/14 bg-black/5 text-center text-white/42"><PackageSearch size={40} /><p className="mt-3 text-base">Nincs megjeleníthető félretétel.</p></div>;
  return <div className="grid gap-3 lg:grid-cols-2">{reservations.map((item) => {
    const expired = item.status === "active" && Boolean(item.expiresOn && item.expiresOn <= today);
    return <article key={item.id} className={`overflow-hidden rounded-[24px] border ${expired ? "border-rose-300/55 bg-[#4a313d]" : "border-white/14 bg-[#374357]"}`}><div className={`flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3 ${expired ? "border-rose-200/20 bg-rose-500/10" : "border-white/10 bg-[#303b4e]"}`}><div><p className="text-sm">{item.reservationNumber}</p><p className="mt-1 flex flex-wrap gap-2 text-[11px] text-white/48"><span className="inline-flex items-center gap-1"><UserRound size={12} />{reservationCustomerName(item)}</span>{item.customer.phone ? <span>{item.customer.phone}</span> : null}<span>Felvette: {item.createdBy || "–"}</span></p></div><span className={`inline-flex items-center rounded-xl border ${expired ? "gap-2.5 border-rose-100/85 bg-[#e11d35] px-4 py-2.5 text-sm font-bold tracking-[0.04em] text-white shadow-[0_8px_22px_rgba(190,18,60,0.42)] ring-1 ring-white/18" : "gap-1 rounded-full border-[#7bd7d4]/30 bg-[#2a8d8b]/18 px-2.5 py-1 text-[10px] text-[#d7fffd]"}`}><CalendarDays size={expired ? 18 : 12} strokeWidth={expired ? 2.5 : 2} />{expired ? <><span>{item.expiresOn === today ? "MA LEJÁR" : "LEJÁRT"}</span><span className="h-5 w-px bg-white/35" /><span className="whitespace-nowrap text-[13px] font-semibold tracking-normal text-white">{formatDateOnly(item.expiresOn)}</span></> : item.status === "active" ? `Lejár: ${formatDateOnly(item.expiresOn)}` : item.status}</span></div><div className="space-y-2 p-3">{item.lines.map((line) => <div key={line.id} className="grid grid-cols-[58px_1fr_auto] items-center gap-3 rounded-2xl border border-white/10 bg-[#293548] p-3"><span className="flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-xl bg-white/95">{line.imageUrl ? <img src={line.imageUrl} alt="" className="h-full w-full object-contain" /> : <ShoppingBag className="text-slate-500" />}</span><div className="min-w-0"><p className="truncate text-sm">{line.title}</p><p className="mt-1 text-[11px] text-white/48">{[line.colorName,line.size,line.productCode].filter(Boolean).join(" • ")}</p></div><div className="text-right"><p className="text-lg text-[#d7fffd]">{line.quantity} db</p><p className="text-xs text-white/48">{formatMoney(line.unitPrice)}</p></div></div>)}</div><div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/5 px-4 py-3"><div><p className="text-[10px] text-white/42">{formatDateTime(item.createdAt)}</p><p className="mt-1 text-base text-[#d7fffd]">{item.totalQty} db • {formatMoney(item.fulfilledTotal ?? item.totalValue)}</p>{item.fulfilledDiscountTotal ? <p className="mt-1 text-xs text-amber-100">Átvételkori kedvezmény: −{formatMoney(item.fulfilledDiscountTotal)} • Eredeti: {formatMoney(item.totalValue)}</p> : null}</div>{!history && item.status === "active" ? <div className="flex gap-2"><button onClick={() => onRelease?.(item)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs"><Trash2 size={14} /> Vissza készletre</button><button onClick={() => onFulfill?.(item)} className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-xs ${expired ? "border-rose-200/55 bg-rose-600" : "border-[#9be9e5]/45 bg-[#2a8d8b]"}`}><CheckCircle2 size={14} /> Átvétel / eladás</button></div> : null}</div></article>;
  })}</div>;
}
