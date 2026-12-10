import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";

// A Visszáru V2 egységes, középre igazított AllIn naptára.
const ALLIN_CALENDAR_MONTHS = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];
const ALLIN_CALENDAR_WEEKDAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const allInCalendarPad = (n: number) => String(n).padStart(2, "0");
function allInCalendarDateParts(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]) - 1, day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day, 12));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day
    ? { year, month, day } : null;
}
function allInCalendarToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find(p => p.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function allInCalendarMonthDays(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1, 12));
  const offset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(Date.UTC(year, month, 1 - offset + i, 12));
    return { iso: `${date.getUTCFullYear()}-${allInCalendarPad(date.getUTCMonth() + 1)}-${allInCalendarPad(date.getUTCDate())}`, day: date.getUTCDate(), inMonth: date.getUTCMonth() === month, weekend: date.getUTCDay() === 0 || date.getUTCDay() === 6 };
  });
}
function allInCalendarManualIso(value: string) {
  const match = /^(\d{4})[.\-\s]+(\d{1,2})[.\-\s]+(\d{1,2})\.?$/.exec(value.trim());
  if (!match) return "";
  const iso = `${match[1]}-${allInCalendarPad(Number(match[2]))}-${allInCalendarPad(Number(match[3]))}`;
  return allInCalendarDateParts(iso) ? iso : "";
}
// Saját, szűken célzott CSS: a kontraszt nem függ a Tailwind opacity-osztályaitól.
const ALLIN_CALENDAR_MODAL_CSS = `
.aif-shared-date-dialog {
  position:fixed; inset:0; margin:auto; box-sizing:border-box;
  width: min(460px, calc(100vw - 24px)); max-width:calc(100vw - 24px);
  height:fit-content; max-height:calc(100vh - 24px); max-height:calc(100dvh - 24px);
  padding:0; overflow:auto; overscroll-behavior:contain;
  border:1px solid #8397a7; border-radius:22px;
  background:#e9eff4; color:#26384a; color-scheme:light;
  box-shadow:0 24px 80px rgba(11,24,36,.40); font-family:inherit;
}
.aif-shared-date-dialog::backdrop { background:rgba(22,34,48,.46); backdrop-filter:blur(7px); -webkit-backdrop-filter:blur(7px); }
.aif-shared-date-dialog * {box-sizing:border-box;}
.aif-shared-date-dialog button { font-family:inherit; cursor:pointer; }
.aif-shared-date-dialog button:focus-visible,.aif-shared-date-dialog input:focus-visible { outline:3px solid #0a827d; outline-offset:2px; }
.aif-shared-date-dialog .rc-header {display:flex;align-items:center;gap:12px;padding:17px 20px;background:#416276;color:#fff;}
.aif-shared-date-dialog .rc-mark {display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:12px;background:#108d8b;color:#fff;}
.aif-shared-date-dialog .rc-title {flex:1;min-width:0;}
.aif-shared-date-dialog .rc-title h2 {margin:0;color:#fff!important;font-size:19px;font-weight:600;line-height:1.3;}
.aif-shared-date-dialog .rc-title p {margin:3px 0 0;color:#edf5f8;font-size:12px;line-height:1.4;}
.aif-shared-date-dialog .rc-close {display:grid;place-items:center;width:34px;height:34px;flex:none;border:0;border-radius:9px;background:#54758a;color:#fff;}
.aif-shared-date-dialog .rc-close:hover {background:#64889e;}
.aif-shared-date-dialog .rc-body {padding:17px 20px 19px;}
.aif-shared-date-dialog .rc-nav {display:grid;grid-template-columns:42px minmax(0,1fr) 42px;gap:8px;align-items:center;margin-bottom:12px;}
.aif-shared-date-dialog .rc-nav button {display:grid;place-items:center;height:40px;border:1px solid #bccbd5;border-radius:10px;background:#fff;color:#2d485b;}
.aif-shared-date-dialog .rc-nav button:hover {background:#d6e8ed;border-color:#76b9b8;}
.aif-shared-date-dialog .rc-month {margin:0;text-align:center;color:#253b4e;font-size:19px;font-weight:600;line-height:1.3;}
.aif-shared-date-dialog .rc-grid {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;}
.aif-shared-date-dialog .rc-weekday {text-align:center;color:#52677b;font-size:13px;font-weight:600;padding:3px 0 6px;}
.aif-shared-date-dialog .rc-weekday[data-weekend='true'] {color:#b8171d;}
.aif-shared-date-dialog .rc-day {position:relative;display:grid;place-items:center;width:100%;height:43px;min-width:0;padding:0;border:1px solid #d4dfe7;border-radius:9px;background:#fff;color:#233649;font-size:16px;font-weight:500;line-height:1;font-variant-numeric:tabular-nums;}
.aif-shared-date-dialog .rc-day[data-outside='true'] {background:#e2e8ef;color:#627181;border-color:transparent;}
.aif-shared-date-dialog .rc-day[data-weekend='true'] {background:#ffdfdc;border-color:#efb6b0;color:#b8171d;font-weight:650;}
.aif-shared-date-dialog .rc-day[data-outside='true'][data-weekend='true'] {background:#f1dfdf;border-color:transparent;color:#a33b37;}
.aif-shared-date-dialog .rc-day:hover {background:#d3eeeb;border-color:#168f89;color:#12534e;}
.aif-shared-date-dialog .rc-day[aria-current='date'] {border:2px solid #108d8b;}
.aif-shared-date-dialog .rc-day[aria-pressed='true'] {background:#087d79;border-color:#087d79;color:#fff;font-weight:650;}
.aif-shared-date-dialog .rc-dot {position:absolute;bottom:3px;width:4px;height:4px;border-radius:50%;background:#087d79;}
.aif-shared-date-dialog .rc-day[aria-pressed='true'] .rc-dot {background:#fff;}
.aif-shared-date-dialog .rc-manual {margin-top:15px;}
.aif-shared-date-dialog .rc-manual label {display:block;margin:0 0 6px;color:#42596b;font-size:12px;font-weight:500;}
.aif-shared-date-dialog .rc-input-row {display:flex;align-items:center;gap:8px;}
.aif-shared-date-dialog .rc-input-row input {width:100%;min-width:0;height:42px;padding:0 12px;border:1px solid #b0c1ce;border-radius:9px;background:#fff;color:#26384a;font:inherit;font-size:15px;font-variant-numeric:tabular-nums;}
.aif-shared-date-dialog .rc-input-row input::placeholder {color:#697e90;opacity:1;}
.aif-shared-date-dialog .rc-input-row input[aria-invalid='true'] {border-color:#bf2424;}
.aif-shared-date-dialog .rc-error {margin:6px 0 0;color:#b8171d;font-size:12px;}
.aif-shared-date-dialog .rc-button {display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:0 13px;border:1px solid #bdcbd5;border-radius:9px;background:#f8fafc;color:#344a5d;font-size:13px;white-space:nowrap;}
.aif-shared-date-dialog .rc-button:hover {background:#dfe9f0;}
.aif-shared-date-dialog .rc-primary {background:#087d79;border-color:#087d79;color:white;}
.aif-shared-date-dialog .rc-primary:hover {background:#096b67;}
.aif-shared-date-dialog .rc-clear {color:#b8171d;border-color:#e4bbb7;}
.aif-shared-date-dialog .rc-clear:hover {background:#ffe5e2;}
.aif-shared-date-dialog .rc-footer {display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:15px;padding-top:13px;border-top:1px solid #cbd6df;}
@media (max-width:380px) { .aif-shared-date-dialog .rc-header{padding:13px 12px;} .aif-shared-date-dialog .rc-body{padding:12px;} .aif-shared-date-dialog .rc-grid{gap:3px;} .aif-shared-date-dialog .rc-day{height:39px;font-size:15px;} .aif-shared-date-dialog .rc-button{padding:0 9px;} }
`;
type AllInDatePickerProps = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
  // Optional toolbar trigger. Existing vehicle/expense pickers keep their original appearance.
  triggerVariant?: "field" | "summary";
  displayText?: string;
  allowClear?: boolean;
};
export default function AllInDatePicker({value,onChange,label,disabled=false,triggerVariant="field",displayText,allowClear=true}:AllInDatePickerProps) {
  const [open,setOpen]=useState(false);
  const triggerRef=useRef<HTMLButtonElement>(null);
  const dialogRef=useRef<HTMLDialogElement>(null);
  const backdropDown=useRef(false);
  const id=useId();
  const today=allInCalendarToday();
  const start=allInCalendarDateParts(value)||allInCalendarDateParts(today)!;
  const [view,setView]=useState({year:start.year,month:start.month});
  const [manualDate,setManualDate]=useState(value);
  const [manualError,setManualError]=useState(false);
  const display=displayText ?? (allInCalendarDateParts(value)?`${value.slice(0,4)}. ${value.slice(5,7)}. ${value.slice(8,10)}.`:"Dátum választása");
  const choose=(iso:string)=>{if(!iso&&!allowClear)return;onChange(iso);setOpen(false);};
  const shift=(delta:number)=>setView(old=>{const d=new Date(Date.UTC(old.year,old.month+delta,1,12));return {year:d.getUTCFullYear(),month:d.getUTCMonth()};});
  // Natív modális top layer: a szülő űrlap mögöttes elemei nem kattinthatók és nem fókuszálhatók.
  // Az ESC-et capture fázisban kezeljük, hogy a szülő ablak ne záródjon be.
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
    <button type="button" ref={triggerRef} disabled={disabled} aria-label={`${label}: ${display}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id:undefined}
      title={triggerVariant==="summary"?"Dátum választása – naptár megnyitása":undefined}
      className={triggerVariant==="summary"
        ? "flex h-14 w-full min-w-0 items-center justify-center gap-1.5 px-2 text-sm tabular-nums normal-case tracking-normal outline-none transition hover:bg-[#2a8d8b]/20 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7bd7d4] sm:gap-2 sm:px-3 sm:text-base"
        : "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-3 text-left text-[13px] font-medium normal-case tracking-normal outline-none transition focus-visible:ring-2 focus-visible:ring-[#7bd7d4]"}
      style={triggerVariant==="summary"
        ? {height:56,color:"#ffffff",opacity:disabled ? 0.5 : 1,cursor:disabled?"not-allowed":"pointer"}
        : {height:40,backgroundColor:"#3f4959",color:value?"#ffffff":"#d5e0e9",borderColor:"#788899",opacity:disabled ? 0.5 : 1,cursor:disabled?"not-allowed":"pointer"}}
      onClick={()=>{setView({year:start.year,month:start.month});setManualDate(value);setManualError(false);backdropDown.current=false;setOpen(true);}}>
      {triggerVariant==="summary" ? <>
        <CalendarDays size={17} className="shrink-0 text-[#9be9e5]"/>
        <span className="min-w-0 whitespace-normal leading-tight tabular-nums sm:whitespace-nowrap">{display}</span>
        <ChevronDown size={14} className="hidden shrink-0 text-[#9be9e5] sm:block"/>
      </> : <>
        <span className="flex min-w-0 items-center gap-2"><CalendarDays size={17} className="shrink-0"/><span className="truncate tabular-nums">{display}</span></span><ChevronDown size={16} className="shrink-0"/>
      </>}
    </button>
    {open&&createPortal(<dialog id={id} ref={dialogRef} className="aif-shared-date-dialog" aria-labelledby={`${id}-title`} aria-modal="true"
      onCancel={event=>{event.preventDefault();setOpen(false);}}
      onPointerDown={event=>{backdropDown.current=event.target===event.currentTarget;}}
      onClick={event=>{event.stopPropagation();if(event.target===event.currentTarget&&backdropDown.current)setOpen(false);backdropDown.current=false;}}>
      <style>{ALLIN_CALENDAR_MODAL_CSS}</style>
      <div className="rc-header"><span className="rc-mark"><CalendarDays size={23}/></span><div className="rc-title"><h2 id={`${id}-title`}>{label}</h2><p>Válaszd ki a dátumot.</p></div><button type="button" className="rc-close" aria-label="Naptár bezárása" onClick={()=>setOpen(false)}><X size={20}/></button></div>
      <div className="rc-body">
        <div className="rc-nav"><button type="button" aria-label="Előző hónap" onClick={()=>shift(-1)}><ChevronLeft size={22}/></button><p className="rc-month" aria-live="polite">{view.year}. {ALLIN_CALENDAR_MONTHS[view.month]}</p><button type="button" aria-label="Következő hónap" onClick={()=>shift(1)}><ChevronRight size={22}/></button></div>
        <div className="rc-grid">{ALLIN_CALENDAR_WEEKDAYS.map((day,i)=><span key={day} className="rc-weekday" data-weekend={i>=5}>{day}</span>)}{allInCalendarMonthDays(view.year,view.month).map(d=><button key={d.iso} type="button" aria-label={d.iso} aria-pressed={d.iso===value} aria-current={d.iso===today?"date":undefined} data-outside={!d.inMonth} data-weekend={d.weekend} className="rc-day" onClick={()=>choose(d.iso)}>{d.day}{d.iso===today?<span className="rc-dot"/>:null}</button>)}</div>
        <form className="rc-manual" onSubmit={event=>{event.preventDefault();event.stopPropagation();const iso=allInCalendarManualIso(manualDate);if(iso)choose(iso);else setManualError(true);}}>
          <label htmlFor={`${id}-manual`}>Dátum kézi megadása</label><div className="rc-input-row"><input id={`${id}-manual`} aria-invalid={manualError} placeholder="ÉÉÉÉ.HH.NN." value={manualDate} onChange={event=>{setManualDate(event.target.value);setManualError(false);}} maxLength={14}/><button type="submit" className="rc-button rc-primary" aria-label="Beírt dátum alkalmazása"><CheckCircle2 size={17}/> OK</button></div>
          {manualError?<p role="alert" className="rc-error">Adj meg érvényes dátumot (ÉÉÉÉ.HH.NN.).</p>:null}
        </form>
        <div className="rc-footer">{allowClear?<button type="button" className="rc-button rc-clear" onClick={()=>choose("")}><X size={15}/> Törlés</button>:<span aria-hidden="true" style={{flex:1}}/>}<button type="button" className="rc-button" onClick={()=>setOpen(false)}>Mégse</button><button type="button" className="rc-button rc-primary" onClick={()=>choose(today)}><CalendarDays size={17}/> Ma</button></div>
      </div>
    </dialog>,document.body)}
  </div>;
}

