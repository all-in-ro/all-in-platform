import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Eye, Filter, History, Laptop, LockKeyhole, Monitor, RefreshCw, Search, ShieldAlert, ShieldCheck, Smartphone, UsersRound, X } from "lucide-react";

type Tab="events"|"sessions"|"devices";
type AuditEvent={id:string;happened_at:string;event_type:string;session_id:string|null;device_id:string|null;role:string|null;actor:string|null;shop_id:string|null;credential_id:string|null;ip:string|null;ip_source:string|null;endpoint:string|null;method:string|null;status:number|null;page:string|null;search_term:string|null;result_count:number|null;duration_ms:number|null;active_seconds:number|null;visible_seconds:number|null;details?:Record<string,unknown>;device_label:string|null;device_category:string|null;location_label:string|null};
type AuditSession={id:string;role:string;actor:string;shop_id:string|null;credential_id:string;device_id:string|null;started_at:string;observed_at:string;origin:string;last_seen_at:string;last_activity_at:string|null;ended_at:string|null;end_reason:string|null;ip:string|null;ip_source:string;browser:string;os:string;device_type:string;device_label:string|null;device_category:string|null;location_label:string|null;valid:boolean;expires_at:string|null;estimated_active_seconds:number;estimated_visible_seconds:number};
type AuditGroup={credential_id:string;role:string;actor:string;shop_id:string|null;device_label:string|null;started_at:string;ended_at:string|null;end_reason:string|null;last_activity_at:string|null;session_count:number;active_count:number;active_device_count:number};
type AuditDevice={id:string;label:string|null;category:string;location_label:string|null;browser:string;os:string;device_type:string;first_seen_at:string;last_seen_at:string;last_ip:string|null;last_ip_source:string;reviewed_at:string|null};
type Overview={counts:Record<string,number>;health:{ready:boolean;failedWrites:number;droppedEvents:number;lastWriteAt:string|null;lastErrorAt:string|null;queueLength:number;ipMode:string;retentionDays:number}};
const PAGE_NAMES:Record<string,string>={home:"Kezdőlap",vouchers:"Ajándékutalványok",magazinciuc:"Csíkszeredai üzlet",magazintargu:"Kézdivásárhelyi üzlet",magazinciucsale:"Csíkszereda · eladás",magazintargusale:"Kézdivásárhely · eladás",shopsale:"Üzleti eladás",shopadmin:"Üzleti vezérlőpult",adminmagazinciuc:"Csíkszereda · admin",adminmagazintargu:"Kézdivásárhely · admin",salescenter:"Vezetői értékesítési központ",adminclients:"Kliensek",incoming:"Beérkező áru",orders:"Rendelések",shopifyorders:"Shopify rendelések",warehouse:"Raktár",reserved:"Félretett termékek",stockmoves:"Készletmozgások",inventory:"Készlet",openinginventoryadmin:"Nyitóleltár · admin",openinginventoryshop:"Nyitóleltár",suppliers:"Beszállítók",receptions:"Bevételezések",barcodes:"Vonalkódok",productmoves:"Termékmozgások",vacations:"Szabadságok",users:"Felhasználók",cars:"Autók",carexpenses:"Autóköltségek",securityaudit:"Biztonsági napló"};
PAGE_NAMES["magazinciuc_search"]="Csíkszereda · Termékkeresés";
PAGE_NAMES["magazinciuc_stock"]="Csíkszereda · Üzleti készlet";
PAGE_NAMES["magazinciuc_reserved"]="Csíkszereda · Félretett termékek";
PAGE_NAMES["magazinciuc_transfers"]="Csíkszereda · Beérkező áru";
PAGE_NAMES["magazinciuc_returns"]="Csíkszereda · Visszáru / csere";
PAGE_NAMES["magazinciuc_receipts"]="Csíkszereda · Bizonylatok";
PAGE_NAMES["magazinciuc_summary"]="Csíkszereda · Napi összesítés";
PAGE_NAMES["magazinciuc_vacations"]="Csíkszereda · Szabadságok";
PAGE_NAMES["magazinciuc_clients"]="Csíkszereda · Kliensek";
PAGE_NAMES["magazinciuc_clientnew"]="Csíkszereda · Új kliens";
PAGE_NAMES["magazinciuc_shopify"]="Csíkszereda · Shopify bizonylatok";
PAGE_NAMES["magazintargu_search"]="Kézdivásárhely · Termékkeresés";
PAGE_NAMES["magazintargu_stock"]="Kézdivásárhely · Üzleti készlet";
PAGE_NAMES["magazintargu_reserved"]="Kézdivásárhely · Félretett termékek";
PAGE_NAMES["magazintargu_transfers"]="Kézdivásárhely · Beérkező áru";
PAGE_NAMES["magazintargu_returns"]="Kézdivásárhely · Visszáru / csere";
PAGE_NAMES["magazintargu_receipts"]="Kézdivásárhely · Bizonylatok";
PAGE_NAMES["magazintargu_summary"]="Kézdivásárhely · Napi összesítés";
PAGE_NAMES["magazintargu_vacations"]="Kézdivásárhely · Szabadságok";
PAGE_NAMES["magazintargu_clients"]="Kézdivásárhely · Kliensek";
PAGE_NAMES["magazintargu_clientnew"]="Kézdivásárhely · Új kliens";
PAGE_NAMES["magazintargu_shopify"]="Kézdivásárhely · Shopify bizonylatok";
const AUDIT_SURFACE_CSS = `
.aif-security-audit-v41 { background: #505b6b !important; color: #fff; }
.aif-security-audit-v41 .aif-audit-header { background: #596473 !important; border-color: rgba(224,235,246,.23) !important; box-shadow: 0 8px 22px rgba(15,23,42,.16); }
.aif-security-audit-v41 .aif-audit-stat { border-color: rgba(212,228,240,.25) !important; }
.aif-security-audit-v41 .aif-audit-stat-neutral { background: #465262 !important; }
.aif-security-audit-v41 .aif-audit-stat-teal { background: #465f68 !important; border-color: rgba(123,215,212,.45) !important; }
.aif-security-audit-v41 .aif-audit-stat-green { background: #386363 !important; border-color: rgba(123,215,212,.50) !important; }
.aif-security-audit-v41 .aif-audit-stat-red { background: #E21C2A !important; border-color: rgba(255,255,255,.40) !important; }
.aif-security-audit-v41 .aif-audit-stat-amber { background: #a15c19 !important; border-color: rgba(255,226,164,.45) !important; }
.aif-security-audit-v41 .aif-audit-panel { background: #566170 !important; border-color: rgba(224,235,246,.27) !important; }
.aif-security-audit-v41 .aif-audit-panel-head { background: #404a5b !important; border-color: rgba(224,235,246,.21) !important; }
.aif-security-audit-v41 .aif-audit-filters { border-color: rgba(224,235,246,.20) !important; }
.aif-security-audit-v41 .aif-audit-table { background: #505b6b !important; border-color: rgba(224,235,246,.23) !important; }
.aif-security-audit-v41 .aif-audit-table-head { background: #303a4c !important; }
.aif-security-audit-v41 .aif-audit-group { background: #505b6b !important; border-top-color: rgba(224,235,246,.18) !important; }
.aif-security-audit-v41 .aif-audit-group:nth-of-type(even) { background: #4b5362 !important; }
.aif-security-audit-v41 .aif-audit-group > button:hover { background: rgba(123,215,212,.09); }
.aif-security-audit-v41 .aif-audit-detail { background: #485464 !important; border-color: rgba(224,235,246,.20) !important; }
.aif-security-audit-v41 .aif-audit-row { background: #505b6b !important; border-color: rgba(224,235,246,.22) !important; }
.aif-security-audit-v41 .aif-audit-row-warning { background: #60543f !important; border-color: rgba(255,216,148,.42) !important; }
.aif-security-audit-v41 .aif-audit-row-error { background: #60414a !important; border-color: rgba(226,28,42,.85) !important; }
.aif-security-audit-v41 .aif-audit-icon { background: #42636a !important; border-color: rgba(123,215,212,.38) !important; color: #d7fffd; }
.aif-security-audit-v41 .aif-audit-status-active { color: #a0ffce !important; }
.aif-security-audit-v41 .aif-audit-status-idle { color: #e0e7ef !important; }
.aif-security-audit-v41 .aif-audit-field { background: #3f4959 !important; border-color: rgba(224,235,246,.28) !important; }
.aif-security-audit-v41 button:focus-visible { outline: 2px solid #7bd7d4; outline-offset: 2px; }
@media (max-width: 639px) { .aif-security-audit-v41 .aif-audit-header { background: #404a5b !important; } }
`;

const EVENT_NAMES:Record<string,string>={login_success:"Sikeres belépés",admin_unlock:"Adminisztráció feloldása",login_failed:"Sikertelen belépés",parallel_login:"Párhuzamos belépés",same_browser_login:"Új belépés ugyanazon a böngészőn",session_end:"Munkamenet vége",session_end_confirmed:"Kilépés pontosítva",page_open:"Oldal megnyitása",product_search:"Termékkeresés",product_search_empty:"Termékkeresés · nincs találat",product_search_error:"Termékkeresési hiba",device_classified:"Eszköz besorolása"};
const END_NAMES:Record<string,string>={manual_logout:"Kézi kijelentkezés",replaced_login:"Új belépés miatt lezárva",duplicate_closed:"Korábbi azonos böngészős munkamenet lezárva",idle_logout:"Automatikus · inaktivitás",ttl_expired:"Munkamenet lejárt",session_missing:"Munkamenet megszűnt · ok nem igazolt"};
const CATEGORY:Record<string,string>={unknown:"Ismeretlen",shop:"Üzleti gép",warehouse:"Raktári gép",owner:"Tulajdonosi eszköz",other:"Egyéb ismert eszköz"};
const SHOP_NAMES:Record<string,string>={csikszereda:"Csíkszereda",kezdivasarhely:"Kézdivásárhely",raktar:"Raktár"};
const btn="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.18] bg-[#354153] px-3 text-xs font-normal text-white transition hover:bg-[#3e4d63] disabled:cursor-not-allowed disabled:opacity-45";
const primary="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#7bd7d4]/[0.40] bg-[#2a8d8b] px-3 text-xs font-normal text-white transition hover:bg-[#319c99] disabled:cursor-not-allowed disabled:opacity-45";
const btnSoft="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.14] bg-white/[0.07] px-3 text-xs font-normal text-white transition hover:bg-white/[0.11] disabled:cursor-not-allowed disabled:opacity-45";
const iconBtn="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.18] bg-[#354153] text-white transition hover:bg-[#3e4d63] disabled:cursor-not-allowed disabled:opacity-45";
const field="aif-audit-field h-10 w-full min-w-0 rounded-xl border border-white/[0.18] bg-[#3f4959] px-3 text-xs text-white placeholder:text-white/[0.85] outline-none transition focus:border-[#7bd7d4]/[0.55] focus:ring-2 focus:ring-[#7bd7d4]/[0.18]";
const fmt=(v:string|null|undefined)=>v?new Date(v).toLocaleString("hu-HU",{timeZone:"Europe/Bucharest",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}):"–";
const duration=(v:number)=>`${Math.floor(Math.max(0,v)/60)} p ${Math.floor(Math.max(0,v)%60)} mp`;
const shop=(v:string|null)=>v?(SHOP_NAMES[v]||v):"–";
const eventName=(v:string)=>EVENT_NAMES[v]||v;
const pageName=(v:string|null)=>v?PAGE_NAMES[v]||v:"–";
const effectiveCategory=(v:string|null,label?:string|null)=> (!v||v==="unknown")&&label?.trim()?"other":v||"unknown";
const category=(v:string|null,label?:string|null)=>CATEGORY[effectiveCategory(v,label)]||"Ismeretlen";
function DeviceIcon({type}:{type:string}){return type==="mobile"||type==="tablet"?<Smartphone size={19}/>:<Monitor size={19}/>;}
function Stat({label,value,icon:Icon,tone="neutral"}:{label:string;value:number|undefined;icon:typeof Monitor;tone?:"neutral"|"teal"|"green"|"amber"|"red"}) {
  const positive=(value??0)>0;
  const surface = tone === "red" && positive ? "red" : tone === "amber" && positive ? "amber" : tone === "green" && positive ? "green" : tone === "teal" ? "teal" : "neutral";
  return <div className={`aif-audit-stat aif-audit-stat-${surface} flex min-w-0 flex-col gap-1.5 rounded-[20px] border p-3 text-white`}>
    <div className="flex items-center gap-1.5 text-[10px] uppercase leading-[1.4] tracking-[0.08em] text-white/[0.85]"><Icon size={15} className={`shrink-0 ${surface === "red" || surface === "amber" ? "text-white" : "text-[#9be9e5]"}`}/><span>{label}</span></div>
    <p className="mt-auto text-[20px] leading-none tabular-nums text-white">{value??"–"}</p>
  </div>;
}
async function request<T>(api:string,scope:string,path:string,init?:RequestInit):Promise<T>{const headers=new Headers(init?.headers);headers.set("Content-Type","application/json");headers.set("X-AllIn-Session-Scope",scope);const r=await fetch(`${api}/admin/security-audit${path}`,{...init,credentials:"include",cache:"no-store",headers});const data=await r.json().catch(()=>null);if(!r.ok||data?.ok!==true)throw new Error(data?.error||`HTTP ${r.status}`);return data as T;}
// AIF_SECURITY_AUDIT_UI_V2: local presentation controls, no audit/API changes.
type AuditOption = { value: string; label: string };
type AuditPopupPosition = { left: number; top: number; width: number; maxHeight: number };
const AUDIT_MONTHS = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];
const AUDIT_WEEKDAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const auditPad = (n: number) => String(n).padStart(2, "0");
function auditDateParts(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]) - 1, day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day, 12));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day
    ? { year, month, day } : null;
}
function auditToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find(p => p.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function auditMonthDays(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1, 12));
  const offset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(Date.UTC(year, month, 1 - offset + i, 12));
    return { iso: `${date.getUTCFullYear()}-${auditPad(date.getUTCMonth() + 1)}-${auditPad(date.getUTCDate())}`, day: date.getUTCDate(), inMonth: date.getUTCMonth() === month, weekend: date.getUTCDay() === 0 || date.getUTCDay() === 6 };
  });
}
function auditPopupPosition(anchor: {left:number;top:number;bottom:number;width:number}, viewport: {left:number;top:number;width:number;height:number}, desiredWidth:number, naturalHeight:number): AuditPopupPosition {
  const edgeX = Math.min(10, Math.max(0, (viewport.width - 1) / 2));
  const edgeY = Math.min(10, Math.max(0, (viewport.height - 1) / 2));
  const leftEdge = viewport.left + edgeX, topEdge = viewport.top + edgeY;
  const rightEdge = viewport.left + viewport.width - edgeX, bottomEdge = viewport.top + viewport.height - edgeY;
  const width = Math.max(1, Math.min(Math.max(anchor.width, desiredWidth), rightEdge - leftEdge));
  const maxHeight = Math.max(1, bottomEdge - topEdge);
  const height = Math.min(maxHeight, Math.max(1, naturalHeight));
  const below = anchor.bottom + 7, above = anchor.top - 7 - height;
  const fits = (top:number) => top >= topEdge && top + height <= bottomEdge;
  const preferred = fits(below) ? below : fits(above) ? above : bottomEdge - below >= anchor.top - topEdge - 7 ? below : above;
  return { left: Math.max(leftEdge, Math.min(anchor.left, rightEdge - width)), top: Math.max(topEdge, Math.min(preferred, bottomEdge - height)), width, maxHeight };
}
function useAuditPopup(desiredWidth:number, desiredHeight:number, heightLimit = Infinity) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<AuditPopupPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);
  const reposition = useCallback(() => {
    const anchor = triggerRef.current?.getBoundingClientRect();
    if (!anchor) return;
    const vv = window.visualViewport;
    const menu = menuRef.current;
    const height = menu ? Math.max(menu.getBoundingClientRect().height, menu.scrollHeight + menu.offsetHeight - menu.clientHeight) : desiredHeight;
    const next = auditPopupPosition(anchor, {left: vv?.offsetLeft ?? 0, top: vv?.offsetTop ?? 0, width: vv?.width ?? document.documentElement.clientWidth, height: vv?.height ?? document.documentElement.clientHeight}, desiredWidth, Math.min(heightLimit, height));
    next.maxHeight = Math.min(heightLimit, next.maxHeight);
    setPosition(previous => previous && previous.left === next.left && previous.top === next.top && previous.width === next.width && previous.maxHeight === next.maxHeight ? previous : next);
  }, [desiredWidth, desiredHeight, heightLimit]);
  const show = () => { reposition(); setOpen(true); };
  useLayoutEffect(() => { if (open) reposition(); }, [open, position?.width, position?.maxHeight, reposition]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { const target = e.target as Node; if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) close(); };
    const focusOutside = (e: FocusEvent) => { const target = e.target as Node; if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) close(); };
    // Capture Escape before the surrounding device edit dialog's bubble handler.
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); } };
    const vv = window.visualViewport;
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reposition) : null;
    if (menuRef.current) observer?.observe(menuRef.current);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", focusOutside);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    vv?.addEventListener("resize", reposition); vv?.addEventListener("scroll", reposition);
    return () => {
      document.removeEventListener("pointerdown", outside, true); document.removeEventListener("focusin", focusOutside);
      window.removeEventListener("keydown", escape, true); window.removeEventListener("resize", reposition); window.removeEventListener("scroll", reposition, true);
      vv?.removeEventListener("resize", reposition); vv?.removeEventListener("scroll", reposition); observer?.disconnect();
    };
  }, [open, close, reposition]);
  return {open,position,triggerRef,menuRef,id,show,close};
}
const auditTrigger = (open:boolean) => `flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-white/[0.16] bg-[#293649] px-3 text-left text-[12px] font-normal normal-case tracking-normal text-white outline-none transition hover:bg-[#344154] focus:border-[#7bd7d4]/[0.55] focus:ring-2 focus:ring-[#7bd7d4]/[0.15] ${open ? "ring-2 ring-[#7bd7d4]/[0.30]" : ""}`;
const auditPopup = "box-border overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border border-[#7bd7d4]/[0.30] bg-[#404a5b] p-2.5 text-white shadow-[0_24px_70px_rgba(2,6,23,.55)] [scrollbar-width:thin] [scrollbar-color:#7bd7d4_#354153]";
const auditPopupStyle = (position:AuditPopupPosition) => ({position:"fixed" as const,zIndex:1100,...position});
const auditSmallBtn = "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-xl border border-white/[0.18] bg-[#354153] px-2.5 text-xs text-white transition hover:bg-[#3e4d63] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7bd7d4]";
function AuditChevron({open}:{open:boolean}) { return <ChevronDown size={14} className={`shrink-0 text-white/[0.85] transition-transform ${open?"rotate-180":""}`}/>; }
function AuditSelect({value,options,onChange,label,disabled=false}:{value:string;options:AuditOption[];onChange:(value:string)=>void;label:string;disabled?:boolean}) {
  const pop = useAuditPopup(230, Math.min(350, 42 + options.length * 38), 350);
  const current = options.find(o => o.value === value);
  const [needle,setNeedle] = useState("");
  const filtered = options.filter(o => o.label.toLocaleLowerCase("hu-HU").includes(needle.trim().toLocaleLowerCase("hu-HU")));
  const searchable = options.length > 9;
  function choose(v:string){onChange(v);pop.close(true);}
  useEffect(() => { if (pop.open) { const menu=pop.menuRef.current; const target=menu?.querySelector<HTMLElement>(searchable?"input":"[aria-selected='true']") || menu?.querySelector<HTMLElement>("[role='option']"); target?.focus({preventScroll:true}); if(!searchable && target && menu) { const a=target.getBoundingClientRect(), b=menu.getBoundingClientRect(); if(a.bottom>b.bottom)menu.scrollTop+=a.bottom-b.bottom+8; else if(a.top<b.top)menu.scrollTop-=b.top-a.top+8; } } }, [pop.open, searchable]);
  return <div className="relative min-w-0"><button type="button" ref={pop.triggerRef} aria-label={`${label}: ${current?.label||"Válassz"}`} aria-haspopup="listbox" aria-expanded={pop.open} aria-controls={pop.open?pop.id:undefined} disabled={disabled} className={`${auditTrigger(pop.open)} disabled:opacity-45`} onClick={()=>{if(pop.open)pop.close();else{setNeedle("");pop.show();}}}>
    <span className="flex min-w-0 items-center gap-2"><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${value?"bg-[#7bd7d4]":"bg-white/[0.35]"}`}/><span className="truncate" title={current?.label}>{current?.label||"Válassz"}</span></span><AuditChevron open={pop.open}/></button>
    {pop.open&&pop.position?createPortal(<div ref={pop.menuRef} style={auditPopupStyle(pop.position)} className={auditPopup} onKeyDown={e=>{if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;if((e.target as HTMLElement).tagName==="INPUT"&&["Home","End"].includes(e.key))return;const buttons=Array.from(pop.menuRef.current?.querySelectorAll<HTMLButtonElement>("[role='option']")||[]);if(!buttons.length)return;e.preventDefault();const i=buttons.indexOf(document.activeElement as HTMLButtonElement);const next=e.key==="Home"?0:e.key==="End"?buttons.length-1:e.key==="ArrowDown"?Math.min(buttons.length-1,i+1):i<0?buttons.length-1:Math.max(0,i-1);buttons[next]?.focus();}}>
      <div className="flex items-center justify-between gap-2 px-1.5 pb-2 text-[10px] text-[#d7fffd]/[0.85]"><span className="uppercase tracking-wider">{label}</span><span className="text-white/[0.85]">{filtered.length} lehetőség</span></div>
      {searchable?<div className="relative mb-2"><Search size={14} className="pointer-events-none absolute left-2.5 top-2.5 text-white/[0.85]"/><input aria-label={`${label} keresése`} value={needle} onChange={e=>setNeedle(e.target.value)} placeholder="Keresés…" className="h-9 w-full rounded-lg border border-white/[0.14] bg-[#3f4959] pl-8 pr-2 text-xs text-white outline-none focus:border-[#7bd7d4]/[0.55]"/></div>:null}
      <div id={pop.id} role="listbox" aria-label={label} className="space-y-1">{filtered.map(o=><button type="button" key={o.value} role="option" aria-selected={value===o.value} onClick={()=>choose(o.value)} className={`flex min-h-9 w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9be9e5]/[0.70] ${o.value===value?"border-[#7bd7d4]/[0.48] bg-[#2a8d8b] text-white":"border-transparent bg-[#354153] text-white/[0.90] hover:bg-[#415064]"}`}><span className="min-w-0 flex-1 break-words">{o.label}</span>{o.value===value?<Check size={15} className="shrink-0 text-[#d7fffd]"/>:null}</button>)}{!filtered.length?<p className="py-4 text-center text-xs text-white/[0.85]">Nincs találat.</p>:null}</div>
    </div>,document.body):null}</div>;
}
function auditManualIso(value: string) {
  const match = /^(\d{4})[.\-\s]+(\d{1,2})[.\-\s]+(\d{1,2})\.?$/.exec(value.trim());
  if (!match) return "";
  const iso = `${match[1]}-${auditPad(Number(match[2]))}-${auditPad(Number(match[3]))}`;
  return auditDateParts(iso) ? iso : "";
}
// Saját, szűken célzott CSS: a kontraszt nem függ a Tailwind opacity-osztályaitól.
const AUDIT_CALENDAR_MODAL_CSS = `
.aif-audit-date-dialog {
  position:fixed; inset:0; margin:auto; box-sizing:border-box;
  width: min(460px, calc(100vw - 24px)); max-width:calc(100vw - 24px);
  height:fit-content; max-height:calc(100vh - 24px); max-height:calc(100dvh - 24px);
  padding:0; overflow:auto; overscroll-behavior:contain;
  border:1px solid #8397a7; border-radius:22px;
  background:#e9eff4; color:#26384a; color-scheme:light;
  box-shadow:0 24px 80px rgba(11,24,36,.40); font-family:inherit;
}
.aif-audit-date-dialog::backdrop { background:rgba(22,34,48,.46); backdrop-filter:blur(7px); -webkit-backdrop-filter:blur(7px); }
.aif-audit-date-dialog * {box-sizing:border-box;}
.aif-audit-date-dialog button { font-family:inherit; cursor:pointer; }
.aif-audit-date-dialog button:focus-visible,.aif-audit-date-dialog input:focus-visible { outline:3px solid #0a827d; outline-offset:2px; }
.aif-audit-date-dialog .rc-header {display:flex;align-items:center;gap:12px;padding:17px 20px;background:#416276;color:#fff;}
.aif-audit-date-dialog .rc-mark {display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:12px;background:#108d8b;color:#fff;}
.aif-audit-date-dialog .rc-title {flex:1;min-width:0;}
.aif-audit-date-dialog .rc-title h2 {margin:0;color:#fff;font-size:19px;font-weight:600;line-height:1.3;}
.aif-audit-date-dialog .rc-title p {margin:3px 0 0;color:#edf5f8;font-size:12px;line-height:1.4;}
.aif-audit-date-dialog .rc-close {display:grid;place-items:center;width:34px;height:34px;flex:none;border:0;border-radius:9px;background:#54758a;color:#fff;}
.aif-audit-date-dialog .rc-close:hover {background:#64889e;}
.aif-audit-date-dialog .rc-body {padding:17px 20px 19px;}
.aif-audit-date-dialog .rc-nav {display:grid;grid-template-columns:42px minmax(0,1fr) 42px;gap:8px;align-items:center;margin-bottom:12px;}
.aif-audit-date-dialog .rc-nav button {display:grid;place-items:center;height:40px;border:1px solid #bccbd5;border-radius:10px;background:#fff;color:#2d485b;}
.aif-audit-date-dialog .rc-nav button:hover {background:#d6e8ed;border-color:#76b9b8;}
.aif-audit-date-dialog .rc-month {margin:0;text-align:center;color:#253b4e;font-size:19px;font-weight:600;line-height:1.3;}
.aif-audit-date-dialog .rc-grid {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;}
.aif-audit-date-dialog .rc-weekday {text-align:center;color:#52677b;font-size:13px;font-weight:600;padding:3px 0 6px;}
.aif-audit-date-dialog .rc-weekday[data-weekend='true'] {color:#b8171d;}
.aif-audit-date-dialog .rc-day {position:relative;display:grid;place-items:center;width:100%;height:43px;min-width:0;padding:0;border:1px solid #d4dfe7;border-radius:9px;background:#fff;color:#233649;font-size:16px;font-weight:500;line-height:1;font-variant-numeric:tabular-nums;}
.aif-audit-date-dialog .rc-day[data-outside='true'] {background:#e2e8ef;color:#627181;border-color:transparent;}
.aif-audit-date-dialog .rc-day[data-weekend='true'] {background:#ffdfdc;border-color:#efb6b0;color:#b8171d;font-weight:650;}
.aif-audit-date-dialog .rc-day[data-outside='true'][data-weekend='true'] {background:#f1dfdf;border-color:transparent;color:#a33b37;}
.aif-audit-date-dialog .rc-day:hover {background:#d3eeeb;border-color:#168f89;color:#12534e;}
.aif-audit-date-dialog .rc-day[aria-current='date'] {border:2px solid #108d8b;}
.aif-audit-date-dialog .rc-day[aria-pressed='true'] {background:#087d79;border-color:#087d79;color:#fff;font-weight:650;}
.aif-audit-date-dialog .rc-dot {position:absolute;bottom:3px;width:4px;height:4px;border-radius:50%;background:#087d79;}
.aif-audit-date-dialog .rc-day[aria-pressed='true'] .rc-dot {background:#fff;}
.aif-audit-date-dialog .rc-manual {margin-top:15px;}
.aif-audit-date-dialog .rc-manual label {display:block;margin:0 0 6px;color:#42596b;font-size:12px;font-weight:500;}
.aif-audit-date-dialog .rc-input-row {display:flex;align-items:center;gap:8px;}
.aif-audit-date-dialog .rc-input-row input {width:100%;min-width:0;height:42px;padding:0 12px;border:1px solid #b0c1ce;border-radius:9px;background:#fff;color:#26384a;font:inherit;font-size:15px;font-variant-numeric:tabular-nums;}
.aif-audit-date-dialog .rc-input-row input::placeholder {color:#697e90;opacity:1;}
.aif-audit-date-dialog .rc-input-row input[aria-invalid='true'] {border-color:#bf2424;}
.aif-audit-date-dialog .rc-error {margin:6px 0 0;color:#b8171d;font-size:12px;}
.aif-audit-date-dialog .rc-button {display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:0 13px;border:1px solid #bdcbd5;border-radius:9px;background:#f8fafc;color:#344a5d;font-size:13px;white-space:nowrap;}
.aif-audit-date-dialog .rc-button:hover {background:#dfe9f0;}
.aif-audit-date-dialog .rc-primary {background:#087d79;border-color:#087d79;color:white;}
.aif-audit-date-dialog .rc-primary:hover {background:#096b67;}
.aif-audit-date-dialog .rc-clear {color:#b8171d;border-color:#e4bbb7;}
.aif-audit-date-dialog .rc-clear:hover {background:#ffe5e2;}
.aif-audit-date-dialog .rc-footer {display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:15px;padding-top:13px;border-top:1px solid #cbd6df;}
@media (max-width:380px) { .aif-audit-date-dialog .rc-header{padding:13px 12px;} .aif-audit-date-dialog .rc-body{padding:12px;} .aif-audit-date-dialog .rc-grid{gap:3px;} .aif-audit-date-dialog .rc-day{height:39px;font-size:15px;} .aif-audit-date-dialog .rc-button{padding:0 9px;} }
@media (max-height:680px) { .aif-audit-date-dialog .rc-header{padding:10px 14px;} .aif-audit-date-dialog .rc-mark{width:36px;height:36px;} .aif-audit-date-dialog .rc-title h2{font-size:17px;} .aif-audit-date-dialog .rc-body{padding:10px 14px 12px;} .aif-audit-date-dialog .rc-nav{margin-bottom:7px;} .aif-audit-date-dialog .rc-nav button{height:36px;} .aif-audit-date-dialog .rc-grid{gap:3px;} .aif-audit-date-dialog .rc-weekday{padding:1px 0 3px;font-size:12px;} .aif-audit-date-dialog .rc-day{height:36px;font-size:15px;} .aif-audit-date-dialog .rc-manual{margin-top:9px;} .aif-audit-date-dialog .rc-input-row input{height:38px;} .aif-audit-date-dialog .rc-button{min-height:38px;} .aif-audit-date-dialog .rc-footer{margin-top:9px;padding-top:9px;} }
`;
function AuditDatePicker({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}) {
  const [open,setOpen]=useState(false);
  const triggerRef=useRef<HTMLButtonElement>(null);
  const dialogRef=useRef<HTMLDialogElement>(null);
  const backdropDown=useRef(false);
  const id=useId();
  const today=auditToday();
  const start=auditDateParts(value)||auditDateParts(today)!;
  const [view,setView]=useState({year:start.year,month:start.month});
  const [manualDate,setManualDate]=useState(value);
  const [manualError,setManualError]=useState(false);
  const display=auditDateParts(value)?`${value.slice(0,4)}. ${value.slice(5,7)}. ${value.slice(8,10)}.`:"Dátum választása";
  const choose=(iso:string)=>{onChange(iso);setOpen(false);};
  const shift=(delta:number)=>setView(old=>{const d=new Date(Date.UTC(old.year,old.month+delta,1,12));return {year:d.getUTCFullYear(),month:d.getUTCMonth()};});
  // A modális naptár mögöttes elemei nem kattinthatók és nem fókuszálhatók.
  // Escape csak a naptárt zárja be.
  useLayoutEffect(()=>{
    if(!open)return;
    const dialog=dialogRef.current;
    if(!dialog)return;
    const escape=(event:KeyboardEvent)=>{
      if(event.key!=="Escape")return;
      event.preventDefault();event.stopPropagation();setOpen(false);
    };
    window.addEventListener("keydown",escape,true);
    dialog.showModal();
    (dialog.querySelector<HTMLElement>("[aria-pressed='true']")||dialog.querySelector<HTMLElement>("[aria-current='date']")||dialog.querySelector<HTMLElement>(".rc-nav button"))?.focus({preventScroll:true});
    return ()=>{
      window.removeEventListener("keydown",escape,true);
      if(dialog.open)dialog.close();
      if(triggerRef.current?.isConnected)triggerRef.current.focus({preventScroll:true});
    };
  },[open]);
  return <div className="min-w-0">
    <button type="button" ref={triggerRef} aria-label={`${label}: ${display}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id:undefined}
      className={auditTrigger(open)}
      onClick={()=>{setView({year:start.year,month:start.month});setManualDate(value);setManualError(false);backdropDown.current=false;setOpen(true);}}>
      <span className="flex min-w-0 items-center gap-2"><CalendarDays size={17} className="shrink-0"/><span className="truncate tabular-nums text-white">{display}</span></span><AuditChevron open={open}/>
    </button>
    {open&&createPortal(<dialog id={id} ref={dialogRef} className="aif-audit-date-dialog" aria-labelledby={`${id}-title`} aria-modal="true"
      onCancel={event=>{event.preventDefault();setOpen(false);}}
      onPointerDown={event=>{backdropDown.current=event.target===event.currentTarget;}}
      onClick={event=>{event.stopPropagation();if(event.target===event.currentTarget&&backdropDown.current)setOpen(false);backdropDown.current=false;}}>
      <style>{AUDIT_CALENDAR_MODAL_CSS}</style>
      <div className="rc-header"><span className="rc-mark"><CalendarDays size={23}/></span><div className="rc-title"><h2 id={`${id}-title`}>{label}</h2><p>Válaszd ki a szűrés dátumát.</p></div><button type="button" className="rc-close" aria-label="Naptár bezárása" onClick={()=>setOpen(false)}><X size={20}/></button></div>
      <div className="rc-body">
        <div className="rc-nav"><button type="button" aria-label="Előző hónap" onClick={()=>shift(-1)}><ChevronLeft size={22}/></button><p className="rc-month" aria-live="polite">{view.year}. {AUDIT_MONTHS[view.month]}</p><button type="button" aria-label="Következő hónap" onClick={()=>shift(1)}><ChevronRight size={22}/></button></div>
        <div className="rc-grid">{AUDIT_WEEKDAYS.map((day,i)=><span key={day} className="rc-weekday" data-weekend={i>=5}>{day}</span>)}{auditMonthDays(view.year,view.month).map(d=><button key={d.iso} type="button" aria-label={d.iso} aria-pressed={d.iso===value} aria-current={d.iso===today?"date":undefined} data-outside={!d.inMonth} data-weekend={d.weekend} className="rc-day" onClick={()=>choose(d.iso)}>{d.day}{d.iso===today?<span className="rc-dot"/>:null}</button>)}</div>
        <form className="rc-manual" onSubmit={event=>{event.preventDefault();const iso=auditManualIso(manualDate);if(iso)choose(iso);else setManualError(true);}}>
          <label htmlFor={`${id}-manual`}>Dátum kézi megadása</label><div className="rc-input-row"><input id={`${id}-manual`} aria-invalid={manualError} placeholder="ÉÉÉÉ.HH.NN." value={manualDate} onChange={event=>{setManualDate(event.target.value);setManualError(false);}} maxLength={14}/><button type="submit" className="rc-button rc-primary" aria-label="Beírt dátum alkalmazása"><Check size={17}/> OK</button></div>
          {manualError?<p role="alert" className="rc-error">Adj meg érvényes dátumot (ÉÉÉÉ.HH.NN.).</p>:null}
        </form>
        <div className="rc-footer"><button type="button" className="rc-button rc-clear" onClick={()=>choose("")}><X size={15}/> Törlés</button><button type="button" className="rc-button" onClick={()=>setOpen(false)}>Mégse</button><button type="button" className="rc-button rc-primary" onClick={()=>choose(today)}><CalendarDays size={17}/> Ma</button></div>
      </div>
    </dialog>,document.body)}
  </div>;
}

function AuditTimePicker({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}) {
  const pop=useAuditPopup(230,280);
  const [hour,setHour]=useState(value.slice(0,2));const [minute,setMinute]=useState(value.slice(3,5));
  const values=(n:number)=>Array.from({length:n},(_,i)=>auditPad(i));
  useEffect(()=>{if(pop.open){const menu=pop.menuRef.current;menu?.querySelectorAll<HTMLElement>("[data-chosen='true']").forEach(el=>{const parent=el.parentElement;if(parent)parent.scrollTop=Math.max(0,el.offsetTop-parent.offsetTop-parent.clientHeight/2+el.clientHeight/2);});menu?.querySelector<HTMLElement>("[data-chosen='true']")?.focus({preventScroll:true});}},[pop.open]);
  return <div className="w-[112px] min-w-0"><button type="button" ref={pop.triggerRef} aria-label={`${label}: ${value}`} aria-haspopup="dialog" aria-expanded={pop.open} aria-controls={pop.open?pop.id:undefined} className={auditTrigger(pop.open)} onClick={()=>{if(pop.open)pop.close();else{setHour(value.slice(0,2));setMinute(value.slice(3,5));pop.show();}}}><Clock3 size={14} className="shrink-0 text-[#9be9e5]"/><span className="tabular-nums">{value}</span><AuditChevron open={pop.open}/></button>
  {pop.open&&pop.position?createPortal(<div id={pop.id} ref={pop.menuRef} role="dialog" aria-label={label} style={auditPopupStyle(pop.position)} className={auditPopup}><div className="flex items-center justify-between gap-2 px-1 pb-2"><span className="text-[10px] text-white/[0.85]">{label}</span><span className="text-sm tabular-nums text-[#bff8f5]">{hour}:{minute}</span></div><div className="grid grid-cols-2 gap-2">{[{name:"Óra",items:values(24),value:hour,set:setHour},{name:"Perc",items:values(60),value:minute,set:setMinute}].map(c=><div key={c.name}><p className="mb-1 text-center text-[10px] text-white/[0.85]">{c.name}</p><div className="relative max-h-[156px] space-y-1 overflow-y-auto overscroll-contain rounded-lg bg-[#354153] p-1 [scrollbar-width:thin] [scrollbar-color:#7bd7d4_#354153]">{c.items.map(v=><button key={v} type="button" aria-label={`${c.name}: ${v}`} aria-pressed={v===c.value} data-chosen={v===c.value} className={`block h-8 w-full rounded-md text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9be9e5] ${v===c.value?"bg-[#2a8d8b] text-white":"text-white/[0.85] hover:bg-[#3a4a61]"}`} onClick={()=>c.set(v)}>{v}</button>)}</div></div>)}</div><div className="mt-2 flex justify-end gap-2 border-t border-white/[0.12] pt-2"><button type="button" className={auditSmallBtn} onClick={()=>pop.close(true)}>Mégse</button><button type="button" className={`${auditSmallBtn} bg-[#2a8d8b] text-white`} onClick={()=>{onChange(`${hour}:${minute}`);pop.close(true);}}>OK</button></div></div>,document.body):null}</div>;
}

export default function AllInSecurityAudit({apiBase="/api",scope}:{apiBase?:string;scope:string}){
  const api=apiBase.replace(/\/+$/,"");const [tab,setTab]=useState<Tab>("sessions");const [overview,setOverview]=useState<Overview|null>(null);
  const [events,setEvents]=useState<AuditEvent[]>([]);const [sessions,setSessions]=useState<AuditSession[]>([]);const [groups,setGroups]=useState<AuditGroup[]>([]);
  const [openGroup,setOpenGroup]=useState<string|null>(null);const [groupOffset,setGroupOffset]=useState(0);const [groupMore,setGroupMore]=useState(false);const [groupBusy,setGroupBusy]=useState(false);const [groupError,setGroupError]=useState("");const [devices,setDevices]=useState<AuditDevice[]>([]);
  const [pageTotals,setPageTotals]=useState<Array<{page:string;opens:number;active_seconds:number;visible_seconds:number}>>([]);const [outside,setOutside]=useState(false);const [workStart,setWorkStart]=useState("09:00");const [workEnd,setWorkEnd]=useState("18:00");
  const [role,setRole]=useState("");const [type,setType]=useState("");const [query,setQuery]=useState("");const [q,setQ]=useState("");const [from,setFrom]=useState("");const [to,setTo]=useState("");const [sunday,setSunday]=useState(false);const [unknown,setUnknown]=useState(false);const [active,setActive]=useState(false);const [sessionId,setSessionId]=useState("");const [deviceId,setDeviceId]=useState("");const [offset,setOffset]=useState(0);const [hasMore,setHasMore]=useState(false);const [reload,setReload]=useState(0);const [busy,setBusy]=useState(true);const [error,setError]=useState("");const [healthError,setHealthError]=useState("");
  const [edit,setEdit]=useState<AuditDevice|null>(null);const [editLabel,setEditLabel]=useState("");const [editCategory,setEditCategory]=useState("unknown");const [editLocation,setEditLocation]=useState("");const [saving,setSaving]=useState(false);const [editError,setEditError]=useState("");const [expanded,setExpanded]=useState<string|null>(null);const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{const c=new AbortController();setHealthError("");void request<Overview>(api,scope,"/overview",{signal:c.signal}).then(d=>{if(!c.signal.aborted)setOverview(d);}).catch(e=>{if(!c.signal.aborted){setOverview(null);setHealthError(e.message);}});return()=>c.abort();},[api,scope,reload]);
  useEffect(()=>{const c=new AbortController();setBusy(true);setError("");setExpanded(null);const p=new URLSearchParams({offset:String(offset),limit:"50"});if(q)p.set("q",q);if(tab!=="devices"&&role)p.set("role",role);if(tab==="events"){if(type)p.set("type",type);if(from)p.set("from",from);if(to)p.set("to",to);if(sunday)p.set("sunday","1");if(outside&&workStart<workEnd){p.set("outside","1");p.set("workStart",workStart);p.set("workEnd",workEnd);}if(unknown)p.set("unknown","1");if(sessionId)p.set("sessionId",sessionId);}if(tab==="sessions"&&active)p.set("active","1");if(deviceId)p.set("deviceId",deviceId);
    void request<{items:unknown[];hasMore:boolean;pageTotals?:typeof pageTotals}>(api,scope,`/${tab==="sessions"?"session-groups":tab}?${p}`,{signal:c.signal}).then(data=>{if(c.signal.aborted)return;if(tab==="events")setEvents((data.items as AuditEvent[]).filter(e=>Object.prototype.hasOwnProperty.call(EVENT_NAMES,e.event_type)));if(tab==="sessions")setGroups(data.items as AuditGroup[]);if(tab==="devices")setDevices(data.items as AuditDevice[]);setHasMore(data.hasMore);setPageTotals(data.pageTotals||[]);}).catch(e=>{if(!c.signal.aborted){setError(e.message);setEvents([]);setGroups([]);setSessions([]);setDevices([]);setHasMore(false);setPageTotals([]);}}).finally(()=>{if(!c.signal.aborted)setBusy(false);});return()=>c.abort();},[api,scope,tab,role,type,q,from,to,sunday,outside,workStart,workEnd,unknown,active,sessionId,deviceId,offset,reload]);
  useEffect(()=>{if(!edit)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!saving)setEdit(null);};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[edit,saving]);
  // Server-side grouping occurs before pagination. Detail rows are fetched only
  // for the selected credential; every real session remains individually inspectable.
  useEffect(()=>{setOpenGroup(null);setGroupOffset(0);},[tab,q,role,active,deviceId,offset]);
  useEffect(()=>{
    setSessions([]);setGroupMore(false);setGroupError("");
    if(tab!=="sessions"||!openGroup){setGroupBusy(false);return;}
    const c=new AbortController();setGroupBusy(true);
    const p=new URLSearchParams({credentialId:openGroup,offset:String(groupOffset),limit:"50"});
    if(deviceId)p.set("deviceId",deviceId);if(q)p.set("q",q);if(role)p.set("role",role);
    void request<{items:AuditSession[];hasMore:boolean}>(api,scope,`/sessions?${p}`,{signal:c.signal}).then(d=>{if(!c.signal.aborted){setSessions(d.items);setGroupMore(d.hasMore);}}).catch(e=>{if(!c.signal.aborted)setGroupError(e.message);}).finally(()=>{if(!c.signal.aborted)setGroupBusy(false);});
    return ()=>c.abort();
  },[api,scope,tab,openGroup,groupOffset,deviceId,q,role,reload]);
  function toggleGroup(id:string){setSessions([]);setGroupOffset(0);setOpenGroup(old=>old===id?null:id);}
  function switchTab(next:Tab){setTab(next);setOffset(0);setSessionId("");setDeviceId("");setQ("");setQuery("");}
  function inspectSession(id:string){setTab("events");setSessionId(id);setDeviceId("");setRole("");setType("");setQ("");setQuery("");setFrom("");setTo("");setSunday(false);setOutside(false);setUnknown(false);setOffset(0);}
  function inspectDevice(id:string){setTab("sessions");setDeviceId(id);setSessionId("");setRole("");setActive(false);setQ("");setQuery("");setOffset(0);}
  function editDevice(item:AuditDevice){setEdit(item);setEditLabel(item.label||"");setEditCategory(effectiveCategory(item.category,item.label));setEditLocation(item.location_label||"");setEditError("");}
  async function saveDevice(){if(!edit||saving)return;setSaving(true);setEditError("");try{await request(api,scope,`/devices/${encodeURIComponent(edit.id)}`,{method:"PATCH",body:JSON.stringify({label:editLabel,category:effectiveCategory(editCategory,editLabel),locationLabel:editLocation})});if(alive.current){setEdit(null);setReload(x=>x+1);}}catch(e){if(alive.current)setEditError(e instanceof Error?e.message:"A mentés nem sikerült.");}finally{if(alive.current)setSaving(false);}}
  const health=overview?.health;const counts=overview?.counts;const size=tab==="events"?events.length:tab==="sessions"?groups.length:devices.length;
  const logWarning = Boolean(health && (!health.ready || health.failedWrites || health.droppedEvents));
  const logActive = Boolean(health?.ready && !logWarning && !healthError);
  return <div className="aif-security-audit-v41 min-h-screen overflow-x-hidden bg-[#505b6b] px-3 pb-8 pt-0 text-white font-normal sm:px-4 sm:py-5"><div className="mx-auto w-full min-w-0 max-w-[1500px] space-y-3 sm:space-y-4">
    <style>{AUDIT_SURFACE_CSS}</style>
    <header className="aif-audit-header sticky top-0 z-40 -mx-3 border-b border-white/[0.12] bg-[#596473] px-3 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] shadow-[0_14px_34px_rgba(15,23,42,0.28)] backdrop-blur-xl sm:top-2 sm:mx-0 sm:rounded-2xl sm:border sm:border-white/[0.20] sm:px-4 sm:py-3">
      <div className="flex flex-wrap items-center gap-3 sm:hidden">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#8ce7e2]/[0.34] bg-[#2a8d8b]/[0.22] text-[#d7fffd]"><ShieldCheck className="h-5 w-5"/></span>
        <div className="min-w-0 flex-1"><div className="text-[9px] uppercase tracking-[0.16em] text-[#bff8f5]">AllInFashion</div><h1 className="mt-0.5 text-lg leading-tight text-white">Biztonsági napló</h1>{logActive?<p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#a0ffce]"><span className="h-1.5 w-1.5 rounded-full bg-[#48e09c]"/>Naplózás aktív</p>:null}</div>
        <div className="flex shrink-0 items-center gap-1.5"><button type="button" className={iconBtn} aria-label="Frissítés" title="Frissítés" onClick={()=>setReload(x=>x+1)} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy?"animate-spin":""}`}/></button><button type="button" className={iconBtn} aria-label="Felhasználók" title="Felhasználók" onClick={()=>{window.location.hash="#allinusers";}}><ArrowLeft className="h-4 w-4"/></button></div>
      </div>
      <div className="hidden flex-wrap items-center gap-3 sm:flex">
        <div className="flex min-w-[250px] items-center gap-3 border-l-4 border-[#7bd7d4]/[0.70] pl-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#7bd7d4]/[0.30] bg-[#2a8d8b]/[0.18] text-[#d7fffd]"><ShieldCheck className="h-5 w-5" /></span>
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#cffffd]/[0.65]">AllInFashion</div>
            <h1 className="mt-0.5 text-xl leading-tight">Biztonsági napló</h1>
            <div className="mt-0.5 text-[11px] text-white/[0.78]">Belépések, megnyitott oldalak, eszközök</div>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          {logActive?<span className="mr-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200/[0.25] bg-emerald-500/[0.12] px-2.5 py-1 text-[11px] text-emerald-50"><span className="h-2 w-2 rounded-full bg-[#48e09c]"/>Naplózás aktív</span>:null}
          <Button className={btnSoft} type="button" onClick={()=>setReload(x=>x+1)} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy?"animate-spin":""}`}/> Frissítés</Button>
          <Button className={btn} type="button" onClick={()=>{window.location.hash="#allinusers";}}><ArrowLeft className="h-4 w-4"/> Felhasználók</Button>
        </div>
      </div>
    </header>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6"><Stat tone="teal" label="Naplózott érvényes munkamenet" value={counts?.valid_sessions} icon={UsersRound}/><Stat tone="teal" label="Jelzett aktivitás · 2 perc" value={counts?.recently_active} icon={Clock3}/><Stat tone="green" label="Ismert eszköz" value={counts?.known_devices} icon={Monitor}/><Stat tone="amber" label="Ismeretlen eszköz" value={counts?.unknown_devices} icon={Laptop}/><Stat tone="red" label="Sikertelen belépés · 30 nap" value={counts?.failed_logins} icon={LockKeyhole}/><Stat tone="amber" label="Párhuzamos belépés · 30 nap" value={counts?.parallel_logins} icon={ShieldAlert}/></div>
    {(counts?.unobserved_auth_sessions??0)>0?<div role="status" className="rounded-xl border border-amber-200/[0.25] bg-amber-500/[0.12] px-4 py-2.5 text-xs text-amber-100">{counts?.unobserved_auth_sessions} érvényes, de nem naplóhoz kapcsolt hitelesítési munkamenet. Ezek eszköze és felhasználói aktivitása nem igazolt; nem jelennek meg hamis aktív felhasználóként.</div>:null}
    {healthError?<div role="alert" className="rounded-2xl border border-amber-200/[0.38] bg-amber-500/[0.12] px-4 py-3 text-sm text-amber-100">{healthError}</div>:null}
    {logWarning&&health?<div role="alert" className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200/[0.30] bg-amber-500/[0.12] px-4 py-3 text-sm text-[#ffebbb]"><ShieldAlert size={18}/><span>{!health.ready?"A naplózás nem áll készen. ":"Naplózási figyelmeztetés: "}{health.failedWrites||health.droppedEvents?`${health.failedWrites} írási hiba, ${health.droppedEvents} eldobott esemény (szerverindítás óta).`:""}{health.queueLength?` · Várakozik: ${health.queueLength}`:""}</span></div>:null}
    <section className="aif-audit-panel overflow-hidden rounded-2xl border border-white/[0.14] bg-[#566170] shadow-sm"><div className="aif-audit-panel-head flex flex-wrap items-center gap-2 rounded-t-2xl border-b border-white/[0.12] bg-[#404a5b] px-4 py-3">{([['sessions','Munkamenetek',UsersRound],['events','Eseménynapló',History],['devices','Eszközök',Monitor]] as const).map(([id,label,Icon])=><button key={id} type="button" className={tab===id?primary:btnSoft} onClick={()=>switchTab(id)}><Icon size={16}/>{label}</button>)}</div>
      <div className="aif-audit-filters space-y-3 border-b border-white/[0.12] p-3 sm:p-4"><div className="flex flex-wrap items-end gap-2"><div className="min-w-[180px] flex-1"><p className="mb-1 text-[10px] uppercase tracking-wider text-white/[0.85]">Keresés</p><form className="flex gap-1" onSubmit={e=>{e.preventDefault();setQ(query.trim());setOffset(0);}}><input aria-label="Napló keresése" value={query} onChange={e=>setQuery(e.target.value)} className={field} maxLength={120} placeholder="Név, eszköz, termék…"/><button className={btn} type="submit" aria-label="Keresés"><Search size={16}/></button></form></div>{tab!=="devices"?<div className="min-w-[145px] flex-1"><p className="mb-1 text-[10px] uppercase tracking-wider text-white/[0.85]">Szerepkör</p><AuditSelect label="Szerepkör" value={role} onChange={v=>{setRole(v);setOffset(0);}} options={[{value:"",label:"Mindenki"},{value:"admin",label:"Admin"},{value:"shop",label:"Eladók / helyszínek"}]}/></div>:null}{tab==="events"?<><div className="min-w-[185px] flex-1"><p className="mb-1 text-[10px] uppercase tracking-wider text-white/[0.85]">Esemény</p><AuditSelect label="Esemény" value={type} onChange={v=>{setType(v);setOffset(0);}} options={[{value:"",label:"Minden esemény"},...Object.entries(EVENT_NAMES).map(([value,label])=>({value,label}))]}/></div><div className="grid w-full grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:w-auto sm:min-w-[350px]"><div className="min-w-0"><p className="mb-1 text-[10px] uppercase tracking-wider text-white/[0.85]">Ettől</p><AuditDatePicker label="Ettől" value={from} onChange={v=>{setFrom(v);setOffset(0);}}/></div><div className="min-w-0"><p className="mb-1 text-[10px] uppercase tracking-wider text-white/[0.85]">Eddig</p><AuditDatePicker label="Eddig" value={to} onChange={v=>{setTo(v);setOffset(0);}}/></div></div></>:null}</div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-white/[0.85]"><Filter size={15} className="text-[#9be9e5]"/>{tab==="events"?<><label className="inline-flex items-center gap-2"><input type="checkbox" checked={sunday} onChange={e=>{setSunday(e.target.checked);setOffset(0);}} className="accent-[#2a8d8b]"/>Csak vasárnap</label><label className="inline-flex items-center gap-2"><input type="checkbox" checked={outside} onChange={e=>{setOutside(e.target.checked);setOffset(0);}} className="accent-[#2a8d8b]"/>A megadott idősávon kívül</label>{outside?<div className="flex flex-wrap items-center gap-1"><AuditTimePicker label="Idősáv kezdete" value={workStart} onChange={v=>{setWorkStart(v);setOffset(0);}}/> <span>–</span> <AuditTimePicker label="Idősáv vége" value={workEnd} onChange={v=>{setWorkEnd(v);setOffset(0);}}/>{workStart>=workEnd?<span className="text-amber-100">Hibás idősáv</span>:null}</div>:null}<label className="inline-flex items-center gap-2"><input type="checkbox" checked={unknown} onChange={e=>{setUnknown(e.target.checked);setOffset(0);}} className="accent-[#2a8d8b]"/>Ismeretlen eszköz</label></>:null}{tab==="sessions"?<label className="inline-flex items-center gap-2"><input type="checkbox" checked={active} onChange={e=>{setActive(e.target.checked);setOffset(0);}} className="accent-[#2a8d8b]"/>Csak jelenleg érvényes hozzáférések</label>:null}{sessionId||deviceId?<button className={btn} onClick={()=>{setSessionId("");setDeviceId("");setOffset(0);}}><X size={14}/>{sessionId?"Munkamenet-szűrés":"Eszközszűrés"} törlése</button>:null}<button className="ml-auto text-[#bff8f5] underline-offset-2 hover:underline" onClick={()=>{setRole("");setType("");setFrom("");setTo("");setSunday(false);setOutside(false);setUnknown(false);setActive(false);setSessionId("");setDeviceId("");setQ("");setQuery("");setOffset(0);}}>Szűrők törlése</button></div></div>
      <div className="p-3 sm:p-4">{tab==="events"&&sessionId&&!busy&&!error&&pageTotals.length?<section className="mb-3 rounded-2xl border border-[#9be9e5]/[0.23] bg-[#2a8d8b]/[0.13] p-3"><p className="mb-2 text-sm text-[#d7fffd]">Munkamenet oldalbontása · teljes megfigyelt időszak (legfeljebb 30 nap)</p><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{pageTotals.map(p=><div key={p.page} className="aif-audit-row rounded-xl border border-white/[0.12] bg-[#505b6b] p-2.5"><p className="text-xs text-white">{pageName(p.page)} · {p.opens} megnyitás</p><p className="mt-1 text-[11px] text-white/[0.85]">Látható: {duration(Number(p.visible_seconds)||0)} · Aktív: {duration(Number(p.active_seconds)||0)}</p></div>)}</div></section>:null}{error?<div role="alert" className="rounded-xl border border-rose-200/[0.35] bg-rose-950/[0.20] p-3 text-sm text-rose-100">{error}</div>:busy?<div className="grid min-h-48 place-items-center text-sm text-white/[0.85]"><span className="inline-flex items-center gap-2"><RefreshCw size={18} className="animate-spin"/>Napló betöltése…</span></div>:!size?<div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-white/[0.16] text-sm text-white/[0.85]">Nincs találat a kiválasztott nézetben.</div> :tab==="sessions"?<div className="space-y-2"><p className="px-1 pb-1 text-[11px] text-white/[0.85]">Hozzáférésenként egy sor. A részletekben minden korábbi munkamenet megmarad (30 nap). A zöld jelzés érvényes belépést jelent, nem igazolt jelenlétet.</p><div className="aif-audit-table overflow-hidden rounded-2xl border border-white/[0.12] bg-[#505b6b]"><div className="aif-audit-table-head hidden gap-3 bg-[#303a4c] px-3.5 py-2.5 text-[10px] uppercase tracking-[0.08em] text-white/[0.80] md:grid md:grid-cols-[minmax(170px,1fr)_minmax(145px,.8fr)_minmax(155px,1fr)_18px]"><span>Felhasználó</span><span>Állapot</span><span>Munkamenet</span><span/></div>{groups.map(g=>{const open=openGroup===g.credential_id;return <section key={g.credential_id} className="aif-audit-group overflow-hidden border-t border-white/[0.10]"><button type="button" aria-expanded={open} onClick={()=>toggleGroup(g.credential_id)} className="grid w-full gap-3 p-3.5 text-left hover:bg-white/[0.035] md:grid-cols-[minmax(170px,1fr)_minmax(145px,.8fr)_minmax(155px,1fr)_18px] sm:items-center"><div className="flex min-w-0 items-center gap-3"><span className="aif-audit-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#7bd7d4]/[0.24] bg-[#42636a] text-[#d7fffd]"><UsersRound size={19}/></span><div className="min-w-0"><p className="truncate text-[15px] text-white">{g.actor}</p><p className="mt-0.5 truncate text-[11px] text-white/[0.85]">{g.role==="admin"?"ADMIN · közös hozzáférés":shop(g.shop_id)} · {g.device_label||"Ismeretlen eszköz"}{g.active_device_count>1?` + ${g.active_device_count-1} eszköz`:""}</p></div></div><div className="text-xs"><p className={g.active_count>1?"text-amber-200":g.active_count?"aif-audit-status-active font-medium":"aif-audit-status-idle"}><span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${g.active_count>1?"bg-amber-300":g.active_count?"bg-[#48e09c]":"bg-slate-400"}`}/>{g.active_count>1?`${g.active_count} érvényes munkamenet`:g.active_count?"Bejelentkezve":"Nincs érvényes munkamenet"}</p><p className="mt-1 text-[11px] text-white/[0.85]">{g.session_count} munkamenet a nézetben · {g.active_device_count} érvényes eszköz</p></div><div className="text-xs"><p className="text-white/[0.85]">{g.active_count?"Legutóbbi érvényes belépés":"Legutóbbi belépés"}</p><p className="mt-1 tabular-nums text-white/[0.85]">{fmt(g.started_at)}</p><p className="mt-1 text-[11px] text-white/[0.85]">{g.active_count?`Utolsó aktivitás: ${fmt(g.last_activity_at)}`:`${END_NAMES[g.end_reason||""]||"Nem érvényes"}${g.ended_at?` · ${fmt(g.ended_at)}`:""}`}</p></div><ChevronDown size={18} className={`justify-self-end text-[#9be9e5] transition ${open?"rotate-180":""}`}/></button>{open?<div className="aif-audit-detail space-y-2 border-t border-white/[0.12] bg-[#485464] p-3"><p className="px-1 text-[11px] text-white/[0.85]">Munkamenet-előzmények · minden lezárási ok megőrizve</p>{groupError?<p role="alert" className="text-xs text-[#ffd0cd]">{groupError}</p>:groupBusy?<p className="py-4 text-center text-xs text-white/[0.85]">Előzmények betöltése…</p>:sessions.length?sessions.map(s=><article key={s.id} className="aif-audit-row grid gap-3 rounded-xl border border-white/[0.12] bg-[#505b6b] p-3 lg:grid-cols-[minmax(130px,.7fr)_minmax(170px,1fr)_minmax(200px,1fr)_auto] lg:items-center"><div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#9be9e5]/[0.24] text-[#bff8f5]"><DeviceIcon type={s.device_type}/></span><div className="min-w-0"><p className="break-words text-sm">{s.actor}</p><p className="mt-1 text-[11px] text-white/[0.85]">{s.role==="admin"?"ADMIN":shop(s.shop_id)} · {s.device_label||"Ismeretlen eszköz"}</p><p className="mt-1 text-[10px] text-white/[0.85]">{s.os} · {s.browser} · {category(s.device_category,s.device_label)}</p></div></div><div className="text-xs"><p className="text-white/[0.85]">{s.origin==="existing"?"Korábban indult":"Belépés"}</p><p className="mt-1 tabular-nums">{fmt(s.started_at)}</p><p className="mt-1 text-white/[0.85]">Utolsó aktivitás: {fmt(s.last_activity_at)}</p>{s.origin==="existing"?<p className="mt-1 text-[10px] text-amber-100/[0.70]">Naplózás kezdete: {fmt(s.observed_at)}</p>:null}</div><div className="text-xs"><p className={s.valid?"text-[#a0ffce]":"text-white/[0.85]"}>{s.valid?"Érvényes munkamenet":END_NAMES[s.end_reason||""]||"Nem érvényes / ellenőrzés alatt"}</p>{s.ended_at?<p className="mt-1 text-white/[0.85]">{fmt(s.ended_at)}</p>:null}<p className="mt-1 text-white/[0.85]">IP: {s.ip||"–"} · {s.ip_source==="socket_peer"?"proxy is lehet":""}</p><p className="mt-1 text-white/[0.85]">Látható idő: {duration(Number(s.estimated_visible_seconds)||0)}</p><p className="mt-1 text-white/[0.85]">Becsült aktív idő: {duration(Number(s.estimated_active_seconds)||0)}</p></div><div className="flex flex-wrap gap-2"><button className={primary} onClick={()=>inspectSession(s.id)}><Eye size={14}/> Események</button>{s.device_id?<button className={btn} onClick={()=>{switchTab("devices");setDeviceId(s.device_id!);}}><Monitor size={14}/> Eszközök</button>:null}</div></article>):<p className="py-3 text-xs text-white/[0.85]">Nincs megjeleníthető munkamenet.</p>}{!groupBusy&&!groupError&&(groupOffset>0||groupMore)?<div className="flex justify-end gap-2"><button className={btn} disabled={groupOffset===0} onClick={()=>setGroupOffset(n=>Math.max(0,n-50))}>Előző</button><button className={btn} disabled={!groupMore} onClick={()=>setGroupOffset(n=>n+50)}>Következő</button></div>:null}</div>:null}</section>;})}</div></div>:tab==="events"?<div className="space-y-2">{events.map(e=>{const warning=["login_failed","parallel_login","product_search_error","product_search_empty"].includes(e.event_type);const open=expanded===String(e.id);return <article key={e.id} className={`overflow-hidden rounded-2xl border ${e.event_type==="login_failed"||e.event_type==="product_search_error"?"aif-audit-row-error border-[#E21C2A]/[0.80] bg-[#60414a]":warning?"aif-audit-row-warning border-amber-200/[0.30] bg-[#60543f]":"aif-audit-row border-white/[0.12] bg-[#505b6b]"}`}><button type="button" aria-expanded={open} onClick={()=>setExpanded(open?null:String(e.id))} className="grid w-full gap-2 p-3 text-left lg:grid-cols-[180px_minmax(130px,.7fr)_minmax(180px,1fr)_minmax(130px,.7fr)_auto] sm:items-center"><div className="text-xs tabular-nums text-white/[0.85]">{fmt(e.happened_at)}<p className="mt-1 text-[10px] text-white/[0.85]">{e.role==="admin"?"ADMIN":shop(e.shop_id)}</p></div><div className="min-w-0"><p className="break-words text-sm">{e.actor||"Nem azonosított"}</p><p className="mt-1 text-[10px] text-white/[0.85]">{e.device_label||"Ismeretlen eszköz"}</p></div><div className="min-w-0"><p className={`break-words text-[15px] leading-5 ${e.event_type==="login_failed"||e.event_type==="product_search_error"?"inline-flex rounded-md bg-[#E21C2A] px-2 py-0.5 text-white font-medium":e.event_type==="login_success"?"text-[#a0ffce]":warning?"text-amber-100":"text-[#d7fffd]"}`}>{e.event_type==="page_open"&&e.page?pageName(e.page):eventName(e.event_type)}</p>{e.event_type==="page_open"&&e.page?<p className="mt-1 text-[10px] text-white/[0.85]">Oldal megnyitása</p>:null}{e.search_term||e.result_count!=null?<p className="mt-1 break-words text-xs text-white/[0.80]">{e.search_term||"Keresés"}{e.result_count!=null?` · ${e.result_count} találat`:""}{e.details?.source==="warehouse_browser_result"?" · raktári találat (böngészőjelzés)":e.details?.source==="product_lookup"?" · szerveres keresés":""}</p>:null}</div><div className="text-xs text-white/[0.85]">{e.active_seconds!=null?`Látható: ${e.visible_seconds??0} mp · aktív: ${e.active_seconds} mp`:e.event_type.startsWith("session_end")?END_NAMES[String(e.details?.reason)]||"Munkamenet vége":e.ip_source==="socket_peer"?"Proxy IP · nem igazolt":e.ip||"–"}</div><ChevronRight size={17} className={`text-[#9be9e5] transition ${open?"rotate-90":""}`}/></button>{open?<div className="aif-audit-detail space-y-2 border-t border-white/[0.12] bg-[#485464] p-3 text-xs text-white/[0.85]"><div className="flex flex-wrap gap-x-5 gap-y-2"><span>IP: {e.ip||"–"}</span><span>IP-forrás: {e.ip_source||"–"}</span><span>Hozzáférés: {e.credential_id||"Nem igazolt"}</span></div>{e.event_type==="login_failed"?<p>{e.details?.reason==="invalid_or_disabled"?"Hibás vagy inaktív hozzáférés.":e.details?.reason==="ambiguous"?"Nem egyértelmű hozzáférés.":e.details?.reason==="server_error"?"Belépés szerverhiba miatt nem sikerült.":"Sikertelen belépési kísérlet."}</p>:null}{e.event_type.startsWith("session_end")?<p>{END_NAMES[String(e.details?.reason)]||"A munkamenet lezárult."}</p>:null}{e.event_type==="parallel_login"&&Array.isArray(e.details?.otherSessions)?<div className="space-y-1"><p>Másik érvényes munkamenet (nem bizonyít egyidejű használatot):</p>{(e.details.otherSessions as Array<{label?:string;recentlyActive?:boolean}>).map((other,i)=><p key={i} className="text-[#d7fffd]">{other.label||"Ismeretlen eszköz"} · {other.recentlyActive?"Nemrég aktív":"Aktivitás nem igazolt"}</p>)}</div>:null}{e.event_type==="device_classified"?<p>{String(e.details?.label||e.device_label||"Eszköz")} · {category(String(e.details?.category||e.device_category||"unknown"),e.device_label)}</p>:null}<div className="flex flex-wrap gap-2">{e.session_id?<button className={btn} onClick={()=>inspectSession(e.session_id!)}>Teljes munkamenet</button>:null}{e.device_id?<button className={btn} onClick={()=>inspectDevice(e.device_id!)}>Eszköz munkamenetei</button>:null}</div></div>:null}</article>;})}</div>:<div className="grid gap-2 lg:grid-cols-2">{devices.map(d=><article key={d.id} className="aif-audit-row rounded-2xl border border-white/[0.12] bg-[#505b6b] p-3.5"><div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#9be9e5]/[0.25] text-[#bff8f5]"><DeviceIcon type={d.device_type}/></span><div className="min-w-0 flex-1"><p className="break-words text-sm">{d.label||"Ismeretlen eszköz"}</p><p className={`mt-1 text-xs ${effectiveCategory(d.category,d.label)==="unknown"?"text-amber-100":"text-[#bff8f5]"}`}>{category(d.category,d.label)}{d.location_label?` · ${d.location_label}`:""}</p><p className="mt-1 text-[11px] text-white/[0.85]">{d.os} · {d.browser} · {d.device_type}</p></div></div><div className="mt-3 grid gap-1 border-t border-white/[0.12] pt-2 text-xs text-white/[0.85]"><p>Első észlelés: {fmt(d.first_seen_at)}</p><p>Utolsó észlelés: {fmt(d.last_seen_at)}</p><p>Utolsó IP: {d.last_ip||"–"}</p><p className="break-all text-[10px] text-white/[0.85]">Azonosító: {d.id}</p></div><div className="mt-3 flex flex-wrap gap-2"><button className={primary} onClick={()=>editDevice(d)}>Elnevezés / besorolás</button><button className={btn} onClick={()=>inspectDevice(d.id)}>Munkamenetek</button></div></article>)}</div>}
      {!busy&&!error&&size>0?<div className="mt-3 flex items-center justify-end gap-2 text-xs text-white/[0.85]"><button className={btn} disabled={offset===0} onClick={()=>setOffset(x=>Math.max(0,x-50))}><ChevronLeft size={16}/> Előző</button><span>{offset+1}–{offset+size}</span><button className={btn} disabled={!hasMore} onClick={()=>setOffset(x=>x+50)}>Következő <ChevronRight size={16}/></button></div>:null}</div></section>
    <details className="px-2 text-xs text-white/[0.85]"><summary className="w-fit cursor-pointer hover:text-white">A napló értelmezése</summary><p className="mt-2 max-w-[1050px] text-xs leading-5 text-white/[0.85]">Csak a megnyitott alkalmazásoldalak és kijelölt biztonsági, termékkeresési események jelennek meg. A szerveres és a böngésző által jelzett raktári találatok külön forrásúak; a böngészőjelzés nem szerveroldali találatbizonyíték. Egyik sem bizonyítja a felhasználó szándékát. A böngészőből becsült látható és aktív idő nem jelenléti ív; a rövid látogatások és párhuzamos fülek miatt alulszámlálhat. Az eszközbesorolás nem fizikai helybizonyíték és nem tiltás. Az ismeretlen vagy munkaidőn kívüli használat önmagában nem visszaélés. ADMIN: közös hozzáférés, a személy nem állapítható meg biztosan.</p>{health?<p className="mt-2 text-xs leading-5 text-white/[0.85]">Megőrzés: {health.retentionDays} nap. {health.ipMode==="socket_peer"?"Az IP-cím közvetítő szerverhez is tartozhat; a tényleges kliens IP-je nem igazolt.":"IP-forrás: "+health.ipMode}</p>:null}</details>
  </div>{edit?<div className="fixed inset-0 z-[800] grid place-items-center bg-slate-950/[0.65] p-3 backdrop-blur-md" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setEdit(null);}}><section role="dialog" aria-modal="true" aria-label="Eszköz besorolása" className="w-full max-w-[520px] overflow-hidden rounded-[24px] border border-white/[0.18] bg-[#404a5b] shadow-2xl"><header className="flex items-center justify-between gap-3 border-b border-white/[0.12] bg-[#404a5b] p-4"><h2 className="text-lg">Eszköz besorolása</h2><button className={btn} disabled={saving} onClick={()=>setEdit(null)} aria-label="Bezárás"><X size={16}/></button></header><form onSubmit={e=>{e.preventDefault();void saveDevice();}}><div className="space-y-3 p-4"><label className="block text-xs text-white/[0.85]">Eszköz neve<input className={`${field} mt-1`} autoFocus maxLength={80} value={editLabel} onChange={e=>{const label=e.target.value;setEditLabel(label);if(label.trim()&&editCategory==="unknown")setEditCategory("other");else if(!label.trim()&&editCategory==="other")setEditCategory("unknown");}} placeholder="Pl. Csíkszereda · kassza PC"/></label><div><p className="mb-1 text-xs text-white/[0.85]">Besorolás</p><AuditSelect label="Besorolás" value={effectiveCategory(editCategory,editLabel)} onChange={setEditCategory} disabled={saving} options={Object.entries(CATEGORY).filter(([value])=>!editLabel.trim()||value!=="unknown").map(([value,label])=>({value,label}))}/></div><label className="block text-xs text-white/[0.85]">Helyszín / rendeltetés<input className={`${field} mt-1`} value={editLocation} maxLength={80} onChange={e=>setEditLocation(e.target.value)} placeholder="Pl. Kézdivásárhely"/></label><p className="text-[11px] text-white/[0.85]">A megnevezett böngésző automatikusan ismert eszköz. A pontos rendeltetés külön választható. A megnevezés nem módosít jogosultságot.</p>{editError?<p role="alert" className="text-sm text-rose-100">{editError}</p>:null}</div><footer className="flex justify-end gap-2 border-t border-white/[0.12] p-4"><button type="button" className={btn} disabled={saving} onClick={()=>setEdit(null)}>Mégse</button><button type="submit" className={primary} disabled={saving||(editCategory!=="unknown"&&!editLabel.trim())}>{saving?"Mentés…":"Mentés"}</button></footer></form></section></div>:null}</div>;
}
