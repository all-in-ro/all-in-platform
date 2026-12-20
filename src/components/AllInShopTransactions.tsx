import { useEffect, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronDown } from "lucide-react";
import { apiAifShopSaleDetail, type AifShopSaleDetailResponse } from "../lib/aif/api";

/** Small, high-contrast marks for the shop and manager transaction lists. */
export function AllInTransactionIcon({ returnOnly, size = 22 }: { returnOnly: boolean; size?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 28 28" fill="none"
      className="shrink-0" strokeLinecap="round" strokeLinejoin="round">
      {returnOnly ? (
        <>
          <path fill="#FFB568" d="M2.4 7 12.2 1.8a1.8 1.8 0 0 1 1.6 0L23.6 7 13 12.3Z" />
          <path fill="#FF852F" d="M1.8 8.6 12.1 13.8v10.6l-9.2-4.7a2 2 0 0 1-1.1-1.8Z" />
          <path fill="#F56013" d="m13.9 13.8 10.3-5.2v9.3a2 2 0 0 1-1.1 1.8l-9.2 4.7Z" />
          <path d="m7.4 4.4 10.8 5.5v3.4" stroke="#38271D" strokeWidth="1.7" strokeLinecap="butt" />
          <path d="M25 14.5v3.2a4.2 4.2 0 0 1-4.2 4.2h-7.5m3.9-4-4 4 4 4" stroke="#35271F" strokeWidth="5.6" />
          <path d="M25 14.5v3.2a4.2 4.2 0 0 1-4.2 4.2h-7.5m3.9-4-4 4 4 4" stroke="#FFAA4D" strokeWidth="2.8" />
        </>
      ) : (
        <>
          <path d="M3 13v-1a4.8 4.8 0 0 1 4.8-4.8H23m-4.6-4.6L23 7.2l-4.6 4.6" stroke="#B6FFF7" strokeWidth="3" />
          <path d="M25 15v1a4.8 4.8 0 0 1-4.8 4.8H5m4.6 4.6L5 20.8l4.6-4.6" stroke="#45E1CC" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}

export function AllInReturnBadge() {
  return (
    <span role="img" aria-label="Visszáru" title="Visszáru"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#ff973e]/55 bg-[#422f28] shadow-sm">
      <AllInTransactionIcon returnOnly size={26} />
    </span>
  );
}


export function AllInExchangeBadge({ rowNumber }: { rowNumber?: number | null }) {
  return (
    <span title="Csere" aria-label={rowNumber == null ? "Csere" : `Csere · ${rowNumber}. eladott terméksor`} role="img"
      className="inline-flex min-h-9 min-w-9 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#58dfce]/45 bg-[#1c434d] px-1 py-1.5">
      <AllInTransactionIcon returnOnly={false} size={21} />
      {rowNumber != null ? <span className="text-xs font-medium leading-none tabular-nums text-[#d7fffd]">{rowNumber}</span> : null}
    </span>
  );
}

export function AllInTransactionToggle({ returnOnly, expanded, panelId, onToggle }: {
  returnOnly: boolean;
  expanded: boolean;
  panelId: string;
  onToggle: () => void;
}) {
  return (
    <button type="button" aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} onClick={onToggle}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 text-[13px] font-medium text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${returnOnly
        ? "border-[#ff973e]/50 bg-[#503428] hover:bg-[#68412a] focus-visible:outline-[#ffa859]"
        : "border-[#88e8e2]/50 bg-[#1f555e] hover:bg-[#226e73] focus-visible:outline-[#8ee6e2]"}`}>
      <AllInTransactionIcon returnOnly={returnOnly} />
      {returnOnly ? "Visszáru" : "Csere"}
      <ChevronDown size={14} aria-hidden="true" className={expanded ? "rotate-180" : ""} />
    </button>
  );
}

function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMoney(value: unknown) {
  return `${numberValue(value).toLocaleString("ro-RO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} RON`;
}

function formatExactDateTime(value?: string | null) {
  if (!value) return "–";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "–";
  return date.toLocaleString("hu-HU", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function exchangeDifferenceLabel(value: number, returnOnly: boolean) {
  if (value > 0.005) return "Vevő ráfizetése";
  if (value < -0.005) return "Vevő javára";
  return returnOnly ? "Pénzügyi különbözet" : "Értékazonos csere";
}

export function AllInExchangeDetails({ locationCode, exchangeId, returnOnly, renderImage }: {
  locationCode: string;
  exchangeId: string;
  returnOnly: boolean;
  renderImage: (src: string | null | undefined, title: string) => ReactNode;
}) {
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
        if (!result.exchange) throw new Error("A bizonylat részletei nem érhetők el.");
        setDetail(result);
      })
      .catch(caught => { if (active) setError(caught instanceof Error ? caught.message : "A bizonylat részletei nem tölthetők be."); });
    return () => { active = false; };
  }, [locationCode, exchangeId, retry]);

  if (error) return <div role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-100">
    {error} <button type="button" className="ml-3 rounded-lg border border-white/15 px-3 py-1 text-white" onClick={() => setRetry(value => value + 1)}>Újrapróbálás</button>
  </div>;
  if (!detail?.exchange) return <p role="status" className="p-3 text-sm text-white/60">{returnOnly ? "Visszáru" : "Csere"} részleteinek betöltése…</p>;
  const exchange = detail.exchange;
  const returned = detail.returnedLines?.length ? detail.returnedLines : (detail.returnedLine ? [{ ...detail.returnedLine, quantity: exchange.returnedQty, lineTotal: exchange.returnCredit }] : []);
  const difference = numberValue(exchange.difference);
  const productList = (title: string, lines: typeof detail.lines, empty: string, incoming: boolean) => (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-black/10 p-3">
      <h4 className="mb-2 flex items-center gap-2 text-sm text-[#bdf8f5]">{incoming ? <ArrowDownLeft size={18} className="text-[#FFAA4D]" /> : <ArrowUpRight size={18} />} {title}</h4>
      {lines.length ? lines.map((line, index) => (
        <div key={`${line.id}-${index}`} className="flex flex-wrap gap-2 border-t sm:gap-3 border-white/[0.08] py-3 first:border-t-0">
          {renderImage(line.imageUrl, line.productTitle || "Termék")}
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <p className="break-words text-sm text-white">{line.productTitle || "Ismeretlen termék"}</p>
            <p className="mt-1 text-xs text-white/70">{[line.brandName, line.colorName, line.size, line.barcode || line.productCode].filter(Boolean).join(" • ")}</p>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-white/70">
              <span>{line.quantity} db × {formatMoney(line.unitPrice)}</span>
              <span className="text-sm tabular-nums text-white">{formatMoney(line.lineTotal)}</span>
            </div>
            {numberValue(line.listPrice) > numberValue(line.unitPrice) + 0.005 ? <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-white/85">
              <span>Listaár {formatMoney(line.listPrice)} / db</span>
              <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-[#93efe8]/70 bg-[#108D8B] px-2 py-1 font-semibold text-white">
                Kedvezmény <span className="rounded bg-white px-1.5 text-sm font-bold tabular-nums text-[#075957]">
                  {(numberValue(line.discountPercent) || (1 - numberValue(line.unitPrice) / numberValue(line.listPrice)) * 100).toLocaleString("ro-RO", { maximumFractionDigits: 2 })}%
                </span>
                {formatMoney(numberValue(line.listPrice) * numberValue(line.quantity) - numberValue(line.lineTotal))}
              </span>
            </p> : null}
          </div>
        </div>
      )) : <p className="py-2 text-xs text-white/70">{empty}</p>}
    </section>
  );
  return <div className="min-w-0 space-y-3 rounded-2xl border border-[#8ee6e2]/15 bg-[#243245] p-2 text-left [overflow-wrap:anywhere] sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/70">
      <span>{detail.saleNumber} · {formatExactDateTime(detail.soldAt)}</span>
      {detail.customerName ? <span className="break-words">{detail.customerName}</span> : null}
      {detail.actor ? <span>Rögzítette: {detail.actor}</span> : null}
    </div>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,285px),1fr))] gap-3">
      {productList("Visszahozott termékek", returned, "A visszahozott tétel adatai hiányoznak.", true)}
      {productList("Elvitt termékek", detail.lines, "A vevő nem vitt el másik terméket.", false)}
    </div>
    <div className="grid gap-2 sm:grid-cols-3">
      {[
        ["Visszahozott érték", exchange.returnCredit],
        ["Elvitt érték kedvezmény után", exchange.replacementTotal],
        [exchangeDifferenceLabel(difference, !detail.lines.length), Math.abs(difference)],
      ].map(([label, amount]) => <div key={String(label)} className="flex flex-wrap items-center justify-between gap-x-2 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 sm:block">
        <p className="text-[11px] text-white/70">{label}</p><p className="text-base tabular-nums text-white sm:mt-1 sm:text-lg">{formatMoney(Number(amount))}</p>
      </div>)}
    </div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-medium text-[#a2eee8]">
      {numberValue(exchange.settlementAmount) > 0.005 ? (
        <span>{exchange.settlementDirection === "out" ? "Visszafizetve a vevőnek" : exchange.settlementDirection === "in" ? "Vevőtől átvéve" : "Elszámolva"} · {formatMoney(exchange.settlementAmount)} · {detail.paymentLabel}</span>
      ) : null}
      {numberValue(exchange.voucherRestored) > 0.005 ? <span>Utalványra visszaírva · {formatMoney(exchange.voucherRestored)}</span> : null}
      {exchange.creditReturn ? <span>Tartozás csökkentése</span> : null}
      {!numberValue(exchange.settlementAmount) && !numberValue(exchange.voucherRestored) ? <span>Nincs pénzmozgás.</span> : null}
    </div>
    {detail.note ? <p className="whitespace-pre-wrap break-words text-xs text-white/70">{detail.note}</p> : null}
  </div>;
}
