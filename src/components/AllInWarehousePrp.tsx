import { RotateCcw, Tag, X } from "lucide-react";
import { parsePrpRon } from "../lib/aif/prp";

export type WarehousePrpFill = { variantId: string; prpRon: number };

export function warehousePrpFillMessage(rows?: WarehousePrpFill[]) {
  return rows?.length ? ` A PRP-t további ${rows.length} méretnél is kitöltöttük.` : "";
}

const displayPrice = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** PRP is informational. Never fall back to another price or a previous receipt. */
export function warehousePrp(item: { prpRon?: unknown; prp_ron?: unknown } | null | undefined) {
  return parsePrpRon(item?.prpRon !== undefined ? item.prpRon : item?.prp_ron) ?? null;
}

export function warehousePrpInput(item: Parameters<typeof warehousePrp>[0]): string {
  return warehousePrp(item)?.toFixed(2).replace(".", ",") ?? "";
}

export function sameWarehousePrp(a: string, b: string) {
  if (a === b) return true;
  const parsed = parsePrpRon(a);
  return parsed !== undefined && parsed === parsePrpRon(b);
}

export function verifyWarehousePrp(item: Parameters<typeof warehousePrp>[0], expected: number | null) {
  if ((item?.prpRon === undefined && item?.prp_ron === undefined) || warehousePrp(item) !== expected) {
    throw new Error("A PRP mentését nem sikerült visszaigazolni. Nyisd meg újra a terméket, és ellenőrizd az ajánlott árat.");
  }
}

export function WarehousePrpLine({ value }: { value: number | null }) {
  if (value == null) return null;
  return (
    <span title="Gyártó által ajánlott ár" className="mt-1 block text-[11px] font-normal leading-tight tabular-nums text-[#ccdae6]">
      PRP {displayPrice.format(value)} lei
    </span>
  );
}

export function WarehousePrpField({ id, value, initial = "", onChange, sellPrice, disabled }: {
  id: string;
  value: string;
  initial?: string;
  onChange: (value: string) => void;
  sellPrice: string;
  disabled?: boolean;
}) {
  const price = parsePrpRon(value);
  const invalid = price === undefined;
  const changed = !sameWarehousePrp(initial, value);
  const clearing = changed && price === null;
  const sale = Number(sellPrice.trim().replace(",", "."));
  const canUndo = changed && !!initial;
  const showAction = canUndo || !!value;
  const action = canUndo ? "Eredeti PRP visszaállítása" : "PRP mező ürítése";

  return (
    <div className="col-span-full grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-[#7bd7d4]/30 bg-[#29394a] p-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(160px,1fr)_minmax(110px,auto)]">
      <div className="col-span-full min-w-0 sm:col-span-1">
        <label htmlFor={id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white">
          <span className="inline-flex items-center gap-1 rounded-md bg-[#307073] px-2 py-1 text-[11px] font-semibold tracking-wide text-white">
            <Tag size={12} aria-hidden="true" /> PRP
          </span>
          Gyártó által ajánlott ár
        </label>
        <p id={id + "-hint"} className={`mt-1.5 text-[11px] leading-snug ${invalid ? "text-rose-200" : clearing ? "text-amber-100" : "text-white/70"}`}>
          {invalid ? "Pozitív összeget adj meg, legfeljebb két tizedessel." : clearing
            ? "Mentéskor csak ennél a méretnél törlődik a PRP."
            : "Azonos termék és szín esetén a többi méret üres PRP-jét is kitöltjük, ha az ár egyértelmű. Az eladási ár nem változik."}
        </p>
      </div>
      <div className="relative min-w-0">
        <input id={id} type="text" inputMode="decimal" autoComplete="off" disabled={disabled}
          value={value} onChange={(event) => onChange(event.target.value)} placeholder="Opcionális"
          aria-invalid={invalid} aria-describedby={id + "-hint"}
          className={`h-11 w-full min-w-0 rounded-xl border bg-[#35465a] pl-3 text-sm text-white tabular-nums outline-none placeholder:text-white/50 focus:border-[#80dad6] focus:ring-2 focus:ring-[#80dad6]/20 disabled:opacity-60 ${invalid ? "border-rose-300" : "border-white/20"} ${showAction ? "pr-[78px]" : "pr-12"}`} />
        <div className="absolute inset-y-0 right-1 flex items-center">
          <span className="pointer-events-none px-1.5 text-[11px] tracking-wide text-white/65">RON</span>
          {showAction ? (
            <button type="button" className="grid h-9 w-8 place-items-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-[#80dad6]"
              onClick={() => { onChange(canUndo ? initial : ""); document.getElementById(id)?.focus(); }}
              disabled={disabled} title={action} aria-label={action}>
              {canUndo ? <RotateCcw size={15} /> : <X size={15} />}
            </button>
          ) : null}
        </div>
      </div>
      <div className="min-w-0 border-white/15 text-right sm:border-l sm:pl-3">
        <div className="text-[10px] uppercase tracking-[0.12em] text-white/60">Előnézet</div>
        <div className="mt-0.5 text-sm font-medium leading-tight tabular-nums text-white">{Number.isFinite(sale) && sale > 0 ? displayPrice.format(sale) + " lei" : "–"}</div>
        <WarehousePrpLine value={price ?? null} />
      </div>
    </div>
  );
}
