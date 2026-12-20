// Display-only RON reference price. No product price/discount or stock mutation.
// Reconciliation creates the same variant map for CSV exports and existing
// products. Watch the current mapping, not a possibly outdated export snapshot.
import * as shopify from "./aifShopify.js";
import { ensureAifPrpSchema } from "./aifPrp.js";
import { fillPrpSizes } from "./aifPrpSizes.js";

const field = { namespace: "custom", key: "prp_ron" };
const type = "number_decimal";
const readyPools = new WeakSet();

const readQuery = `query AifPrpRead($ids:[ID!]!) {
  shop { currencyCode }
  nodes(ids:$ids) {
    ... on ProductVariant {
      id sku barcode product { id status } inventoryItem { id }
      prp: metafield(namespace:"custom",key:"prp_ron") { type value compareDigest }
    }
  }
}`;
const setMutation = `mutation AifPrpSet($fields:[MetafieldsSetInput!]!) {
  metafieldsSet(metafields:$fields) {
    metafields { namespace key type value owner { ... on ProductVariant { id } } }
    userErrors { message field }
  }
}`;
const deleteMutation = `mutation AifPrpDelete($fields:[MetafieldIdentifierInput!]!) {
  metafieldsDelete(metafields:$fields) {
    deletedMetafields { ownerId namespace key }
    userErrors { message field }
  }
}`;

const schema = `CREATE TABLE IF NOT EXISTS aif_shopify_prp_state (
  variant_id uuid NOT NULL REFERENCES aif_product_variants(id) ON DELETE CASCADE,
  remote_id text NOT NULL,
  source jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('sending','done','retry','blocked')),
  last_value text, intent text, last_error text,
  next_attempt_at timestamptz NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (variant_id, remote_id)
)`;

// A blank on an untracked variant is never an instruction to delete anything.
// Keep a persistent write intent for lost replies and process restarts. A new
// mapping cannot inherit the previous Shopify owner's clear instruction.
const candidates = `SELECT v.id AS variant_id, m.shopify_variant_id AS remote_id,
  jsonb_build_object('amount',v.prp_ron::text,'sku',m.sku,'internalSku',v.internal_sku,
    'barcode',v.barcode,'productId',m.shopify_product_id,'inventoryId',m.shopify_inventory_item_id) AS source,
  q.source AS previous, q.status, q.last_value, q.intent, q.next_attempt_at, q.last_error, q.updated_at AS checked_at
  FROM aif_product_variants v
  JOIN aif_product_models p ON p.id=v.model_id
  JOIN aif_shopify_variant_map m ON m.variant_id=v.id
  LEFT JOIN aif_shopify_prp_state q ON q.variant_id=v.id AND q.remote_id=m.shopify_variant_id
  WHERE COALESCE(v.status,'active')='active' AND COALESCE(p.status,'active')='active'
    AND COALESCE(m.sync_status,'mapped') NOT IN ('blocked','error','failed')
    AND (v.prp_ron IS NOT NULL OR q.last_value IS NOT NULL OR q.intent IS NOT NULL)`;
const due = `SELECT * FROM (${candidates}) s
  WHERE source IS DISTINCT FROM previous OR (status <> 'done' AND next_attempt_at <= now())
    OR (status='done' AND source->>'amount' IS NOT NULL AND checked_at <= now()-interval '24 hours')
  ORDER BY (source IS DISTINCT FROM previous) DESC, next_attempt_at NULLS FIRST, variant_id
  LIMIT $1`;

async function readiness(db) {
  const { rows } = await db.query(`SELECT
    to_regclass('aif_product_variants') IS NOT NULL AS variants,
    EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('aif_product_variants')
      AND attname='prp_ron' AND NOT attisdropped) AS prices,
    to_regclass('aif_shopify_variant_map') IS NOT NULL AS mappings,
    to_regclass('aif_shopify_prp_state') IS NOT NULL AS tracking`);
  return rows[0];
}

export async function aifShopifyPrpStatus(db) {
  const tables = await readiness(db);
  if (!tables.prices || !tables.mappings) return { tables };
  const counts = await db.query(`SELECT count(*)::int AS products_with_prp,
    count(m.variant_id)::int AS mapped,
    count(*) FILTER (WHERE m.sync_status IN ('blocked','error','failed'))::int AS mapping_errors
    FROM aif_product_variants v JOIN aif_product_models p ON p.id=v.model_id
    LEFT JOIN aif_shopify_variant_map m ON m.variant_id=v.id
    WHERE v.prp_ron>0 AND COALESCE(v.status,'active')='active' AND COALESCE(p.status,'active')='active'`);
  if (!tables.tracking) return { tables, counts:counts.rows[0] };
  const states = await db.query(`SELECT CASE WHEN previous IS DISTINCT FROM source THEN 'pending'
    ELSE status END AS state, count(*)::int AS variants FROM (${candidates}) s GROUP BY 1 ORDER BY 1`);
  const errors = await db.query(`SELECT source->>'sku' AS sku, last_error, next_attempt_at FROM (${candidates}) s
    WHERE previous=source AND status IN ('retry','blocked') ORDER BY next_attempt_at LIMIT 20`);
  return { tables, counts:counts.rows[0], states:states.rows, errors:errors.rows };
}

async function persist(db, changes) {
  if (!changes.length) return;
  await db.query(`INSERT INTO aif_shopify_prp_state
    (variant_id, remote_id, source, status, last_value, intent, last_error, next_attempt_at)
    SELECT variant_id,remote_id,source,status,last_value,intent,last_error,
      now() + CASE status WHEN 'blocked' THEN interval '1 hour' ELSE interval '1 minute' END
    FROM jsonb_to_recordset($1::jsonb) AS src(variant_id uuid,remote_id text,source jsonb,
      status text,last_value text,intent text,last_error text)
    ON CONFLICT(variant_id,remote_id) DO UPDATE SET source=EXCLUDED.source, status=EXCLUDED.status,
      last_value=EXCLUDED.last_value,intent=EXCLUDED.intent,last_error=EXCLUDED.last_error,
      next_attempt_at=EXCLUDED.next_attempt_at,updated_at=now()`, [JSON.stringify(changes)]);
}

function validate(test, message) {
  if (!test) throw new Error(message);
}
function format(value) {
  const m = /^(\d+)(?:\.(\d{1,2})0*)?$/.exec(String(value ?? "").trim());
  validate(m && /[1-9]/.test(m[0]), "Érvénytelen PRP.");
  return m[1].replace(/^0+(?=\d)/, "") + "." + (m[2] || "").padEnd(2, "0");
}

function plan(row, remote) {
  const s = row.source;
  validate(remote?.id === row.remote_id && remote.product?.id === s.productId &&
    remote.inventoryItem?.id === s.inventoryId, "A Shopify-párosítás hiányos vagy megváltozott.");
  validate(["ACTIVE", "DRAFT", "UNLISTED"].includes(remote.product.status), "A Shopify-termék archivált vagy ismeretlen állapotú.");
  const sku = String(remote.sku || "").trim();
  validate(sku && sku === s.sku && [s.barcode, s.internalSku].includes(sku) &&
    (!remote.barcode || remote.barcode === s.barcode), "Nem egyezik az SKU vagy a vonalkód.");
  const prp = remote.prp;
  validate(prp === null || (prp?.type === type && prp.compareDigest), "A custom.prp_ron mező típusa vagy válasza hibás.");
  const current = prp === null ? null : format(prp.value);
  const target = s.amount === null ? null : format(s.amount);
  if (current === target) return { ...row, target, action:"equal" };
  if (target === null) {
    validate(current === row.last_value || current === row.intent,
      "A Shopify PRP külsőleg módosult, a törléshez ellenőrzés szükséges.");
    return { ...row, target, action:"clear", input:{ ...field, ownerId:row.remote_id } };
  }
  // Seeing our last pending write confirms its ownership even after a timeout.
  return { ...row, target, action:"set", intent:target,
    last_value:current === row.intent ? current : row.last_value,
    input:{ ...field, ownerId:row.remote_id, type, value:target, compareDigest:prp?.compareDigest ?? null } };
}

async function send(api, rows, clearing) {
  const response = await api.shopifyGraphql(clearing ? deleteMutation : setMutation,
    { fields:rows.map(row => row.input) });
  const result = clearing ? response.data?.metafieldsDelete : response.data?.metafieldsSet;
  validate(Array.isArray(result?.userErrors), "Hiányos Shopify PRP válasz.");
  if (result.userErrors.length) {
    const err = new Error(result.userErrors.map(e => e.message).join(" | "));
    err.invalid = new Set(result.userErrors.map(e => Number(e.field?.[1])).filter(Number.isInteger));
    throw err;
  }
  const fields = clearing ? result.deletedMetafields : result.metafields;
  validate(fields?.length === rows.length, "Hiányos Shopify PRP visszaigazolás.");
  for (const row of rows) {
    const item = fields.find(f => (clearing ? f?.ownerId : f?.owner?.id) === row.remote_id);
    validate(item?.namespace === field.namespace && item.key === field.key &&
      (clearing || (item.type === type && format(item.value) === row.target)), "Az írt Shopify PRP nem igazolható.");
  }
}

export function aifShopifyPrpEnabled(api = shopify) {
  const flag = String(process.env.SHOPIFY_PRP_SYNC_ENABLED ?? "").trim();
  return api.getAifShopifyPublicConfig().enabled && (!flag || /^(?:on|1|true|yes|igen)$/i.test(flag));
}

// The stock worker runs first. This job only makes a read and at most one
// mutation per action, with no row locks or transactions across HTTP calls.
export async function processAifShopifyPrpSyncBatch(pool, {limit = 25, variantIds, expectedPrp} = {}, api = shopify) {
  const result = { enabled:aifShopifyPrpEnabled(api), processed:0, set:0, cleared:0, equal:0, retry:0, blocked:0 };
  if (!result.enabled) return result;
  const scoped=variantIds !== undefined;
  if (scoped && (!Array.isArray(variantIds) || !variantIds.length)) return result;
  const guard = await api.acquireAifShopifyProcessLock(pool);
  if (!guard.locked) return { ...result, lockSkipped:true };
  try {
    if (!readyPools.has(pool)) {
      const tables = await readiness(pool);
      if (!tables.variants || !tables.mappings) return { ...result, waitingForSchema:true };
      await ensureAifPrpSchema(pool);
      if (!tables.tracking) await pool.query(schema);
      readyPools.add(pool);
    }
    const count=Math.max(1,Math.min(25,Math.trunc(Number(limit)||25)));
    // A targeted export/repair never processes unrelated work or historical clears.
    const { rows } = scoped
      ? await pool.query(`${candidates} AND v.id=ANY($1::uuid[]) AND v.prp_ron>0
          AND ($2::numeric IS NULL OR v.prp_ron=$2) AND m.sync_status IN ('mapped','synced')
          ORDER BY v.id LIMIT $3`,[variantIds,expectedPrp ?? null,count])
      : await pool.query(due,[count]);
    if (!rows.length) return result;
    result.processed = rows.length;
    const changes = [];
    function failed(row, error, status) {
      changes.push({ ...row, status, last_error:String(error.message || error).slice(0,600) });
      result[status]++;
    }
    function done(row) {
      changes.push({ ...row, status:"done", last_value:row.target, intent:null, last_error:null });
      result[row.action === "clear" ? "cleared" : row.action]++;
    }
    let byId;
    try {
      const response = await api.shopifyGraphql(readQuery, {ids:rows.map(row => row.remote_id)});
      validate(response.data?.shop?.currencyCode === "RON", "A Shopify alapdevizája nem RON.");
      validate(Array.isArray(response.data.nodes), "Hiányos Shopify PRP lekérdezés.");
      byId = new Map(response.data.nodes.filter(Boolean).map(node => [node.id,node]));
    } catch (error) {
      for (const row of rows) failed(row, error, "retry");
      await persist(pool,changes);
      throw error;
    }
    // Skip records which have changed while reading Shopify. New local edits
    // are always immediately eligible, even if an old attempt is in backoff.
    const plans = [];
    for (const row of rows) {
      try {
        const remote=byId.get(row.remote_id);
        const action = plan(row,remote);
        // Rechecks can restore an absent field. Never clobber an unrelated
        // Shopify-side price edit just because an old sync was marked done.
        if (action.action==="set" && remote.prp && (scoped || row.previous?.amount===row.source.amount)) {
          const value=format(remote.prp.value);
          validate(expectedPrp==null && (value===row.last_value || value===row.intent),
            "Más PRP van beállítva a Shopify-ban. Ellenőrzés szükséges.");
        }
        if (action.action === "equal") done(action);
        else plans.push(action);
      } catch (error) { failed(row,error,"blocked"); }
    }
    for (const action of ["set","clear"]) {
      const selected = plans.filter(row => row.action === action);
      if (!selected.length) continue;
      const fresh = await pool.query(`${candidates} AND v.id=ANY($1::uuid[]) ${scoped ? "AND m.sync_status IN ('mapped','synced')" : ""}`, [selected.map(r => r.variant_id)]);
      const group = selected.filter(row => fresh.rows.some(f => f.variant_id === row.variant_id &&
        f.remote_id === row.remote_id && JSON.stringify(f.source) === JSON.stringify(row.source)));
      if (!group.length) continue;
      await persist(pool, group.map(row => ({ ...row, status:"sending", last_error:null })));
      try {
        await send(api,group,action === "clear");
        group.forEach(done);
      } catch (error) {
        group.forEach((row,i) => failed(row,error,error.invalid?.has(i) ? "blocked" : "retry"));
      }
    }
    await persist(pool,changes);
    return result;
  } finally { await guard.release(); }
}

// Called only for successfully paired product export rows. The caller has a
// dedicated, idle client. Commit the local plan before any Shopify requests.
export async function prepareAifExportPrp(client, ids) {
  if (!ids.length) return 0;
  await ensureAifPrpSchema(client);
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL lock_timeout='5s'");
    const fills=await fillPrpSizes(client,ids,{onlySupplied:true});
    const {tracking}=await readiness(client);
    if (tracking) {
      // A repeated CSV import can remove a remote value even on an unchanged
      // map. Also let the regular worker pick this up after a lock or restart.
      await client.query(`UPDATE aif_shopify_prp_state q
        SET status='retry',next_attempt_at=now(),last_error=NULL
        FROM aif_product_variants v JOIN aif_shopify_variant_map m ON m.variant_id=v.id
        WHERE q.variant_id=v.id AND q.remote_id=m.shopify_variant_id AND v.id=ANY($1::uuid[])
          AND v.status='active' AND v.prp_ron>0 AND q.status='done'`,[ids]);
    }
    await client.query("COMMIT");
    return fills.length;
  } catch (error) {
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  }
}

export async function syncAifPrpIds(pool, ids, expectedPrp=null, api=shopify) {
  const keys=[...new Set(ids)];
  const totals={processed:0,set:0,equal:0,blocked:0,retry:0};
  for(let i=0;i<keys.length;i+=25) {
    const run=await processAifShopifyPrpSyncBatch(pool,{variantIds:keys.slice(i,i+25),expectedPrp},api);
    if (!run.enabled || run.lockSkipped || run.waitingForSchema) return {...totals,deferred:true};
    for (const k of Object.keys(totals)) totals[k]+=run[k];
  }
  return totals;
}

// Read only. No schema initialization, queue status changes or product writes.
export async function inspectAifShopifyPrp(db,ids,api=shopify) {
  const {rows}=await db.query(`SELECT v.size,v.barcode,v.prp_ron::text AS amount,
      v.internal_sku AS "internalSku",m.sku,m.shopify_product_id AS "productId",
      m.shopify_inventory_item_id AS "inventoryId",m.shopify_variant_id AS remote_id,m.sync_status
    FROM aif_product_variants v LEFT JOIN aif_shopify_variant_map m ON v.id=m.variant_id
    WHERE v.id=ANY($1::uuid[]) ORDER BY v.barcode`,[ids]);
  const keys=[...new Set(rows.map(r=>r.remote_id).filter(Boolean))],byId=new Map();
  for(let i=0;i<keys.length;i+=25) {
    const response=await api.shopifyGraphql(readQuery,{ids:keys.slice(i,i+25)});
    validate(response.data?.shop?.currencyCode==="RON","A Shopify alapdevizája nem RON.");
    validate(Array.isArray(response.data.nodes),"Hiányos Shopify PRP lekérdezés.");
    for(const node of response.data.nodes) if(node) byId.set(node.id,node);
  }
  return rows.map(source=>{
    const row={méret:source.size,vonalkód:source.barcode,AllIn_PRP:source.amount,Shopify_PRP:null};
    const remote=byId.get(source.remote_id);
    try {
      validate(source.remote_id,"Nincs Shopify-párosítás");
      validate(["mapped","synced"].includes(source.sync_status),"Párosítás ellenőrzendő: "+source.sync_status);
      // This call checks identity, type and currency-normalized amount only.
      const op=plan({remote_id:source.remote_id,source,last_value:remote?.prp ? format(remote.prp.value) : null},remote);
      row.Shopify_PRP=remote.prp ? format(remote.prp.value) : null;
      row.állapot=op.action==="equal" ? (source.amount ? "Egyezik":"Mindkettő üres")
        : !source.amount ? "Az AllInben üres" : !remote.prp ? "A Shopify-ban hiányzik":"Eltérő PRP";
    } catch (error) {row.állapot=error.message;}
    return row;
  });
}
