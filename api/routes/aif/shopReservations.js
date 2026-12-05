import express from "express";

export default function createAifShopReservationsRouter({
  pool,
  requireAuthed,
  ensureAifShopSalesSchema,
  aifResolveShopLocation,
  actorFrom,
  text,
  normCode,
  aifNumber,
  aifRoundMoney,
  insertStockMovementSafe,
  aifAssertNoPendingShopShiftHandover,
  aifAllocateShopSaleNumber,
  aifLoadShopSaleResult,
  aifShopSaleResponse,
}) {
  const router = express.Router();
  let schemaPromise = null;

  function ensureSchema() {
    if (!schemaPromise) {
      schemaPromise = (async () => {
        await ensureAifShopSalesSchema();
        await pool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
        await pool.query(`CREATE TABLE IF NOT EXISTS aif_shop_reservations (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_number text NOT NULL UNIQUE,
          location_id uuid NOT NULL REFERENCES aif_locations(id) ON DELETE RESTRICT,
          customer_id uuid NULL REFERENCES aif_shop_customers(id) ON DELETE RESTRICT,
          status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','fulfilled','released','cancelled')),
          expires_on date NOT NULL,
          customer_name text NULL,
          customer_phone text NULL,
          created_by text NOT NULL,
          fulfilled_by text NULL,
          released_by text NULL,
          fulfilled_sale_id uuid NULL REFERENCES aif_shop_sales(id) ON DELETE SET NULL,
          note text NULL,
          raw jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now(),
          fulfilled_at timestamptz NULL,
          released_at timestamptz NULL
        )`);
        // A félretétel önmagában nem hitelügylet, ezért kliens nélkül is rögzíthető.
        // A meglévő production táblán is feloldjuk a régi NOT NULL korlátozást.
        await pool.query(`ALTER TABLE aif_shop_reservations ALTER COLUMN customer_id DROP NOT NULL`);
        await pool.query(`CREATE INDEX IF NOT EXISTS aif_shop_reservations_location_status_idx
          ON aif_shop_reservations (location_id,status,expires_on,created_at DESC)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS aif_shop_reservations_customer_idx
          ON aif_shop_reservations (customer_id,created_at DESC)`);
        await pool.query(`CREATE TABLE IF NOT EXISTS aif_shop_reservation_lines (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL REFERENCES aif_shop_reservations(id) ON DELETE CASCADE,
          line_no integer NOT NULL,
          variant_id uuid NOT NULL REFERENCES aif_product_variants(id) ON DELETE RESTRICT,
          quantity integer NOT NULL CHECK (quantity > 0),
          unit_price_snapshot numeric(14,2) NOT NULL DEFAULT 0 CHECK (unit_price_snapshot >= 0),
          product_title text NULL,
          product_code text NULL,
          barcode text NULL,
          brand_name text NULL,
          color_name text NULL,
          size text NULL,
          image_url text NULL,
          raw jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now(),
          UNIQUE (reservation_id,line_no)
        )`);
        await pool.query(`CREATE INDEX IF NOT EXISTS aif_shop_reservation_lines_variant_idx
          ON aif_shop_reservation_lines (variant_id)`);
        await pool.query(`CREATE TABLE IF NOT EXISTS aif_shop_reservation_events (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          reservation_id uuid NOT NULL REFERENCES aif_shop_reservations(id) ON DELETE CASCADE,
          event_type text NOT NULL,
          actor text NULL,
          payload jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now()
        )`);
        await pool.query(`CREATE INDEX IF NOT EXISTS aif_shop_reservation_events_reservation_idx
          ON aif_shop_reservation_events (reservation_id,created_at ASC)`);
        return true;
      })().catch((error) => {
        schemaPromise = null;
        throw error;
      });
    }
    return schemaPromise;
  }

  function dateOnlyIso(value) {
    if (!value) return "";

    const raw = String(value).trim();
    const direct = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (direct) return direct[1];

    const parsed = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";

    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Bucharest",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(parsed);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    if (!values.year || !values.month || !values.day) return "";
    return `${values.year}-${values.month}-${values.day}`;
  }

  function isoDate(value) {
    const raw = text(value);
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
  }

  function paymentMethod(value) {
    const method = normCode(value || "cash");
    return ["cash", "card", "bank_transfer", "credit", "cash_card"].includes(method) ? method : "";
  }

  // AIF_RESERVATION_DISCOUNT_V1: read the original reservation price, never a client-supplied selling price.
  const reservationMaxCents = 99999999999999; // numeric(14,2)
  function reservationPricingError(message, code = "reservation_discount_invalid", statusCode = 400) {
    return Object.assign(new Error(message), { code, statusCode });
  }
  function reservationMoneyCents(value, label) {
    if ((typeof value !== "number" && typeof value !== "string") || !/^\d+(?:\.\d{1,2})?$/.test(String(value))) {
      throw reservationPricingError(`${label}: nem negatív szám, legfeljebb két tizedessel szükséges.`);
    }
    const cents = Math.round(Number(value) * 100);
    if (!Number.isSafeInteger(cents) || cents < 0 || cents > reservationMaxCents) {
      throw reservationPricingError(`${label}: érvénytelen összeg.`);
    }
    return cents;
  }
  function reservationLinePrice(line, choice) {
    const list = reservationMoneyCents(line.unit_price_snapshot, "Félretett egységár");
    const qty = Number(line.quantity);
    if (!Number.isSafeInteger(qty) || qty <= 0 || !Number.isSafeInteger(list * qty) || list * qty > reservationMaxCents) {
      throw reservationPricingError("Érvénytelen félretett darabszám vagy érték.", "reservation_price_invalid", 409);
    }
    const mode = choice?.mode ?? "percent";
    if (mode !== "percent" && mode !== "amount") throw reservationPricingError("Érvénytelen kedvezménytípus.");
    const value = reservationMoneyCents(choice?.value ?? 0, "Kedvezmény");
    if ((mode === "percent" && value > 10000) || (mode === "amount" && value > list)) {
      throw reservationPricingError("A kedvezmény nem lehet nagyobb a termék áránál (100%).");
    }
    // Exact integer equivalent of ceil(listPrice * (1-percent/100) * 100).
    const factor = 10000 - (mode === "percent" ? value : 0);
    const base = Math.floor(list / 10000) * factor + Math.ceil((list % 10000) * factor / 10000);
    const extra = mode === "amount" ? value : 0;
    const unit = base - extra;
    return { listPrice: list / 100, baseUnitPrice: base / 100, baseLineTotal: base * qty / 100,
      unitPrice: unit / 100, lineTotal: unit * qty / 100, lineSubtotal: list * qty / 100,
      discountPercent: mode === "percent" ? value / 100 : 0,
      percentDiscountAmount: (list - base) * qty / 100, extraDiscountAmount: extra * qty / 100,
      discountAmount: (list - unit) * qty / 100, mode, value: value / 100 };
  }
  function reservationPricePlan(lines, pricing) {
    let choices = new Map();
    if (pricing !== undefined) {
      if (!pricing || pricing.version !== 1 || !Array.isArray(pricing.lines) || pricing.lines.length !== lines.length) {
        throw reservationPricingError("A félretétel árlistája hiányos vagy megváltozott. Nyisd meg újra.", "reservation_price_changed", 409);
      }
      for (const choice of pricing.lines) {
        if (!choice || typeof choice.lineId !== "string" || choices.has(choice.lineId) ||
            !Number.isSafeInteger(choice.quantity) || typeof choice.expectedListPrice !== "number" ||
            typeof choice.value !== "number" || !["percent", "amount"].includes(choice.mode)) {
          throw reservationPricingError("Érvénytelen vagy ismételt kedvezményes terméksor.");
        }
        choices.set(choice.lineId, choice);
      }
    }
    const byId = new Map();
    const seenVariants = new Set();
    let gross = 0, net = 0, extra = 0;
    for (const line of lines) {
      if (!line.id || !line.variant_id || byId.has(String(line.id)) || seenVariants.has(String(line.variant_id))) {
        throw reservationPricingError("A félretétel terméksorai nem egyértelműek.", "reservation_lines_invalid", 409);
      }
      seenVariants.add(String(line.variant_id));
      const choice = choices.get(String(line.id));
      if (pricing !== undefined && (!choice || choice.quantity !== Number(line.quantity) ||
          reservationMoneyCents(choice.expectedListPrice, "Várt egységár") !== reservationMoneyCents(line.unit_price_snapshot, "Félretett egységár"))) {
        throw reservationPricingError("A félretett tétel ára vagy mennyisége megváltozott. Nyisd meg újra.", "reservation_price_changed", 409);
      }
      const priced = reservationLinePrice(line, choice);
      byId.set(String(line.id), priced);
      gross += Math.round(priced.lineSubtotal * 100);
      net += Math.round(priced.lineTotal * 100);
      extra += Math.round(priced.extraDiscountAmount * 100);
      if (!Number.isSafeInteger(gross) || gross > reservationMaxCents) throw reservationPricingError("A félretétel összértéke túl nagy.");
    }
    if (pricing !== undefined && (typeof pricing.expectedTotal !== "number" || reservationMoneyCents(pricing.expectedTotal, "Várt végösszeg") !== net)) {
      throw reservationPricingError("A fizetendő összeg megváltozott. Nyisd meg újra a félretételt.", "reservation_price_changed", 409);
    }
    return { byId, subtotal: gross / 100, total: net / 100, discountTotal: (gross - net) / 100,
      extraDiscountAmount: extra / 100, percentDiscountTotal: (gross - net - extra) / 100 };
  }

  // AIF_RESERVATION_CASH_CARD_V2. Store two real payment rows, never a cash_card row.
  function reservationCashCardPayment(method, split, total) {
    if (method !== "cash_card") {
      if (split != null) throw reservationPricingError("Vegyes fizetési bontás csak készpénz + bankkártya esetén adható meg.", "reservation_split_invalid");
      return null;
    }
    if (!split || typeof split !== "object" || Array.isArray(split) || typeof split.cash !== "number" || typeof split.card !== "number") {
      throw reservationPricingError("A készpénz és a bankkártya összegét is add meg.", "reservation_split_invalid");
    }
    const cash = reservationMoneyCents(split.cash, "Készpénz");
    const card = reservationMoneyCents(split.card, "Bankkártya");
    if (cash <= 0 || card <= 0 || !Number.isSafeInteger(cash + card) || cash + card > reservationMaxCents ||
        (total !== undefined && cash + card !== reservationMoneyCents(total, "Fizetendő"))) {
      throw reservationPricingError("Mindkét fizetési rész legyen pozitív, és az összegük egyezzen a kedvezményes végösszeggel.", "reservation_split_invalid");
    }
    return { cash: cash / 100, card: card / 100 };
  }
  function reservationSplitMatches(a, b) {
    return !!a && !!b && Number(a.cash) === b.cash && Number(a.card) === b.card;
  }

  async function allocateReservationNumber(client, location) {
    const yearResult = await client.query(`SELECT EXTRACT(YEAR FROM (now() AT TIME ZONE 'Europe/Bucharest'))::integer AS year`);
    const year = Number(yearResult.rows[0]?.year || new Date().getFullYear());
    const tag = location.code === "main_warehouse" ? "CIUC" : "KEZDI";
    const prefix = `FL/${tag}/${year}/`;
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [`aif_shop_reservation:${location.id}:${year}`]);
    const next = await client.query(
      `SELECT COALESCE(max(seq),0)::bigint + 1 AS next_number
       FROM (
         SELECT ((regexp_match(reservation_number, '/([0-9]+)$'))[1])::bigint AS seq
         FROM aif_shop_reservations
         WHERE location_id=$1 AND reservation_number LIKE $2 AND reservation_number ~ '/[0-9]+$'
       ) numbered`,
      [location.id, `${prefix}%`],
    );
    return `${prefix}${String(Math.max(1, Number(next.rows[0]?.next_number || 1))).padStart(6, "0")}`;
  }

  function responseRow(row) {
    const rawLines = Array.isArray(row.lines) ? row.lines : [];
    return {
      id: String(row.id),
      reservationNumber: row.reservation_number,
      status: row.status,
      expiresOn: dateOnlyIso(row.expires_on) || null,
      customer: {
        id: row.customer_id ? String(row.customer_id) : "",
        name: row.customer_name || "",
        phone: row.customer_phone || null,
      },
      createdBy: row.created_by || null,
      fulfilledBy: row.fulfilled_by || null,
      releasedBy: row.released_by || null,
      fulfilledSaleId: row.fulfilled_sale_id ? String(row.fulfilled_sale_id) : null,
      note: row.note || null,
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
      fulfilledAt: row.fulfilled_at ? new Date(row.fulfilled_at).toISOString() : null,
      releasedAt: row.released_at ? new Date(row.released_at).toISOString() : null,
      ...(row.status === "fulfilled" && row.raw?.fulfillmentPricing?.version === 1 ? {
        fulfilledTotal: aifRoundMoney(row.raw.fulfillmentPricing.total),
        fulfilledDiscountTotal: aifRoundMoney(row.raw.fulfillmentPricing.discountTotal),
      } : {}),
      totalQty: rawLines.reduce((sum, line) => sum + aifNumber(line.quantity), 0),
      totalValue: aifRoundMoney(rawLines.reduce((sum, line) => sum + aifNumber(line.quantity) * aifNumber(line.unitPrice ?? line.unit_price_snapshot), 0)),
      lines: rawLines.map((line) => ({
        id: String(line.id || ""),
        variantId: String(line.variantId || line.variant_id || ""),
        quantity: aifNumber(line.quantity),
        unitPrice: aifRoundMoney(line.unitPrice ?? line.unit_price_snapshot),
        title: line.title || line.product_title || "Ismeretlen termék",
        productCode: line.productCode || line.product_code || null,
        barcode: line.barcode || null,
        brandName: line.brandName || line.brand_name || null,
        colorName: line.colorName || line.color_name || null,
        size: line.size || null,
        imageUrl: line.imageUrl || line.image_url || null,
      })),
    };
  }

  async function listRows(locationId, whereSql = "", args = []) {
    const result = await pool.query(
      `SELECT r.*,
              COALESCE(jsonb_agg(jsonb_build_object(
                'id',rl.id::text,'variantId',rl.variant_id::text,'quantity',rl.quantity,
                'unitPrice',rl.unit_price_snapshot,'title',rl.product_title,'productCode',rl.product_code,
                'barcode',rl.barcode,'brandName',rl.brand_name,'colorName',rl.color_name,
                'size',rl.size,'imageUrl',rl.image_url
              ) ORDER BY rl.line_no) FILTER (WHERE rl.id IS NOT NULL),'[]'::jsonb) AS lines
       FROM aif_shop_reservations r
       LEFT JOIN aif_shop_reservation_lines rl ON rl.reservation_id=r.id
       WHERE r.location_id=$1 ${whereSql}
       GROUP BY r.id
       ORDER BY CASE WHEN r.status='active' THEN 0 ELSE 1 END,
                r.expires_on ASC, r.created_at DESC`,
      [locationId, ...args],
    );
    return result.rows.map(responseRow);
  }

  router.get("/", requireAuthed, async (req, res) => {
    try {
      await ensureSchema();
      const location = await aifResolveShopLocation(req, pool, req.query.location);
      const mode = normCode(req.query.mode || req.query.status || "active");
      const month = text(req.query.month);
      let where = "";
      const args = [];
      if (mode === "active") {
        where += ` AND r.status='active'`;
      } else if (mode === "history") {
        where += ` AND r.status<>'active'`;
        if (/^\d{4}-\d{2}$/.test(month)) {
          args.push(`${month}-01`);
          where += ` AND r.created_at >= $${args.length + 1}::date AND r.created_at < ($${args.length + 1}::date + interval '1 month')`;
        }
      }
      const items = await listRows(location.id, where, args);
      res.json({ ok: true, location: { id: String(location.id), code: location.code, name: location.name }, items, count: items.length });
    } catch (error) {
      const status = Number(error?.statusCode || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: error?.message || "A félretett termékek nem tölthetők be.", code: error?.code || null });
    }
  });

  router.post("/", requireAuthed, async (req, res) => {
    const body = req.body || {};
    const customerId = text(body.customerId || body.customer_id);
    const expiresOn = isoDate(body.expiresOn || body.expires_on || body.expiryDate || body.expiry_date);
    const linesInput = Array.isArray(body.lines) ? body.lines : [];
    if (!expiresOn) return res.status(400).json({ error: "Érvényes lejárati dátum szükséges." });
    if (!linesInput.length) return res.status(400).json({ error: "Nincs félreteendő termék." });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await ensureSchema();
      const location = await aifResolveShopLocation(req, client, body.location);
      const actor = actorFrom(req);

      // Félretételnél a kliens opcionális. Ha választottak klienst, ugyanúgy
      // ellenőrizzük, mint korábban; ha nem, anonim félretétel készül.
      let customer = null;
      if (customerId) {
        const customerResult = await client.query(
          `SELECT * FROM aif_shop_customers WHERE id::text=$1 AND location_id=$2 AND is_active=true FOR UPDATE`,
          [customerId, location.id],
        );
        if (!customerResult.rowCount) throw Object.assign(new Error("A kliens ebben az üzletben nem található vagy inaktív."), { statusCode: 400 });
        customer = customerResult.rows[0];
      }

      const grouped = new Map();
      for (const input of linesInput) {
        const variantId = text(input.variantId || input.variant_id);
        const qty = Math.max(0, Number.parseInt(String(input.quantity ?? input.qty ?? 0), 10) || 0);
        if (!variantId || qty <= 0) throw Object.assign(new Error("Minden félretett sornál termék és pozitív darabszám szükséges."), { statusCode: 400 });
        grouped.set(variantId, (grouped.get(variantId) || 0) + qty);
      }

      const variantIds = [...grouped.keys()].sort();
      const stockResult = await client.query(
        `SELECT s.location_id,s.variant_id,s.qty,s.reserved_qty,
                v.barcode,v.sell_price,v.size,v.color_name,v.image_url,v.internal_sku,
                COALESCE(NULLIF(m.title_ro,''),NULLIF(m.shopify_title,''),m.model_code,v.internal_sku) AS title,
                m.model_code,b.name AS brand_name,
                sc.supplier_product_code
         FROM aif_stock s
         JOIN aif_product_variants v ON v.id=s.variant_id
         JOIN aif_product_models m ON m.id=v.model_id
         LEFT JOIN aif_brands b ON b.id=m.brand_id
         LEFT JOIN LATERAL (
           SELECT supplier_product_code FROM aif_variant_supplier_codes
           WHERE variant_id=v.id AND COALESCE(is_active,true)=true
           ORDER BY updated_at DESC NULLS LAST,created_at DESC NULLS LAST LIMIT 1
         ) sc ON true
         WHERE s.location_id=$1 AND s.variant_id=ANY($2::uuid[])
           AND COALESCE(v.status,'active')='active' AND COALESCE(m.status,'active')='active'
         ORDER BY s.variant_id FOR UPDATE OF s`,
        [location.id, variantIds],
      );
      const byId = new Map(stockResult.rows.map((row) => [String(row.variant_id), row]));
      if (byId.size !== variantIds.length) throw Object.assign(new Error("Az egyik termék nem található az üzlet aktív készletében."), { statusCode: 409 });

      for (const variantId of variantIds) {
        const row = byId.get(variantId);
        const qty = grouped.get(variantId);
        const available = Number(row.qty || 0) - Number(row.reserved_qty || 0);
        if (available < qty) throw Object.assign(new Error(`${row.title || "Termék"}: csak ${Math.max(0, available)} db szabad készlet van.`), { statusCode: 409, code: "reservation_insufficient_stock" });
      }

      const reservationNumber = await allocateReservationNumber(client, location);
      const header = await client.query(
        `INSERT INTO aif_shop_reservations (
           reservation_number,location_id,customer_id,status,expires_on,customer_name,customer_phone,created_by,note,raw
         ) VALUES ($1,$2,$3,'active',$4,$5,$6,$7,$8,$9::jsonb) RETURNING *`,
        [
          reservationNumber,
          location.id,
          customer?.id || null,
          expiresOn,
          customer?.full_name || null,
          customer?.phone || null,
          actor,
          text(body.note) || null,
          JSON.stringify({ source: "shop_reserved_module", anonymous: !customer }),
        ],
      );
      const reservation = header.rows[0];
      let lineNo = 1;
      for (const variantId of variantIds) {
        const row = byId.get(variantId);
        const qty = grouped.get(variantId);
        const unitPrice = aifRoundMoney(row.sell_price);
        await client.query(
          `UPDATE aif_stock SET reserved_qty=reserved_qty+$3,updated_at=now() WHERE location_id=$1 AND variant_id=$2`,
          [location.id, variantId, qty],
        );
        await client.query(
          `INSERT INTO aif_shop_reservation_lines (
             reservation_id,line_no,variant_id,quantity,unit_price_snapshot,product_title,product_code,barcode,brand_name,color_name,size,image_url,raw
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`,
          [reservation.id, lineNo++, variantId, qty, unitPrice, row.title, row.supplier_product_code || row.model_code || row.internal_sku || null, row.barcode || null, row.brand_name || null, row.color_name || null, row.size || null, row.image_url || null, JSON.stringify({ availableBefore: Number(row.qty || 0) - Number(row.reserved_qty || 0) })],
        );
      }
      await client.query(
        `INSERT INTO aif_shop_reservation_events (reservation_id,event_type,actor,payload) VALUES ($1,'created',$2,$3::jsonb)`,
        [reservation.id, actor, JSON.stringify({ expiresOn, customerId: customer ? String(customer.id) : null, anonymous: !customer, lineCount: variantIds.length })],
      );
      await client.query("COMMIT");
      const items = await listRows(location.id, ` AND r.id=$2`, [reservation.id]);
      res.json({ ok: true, item: items[0] || null });
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch {}
      const status = Number(error?.statusCode || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: error?.message || "A félretétel mentése nem sikerült.", code: error?.code || null });
    } finally {
      client.release();
    }
  });

  router.patch("/:id/expires-on", requireAuthed, async (req, res) => {
    const id = text(req.params.id);
    const expiresOn = isoDate(
      req.body?.expiresOn || req.body?.expires_on || req.body?.expiryDate || req.body?.expiry_date,
    );
    if (!expiresOn) {
      return res.status(400).json({ error: "Érvényes lejárati dátum szükséges." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await ensureSchema();

      const location = await aifResolveShopLocation(req, client, req.body?.location);
      const actor = actorFrom(req);
      const current = await client.query(
        `SELECT *
         FROM aif_shop_reservations
         WHERE id::text=$1
           AND location_id=$2
         FOR UPDATE`,
        [id, location.id],
      );

      if (!current.rowCount) {
        throw Object.assign(new Error("A félretétel nem található."), { statusCode: 404 });
      }

      const reservation = current.rows[0];
      if (reservation.status !== "active") {
        throw Object.assign(
          new Error("Csak aktív félretétel lejárati dátuma módosítható."),
          { statusCode: 409, code: "reservation_not_active" },
        );
      }

      const previousExpiresOn = dateOnlyIso(reservation.expires_on) || null;

      await client.query(
        `UPDATE aif_shop_reservations
         SET expires_on=$2,
             updated_at=now()
         WHERE id=$1`,
        [reservation.id, expiresOn],
      );

      await client.query(
        `INSERT INTO aif_shop_reservation_events (
           reservation_id,event_type,actor,payload
         ) VALUES ($1,'expiry_changed',$2,$3::jsonb)`,
        [
          reservation.id,
          actor,
          JSON.stringify({
            previousExpiresOn,
            expiresOn,
            note: text(req.body?.note) || null,
          }),
        ],
      );

      await client.query("COMMIT");

      const items = await listRows(location.id, ` AND r.id=$2`, [reservation.id]);
      return res.json({
        ok: true,
        item: items[0] || null,
        previousExpiresOn,
        expiresOn,
      });
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch {}
      const status = Number(error?.statusCode || 500);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: error?.message || "A lejárati dátum módosítása nem sikerült.",
        code: error?.code || null,
      });
    } finally {
      client.release();
    }
  });

  router.post("/:id/release", requireAuthed, async (req, res) => {
    const id = text(req.params.id);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await ensureSchema();
      const location = await aifResolveShopLocation(req, client, req.body?.location);
      const actor = actorFrom(req);
      const header = await client.query(`SELECT * FROM aif_shop_reservations WHERE id::text=$1 AND location_id=$2 FOR UPDATE`, [id, location.id]);
      if (!header.rowCount) throw Object.assign(new Error("A félretétel nem található."), { statusCode: 404 });
      const reservation = header.rows[0];
      if (reservation.status !== "active") throw Object.assign(new Error("Csak aktív félretétel tehető vissza készletre."), { statusCode: 409 });
      const lines = await client.query(`SELECT * FROM aif_shop_reservation_lines WHERE reservation_id=$1 ORDER BY line_no FOR UPDATE`, [reservation.id]);
      for (const line of lines.rows) {
        const stock = await client.query(`SELECT qty,reserved_qty FROM aif_stock WHERE location_id=$1 AND variant_id=$2 FOR UPDATE`, [location.id, line.variant_id]);
        const currentReserved = Number(stock.rows[0]?.reserved_qty || 0);
        if (currentReserved < Number(line.quantity || 0)) throw Object.assign(new Error("A félretett készlet állapota nem egyezik a nyilvántartással."), { statusCode: 409, code: "reservation_stock_mismatch" });
        await client.query(`UPDATE aif_stock SET reserved_qty=reserved_qty-$3,updated_at=now() WHERE location_id=$1 AND variant_id=$2`, [location.id, line.variant_id, line.quantity]);
      }
      await client.query(`UPDATE aif_shop_reservations SET status='released',released_by=$2,released_at=now(),updated_at=now() WHERE id=$1`, [reservation.id, actor]);
      await client.query(`INSERT INTO aif_shop_reservation_events (reservation_id,event_type,actor,payload) VALUES ($1,'released',$2,$3::jsonb)`, [reservation.id, actor, JSON.stringify({ note: text(req.body?.note) || null })]);
      await client.query("COMMIT");
      res.json({ ok: true, id: String(reservation.id), status: "released" });
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch {}
      const status = Number(error?.statusCode || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: error?.message || "A félretétel feloldása nem sikerült.", code: error?.code || null });
    } finally {
      client.release();
    }
  });

  // A separate priced route ensures a stale backend cannot silently ignore the discount.
  async function fulfillReservation(req, res, pricedRoute = false) {
    const id = text(req.params.id);
    const body = req.body || {};
    const method = paymentMethod(body.paymentMethod || body.payment_method);
    const idempotencyKey = text(req.get("Idempotency-Key") || body.idempotencyKey || body.idempotency_key).slice(0, 200);
    if (!method) return res.status(400).json({ error: "Érvénytelen fizetési mód." });
    if (!idempotencyKey) return res.status(400).json({ error: "Hiányzik a biztonsági azonosító." });
    const pricing = body.discountPricing;
    if ((pricedRoute && (!pricing || pricing.version !== 1 || !Array.isArray(pricing.lines) || pricing.lines.some(x => !x || typeof x !== "object"))) || (!pricedRoute && pricing !== undefined)) {
      return res.status(400).json({ error: "A kedvezményes átvételhez frissítsd a felületet.", code: "reservation_pricing_version" });
    }

    if (!pricedRoute && (method === "cash_card" || body.cashCardPayment != null)) {
      return res.status(400).json({ error: "A vegyes fizetéshez frissítsd a felületet.", code: "reservation_pricing_version" });
    }
    let cashCardPayment;
    try {
      cashCardPayment = reservationCashCardPayment(method, body.cashCardPayment);
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message, code: error.code || null });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await ensureSchema();
      const location = await aifResolveShopLocation(req, client, body.location);
      const cashier = actorFrom(req);
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [`aif_shop_shift:${location.id}`]);
      await aifAssertNoPendingShopShiftHandover(client, location.id, cashier);

      const duplicate = await client.query(`SELECT id FROM aif_shop_sales WHERE client_request_id=$1 LIMIT 1`, [idempotencyKey]);
      if (duplicate.rowCount) {
        const previous = await aifLoadShopSaleResult(client, duplicate.rows[0].id);
        // Retry only the same reservation, store, payment method and priced payload.
        const previousPricing = previous?.raw?.reservationDiscountRequest;
        if (!previous || previous.status !== "completed" || String(previous.location_id) !== String(location.id) ||
            String(previous.raw?.reservationId || "") !== id || previous.raw?.paymentMethod !== method ||
            Boolean(previousPricing) !== pricedRoute ||
            (cashCardPayment && (!reservationSplitMatches(previous.raw?.cashCardPayment, cashCardPayment) ||
              !reservationSplitMatches(previous.cash_card_payment, cashCardPayment))) ||
            (body.customerId && String(previous.customer_id || "") !== String(body.customerId)) ||
            (pricedRoute && JSON.stringify(previousPricing?.lines?.map(x => [x.lineId,x.quantity,x.expectedListPrice,x.mode,x.value]).sort()) !==
              JSON.stringify(pricing.lines?.map(x => [x.lineId,x.quantity,x.expectedListPrice,x.mode,x.value]).sort())) ||
            (pricedRoute && Number(previousPricing?.expectedTotal) !== Number(pricing.expectedTotal))) {
          throw reservationPricingError("Ez a biztonsági azonosító már másik eladáshoz tartozik. Frissítsd a listát.", "reservation_idempotency_collision", 409);
        }
        await client.query("COMMIT");
        return res.json({ ...aifShopSaleResponse(previous, location, true), reservationId: id,
          reservationNumber: previous.raw?.reservationNumber, attributedTo: previous.raw?.attributedTo || previous.actor,
          fulfilledBy: previous.raw?.fulfilledBy, ...(pricedRoute ? { discountPricingVersion: 1 } : {}) });
      }

      const header = await client.query(`SELECT * FROM aif_shop_reservations WHERE id::text=$1 AND location_id=$2 FOR UPDATE`, [id, location.id]);
      if (!header.rowCount) throw Object.assign(new Error("A félretétel nem található."), { statusCode: 404 });
      const reservation = header.rows[0];
      if (reservation.status !== "active") throw Object.assign(new Error("Ez a félretétel már nem aktív."), { statusCode: 409 });
      const linesResult = await client.query(`SELECT * FROM aif_shop_reservation_lines WHERE reservation_id=$1 ORDER BY line_no FOR UPDATE`, [reservation.id]);
      if (!linesResult.rowCount) throw Object.assign(new Error("A félretételhez nincs termék."), { statusCode: 409 });

      const plan = reservationPricePlan(linesResult.rows, pricing);
      const { subtotal, total, discountTotal, extraDiscountAmount, percentDiscountTotal } = plan;
      // The locked reservation snapshots determine the total, not the browser.
      cashCardPayment = reservationCashCardPayment(method, cashCardPayment, total);
      const isCredit = method === "credit";
      if (pricedRoute && isCredit && total === 0) throw reservationPricingError("0 RON-os eladást ne hitelre rögzíts. Válassz másik fizetési módot.");
      const requestedCustomerId = text(body.customerId || body.customer_id);
      let saleCustomerId = reservation.customer_id ? String(reservation.customer_id) : "";
      let saleCustomerName = reservation.customer_name || null;
      let saleCustomerPhone = reservation.customer_phone || null;

      // Anonim félretételnél csak akkor kérünk klienst, amikor valóban hitelbe
      // viszik el. A kiválasztott kliens ekkor rákerül a félretételre is, hogy az
      // előzmény és a tartozás ugyanahhoz az emberhez kapcsolódjon.
      if (!saleCustomerId && requestedCustomerId) {
        const customerResult = await client.query(
          `SELECT * FROM aif_shop_customers WHERE id::text=$1 AND location_id=$2 AND is_active=true FOR UPDATE`,
          [requestedCustomerId, location.id],
        );
        if (!customerResult.rowCount) {
          throw Object.assign(new Error("A kiválasztott kliens ebben az üzletben nem található vagy inaktív."), { statusCode: 400, code: "reservation_customer_invalid" });
        }
        const customer = customerResult.rows[0];
        saleCustomerId = String(customer.id);
        saleCustomerName = customer.full_name || null;
        saleCustomerPhone = customer.phone || null;
        await client.query(
          `UPDATE aif_shop_reservations
           SET customer_id=$2,customer_name=$3,customer_phone=$4,updated_at=now()
           WHERE id=$1`,
          [reservation.id, customer.id, saleCustomerName, saleCustomerPhone],
        );
      }

      if (isCredit && !saleCustomerId) {
        throw Object.assign(new Error("Hitelre történő eladáshoz kliens kiválasztása kötelező."), { statusCode: 400, code: "credit_customer_required" });
      }

      const variantIds = linesResult.rows.map((line) => String(line.variant_id)).sort();
      const stocks = await client.query(
        `SELECT s.location_id,s.variant_id,s.qty,s.reserved_qty,v.buy_price
         FROM aif_stock s JOIN aif_product_variants v ON v.id=s.variant_id
         WHERE s.location_id=$1 AND s.variant_id=ANY($2::uuid[]) ORDER BY s.variant_id FOR UPDATE OF s`,
        [location.id, variantIds],
      );
      const stockById = new Map(stocks.rows.map((row) => [String(row.variant_id), row]));
      let totalQty = 0;
      for (const line of linesResult.rows) {
        const stock = stockById.get(String(line.variant_id));
        const qty = Number(line.quantity || 0);
        if (!stock || Number(stock.qty || 0) < qty || Number(stock.reserved_qty || 0) < qty) {
          throw Object.assign(new Error(`${line.product_title || "Termék"}: a félretett készlet már nem áll rendelkezésre.`), { statusCode: 409, code: "reservation_stock_mismatch" });
        }
        totalQty += qty;
      }

      // Mónika félreteheti, de ha Melinda adja ki és veszi át a pénzt,
      // a teljesített eladás Melindáé. A félretétel létrehozója megmarad a naplóban.
      const saleActor = cashier;
      const saleNumber = await aifAllocateShopSaleNumber(client, location);
      const saleInsert = await client.query(
        `INSERT INTO aif_shop_sales (
           sale_number,location_id,customer_id,status,sale_type,payment_status,actor,sold_at,
           subtotal,discount_total,extra_discount_amount,total,paid_total,balance_due,currency_code,customer_name,customer_phone,note,client_request_id,raw
         ) VALUES ($1,$2,$3,'completed',$4,$5,$6,now(),$7,$8,$9,$10,$11,$12,'RON',$13,$14,$15,$16,$17::jsonb) RETURNING *`,
        [saleNumber, location.id, saleCustomerId || null, isCredit ? "credit" : "sale", isCredit ? "credit" : "paid", saleActor,
          subtotal, discountTotal, extraDiscountAmount, total, isCredit ? 0 : total, isCredit ? total : 0,
          saleCustomerName, saleCustomerPhone, text(body.note) || reservation.note || null, idempotencyKey,
          JSON.stringify({ source: "shop_reservation", reservationId: String(reservation.id), reservationNumber: reservation.reservation_number,
            reservedBy: reservation.created_by, attributedTo: saleActor, fulfilledBy: cashier, paymentMethod: method, customerId: saleCustomerId || null,
            ...(cashCardPayment ? { cashCardPayment, cashCollected: total } : {}),
            percentDiscountTotal, extraDiscountAmount, discountTotal, ...(pricedRoute ? { reservationDiscountRequest: pricing } : {}) })],
      );
      const sale = saleInsert.rows[0];

      let lineNo = 1;
      for (const line of linesResult.rows) {
        const stock = stockById.get(String(line.variant_id));
        const qty = Number(line.quantity || 0);
        const before = Number(stock.qty || 0);
        const after = before - qty;
        const reservedBefore = Number(stock.reserved_qty || 0);
        const reservedAfter = reservedBefore - qty;
        const price = plan.byId.get(String(line.id));
        const { listPrice, unitPrice, lineTotal, discountAmount, discountPercent } = price;
        await client.query(
          `INSERT INTO aif_shop_sale_lines (
             sale_id,line_no,variant_id,quantity,list_price,unit_price,discount_amount,discount_percent,extra_discount_amount,line_total,buy_price_snapshot,
             product_title,product_code,barcode,brand_name,color_name,size,image_url,raw
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb)`,
          [sale.id, lineNo++, line.variant_id, qty, listPrice, unitPrice, discountAmount, discountPercent, price.extraDiscountAmount, lineTotal,
            stock.buy_price, line.product_title, line.product_code, line.barcode, line.brand_name, line.color_name, line.size, line.image_url,
            JSON.stringify({ reservationId: String(reservation.id), reservationLineId: String(line.id), reservedBefore, reservedAfter, fulfilledBy: cashier,
              listPriceSource: "reservation_snapshot", basePercentUnitPrice: price.baseUnitPrice, basePercentLineTotal: price.baseLineTotal,
              percentDiscountAmount: price.percentDiscountAmount, extraDiscountAmount: price.extraDiscountAmount,
              effectiveUnitPriceExact: unitPrice, discountCompositionVersion: 1, discountMode: price.mode, discountValue: price.value })],
        );
        await client.query(`UPDATE aif_stock SET qty=$3,reserved_qty=$4,updated_at=now() WHERE location_id=$1 AND variant_id=$2`, [location.id, line.variant_id, after, reservedAfter]);
        const logged = await insertStockMovementSafe(client, {
          movementType: "sale",
          sourceType: "shop_sale",
          sourcePrefix: "reservation_sale",
          fallbackSourceType: "manual_stock_edit",
          sourceId: String(sale.id),
          locationId: location.id,
          variantId: line.variant_id,
          qtyDelta: -qty,
          qtyBefore: before,
          qtyAfter: after,
          actor: saleActor,
          raw: { reason: "shop_reservation_sale", saleId: String(sale.id), saleNumber, reservationId: String(reservation.id), reservationNumber: reservation.reservation_number, fulfilledBy: cashier, paymentMethod: method },
        });
        if (!logged) throw Object.assign(new Error("A félretett termék eladási készletmozgása nem naplózható."), { statusCode: 500 });
      }

      if (cashCardPayment) {
        // Same markers and physical payment methods as normal POS. Both writes
        // participate in the sale / stock / reservation transaction.
        for (const tender of ["cash", "card"]) {
          await client.query(
            `INSERT INTO aif_shop_sale_payments (sale_id,method,amount,paid_at,actor,note,raw)
             VALUES ($1,$2,$3,now(),$4,$5,$6::jsonb)`,
            [sale.id, tender, cashCardPayment[tender], cashier, `Félretett termék átvétele • ${reservation.reservation_number}`,
              JSON.stringify({ reservationId: String(reservation.id), saleAttributedTo: saleActor, cashier, cashCardPayment: true, paidNow: true, isCredit: false })],
          );
        }
      } else if (total > 0 && !isCredit) {
        await client.query(
          `INSERT INTO aif_shop_sale_payments (sale_id,method,amount,paid_at,actor,note,raw)
           VALUES ($1,$2,$3,now(),$4,$5,$6::jsonb)`,
          [sale.id, method, total, cashier, `Félretett termék átvétele • ${reservation.reservation_number}`, JSON.stringify({ reservationId: String(reservation.id), saleAttributedTo: saleActor, cashier })],
        );
      }
      await client.query(
        `INSERT INTO aif_shop_sale_events (sale_id,event_type,actor,note,payload)
         VALUES ($1,'completed',$2,$3,$4::jsonb)`,
        [sale.id, saleActor, text(body.note) || reservation.note || null, JSON.stringify({ reservationId: String(reservation.id), reservationNumber: reservation.reservation_number, reservedBy: reservation.created_by, fulfilledBy: cashier, paymentMethod: method, ...(cashCardPayment ? { cashCardPayment } : {}), subtotal, discountTotal, extraDiscountAmount, total, itemCount: totalQty })],
      );
      await client.query(
        `UPDATE aif_shop_reservations SET status='fulfilled',fulfilled_by=$2,fulfilled_sale_id=$3,fulfilled_at=now(),updated_at=now(),
           raw=COALESCE(raw,'{}'::jsonb) || $4::jsonb WHERE id=$1`,
        [reservation.id, cashier, sale.id, JSON.stringify({ fulfillmentPricing: { version: 1, subtotal, discountTotal, extraDiscountAmount, total, ...(cashCardPayment ? { cashCardPayment } : {}) } })],
      );
      await client.query(
        `INSERT INTO aif_shop_reservation_events (reservation_id,event_type,actor,payload) VALUES ($1,'fulfilled',$2,$3::jsonb)`,
        [reservation.id, cashier, JSON.stringify({ saleId: String(sale.id), saleNumber, saleAttributedTo: saleActor, reservedBy: reservation.created_by, paymentMethod: method, ...(cashCardPayment ? { cashCardPayment } : {}), customerId: saleCustomerId || null, subtotal, discountTotal, extraDiscountAmount, total })],
      );
      const completed = await aifLoadShopSaleResult(client, sale.id);
      // Verify the same persisted payment aggregation used by the normal POS
      // response. A missing/mismatched split must roll back, not look successful.
      if (cashCardPayment && !reservationSplitMatches(completed?.cash_card_payment, cashCardPayment)) {
        throw reservationPricingError("A mentett fizetési bontás nem egyezik. Az eladás nem került rögzítésre.", "reservation_split_persist_failed", 500);
      }
      await client.query("COMMIT");
      res.json({ ...aifShopSaleResponse(completed, location, false), reservationId: String(reservation.id), reservationNumber: reservation.reservation_number, reservedBy: reservation.created_by, attributedTo: saleActor, fulfilledBy: cashier, ...(pricedRoute ? { discountPricingVersion: 1 } : {}) });
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch {}
      const status = Number(error?.statusCode || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: error?.message || "A félretett termék eladása nem sikerült.", code: error?.code || null });
    } finally {
      client.release();
    }
  }
  router.post("/:id/fulfill", requireAuthed, (req, res) => fulfillReservation(req, res, false));
  router.post("/:id/fulfill-priced", requireAuthed, (req, res) => fulfillReservation(req, res, true));

  return router;
}
