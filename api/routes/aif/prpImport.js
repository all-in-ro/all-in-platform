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

  router.post("/prp-import/commit", requireAdminOrSecret, async (req, res) => {
    const changes = req.body?.changes;
    const validAmount = n => typeof n === "number" && parsePrpRon(n) === n;
    if (!Array.isArray(changes) || changes.length > MAX_ROWS || !validCodes(changes.map(c => c?.barcode))
        || !changes.every(c => typeof c.id === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(c.id)
          && validAmount(c.next) && (c.previous === null || validAmount(c.previous)) && c.next !== c.previous)
        || new Set(changes.map(c => c.id)).size !== changes.length) {
      return res.status(400).json({ error: "Érvénytelen PRP-adatok. Kérj új előnézetet." });
    }

    let client;
    try {
      await ensureAifPrpSchema(pool);
      client = await pool.connect();
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '5s'");
      const expected = new Map(changes.map(c => [c.barcode, c]));
      const { rows } = await client.query(findVariants + " FOR UPDATE OF v FOR SHARE OF m", [[...expected.keys()]]);
      const stale = rows.length !== changes.length || rows.some(row => {
        const change = expected.get(row.barcode);
        return change?.id !== row.id || change.previous !== row.prpRon;
      });
      // The write also binds the reviewed id, barcode and original PRP. Never partially apply a stale preview.
      const result = !stale && await client.query(`
        UPDATE aif_product_variants AS v
           SET prp_ron = c.next, updated_at = now()
          FROM jsonb_to_recordset($1::jsonb) AS c(id uuid, barcode text, previous numeric, next numeric)
         WHERE v.id = c.id AND btrim(v.barcode) = c.barcode
           AND v.prp_ron IS NOT DISTINCT FROM c.previous
      `, [JSON.stringify(changes)]);
      if (!result || result.rowCount !== changes.length) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Az előnézet óta változtak a termékadatok. Semmit sem mentettünk. Válaszd ki újra az Excelt." });
      }
      await client.query("COMMIT");
      res.json({ updated: result.rowCount });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("[aif/prp-import/commit]", error.code || error.name);
      res.status(500).json({ error: "A PRP-k mentését nem sikerült megerősíteni. Kérj új előnézetet." });
    } finally {
      client?.release();
    }
  });
}
