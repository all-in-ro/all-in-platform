/** Gross manufacturer's suggested retail price in RON.
 * Missing means "no new recommendation". Invalid values must not silently become zero.
 */
export function parsePrpRon(raw: unknown): number | null | undefined {
  if (raw == null) return null;
  let amount: number;
  if (typeof raw === "number") {
    // Excel stores formula results as numbers, potentially with fractional bani.
    amount = Math.round((raw + Math.abs(raw) * Number.EPSILON) * 100) / 100;
  } else {
    if (typeof raw !== "string") return undefined;
    const value = raw.trim().replace(/[\u00a0\u202f]/g, " ");
    if (!value) return null;
    let text = value.replace(/\s*(?:ron|lei)$/i, "");
    if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(text)) text = text.replace(/\./g, "");
    else if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(text)) text = text.replace(/,/g, "");
    else if (/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(text)) text = text.replace(/ /g, "");
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return undefined;
    amount = Number(text.replace(",", "."));
  }
  return Number.isFinite(amount) && amount > 0 && amount <= 9_999_999_999.99 ? amount : undefined;
}
