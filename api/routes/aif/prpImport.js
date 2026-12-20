import { loadPrpSizes, planPrpSizes } from "../../lib/aifPrpSizes.js";
// Existing products only. Never invoke reception, stock or selling-price logic here.
const MAX_ROWS = 10000;
const validBarcode = value => typeof value === "string" && /^\d{8,14}$/.test(value);
const validCodes = codes => Array.isArray(codes) && codes.length > 0 && codes.length <= MAX_ROWS
  && codes.every(validBarcode) && new Set(codes).size === codes.length;

// Return ALL active/inactive matches. A duplicate barcode is never resolved by picking the first result.
const findVariants = `
  SELECT v.id::text AS id, btrim(v.barcode) AS barcode, m.title_ro AS title,
         v.size, v.color_name AS color, v.prp_ron::float8 AS "prpRon"
    FROM aif_product_variants v JOIN aif_product_models m ON m.id = v.model_id
   WHERE btrim(v.barcode) = ANY($1::text[])
     AND v.status IS DISTINCT FROM 'archived' AND m.status IS DISTINCT FROM 'archived'
   ORDER BY v.id`;

export function registerPrpImport({ router, pool, requireAdminOrSecret, ensureAifPrpSchema, parsePrpRon }) {
  router.post("/prp-import/preview", requireAdminOrSecret, async (req, res) => {
    const codes = req.body?.barcodes;
    if (!validCodes(codes)) return res.status(400).json({ error: "Érvénytelen vonalkódlista." });
    try {
      await ensureAifPrpSchema(pool);
      const { rows } = await pool.query(findVariants, [codes]);
      res.json({ items: rows });
    } catch (error) {
      console.error("[aif/prp-import/preview]", error.code || error.name);
      res.status(500).json({ error: "A PRP-előnézet nem tölthető be." });
    }
  });

  const validAmount = n => typeof n === "number" && parsePrpRon(n) === n;
  const validRows = (a,unchanged=false) => Array.isArray(a) && a.length<=MAX_ROWS && (!a.length ||
    (validCodes(a.map(c=>c?.barcode)) && new Set(a.map(c=>c.id)).size===a.length &&
     a.every(c=>typeof c.id==="string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(c.id) &&
       validAmount(c.next) && (c.previous===null || validAmount(c.previous)) &&
       (unchanged || c.next!==c.previous))));
  const samePlan = (a,b) => {
    if (a.length!==b.length) return false;
    const byId=new Map(a.map(c=>[c.id,c]));
    return b.every(c=>{
      const v=byId.get(c.id);
      return v && v.barcode===c.barcode && v.previous===c.previous && v.next===c.next;
    });
  };
  const stillCurrent = (rows, reviewed) => {
    const expected=new Map(reviewed.map(c=>[c.barcode,c]));
    return rows.length===reviewed.length && rows.every(row=>{
      const c=expected.get(row.barcode);
      return c?.id===row.id && c.previous===row.prpRon;
    });
  };
  const refresh = res => res.status(409).json({error:"Az előnézet óta változtak a termékadatok. Semmit sem mentettünk. Válaszd ki újra az Excelt."});
  async function propose(db,sources,lock) {
    const ids=sources.map(c=>c.id);
    const rows=await loadPrpSizes(db,ids,lock);
    return planPrpSizes(rows,ids,new Map(sources.map(c=>[c.id,c.next])));
  }

  // The workbook preview lists the additional sizes before approval. Include
  // unchanged source prices too, so importing a previously filled XS can repair S–XL.
  router.post("/prp-import/sizes",requireAdminOrSecret,async (req,res)=>{
    const sources=req.body?.sources;
    if (!validRows(sources,true) || !sources.length)
      return res.status(400).json({error:"Érvénytelen PRP-előnézet."});
    try {
      await ensureAifPrpSchema(pool);
      const {rows}=await pool.query(findVariants,[sources.map(c=>c.barcode)]);
      if (!stillCurrent(rows,sources)) return refresh(res);
      const plan=await propose(pool,sources,false);
      if (plan.fills.length>MAX_ROWS) return res.status(400).json({error:"Túl sok további méret. Oszd kisebb részekre az Excelt."});
      res.json(plan);
    } catch (error) {
      console.error("[aif/prp-import/sizes]",error.code || error.name);
      res.status(500).json({error:"A többi méret PRP-előnézete nem tölthető be."});
    }
  });

  router.post("/prp-import/commit", requireAdminOrSecret, async (req, res) => {
    const {changes,sources=[],fills=[]}=req.body || {};
    const invalid=()=>res.status(400).json({error:"Érvénytelen PRP-adatok. Kérj új előnézetet."});
    if (!validRows(changes) || !validRows(sources,true) || !validRows(fills) ||
        !(changes.length+fills.length) || fills.some(c=>c.previous!==null) ||
        (fills.length && !sources.length) ||
        (sources.length && !samePlan(changes,sources.filter(c=>c.previous!==c.next)))) return invalid();
    const reviewed=[...(sources.length ? sources : changes),...fills];
    if (new Set(reviewed.map(c=>c.id)).size!==reviewed.length ||
        new Set(reviewed.map(c=>c.barcode)).size!==reviewed.length) return invalid();
    const writes=[...changes,...fills];
    let client;
    try {
      await ensureAifPrpSchema(pool);
      client=await pool.connect();
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '5s'");
      // Never silently expand a reviewed list during commit. Re-evaluate the
      // complete family under row locks and reject any new/removed targets.
      if (sources.length && !samePlan(fills,(await propose(client,sources,true)).fills)) {
        await client.query("ROLLBACK");
        return refresh(res);
      }
      const {rows}=await client.query(findVariants+" FOR UPDATE OF v FOR SHARE OF m",[reviewed.map(c=>c.barcode)]);
      const result=stillCurrent(rows,reviewed) && await client.query(`
        UPDATE aif_product_variants AS v
           SET prp_ron = c.next, updated_at = now()
          FROM jsonb_to_recordset($1::jsonb) AS c(id uuid, barcode text, previous numeric, next numeric)
         WHERE v.id = c.id AND btrim(v.barcode) = c.barcode
           AND v.prp_ron IS NOT DISTINCT FROM c.previous
      `,[JSON.stringify(writes)]);
      if (!result || result.rowCount!==writes.length) {
        await client.query("ROLLBACK");
        return refresh(res);
      }
      await client.query("COMMIT");
      res.json({updated:result.rowCount});
    } catch(error) {
      if (client) await client.query("ROLLBACK").catch(()=>{});
      console.error("[aif/prp-import/commit]",error.code || error.name);
      res.status(500).json({error:"A PRP-k mentését nem sikerült megerősíteni. Kérj új előnézetet."});
    } finally { client?.release(); }
  });
}
