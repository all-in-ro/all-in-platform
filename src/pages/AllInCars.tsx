import React, { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  CalendarDays,
  PlusCircle,
  Save,
  RefreshCcw,
  Bell,
  AlertTriangle,
  Search,
  LayoutList,
  LayoutGrid,
  X,
  ChevronDown,
  ChevronUp,
  Edit,
  Trash2,
  CarFront,
  CheckCircle2,
  Home,
  WalletCards,
} from "lucide-react";

import AllInCarsMobile from "./AllInCarsMobile";
import AllInDatePicker from "../components/AllInDatePicker";

/* ---------- Types ---------- */
type Car = {
  id?: number;
  photo_url?: string;
  plate?: string;
  make_model?: string;
  itp_date?: string;
  itp_years?: number;   // 1 vagy 2 év
  itp_months?: number;  // backend fallback (12 vagy 24)
  rca_date?: string;
  casco_start?: string;
  casco_months?: number;
  rovinieta_start?: string;
  rovinieta_months?: number;
  parking_start?: string;
  parking_months?: number;
  vin?: string;
  civ?: string;
  color?: string;
  engine_cc?: number;
  power_kw?: number;
  total_mass?: number;
  fuel?: string;
  year?: number;
};

// IMPORTANT: default to same-origin so session cookies work (Render/Cloudflare).
// If VITE_API_BASE is set, it can override this.
const API = (import.meta as any).env?.VITE_API_BASE || "/api";

// R2 upload endpoint tipikusan admin-vedelemmel fut (401 ha nincs megfelelo fejlec).
// Frontenden env-bol vesszuk, ugyanugy mint a tobbi admin oldal.
const ADMIN_SECRET = (import.meta as any).env?.VITE_ADMIN_SECRET || "";

/* ---------- Helpers ---------- */
function normalizeItpYearsLike(obj: any): number {
  const c = obj || {};
  const candidates = [
    Number(c.itp_years),
    Number(c.itp_months) ? Number(c.itp_months) / 12 : undefined,
    Number((c as any).itp_valid_years),
    Number((c as any).itp_interval_years),
    Number((c as any).itp_period_years),
    Number((c as any).years_itp),
    Number((c as any).itpValidityYears),
  ].filter((x) => Number.isFinite(x as any) && Number(x) !== 0);
  const y = candidates.length ? Math.round(Number(candidates[0] as any)) : 1;
  return y <= 0 ? 1 : y > 5 ? 2 : y; // clamp weird values to 1..2 for biztonság
}

function daysLeft(fromISO: string | undefined, years = 0, months = 0): number | null {
  if (!fromISO) return null;
  const start = new Date(fromISO + "T00:00:00");
  if (Number.isNaN(start.getTime())) return null;
  const expiry = new Date(start);
  if (years) expiry.setFullYear(expiry.getFullYear() + years);
  if (months) expiry.setMonth(expiry.getMonth() + months);
  const today = new Date();
  const ms = expiry.getTime() - new Date(today.toDateString()).getTime();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

type Level = "expired" | "soon" | "ok" | "unknown";

const levelFor = (d: number | null): Level =>
  d == null ? "unknown" : d < 0 ? "expired" : d <= 5 ? "soon" : "ok";

const kwToCp = (kw?: number) => (kw ? Math.round(kw * 1.341) : 0);

function justDate(s?: string | null): string | undefined {
  if (!s) return undefined;
  return String(s).slice(0, 10);
}

function cleanForSave(car: any): any {
  const payload: any = {};
  const copy = { ...car };

  // Normalize date-only strings and allow clearing to NULL
  const dateKeys = ["itp_date","rca_date","casco_start","rovinieta_start","parking_start"];
  for (const dk of dateKeys) {
    const val = justDate((copy as any)[dk]);
    if (val) {
      payload[dk] = val;
    } else {
      payload[dk] = null; // explicit wipe on server
    }
  }

  // Coerce numeric fields and copy non-empty scalars
  for (const [k, v] of Object.entries(copy)) {
    if (dateKeys.includes(k)) continue; // already handled above
    if (v === "" || v == null) continue;
    if (["engine_cc","power_kw","total_mass","year","casco_months","rovinieta_months","parking_months","itp_years","itp_months"].includes(k)) {
      const n = Number(v);
      if (!Number.isFinite(n)) continue;
      payload[k] = n;
    } else {
      payload[k] = v;
    }
  }
  // Default itp_years
  if (payload.itp_years == null || payload.itp_years === 0) payload.itp_years = 1;
  // Fallback: küldjük itp_months-t is, ha a backend azt várja
  if (payload.itp_years != null && payload.itp_months == null) {
    const y = Number(payload.itp_years) || 1;
    payload.itp_months = y * 12;
  }
  // Extra mezőnevek a makacs backendekhez
  if (payload.itp_years != null) {
    const y = Number(payload.itp_years) || 1;
    payload.itp_valid_years = y;
    payload.itp_interval_years = y;
    payload.itp_period_years = y;
    payload.years_itp = y;
    payload.itpValidityYears = y;
  }
  return payload;
}

function datePickerLabel(value?: string | null) {
  const iso = justDate(value);
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${y}. ${m}. ${d}.`;
}

async function fetchJSON(url: string, init?: RequestInit) {
  const r = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    credentials: init?.credentials ?? "include",
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const ct = r.headers.get("content-type") || "";
  if (!ct.includes("json")) return null as any;
  return await r.json();
}

async function uploadToR2(file: File): Promise<string> {
  // Backend upload (CUPE-style): frontend POST -> backend -> R2 (API TOKEN).
  const fd = new FormData();
  fd.append("file", file);

  const r = await fetch(`${API}/uploads/r2`, {
    method: "POST",
    headers: ADMIN_SECRET ? { "x-admin-secret": ADMIN_SECRET } : undefined,
    body: fd,
    credentials: "include",
  });

  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`Feltöltés sikertelen (HTTP ${r.status}) ${t}`.slice(0, 300));
  }

  const j = await r.json().catch(() => null as any);
  const url = j?.url || j?.publicUrl || j?.public_url;
  if (!url) throw new Error("Nincs url a feltöltés válaszában.");
  return String(url);
}

async function listCars(): Promise<Car[]> {
  const data = await fetchJSON(`${API}/cars`);
  const rows = Array.isArray(data) ? data : data?.rows;
  if (!Array.isArray(rows)) throw new Error("Érvénytelen járműlista érkezett a szervertől.");
  return rows.map((r: Car) => ({ ...r, itp_years: normalizeItpYearsLike(r) }));
}

async function createCar(car: Car): Promise<Car | null> {
  try {
    return await fetchJSON(`${API}/cars`, {
      method: "POST",
      body: JSON.stringify(car),
    });
  } catch {
    return null;
  }
}

async function updateCar(id: number, car: Car): Promise<Car | null> {
  try {
    return await fetchJSON(`${API}/cars/${id}`, {
      method: "PATCH",
      body: JSON.stringify(car),
    });
  } catch {
    return null;
  }
}

/* ---------- UI atoms ---------- */
function Chip({ label, days }: { label: string; days: number | null }) {
  const lvl = levelFor(days);
  const description = days == null ? "Nincs adat" : days < 0 ? `${Math.abs(days)} napja lejárt` : days === 0 ? "Ma jár le" : `${days} nap`;
  return <div className={`aif-car-chip aif-car-chip-${lvl}`} title={`${label}: ${description}`}><span className="aif-car-chip-dot" /> <span>{description}</span></div>;
}

function Kpi({ title, value, hint, tone = "", icon: Icon }: {
  title: string; value: string; hint?: string; tone?: string; icon: React.ComponentType<{ className?: string }>;
}) {
  return <div className={`aif-car-kpi ${tone}`}><div className="flex items-center justify-between gap-3"><span className="text-[12px] text-white/85">{title}</span><Icon className="h-5 w-5 shrink-0" /></div><div className="mt-2 text-[26px] leading-none tabular-nums text-white">{value}</div>{hint && <div className="mt-2 text-[11px] text-white/80">{hint}</div>}</div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid min-w-0 content-start gap-1">
      <span className="text-xs text-white/85">
        {label}
      </span>
      {children}
    </label>
  );
}

/* ---------- Views ---------- */
const DOCS = [
  { key: "itp", label: "ITP", date: "itp_date" },
  { key: "rca", label: "RCA", date: "rca_date" },
  { key: "cas", label: "Casco", date: "casco_start" },
  { key: "rov", label: "Rovigneta", date: "rovinieta_start" },
  { key: "park", label: "Parkolás", date: "parking_start" },
] as const;

function vehicleExpiry(car: any, key: typeof DOCS[number]["key"]) {
  const doc = DOCS.find(d => d.key === key)!;
  const iso = justDate(car[doc.date]);
  if (!iso) return "—";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  // Match the existing daysLeft calculation, do not introduce a second validity rule.
  if (key === "itp") date.setFullYear(date.getFullYear() + normalizeItpYearsLike(car));
  else if (key === "rca") date.setFullYear(date.getFullYear() + 1);
  else date.setMonth(date.getMonth() + Number(car[key === "cas" ? "casco_months" : key === "rov" ? "rovinieta_months" : "parking_months"] || 0));
  return `${date.getFullYear()}. ${String(date.getMonth() + 1).padStart(2,"0")}. ${String(date.getDate()).padStart(2,"0")}.`;
}

function VehicleIdentity({ car }: { car: any }) {
  return <div className="flex min-w-0 items-center gap-3"><div className="aif-car-photo">{car.photo_url ? <img src={car.photo_url} alt={`${car.plate || "Jármű"} képe`} className="h-full w-full object-contain p-1.5" /> : <CarFront className="h-7 w-7 text-[#52677a]" />}</div><div className="min-w-0"><div className="truncate text-[17px] font-medium tracking-wide text-white">{car.plate || "Ismeretlen"}</div><div className="mt-1 truncate text-[12px] text-white/85">{car.make_model || "—"}</div></div></div>;
}
function VehicleStatus({ car }: { car: any }) {
  const level: Level = car.worst;
  const labels = { expired:"Lejárt okmány", soon:"Közelgő lejárat", ok:"Nincs lejárati riasztás", unknown:"Nincs dátum" };
  return <span className={`aif-car-status aif-car-status-${level}`}><span className="aif-car-chip-dot" />{labels[level]}</span>;
}
function VehicleDocuments({ car }: { car: any }) {
  return <div className="aif-car-doc-grid">{DOCS.map(doc => <div key={doc.key} className="aif-car-document"><span className="text-[11px] font-medium text-white/85">{doc.label}</span><Chip label={doc.label} days={car[doc.key] ?? null} />{car[doc.key] != null && <span className="text-[11px] tabular-nums text-white/75" title="Számított lejárat">{vehicleExpiry(car, doc.key)}</span>}</div>)}</div>;
}
function VehicleDetails({ car }: { car: any }) {
  const facts = [ ["VIN", car.vin], ["CIV", car.civ], ["Szín", car.color], ["Hengerűrtartalom", car.engine_cc == null ? "—" : `${car.engine_cc} cm³`], ["Teljesítmény", car.power_kw ? `${car.power_kw} kW / ${kwToCp(car.power_kw)} CP` : "—"], ["Össztömeg", car.total_mass == null ? "—" : `${car.total_mass} kg`], ["Üzemanyag", car.fuel], ["Gyártási év", car.year], ["Parkolási bérlet", car.parking_start ? `${datePickerLabel(car.parking_start)} · ${car.parking_months || 12} hó` : "—"] ];
  return <div className="aif-car-details-grid">{facts.map(([label,value]) => <div key={String(label)} className="min-w-0"><div className="text-[11px] text-white/75">{label}</div><div className="mt-1 break-words text-[13px] text-white">{value || "—"}</div></div>)}</div>;
}
function EmptyCars({ filtered, onReset, onNew }: { filtered: boolean; onReset: () => void; onNew: () => void }) {
  return <div className="aif-car-empty"><CarFront className="h-8 w-8 text-[#9ee5e2]"/><div className="text-base text-white">{filtered ? "Nincs a szűrésnek megfelelő jármű" : "Még nincs jármű a nyilvántartásban"}</div><button type="button" className="aif-car-btn aif-car-btn-primary" onClick={filtered ? onReset : onNew}>{filtered ? "Szűrők törlése" : "Új jármű"}</button></div>;
}
function BoardView({ rows, onEdit }: { rows: any[]; onEdit: (car:any)=>void }) {
  // One vehicle belongs to exactly one column. Expired takes priority over soon.
  const groups = [
    { key:"expired", title:"Lejárt", Icon:Bell, items:rows.filter(r=>r.hasExpired) },
    { key:"soon", title:"Közelgő, lejárt nélkül", Icon:AlertTriangle, items:rows.filter(r=>!r.hasExpired&&r.hasSoon) },
    { key:"ok", title:"Nincs lejárati riasztás", Icon:CheckCircle2, items:rows.filter(r=>!r.hasExpired&&!r.hasSoon) },
  ];
  return <div className="aif-car-board">{groups.map(({key,title,Icon,items})=><section key={key} className="aif-car-panel overflow-hidden"><div className={`aif-car-board-head aif-car-board-${key}`}><Icon className="h-4 w-4"/><span className="flex-1">{title}</span><span className="tabular-nums">{items.length}</span></div>{items.length ? <div className="grid gap-3 p-3">{items.map(c=><article className="aif-car-board-item" key={String(c.id??c.plate)}><VehicleIdentity car={c}/><VehicleStatus car={c}/><VehicleDocuments car={c}/><button type="button" className="aif-car-btn w-full" onClick={()=>onEdit(c)}><Edit className="h-4 w-4"/> Szerkesztés</button></article>)}</div> : <div className="p-4 text-[12px] text-white/85">Nincs jármű ebben a csoportban.</div>}</section>)}</div>;
}
function ListView({ rows, onEdit, deletingId, onDelete }: {rows:any[];onEdit:(car:any)=>void;deletingId:number|null;onDelete:(id?:number)=>void;}) {
  const [expanded,setExpanded]=useState<Record<string,boolean>>({});
  return <div className="aif-car-panel overflow-hidden"><div className="aif-car-panel-heading"><div className="flex items-center gap-2"><CarFront className="h-4 w-4 text-[#b3efeb]"/><span>Járműállomány</span></div><span className="text-[12px] text-white/80">{rows.length} jármű</span></div><div className="grid gap-2.5 p-3">{rows.map(c=>{
    const key=String(c.id??c.plate), open=Boolean(expanded[key]);
    return <article key={key} className="aif-car-row"><div className="aif-car-row-main"><div className="grid gap-2"><VehicleIdentity car={c}/><VehicleStatus car={c}/></div><VehicleDocuments car={c}/><div className="aif-car-row-actions"><button type="button" className="aif-car-btn" onClick={()=>onEdit(c)} disabled={deletingId===Number(c.id)}><Edit className="h-4 w-4"/> Szerkesztés</button><button type="button" className="aif-car-btn" aria-expanded={open} onClick={()=>setExpanded(old=>({...old,[key]:!open}))}>{open?"Bezárás":"Részletek"}{open?<ChevronUp className="h-4 w-4"/>:<ChevronDown className="h-4 w-4"/>}</button></div></div>{open&&<div className="aif-car-details"><VehicleDetails car={c}/><div className="mt-3 flex justify-end"><button type="button" className="aif-car-btn aif-car-btn-danger" disabled={deletingId===Number(c.id)} onClick={()=>onDelete(Number(c.id))}><Trash2 className="h-4 w-4"/>{deletingId===Number(c.id)?"Törlés…":"Törlés"}</button></div></div>}</article>;
  })}</div></div>;
}

const CARS_UI_CSS = `
.aif-cars-page { background:#4b5362; color:#fff; }
.aif-cars-page .aif-car-header h1 {color:#ffffff!important;}
.aif-cars-page *, .aif-car-form * { box-sizing:border-box; }
.aif-cars-page .aif-car-header {background:#596473;border:1px solid rgba(224,235,246,.23);box-shadow:0 8px 22px rgba(15,23,42,.16);}
.aif-car-kpi { min-width:0; border:1px solid #718092; border-radius:17px; background:#465262; padding:15px 17px; color:#bfe4e6; }
.aif-car-kpi-teal { background:#386363; border-color:#70a3a3; color:#d5fffa; }
.aif-car-kpi-soon { background:#66552e; border-color:#f6ca3c; color:#ffe9a7; }
.aif-car-kpi-expired { background:#E21C2A; border-color:#f1777e; color:#fff; }
.aif-car-panel {border:1px solid #768494;border-radius:17px;background:#515e6e;box-shadow:0 5px 15px rgba(22,31,43,.12);min-width:0;}
.aif-car-panel-heading {display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;background:#404a5b;border-bottom:1px solid #697789;font-size:14px;color:#fff;}
.aif-car-btn { display:inline-flex; align-items:center; justify-content:center; gap:7px; height:36px; min-height:36px; max-height:36px; border:1px solid #79899a; border-radius:10px; padding:0 12px; background:#354153; color:#fff; font:inherit; font-size:12px; font-weight:400; line-height:1; white-space:nowrap; cursor:pointer; transition:background-color .15s,border-color .15s; }
.aif-car-btn:hover:not(:disabled) {background:#43536a;border-color:#9bb8c9;}
.aif-car-btn:disabled {background:#535e6c;color:#d0d6df;border-color:#7b8795;cursor:not-allowed;opacity:.72;}
.aif-car-btn-primary {background:#2a8d8b;border-color:#6fbbb8;}
.aif-car-btn-primary:hover:not(:disabled) {background:#319c99;}
.aif-car-btn-danger {background:#E21C2A;border-color:#ff8c90;}
.aif-car-btn-danger:hover:not(:disabled) {background:#C91522;}
.aif-car-toolbar {display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px;}
.aif-car-toolbar .aif-car-btn {height:40px;min-height:40px;max-height:40px;}
.aif-car-search {position:relative;flex:1;min-width:200px;max-width:440px;}
.aif-car-search input {width:100%;height:40px;background:#3f4959;border:1px solid #788899;border-radius:10px;color:#fff;padding:0 12px 0 36px;font-size:13px;outline:none;}
.aif-car-search input::placeholder {color:#c6d0dc;}
.aif-car-filter {height:40px;display:inline-flex;align-items:center;gap:8px;white-space:nowrap;padding:0 12px;border:1px solid #788899;border-radius:10px;background:#465262;color:white;font-size:12px;cursor:pointer;}
.aif-car-toggle {display:flex;align-items:center;height:40px;gap:3px;padding:3px;border:1px solid #788899;border-radius:10px;background:#354153;}
.aif-car-toggle button {height:32px;min-width:72px;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:7px;border:0;padding:0 10px;color:#dce7ef;background:transparent;font-size:12px;cursor:pointer;}
.aif-car-toggle button[aria-pressed=true] {background:#2a8d8b;color:white;}
.aif-car-row {border:1px solid #77889a;border-radius:13px;overflow:hidden;background:#485667;}
.aif-car-row-main {display:grid;grid-template-columns:minmax(178px,1.15fr) minmax(0,3.8fr) auto;align-items:center;gap:16px;padding:15px;}
.aif-car-photo {width:72px;height:53px;display:flex;align-items:center;justify-content:center;flex:none;border-radius:10px;overflow:hidden;background:#fff;border:1px solid #d5e0e8;}
.aif-car-doc-grid {display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px;min-width:0;}
.aif-car-document {display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;}
.aif-car-chip {display:inline-flex;align-items:center;gap:5px;border:1px solid transparent;min-height:24px;padding:3px 7px;border-radius:7px;font-size:11px;line-height:1.3;font-variant-numeric:tabular-nums;}
.aif-car-chip-dot {display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;flex:none;}
.aif-car-chip-ok,.aif-car-status-ok {background:#305e60;color:#d0fff2;border-color:#689b99;}
.aif-car-chip-soon,.aif-car-status-soon {background:#f6ca3c;color:#352b13;border-color:#f6ca3c;}
.aif-car-chip-expired,.aif-car-status-expired {background:#E21C2A;color:white;border-color:#f67e87;}
.aif-car-chip-unknown,.aif-car-status-unknown {background:#394757;color:#d4dde7;border-color:#718092;}
.aif-car-status {width:fit-content;display:inline-flex;align-items:center;gap:6px;font-size:11px;padding:4px 8px;border:1px solid;border-radius:7px;}
.aif-car-row-actions {display:flex;flex-direction:column;gap:6px;align-items:stretch;}
.aif-car-details {background:#404a5b;border-top:1px solid #718092;padding:15px;}
.aif-car-details-grid {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px 18px;}
.aif-car-board {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:start;}
.aif-car-board-head {display:flex;align-items:center;gap:9px;padding:12px 14px;font-size:13px;border-bottom:1px solid #788899;}
.aif-car-board-expired {background:#E21C2A;color:#fff;}
.aif-car-board-soon {background:#f6ca3c;color:#352b13;}
.aif-car-board-ok {background:#386363;color:#e5fff9;}
.aif-car-board-item {display:grid;gap:12px;padding:13px;background:#485667;border:1px solid #788899;border-radius:13px;}
.aif-car-board-item .aif-car-doc-grid {grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
.aif-car-empty {display:grid;justify-items:center;gap:12px;padding:36px 16px;background:#515e6e;border-radius:17px;border:1px solid #768494;text-align:center;}
.aif-car-btn:focus-visible,.aif-car-toggle button:focus-visible,.aif-car-search input:focus-visible,.aif-car-form input:focus-visible,.aif-car-form select:focus-visible {outline:2px solid #8ce7e2;outline-offset:2px;}
.aif-car-form {position:fixed;inset:0;margin:auto;padding:0;width:min(940px,calc(100vw - 28px));max-width:calc(100vw - 28px);max-height:calc(100vh - 28px);max-height:calc(100dvh - 28px);height:fit-content;overflow:auto;overscroll-behavior:contain;color:white;background:#515e6e;border:1px solid #899bad;border-radius:20px;box-shadow:0 24px 80px #14213088;}
.aif-car-form::backdrop {background:rgba(22,34,48,.46);backdrop-filter:blur(7px);}
.aif-car-form .aif-car-form-heading {position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#285c60;border-bottom:1px solid #76a3a4;padding:14px 18px;color:white;}
.aif-car-form .aif-car-form-section {margin-top:5px;border-bottom:1px solid #82909f;padding:6px 0;font-size:12px;color:#d8f6f5;letter-spacing:.035em;text-transform:uppercase;}
.aif-car-form input:not([type=file]),.aif-car-form select {height:40px;min-height:40px;width:100%;min-width:0;background:#3f4959!important;color:#fff!important;border:1px solid #788899!important;border-radius:10px;}
.aif-car-form input::placeholder {color:#c6d0dc!important;}
.aif-car-form .allin-select {color-scheme:dark;font-size:13px;}
.aif-car-form input:not([type=file]) {padding:0 12px;font-size:13px;}
.aif-car-itp-grid {display:grid;grid-template-columns:minmax(0,1fr) 100px;align-items:start;gap:8px;}
.aif-car-form-footer {position:sticky;bottom:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:9px;background:#404a5b;border-top:1px solid #778899;padding:13px 18px;}
@media(max-width:1180px){.aif-car-row-main{grid-template-columns:minmax(0,1fr) auto;gap:12px;}.aif-car-row-main>.aif-car-doc-grid{grid-row:2;grid-column:1/-1;}.aif-car-details-grid{grid-template-columns:repeat(3,minmax(0,1fr));}}
@media(max-width:850px){.aif-car-board{grid-template-columns:1fr;}.aif-car-row-main>.aif-car-doc-grid{grid-template-columns:repeat(3,minmax(0,1fr));}.aif-car-form .aif-car-form-heading{padding:10px 12px;}.aif-car-form-footer{padding:10px 12px;}}
`;

/* ---------- Main ---------- */
function AllInCarsDesktop() {
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>("");
  const [msg, setMsg] = useState<string>("");

  const [photoEdit, setPhotoEdit] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoUploadErr, setPhotoUploadErr] = useState<string>("");

  const [q, setQ] = useState("");
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [view, setView] = useState<"list" | "board">("list");
  const [loadError, setLoadError] = useState("");
  const formDialogRef = useRef<HTMLDialogElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const saveLock = useRef(false);

  const [showForm, setShowForm] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Styled confirm/info modal (copied in spirit from AllInUsers)
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTitle, setConfirmTitle] = useState("");
  const [confirmMsg, setConfirmMsg] = useState("");
  const [confirmVariant, setConfirmVariant] = useState<"confirm" | "info">("confirm");
  const [confirmAction, setConfirmAction] = useState<null | { kind: "delete"; id: number }>(null);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen]);

  const defaultForm: Car = {
    photo_url: "",
    plate: "",
    make_model: "",
    itp_date: "",
    itp_years: 1, // default 1 év
    rca_date: "",
    casco_start: "",
    casco_months: 12,
    rovinieta_start: "",
    rovinieta_months: 12,
    parking_start: "",
    parking_months: 12,
    vin: "",
    civ: "",
    color: "",
    engine_cc: undefined,
    power_kw: undefined,
    total_mass: undefined,
    fuel: "",
    year: undefined,
  };
  const [form, setForm] = useState<Car>({ ...defaultForm });
  const canSave = Boolean(form.plate?.trim()) && !saving && !photoUploading;
  const closeCarForm = () => {
    if (saveLock.current || photoUploading) return;
    setShowForm(false); setForm({ ...defaultForm }); setError("");
    setPhotoEdit(false); setPhotoUploadErr("");
  };
  const openNewCar = () => {
    if (saveLock.current || photoUploading) return;
    setForm({ ...defaultForm }); setError(""); setPhotoEdit(false); setPhotoUploadErr(""); setShowForm(true);
  };
  const openEditCar = (car: Car) => {
    if (saveLock.current || photoUploading) return;
    setForm({ ...car, itp_date: justDate(car.itp_date), itp_years: normalizeItpYearsLike(car), rca_date: justDate(car.rca_date), casco_start: justDate(car.casco_start), rovinieta_start: justDate(car.rovinieta_start), parking_start: justDate(car.parking_start), parking_months: Number(car.parking_months || 12) });
    setError(""); setPhotoEdit(false); setPhotoUploadErr(""); setShowForm(true);
  };
  useEffect(() => {
    if (!showForm) return;
    const dialog = formDialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { if (dialog.open) dialog.close(); document.body.style.overflow = old; };
  }, [showForm]);
  const refreshCars = async () => {
    setLoading(true); setLoadError("");
    try { setCars(await listCars()); }
    catch (e: any) { setLoadError(String(e?.message || "A járművek nem tölthetők be.")); }
    finally { setLoading(false); }
  };

  const itpDays = useMemo(
    () => daysLeft(form.itp_date || undefined, form.itp_years || 1, 0),
    [form.itp_date, form.itp_years]
  );
  const rcaDays = useMemo(
    () => daysLeft(form.rca_date || undefined, 1, 0),
    [form.rca_date]
  );
  const cascoDays = useMemo(
    () => daysLeft(form.casco_start || undefined, 0, form.casco_months || 0),
    [form.casco_start, form.casco_months]
  );
  const roviDays = useMemo(
    () => daysLeft(form.rovinieta_start || undefined, 0, form.rovinieta_months || 0),
    [form.rovinieta_start, form.rovinieta_months]
  );

  const parkingDays = useMemo(
    () => daysLeft(form.parking_start || undefined, 0, form.parking_months || 0),
    [form.parking_start, form.parking_months]
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listCars()
      .then((rows) => {
        if (!alive) return;
        setCars(rows || []);
      })
      .catch((e) => { if (alive) setLoadError(String(e?.message || "A járművek nem tölthetők be.")); })
      .finally(() => { if (alive) setLoading(false); });
    return () => {
      alive = false;
    };
  }, []);

  const onChange = <K extends keyof Car>(key: K, value: Car[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function onPhotoPick(file: File) {
    if (!file) return;
    setPhotoUploadErr("");
    setPhotoUploading(true);
    try {
      const url = await uploadToR2(file);
      setForm((f) => ({ ...f, photo_url: url }));
      setPhotoEdit(false);
    } catch (e: any) {
      setPhotoUploadErr(e?.message || "Képfeltöltés sikertelen.");
    } finally {
      setPhotoUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saveLock.current || !canSave) return;
    saveLock.current = true; setSaving(true); setError("");
    try {
      const payload = cleanForSave(form);
      const saved = form.id ? await updateCar(form.id, payload) : await createCar(payload);
      if (!saved) { setError("A mentés nem sikerült. A beírt adatok megmaradtak."); return; }
      setForm({ ...defaultForm }); setPhotoEdit(false); setPhotoUploadErr(""); setShowForm(false);
      setMsg("A jármű sikeresen elmentve.");
      await refreshCars();
    } finally { saveLock.current = false; setSaving(false); }
  }

  async function deleteCar(id?: number) {
    if (!id || !Number.isFinite(id)) {
      setConfirmVariant("info");
      setConfirmTitle("Hiba");
      setConfirmMsg("Nincs azonosító ehhez a sorhoz, nem tudom törölni.");
      setConfirmAction(null);
      setConfirmOpen(true);
      return;
    }

    setConfirmVariant("confirm");
    setConfirmTitle("Végleges törlés");
    setConfirmMsg("Biztos törlöd? Ez nem visszavonható.");
    setConfirmAction({ kind: "delete", id });
    setConfirmOpen(true);
  }

  async function runConfirm() {
    const a = confirmAction;
    setConfirmOpen(false);
    setConfirmAction(null);
    if (!a) return;
    if (a.kind !== "delete") return;

    setMsg("");
    try {
      setDeletingId(a.id);
      const url = `${API}/cars/${a.id}`;
      let r = await fetch(url, { method: "DELETE", credentials: "include" });
      if (r.status === 204 || r.ok) {
        setCars(current => current.filter(c => c.id !== a.id));
        setMsg("Törölve.");
        await refreshCars();
        return;
      }
      if (r.status === 405 || r.status === 404) {
        r = await fetch(url, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ _action: "delete" }),
        });
        if (r.ok) {
          setCars(current => current.filter(c => c.id !== a.id));
          setMsg("Törölve.");
          await refreshCars();
          return;
        }
      }
      const txt = await r.text().catch(() => "");
      throw new Error(`HTTP ${r.status} ${txt}`);
    } catch (e: any) {
      console.error(e);
      setConfirmVariant("info");
      setConfirmTitle("Törlés sikertelen");
      setConfirmMsg(String(e?.message || "ismeretlen hiba"));
      setConfirmAction(null);
      setConfirmOpen(true);
    } finally {
      setDeletingId(null);
    }
  }

  /* ---------- Derived ---------- */
  const enriched = useMemo(() => {
    return (cars || []).map((c) => {
      const years = normalizeItpYearsLike(c);
      const itp = daysLeft(justDate(c.itp_date), years || 1, 0);
      const rca = daysLeft(justDate(c.rca_date), 1, 0);
      const cas = daysLeft(justDate(c.casco_start), 0, c.casco_months || 0);
      const rov = daysLeft(justDate(c.rovinieta_start), 0, c.rovinieta_months || 0);
      const park = daysLeft(justDate(c.parking_start), 0, c.parking_months || 0);
      const minDays = Math.min(...[itp, rca, cas, rov, park].map((v) => (v == null ? 9999 : v)));
      const worst = levelFor(
        [itp, rca, cas, rov, park].reduce<null | number>((acc, v) => {
          const n = v == null ? null : v;
          if (acc == null) return n;
          if (n == null) return acc;
          return Math.min(acc, n);
        }, null)
      );
      const hasExpired = [itp, rca, cas, rov, park].some((v) => v != null && v < 0);
      const hasSoon = [itp, rca, cas, rov, park].some((v) => v != null && v >= 0 && v <= 5);
      return { ...c, itp, rca, cas, rov, park, minDays, worst, hasExpired, hasSoon };
    });
  }, [cars]);

  const metrics = useMemo(() => {
    const total = enriched.length;
    const soon = enriched.filter((x) => x.hasSoon).length;
    const expired = enriched.filter((x) => x.hasExpired).length;
    return { total, soon, expired };
  }, [enriched]);

  const filtered = useMemo(() => {
    let arr = [...enriched];
    if (alertsOnly) arr = arr.filter((x) => x.worst === "soon" || x.worst === "expired");
    if (q.trim()) {
      const qq = q.trim().toLowerCase();
      arr = arr.filter(
        (x) =>
          (x.plate || "").toLowerCase().includes(qq) ||
          (x.make_model || "").toLowerCase().includes(qq) ||
          (x.vin || "").toLowerCase().includes(qq)
      );
    }
    // Üzemanyag + rendezés szűrők direkt kivéve (fölösleges a napi használathoz)
    arr.sort((a, b) => a.minDays - b.minDays);
    return arr;
  }, [enriched, q, alertsOnly]);

  return (
    <div className="aif-cars-page min-h-screen px-3 py-4 text-white font-normal sm:px-4 sm:py-5">
      <style>{CARS_UI_CSS}</style>
      <div className="mx-auto w-full max-w-[1500px] space-y-3 sm:space-y-4">
        <header className="aif-car-header sticky top-2 z-40 rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex min-w-[250px] items-center gap-3 border-l-4 border-[#7bd7d4]/70 pl-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#7bd7d4]/30 bg-[#2a8d8b]/18 text-[#d7fffd]"><CarFront className="h-5 w-5"/></span>
              <div><div className="text-[10px] uppercase tracking-[0.18em] text-[#cffffd]/65">AllInFashion</div><h1 className="mt-0.5 text-xl leading-tight !text-white" style={{color:"#ffffff"}}>Járművek</h1><div className="mt-0.5 text-[11px] text-white/85">Járműtörzs, okmányok és lejáratok kezelése</div></div>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
              <button type="button" className="aif-car-btn" onClick={()=>{window.location.hash="#admincarexpenses";}}><WalletCards className="h-4 w-4"/> Kiadások</button>
              <button type="button" className="aif-car-btn aif-car-btn-primary" onClick={openNewCar}><PlusCircle className="h-4 w-4"/> Új jármű</button>
              <button type="button" className="aif-car-btn" onClick={()=>{window.location.hash="#allin";}}><Home className="h-4 w-4"/> Kezdőlap</button>
            </div>
          </div>
        </header>
        {msg&&<div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-[#70a3a3] bg-[#386363] px-4 py-3 text-sm text-white"><span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4"/>{msg}</span><button type="button" aria-label="Értesítés bezárása" onClick={()=>setMsg("")}><X className="h-4 w-4"/></button></div>}
        {loadError&&<div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ff8c90] bg-[#783e48] px-4 py-3 text-sm">A járműlista frissítése nem sikerült: {loadError}<button type="button" className="aif-car-btn" onClick={()=>void refreshCars()} disabled={loading}>Újrapróbálás</button></div>}
        <main className="space-y-3 sm:space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <Kpi title="Összes jármű" value={loading&&!cars.length?"…":loadError&&!cars.length?"—":String(metrics.total)} hint="Nyilvántartott jármű" icon={CarFront} tone="aif-car-kpi-teal"/>
            <Kpi title="Közelgő lejárat" value={loading&&!cars.length?"…":loadError&&!cars.length?"—":String(metrics.soon)} hint="Legalább egy 0–5 napos lejárat" icon={AlertTriangle} tone={metrics.soon>0?"aif-car-kpi-soon":""}/>
            <Kpi title="Lejárt" value={loading&&!cars.length?"…":loadError&&!cars.length?"—":String(metrics.expired)} hint="Intézkedést igényel" icon={Bell} tone={metrics.expired>0?"aif-car-kpi-expired":""}/>
          </div>
          <div className="aif-car-panel aif-car-toolbar">
            <div className="aif-car-search"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/75"/><input aria-label="Jármű keresése" placeholder="Keresés rendszám, típus, VIN alapján" value={q} onChange={e=>setQ(e.target.value)}/></div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <label className="aif-car-filter"><input type="checkbox" className="h-4 w-4 accent-[#2a8d8b]" checked={alertsOnly} onChange={e=>setAlertsOnly(e.target.checked)}/> Csak problémás</label>
              <button type="button" className="aif-car-btn" onClick={()=>void refreshCars()} disabled={loading}><RefreshCcw className={`h-4 w-4 ${loading?"animate-spin":""}`}/> Frissítés</button>
              <div className="aif-car-toggle" role="group" aria-label="Nézet"><button type="button" aria-pressed={view==="list"} onClick={()=>setView("list")}><LayoutList className="h-4 w-4"/> Lista</button><button type="button" aria-pressed={view==="board"} onClick={()=>setView("board")}><LayoutGrid className="h-4 w-4"/> Tábla</button></div>
            </div>
          </div>
          {loading&&!cars.length?<div className="aif-car-empty" role="status"><RefreshCcw className="h-6 w-6 animate-spin"/>Járművek betöltése…</div>:loadError&&!cars.length?null:!filtered.length?<EmptyCars filtered={Boolean(q.trim()||alertsOnly)} onReset={()=>{setQ("");setAlertsOnly(false);}} onNew={openNewCar}/>:view==="board"?<BoardView rows={filtered} onEdit={openEditCar}/>:<ListView rows={filtered} onEdit={openEditCar} deletingId={deletingId} onDelete={deleteCar}/>}

        {/* A centered native modal keeps the overview visible but inactive. */}
        {showForm && (
          <dialog ref={formDialogRef} className="aif-car-form" aria-label={form.id ? "Jármű szerkesztése" : "Új jármű"}
            onCancel={event=>{event.preventDefault();closeCarForm();}}>
            <div className="aif-car-form-heading"><div className="flex items-center gap-3"><CarFront className="h-5 w-5"/><div><div className="text-[10px] uppercase tracking-wide text-white/80">Járműtörzs</div><div className="mt-1 text-[17px]">{form.id ? `Jármű szerkesztése · ${form.plate || "—"}` : "Új jármű"}</div></div></div><button type="button" className="aif-car-btn" aria-label="Bezárás" onClick={closeCarForm} disabled={saving||photoUploading}><X className="h-4 w-4"/></button></div>
            <form onSubmit={onSubmit}>
              <fieldset disabled={saving||photoUploading} className="grid min-w-0 grid-cols-2 gap-3 p-4 sm:p-5">
                  <div className="col-span-2 aif-car-form-section">Alapadatok</div>
                  <div className="col-span-2 grid gap-1"><span className="text-xs text-white/85">Fotó</span>
                    <div className="flex items-center gap-3">
                      <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-white shadow-sm">
                        {form.photo_url ? (
                          <img src={form.photo_url} alt={`${form.plate || "Jármű"} előnézet`} className="h-full w-full object-contain p-1.5" />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-[#52677a]">
                            <CarFront className="w-7 h-7" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 grid gap-2">
                        {!form.photo_url || photoEdit ? (
                          <div className="flex items-center gap-2">
                            <input
                              ref={photoInputRef}
                              type="file"
                              accept="image/*"
                              aria-label="Jármű fotó kiválasztása"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) onPhotoPick(f);
                              }}
                              disabled={photoUploading}
                              className="sr-only"
                            />
                            <button type="button" className="aif-car-btn" onClick={()=>photoInputRef.current?.click()} disabled={photoUploading}><PlusCircle className="h-4 w-4"/> Kép kiválasztása</button>
                            {form.photo_url && (
                              <button
                                type="button"
                                className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/14 bg-[#354153] px-3 text-white transition hover:bg-[#3e4d63]"
                                onClick={() => {
                                  setPhotoEdit(false);
                                  setPhotoUploadErr("");
                                }}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="inline-flex h-9 w-fit items-center gap-2 rounded-xl border border-white/14 bg-[#354153] px-3 text-white transition hover:bg-[#3e4d63]"
                            onClick={() => setPhotoEdit(true)}
                            title="Másik kép feltöltése"
                          >
                            <Edit className="w-4 h-4" /> Kép módosítása
                          </button>
                        )}

                        {photoUploading && (
                          <div className="text-[11px] text-white/80">Feltöltés…</div>
                        )}
                        {photoUploadErr && (
                          <div className="text-[11px] text-[#ffb7b7]">{photoUploadErr}</div>
                        )}
                      </div>
                    </div>
                  </div>
                  <Field label="Rendszám">
                    <Input
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      required
                      placeholder="ABC-123"
                      value={form.plate || ""}
                      onChange={(e) =>
                        onChange("plate", e.target.value.toUpperCase())
                      }
                    />
                  </Field>
                  <Field label="Márka / Típus">
                    <Input
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="Volkswagen Passat"
                      value={form.make_model || ""}
                      onChange={(e) => onChange("make_model", e.target.value)}
                    />
                  </Field>

                  {/* ITP: dátum + év select jobbra */}
                  <div className="aif-car-itp-grid">
                    <Field label="ITP dátum">
                      <AllInDatePicker
                        value={form.itp_date || ""}
                        onChange={(value) => onChange("itp_date", value)}
                        label="ITP dátum" disabled={saving || photoUploading}
                      />
                    </Field>
                    <Field label="Érvényesség">
                      <select
                        className="allin-select h-9 rounded-xl border border-white/18 !bg-[#3f4959] px-3 text-white outline-none focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                        value={form.itp_years || 1}
                        onChange={(e) => {
                          const y = Number(e.target.value) || 1;
                          setForm((f) => ({ ...f, itp_years: y, itp_months: y * 12 }));
                        }}
                      >
                        {[1, 2].map((y) => (
                          <option key={y} value={y}>
                            {y} év
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <Field label="RCA dátum">
                    <AllInDatePicker
                      value={form.rca_date || ""}
                      onChange={(value) => onChange("rca_date", value)}
                      label="RCA dátum" disabled={saving || photoUploading}
                    />
                  </Field>


                  <div className="col-span-2 grid grid-cols-2 gap-3 -mt-1 text-[11px] text-white/80">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4" />
                      <span>ITP: {itpDays ?? "-"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4" />
                      <span>RCA: {rcaDays ?? "-"}</span>
                    </div>
                  </div>

                  <div className="col-span-2 aif-car-form-section">
                    Biztosítások, útdíjak és parkolás
                  </div>
                  <Field label="Casco kezdete">
                    <AllInDatePicker
                      value={form.casco_start || ""}
                      onChange={(value) => onChange("casco_start", value)}
                      label="Casco kezdete" disabled={saving || photoUploading}
                    />
                  </Field>
                  <Field label="Casco érvényesség">
                    <select
                      className="allin-select h-9 rounded-xl border border-white/18 !bg-[#3f4959] px-3 text-white outline-none focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      value={form.casco_months || 12}
                      onChange={(e) =>
                        onChange("casco_months", Number(e.target.value))
                      }
                    >
                      {[
                        [1, "Havi"],
                        [3, "Negyedéves"],
                        [6, "Féléves"],
                        [12, "Éves"],
                      ].map(([m, labelText]) => (
                        <option key={m} value={m}>{labelText}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Rovinieta kezdete">
                    <AllInDatePicker
                      value={form.rovinieta_start || ""}
                      onChange={(value) => onChange("rovinieta_start", value)}
                      label="Rovinieta kezdete" disabled={saving || photoUploading}
                    />
                  </Field>
                  <Field label="Rovinieta érvényesség">
                    <select
                      className="allin-select h-9 rounded-xl border border-white/18 !bg-[#3f4959] px-3 text-white outline-none focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      value={form.rovinieta_months || 12}
                      onChange={(e) =>
                        onChange("rovinieta_months", Number(e.target.value))
                      }
                    >
                      {[
                        [1, "Havi"],
                        [12, "Éves"],
                      ].map(([m, labelText]) => (
                        <option key={m} value={m}>{labelText}</option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Parkolási bérlet kezdete">
                    <AllInDatePicker
                      value={form.parking_start || ""}
                      onChange={(value) => onChange("parking_start", value)}
                      label="Parkolási bérlet kezdete" disabled={saving || photoUploading}
                    />
                  </Field>
                  <Field label="Parkolási bérlet érvényesség">
                    <select
                      className="allin-select h-9 rounded-xl border border-white/18 !bg-[#3f4959] px-3 text-white outline-none focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      value={form.parking_months || 12}
                      onChange={(e) => onChange("parking_months", Number(e.target.value))}
                    >
                      {[
                        [1, "Havi"],
                        [3, "Negyedéves"],
                        [6, "Féléves"],
                        [12, "Éves"],
                      ].map(([m, labelText]) => (
                        <option key={m} value={m}>{labelText}</option>
                      ))}
                    </select>
                  </Field>
                  <div className="col-span-2 -mt-1 grid grid-cols-1 gap-2 text-[11px] text-white/80 sm:grid-cols-3">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4" />
                      <span>Casco: {cascoDays ?? "-"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4" />
                      <span>Rovigneta: {roviDays ?? "-"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4" />
                      <span>Parkolás: {parkingDays ?? "-"}</span>
                    </div>
                  </div>

                  <div className="col-span-2 aif-car-form-section">
                    Azonosítók és műszaki
                  </div>
                  <Field label="VIN">
                    <Input
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="WVWZZZ..."
                      value={form.vin || ""}
                      onChange={(e) => onChange("vin", e.target.value.toUpperCase())}
                    />
                  </Field>
                  <Field label="CIV">
                    <Input
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="CIV..."
                      value={form.civ || ""}
                      onChange={(e) => onChange("civ", e.target.value)}
                    />
                  </Field>
                  <Field label="Szín">
                    <Input
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="Fekete"
                      value={form.color || ""}
                      onChange={(e) => onChange("color", e.target.value)}
                    />
                  </Field>
                  <Field label="cm³">
                    <Input
                      type="number"
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="1968"
                      value={form.engine_cc ?? ""}
                      onChange={(e) =>
                        onChange("engine_cc", Number(e.target.value) || undefined)
                      }
                    />
                  </Field>
                  <Field label="kW">
                    <Input
                      type="number"
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="110"
                      value={form.power_kw ?? ""}
                      onChange={(e) =>
                        onChange("power_kw", Number(e.target.value) || undefined)
                      }
                    />
                  </Field>
                  <Field label="Össztömeg (kg)">
                    <Input
                      type="number"
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="2100"
                      value={form.total_mass ?? ""}
                      onChange={(e) =>
                        onChange("total_mass", Number(e.target.value) || undefined)
                      }
                    />
                  </Field>
                  <Field label="Üzemanyag">
                    <Input
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="Benzin / Diesel / Hibrid"
                      value={form.fuel || ""}
                      onChange={(e) => onChange("fuel", e.target.value)}
                    />
                  </Field>
                  <Field label="Gyártási év">
                    <Input
                      type="number"
                      className="rounded-xl border-white/18 !bg-[#3f4959] !text-white placeholder:text-white/36 focus:border-[#7bd7d4]/55 focus:ring-2 focus:ring-[#7bd7d4]/18"
                      placeholder="2018"
                      value={form.year ?? ""}
                      onChange={(e) =>
                        onChange("year", Number(e.target.value) || undefined)
                      }
                    />
                  </Field>

              </fieldset>
              <div className="aif-car-form-footer">
                <div className="mr-auto min-w-0 text-[12px] text-white/85">{error ? <span role="alert" className="text-[#ffb7b7]">{error}</span> : !form.plate?.trim() ? "Add meg a rendszámot a mentéshez." : "Az adatok csak mentéskor kerülnek a nyilvántartásba."}</div>
                <button type="button" className="aif-car-btn" disabled={saving||photoUploading} onClick={closeCarForm}>Mégse</button>
                <button type="submit" className="aif-car-btn aif-car-btn-primary" disabled={!canSave}><Save className="h-4 w-4"/>{saving?"Mentés…":"Mentés"}</button>
              </div>
            </form>
          </dialog>
        )}
      </main>

      {/* Confirm / Info modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[130] grid place-items-center bg-slate-950/78 px-3 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[24px] border border-white/18 bg-[#4b5362] p-5 shadow-2xl">
            <div className="text-white font-medium">{confirmTitle}</div>
            <div className="text-white/70 text-sm mt-2 whitespace-pre-wrap">{confirmMsg}</div>
            <div className="mt-5 flex items-center justify-end gap-2">
              {confirmVariant === "confirm" && (
                <button
                  type="button"
                  className="aif-car-btn"
                  onClick={() => setConfirmOpen(false)}
                >
                  Mégse
                </button>
              )}
              <button
                type="button"
                className={
                  confirmVariant === "confirm"
                    ? "aif-car-btn aif-car-btn-danger"
                    : "aif-car-btn aif-car-btn-primary"
                }
                onClick={confirmVariant === "confirm" ? runConfirm : () => setConfirmOpen(false)}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

/* ====== Auto mobile/desktop switch (cars) ====== */
export const AllInCarsDesktopPage = AllInCarsDesktop;

function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = React.useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia
      ? window.matchMedia(`(max-width: ${breakpoint}px)`).matches
      : window.innerWidth <= breakpoint;
  });

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia ? window.matchMedia(`(max-width: ${breakpoint}px)`) : null;
    const update = () => {
      const v = mq ? mq.matches : window.innerWidth <= breakpoint;
      setIsMobile(v);
    };

    update();
    if (!mq) {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }

    // Safari compatibility
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    // @ts-ignore
    mq.addListener(update);
    // @ts-ignore
    return () => mq.removeListener(update);
  }, [breakpoint]);

  return isMobile;
}

export default function AllInCarsAuto() {
  const isMobile = useIsMobile(768);
  return isMobile ? <AllInCarsMobile /> : <AllInCarsDesktop />;
}
