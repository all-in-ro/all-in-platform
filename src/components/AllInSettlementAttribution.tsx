import { useEffect, useState } from "react";
import { ArrowRight, Banknote, ChevronDown, Clock3, CreditCard, Landmark, RefreshCw, ShoppingBag, TriangleAlert, UsersRound } from "lucide-react";
import { apiAifSettlementAttribution, type AifSettlementAttributionItem, type AifSettlementAttributionResponse } from "../lib/aif/api";

type Props = {
  locationCode: string;
  from: string;
  to: string;
  employee?: string;
  admin?: boolean;
  refreshKey?: string;
};
const money = (value: number) => `${new Intl.NumberFormat("ro-RO", {minimumFractionDigits:2,maximumFractionDigits:2}).format(value)} RON`;
const dateTime = (value: string) => new Date(value).toLocaleString("hu-HU", {timeZone:"Europe/Bucharest",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
const keyName = (value?: string | null) => String(value || "").trim().replace(/\s+/g," ").toLocaleLowerCase("hu-HU");
const methodLabel = (method: string) => (({cash:"Készpénz",card:"Bankkártya",bank_transfer:"Átutalás"} as Record<string,string>)[method] || method);

/** An independent explanatory view, never a new transaction or a shift. */
export function settlementAttributionFlags(item: AifSettlementAttributionItem, from: string, to: string, employee?: string) {
  const own = keyName(employee);
  const issueDay = item.issueDate >= from && item.issueDate <= to;
  const paidDay = item.paidDate >= from && item.paidDate <= to;
  const original = Boolean(own && keyName(item.originalActor) === own);
  const recipient = Boolean(own && keyName(item.receiptActor) === own);
  return { issueDay, paidDay, original, recipient, sameActor: Boolean(item.originalActor && item.receiptActor && keyName(item.originalActor) === keyName(item.receiptActor)) };
}

/** The current daily summary attributes settlement money to the recorded recipient. */
export function SettlementActors({ originalActor, receiptActor, reportActor, originalSoldAt, paidAt, approximate = false }: {
  originalActor?: string | null; receiptActor?: string | null; reportActor?: string | null;
  originalSoldAt?: string | null; paidAt?: string | null; approximate?: boolean;
}) {
  const different = Boolean(originalActor && receiptActor && keyName(originalActor) !== keyName(receiptActor));
  const mismatch = Boolean(receiptActor && reportActor && keyName(receiptActor) !== keyName(reportActor));
  return <div className={`mt-2 grid min-w-0 gap-1.5 rounded-xl border p-2.5 text-[11px] leading-5 ${different ? "border-[#9bc8ff]/32 bg-[#243d56]" : "border-white/10 bg-[#293548]"}`}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <span className="text-white/60">Eredetileg kiadta</span><span className="break-words text-white">{originalActor || "Nem ismert"}</span>
      {originalSoldAt ? <span className="w-full text-[10px] text-white/45">{dateTime(originalSoldAt)}</span> : null}
    </div>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-white/10 pt-1.5">
      <span className="text-white/60">Pénzt átvette</span><span className="break-words text-[#bff8f5]">{receiptActor || "Nem ismert"}</span>
      {paidAt ? <span className="w-full text-[10px] text-white/45">{approximate ? "Rögzített fizetési idő: " : ""}{dateTime(paidAt)}</span> : null}
    </div>
    <p className="border-t border-white/10 pt-1.5 text-[#bff8f5]">Befizetés elszámolása: {reportActor || "Nem ismert"}</p>
    {approximate ? <p className="text-[10px] text-white/55">Régi vagy összesített befizetés: a pontos terméksori felosztás nem áll rendelkezésre.</p> : null}
    {different ? <p className="text-[10px] text-[#cfe5ff]/90">Másik kolléga vette át a pénzt. Az eredeti hiteles elvitel nem változik.</p> : null}
    {mismatch ? <p className="text-[10px] text-amber-100">A pénzátvevő és a kimutatás eladója eltér: ellenőrizendő.</p> : null}
  </div>;
}

export default function AllInSettlementAttribution({ locationCode, from, to, employee, admin = false, refreshKey }: Props) {
  const [state,setState] = useState<{key:string; data:AifSettlementAttributionResponse|null; error:string; loading:boolean} | null>(null);
  const [expanded,setExpanded] = useState(true);
  const [retry,setRetry] = useState(0);
  const requestKey = JSON.stringify([locationCode,from,to,employee || "",admin]);
  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    setState({key:requestKey,data:null,error:"",loading:true});
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    apiAifSettlementAttribution({location:locationCode,from,to,employee,signal:controller.signal}).then(response => {
      if (!alive) return;
      if (response?.ok !== true || response.from !== from || response.to !== to || response.location?.code !== locationCode ||
          keyName(response.employee) !== keyName(employee) || !Array.isArray(response.items)) {
        throw new Error("A szerver nem a kiválasztott elszámolást küldte vissza.");
      }
      setState({key:requestKey,data:response,error:"",loading:false});
    }).catch(error => {
      if (alive) setState({key:requestKey,data:null,error:controller.signal.aborted ? "A befizetéskövetés időtúllépés miatt nem tölthető be." : (error instanceof Error ? error.message : "Nem tölthető be."),loading:false});
    }).finally(()=>window.clearTimeout(timeout));
    return () => { alive=false;controller.abort();window.clearTimeout(timeout); };
  },[requestKey,locationCode,from,to,employee,refreshKey,retry]);
  const current = state?.key===requestKey ? state : null;
  const rows = current?.data?.items || [];
  // The totals below are explanatory subsets of EXISTING posted receipts, never added to turnover.
  // If a ledger mismatch is present or the list is capped, do not claim a complete reconciliation.
  const incomplete = Boolean(current?.data?.truncated || rows.some(row=>row.warnings.length));
  const ownReceived = rows.filter(row => {
    const f=settlementAttributionFlags(row,from,to,employee);return f.paidDay && f.recipient && !f.sameActor;
  });
  const ownCollectedByOther = rows.filter(row => {
    const f=settlementAttributionFlags(row,from,to,employee);return f.paidDay && f.original && !f.sameActor;
  });
  const sum = (items:AifSettlementAttributionItem[])=>items.reduce((cents,row)=>cents+Math.round(row.amount*100),0)/100;
  return <section className="mt-3 overflow-hidden rounded-[20px] border border-[#9bc8ff]/22 bg-[#303f53] text-white">
    <div className="flex items-center gap-3 px-3.5 py-3 sm:px-4">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9bc8ff]/30 bg-[#274765] text-[#d3eaff]"><UsersRound size={20}/></span>
      <button type="button" className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>
        <span className="min-w-0"><span className="block text-[15px]">Eladók közötti befizetések</span><span className="mt-0.5 block text-[11px] text-white/55">Ki adta ki? Ki vette át a pénzt? Melyik napra számít?</span></span>
        <span className="flex shrink-0 items-center gap-2 text-[#d3eaff]">{current?.data ? <span className="text-xs tabular-nums">{rows.length}{current.data.truncated?"+":""}</span>:null}<ChevronDown size={17} className={expanded?"rotate-180":""}/></span>
      </button>
      <button type="button" disabled={!current || current.loading} onClick={()=>setRetry(x=>x+1)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/75 hover:bg-white/10 disabled:opacity-40" aria-label="Befizetéskövetés frissítése"><RefreshCw size={15} className={!current||current.loading?"animate-spin":""}/></button>
    </div>
    {expanded ? <div className="space-y-2.5 border-t border-white/10 px-3.5 py-3 sm:px-4">
      <p className="text-[11px] leading-5 text-white/65">{admin ? "A kijelölt időszak elviteli vagy fizetési dátumához kapcsolódó esetek, az eladószűrő szerint. A többi termék- és fizetésszűrő nem vonatkozik erre a külön auditnézetre." : "A saját elviteleidet és a nálad rendezett, más eladóhoz tartozó vásárlásokat mutatja. Akkor is látszik, ha a fizetés napján nincs saját műszakod."} A befizetés a fizetés napján szerepel; az eredeti elvitel előzménye megmarad. Ezeket az összegeket nem adja hozzá még egyszer a napi bevételhez.</p>
      {!current || current.loading ? <p role="status" className="py-3 text-xs text-white/60">Befizetések ellenőrzése…</p> : current.error ? <p role="alert" className="rounded-lg border border-amber-200/20 bg-amber-500/10 p-3 text-xs text-amber-100">{current.error} A napi pénzügyi összesítés ettől független.</p> : <>
        {incomplete ? <p role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200/25 bg-amber-500/10 p-2.5 text-xs text-amber-100"><TriangleAlert size={16} className="shrink-0"/>{current.data?.truncated ? "A lista elérte az 1000 bizonylat-befizetés korlátot. Szűkítsd az időszakot. " : ""}Az érintett eltérések külön jelölve vannak.</p>:null}
        {!admin && rows.length>0 && !incomplete ? <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-[#9be9e5]/22 bg-[#244f55] p-3"><p className="text-[11px] text-white/70">Más kolléga elvitelére nálad befizetve · a kijelölt napon</p><p className="mt-1 text-lg tabular-nums text-[#d7fffd]">{money(sum(ownReceived))}</p><p className="text-[10px] text-white/55">Már szerepel a befizetéseid között.</p></div>
          <div className="rounded-xl border border-[#9bc8ff]/22 bg-[#293c55] p-3"><p className="text-[11px] text-white/70">A te elviteledre másnál befizetve · a kijelölt napon</p><p className="mt-1 text-lg tabular-nums text-[#d3eaff]">{money(sum(ownCollectedByOther))}</p><p className="text-[10px] text-white/55">Tájékoztatás; nem a te napi pénzbevételed.</p></div>
        </div> : null}
        {!rows.length ? <p className="rounded-xl border border-dashed border-white/15 py-3 text-center text-xs text-white/50">Nincs másik eladóhoz kapcsolódó befizetés a kijelölt időszakban.</p> : rows.map(item=>{
          const f=settlementAttributionFlags(item,from,to,employee);
          const PayIcon=item.method==="cash"?Banknote:item.method==="card"?CreditCard:Landmark;
          return <article key={item.id} className="rounded-[16px] border border-white/12 bg-[#293548] p-3 sm:p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><p className="text-[12px] text-white/85">{item.saleNumber}</p><p className="mt-1 text-[10px] text-[#cfe5ff]/80">{f.issueDay&&f.paidDay?"Elvitel és befizetés az időszakban":f.paidDay?"Befizetés a kijelölt időszakban":"Az időszakban kiadott termék későbbi befizetése"}</p></div>
              <div className="text-right"><p className="text-lg tabular-nums text-white">{money(item.amount)}</p><p className="text-[10px] text-white/50">Bizonylathoz könyvelt befizetés</p></div>
            </div>
            <div className="mt-3 grid items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_26px_minmax(0,1fr)]">
              <div className="rounded-xl border border-white/12 bg-[#354153] p-2.5"><p className="flex items-center gap-1.5 text-[10px] text-white/55"><ShoppingBag size={14}/>Eredetileg kiadta</p><p className="mt-1 break-words text-[14px] text-white">{item.originalActor||"Nem ismert"}{f.original&&!admin?" (te)":""}</p><p className="mt-1 text-[11px] text-white/56">{dateTime(item.soldAt)}</p><p className="mt-1 text-[10px] text-white/54">{item.saleType==="credit"?"Hiteles elvitel · eredeti nap":"Eredeti eladás · eredeti nap"}</p></div>
              <span className="hidden items-center justify-center text-[#a6d8ff] sm:flex"><ArrowRight size={18}/></span>
              <div className="rounded-xl border border-[#9be9e5]/25 bg-[#244f55] p-2.5"><p className="flex items-center gap-1.5 text-[10px] text-white/60"><PayIcon size={14}/>Pénzt átvette</p><p className="mt-1 break-words text-[14px] text-[#d7fffd]">{item.receiptActor||"Nem ismert"}{f.recipient&&!admin?" (te)":""}</p><p className="mt-1 text-[11px] text-white/62">{dateTime(item.paidAt)} · {methodLabel(item.method)}</p><p className="mt-1 text-[10px] text-[#d7fffd]/80">{item.warnings.length?"Elszámolás ellenőrzendő":"Befizetés elszámolása ezen a napon"}</p></div>
            </div>
            {item.lines.length ? <div className="mt-2 divide-y divide-white/8">{item.lines.map(line=><div key={line.lineId} className="flex flex-wrap justify-between gap-2 py-2 text-xs"><div className="min-w-0 flex-1"><p className="break-words text-white/85">{line.title}</p><p className="mt-0.5 text-[10px] text-white/48">{[line.productCode,line.colorName,line.size].filter(Boolean).join(" · ")}{line.dueAfter>0.005?` · hátralék a befizetés után: ${money(line.dueAfter)}`:""}</p></div><p className="shrink-0 tabular-nums text-[#d7fffd]">{money(line.amount)}</p></div>)}</div> : null}
            {item.unallocatedAmount>0.005 ? <p className="mt-2 rounded-lg bg-white/[0.045] p-2 text-[11px] text-white/65">{money(item.unallocatedAmount)} bizonylatszinten rendezve. Nincs pontos terméksori felosztás; nem becsüljük meg.</p>:null}
            {item.warnings.length ? <div className="mt-2 rounded-lg border border-amber-200/25 bg-amber-500/10 p-2 text-[11px] leading-5 text-amber-100">{item.warnings.map(w=><p key={w}>{w}</p>)}{item.paymentRowActors.length ? <p>Eladási fizetésnapló: {item.paymentRowActors.join(", ")}</p>:null}</div>:null}
            <p className="mt-2 flex items-center gap-1.5 border-t border-white/8 pt-2 text-[10px] text-white/50"><Clock3 size={12}/>Nem új eladás, nem új készletmozgás és nem kézi pénzátvezetés.</p>
          </article>;
        })}
      </>}
    </div>:null}
  </section>;
}
