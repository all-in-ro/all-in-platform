// PRP is a per-variant RON recommendation. Only missing values may be inherited.
// Keep the decision in the database transaction, independent of UI pagination.
import { aifGalleryIdentityPart as key } from "./aifImageGallery.js";
import { masterColorJoin, trustedColorName } from "./aifShopifyColorSource.js";
import { parsePrpRon } from "./aifPrp.js";

const codeExpression = `coalesce(nullif(btrim(v.attributes->>'manualProductCode'),''),
  sc.code,nullif(btrim(v.attributes->>'legacyProductCode'),''))`;
const supplier = `LEFT JOIN LATERAL (
  SELECT min(btrim(s.supplier_product_code)) AS code,
    count(distinct lower(btrim(s.supplier_product_code)))::int AS codes
    FROM aif_variant_supplier_codes s
   WHERE s.variant_id=v.id AND s.is_active IS NOT FALSE AND btrim(s.supplier_product_code)<>''
) sc ON true`;

export async function prpIdsByProductCode(db, productCode) {
  const {rows}=await db.query(`SELECT v.id::text FROM aif_product_variants v
    JOIN aif_product_models m ON m.id=v.model_id ${supplier}
    WHERE m.status='active' AND v.status='active' AND lower(${codeExpression})=lower($1)
    ORDER BY v.id`,[productCode]);
  return rows.map(row=>row.id);
}

export async function loadPrpSizes(db, ids, lock=false) {
  if (!ids.length) return [];
  const {rows}=await db.query(`SELECT v.id::text,v.model_id::text,v.status,m.status AS model_status,
      btrim(v.barcode) AS barcode,m.title_ro AS title,v.size,v.color_name AS color,v.color_code,
      v.sell_price::float8 AS sell, v.prp_ron::float8 AS "prpRon",
      (v.attributes->>'prpManuallyCleared' = 'true') AS cleared,
      ${codeExpression} AS product_code,
      (sc.codes>1 OR (nullif(btrim(v.attributes->>'manualProductCode'),'') IS NOT NULL AND
       sc.code IS NOT NULL AND lower(btrim(v.attributes->>'manualProductCode'))<>lower(sc.code))) AS ambiguous,
      aif_master.color_id AS master_color_id, aif_master.name_ro AS master_color_name
    FROM aif_product_variants v JOIN aif_product_models m ON m.id=v.model_id
    ${supplier}
    ${masterColorJoin}
    WHERE v.model_id IN (SELECT model_id FROM aif_product_variants WHERE id=ANY($1::uuid[]))
    AND v.status IS DISTINCT FROM 'archived' AND m.status IS DISTINCT FROM 'archived'
    ORDER BY v.id ${lock ? "FOR UPDATE OF v FOR SHARE OF m" : ""}`, [ids]);
  return rows;
}

function identity(value) {
  const v=key(value);
  return /[\p{L}\p{N}]/u.test(v) && !/^(?:na|n\/a|null|none|undefined|unknown|nincs|ismeretlen|necunoscut|default)$/i.test(v) ? v : "";
}

export function planPrpSizes(rows, seedIds, proposed = new Map(), onlyTargets = null) {
  const sources=new Set(seedIds), groups=new Map(), fills=[], skipped=[];
  for (const row of rows) {
    if (row.status!=="active" || row.model_status!=="active") continue;
    const product=identity(row.product_code), code=identity(row.color_code);
    const color=identity(trustedColorName(row) || row.color);
    if (!row.model_id || !product || (!code && !color)) {
      if (sources.has(row.id)) skipped.push("Hiányos termékkód vagy szín.");
      continue;
    }
    const groupKey=JSON.stringify([row.model_id,product,code,code ? "" : color]);
    if (!groups.has(groupKey)) groups.set(groupKey,[]);
    groups.get(groupKey).push({row,color:color===code ? "" : color, price:proposed.has(row.id) ? proposed.get(row.id) : row.prpRon});
  }
  for (const members of groups.values()) {
    if (!members.some(m=>sources.has(m.row.id))) continue;
    const blanks=members.filter(({row,price})=>price===null && !row.cleared && (!onlyTargets || onlyTargets.has(row.id)));
    if (!blanks.length) continue;
    const unique = arr=>new Set(arr).size;
    const sizes=members.map(m=>identity(m.row.size)), codes=members.map(m=>m.row.barcode);
    const prices=members.map(m=>m.price).filter(p=>p!==null);
    const selling=members.map(m=>m.row.sell);
    const why=members.some(m=>m.row.ambiguous) ? "eltérő termékkódok" :
      unique(members.map(m=>m.color).filter(Boolean))!==1 ? "hiányzó vagy ütköző színnevek" :
      sizes.some(s=>!s) || unique(sizes)!==members.length ? "bizonytalan méretek" :
      codes.some(c=>!/^\d{8,14}$/.test(c || "")) || unique(codes)!==members.length ? "bizonytalan vonalkódok" :
      unique(selling)!==1 || !(selling[0]>0) ? "eltérő vagy hiányzó eladási ár" :
      !prices.length ? "nincs megadott PRP" :
      unique(prices)!==1 || !(prices[0]>0) || parsePrpRon(prices[0])!==prices[0] ? "eltérő vagy érvénytelen PRP" : "";
    if (why) { skipped.push(members[0].row.product_code+" · "+why);continue; }
    for (const {row} of blanks) {
      const {id,barcode,title,size,prpRon}=row;
      fills.push({id,barcode,previous:null,next:prices[0],
        variant:{id,barcode,title,size,prpRon,color:trustedColorName(row) || row.color}});
    }
  }
  return {fills,skipped};
}

// Caller owns the transaction and the row locks. Never overwrite a non-null
// value, even if an old plan is inadvertently supplied.
export async function writePrpFills(client, fills) {
  if (!fills.length) return [];
  const {rows}=await client.query(`UPDATE aif_product_variants v SET prp_ron=c.next, updated_at=now()
    FROM jsonb_to_recordset($1::jsonb) c(id uuid,barcode text,next numeric)
    WHERE v.id=c.id AND btrim(v.barcode)=c.barcode AND v.prp_ron IS NULL AND v.status='active'
      AND (v.attributes->>'prpManuallyCleared') IS DISTINCT FROM 'true'
    RETURNING v.id::text AS "variantId",v.prp_ron::float8 AS "prpRon"`,[JSON.stringify(fills)]);
  if (rows.length!==fills.length) throw Object.assign(new Error("A méretek időközben változtak."),{code:"stale_prp_sizes"});
  return rows;
}

export async function fillPrpSizes(client, ids, {onlySupplied=false}={}) {
  const rows=await loadPrpSizes(client,ids,true);
  const plan=planPrpSizes(rows,ids,new Map(),onlySupplied ? new Set(ids) : null);
  return writePrpFills(client,plan.fills);
}
