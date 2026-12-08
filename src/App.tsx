import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogOut, UserRound, X } from "lucide-react";
import Login from "./pages/Login";
import AllInHome from "./pages/AllInHome";
import AllInVoucherLaunchButtons from "./components/AllInVoucherLaunchButtons";
import { useAifSecurityAuditConfig, AifSecurityPageObserver } from "./lib/aif/securityAudit";

const AllInVouchers = lazy(() => import("./pages/AllInVouchers"));
const AllInIncoming = lazy(() => import("./pages/AllInIncoming"));
const AllInOrderHistory = lazy(() => import("./pages/AllInOrderHistory"));
const AllInShopifyOrders = lazy(() => import("./pages/AllInShopifyOrders"));
const AllInWarehouse = lazy(() => import("./pages/AllInWarehouse"));
const AllInWarehouseMobile = lazy(() => import("./pages/AllInWarehouseMobile"));

const AllInMagazinCiuc = lazy(() => import("./pages/AllInMagazinCiuc"));
const AllInMagazinTargu = lazy(() => import("./pages/AllInMagazinTargu"));
const AllInMagazinCiucSale = lazy(() => import("./pages/AllInMagazinCiucSale"));
const AllInMagazinTarguSale = lazy(() => import("./pages/AllInMagazinTarguSale"));
const AllInMagazinSale = lazy(() => import("./pages/AllInMagazinSale"));
const AllInMagazinDynamic = lazy(() => import("./pages/AllInMagazinDynamic"));
const AllInAdminMagazinCiuc = lazy(() => import("./pages/AllInAdminMagazinCiuc"));
const AllInAdminMagazinTargu = lazy(() => import("./pages/AllInAdminMagazinTargu"));
const AllInAdminMagazinDashboardMobile = lazy(() => import("./pages/AllInAdminMagazinDashboardMobile"));
const AllInSalesCommandCenter = lazy(() => import("./pages/AllInSalesCommandCenter"));
const AllInSalesCommandCenterMobile = lazy(() => import("./pages/AllInSalesCommandCenterMobile"));
const AllInAdminClients = lazy(() => import("./pages/AllInAdminClients"));
const AllInAdminClientsMobile = lazy(() => import("./pages/AllInAdminClientsMobile"));

const AllInReserved = lazy(() => import("./pages/AllInReserved"));
const AllInStockMoves = lazy(() => import("./pages/AllInStockMoves"));
const AllInInventory = lazy(() => import("./pages/AllInInventory"));
const AllInInventoryMobile = lazy(() => import("./pages/AllInInventoryMobile"));
const AllInOpeningInventoryAdmin = lazy(() => import("./pages/AllInOpeningInventoryAdmin"));
const AllInOpeningInventoryShop = lazy(() => import("./pages/AllInOpeningInventoryShop"));
const AllInSuppliers = lazy(() => import("./pages/AllInSuppliers"));
const AllInReceptions = lazy(() => import("./pages/AllInReceptions"));
const AllInBarcodes = lazy(() => import("./pages/AllInBarcodes"));

const AllInProductMoves = lazy(() => import("./pages/AllInProductMoves"));
const AllInVacations = lazy(() => import("./pages/AllInVacations"));
const AllInUsers = lazy(() => import("./pages/AllInUsers"));
const AllInSecurityAudit = lazy(() => import("./pages/AllInSecurityAudit"));
const AllInCars = lazy(() => import("./pages/AllInCars"));
const AllInCarExpenses = lazy(() => import("./pages/AllInCarExpenses"));

type ShopId = string;
type ScreenName =
  | "login"
  | "home"
  | "vouchers"
  | "magazinciuc"
  | "magazintargu"
  | "magazinciucsale"
  | "magazintargusale"
  | "shopsale"
  | "shopadmin"
  | "adminmagazinciuc"
  | "adminmagazintargu"
  | "salescenter"
  | "adminclients"
  | "incoming"
  | "orders"
  | "shopifyorders"
  | "warehouse"
  | "reserved"
  | "stockmoves"
  | "inventory"
  | "openinginventoryadmin"
  | "openinginventoryshop"
  | "suppliers"
  | "receptions"
  | "barcodes"
  | "productmoves"
  | "vacations"
  | "users"
  | "securityaudit"
  | "cars"
  | "carexpenses";

type Screen = { name: ScreenName };

type Session =
  | { role: "admin"; actor: string; sessionScope?: string }
  | {
      role: "shop";
      shopId: ShopId;
      shopName?: string;
      locationCode?: string;
      locationName?: string;
      actor: string;
      sessionScope?: string;
    };

const SHOP_INACTIVITY_LOGOUT_MS = 10 * 60 * 1000;
const INACTIVITY_CHECK_MS = 5 * 1000;
const SESSION_ACTIVITY_HEARTBEAT_MS = 30 * 1000;
const SESSION_ACTIVITY_RETRY_MS = 5 * 1000;
const LAST_LOGIN_MODE_KEY = "allin:last-login-mode";
const LAST_ACTIVITY_AT_KEY = "allin:last-activity-at:v2:";
const LAST_ROUTE_KEY = "allin:last-route:v2";
const CURRENT_SCOPE_KEY = "allin:current-session-scope:v2";
const SESSION_SCOPE_HEADER = "X-AllIn-Session-Scope";
const SESSION_REQUIRED_HEADER = "X-AllIn-Auth";
const SESSION_REQUIRED_VALUE = "session-required";

// Az auth-me ellenőrzést sem a szerver, sem a böngésző nem várhatja örökké.
// Hálózati/DB hiba NEM egyenlő kijelentkezéssel.
const AUTH_RESTORE_TIMEOUT_MS = 8_000;
const AUTH_RECHECK_TIMEOUT_MS = 6_000;
const AUTH_ACTIVITY_TIMEOUT_MS = 7_000;

type AuthCheckResult =
  | { status: "valid"; session: Session }
  | { status: "signed_out" }
  | { status: "unavailable"; message: string };

async function checkExistingSession(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs: number,
  cancelSignal?: AbortSignal,
): Promise<AuthCheckResult> {
  const controller = new AbortController();
  let timedOut = false;
  const abortForCancel = () => controller.abort();
  if (cancelSignal?.aborted) controller.abort();
  else cancelSignal?.addEventListener("abort", abortForCancel, { once: true });
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchImpl(url, {
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        status: "unavailable",
        message: `A szerver nem tudta ellenőrizni a munkamenetet (HTTP ${response.status}).`,
      };
    }
    const data = await response.json();
    if (!data || typeof data !== "object" || !("session" in data)) {
      return { status: "unavailable", message: "A szerver hibás munkamenet-választ küldött." };
    }
    if (data.session === null) return { status: "signed_out" };
    const candidate = data.session as Partial<Session> | undefined;
    if (
      candidate &&
      (candidate.role === "admin" ||
        (candidate.role === "shop" && typeof candidate.shopId === "string" && candidate.shopId.length > 0))
    ) return { status: "valid", session: candidate as Session };
    return { status: "unavailable", message: "A szerver hiányos munkamenet-adatot küldött." };
  } catch {
    return {
      status: "unavailable",
      message: timedOut
        ? `A munkamenet-ellenőrzés ${Math.round(timeoutMs / 1000)} másodpercen belül nem válaszolt.`
        : "A munkamenet-ellenőrzés hálózati vagy szerverhiba miatt nem sikerült.",
    };
  } finally {
    window.clearTimeout(timer);
    cancelSignal?.removeEventListener("abort", abortForCancel);
  }
}


function ScreenLoader() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#4b5362] px-4 text-white">
      <div className="rounded-2xl border border-white/14 bg-[#303a4c] px-5 py-4 text-sm text-white/70 shadow-2xl">
        Oldal betöltése…
      </div>
    </div>
  );
}

function sessionScope(session: Session): string {
  return typeof session.sessionScope === "string" && /^[a-f0-9]{64}$/i.test(session.sessionScope)
    ? session.sessionScope : "";
}

function sessionIdentity(session: Session): string {
  return sessionScope(session) || `legacy:${session.role}:${session.role === "shop" ? session.shopId : ""}:${session.actor}`;
}

function sameSession(a: Session, b: Session): boolean {
  const x = sessionScope(a), y = sessionScope(b);
  if (x && y) return x === y;
  return a.role === b.role && a.actor === b.actor &&
    (a.role !== "shop" || (b.role === "shop" && a.shopId === b.shopId));
}

function scopedHeaders(session: Session): Record<string, string> {
  const scope = sessionScope(session);
  return scope ? { [SESSION_SCOPE_HEADER]: scope } : {};
}

function publishSessionScope(session: Session) {
  try {
    const scope = sessionScope(session);
    if (scope) window.localStorage.setItem(CURRENT_SCOPE_KEY, scope);
  } catch { /* Storage may be disabled. The server still checks the cookie. */ }
}

function activityStorageKey(session: Session) {
  return LAST_ACTIVITY_AT_KEY + encodeURIComponent(sessionIdentity(session));
}

function readSharedLastActivityAt(session: Session) {
  try {
    const now = Date.now();
    const value = Number(window.localStorage.getItem(activityStorageKey(session)) || 0);
    return Number.isFinite(value) && value > 0 && value <= now + 30_000 ? Math.min(value, now) : 0;
  } catch { return 0; }
}

function writeSharedLastActivityAt(session: Session, value = Date.now()) {
  try {
    const next = Math.max(value, readSharedLastActivityAt(session));
    window.localStorage.setItem(activityStorageKey(session), String(next));
  } catch { /* In-memory tracking remains available. */ }
}

function effectiveActivityAt(session: Session, local: number) {
  return Math.max(local, readSharedLastActivityAt(session));
}

function isIdleAt(now: number, lastActivityAt: number) {
  return now - lastActivityAt >= SHOP_INACTIVITY_LOGOUT_MS;
}

function rememberLoginMode(session: Session | null) {
  if (typeof window === "undefined" || !session) return;
  try {
    const mode = session.role === "admin"
      ? "admin"
      : `shop:${session.shopId}`;
    window.localStorage.setItem(LAST_LOGIN_MODE_KEY, mode);
  } catch {
    // A belépés ettől még működjön, ha a böngésző tiltja a localStorage-ot.
  }
}

function normalizeHash(raw: string): string {
  const h = (raw || "").trim();
  const noHash = h.startsWith("#") ? h.slice(1) : h;
  const pathOnly = noHash.split("?")[0];
  const noLeading = pathOnly.replace(/^\/+/, "");
  return noLeading.toLowerCase();
}

function hashToScreen(rawHash: string): Screen {
  const key = normalizeHash(rawHash);

  if (key === "home") return { name: "home" };
  if (key === "vouchers" || key === "ajandekutalvanyok") return { name: "vouchers" };
  if (
    key === "magazinciuc" ||
    key === "allinmagazinciuc" ||
    key === "allin-magazin-ciuc" ||
    key === "shop-ciuc" ||
    key === "csikszereda"
  ) return { name: "magazinciuc" };
  if (
    key === "magazintargu" ||
    key === "allinmagazintargu" ||
    key === "allin-magazin-targu" ||
    key === "shop-targu" ||
    key === "kezdivasarhely"
  ) return { name: "magazintargu" };
  if (
    key === "magazinciucsale" ||
    key === "allinmagazinciucsale" ||
    key === "allin-magazin-ciuc-sale" ||
    key === "shop-ciuc-sale"
  ) return { name: "magazinciucsale" };
  if (
    key === "magazintargusale" ||
    key === "allinmagazintargusale" ||
    key === "allin-magazin-targu-sale" ||
    key === "shop-targu-sale"
  ) return { name: "magazintargusale" };
  if (
    key === "shopsale" ||
    key === "allinshopsale" ||
    key === "allin-shop-sale" ||
    key === "dynamic-shop-sale"
  ) return { name: "shopsale" };
  if (
    key === "shopadmin" ||
    key === "allinshopadmin" ||
    key === "allin-shop-admin" ||
    key === "dynamic-shop-admin"
  ) return { name: "shopadmin" };
  if (
    key === "adminmagazinciuc" ||
    key === "allinadminmagazinciuc" ||
    key === "allin-admin-magazin-ciuc" ||
    key === "admin-shop-ciuc"
  ) return { name: "adminmagazinciuc" };
  if (
    key === "adminmagazintargu" ||
    key === "allinadminmagazintargu" ||
    key === "allin-admin-magazin-targu" ||
    key === "admin-shop-targu"
  ) return { name: "adminmagazintargu" };
  if (
    key === "salescenter" ||
    key === "allinsalescenter" ||
    key === "allin-sales-center" ||
    key === "sales-command-center" ||
    key === "vezetoieladasikozpont" ||
    key === "vezetoi-eladasi-kozpont"
  ) return { name: "salescenter" };
  if (
    key === "adminclients" ||
    key === "allinadminclients" ||
    key === "allin-admin-clients" ||
    key === "allinclients" ||
    key === "kliensek"
  ) return { name: "adminclients" };
  if (key === "incoming") return { name: "incoming" };
  if (key === "orders") return { name: "orders" };
  if (key === "shopifyorders" || key === "shopify-orders" || key === "webshoporders" || key === "webshop-orders") return { name: "shopifyorders" };
  if (key === "warehouse") return { name: "warehouse" };
  if (key === "reserved") return { name: "reserved" };
  if (key === "stockmoves") return { name: "stockmoves" };
  if (key === "inventory") return { name: "inventory" };
  if (key === "openinginventoryadmin" || key === "opening-inventory-admin" || key === "kezdi-opening-inventory") return { name: "openinginventoryadmin" };
  if (key === "openinginventoryshop" || key === "opening-inventory-shop" || key === "shop-opening-inventory") return { name: "openinginventoryshop" };
  if (key === "suppliers") return { name: "suppliers" };
  if (key === "receptions") return { name: "receptions" };
  if (key === "barcodes") return { name: "barcodes" };
  if (key === "admin") return { name: "home" };
  if (key === "productmoves" || key === "stockdocuments" || key === "stock-documents") return { name: "productmoves" };
  if (key === "vacations") return { name: "vacations" };
  if (key === "users") return { name: "users" };
  if (key === "cars") return { name: "cars" };
  if (key === "carexpenses" || key === "car-expenses") return { name: "carexpenses" };

  if (key === "allin" || key === "allin-home") return { name: "home" };
  if (key === "allinincoming" || key === "allin-incoming") return { name: "incoming" };
  if (key === "allinorderhistory" || key === "allin-orderhistory") return { name: "orders" };
  if (key === "allinshopifyorders" || key === "allin-shopifyorders" || key === "allin-shopify-orders" || key === "aif-shopify-orders") return { name: "shopifyorders" };
  if (key === "allinwarehouse" || key === "allin-warehouse") return { name: "warehouse" };

  if (key === "allinreserved") return { name: "reserved" };
  if (key === "allinstockmoves" || key === "allin-stockmoves" || key === "allin-stock-moves") return { name: "stockmoves" };
  if (key === "allininventory") return { name: "inventory" };
  if (key === "allinopeninginventoryadmin" || key === "allin-opening-inventory-admin") return { name: "openinginventoryadmin" };
  if (key === "allinopeninginventoryshop" || key === "allin-opening-inventory-shop") return { name: "openinginventoryshop" };
  if (key === "allinsuppliers" || key === "allin-suppliers" || key === "aif-suppliers") return { name: "suppliers" };
  if (key === "allinreceptions" || key === "allin-receptions" || key === "aif-receptions") return { name: "receptions" };
  if (key === "allinbarcodes" || key === "allin-barcodes" || key === "aif-barcodes" || key === "barcode" || key === "labels") return { name: "barcodes" };

  if (key === "allinadmin") return { name: "home" };
  if (key === "allinproductmoves" || key === "allinstockdocuments" || key === "allin-stock-documents") return { name: "productmoves" };
  if (key === "allinvacations" || key === "allin-vacations" || key === "aif-vacations") return { name: "vacations" };
  if (key === "allinusers") return { name: "users" };
  if (key === "securityaudit" || key === "allinsecurityaudit") return { name: "securityaudit" };
  if (key === "allincars") return { name: "cars" };
  if (key === "allincarexpenses" || key === "allin-carexpenses" || key === "allin-car-expenses") return { name: "carexpenses" };
  if (key === "admincars") return { name: "cars" };
  if (key === "admincarexpenses") return { name: "carexpenses" };
  if (key === "adminextras") return { name: "home" };

  return { name: "login" };
}

function shopHomeScreen(shopId: ShopId): ScreenName {
  if (shopId === "csikszereda") return "magazinciucsale";
  if (shopId === "kezdivasarhely") return "magazintargusale";
  return "shopsale";
}

function isShopScreenAllowed(shopId: ShopId, screenName: ScreenName) {
  if (screenName === "openinginventoryshop" || screenName === "vouchers") return true;
  if (shopId === "csikszereda") {
    return screenName === "magazinciuc" || screenName === "magazinciucsale";
  }
  if (shopId === "kezdivasarhely") {
    return screenName === "magazintargu" || screenName === "magazintargusale";
  }
  return screenName === "shopsale" || screenName === "shopadmin";
}

function isShopFacingScreen(screenName: ScreenName) {
  return (
    screenName === "magazinciuc" ||
    screenName === "magazintargu" ||
    screenName === "magazinciucsale" ||
    screenName === "magazintargusale" ||
    screenName === "shopsale" ||
    screenName === "shopadmin"
  );
}

function go(name: ScreenName) {
  if (name === "login") window.location.hash = "";
  else window.location.hash = name;
}

function canRestoreRoute(session: Session, screen: ScreenName) {
  if (session.role === "shop") return isShopScreenAllowed(session.shopId, screen);
  return screen !== "login" && !isShopFacingScreen(screen);
}

function rememberCurrentRoute(session: Session) {
  try {
    const hash = window.location.hash;
    if (canRestoreRoute(session, hashToScreen(hash).name)) {
      window.sessionStorage.setItem(LAST_ROUTE_KEY, JSON.stringify({ identity: sessionIdentity(session), hash }));
    }
  } catch { /* Navigation itself is independent of storage. */ }
}

function wasReload() {
  try {
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    return navigation ? navigation.type === "reload" : performance.navigation?.type === 1;
  } catch { return false; }
}

function restoreRoute(session: Session, allowSaved: boolean): Screen {
  let hash = window.location.hash;
  let screen = hashToScreen(hash);
  if (screen.name === "login" && allowSaved) {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(LAST_ROUTE_KEY) || "null");
      if (saved?.identity === sessionIdentity(session) && typeof saved.hash === "string" &&
          saved.hash.startsWith("#") && canRestoreRoute(session, hashToScreen(saved.hash).name)) {
        hash = saved.hash;
        screen = hashToScreen(hash);
      }
    } catch { /* Ignore invalid old view state. */ }
  }
  if (!canRestoreRoute(session, screen.name)) {
    screen = { name: session.role === "shop" ? shopHomeScreen(session.shopId) : "home" };
    hash = `#${screen.name}`;
  }
  if (window.location.hash !== hash) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
  }
  rememberCurrentRoute(session);
  return screen;
}

function clearShopBrowserState() {
  try {
    const keys: string[] = [];
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index);
      if (key && (key.startsWith("allin:shop-sale-cart:") ||
        key.startsWith("allin:shop-administration-unlock:") ||
        key.startsWith("allin:opening-inventory:") || key === "allin:last_hash" ||
        key === LAST_ROUTE_KEY || key === "allinfashion:vacations:view:v2")) keys.push(key);
    }
    keys.forEach(key => sessionStorage.removeItem(key));
  } catch { /* A storage exception must never prevent logout. */ }
}

function useIsWarehouseMobile() {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(max-width: 820px), (pointer: coarse) and (max-width: 920px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(max-width: 820px), (pointer: coarse) and (max-width: 920px)");
    const update = () => setIsMobile(media.matches);
    update();
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
    media.addListener(update);
    return () => media.removeListener(update);
  }, []);

  return isMobile;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(() => hashToScreen(window.location.hash));
  const [session, setSession] = useState<Session | null>(null);
  // Synchronous identity guard: a delayed response cannot log out a later login.
  const sessionRef = useRef<Session | null>(null);
  const sessionCheckRef = useRef<{ session: Session; promise: Promise<void> } | null>(null);
  const commitSession = useCallback((next: Session | null) => {
    sessionRef.current = next;
    setSession(next);
  }, []);
  const [authReady, setAuthReady] = useState(false);
  // Hálózati probléma esetén nem írjuk felül az érvényes szerveres sessiont.
  const [authProblem, setAuthProblem] = useState("");
  const [authRetry, setAuthRetry] = useState(0);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const api = useMemo(() => "/api", []);
  const auditEnabled = useAifSecurityAuditConfig(api);
  // The automatic admin landing page after login is not a separately opened page.
  const [automaticLanding, setAutomaticLanding] = useState(false);
  useEffect(() => { if (screen.name !== "home") setAutomaticLanding(false); }, [screen.name]);
  const warehouseMobile = useIsWarehouseMobile();
  const inventoryMobile = warehouseMobile;
  const adminShopMobile = warehouseMobile;
  const adminClientsMobile = warehouseMobile;
  const salesCenterMobile = warehouseMobile;

  useEffect(() => {
    const onHash = () => setScreen(hashToScreen(window.location.hash || ""));
    window.addEventListener("hashchange", onHash);
    onHash();
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const closeLocalSession = useCallback((expected: Session, problem = "") => {
    if (sessionRef.current !== expected) return;
    // Never send a logout request here. This path follows a verified missing/changed session.
    clearShopBrowserState();
    try {
      window.localStorage.removeItem(activityStorageKey(expected));
      if (window.localStorage.getItem(CURRENT_SCOPE_KEY) === sessionScope(expected)) {
        window.localStorage.removeItem(CURRENT_SCOPE_KEY);
      }
    } catch { /* Storage may be disabled. */ }
    commitSession(null);
    setAuthProblem(problem);
    setAuthReady(true);
    setScreen({ name: "login" });
    setLogoutOpen(false);
    setLogoutBusy(false);
    setLogoutError("");
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }, [commitSession]);

  const recheckSession = useCallback((expected: Session): Promise<void> => {
    if (sessionRef.current !== expected) return Promise.resolve();
    if (sessionCheckRef.current?.session === expected) return sessionCheckRef.current.promise;
    const promise = (async () => {
      const result = await checkExistingSession(window.fetch.bind(window), `${api}/auth/me`, AUTH_RECHECK_TIMEOUT_MS);
      if (sessionRef.current !== expected) return;
      if (result.status === "signed_out") {
        closeLocalSession(expected);
      } else if (result.status === "valid") {
        if (!sameSession(expected, result.session)) {
          closeLocalSession(expected, "Ebben a böngészőben időközben másik belépés indult. Ellenőrizd a munkamenetet.");
        } else if (!sessionScope(expected) && sessionScope(result.session)) {
          commitSession(result.session);
          publishSessionScope(result.session);
        }
      }
      // Timeout / 5xx / hibás válasz: a munkamenet és az aktuális oldal marad.
    })().finally(() => {
      if (sessionCheckRef.current?.session === expected) sessionCheckRef.current = null;
    });
    sessionCheckRef.current = { session: expected, promise };
    return promise;
  }, [api, closeLocalSession, commitSession]);

  useEffect(() => {
    const originalFetch = window.fetch;
    const nativeFetch = originalFetch.bind(window);
    const wrappedFetch: typeof window.fetch = async (input, init) => {
      // Capture the owner BEFORE the request, not when the response arrives.
      const expected = sessionRef.current;
      const response = await nativeFetch(input, init);
      try {
        const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const url = new URL(rawUrl, window.location.href);
        const sameOriginApi = url.origin === window.location.origin && url.pathname.startsWith("/api/");
        const authEndpoint = url.pathname.startsWith("/api/auth/");
        const sessionRequired = response.headers.get(SESSION_REQUIRED_HEADER) === SESSION_REQUIRED_VALUE;
        if (expected && response.status === 401 && sameOriginApi && !authEndpoint && sessionRequired) {
          void recheckSession(expected);
        }
      } catch { /* Return the original response even if verification is unavailable. */ }
      return response;
    };
    window.fetch = wrappedFetch;
    return () => { if (window.fetch === wrappedFetch) window.fetch = originalFetch; };
  }, [recheckSession]);

  useEffect(() => {
    let cancelled = false;
    const cancel = new AbortController();
    setAuthReady(false);
    setAuthProblem("");

    void (async () => {
      try {
        const result = await checkExistingSession(
          window.fetch.bind(window),
          `${api}/auth/me`,
          AUTH_RESTORE_TIMEOUT_MS,
          cancel.signal,
        );
        if (cancelled) return;

        if (result.status === "unavailable") {
          // Bizonytalan hálózati helyzetben nem jelentkezünk ki, nem törlünk cookie-t.
          // A kezelő választhat újrapróbálást vagy kézi belépést.
          setAuthProblem(result.message);
          return;
        }
        if (result.status === "signed_out") {
          // A tényleg lejárt belépést nem állítjuk vissza tárolt nézetből.
          clearShopBrowserState();
          commitSession(null);
          setAuthProblem("");
          return;
        }

        const nextSession = result.session;
        rememberLoginMode(nextSession);
        setLogoutOpen(false);
        setLogoutBusy(false);
        setLogoutError("");
        setAuthProblem("");
        // F5: first resolve a permitted route, then mount the page.
        setScreen(restoreRoute(nextSession, wasReload()));
        commitSession(nextSession);
        publishSessionScope(nextSession);
      } catch {
        if (!cancelled) setAuthProblem("A munkamenet visszaállítása váratlan hiba miatt nem sikerült.");
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();

    return () => {
      cancelled = true;
      cancel.abort();
    };
  }, [api, authRetry, commitSession]);

  useEffect(() => {
    if (!authReady || !session) return;
    if (screen.name === "login") {
      // A child navigating to the login screen must not leave a valid server session behind.
      const requestedLogout = !window.location.hash.replace(/^#\/?/, "").trim();
      setScreen(restoreRoute(session, true));
      if(requestedLogout){setLogoutError("");setLogoutOpen(true);}
      return;
    }
    if (session.role === "shop" && !isShopScreenAllowed(session.shopId, screen.name)) {
      setScreen(restoreRoute(session, false));
      return;
    }
    rememberCurrentRoute(session);
  }, [session, authReady, screen.name]);

  useEffect(() => {
    if (!session) return;
    const onScopeChanged = (event: StorageEvent) => {
      if (event.key === CURRENT_SCOPE_KEY && event.newValue !== sessionScope(session)) {
        void recheckSession(session);
      }
    };
    window.addEventListener("storage", onScopeChanged);
    return () => window.removeEventListener("storage", onScopeChanged);
  }, [session, recheckSession]);

  useEffect(() => {
    if (session) return;
    setLogoutOpen(false);
    setLogoutBusy(false);
    setLogoutError("");
  }, [session]);

  const requestLogout = () => {
    if (!session) return;
    setLogoutError("");
    setLogoutOpen(true);
  };

  const performLogout = useCallback(async () => {
    const expected = sessionRef.current;
    if (!expected) return;
    setLogoutBusy(true);
    setLogoutError("");
    try {
      const response = await fetch(`${api}/auth/logout`, {
        method: "POST", credentials: "include", cache: "no-store",
        headers: scopedHeaders(expected),
      });
      const body = await response.json().catch(() => null);
      if (response.status === 409 || response.status === 401) {
        await recheckSession(expected);
        throw new Error("A munkamenet közben megváltozott.");
      }
      if (!response.ok || body?.ok !== true) {
        throw new Error(String(body?.error || body?.message || `HTTP ${response.status}`));
      }
      closeLocalSession(expected);
    } catch (error: any) {
      if (sessionRef.current === expected) setLogoutError(String(error?.message || error || "A kijelentkezés nem sikerült."));
    } finally {
      if (sessionRef.current === expected) setLogoutBusy(false);
    }
  }, [api, closeLocalSession, recheckSession]);

  useEffect(() => {
    if (!session || session.role !== "shop") return;
    const expected = session;
    const controller = new AbortController();
    let disposed = false;
    // Egy valódi F5 nem veszti el az előző aktivitást. A régi verzióról történő
    // első megnyitáskor még nincs scope-os időbélyeg; akkor most indul a mérés.
    let lastActivityAt = readSharedLastActivityAt(expected) || Date.now();
    let lastStorageWriteAt = 0;
    let lastHeartbeatAttemptAt = 0;
    let heartbeatDelay = SESSION_ACTIVITY_HEARTBEAT_MS;
    let heartbeatInFlight = false;
    let idleInFlight = false;
    writeSharedLastActivityAt(expected, lastActivityAt);

    const alive = () => !disposed && sessionRef.current === expected;
    const postAuth = async (path: string) => {
      const requestController = new AbortController();
      const abort = () => requestController.abort();
      if (controller.signal.aborted) abort();
      else controller.signal.addEventListener("abort", abort, { once: true });
      const timeout = window.setTimeout(abort, AUTH_ACTIVITY_TIMEOUT_MS);
      try {
        return await fetch(`${api}/auth/${path}`, {
          method: "POST", credentials: "include", cache: "no-store",
          headers: scopedHeaders(expected), signal: requestController.signal,
        });
      } finally {
        window.clearTimeout(timeout);
        controller.signal.removeEventListener("abort", abort);
      }
    };

    const heartbeat = async (now: number) => {
      if (!alive() || heartbeatInFlight || document.visibilityState !== "visible" ||
          now - lastHeartbeatAttemptAt < heartbeatDelay) return;
      heartbeatInFlight = true;
      lastHeartbeatAttemptAt = now;
      try {
        const response = await postAuth("activity");
        if (!alive()) return;
        heartbeatDelay = response.ok ? SESSION_ACTIVITY_HEARTBEAT_MS : SESSION_ACTIVITY_RETRY_MS;
        if (response.status === 401 || response.status === 409) {
          // Nincs automatikus /logout egy sikertelen heartbeat után.
          await recheckSession(expected);
        }
      } catch {
        heartbeatDelay = SESSION_ACTIVITY_RETRY_MS;
      } finally { heartbeatInFlight = false; }
    };

    const markActivity = (event: Event) => {
      if (!alive() || event.isTrusted === false || document.visibilityState !== "visible") return;
      const now = Date.now();
      lastActivityAt = now;
      if (now - lastStorageWriteAt >= 1000 || now < lastStorageWriteAt) {
        lastStorageWriteAt = now;
        writeSharedLastActivityAt(expected, now);
      }
      void heartbeat(now);
    };

    const checkInactivity = async () => {
      if (!alive() || idleInFlight || heartbeatInFlight) return;
      if (!isIdleAt(Date.now(), effectiveActivityAt(expected, lastActivityAt))) return;
      if (!sessionScope(expected)) {
        // Régi backenddel nem indítunk feltétel nélküli szerveres logoutot.
        await recheckSession(expected);
        return;
      }
      idleInFlight = true;
      try {
        // Re-read right before sending. A másik fül friss eseménye is megszakítja a kilépést.
        if (!alive() || !isIdleAt(Date.now(), effectiveActivityAt(expected, lastActivityAt))) return;
        const response = await postAuth("idle-logout");
        const body = await response.json().catch(() => null);
        if (!alive()) return;
        if (response.status === 401 || response.status === 409 ||
            (response.ok && body?.ok === true && body?.status === "expired")) {
          await recheckSession(expected);
        }
        // A szerver szerint még aktív, vagy átmeneti hiba történt: nem lépünk ki.
      } catch { /* No forced logout on network errors; retry the idle check. */ }
      finally { idleInFlight = false; }
    };

    // Capture phase: a modális ablakok stopPropagation-je nem nyeli el a kattintást,
    // billentyűzetet, vonalkódolvasót, érintést vagy a görgetést indító wheel eseményt.
    // A programozott scroll és a háttérlekérések önmagukban nem számítanak aktivitásnak.
    const activityEvents = ["pointerdown", "pointermove", "mousedown", "mousemove", "click",
      "keydown", "keyup", "input", "change", "wheel", "touchstart", "touchmove"] as const;
    const options = { capture: true, passive: true } as const;
    activityEvents.forEach(name => window.addEventListener(name, markActivity, options));
    const onStorage = (event: StorageEvent) => {
      if (event.key === activityStorageKey(expected)) {
        lastActivityAt = effectiveActivityAt(expected, lastActivityAt);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkInactivity();
    };
    const onPageHide = () => { if (alive()) writeSharedLastActivityAt(expected, lastActivityAt); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);
    const interval = window.setInterval(() => void checkInactivity(), INACTIVITY_CHECK_MS);
    void checkInactivity();
    return () => {
      disposed = true;
      controller.abort();
      window.clearInterval(interval);
      activityEvents.forEach(name => window.removeEventListener(name, markActivity, true));
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [api, recheckSession, session]);

  if (!authReady) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#4b5362] px-4 text-white">
        <div className="rounded-2xl border border-white/14 bg-[#303a4c] px-5 py-4 text-sm text-white/70 shadow-2xl">
          Munkamenet ellenőrzése…
        </div>
      </div>
    );
  }

  if (authProblem && !session) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#4b5362] px-4 text-white">
        <div role="alert" className="w-full max-w-[510px] rounded-2xl border border-amber-200/25 bg-[#303a4c] px-6 py-6 shadow-2xl">
          <h2 className="text-lg font-medium text-white">A munkamenet ellenőrzése nem sikerült</h2>
          <p className="mt-3 text-sm leading-6 text-white/80">{authProblem}</p>
          <p className="mt-2 text-sm leading-6 text-white/65">
            Az esetleges korábbi belépést nem töröltük. Újrapróbálhatod az ellenőrzést,
            vagy megnyithatod a bejelentkezési oldalt.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setAuthRetry((value) => value + 1)}
              className="rounded-xl bg-teal-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-teal-500"
            >
              Újrapróbálás
            </button>
            <button
              type="button"
              onClick={() => {
                // A szerveres munkamenetet NEM töröljük és NEM hívunk logoutot.
                setAuthProblem("");
                clearShopBrowserState();
                go("login");
              }}
              className="rounded-xl border border-white/25 px-5 py-3 text-sm text-white transition hover:bg-white/10"
            >
              Belépési oldal
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (session && screen.name === "login") return <ScreenLoader />;
  if (!session) {
    return (
      <>
      {auditEnabled ? <aside className="border-b border-[#9be9e5]/35 bg-[#303b4d] px-4 py-2 text-center text-xs leading-5 text-white/85" role="note">A céges alkalmazás belépési, hozzáférési és üzleti műveleteit biztonsági célból naplózzuk. Nem rögzítünk jelszavakat vagy az alkalmazáson kívüli tevékenységet. Részletes adatkezelési tájékoztatás a munkáltatónál.</aside> : null}
      <Login
        api={api}
        onLoggedIn={(nextSession) => {
          clearShopBrowserState();
          setLogoutOpen(false);
          setLogoutBusy(false);
          setLogoutError("");
          setAuthProblem("");
          rememberLoginMode(nextSession);
          if (nextSession.role === "shop") {
            writeSharedLastActivityAt(nextSession);
            window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${shopHomeScreen(nextSession.shopId)}`);
          }
          const nextScreen = restoreRoute(nextSession, false);
          setAutomaticLanding(nextSession.role === "admin" && nextScreen.name === "home");
          setScreen(nextScreen);
          commitSession(nextSession);
          publishSessionScope(nextSession);
          // Login may be an older component that returns only the known session fields.
          if (!sessionScope(nextSession)) void recheckSession(nextSession);
        }}
      />
      </>
    );
  }

  // No unauthorized child mounts while a hash redirect is being resolved.
  if (session.role === "shop" && !isShopScreenAllowed(session.shopId, screen.name)) return <ScreenLoader />;

  const commonProps = {
    apiBase: api,
    actor: session.actor,
    role: session.role,
    shopId: session.role === "shop" ? session.shopId : undefined,
    onLogout: requestLogout,
  };

  return (
    <>
      <Suspense fallback={<ScreenLoader />}>
        {screen.name === "home" && <AllInHome {...(commonProps as any)} />}
        {screen.name === "vouchers" && <AllInVouchers actor={session.actor} role={session.role} locationCode={session.role === "shop" ? (session.locationCode || (session.shopId === "kezdivasarhely" ? "magazin_targu_secuiesc" : "main_warehouse")) : undefined} />}
        {screen.name === "magazinciuc" && <AllInMagazinCiuc {...(commonProps as any)} />}
        {screen.name === "magazintargu" && <AllInMagazinTargu {...(commonProps as any)} />}
        {screen.name === "magazinciucsale" && <AllInMagazinCiucSale {...(commonProps as any)} />}
        {screen.name === "magazintargusale" && <AllInMagazinTarguSale {...(commonProps as any)} />}
        {screen.name === "shopsale" && session.role === "shop" && (
          <AllInMagazinSale
            actor={session.actor}
            role="shop"
            shopId={session.shopId}
            locationCode={session.locationCode || session.shopId}
            locationName={session.locationName || session.shopName || session.shopId}
            cityName={session.shopName || session.locationName || session.shopId}
            homeHash="shopadmin"
            administrationEnabled
            onLogout={requestLogout}
          />
        )}
        {screen.name === "shopadmin" && session.role === "shop" && (
          <AllInMagazinDynamic
            actor={session.actor}
            role="shop"
            shopId={session.shopId}
            locationCode={session.locationCode || session.shopId}
            locationName={session.locationName || session.shopName || session.shopId}
            cityName={session.shopName || session.locationName || session.shopId}
            saleHash="shopsale"
            onLogout={requestLogout}
          />
        )}
        {screen.name === "adminmagazinciuc" && (adminShopMobile ? (
          <AllInAdminMagazinDashboardMobile
            actor={session.actor}
            role={session.role}
            locationCode="main_warehouse"
            locationName="Magazin - Miercurea Ciuc"
            cityName="Csíkszereda"
            otherLocationCode="magazin_targu_secuiesc"
            otherLocationName="Magazin - Târgu Secuiesc"
            otherCityName="Kézdivásárhely"
          />
        ) : <AllInAdminMagazinCiuc {...(commonProps as any)} />)}
        {screen.name === "adminmagazintargu" && (adminShopMobile ? (
          <AllInAdminMagazinDashboardMobile
            actor={session.actor}
            role={session.role}
            locationCode="magazin_targu_secuiesc"
            locationName="Magazin - Târgu Secuiesc"
            cityName="Kézdivásárhely"
            otherLocationCode="main_warehouse"
            otherLocationName="Magazin - Miercurea Ciuc"
            otherCityName="Csíkszereda"
          />
        ) : <AllInAdminMagazinTargu {...(commonProps as any)} />)}
        {screen.name === "salescenter" && (salesCenterMobile ? (
          <AllInSalesCommandCenterMobile actor={session.actor} role={session.role} />
        ) : (
          <AllInSalesCommandCenter actor={session.actor} role={session.role} />
        ))}
        {screen.name === "adminclients" && (adminClientsMobile ? (
          <AllInAdminClientsMobile actor={session.actor} role={session.role} />
        ) : (
          <AllInAdminClients actor={session.actor} role={session.role} />
        ))}
        {screen.name === "incoming" && <AllInIncoming {...(commonProps as any)} />}
        {screen.name === "orders" && <AllInOrderHistory {...(commonProps as any)} />}
        {screen.name === "shopifyorders" && <AllInShopifyOrders {...(commonProps as any)} />}
        {screen.name === "warehouse" && (warehouseMobile ? <AllInWarehouseMobile {...(commonProps as any)} /> : <AllInWarehouse {...(commonProps as any)} auditScope={sessionScope(session)} />)}

        {screen.name === "reserved" && <AllInReserved {...(commonProps as any)} />}
        {screen.name === "stockmoves" && <AllInStockMoves {...(commonProps as any)} />}
        {screen.name === "inventory" && (inventoryMobile ? <AllInInventoryMobile {...(commonProps as any)} /> : <AllInInventory {...(commonProps as any)} />)}
        {screen.name === "openinginventoryadmin" && session.role === "admin" && (
          <AllInOpeningInventoryAdmin actor={session.actor} role="admin" />
        )}
        {screen.name === "openinginventoryshop" && (
          <AllInOpeningInventoryShop
            actor={session.actor}
            role={session.role}
            shopId={session.role === "shop" ? session.shopId : undefined}
            locationCode={session.role === "shop"
              ? (session.locationCode || (session.shopId === "kezdivasarhely"
                ? "magazin_targu_secuiesc"
                : session.shopId === "csikszereda"
                  ? "main_warehouse"
                  : session.shopId))
              : undefined}
            locationName={session.role === "shop" ? (session.locationName || session.shopName || session.shopId) : undefined}
          />
        )}
        {screen.name === "suppliers" && <AllInSuppliers {...(commonProps as any)} />}
        {screen.name === "receptions" && <AllInReceptions {...(commonProps as any)} />}
        {screen.name === "barcodes" && <AllInBarcodes {...(commonProps as any)} />}

        {screen.name === "productmoves" && <AllInProductMoves {...(commonProps as any)} />}
        {screen.name === "vacations" && <AllInVacations {...(commonProps as any)} />}
        {screen.name === "users" && <AllInUsers {...(commonProps as any)} />}
        {screen.name === "securityaudit" && session.role === "admin" && <AllInSecurityAudit apiBase={api} scope={sessionScope(session)} />}
        {screen.name === "carexpenses" && <AllInCarExpenses {...(commonProps as any)} />}
        {screen.name === "cars" && <AllInCars {...(commonProps as any)} />}
        <AifSecurityPageObserver key={`${sessionScope(session)}:${screen.name}`} api={api} scope={automaticLanding && screen.name === "home" ? "" : sessionScope(session)} page={screen.name} enabled={auditEnabled} />
      </Suspense>
      <AllInVoucherLaunchButtons visible={session.role === "admin" && screen.name === "home"} mode="admin-home" onOpen={() => {
        try { window.sessionStorage.setItem("allin:vouchers:return", window.location.hash || "#allin"); } catch {}
        go("vouchers");
      }}/>
      <AllInVoucherLaunchButtons visible={screen.name === "magazinciucsale" || screen.name === "magazintargusale"} mode="shop-sale" onOpen={() => {
        try { window.sessionStorage.setItem("allin:vouchers:return", window.location.hash); } catch {}
        go("vouchers");
      }}/>

      {logoutOpen ? (
        <div
          className="fixed inset-0 z-[600] grid place-items-center bg-slate-950/78 px-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target && !logoutBusy) setLogoutOpen(false);
          }}
        >
          <section className="w-full max-w-[470px] overflow-hidden rounded-[26px] border border-[#9be9e5]/36 bg-[#303a4c] text-white shadow-[0_32px_100px_rgba(0,0,0,0.52)]">
            <header className="flex items-start justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#25354a] to-[#28565c] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#9be9e5]/32 bg-[#2a8d8b]/22 text-[#d7fffd]">
                  <UserRound size={21} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-white/45">Kijelentkezés</p>
                  <h2 className="mt-1 truncate text-xl font-normal text-white">{session.actor}</h2>
                </div>
              </div>
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => setLogoutOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] text-white transition hover:bg-white/[0.1] disabled:opacity-50"
                aria-label="Bezárás"
              >
                <X size={18} />
              </button>
            </header>

            <div className="px-5 py-4">
              <p className="text-lg font-normal text-white">Biztosan kijelentkezel?</p>

              {logoutError ? (
                <div className="mt-4 rounded-xl border border-rose-300/28 bg-rose-500/14 px-3 py-2.5 text-sm text-rose-50">
                  {logoutError}
                </div>
              ) : null}
            </div>

            <footer className="flex justify-end gap-2 border-t border-white/12 bg-[#293548] px-5 py-4">
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => setLogoutOpen(false)}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-white/16 bg-white/[0.05] px-4 text-sm font-normal text-white transition hover:bg-white/[0.1] disabled:opacity-50"
              >
                Mégse
              </button>
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => void performLogout()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#9be9e5]/48 bg-[#2a8d8b] px-5 text-sm font-normal text-white shadow-[0_10px_22px_rgba(42,141,139,0.22)] transition hover:bg-[#319c99] disabled:opacity-55"
              >
                <LogOut size={17} />
                {logoutBusy ? "Kijelentkezés…" : "Kijelentkezés"}
              </button>
            </footer>
          </section>
        </div>
      ) : null}
    </>
  );
}
