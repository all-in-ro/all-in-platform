import { useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import type { CellObject } from "xlsx";
import { parsePrpRon } from "../lib/aif/prp";

type Variant = { id: string; barcode: string; title: string; color: string; size: string; prpRon: number | null };
type Entry = { row: number; barcode: string; size: string; next?: number; reason?: string; variant?: Variant };
type Change = { id: string; barcode: string; previous: number | null; next: number };
type Preview = { entries: Entry[]; blank: number; changes: Change[]; unchanged: number };
type Props = { onSaved: (rows: { variantId: string; prpRon: number }[]) => void };

const money = new Intl.NumberFormat("hu-HU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const normal = (v: unknown) => String(v ?? "").trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const sizeKey = (s: string) => normal(s).replace(/\s/g, "").replace(",", ".").replace(/^(ONESIZE|OSFM|OSFA)$/, "OS");
const validCode = (s: string) => /^\d{8,14}$/.test(s);
const button = "inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.08] px-2.5 text-[11px] text-white hover:bg-white/[0.13] disabled:opacity-40";
const pageSize = 40;

function readCode(cell?: CellObject): string {
  if (cell?.t === "s") return String(cell.v).trim();
  if (cell?.t !== "n" || !Number.isSafeInteger(cell.v)) return "";
  // Keep zero-padded Excel formatting, but never use a rounded scientific display.
  const text = cell.w?.trim() || "";
  return /^\d+$/.test(text) && Number(text) === cell.v ? text : String(cell.v);
}

async function post<T>(action: "preview" | "commit", body: object): Promise<T> {
  const res = await fetch("/api/aif/prp-import/" + action, {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result) throw new Error(result?.error || "A szerver nem elérhető. Kérj új előnézetet.");
  return result;
}

async function preview(file: File): Promise<Preview> {
  const [XLSX, data] = await Promise.all([import("xlsx"), file.arrayBuffer()]);
  const book = XLSX.read(data, { type: "array", sheets: 0, cellDates: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet?.["!ref"]) throw new Error("Az első munkalap üres.");
  const { s, e } = XLSX.utils.decode_range(sheet["!ref"]);
  const cell = (r: number, c: number): CellObject | undefined => sheet[XLSX.utils.encode_cell({ r, c })];
  let header = -1, code = -1, prp = -1, size = -1;
  for (let r = s.r; r <= Math.min(e.r, s.r + 39); r++) {
    const cols = { code: [] as number[], prp: [] as number[], size: [] as number[] };
    for (let c = s.c; c <= e.c; c++) {
      const key = normal(cell(r, c)?.v).replace(/[\s._()\/-]/g, "");
      if (/^(COD(DE)?BARE|BARCODE|EAN(13)?|VONALKOD)$/.test(key)) cols.code.push(c);
      if (/^(PRP|RRP|MSRP|PRETRECOMANDAT|AJANLOTTAR)(RON|LEI)?$/.test(key)) cols.prp.push(c);
      if (/^(MARIME|SIZE|MERET)$/.test(key)) cols.size.push(c);
    }
    if (!cols.code.length || !cols.prp.length) continue;
    if (cols.code.length > 1 || cols.prp.length > 1 || cols.size.length > 1) {
      throw new Error("Több azonos típusú oszlop van. Egy vonalkód, egy PRP és legfeljebb egy méretoszlop maradjon.");
    }
    header = r; code = cols.code[0]; prp = cols.prp[0]; size = cols.size[0] ?? -1;
    break;
  }
  if (header < 0) throw new Error("Az első munkalapon egy sorban kell szerepelnie a CodBare és a PRP (RON) fejlécnek.");

  const entries: Entry[] = [];
  const groups = new Map<string, Entry[]>();
  let blank = 0;
  for (let r = header + 1; r <= e.r; r++) {
    const raw = cell(r, prp);
    const barcode = readCode(cell(r, code));
    const amount = raw?.t === "n" && /[€$£%]|\b(EUR|USD|HUF|GBP|PLN|FT|CHF)\b/i.test(raw.w || "")
      ? undefined
      : raw && raw.t !== "n" && raw.t !== "s" ? undefined : parsePrpRon(raw?.v);
    if (amount === null) {
      if (barcode) blank++;
      continue;
    }
    if (entries.length >= 10000) throw new Error("Egyszerre legfeljebb 10 000 kitöltött PRP-sor frissíthető.");
    const entry: Entry = { row: r + 1, barcode, size: size < 0 ? "" : String(cell(r, size)?.v ?? "").trim(), next: amount };
    entries.push(entry);
    if (!validCode(barcode)) { entry.reason = "Hibás vagy hiányzó vonalkód"; continue; }
    if (amount === undefined) entry.reason = "Hibás PRP · pozitív RON-érték kell";
    if (!groups.has(barcode)) groups.set(barcode, []);
    groups.get(barcode)!.push(entry);
  }

  // The workbook stays local. Only exact barcode lookups leave the browser before confirmation.
  const barcodes: string[] = [];
  for (const [barcode, group] of groups) {
    const first = group[0];
    const sizes = new Set(group.map(row => sizeKey(row.size)).filter(Boolean));
    if (sizes.size > 1 || group.some(row => row.reason || row.next !== first.next)) {
      for (const row of group) row.reason ||= "Ütköző adatok azonos vonalkódnál";
      continue;
    }
    first.size ||= group.find(row => row.size)?.size || "";
    for (const row of group.slice(1)) row.reason = "Ismétlődő sor";
    barcodes.push(barcode);
  }
  const matches = new Map<string, Variant | null>();
  if (barcodes.length) {
    const { items } = await post<{ items: Variant[] }>("preview", { barcodes });
    for (const v of items) matches.set(v.barcode, matches.has(v.barcode) ? null : v);
  }

  const changes: Change[] = [];
  let unchanged = 0;
  for (const row of entries) {
    if (row.reason || row.next === undefined) continue;
    const variant = matches.get(row.barcode);
    if (!variant) {
      row.reason = variant === null ? "Több találat a raktárban" : "Nincs találat a raktárban";
      continue;
    }
    row.variant = variant;
    if (row.size && sizeKey(row.size) !== sizeKey(variant.size)) row.reason = "Eltérő méret · Excel " + row.size;
    else if (row.next === variant.prpRon) { row.reason = "Változatlan"; unchanged++; }
    else changes.push({ id: variant.id, barcode: variant.barcode, previous: variant.prpRon, next: row.next });
  }
  return { entries, blank, changes, unchanged };
}

export default function AllInPrpImport({ onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<Preview>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(0);
  const [page, setPage] = useState(0);
  const [skippedOnly, setSkippedOnly] = useState(false);

  function reset() {
    setState(undefined); setPage(0); setSkippedOnly(false); setError(""); setSaved(0);
  }

  async function load(file: File) {
    reset(); setBusy("Előnézet készítése…");
    try { setState(await preview(file)); }
    catch (e) { setError(e instanceof Error ? e.message : "Az Excel nem olvasható."); }
    finally { setBusy(""); }
  }

  async function save() {
    const changes = state?.changes;
    if (!changes?.length || busy || saved || error) return;
    setBusy("PRP-k mentése…");
    try {
      const result = await post<{ updated: number }>("commit", { changes });
      if (result.updated !== changes.length) throw new Error("Ellenőrizd az eredményt egy új előnézettel.");
      setSaved(result.updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : "A mentés nem ellenőrizhető. Kérj új előnézetet.");
      return;
    } finally { setBusy(""); }
    onSaved(changes.map(c => ({ variantId: c.id, prpRon: c.next })));
  }

  const skipped = state ? state.entries.length - state.changes.length - state.unchanged : 0;
  const rows = state?.entries.filter(row => !skippedOnly || (row.reason && row.reason !== "Változatlan")) || [];
  const pages = Math.ceil(rows.length / pageSize);

  return <>
    <button type="button" className={button} onClick={() => dialog.current?.showModal()}>
      <FileSpreadsheet size={15} className="text-teal-200" /> PRP Excel
    </button>
    <dialog ref={dialog} onClose={reset} onCancel={e => { if (busy) e.preventDefault(); }} aria-label="PRP frissítése Excelből"
      className="m-auto w-[min(94vw,920px)] overflow-hidden rounded-2xl border border-white/15 bg-[#303a4c] p-0 text-sm text-white shadow-2xl backdrop:bg-black/60">
      <div className="flex max-h-[85vh] flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 text-base font-semibold"><FileSpreadsheet size={20} className="text-teal-200" /> Ajánlott árak frissítése Excelből</h2>
          <button type="button" className={button} disabled={!!busy} onClick={() => dialog.current?.close()}><X size={14} /> Bezárás</button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-slate-200">
          <div>Az első munkalap <b>CodBare</b> és <b>PRP</b> oszlopát használjuk. Az árakat RON-ban add meg.<br/>
            Az üres PRP nem töröl. A készlet, a vételár és az eladási ár változatlan marad.</div>
          <input type="file" accept=".xlsx,.xls" hidden ref={input} onChange={e => {
            const file = e.target.files?.[0]; e.target.value = ""; if (file) void load(file);
          }} />
          <button type="button" className={button} disabled={!!busy} onClick={() => input.current?.click()}><Upload size={14} /> Excel kiválasztása</button>
        </div>
        {busy && <div role="status" className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> {busy}</div>}
        {error && <div role="alert" className="text-rose-200">{error}</div>}
        {saved > 0 && <div role="status" className="flex items-center gap-2 text-teal-200"><CheckCircle2 size={18}/> {saved} ajánlott ár frissítve.</div>}
        {state && !saved && <>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <b className="text-teal-200">{state.changes.length} frissíthető</b>
            <span>{state.unchanged} változatlan</span><span>{state.blank} üres PRP</span>
            <button type="button" disabled={!skipped} aria-pressed={skippedOnly} className={button}
              onClick={() => { setSkippedOnly(!skippedOnly); setPage(0); }}>
              {skippedOnly ? "Összes sor" : skipped + " kihagyva" + (skipped ? " · okok" : "")}
            </button>
          </div>
          {!rows.length ? <p>Nincs kitöltött PRP. Töltsd ki a PRP oszlopot, majd válaszd ki újra a fájlt.</p> :
          <div className="overflow-auto rounded-xl border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#202b3c] text-slate-200"><tr>
                {["Sor", "Vonalkód", "Termék · szín · méret", "Régi PRP", "Új PRP", "Eredmény"].map(h => <th className="p-2.5" key={h}>{h}</th>)}
              </tr></thead>
              <tbody>{rows.slice(page * pageSize, (page + 1) * pageSize).map(({ row, barcode, variant, next, reason }) =>
                <tr key={row} className="border-t border-white/10 odd:bg-white/[0.025]">
                  <td className="p-2.5 text-slate-300">{row}</td>
                  <td className="p-2.5 font-mono">{validCode(barcode) ? barcode : "—"}</td>
                  <td className="max-w-[260px] break-words p-2.5">{variant ? [variant.title, variant.color, variant.size].filter(Boolean).join(" · ") : "—"}</td>
                  <td className="whitespace-nowrap p-2.5 tabular-nums text-slate-300">{variant?.prpRon == null ? "—" : money.format(variant.prpRon)}</td>
                  <td className="whitespace-nowrap p-2.5 font-semibold tabular-nums">{next ? money.format(next) : "—"}</td>
                  <td className={reason ? "p-2.5 text-amber-100" : "p-2.5 text-teal-200"}>{reason || "Frissíthető"}</td>
                </tr>)}</tbody>
            </table>
          </div>}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {pages > 1 && <>
              <button type="button" className={button} disabled={!page} onClick={() => setPage(page - 1)}>Előző</button>
              <span>{page + 1} / {pages}</span>
              <button type="button" className={button} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Következő</button>
            </>}
            <button type="button" className="ml-auto rounded-xl border border-teal-100/20 bg-teal-700 px-4 py-2 font-semibold hover:bg-teal-600 disabled:opacity-40"
              onClick={() => void save()} disabled={!state.changes.length || !!busy || !!error}>{state.changes.length} PRP mentése</button>
          </div>
        </>}
      </div>
    </dialog>
  </>;
}
