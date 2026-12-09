import React, { useEffect, useMemo, useRef, useState } from "react";
import { PlusCircle, Save, RefreshCcw, Search, CalendarDays, Wrench, Edit, Trash2, X, CarFront, CheckCircle2, Home, ReceiptText } from "lucide-react";
import AllInDatePicker from "../components/AllInDatePicker";
import AllInCarExpensesMobile from "./AllInCarExpensesMobile";

type Car = { id: number; plate?: string; make_model?: string };
type CarExpense = {
  id?: number; car_id: number | null; date: string; odometer_km?: number | null;
  category?: string; description?: string; cost?: number | null; currency?: string;
  vendor?: string; invoice_no?: string; created_at?: string; updated_at?: string;
};
const API = (import.meta as any).env?.VITE_API_BASE || "/api";
const CATEGORIES = ["Kötelező szerviz", "Olajcsere", "Gumicsere", "Javítás", "Vizsga", "Egyéb"];
const justDate = (s?: string | null) => s ? String(s).slice(0,10) : "";
function localToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone:"Europe/Bucharest",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const get=(type:string)=>parts.find(p=>p.type===type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function dateLabel(s?: string | null) {const iso=justDate(s);return iso?`${iso.slice(0,4)}. ${iso.slice(5,7)}. ${iso.slice(8,10)}.`:"—";}
function validDate(s:string) { if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d=new Date(`${s}T12:00:00Z`);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s; }
const money=(n?:number|null)=>n==null||!Number.isFinite(Number(n))?"—":Number(n).toLocaleString("ro-RO",{minimumFractionDigits:2,maximumFractionDigits:2});
const currency=(v?:string|null)=>String(v||"RON").trim().toUpperCase()||"RON";
const newItem=():CarExpense=>({car_id:null,date:"",odometer_km:null,category:"",description:"",cost:null,currency:"RON",vendor:"",invoice_no:""});
async function fetchJSON(url:string,init?:RequestInit) {
  const r=await fetch(url,{...init,headers:{"Content-Type":"application/json",...(init?.headers||{})},credentials:init?.credentials??"include"});
  if(!r.ok) throw new Error(`HTTP ${r.status}`);
  const body=(r.headers.get("content-type")||"").includes("json")?await r.json():null;
  if(body?.ok===false) throw new Error(String(body.error||body.message||"Sikertelen művelet."));
  return body;
}
async function listCars():Promise<Car[]> {
  const data=await fetchJSON(`${API}/cars`,{cache:"no-store"});
  const rows=Array.isArray(data)?data:data?.rows;
  if(!Array.isArray(rows))throw new Error("Érvénytelen járműlista.");return rows;
}
async function listExpenses(params:{car_id:number|"";date_from:string;date_to:string;category:string}):Promise<CarExpense[]> {
  const qs=new URLSearchParams();Object.entries(params).forEach(([k,v])=>{if(v!=="")qs.set(k,String(v));});
  const data=await fetchJSON(`${API}/car-expenses?${qs}`,{cache:"no-store"});
  const rows=Array.isArray(data)?data:data?.rows;
  if(!Array.isArray(rows))throw new Error("Érvénytelen kiadáslista.");return rows;
}
async function deleteExpense(id:number) {
  const url=`${API}/car-expenses/${id}`;
  let r=await fetch(url,{method:"DELETE",credentials:"include"});
  // Retain the existing backend compatibility fallback.
  if(r.status===405||r.status===404)r=await fetch(url,{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({_action:"delete"})});
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  if((r.headers.get("content-type")||"").includes("json")){const j=await r.json();if(j?.ok===false)throw new Error(String(j.error||"Törlés sikertelen."));}
}
function Field({label,children}:{label:string;children:React.ReactNode}) {return <label className="aif-ex-field"><span>{label}</span>{children}</label>;}
function Kpi({label,icon:Icon,children,hint,total=false}:{label:string;icon:React.ComponentType<{size?:number}>;children:React.ReactNode;hint:string;total?:boolean}){return <div className={`aif-ex-kpi ${total?"aif-ex-kpi-total":""}`}><div className="aif-ex-kpi-label">{label}<Icon size={18}/></div><div className="aif-ex-kpi-value">{children}</div><div className="aif-ex-kpi-hint">{hint}</div></div>;}
const EXPENSE_CSS = `

.aif-ex-page {background:#4b5362;color:#fff;min-height:100vh;padding:20px 16px;font-family:inherit;}
.aif-ex-page *, .aif-ex-dialog * {box-sizing:border-box;}
.aif-ex-shell {max-width:1500px;margin:0 auto;display:grid;gap:14px;}
.aif-ex-header {display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding:12px 16px;border:1px solid rgba(224,235,246,.23);border-radius:16px;background:#596473;box-shadow:0 8px 22px rgba(15,23,42,.16);}
.aif-ex-brand {display:flex;align-items:center;gap:12px;border-left:4px solid #7bb7b9;padding-left:12px;}
.aif-ex-mark {display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:14px;border:1px solid #71989e;background:#49656f;color:#d7fffd;}
.aif-ex-brand small {display:block;font-size:10px;text-transform:uppercase;letter-spacing:.18em;color:#c3e2e3;}
.aif-ex-brand h1 {color:#fff!important;font-size:20px;line-height:1.3;font-weight:400;margin:2px 0;}
.aif-ex-brand p {font-size:11px;color:#e2eaf1;margin:0;}
.aif-ex-actions {display:flex;flex-wrap:wrap;align-items:center;gap:7px;}
.aif-ex-btn {display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;min-height:36px;padding:0 12px;border:1px solid #79899a;border-radius:10px;background:#354153;color:#fff;font:inherit;font-size:12px;line-height:1;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s;}
.aif-ex-btn:hover:not(:disabled) {background:#43536a;border-color:#9bb8c9;}
.aif-ex-btn:disabled {background:#535e6c;color:#d0d6df;border-color:#7b8795;cursor:not-allowed;opacity:.72;}
.aif-ex-primary {background:#2a8d8b;border-color:#6fbbb8;}
.aif-ex-primary:hover:not(:disabled) {background:#319c99;}
.aif-ex-danger {background:#E21C2A;border-color:#f1777e;}
.aif-ex-danger:hover:not(:disabled) {background:#C91522;}
.aif-ex-panel {border:1px solid #768494;border-radius:17px;background:#515e6e;box-shadow:0 5px 15px rgba(22,31,43,.12);min-width:0;overflow:hidden;}
.aif-ex-head {display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;background:#404a5b;border-bottom:1px solid #697789;font-size:14px;}
.aif-ex-kpis {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
.aif-ex-kpi {min-width:0;background:#465262;border:1px solid #718092;border-radius:17px;padding:15px 17px;}
.aif-ex-kpi-total {background:#386363;border-color:#70a3a3;}
.aif-ex-kpi-label {display:flex;align-items:center;justify-content:space-between;gap:10px;color:#e0eaef;font-size:12px;}
.aif-ex-kpi-value {margin-top:8px;font-size:25px;line-height:1.2;font-variant-numeric:tabular-nums;}
.aif-ex-kpi-hint {margin-top:6px;color:#e1e9ee;font-size:11px;}
.aif-ex-filter {display:grid;grid-template-columns:minmax(180px,1.3fr) minmax(150px,1fr) minmax(140px,.85fr) minmax(145px,.8fr) minmax(145px,.8fr) auto;align-items:end;gap:10px;padding:14px;}
.aif-ex-filter .aif-ex-btn {height:40px;}
.aif-ex-field {display:grid;min-width:0;gap:6px;align-content:start;color:#e4edf4;font-size:12px;}
.aif-ex-field>span {font-size:11px;color:#e0e9f1;}
.aif-ex-field input,.aif-ex-field select,.aif-ex-field textarea {width:100%;min-width:0;height:40px;padding:0 12px;border:1px solid #788899;border-radius:10px;background:#3f4959;color:#fff;font:inherit;font-size:13px;outline:none;color-scheme:dark;}
.aif-ex-field textarea {height:auto;min-height:70px;padding:10px 12px;resize:vertical;}
.aif-ex-field input::placeholder,.aif-ex-field textarea::placeholder {color:#c6d0dc;}
.aif-ex-field select option {background:#354153;color:#fff;}
.aif-ex-field :focus-visible,.aif-ex-btn:focus-visible {outline:2px solid #8ce7e2;outline-offset:2px;}
.aif-ex-table {width:100%;border-collapse:collapse;font-size:13px;}
.aif-ex-table th {text-align:left;background:#404a5b;color:#e1ebf3;font-size:11px;font-weight:400;padding:10px 14px;white-space:nowrap;}
.aif-ex-table td {padding:13px 14px;border-top:1px solid #697789;vertical-align:middle;}
.aif-ex-table tr:hover td {background:#556476;}
.aif-ex-table .sub {display:block;margin-top:3px;font-size:11px;color:#d3dfe9;overflow-wrap:anywhere;}
.aif-ex-table .amount {text-align:right;font-size:15px;font-variant-numeric:tabular-nums;white-space:nowrap;}
.aif-ex-table .category {display:inline-block;border:1px solid #7b8b9b;border-radius:7px;background:#465262;padding:4px 7px;font-size:11px;}
.aif-ex-empty {display:grid;justify-items:center;gap:11px;padding:38px 16px;text-align:center;color:#e3edf3;}
.aif-ex-notice {display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid #70a3a3;border-radius:12px;padding:11px 14px;background:#386363;font-size:13px;}
.aif-ex-error {border:1px solid #f1777e;border-radius:10px;background:#783e48;padding:10px 12px;font-size:13px;color:white;}
.aif-ex-dialog {position:fixed;inset:0;margin:auto;padding:0;width:min(760px,calc(100vw - 28px));max-width:calc(100vw - 28px);max-height:calc(100dvh - 28px);height:fit-content;overflow:auto;overscroll-behavior:contain;color:white;background:#515e6e;border:1px solid #899bad;border-radius:20px;box-shadow:0 24px 80px #14213088;}
.aif-ex-dialog::backdrop {background:rgba(22,34,48,.46);backdrop-filter:blur(7px);}
.aif-ex-dialog-head {position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#285c60;border-bottom:1px solid #76a3a4;padding:14px 18px;}
.aif-ex-dialog-head h2 {color:#fff!important;font-size:18px;font-weight:400;margin:3px 0 0;}
.aif-ex-dialog-body {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;padding:18px;}
.aif-ex-wide {grid-column:1/-1;}
.aif-ex-dialog-footer {position:sticky;bottom:0;display:flex;align-items:center;justify-content:flex-end;gap:9px;padding:13px 18px;background:#404a5b;border-top:1px solid #778899;}
.aif-ex-dialog-footer .aif-ex-btn {height:40px;}
.aif-ex-confirm {width:min(440px,calc(100vw - 28px));}
@media(max-width:1180px){.aif-ex-filter{grid-template-columns:repeat(3,minmax(0,1fr));}.aif-ex-table td,.aif-ex-table th{padding:10px;}}
@media(max-width:768px){.aif-ex-page{padding:12px;}.aif-ex-header{padding:12px;}.aif-ex-actions{gap:6px;}.aif-ex-filter{grid-template-columns:repeat(2,minmax(0,1fr));}.aif-ex-kpis{grid-template-columns:repeat(2,minmax(0,1fr));}.aif-ex-kpi-total{grid-column:1/-1;}.aif-ex-table,.aif-ex-table tbody,.aif-ex-table tr,.aif-ex-table td{display:block;}.aif-ex-table thead{display:none;}.aif-ex-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:13px;border-top:1px solid #697789;}.aif-ex-table td{padding:0;border:0;}.aif-ex-table td:nth-child(5),.aif-ex-table td:last-child{grid-column:1/-1;}.aif-ex-table td:nth-child(3):before{content:"Km: ";}.aif-ex-table .amount{text-align:left;}.aif-ex-dialog-body{padding:12px;gap:10px;}.aif-ex-dialog-head,.aif-ex-dialog-footer{padding:12px;}}
@media(max-width:420px){.aif-ex-dialog-body{grid-template-columns:1fr;}.aif-ex-kpi{padding:12px;}.aif-ex-kpi-value{font-size:20px;}}

.aif-ex-dialog-head {color:#fff!important;}
.aif-ex-table td {overflow-wrap:anywhere;}
.aif-ex-page .aif-ex-btn svg,.aif-ex-dialog .aif-ex-btn svg {flex-shrink:0;}
`;
export function AllInCarExpensesDesktop() {
  const [cars,setCars]=useState<Car[]>([]),[rows,setRows]=useState<CarExpense[]>([]);
  const [loading,setLoading]=useState(true),[loadError,setLoadError]=useState(""),[carsError,setCarsError]=useState("");
  const [carId,setCarId]=useState<number|"">(""),[q,setQ]=useState(""),[category,setCategory]=useState("");
  const [dateFrom,setDateFrom]=useState(()=>localToday().slice(0,7)+"-01"),[dateTo,setDateTo]=useState(localToday);
  const [item,setItem]=useState<CarExpense>(newItem),[openForm,setOpenForm]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(""),[msg,setMsg]=useState("");
  const [deleteTarget,setDeleteTarget]=useState<CarExpense|null>(null),[deleting,setDeleting]=useState(false),[deleteError,setDeleteError]=useState("");
  const dialogRef=useRef<HTMLDialogElement>(null),confirmRef=useRef<HTMLDialogElement>(null);
  const saveLock=useRef(false),deleteLock=useRef(false),seq=useRef(0);
  const rangeValid=(!dateFrom||validDate(dateFrom))&&(!dateTo||validDate(dateTo))&&(!dateFrom||!dateTo||dateFrom<=dateTo);
  const currentFilter=JSON.stringify([carId,dateFrom,dateTo,category]);
  const [loadedFilter,setLoadedFilter]=useState("");
  const filterRef=useRef(currentFilter);filterRef.current=currentFilter;
  const reloadRef=useRef<()=>Promise<void>>(async()=>{});
  async function reloadCars(){try{setCars(await listCars());setCarsError("");}catch{setCarsError("A járműlista nem tölthető be.");}}
  async function reload(){
    const n=++seq.current;
    if(!rangeValid){setLoading(false);return;}
    setLoading(true);setLoadError("");
    try{const data=await listExpenses({car_id:carId,date_from:dateFrom,date_to:dateTo,category});if(n===seq.current&&currentFilter===filterRef.current){setRows(data);setLoadedFilter(currentFilter);}}
    catch(e){if(n===seq.current)setLoadError("A kiadások lekérése nem sikerült. Az utolsó ellenőrzött adatok nem törlődtek.");}
    finally{if(n===seq.current)setLoading(false);}
  }
  reloadRef.current=reload;
  useEffect(()=>{void reloadCars();return()=>{++seq.current;};},[]);
  useEffect(()=>{void reload();return()=>{++seq.current;};},[carId,dateFrom,dateTo,category]);
  useEffect(()=>{if(!openForm)return;const d=dialogRef.current;if(!d)return;d.showModal();return()=>{if(d.open)d.close();};},[openForm]);
  useEffect(()=>{if(!deleteTarget)return;const d=confirmRef.current;if(!d)return;d.showModal();return()=>{if(d.open)d.close();};},[Boolean(deleteTarget)]);
  const visible=useMemo(()=>{
    const term=q.trim().toLocaleLowerCase("hu-HU");
    return (rangeValid&&loadedFilter===currentFilter?rows:[]).map(r=>({...r,car:cars.find(c=>Number(c.id)===Number(r.car_id))}))
      .filter(r=>!term||[r.description,r.invoice_no,r.vendor,r.category,r.car?.plate,r.car?.make_model].some(x=>String(x||"").toLocaleLowerCase("hu-HU").includes(term)));
  },[rows,cars,q,rangeValid,loadedFilter,currentFilter]);
  const totals=useMemo(()=>{
    const sums=new Map<string,number>();
    for(const r of visible){if(r.cost==null||!Number.isFinite(Number(r.cost)))continue;const c=currency(r.currency);sums.set(c,(sums.get(c)||0)+Math.round(Number(r.cost)*100));}
    return Array.from(sums).sort(([a],[b])=>a.localeCompare(b)).map(([c,cents])=>[c,cents/100] as const);
  },[visible]);
  const categories=useMemo(()=>Array.from(new Set([...CATEGORIES,...rows.map(r=>r.category||"").filter(Boolean),...(item.category?[item.category]:[]),...(category?[category]:[])])),[rows,item.category,category]);
  const canSave=Boolean(item.car_id&&Number.isFinite(Number(item.car_id))&&validDate(item.date)&&item.cost!=null&&Number.isFinite(Number(item.cost))&&String(item.currency||"").trim()&&(item.odometer_km==null||(Number.isInteger(Number(item.odometer_km))&&Number(item.odometer_km)>=0)));
  const closeForm=()=>{if(saveLock.current)return;setOpenForm(false);setItem(newItem());setError("");};
  function onEdit(row?:CarExpense){setItem(row?{...newItem(),...row,date:justDate(row.date),currency:currency(row.currency)}:newItem());setError("");setMsg("");setOpenForm(true);}
  async function onSubmit(e:React.FormEvent){
    e.preventDefault();if(saveLock.current||!canSave)return;
    saveLock.current=true;setSaving(true);setError("");
    try{
      const payload:CarExpense={id:item.id,category:item.category,description:item.description,vendor:item.vendor,invoice_no:item.invoice_no,date:justDate(item.date),car_id:Number(item.car_id),cost:Number(item.cost),currency:currency(item.currency),odometer_km:item.odometer_km==null?null:Number(item.odometer_km)};
      const saved=await fetchJSON(`${API}/car-expenses${item.id?`/${Number(item.id)}`:""}`,{method:item.id?"PATCH":"POST",body:JSON.stringify(payload)});
      if(!saved||typeof saved!=="object")throw new Error("A szerver nem igazolta a mentést.");
      setOpenForm(false);setItem(newItem());setMsg("A kiadás sikeresen elmentve.");await reloadRef.current();
    }catch(e){setError(`${e instanceof Error?e.message:"Mentés sikertelen."} A bevitt adatok megmaradtak. Bizonytalan mentésnél ellenőrizd a listát újrapróbálás előtt.`);}
    finally{saveLock.current=false;setSaving(false);}
  }
  async function runDelete(){
    if(deleteLock.current||!deleteTarget?.id)return;
    deleteLock.current=true;setDeleting(true);setDeleteError("");
    try{await deleteExpense(Number(deleteTarget.id));setDeleteTarget(null);setMsg("A kiadás törölve.");await reloadRef.current();}
    catch(e){setDeleteError(`A törlés nem sikerült: ${e instanceof Error?e.message:"Ismeretlen hiba"}`);}
    finally{deleteLock.current=false;setDeleting(false);}
  }
  const reset=()=>{setCarId("");setCategory("");setQ("");setDateFrom("");setDateTo("");};
  const filterActive=Boolean(carId||category||q||dateFrom||dateTo);
  const available=rangeValid&&loadedFilter===currentFilter;
  const amountReady=available&&(!loading||rows.length>0);
  return <div className="aif-ex-page"><style>{EXPENSE_CSS}</style><div className="aif-ex-shell">
    <header className="aif-ex-header"><div className="aif-ex-brand"><span className="aif-ex-mark"><ReceiptText size={22}/></span><div><small>AllInFashion</small><h1 className="!text-white" style={{color:"#ffffff"}}>Járműkiadások</h1><p>Javítások, szervizek és költségek nyilvántartása</p></div></div><div className="aif-ex-actions">
      <button type="button" className="aif-ex-btn aif-ex-primary" onClick={()=>onEdit()}><PlusCircle size={16}/> Új tétel</button>
      <button type="button" className="aif-ex-btn" onClick={()=>{window.location.hash="#admincars";}}><CarFront size={16}/> Járművek</button>
      <button type="button" className="aif-ex-btn" onClick={()=>{window.location.hash="#allin";}}><Home size={16}/> Kezdőlap</button>
    </div></header>
    {msg&&<div className="aif-ex-notice" role="status"><span><CheckCircle2 size={16} className="mr-2 inline"/>{msg}</span><button type="button" className="aif-ex-btn" aria-label="Értesítés bezárása" onClick={()=>setMsg("")}><X size={15}/></button></div>}
    <div className="aif-ex-kpis">
      <Kpi label="Összes tétel" icon={ReceiptText} hint="A szűrés szerinti tételek">{amountReady?visible.length:loading?"…":"—"}</Kpi>
      <Kpi label="Időszak" icon={CalendarDays} hint="Kiválasztott dátumtartomány"><span style={{fontSize:15}}>{dateFrom?dateLabel(dateFrom):"Kezdettől"} – {dateTo?dateLabel(dateTo):"Mostanáig"}</span></Kpi>
      <Kpi label="Összes kiadás" icon={Wrench} hint="Pénznemenként, átváltás nélkül" total>{!amountReady?loading?"…":"—":totals.length?totals.map(([c,n])=><div key={c}>{money(n)} <span style={{fontSize:12}}>{c}</span></div>):"0,00 RON"}</Kpi>
    </div>
    <section className="aif-ex-panel aif-ex-filter" aria-label="Kiadások szűrése">
      <Field label="Keresés"><input aria-label="Keresés" placeholder="Leírás, számla, szerviz…" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void reload();}}/></Field>
      <Field label="Jármű"><select aria-label="Jármű szűrő" value={carId} onChange={e=>setCarId(e.target.value?Number(e.target.value):"")}><option value="">Minden jármű</option>{cars.map(c=><option key={c.id} value={c.id}>{c.plate} · {c.make_model}</option>)}</select></Field>
      <Field label="Kategória"><select aria-label="Kategória szűrő" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Minden kategória</option>{categories.map(c=><option key={c}>{c}</option>)}</select></Field>
      <Field label="Kezdő dátum"><AllInDatePicker label="Kezdő dátum" value={dateFrom} onChange={setDateFrom}/></Field>
      <Field label="Záró dátum"><AllInDatePicker label="Záró dátum" value={dateTo} onChange={setDateTo}/></Field>
      <div className="aif-ex-actions"><button type="button" className="aif-ex-btn" disabled={loading||!rangeValid} onClick={()=>{void reload();if(carsError)void reloadCars();}}><RefreshCcw size={16} className={loading?"animate-spin":""}/> Szűrés</button><button type="button" className="aif-ex-btn" onClick={reset}>Törlés</button></div>
    </section>
    {!rangeValid&&<div className="aif-ex-error" role="alert">A kezdő dátum nem lehet a záró dátum után.</div>}
    {carsError&&<div className="aif-ex-error" role="alert">{carsError} <button type="button" className="aif-ex-btn" onClick={()=>void reloadCars()}>Újrapróbálás</button></div>}
    {loadError&&<div className="aif-ex-error" role="alert">{loadError} <button type="button" className="aif-ex-btn" onClick={()=>void reload()}>Újrapróbálás</button></div>}
    <section className="aif-ex-panel"><div className="aif-ex-head"><span>Kiadások nyilvántartása</span><span>{available?`${visible.length} tétel`:loading?"Betöltés…":"—"}</span></div>
    {visible.length?<div style={{overflowX:"auto"}}><table className="aif-ex-table"><thead><tr>{["Dátum","Jármű","Km-óra","Kategória","Leírás","Összeg","Műveletek"].map((h,i)=><th key={h} style={i===5?{textAlign:"right"}:undefined}>{h}</th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={r.id??i}>
      <td>{dateLabel(r.date)}</td><td>{r.car?.plate||"Ismeretlen"}<span className="sub">{r.car?.make_model||"—"}</span></td><td>{r.odometer_km==null?"—":Number(r.odometer_km).toLocaleString("hu-HU")} km</td><td><span className="category">{r.category||"—"}</span></td><td>{r.description||"—"}<span className="sub">{[r.vendor,r.invoice_no].filter(Boolean).join(" · ")}</span></td><td className="amount">{money(r.cost)} {currency(r.currency)}</td><td><div className="aif-ex-actions"><button type="button" className="aif-ex-btn" title="Szerkesztés" aria-label="Szerkesztés" onClick={()=>onEdit(r)} disabled={!r.id||Boolean(loadError)}><Edit size={15}/></button><button type="button" className="aif-ex-btn aif-ex-danger" title="Törlés" aria-label="Tétel törlése" disabled={!r.id||Boolean(loadError)} onClick={()=>{setDeleteTarget(r);setDeleteError("");}}><Trash2 size={15}/></button></div></td>
    </tr>)}</tbody></table></div>:<div className="aif-ex-empty"><ReceiptText size={30}/><div>{loading?"Kiadások betöltése…":loadError||!rangeValid?"A lista nem ellenőrizhető.":"Nincs tétel a kiválasztott időszakban"}</div>{!loading&&!loadError&&rangeValid&&<button type="button" className="aif-ex-btn aif-ex-primary" onClick={filterActive?reset:()=>onEdit()}>{filterActive?"Szűrők törlése":"Új tétel"}</button>}</div>}
    </section>
  </div>
  {openForm&&<dialog ref={dialogRef} className="aif-ex-dialog" aria-label={item.id?"Kiadás szerkesztése":"Új kiadás"} onCancel={e=>{e.preventDefault();closeForm();}}>
    <div className="aif-ex-dialog-head"><div><div style={{fontSize:10,letterSpacing:".12em",textTransform:"uppercase"}}>Járműkiadások</div><h2 className="!text-white">{item.id?"Kiadás szerkesztése":"Új kiadás rögzítése"}</h2></div><button type="button" className="aif-ex-btn" disabled={saving} aria-label="Bezárás" onClick={closeForm}><X size={18}/></button></div>
    <form onSubmit={onSubmit}><fieldset disabled={saving} className="aif-ex-dialog-body" style={{border:0,margin:0}}>
      <Field label="Jármű *"><select required value={item.car_id??""} onChange={e=>setItem(s=>({...s,car_id:e.target.value?Number(e.target.value):null}))}><option value="">Válassz járművet</option>{item.car_id&&!cars.some(c=>Number(c.id)===Number(item.car_id))&&<option value={item.car_id}>Korábbi jármű (#{item.car_id})</option>}{cars.map(c=><option key={c.id} value={c.id}>{c.plate} · {c.make_model}</option>)}</select></Field>
      <Field label="Dátum *"><AllInDatePicker label="Kiadás dátuma" value={item.date} onChange={date=>setItem(s=>({...s,date}))} disabled={saving}/></Field>
      <Field label="Km-óra állás"><input type="number" min="0" step="1" placeholder="pl. 156000" value={item.odometer_km??""} onChange={e=>setItem(s=>({...s,odometer_km:e.target.value===""?null:Number(e.target.value)}))}/></Field>
      <Field label="Kategória"><select value={item.category||""} onChange={e=>setItem(s=>({...s,category:e.target.value}))}><option value="">Válassz kategóriát</option>{categories.map(c=><option key={c}>{c}</option>)}</select></Field>
      <Field label="Összeg *"><input required type="number" step="0.01" placeholder="0,00" value={item.cost??""} onChange={e=>setItem(s=>({...s,cost:e.target.value===""?null:Number(e.target.value)}))}/></Field>
      <Field label="Pénznem *"><input required value={item.currency??""} onChange={e=>setItem(s=>({...s,currency:e.target.value.toUpperCase()}))}/></Field>
      <Field label="Beszállító / szerviz"><input value={item.vendor||""} placeholder="Szerviz neve" onChange={e=>setItem(s=>({...s,vendor:e.target.value}))}/></Field>
      <Field label="Számlaszám"><input value={item.invoice_no||""} placeholder="Opcionális" onChange={e=>setItem(s=>({...s,invoice_no:e.target.value}))}/></Field>
      <div className="aif-ex-wide"><Field label="Leírás"><textarea value={item.description||""} placeholder="Munkalap, tételes leírás…" onChange={e=>setItem(s=>({...s,description:e.target.value}))}/></Field></div>
      {error&&<div className="aif-ex-error aif-ex-wide" role="alert">{error}</div>}
    </fieldset><footer className="aif-ex-dialog-footer"><button type="button" className="aif-ex-btn" onClick={closeForm} disabled={saving}>Mégse</button><button type="submit" className="aif-ex-btn aif-ex-primary" disabled={saving||!canSave}><Save size={16}/>{saving?"Mentés…":"Mentés"}</button></footer></form>
  </dialog>}
  {deleteTarget&&<dialog ref={confirmRef} className="aif-ex-dialog aif-ex-confirm" aria-label="Tétel törlése" onCancel={e=>{e.preventDefault();if(!deleteLock.current)setDeleteTarget(null);}}><div className="aif-ex-dialog-head"><h2>Végleges törlés</h2></div><div style={{padding:18,fontSize:14}}>Biztos törlöd ezt a kiadást?<div style={{marginTop:8}}>{deleteTarget.description||"Kiadás"} · {money(deleteTarget.cost)} {currency(deleteTarget.currency)}</div>{deleteError&&<div className="aif-ex-error" role="alert">{deleteError}</div>}</div><footer className="aif-ex-dialog-footer"><button type="button" className="aif-ex-btn" disabled={deleting} onClick={()=>setDeleteTarget(null)}>Mégse</button><button type="button" className="aif-ex-btn aif-ex-danger" disabled={deleting} onClick={()=>void runDelete()}><Trash2 size={16}/>{deleting?"Törlés…":"Törlés"}</button></footer></dialog>}
  </div>;
}
// Keep the existing separate mobile expense page until its current source is available.
function useIsMobile(breakpoint=768){const [isMobile,setIsMobile]=useState(()=>typeof window!=="undefined"&&window.innerWidth<=breakpoint);useEffect(()=>{const onResize=()=>setIsMobile(window.innerWidth<=breakpoint);window.addEventListener("resize",onResize);return()=>window.removeEventListener("resize",onResize);},[breakpoint]);return isMobile;}
export default function AllInCarExpensesAuto(){return useIsMobile(768)?<AllInCarExpensesMobile/>:<AllInCarExpensesDesktop/>;}
