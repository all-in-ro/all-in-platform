// Gross recommended retail price per inventory unit in RON. It is not a
// transaction price, a discount, a cost or a base for TVA/currency conversion.
const schemas = new WeakMap();

export function ensureAifPrpSchema(pool) {
  let ready = schemas.get(pool);
  if (!ready) {
    ready = (async () => {
      // Avoid taking a table-wide DDL lock on every new process after rollout.
      const current = await pool.query(`
        SELECT 1 FROM pg_attribute
        WHERE attrelid='aif_product_variants'::regclass
          AND attname='prp_ron' AND attnum > 0 AND NOT attisdropped
      `);
      if (!current.rows.length) {
        await pool.query(`
          ALTER TABLE aif_product_variants
            ADD COLUMN IF NOT EXISTS prp_ron numeric(12,2)
            CHECK (prp_ron > 0 AND prp_ron <= 9999999999.99)
        `);
      }
    })().catch(error => {
      schemas.delete(pool);
      throw error;
    });
    schemas.set(pool, ready);
  }
  return ready;
}

// Same input contract as src/lib/aif/prp.ts: null = empty, undefined = invalid.
export function parsePrpRon(raw) {
  if (raw == null) return null;
  let amount;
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

export const PRP_ERROR = 'Hibás PRP. Adj meg pozitív RON-összeget legfeljebb két tizedessel, vagy hagyd üresen.';

export function readPrpRon(source, raw = {}) {
  // A deliberately emptied draft must not re-fill itself from the original cell.
  if (Object.hasOwn(source, 'prpRon')) return parsePrpRon(source.prpRon);
  if (Object.hasOwn(source, 'prp_ron')) return parsePrpRon(source.prp_ron);
  const values = Object.entries(raw || {})
    .filter(([header]) => /^(?:prp|rrp|msrp)(?:\s*\(?(?:ron|lei)\)?)?$/i.test(header.trim()))
    .map(([, value]) => parsePrpRon(value))
    .filter(value => value !== null);
  if (!values.length) return null;
  return values.every(v => v === values[0]) ? values[0] : undefined;
}
