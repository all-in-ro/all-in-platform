import { useCallback, useEffect, useState } from "react";
import { useAifAuditSubpage } from "../lib/aif/securityAudit";
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  Boxes,
  Clock3,
  LogOut,
  PackageSearch,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import AllInMagazinClients from "./AllInMagazinClients";
import AllInShopVacations from "./AllInShopVacations";
import AllInShopOperations, { type AllInShopOperationMode } from "./AllInShopOperations";
import AllInShiftHandoverInbox from "./AllInShiftHandoverInbox";
import AllInSellerTransfers from "./AllInSellerTransfers";
import AllInShopReturns from "./AllInShopReturns";
import AllInReturnAuthorizationInbox from "./AllInReturnAuthorizationInbox";
import AllInShopReservations from "./AllInShopReservations";
import AllInShopIncoming from "./AllInShopIncoming";
import AllInShopDocuments from "./AllInShopDocuments";
import AllInShopDocumentsReturnSwitch from "./AllInShopDocumentsReturnSwitch";
import AllInShopifySourceDocuments, { type ShopifySourceSummary } from "./AllInShopifySourceDocuments";
import {
  apiAifShopReservations,
  type AifShopReservation,
} from "../lib/aif/api";


type Props = {
  apiBase?: string;
  actor?: string;
  role?: "admin" | "shop";
  shopId?: "csikszereda" | "kezdivasarhely";
  onLogout?: () => void | Promise<void>;
};

type ActionCard = {
  key: string;
  title: string;
  description: string;
  icon: typeof ShoppingCart;
  primary?: boolean;
};

type OpeningInventoryAccess = {
  active: boolean;
  editable: boolean;
  status: string | null;
};

const actions: ActionCard[] = [
  {
    key: "search",
    title: "Termék keresése",
    description: "Vonalkód, név, méret vagy termékkód alapján.",
    icon: Search,
    primary: true,
  },
  {
    key: "stock",
    title: "Üzleti készlet",
    description: "A kézdivásárhelyi üzlet elérhető készlete.",
    icon: Boxes,
    primary: true,
  },
  {
    key: "reserved",
    title: "Félretett termékek",
    description: "Klienshez kötött foglalások, lejáratok és átvételek.",
    icon: PackageSearch,
    primary: true,
  },
  {
    key: "transfers",
    title: "Beérkező áru",
    description: "Lezárt Avizok tételes átvétele és havi beérkezési előzmény.",
    icon: Truck,
    primary: true,
  },
  {
    key: "returns",
    title: "Visszáru",
    description: "Vevői visszáru, üzletközi árfeloldás és cserefolyamat.",
    icon: RotateCcw,
    primary: true,
  },
  {
    key: "receipts",
    title: "Bizonylatok",
    description: "Saját eladások, pénzátadások, műszakok, áruátvételek és kérelmek.",
    icon: Receipt,
    primary: true,
  },
  {
    key: "summary",
    title: "Napi összesítés",
    description: "Forgalom, darabszám és műszakzárás.",
    icon: BarChart3,
    primary: true,
  },
  {
    key: "vacations",
    title: "Szabadságok",
    description: "Saját kérelmek, döntések és elfogadott távollétek.",
    icon: CalendarDays,
    primary: true,
  },
];

function formatDateTime(value: Date) {
  return value.toLocaleString("hu-HU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type ReservationDeadlineAlert = {
  count: number;
  date: string | null;
  label: "LEJÁRT" | "MA LEJÁR" | null;
};

const EMPTY_RESERVATION_DEADLINE_ALERT: ReservationDeadlineAlert = {
  count: 0,
  date: null,
  label: null,
};

function localIsoDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function normalizeDateOnly(value?: string | null) {
  const iso = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

function formatIsoDate(value?: string | null) {
  const iso = normalizeDateOnly(value);
  if (!iso) return "";
  return new Intl.DateTimeFormat("hu-HU", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(`${iso}T12:00:00Z`));
}

function summarizeReservationDeadlines(items: AifShopReservation[]): ReservationDeadlineAlert {
  const today = localIsoDate();
  const urgentDates = (items || [])
    .map((item) => normalizeDateOnly(item.expiresOn))
    .filter((date): date is string => Boolean(date && date <= today))
    .sort();

  if (!urgentDates.length) return EMPTY_RESERVATION_DEADLINE_ALERT;

  return {
    count: urgentDates.length,
    date: urgentDates[0],
    label: urgentDates.some((date) => date < today) ? "LEJÁRT" : "MA LEJÁR",
  };
}

const VOUCHER_ICON_URL = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/voucher.svg";
const SHOPIFY_ICON_URL = "https://pub-7c1132f9a7f148848302a0e037b8080d.r2.dev/smoke/spfyicon.png";
const SHOPIFY_SOURCE_LOCATION = "magazin_targu_secuiesc";
const SHOPIFY_SOURCE_LOCATION_NAME = "Magazin - Târgu Secuiesc";
const EMPTY_SHOPIFY_SOURCE_SUMMARY: ShopifySourceSummary = { total: 0, pending: 0, fulfilled: 0, cancelled: 0 };

const SHOP_ADMIN_UNLOCK_KEY = "allin:shop-administration-unlock:kezdivasarhely";

function shopAdministrationUnlockExpiresAt() {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(SHOP_ADMIN_UNLOCK_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const expiresAt = Number(parsed?.expiresAt || 0);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      window.sessionStorage.removeItem(SHOP_ADMIN_UNLOCK_KEY);
      return 0;
    }
    return expiresAt;
  } catch {
    return 0;
  }
}

function clearShopAdministrationUnlock() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SHOP_ADMIN_UNLOCK_KEY);
  } catch {
    // A navigáció ettől még működjön.
  }
}

export default function AllInMagazinTargu({
  apiBase = "/api",
  actor = "Üzleti felhasználó",
  role = "shop",
  onLogout,
}: Props) {
  const [now, setNow] = useState(() => new Date());
  const [notice, setNotice] = useState("");
  const [clientsOpen, setClientsOpen] = useState(false);
  const [clientsInitialMode, setClientsInitialMode] = useState<"search" | "new">("search");
  const [vacationsOpen, setVacationsOpen] = useState(false);
  const [returnsOpen, setReturnsOpen] = useState(false);
  const [reservationsOpen, setReservationsOpen] = useState(false);
  const [reservationDeadlineAlert, setReservationDeadlineAlert] = useState<ReservationDeadlineAlert>(
    EMPTY_RESERVATION_DEADLINE_ALERT,
  );
  const [incomingOpen, setIncomingOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [shopifySourceOpen, setShopifySourceOpen] = useState(false);
  const [shopifySourceSummary, setShopifySourceSummary] = useState<ShopifySourceSummary>(EMPTY_SHOPIFY_SOURCE_SUMMARY);
  const [shopifySourceError, setShopifySourceError] = useState("");
  const [shopOperationMode, setShopOperationMode] = useState<AllInShopOperationMode | null>(null);
  const [shopOperationRevision, setShopOperationRevision] = useState(0);
  const [openingInventoryAccess, setOpeningInventoryAccess] = useState<OpeningInventoryAccess>({
    active: false,
    editable: false,
    status: null,
  });
  const [administrationExpiresAt] = useState(() => role === "admin" ? Number.POSITIVE_INFINITY : shopAdministrationUnlockExpiresAt());
  const administrationUnlocked = role === "admin" || administrationExpiresAt > Date.now();
  const auditModule = shopifySourceOpen ? "shopify" : returnsOpen ? "returns" : documentsOpen ? "receipts"
    : incomingOpen ? "transfers" : reservationsOpen ? "reserved" : vacationsOpen ? "vacations"
    : clientsOpen ? (clientsInitialMode === "new" ? "clientnew" : "clients") : shopOperationMode;
  useAifAuditSubpage("magazintargu", auditModule ? "magazintargu_" + auditModule : null, administrationUnlocked);

  const refreshOpeningInventoryAccess = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/aif/opening-inventory/active?location=${encodeURIComponent("magazin_targu_secuiesc")}`,
        {
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json().catch(() => null);
      const active = body?.active === true;
      const editable = active && body?.session?.editable === true;
      setOpeningInventoryAccess({
        active,
        editable,
        status: body?.session?.status ? String(body.session.status) : null,
      });
    } catch {
      // Ha az ellenőrzés hibázik, biztonságból maradjon inaktív a gomb.
      setOpeningInventoryAccess({ active: false, editable: false, status: null });
    }
  }, []);

  const refreshReservationDeadlineAlert = useCallback(async () => {
    try {
      const response = await apiAifShopReservations({
        location: "magazin_targu_secuiesc",
        mode: "active",
      });
      setReservationDeadlineAlert(summarizeReservationDeadlines(response.items || []));
    } catch {
      // Ne váljon hamisan zölddé egy valódi figyelmeztetés csak azért, mert egy lekérés átmenetileg hibázott.
    }
  }, []);

  // Az Aviz a helyszin keszletfelelossegehez tartozik, nem az aktualis dolgozohoz.
  // Ez csak OLVASAS; a Shopify mozgasat, foglalasat vagy az AWB-t nem modositja.
  const refreshShopifySourceDocuments = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/aif/shopify/warehouse/shop/source/documents?location=${encodeURIComponent(SHOPIFY_SOURCE_LOCATION)}`,
        { credentials: "include", cache: "no-store", headers: { Accept: "application/json" } },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.ok === false) {
        throw new Error(String(body?.error || `HTTP ${response.status}`));
      }
      if (!Array.isArray(body?.items) || !body?.summary) {
        throw new Error("A szerver hiányos Shopify-bizonylat választ küldött.");
      }
      // A szerver a munkamenethez rendelt helyszín alapján szűr.
      // Az eltérő helyszínen kapott válasz nem jelenhet meg másik eladónál.
      if (String(body.location?.code || "") !== SHOPIFY_SOURCE_LOCATION) {
        throw new Error("A Shopify Aviz-válasz másik helyszínhez tartozik.");
      }
      const values = body.summary;
      setShopifySourceSummary({
        total: Number(values.total || 0),
        pending: Number(values.pending || 0),
        fulfilled: Number(values.fulfilled || 0),
        cancelled: Number(values.cancelled || 0),
      });
      setShopifySourceError("");
    } catch (error) {
      // Hibakor nem nullazzuk az utoljara ismert folyamatos felelossegi jelzest.
      setShopifySourceError(error instanceof Error ? error.message : "Shopify-bizonylat ellenőrzési hiba.");
    }
  }, []);

  useEffect(() => {
    if (!administrationUnlocked) return;
    void refreshShopifySourceDocuments();
    const timer = window.setInterval(() => { void refreshShopifySourceDocuments(); }, 30000);
    const onFocus = () => { void refreshShopifySourceDocuments(); };
    const onStockChanged = () => { void refreshShopifySourceDocuments(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("aif:stock-moves-changed", onStockChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("aif:stock-moves-changed", onStockChanged);
    };
  }, [administrationUnlocked, refreshShopifySourceDocuments]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!administrationUnlocked) return;

    void refreshOpeningInventoryAccess();
    const timer = window.setInterval(() => {
      void refreshOpeningInventoryAccess();
    }, 10000);
    const refreshOnFocus = () => void refreshOpeningInventoryAccess();
    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [administrationUnlocked, refreshOpeningInventoryAccess]);

  useEffect(() => {
    if (!administrationUnlocked) return;

    void refreshReservationDeadlineAlert();
    const timer = window.setInterval(() => {
      void refreshReservationDeadlineAlert();
    }, 30000);
    const refreshOnFocus = () => void refreshReservationDeadlineAlert();
    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [administrationUnlocked, refreshReservationDeadlineAlert]);


  useEffect(() => {
    if (role !== "shop") return;
    if (!administrationUnlocked) {
      window.location.hash = "magazintargusale";
      return;
    }

    const remaining = Math.max(0, administrationExpiresAt - Date.now());
    const timer = window.setTimeout(() => {
      clearShopAdministrationUnlock();
      window.location.hash = "magazintargusale";
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [administrationExpiresAt, administrationUnlocked, role]);

  const inventoryButtonTitle = openingInventoryAccess.editable
    ? "Aktív leltár van. Megnyitható a bolti csippogtatás."
    : openingInventoryAccess.active
      ? "A leltár beolvasását a Főnök már lezárta."
      : "A Leltározás akkor aktiválódik, amikor a Főnök elindítja az üzlet leltárát.";

  function openOpeningInventory() {
    if (!openingInventoryAccess.editable) return;
    try {
      window.sessionStorage.setItem("allin:opening-inventory:location", "magazin_targu_secuiesc");
    } catch {}
    window.location.hash = "openinginventoryshop";
  }

  function openClients(mode: "search" | "new") {
    setClientsInitialMode(mode);
    setClientsOpen(true);
    setNotice("");
  }

  function openVouchers() {
    try { window.sessionStorage.setItem("allin:vouchers:return", window.location.hash); } catch {}
    window.location.hash = "vouchers";
  }

  function returnToSale() {
    clearShopAdministrationUnlock();
    window.location.hash = "magazintargusale";
  }

  function closeReservations() {
    setReservationsOpen(false);
    void refreshReservationDeadlineAlert();
  }

  function openModule(action: ActionCard) {
    if (action.key === "sale") {
      window.location.hash = "magazintargusale";
      return;
    }
    if (action.key === "vacations") {
      setNotice("");
      setVacationsOpen(true);
      return;
    }
    if (action.key === "returns") {
      setNotice("");
      setReturnsOpen(true);
      return;
    }
    if (action.key === "reserved") {
      setNotice("");
      void refreshReservationDeadlineAlert();
      setReservationsOpen(true);
      return;
    }
    if (action.key === "transfers") {
      setNotice("");
      setIncomingOpen(true);
      return;
    }
    if (action.key === "receipts") {
      setNotice("");
      // A folyamatban levő Shopify-kivezetést a készletért felelős eladó
      // azonnal lássa, ne csak a saját pénztári bizonylatait.
      if (shopifySourceSummary.pending > 0 || shopifySourceError) {
        setDocumentsOpen(false);
        setShopifySourceOpen(true);
      } else {
        setShopifySourceOpen(false);
        setDocumentsOpen(true);
      }
      return;
    }
    if (action.key === "search" || action.key === "stock" || action.key === "summary") {
      setNotice("");
      setShopOperationMode(action.key);
      return;
    }
    setNotice(`${action.title}: a modul a következő fejlesztési lépésben kerül bekötésre.`);
  }

  if (role === "shop" && !administrationUnlocked) {
    return (
      <main className="grid min-h-screen place-items-center bg-gradient-to-br from-[#626d7d] via-[#596373] to-[#505a69] px-4 text-white">
        <div className="rounded-2xl border border-white/16 bg-[#303a4c] px-5 py-4 text-sm text-white/72 shadow-2xl">
          Értékesítési felület megnyitása…
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#626d7d] via-[#596373] to-[#505a69] p-3 text-white sm:p-4 lg:p-6">
      <div className="mx-auto max-w-[1480px] space-y-4">
        <header className="rounded-[24px] border border-white/18 bg-[#303a4c] px-4 py-4 shadow-[0_18px_48px_rgba(15,23,42,0.28)] sm:px-5">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center">
            <div className="flex min-w-0 items-center gap-4">
              <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#7bd7d4]/40 bg-[#2a8d8b]/22 text-[#cffffd]">
                <Store size={28} strokeWidth={1.8} />
              </span>
              <div className="min-w-[240px] border-l-4 border-[#2a8d8b] pl-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#cffffd]/65">AllInFashion • értékesítés</p>
                <h1 className="mt-1 text-2xl tracking-tight sm:text-3xl">ÜZLET – Kézdivásárhely</h1>
                <p className="mt-1 text-sm text-white/55">Magazin - Târgu Secuiesc</p>
              </div>
            </div>

            <div className="flex min-w-0 flex-col items-center justify-center text-center">
              <div className="flex items-center gap-2 text-xs text-white/48">
                <Clock3 size={14} />
                <span>{formatDateTime(now)}</span>
              </div>
              <div className="mt-1.5 flex max-w-[320px] items-center justify-center gap-2 text-sm text-white">
                <UserRound size={15} className="shrink-0 text-[#8ee6e2]" />
                <span className="truncate">{actor}</span>
                {role === "admin" ? <span className="text-white/42">• admin előnézet</span> : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={openOpeningInventory}
                disabled={!openingInventoryAccess.editable}
                title={inventoryButtonTitle}
                className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-normal transition ${
                  openingInventoryAccess.editable
                    ? "border-[#9be9e5]/48 bg-[#2a8d8b] text-white shadow-[0_10px_22px_rgba(42,141,139,0.18)] hover:bg-[#319c99] active:scale-[0.98]"
                    : "cursor-not-allowed border-white/10 bg-white/[0.035] text-white/28"
                }`}
              >
                <ClipboardCheck size={18} />
                Leltározás
              </button>
              <button
                type="button"
                onClick={openVouchers}
                title="Ajándékutalványok"
                aria-label="Ajándékutalványok"
                className="inline-flex h-12 max-w-[260px] shrink-0 items-center justify-start overflow-hidden rounded-2xl border border-white/18 bg-black p-0 transition hover:brightness-110 active:scale-[0.98]"
              >
                <img
                  src={VOUCHER_ICON_URL}
                  alt=""
                  draggable={false}
                  className="block h-full w-auto max-w-[258px] object-contain object-left"
                />
              </button>
              <button
                type="button"
                onClick={returnToSale}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/18 bg-[#354153] px-4 text-sm font-normal text-white transition hover:bg-[#3e4d63] active:scale-[0.98]"
              >
                <ShoppingCart size={18} />
                Eladáshoz
              </button>
              <button
                type="button"
                onClick={() => void onLogout?.()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#9be9e5]/48 bg-[#2a8d8b] px-4 text-sm font-normal text-white shadow-[0_10px_22px_rgba(42,141,139,0.20)] transition hover:bg-[#319c99] active:scale-[0.98]"
              >
                <LogOut size={18} />
                Kilépés
              </button>
            </div>
          </div>
        </header>

        <section className="grid gap-3 md:grid-cols-[1fr_auto]">
          <div className="rounded-2xl border border-[#7bd7d4]/28 bg-[#244750] px-4 py-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 shrink-0 text-[#9ff3ef]" size={20} />
              <div>
                <p className="text-sm text-white">Kézdivásárhelyi értékesítési felület</p>
                <p className="mt-1 text-xs leading-relaxed text-white/58">
                  Ez a védett kezelőfelület csak ismételt kódellenőrzés után nyílik meg. Az eladó alapból közvetlenül az Új eladás oldalon dolgozik.
                </p>
              </div>
            </div>
          </div>
          <div className="flex min-w-[210px] items-center justify-between gap-3 rounded-2xl border border-white/14 bg-[#354153] px-4 py-3">
            <div>
              <p className="text-[9px] uppercase tracking-[0.14em] text-white/42">Munkamenet</p>
              <p className="mt-1 text-sm text-white">{role === "admin" ? "Admin előnézet" : "Védett adminisztráció"}</p>
            </div>
            <span className="h-3 w-3 rounded-full bg-[#37c7c2] shadow-[0_0_14px_rgba(55,199,194,0.85)]" />
          </div>
        </section>

        {notice ? (
          <div className="rounded-2xl border border-amber-200/28 bg-amber-500/12 px-4 py-3 text-sm text-amber-50">
            {notice}
          </div>
        ) : null}

        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-white/45">Gyors műveletek</p>
              <h2 className="mt-1 text-xl">Értékesítési központ</h2>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button"
                onClick={() => { setDocumentsOpen(false); setShopifySourceOpen(true); }}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition hover:brightness-110 ${shopifySourceSummary.pending > 0 ? "border-[#b4df77]/60 bg-[#96BF48]/25 text-[#ebffdd]" : "border-white/14 bg-white/[0.06] text-white/60"}`}
                title={shopifySourceError ? `Shopify lekérdezési hiba: ${shopifySourceError}` : "Shopify kimenő Avizok és előzmények"}
              >
                <img src={SHOPIFY_ICON_URL} alt="" className="h-4 w-4 object-contain" />
                Shopify bizonylatok
                <span className="rounded-full bg-black/15 px-1.5 text-[10px] tabular-nums">{shopifySourceSummary.total}</span>
                {shopifySourceError ? <AlertTriangle size={13} className="text-amber-200" /> : null}
              </button>
              <span className="rounded-full border border-white/14 bg-white/[0.06] px-3 py-1 text-[11px] text-white/55">Érintőképernyőre optimalizált</span>
            </div>
          </div>

          <div className="mb-3">
            <AllInSellerTransfers locationCode="magazin_targu_secuiesc" actor={actor} role={role} onChanged={() => setShopOperationRevision(value => value + 1)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {actions.map((action) => {
              const Icon = action.icon;
              const reservationIsDanger =
                action.key === "reserved" && reservationDeadlineAlert.count > 0;
              const shopifyReceiptAlert = action.key === "receipts" && shopifySourceSummary.pending > 0;
              const shopifyReceiptError = action.key === "receipts" && Boolean(shopifySourceError);
              const alertBadgeText = shopifyReceiptAlert
                ? `${shopifySourceSummary.pending} SHOPIFY`
                : shopifyReceiptError
                  ? "ELLENŐRZÉSI HIBA"
                  : reservationIsDanger
                    ? reservationDeadlineAlert.count > 1
                      ? `${reservationDeadlineAlert.count} SÜRGŐS`
                      : reservationDeadlineAlert.label
                    : action.primary ? "Aktív modul" : "Következő lépés";

              return (
                <button
                  key={action.key}
                  type="button"
                  onClick={() => openModule(action)}
                  className={`group min-h-[154px] touch-manipulation rounded-[22px] border p-4 text-left shadow-[0_12px_28px_rgba(15,23,42,0.16)] transition active:scale-[0.985] ${
                    shopifyReceiptAlert
                      ? "border-[#c7f58e]/75 bg-gradient-to-br from-[#96BF48] via-[#78aa38] to-[#527b20] shadow-[0_16px_32px_rgba(65,105,25,0.35)] ring-1 ring-[#d8ffac]/25 hover:brightness-110"
                    : reservationIsDanger
                      ? "border-[#ffbac2]/85 bg-gradient-to-br from-[#e0182f] via-[#c30d1c] to-[#8f0714] shadow-[0_18px_38px_rgba(134,7,20,0.42)] ring-2 ring-[#ffccd2]/28 hover:brightness-110"
                      : action.primary
                        ? "border-[#9be9e5]/45 bg-gradient-to-br from-[#2a8d8b] to-[#207572] hover:brightness-110"
                        : "border-white/16 bg-[#3d485a] hover:border-[#7bd7d4]/38 hover:bg-[#465366]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border ${
                      shopifyReceiptAlert
                        ? "border-white/38 bg-black/15 text-white shadow-[0_8px_18px_rgba(45,75,20,.30)]"
                      : reservationIsDanger
                        ? "border-white/38 bg-black/15 text-white shadow-[0_8px_20px_rgba(82,0,12,0.30)]"
                        : action.primary
                          ? "border-white/25 bg-white/14 text-white"
                          : "border-[#7bd7d4]/28 bg-[#2a8d8b]/16 text-[#bdf8f5]"
                    }`}>
                      {shopifyReceiptAlert ? <img src={SHOPIFY_ICON_URL} alt="Shopify" className="h-9 w-9 object-contain" /> : <Icon size={24} strokeWidth={reservationIsDanger ? 2.2 : 1.8} />}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.1em] ${
                      shopifyReceiptAlert
                        ? "border-white/40 bg-black/15 text-white shadow-[0_6px_16px_rgba(65,105,25,.24)]"
                      : reservationIsDanger
                        ? "border-white/48 bg-white/18 font-semibold text-white shadow-[0_6px_16px_rgba(80,0,12,0.25)]"
                        : "border-white/14 bg-black/10 text-white/55"
                    }`}>
                      {shopifyReceiptAlert ? <img src={SHOPIFY_ICON_URL} alt="" className="h-4 w-4 object-contain" /> : reservationIsDanger || shopifyReceiptError ? <AlertTriangle size={12} strokeWidth={2.4} /> : null}
                      {alertBadgeText}
                    </span>
                  </div>
                  <h3 className={`mt-4 text-lg text-white ${reservationIsDanger ? "font-semibold" : ""}`}>
                    {action.title}
                  </h3>
                  <p className={`mt-1.5 text-sm leading-snug ${reservationIsDanger || shopifyReceiptAlert ? "text-white/90" : "text-white/58"}`}>
                    {shopifyReceiptAlert ? "Az üzlet készletéből Shopify-rendelésre átadott termékek Avizai." : action.description}
                  </p>
                  {shopifyReceiptAlert ? (
                    <span className="mt-3 inline-flex max-w-full items-center gap-2 rounded-xl border border-white/40 bg-black/15 px-3 py-2 text-[12px] text-white">
                       <img src={SHOPIFY_ICON_URL} alt="" className="h-4 w-4 shrink-0 object-contain" />
                       {shopifySourceSummary.pending} Aviz • feladásra vár
                     </span>
                  ) : shopifyReceiptError ? (
                    <span className="mt-3 flex items-center gap-1.5 text-[11px] text-amber-100" title={shopifySourceError}>
                       <AlertTriangle size={14} /> Shopify Aviz lekérdezési hiba
                     </span>
                  ) : null}
                  {reservationIsDanger && reservationDeadlineAlert.date ? (
                    <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-white/40 bg-black/20 px-3 py-2 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(74,0,10,0.24)]">
                      <Clock3 size={17} strokeWidth={2.3} />
                      <span>{reservationDeadlineAlert.label}</span>
                      <span className="text-white/65">•</span>
                      <span>{formatIsoDate(reservationDeadlineAlert.date)}</span>
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-[22px] border border-white/18 bg-[#3b4759] p-3 shadow-[0_12px_28px_rgba(15,23,42,0.14)]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => openClients("search")}
              className="flex min-h-14 min-w-0 flex-1 touch-manipulation items-center gap-3 rounded-2xl px-2 text-left text-white transition hover:bg-white/[0.05] active:scale-[0.995]"
            >
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#7bd7d4]/30 bg-[#2a8d8b]/18 text-[#d7fffd]">
                <Users size={21} />
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] uppercase tracking-[0.14em] text-white/42">Vevői nyilvántartás</span>
                <span className="mt-1 block text-lg text-white">Kliensek</span>
              </span>
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => openClients("search")}
                className="inline-flex min-h-11 touch-manipulation items-center gap-2 rounded-xl border border-white/18 bg-[#354153] px-4 text-sm text-white transition hover:bg-[#465366] active:scale-[0.98]"
              >
                <Search size={17} /> Lista
              </button>
              <button
                type="button"
                onClick={() => openClients("new")}
                className="inline-flex min-h-11 touch-manipulation items-center gap-2 rounded-xl border border-[#9be9e5]/45 bg-[#2a8d8b] px-4 text-sm text-white transition hover:bg-[#319c99] active:scale-[0.98]"
              >
                <UserPlus size={17} /> Új kliens
              </button>
            </div>
          </div>
        </section>

      </div>

      <AllInMagazinClients
        open={clientsOpen}
        initialMode={clientsInitialMode}
        role={role}
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
        onClose={() => setClientsOpen(false)}
      />
      <AllInShopVacations
        open={vacationsOpen}
        actor={actor}
        locationName="Magazin - Târgu Secuiesc"
        apiBase={apiBase}
        onClose={() => setVacationsOpen(false)}
      />
      <AllInShopOperations
        key={shopOperationRevision}
        open={shopOperationMode !== null}
        mode={shopOperationMode || "search"}
        actor={actor}
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
        onClose={() => setShopOperationMode(null)}
      />
      <AllInShopReservations
        open={reservationsOpen}
        actor={actor}
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
        onClose={closeReservations}
      />
      <AllInShopIncoming
        open={incomingOpen}
        actor={actor}
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
        onClose={() => setIncomingOpen(false)}
      />
      <AllInShopifySourceDocuments
        open={shopifySourceOpen}
        locationCode={SHOPIFY_SOURCE_LOCATION}
        locationName={SHOPIFY_SOURCE_LOCATION_NAME}
        onClose={() => { setShopifySourceOpen(false); void refreshShopifySourceDocuments(); }}
        onOpenRegularDocuments={() => { setShopifySourceOpen(false); setDocumentsOpen(true); }}
      />
      <AllInShopDocuments
        open={documentsOpen}
        actor={actor}
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
        onClose={() => setDocumentsOpen(false)}
      />
      <AllInShopDocumentsReturnSwitch
        open={documentsOpen}
        count={shopifySourceSummary.total}
        pending={shopifySourceSummary.pending}
        onOpenShopify={() => {
          setDocumentsOpen(false);
          setShopifySourceOpen(true);
          void refreshShopifySourceDocuments();
        }}
      />
      <AllInShopReturns
        open={returnsOpen}
        onOpenShopify={() => { setReturnsOpen(false); setDocumentsOpen(false); setShopifySourceOpen(true); }}
        actor={actor}
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
        onClose={() => setReturnsOpen(false)}
      />
      <AllInReturnAuthorizationInbox
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
      />
      <AllInShiftHandoverInbox
        actor={actor}
        locationCode="magazin_targu_secuiesc"
        locationName="Magazin - Târgu Secuiesc"
      />
    </main>
  );
}
