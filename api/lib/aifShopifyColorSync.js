import { isDeepStrictEqual as same } from "node:util";
import * as shopify from "./aifShopify.js";
import { masterColorJoin, trustedColorName } from "./aifShopifyColorSource.js";
import { inspectShopifyColors, applyShopifyColors } from "./aifShopifyColors.js";

// Only this private bookkeeping table is writable locally. In particular,
// never touch the stock outbox, Shopify map, historical exports or variants.
const ddl = `CREATE TABLE IF NOT EXISTS aif_shopify_color_state (
  product_id text PRIMARY KEY, source jsonb NOT NULL,
  status text NOT NULL, details jsonb NOT NULL, checked_at timestamptz NOT NULL,
  next_check timestamptz NOT NULL, last_change jsonb, changed_at timestamptz
)`;
const prepared = new WeakSet();
const queues = new WeakMap();
const message = error => String(error?.message || "Shopify-hiba").slice(0,350);
async function prepare(db) {
  if (!prepared.has(db)) {
    await db.query(ddl);
    prepared.add(db);
  }
}

// Inventory, prices, timestamps and old supplier strings are deliberately
// absent from the source fingerprint. A new approved color or mapping takes
// precedence over the normal recheck delay. Keep unapproved siblings in the
// group too, since an option value can be shared across several variants.
const sources = `SELECT sm.shopify_product_id, sm.shopify_variant_id,
  sm.shopify_inventory_item_id, sm.sku, sm.sync_status,
  v.id AS variant_id,v.model_id,m.brand_id,v.barcode,v.internal_sku,v.color_code,
  v.status AS variant_status,m.status AS model_status,
  aif_master.color_id AS master_color_id,aif_master.name_ro AS master_color_name,
  aif_master.hex AS master_hex,v.updated_at AS priority
  FROM aif_shopify_variant_map sm
  JOIN aif_product_variants v ON v.id=sm.variant_id
  JOIN aif_product_models m ON m.id=v.model_id
  ${masterColorJoin}`;

const grouped = (predicate = "") => `
  SELECT shopify_product_id AS product_id, max(priority) AS priority,
         jsonb_agg(to_jsonb(src)-'priority' ORDER BY variant_id) AS source
    FROM (${sources} ${predicate}) src
   GROUP BY shopify_product_id`;
const eligible = `bool_or(master_color_id IS NOT NULL AND btrim(master_color_name) <> ''
  AND variant_status='active' AND model_status='active' AND sync_status IN ('mapped','synced'))`;
const currentRows = async (db,id) => (await db.query(
  grouped("WHERE sm.shopify_product_id=$1"),[id])).rows[0]?.source || [];

export function aifColorSyncEnabled(api = shopify) {
  const flag=String(process.env.SHOPIFY_COLOR_SYNC_ENABLED ?? "").trim();
  return api.getAifShopifyPublicConfig().enabled && (!flag || /^(?:true|1|yes|on|igen)$/i.test(flag));
}

async function dueProducts(db) {
  const {rows}=await db.query(`SELECT p.product_id
    FROM (${grouped()} HAVING ${eligible}) p
    LEFT JOIN aif_shopify_color_state s USING(product_id)
    WHERE s.source IS DISTINCT FROM p.source OR s.next_check <= now()
    ORDER BY (s.source IS DISTINCT FROM p.source) DESC, s.checked_at ASC NULLS FIRST,
      p.priority DESC NULLS LAST, p.product_id
    LIMIT 15`);
  return rows.map(r=>r.product_id);
}

async function remember(db, id, rows, status, details, changed=false) {
  const wait = status === "retry" ? "15 minutes" :
    status === "skipped" || status === "partial" ? "1 day" : "7 days";
  await db.query(`INSERT INTO aif_shopify_color_state AS old
    (product_id,source,status,details,checked_at,next_check,last_change,changed_at)
    VALUES($1,$2::jsonb,$3,$4::jsonb,now(),now()+$5::interval,
           CASE WHEN $6 THEN $4::jsonb END,CASE WHEN $6 THEN now() END)
    ON CONFLICT(product_id) DO UPDATE SET
      source=excluded.source,status=excluded.status,details=excluded.details,
      checked_at=excluded.checked_at,next_check=excluded.next_check,
      last_change=coalesce(excluded.last_change,old.last_change),
      changed_at=coalesce(excluded.changed_at,old.changed_at)`,
    [id,JSON.stringify(rows),status,JSON.stringify(details),wait,changed]);
}

export async function aifColorStatus(db) {
  const ready=(await db.query("SELECT to_regclass('aif_shopify_color_state') IS NOT NULL AS ready")).rows[0].ready;
  const counts=await db.query(`SELECT count(*)::int AS linked_variants,
    (count(*) FILTER(WHERE master_color_id IS NOT NULL AND btrim(master_color_name)<>''
      AND variant_status='active' AND model_status='active' AND sync_status IN ('mapped','synced')))::int AS with_master
    FROM (${sources}) q`);
  const result={ready,counts:counts.rows[0]};
  if (ready) {
    result.states=(await db.query(`SELECT CASE WHEN p.source IS DISTINCT FROM s.source THEN 'pending'
      ELSE s.status END AS state,count(*)::int AS products FROM (${grouped()} HAVING ${eligible}) p
      LEFT JOIN aif_shopify_color_state s USING(product_id) GROUP BY 1 ORDER BY 1`)).rows;
    result.recent=(await db.query(`SELECT product_id,details->>'handle' AS handle,
      status,coalesce(details->>'error',details->'skipped'->>0) AS reason
      FROM aif_shopify_color_state WHERE status IN ('skipped','partial','retry')
      ORDER BY checked_at DESC LIMIT 10`)).rows;
  }
  return result;
}

function summarize(preview) {
  const {product,plan,palette} = preview;
  return {handle:product.handle,colors:plan.approved.map(({before,name,hex,members}) =>
    ({before,name,hex,members})),renamed:plan.renames.length,palette:!!palette,skipped:plan.skipped};
}

async function processProduct(db, id, rows, api, barcode = null) {
  let guard, verifiedRename;
  try {
    const preview=await inspectShopifyColors(api,id,rows);
    const details=summarize(preview);
    // A request for one barcode can change the label it shares with other
    // sizes. It must not be used to approve a different Shopify color.
    if (barcode) {
      const match = rows.find(row=>row.barcode===barcode);
      const variant = preview.product.variants.find(v=>v.id===match?.shopify_variant_id);
      const value = preview.product.options.find(o=>o.id===preview.plan.optionId);
      const selected=variant?.selectedOptions?.find(o=>o.name===value?.name)?.optionValue?.id;
      if (!preview.plan.approved.some(c=>c.id===selected) ||
          preview.plan.approved.some(c=>c.id!==selected)) {
        return {...details,status:"skipped",renamed:0,palette:false,
          skipped:[...details.skipped,"Az egyedi futtatás csak egyetlen igazolt, a vonalkódhoz tartozó színt kezel."]};
      }
    }
    const change = !!(details.renamed || details.palette);
    if (change) {
      guard = await api.acquireAifShopifyProcessLock(db);
      if (!guard.locked) return {status:"busy",productId:id};
      const confirmLocal = async () => {
        if (!aifColorSyncEnabled(api) || !same(rows,await currentRows(db,id)))
          throw new Error("Megváltozott a helyi szín vagy a párosítás, új ellenőrzés szükséges.");
      };
      await applyShopifyColors(api,preview,confirmLocal,() => {
        verifiedRename={...details,palette:false};
      });
    }
    const status = !details.colors.length ? "skipped" : details.skipped.length ? "partial" :
      change ? "changed" : "ok";
    await remember(db,id,rows,status,details,change);
    return {status,...details};
  } catch (error) {
    const details={...verifiedRename,error:verifiedRename
      ? "A névváltás igazolva, a színminta ellenőrzése hátravan. " + message(error)
      : message(error)};
    await remember(db,id,rows,"retry",details,!!verifiedRename);
    return {status:"retry",productId:id,...details};
  } finally {
    if (guard?.locked) await guard.release();
  }
}

// Read-only unless the caller explicitly requests a one-product sync.
export async function aifColorByBarcode(db, barcode, apply=false, api=shopify) {
  if (!/^\d{8,14}$/.test(barcode)) throw new Error("Érvénytelen vonalkód.");
  const found=(await db.query(`SELECT v.id, v.color_code, v.color_name, v.status,
        aif_master.name_ro, aif_master.hex, sm.shopify_product_id,sm.shopify_variant_id
      FROM aif_product_variants v JOIN aif_product_models m ON m.id=v.model_id
      ${masterColorJoin}
      LEFT JOIN aif_shopify_variant_map sm ON sm.variant_id=v.id
      WHERE v.barcode=$1 AND v.status IS DISTINCT FROM 'archived' AND m.status IS DISTINCT FROM 'archived'`,[barcode])).rows;
  if (found.length!==1) throw new Error("Nincs egyetlen azonosítható variáns ezzel a vonalkóddal.");
  const local=found[0], id=local.shopify_product_id;
  if (!id) return {local,status:"skipped",skipped:["Hiányzik a Shopify-párosítás."]};
  const rows=await currentRows(db,id);
  if (!apply) {
    const preview=await inspectShopifyColors(api,id,rows);
    const variant=preview.product.variants.find(v=>v.id===local.shopify_variant_id);
    return {local,status:"preview",shopify:variant?.selectedOptions?.map(o=>o.name+" = "+o.value),
      ...summarize(preview)};
  }
  if (!aifColorSyncEnabled(api)) throw new Error("A Shopify színszinkron ki van kapcsolva.");
  await prepare(db);
  return {local,...await processProduct(db,id,rows,api,barcode)};
}

// One product per tick. Cache just the IDs, never a color or write decision.
export async function processAifShopifyColorSync(db,api=shopify) {
  if (!aifColorSyncEnabled(api)) return {status:"disabled"};
  await prepare(db);
  let ids=queues.get(db);
  if (!ids?.length) {
    ids=await dueProducts(db);
    queues.set(db,ids);
  }
  if (!ids.length) return {status:"idle"};
  const id=ids.shift();
  const rows=await currentRows(db,id);
  if (!rows.length) return {status:"skipped"};
  if (!rows.some(row=>trustedColorName(row))) {
    const details={skipped:["Nincs érvényes színtörzs."]};
    await remember(db,id,rows,"skipped",details);
    return {status:"skipped",...details};
  }
  return processProduct(db,id,rows,api);
}
