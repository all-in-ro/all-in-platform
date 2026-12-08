import express from "express";
import crypto from "crypto";
import fs from "fs";
import { loadAifActiveCodeModules } from "./aif/shopModules.js";


// ALL IN – Vacations / time-off
// Admin-only endpoints.
//
// Data model (DB):
// - allin_time_events: one row per employee+day+kind
//   kind:
//     - vacation : full day off
//     - short    : partial day (e.g. 4 hours "elkérezett")
//
// - allin_comp_events: compensation ledger (tartozas / kompenzacio)
//   unit: 'day' | 'hour'
//   amount: integer (positive = we owe employee, negative = we compensated/paid back)

export default function createVacationsRouter({ pool, requireAuthed, requireAdminOrSecret }) {
  const router = express.Router();

  const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];
  const DAY_NAMES_HU = { 1: "Hétfő", 2: "Kedd", 3: "Szerda", 4: "Csütörtök", 5: "Péntek", 6: "Szombat", 7: "Vasárnap" };
  const DAY_NAMES_RO = { 1: "Luni", 2: "Marti", 3: "Miercuri", 4: "Joi", 5: "Vineri", 6: "Sambata", 7: "Duminica" };

  function normalizeWorkingDays(value) {
    const raw = Array.isArray(value) ? value : DEFAULT_WORKING_DAYS;
    const unique = Array.from(new Set(raw.map((item) => Number(item)).filter((item) => Number.isInteger(item) && item >= 1 && item <= 7))).sort((a, b) => a - b);
    return unique.length ? unique : [...DEFAULT_WORKING_DAYS];
  }

  function isoDow(date) {
    const utc = date.getUTCDay();
    return utc === 0 ? 7 : utc;
  }

  function periodInfo(startDay, endDay, workingDays) {
    const start = new Date(`${startDay}T00:00:00Z`);
    const end = new Date(`${endDay}T00:00:00Z`);
    const days = [];
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return { calendarDays: 0, workingDays: 0, excludedDays: 0, dates: [] };
    }
    const enabled = new Set(normalizeWorkingDays(workingDays));
    for (let time = start.getTime(); time <= end.getTime(); time += 24 * 3600 * 1000) {
      const current = new Date(time);
      const day = current.toISOString().slice(0, 10);
      days.push({ day, isoDow: isoDow(current), working: enabled.has(isoDow(current)) });
    }
    const counted = days.filter((item) => item.working).length;
    return { calendarDays: days.length, workingDays: counted, excludedDays: days.length - counted, dates: days };
  }

  async function loadVacationSettings() {
    const result = await pool.query(`
      SELECT working_days AS "workingDays", updated_at AS "updatedAt", updated_by AS "updatedBy"
      FROM allin_vacation_settings
      WHERE id = 1
    `);
    const row = result.rows?.[0] || {};
    const workingDays = normalizeWorkingDays(row.workingDays);
    return {
      workingDays,
      dayNames: workingDays.map((day) => DAY_NAMES_HU[day]),
      dayNamesRo: workingDays.map((day) => DAY_NAMES_RO[day]),
      updatedAt: row.updatedAt || null,
      updatedBy: row.updatedBy || null,
    };
  }

  async function cleanupDisabledVacationRows(workingDays) {
    const enabled = normalizeWorkingDays(workingDays);
    const result = await pool.query(
      `DELETE FROM allin_time_events
       WHERE kind = 'vacation'
         AND NOT ((EXTRACT(ISODOW FROM day))::int = ANY($1::int[]))`,
      [enabled]
    );
    return Number(result.rowCount || 0);
  }

  function bucharestYear(date = new Date()) {
    return Number(new Intl.DateTimeFormat("en-CA", { year: "numeric", timeZone: "Europe/Bucharest" }).format(date));
  }

  function formatVacationRegistryNumber(series, year, sequenceNumber, digits) {
    const safeSeries = String(series || "CO").trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, "") || "CO";
    const width = Math.min(9, Math.max(3, Number(digits) || 5));
    return `${safeSeries}/${year}/${String(sequenceNumber).padStart(width, "0")}`;
  }

  async function ensureVacationRequestRegistration({ employee, dayFrom, dayTo, createdBy }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      let existing = await client.query(
        `SELECT registry_number AS "registryNumber", registered_at AS "registeredAt"
         FROM allin_vacation_requests
         WHERE employee_name = $1 AND day_from = $2::date AND day_to = $3::date
         ORDER BY registered_at ASC
         LIMIT 1`,
        [employee, dayFrom, dayTo]
      );
      if (existing.rowCount) {
        await client.query("COMMIT");
        return existing.rows[0];
      }

      const settingsResult = await client.query(
        `SELECT series, current_year AS "currentYear", next_number AS "nextNumber", digits
         FROM allin_vacation_request_numbering
         WHERE id = 1
         FOR UPDATE`
      );
      const settings = settingsResult.rows[0] || { series: "CO", currentYear: bucharestYear(), nextNumber: 1, digits: 5 };

      // Recheck after acquiring the numbering lock. This prevents two simultaneous prints
      // of the same request from consuming two official numbers.
      existing = await client.query(
        `SELECT registry_number AS "registryNumber", registered_at AS "registeredAt"
         FROM allin_vacation_requests
         WHERE employee_name = $1 AND day_from = $2::date AND day_to = $3::date
         ORDER BY registered_at ASC
         LIMIT 1`,
        [employee, dayFrom, dayTo]
      );
      if (existing.rowCount) {
        await client.query("COMMIT");
        return existing.rows[0];
      }

      const currentYear = bucharestYear();
      const sequenceNumber = Number(settings.currentYear) === currentYear ? Math.max(1, Number(settings.nextNumber) || 1) : 1;
      const registryNumber = formatVacationRegistryNumber(settings.series, currentYear, sequenceNumber, settings.digits);
      const id = crypto.randomUUID();

      const inserted = await client.query(
        `INSERT INTO allin_vacation_requests (
           id, employee_name, day_from, day_to, registry_number, registry_year,
           sequence_number, created_by
         )
         VALUES ($1,$2,$3::date,$4::date,$5,$6,$7,$8)
         RETURNING registry_number AS "registryNumber", registered_at AS "registeredAt"`,
        [id, employee, dayFrom, dayTo, registryNumber, currentYear, sequenceNumber, createdBy]
      );

      await client.query(
        `UPDATE allin_vacation_request_numbering
         SET current_year = $1,
             next_number = $2,
             updated_at = now(),
             updated_by = $3
         WHERE id = 1`,
        [currentYear, sequenceNumber + 1, createdBy]
      );

      await client.query("COMMIT");
      return inserted.rows[0];
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  let ready = false;
  async function ensureTables() {
    if (ready) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS allin_time_events (
        id uuid PRIMARY KEY,
        employee_name text NOT NULL,
        day date NOT NULL,
        kind text NOT NULL,
        hours_off integer NULL,
        note text NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        created_by text NULL
      );

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'allin_time_events_kind_check'
        ) THEN
          ALTER TABLE allin_time_events
            ADD CONSTRAINT allin_time_events_kind_check
            CHECK (kind IN ('vacation','short'));
        END IF;
      END $$;

      CREATE UNIQUE INDEX IF NOT EXISTS allin_time_events_unique
        ON allin_time_events (employee_name, day, kind);

      CREATE INDEX IF NOT EXISTS allin_time_events_day
        ON allin_time_events (day);

      CREATE INDEX IF NOT EXISTS allin_time_events_employee
        ON allin_time_events (employee_name);

      CREATE TABLE IF NOT EXISTS allin_granted_days (
        id uuid PRIMARY KEY,
        grant_id uuid NOT NULL,
        employee_name text NOT NULL,
        day date NOT NULL,
        note text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        created_by text NOT NULL,
        employee_seen_at timestamptz NULL
      );
      -- V2: a vezetoi megjegyzes opcionális. A régi, automatikusan elnevezett
      -- CHECK-et megszüntetjük, a NOT NULL és az egyedi napvédelem megmarad.
      ALTER TABLE allin_granted_days DROP CONSTRAINT IF EXISTS allin_granted_days_note_check;
      ALTER TABLE allin_granted_days ALTER COLUMN note SET DEFAULT '';
      ALTER TABLE allin_granted_days ADD COLUMN IF NOT EXISTS note_updated_at timestamptz NULL;
      ALTER TABLE allin_granted_days ADD COLUMN IF NOT EXISTS note_updated_by text NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS allin_granted_days_employee_day_uq
        ON allin_granted_days (lower(btrim(employee_name)), day);
      CREATE INDEX IF NOT EXISTS allin_granted_days_grant_idx ON allin_granted_days (grant_id);
      CREATE INDEX IF NOT EXISTS allin_granted_days_day_idx ON allin_granted_days (day);

      CREATE TABLE IF NOT EXISTS allin_comp_events (
        id uuid PRIMARY KEY,
        employee_name text NOT NULL,
        day date NOT NULL,
        unit text NOT NULL,
        amount integer NOT NULL,
        note text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        created_by text NULL
      );

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'allin_comp_events_unit_check'
        ) THEN
          ALTER TABLE allin_comp_events
            ADD CONSTRAINT allin_comp_events_unit_check
            CHECK (unit IN ('day','hour'));
        END IF;
      END $$;

      CREATE INDEX IF NOT EXISTS allin_comp_events_day
        ON allin_comp_events (day);

      CREATE INDEX IF NOT EXISTS allin_comp_events_employee
        ON allin_comp_events (employee_name);

      CREATE TABLE IF NOT EXISTS allin_vacation_settings (
        id smallint PRIMARY KEY CHECK (id = 1),
        working_days smallint[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::smallint[],
        updated_at timestamptz NOT NULL DEFAULT now(),
        updated_by text NULL
      );

      INSERT INTO allin_vacation_settings (id, working_days)
      VALUES (1, ARRAY[1,2,3,4,5]::smallint[])
      ON CONFLICT (id) DO NOTHING;

      CREATE TABLE IF NOT EXISTS allin_vacation_request_numbering (
        id smallint PRIMARY KEY CHECK (id = 1),
        series text NOT NULL DEFAULT 'CO',
        current_year integer NOT NULL DEFAULT EXTRACT(YEAR FROM now())::integer,
        next_number integer NOT NULL DEFAULT 1 CHECK (next_number > 0),
        digits smallint NOT NULL DEFAULT 5 CHECK (digits BETWEEN 3 AND 9),
        updated_at timestamptz NOT NULL DEFAULT now(),
        updated_by text NULL
      );

      INSERT INTO allin_vacation_request_numbering (id, series, current_year, next_number, digits)
      VALUES (1, 'CO', EXTRACT(YEAR FROM now())::integer, 1, 5)
      ON CONFLICT (id) DO NOTHING;

      CREATE TABLE IF NOT EXISTS allin_vacation_requests (
        id uuid PRIMARY KEY,
        employee_name text NOT NULL,
        day_from date NOT NULL,
        day_to date NOT NULL,
        registry_number text NOT NULL UNIQUE,
        registry_year integer NOT NULL,
        sequence_number integer NOT NULL,
        registered_at timestamptz NOT NULL DEFAULT now(),
        created_by text NULL,
        CHECK (day_to >= day_from),
        UNIQUE (employee_name, day_from, day_to)
      );

      CREATE INDEX IF NOT EXISTS allin_vacation_requests_employee_period_idx
        ON allin_vacation_requests (employee_name, day_from DESC, day_to DESC);

      CREATE INDEX IF NOT EXISTS allin_vacation_requests_registered_idx
        ON allin_vacation_requests (registered_at DESC);

      ALTER TABLE allin_time_events
        ADD COLUMN IF NOT EXISTS source_request_id uuid NULL;

      CREATE INDEX IF NOT EXISTS allin_time_events_source_request_idx
        ON allin_time_events (source_request_id)
        WHERE source_request_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS allin_time_off_requests (
        id uuid PRIMARY KEY,
        employee_name text NOT NULL,
        shop_id text NULL,
        kind text NOT NULL,
        day_from date NOT NULL,
        day_to date NOT NULL,
        hours_off integer NULL,
        note text NULL,
        status text NOT NULL DEFAULT 'pending',
        requested_at timestamptz NOT NULL DEFAULT now(),
        requested_by text NULL,
        decided_at timestamptz NULL,
        decided_by text NULL,
        decision_note text NULL,
        employee_seen_at timestamptz NULL,
        created_event_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (kind IN ('vacation','short')),
        CHECK (status IN ('pending','approved','rejected','cancelled')),
        CHECK (day_to >= day_from),
        CHECK (
          (kind='vacation' AND hours_off IS NULL)
          OR (kind='short' AND hours_off BETWEEN 1 AND 12 AND day_from=day_to)
        )
      );

      CREATE INDEX IF NOT EXISTS allin_time_off_requests_status_idx
        ON allin_time_off_requests (status, requested_at DESC);

      CREATE INDEX IF NOT EXISTS allin_time_off_requests_employee_idx
        ON allin_time_off_requests (lower(employee_name), requested_at DESC);

      CREATE UNIQUE INDEX IF NOT EXISTS allin_time_off_requests_pending_uq
        ON allin_time_off_requests (
          lower(employee_name), kind, day_from, day_to, COALESCE(hours_off,0)
        )
        WHERE status='pending';

      ALTER TABLE allin_time_off_requests
        ADD COLUMN IF NOT EXISTS admin_edited_at timestamptz NULL;
      ALTER TABLE allin_time_off_requests
        ADD COLUMN IF NOT EXISTS admin_edited_by text NULL;
      ALTER TABLE allin_time_off_requests
        ADD COLUMN IF NOT EXISTS original_request jsonb NULL;
    `);
    const settings = await loadVacationSettings();
    await cleanupDisabledVacationRows(settings.workingDays);
    ready = true;
  }

  const norm = (v) => String(v ?? "").trim();
  // A read-only union for display/reporting. Never write granted days to the
  // request table or to the ordinary leave / compensation ledgers.
  const attendanceSql = `(
    SELECT id, employee_name, day, kind, hours_off, note, created_at, created_by,
           source_request_id, NULL::uuid AS grant_id, NULL::timestamptz AS employee_seen_at,
           NULL::timestamptz AS note_updated_at, NULL::text AS note_updated_by
    FROM allin_time_events
    UNION ALL
    SELECT id, employee_name, day, 'granted'::text AS kind, NULL::integer, note,
           created_at, created_by, NULL::uuid, grant_id, employee_seen_at, note_updated_at, note_updated_by
    FROM allin_granted_days
  ) AS attendance`;

  async function lockEmployeeAttendance(client, employeeName) {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('allin-vacation:' || lower(btrim($1))))", [employeeName]);
  }

  async function overlappingGrant(client, employeeName, days) {
    if (!days.length) return null;
    const result = await client.query(
      `SELECT day::text AS day FROM allin_granted_days
       WHERE lower(btrim(employee_name))=lower(btrim($1)) AND day=ANY($2::date[])
       ORDER BY day LIMIT 1`, [employeeName, days]
    );
    return result.rows[0]?.day || null;
  }

  function grantedConflictMessage(day) {
    return `Erre a napra (${day}) már van vezető által adott plusz szabadnap. A két távollétet nem számoljuk el kétszer.`;
  }


  const requireEmployeeSession = typeof requireAuthed === "function"
    ? requireAuthed
    : (_req, res) => res.status(503).json({ error: "A dolgozói munkamenet ellenőrzése nincs bekötve." });

  function sessionEmployeeName(req) {
    if (req.session?.role !== "shop") return "";
    const name = norm(req.session.actor);
    return name && !["admin", "administrator", "system", "shop user"].includes(name.toLowerCase()) ? name : "";
  }

  async function requireVacationEmployee(req, res, next) {
    try {
      const requestedName = sessionEmployeeName(req);
      const shopId = norm(req.session?.shopId || req.session?.shop_id);
      if (!requestedName || !shopId) {
        return res.status(403).json({ error: "Saját névre szóló dolgozói belépés szükséges." });
      }
      const codeId = norm(req.session?.codeId || req.session?.loginCodeId || req.session?.login_code_id);
      // Same effective module configuration as the admin picker. Never accept a
      // client-supplied actor or fall back from an invalid session code ID.
      const matches = await loadAifActiveCodeModules(pool, {
        shopId, actor: requestedName, ...(codeId ? { codeId } : {}),
      });
      if (matches.length !== 1) {
        return res.status(403).json({ error: "A saját dolgozói belépőkód nem azonosítható egyértelműen vagy már inaktív." });
      }
      if (!matches[0].modules.includes("vacations")) {
        return res.status(403).json({ error: "A Szabadságok modul nincs engedélyezve ehhez a belépőkódhoz." });
      }
      req.vacationEmployeeName = matches[0].name;
      next();
    } catch (error) {
      console.error("vacation employee resolution failed", error);
      res.status(500).json({ error: "A dolgozó azonosítása nem sikerült." });
    }
  }

  function requestRow(row = {}) {
    return {
      id: String(row.id || ""),
      employeeName: row.employeeName || row.employee_name || "",
      shopId: row.shopId || row.shop_id || null,
      kind: row.kind,
      dayFrom: row.dayFrom || row.day_from,
      dayTo: row.dayTo || row.day_to,
      hoursOff: row.hoursOff ?? row.hours_off ?? null,
      note: row.note || null,
      status: row.status,
      requestedAt: row.requestedAt || row.requested_at || null,
      requestedBy: row.requestedBy || row.requested_by || null,
      decidedAt: row.decidedAt || row.decided_at || null,
      decidedBy: row.decidedBy || row.decided_by || null,
      decisionNote: row.decisionNote || row.decision_note || null,
      employeeSeenAt: row.employeeSeenAt || row.employee_seen_at || null,
      adminEditedAt: row.adminEditedAt || row.admin_edited_at || null,
      adminEditedBy: row.adminEditedBy || row.admin_edited_by || null,
      originalRequest: row.originalRequest || row.original_request || null,
    };
  }

  function validateTimeOffRequestBody(body = {}) {
    const kind = norm(body.kind);
    const dayFrom = norm(body.dayFrom || body.day || body.day_from);
    const dayTo = norm(body.dayTo || body.day_to || dayFrom);
    const note = body.note != null ? String(body.note).trim() || null : null;
    if (!["vacation", "short"].includes(kind)) {
      return { error: "A típus csak szabadság vagy órás elkérés lehet." };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(dayTo)) {
      return { error: "A dátum formátuma hibás." };
    }
    const start = new Date(`${dayFrom}T00:00:00Z`);
    const end = new Date(`${dayTo}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return { error: "A záró dátum nem lehet a kezdő dátum előtt." };
    }
    const calendarDays = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
    if (calendarDays > 62) return { error: "Egy kérés legfeljebb 62 naptári nap lehet." };
    let hoursOff = null;
    if (kind === "short") {
      const parsed = Number(body.hoursOff ?? body.hours_off ?? 4);
      hoursOff = Number.isFinite(parsed) ? Math.trunc(parsed) : 4;
      if (hoursOff < 1 || hoursOff > 12) return { error: "Az elkérés 1 és 12 óra között lehet." };
      if (dayFrom !== dayTo) return { error: "Órás elkérés csak egyetlen napra adható be." };
    }
    return { kind, dayFrom, dayTo, hoursOff, note, calendarDays };
  }

  function dateOnly(value) {
    if (!value) return "";
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
    return String(value).slice(0, 10);
  }

  function monthRange(monthStr) {
    // monthStr: YYYY-MM
    const m = String(monthStr || "").trim();
    if (!/^\d{4}-\d{2}$/.test(m)) return null;
    const [yy, mm] = m.split("-").map((x) => Number(x));
    const start = new Date(Date.UTC(yy, mm - 1, 1));
    const end = new Date(Date.UTC(yy, mm, 1));
    return {
      from: start.toISOString().slice(0, 10),
      to: end.toISOString().slice(0, 10),
    };
  }

  // GET /api/admin/vacations/employees
  // Only active employees whose effective module list includes vacations.
  // Historical records and pending requests are deliberately NOT filtered or
  // deleted when a login code is disabled or its permissions change.
  router.get("/employees", requireAdminOrSecret, async (req, res) => {
    try {
      const codes = await loadAifActiveCodeModules(pool);
      const names = [...new Set(codes.filter(code => code.modules.includes("vacations")).map(code => code.name))];
      res.setHeader("Cache-Control", "no-store");
      res.json({ items: names.map(name => ({ name })) });
    } catch (e) {
      console.error("vacations employees failed", e);
      res.status(500).json({ error: "A szabadságjogosultságok alapján szűrt dolgozólista nem tölthető be." });
    }
  });

  // GET /api/admin/vacations/settings
  router.get("/settings", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const settings = await loadVacationSettings();
      res.json({ settings });
    } catch (e) {
      console.error("vacations settings load failed", e);
      res.status(500).json({ error: "Failed to load vacation settings" });
    }
  });

  // PUT /api/admin/vacations/settings
  router.put("/settings", requireAdminOrSecret, express.json(), async (req, res) => {
    try {
      await ensureTables();
      const workingDays = normalizeWorkingDays(req.body?.workingDays);
      if (!Array.isArray(req.body?.workingDays) || !req.body.workingDays.length) {
        return res.status(400).json({ error: "At least one working day is required" });
      }
      const updatedBy = String(req.session?.actor || req.session?.role || "ADMIN");
      await pool.query(
        `UPDATE allin_vacation_settings
         SET working_days = $1::smallint[], updated_at = now(), updated_by = $2
         WHERE id = 1`,
        [workingDays, updatedBy]
      );
      const removedVacationRows = await cleanupDisabledVacationRows(workingDays);
      const settings = await loadVacationSettings();
      res.json({ ok: true, settings, removedVacationRows });
    } catch (e) {
      console.error("vacations settings save failed", e);
      res.status(500).json({ error: "Failed to save vacation settings" });
    }
  });

  // GET /api/admin/vacations/requests/pending-count
  router.get("/requests/pending-count", requireAdminOrSecret, async (_req, res) => {
    try {
      await ensureTables();
      const result = await pool.query(
        `SELECT count(*)::int AS count
         FROM allin_time_off_requests
         WHERE status='pending'`
      );
      res.json({ ok: true, count: Number(result.rows[0]?.count || 0) });
    } catch (error) {
      console.error("vacation pending count failed", error);
      res.status(500).json({ error: "A függő szabadságkérelmek száma nem tölthető be." });
    }
  });

  // GET /api/admin/vacations/requests?status=pending|approved|rejected|cancelled|all
  router.get("/requests", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const statusRaw = norm(req.query.status || "pending").toLowerCase();
      const status = ["pending", "approved", "rejected", "cancelled"].includes(statusRaw) ? statusRaw : null;
      const employee = norm(req.query.employee);
      const args = [];
      const where = [];
      if (status) {
        args.push(status);
        where.push(`status=$${args.length}`);
      }
      if (employee) {
        args.push(employee);
        where.push(`lower(employee_name)=lower($${args.length})`);
      }
      const result = await pool.query(
        `SELECT id, employee_name AS "employeeName", shop_id AS "shopId", kind,
                day_from::text AS "dayFrom", day_to::text AS "dayTo",
                hours_off AS "hoursOff", note, status,
                requested_at AS "requestedAt", requested_by AS "requestedBy",
                decided_at AS "decidedAt", decided_by AS "decidedBy",
                decision_note AS "decisionNote", employee_seen_at AS "employeeSeenAt",
                admin_edited_at AS "adminEditedAt", admin_edited_by AS "adminEditedBy",
                original_request AS "originalRequest"
         FROM allin_time_off_requests
         ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END, requested_at DESC
         LIMIT 1000`,
        args
      );
      res.json({ ok: true, items: result.rows.map(requestRow), count: result.rowCount });
    } catch (error) {
      console.error("vacation requests list failed", error);
      res.status(500).json({ error: "A szabadságkérelmek nem tölthetők be." });
    }
  });

  // PATCH /api/admin/vacations/requests/:id
  // Admin can correct a still-pending request before making the final decision.
  // The original values are kept once in original_request for audit.
  router.patch("/requests/:id", requireAdminOrSecret, express.json(), async (req, res) => {
    const id = norm(req.params.id);
    const client = await pool.connect();
    try {
      await ensureTables();
      await client.query("BEGIN");
      const currentResult = await client.query(
        `SELECT * FROM allin_time_off_requests WHERE id=$1::uuid FOR UPDATE`,
        [id]
      );
      if (!currentResult.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "A szabadságkérés nem található." });
      }
      const current = currentResult.rows[0];
      if (current.status !== "pending") {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Csak függő szabadságkérés szerkeszthető." });
      }

      const mergedBody = {
        kind: current.kind,
        dayFrom: req.body?.dayFrom ?? req.body?.day_from ?? dateOnly(current.day_from),
        dayTo: req.body?.dayTo ?? req.body?.day_to ?? dateOnly(current.day_to),
        hoursOff: req.body?.hoursOff ?? req.body?.hours_off ?? current.hours_off,
        note: Object.prototype.hasOwnProperty.call(req.body || {}, "note") ? req.body.note : current.note,
      };
      if (current.kind === "short") mergedBody.dayTo = mergedBody.dayFrom;
      const parsed = validateTimeOffRequestBody(mergedBody);
      if (parsed.error) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: parsed.error });
      }

      const settings = await loadVacationSettings();
      let period = null;
      if (current.kind === "vacation") {
        period = periodInfo(parsed.dayFrom, parsed.dayTo, settings.workingDays);
        if (period.workingDays <= 0) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: "A módosított időszakban nincs elszámolható munkanap." });
        }
      }

      const editedBy = String(req.session?.actor || req.session?.role || "ADMIN");
      const updated = await client.query(
        `UPDATE allin_time_off_requests
         SET day_from=$2::date,
             day_to=$3::date,
             hours_off=$4,
             note=$5,
             original_request=COALESCE(
               original_request,
               jsonb_build_object(
                 'dayFrom', day_from::text,
                 'dayTo', day_to::text,
                 'hoursOff', hours_off,
                 'note', note,
                 'capturedAt', now()
               )
             ),
             admin_edited_at=now(),
             admin_edited_by=$6,
             updated_at=now()
         WHERE id=$1
         RETURNING id, employee_name AS "employeeName", shop_id AS "shopId", kind,
                   day_from::text AS "dayFrom", day_to::text AS "dayTo",
                   hours_off AS "hoursOff", note, status,
                   requested_at AS "requestedAt", requested_by AS "requestedBy",
                   decided_at AS "decidedAt", decided_by AS "decidedBy",
                   decision_note AS "decisionNote", employee_seen_at AS "employeeSeenAt",
                   admin_edited_at AS "adminEditedAt", admin_edited_by AS "adminEditedBy",
                   original_request AS "originalRequest"`,
        [current.id, parsed.dayFrom, parsed.dayTo, parsed.hoursOff, parsed.note, editedBy]
      );

      await client.query("COMMIT");
      res.json({
        ok: true,
        item: requestRow(updated.rows[0]),
        period: period ? {
          calendarDays: period.calendarDays,
          workingDays: period.workingDays,
          excludedDays: period.excludedDays,
          workingDaysConfig: settings.workingDays,
        } : null,
      });
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch {}
      console.error("vacation request admin update failed", error);
      if (error?.code === "23505") {
        return res.status(409).json({ error: "Erre az időszakra már van másik függő kérés ennél a dolgozónál." });
      }
      res.status(500).json({ error: error?.message || "A szabadságkérés módosítása nem sikerült." });
    } finally {
      client.release();
    }
  });

  // POST /api/admin/vacations/requests/:id/decision
  router.post("/requests/:id/decision", requireAdminOrSecret, express.json(), async (req, res) => {
    const id = norm(req.params.id);
    const decision = norm(req.body?.decision).toLowerCase();
    const decisionNote = req.body?.note != null ? String(req.body.note).trim() || null : null;
    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({ error: "A döntés approved vagy rejected lehet." });
    }
    if (decision === "rejected" && !decisionNote) {
      return res.status(400).json({ error: "Elutasításnál rövid indoklás szükséges." });
    }

    const client = await pool.connect();
    try {
      await ensureTables();
      await client.query("BEGIN");
      const current = await client.query(
        `SELECT * FROM allin_time_off_requests WHERE id=$1::uuid FOR UPDATE`,
        [id]
      );
      if (!current.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "A szabadságkérés nem található." });
      }
      const request = current.rows[0];
      if (request.status !== "pending") {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Erről a kérésről már született döntés." });
      }

      const decidedBy = String(req.session?.actor || req.session?.role || "ADMIN");
      const createdEventIds = [];
      if (decision === "approved") {
        await lockEmployeeAttendance(client, request.employee_name);
        if (request.kind === "short") {
          const conflict = await overlappingGrant(client, request.employee_name, [dateOnly(request.day_from)]);
          if (conflict) {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: grantedConflictMessage(conflict) });
          }
          const eventId = crypto.randomUUID();
          const inserted = await client.query(
            `INSERT INTO allin_time_events (
               id, employee_name, day, kind, hours_off, note, created_by, source_request_id
             ) VALUES ($1,$2,$3::date,'short',$4,$5,$6,$7)
             ON CONFLICT (employee_name, day, kind)
             DO UPDATE SET
               hours_off=EXCLUDED.hours_off,
               note=COALESCE(EXCLUDED.note, allin_time_events.note),
               source_request_id=COALESCE(allin_time_events.source_request_id, EXCLUDED.source_request_id)
             RETURNING id`,
            [eventId, request.employee_name, request.day_from, request.hours_off, request.note, decidedBy, request.id]
          );
          if (inserted.rows[0]?.id) createdEventIds.push(inserted.rows[0].id);
        } else {
          const settingsResult = await client.query(
            `SELECT working_days AS "workingDays" FROM allin_vacation_settings WHERE id=1`
          );
          const workingDays = normalizeWorkingDays(settingsResult.rows[0]?.workingDays);
          const period = periodInfo(
            dateOnly(request.day_from),
            dateOnly(request.day_to),
            workingDays
          );
          if (period.workingDays <= 0) {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: "A kérés időszakában nincs elszámolható munkanap." });
          }
          const conflict = await overlappingGrant(client, request.employee_name, period.dates.filter(item => item.working).map(item => item.day));
          if (conflict) {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: grantedConflictMessage(conflict) });
          }
          for (const item of period.dates) {
            if (!item.working) continue;
            const eventId = crypto.randomUUID();
            const inserted = await client.query(
              `INSERT INTO allin_time_events (
                 id, employee_name, day, kind, hours_off, note, created_by, source_request_id
               ) VALUES ($1,$2,$3::date,'vacation',NULL,$4,$5,$6)
               ON CONFLICT (employee_name, day, kind)
               DO UPDATE SET
                 note=COALESCE(EXCLUDED.note, allin_time_events.note),
                 source_request_id=COALESCE(allin_time_events.source_request_id, EXCLUDED.source_request_id)
               RETURNING id`,
              [eventId, request.employee_name, item.day, request.note, decidedBy, request.id]
            );
            if (inserted.rows[0]?.id) createdEventIds.push(inserted.rows[0].id);
          }
        }
      }

      const updated = await client.query(
        `UPDATE allin_time_off_requests
         SET status=$2,
             decided_at=now(),
             decided_by=$3,
             decision_note=$4,
             employee_seen_at=NULL,
             created_event_ids=$5::uuid[],
             updated_at=now()
         WHERE id=$1
         RETURNING id, employee_name AS "employeeName", shop_id AS "shopId", kind,
                   day_from::text AS "dayFrom", day_to::text AS "dayTo",
                   hours_off AS "hoursOff", note, status,
                   requested_at AS "requestedAt", requested_by AS "requestedBy",
                   decided_at AS "decidedAt", decided_by AS "decidedBy",
                   decision_note AS "decisionNote", employee_seen_at AS "employeeSeenAt",
                   admin_edited_at AS "adminEditedAt", admin_edited_by AS "adminEditedBy",
                   original_request AS "originalRequest"`,
        [request.id, decision, decidedBy, decisionNote, createdEventIds]
      );
      await client.query("COMMIT");
      res.json({ ok: true, item: requestRow(updated.rows[0]), createdEvents: createdEventIds.length });
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch {}
      console.error("vacation request decision failed", error);
      res.status(500).json({ error: error?.message || "A szabadságkérés elbírálása nem sikerült." });
    } finally {
      client.release();
    }
  });

  // GET /api/admin/vacations/my/requests?year=YYYY
  router.get("/my/requests", requireEmployeeSession, requireVacationEmployee, async (req, res) => {
    try {
      await ensureTables();
      const employeeName = req.vacationEmployeeName;
      // New personnel notes must be bound to the authenticated employee, not a
      // client-supplied name fallback from an older session.
      const sessionName = sessionEmployeeName(req);
      const employeeKey = value => norm(value).replace(/\s+/g, " ").toLowerCase();
      const grantAccessAvailable = Boolean(sessionName) && employeeKey(sessionName) === employeeKey(employeeName);
      const yearRaw = Number(req.query.year || bucharestYear());
      const year = Number.isFinite(yearRaw) && yearRaw >= 2000 && yearRaw <= 2100 ? Math.trunc(yearRaw) : bucharestYear();
      const from = `${year}-01-01`;
      const to = `${year + 1}-01-01`;
      const [requestsResult, eventsResult, summaryResult] = await Promise.all([
        pool.query(
          `SELECT id, employee_name AS "employeeName", shop_id AS "shopId", kind,
                  day_from::text AS "dayFrom", day_to::text AS "dayTo",
                  hours_off AS "hoursOff", note, status,
                  requested_at AS "requestedAt", requested_by AS "requestedBy",
                  decided_at AS "decidedAt", decided_by AS "decidedBy",
                  decision_note AS "decisionNote", employee_seen_at AS "employeeSeenAt",
                admin_edited_at AS "adminEditedAt", admin_edited_by AS "adminEditedBy",
                original_request AS "originalRequest"
           FROM allin_time_off_requests
           WHERE lower(btrim(employee_name))=lower(btrim($1))
             AND day_from < $3::date AND day_to >= $2::date
           ORDER BY requested_at DESC
           LIMIT 500`,
          [employeeName, from, to]
        ),
        pool.query(
          `SELECT id, employee_name AS "employeeName", day::text AS day, kind,
                  hours_off AS "hoursOff", note, created_at AS "createdAt",
                   created_by AS "createdBy", source_request_id AS "sourceRequestId",
                   grant_id AS "grantId", employee_seen_at AS "employeeSeenAt",
                   note_updated_at AS "noteUpdatedAt", note_updated_by AS "noteUpdatedBy"
            FROM ${attendanceSql}
           WHERE lower(btrim(employee_name))=lower(btrim($1))
             AND day >= $2::date AND day < $3::date
             AND (kind <> 'granted' OR $4::boolean)
           ORDER BY day DESC, kind ASC
           LIMIT 1000`,
          [employeeName, from, to, grantAccessAvailable]
        ),
        pool.query(
          `SELECT
             count(*) FILTER (WHERE status='pending')::int AS pending,
             count(*) FILTER (WHERE status='approved')::int AS approved,
             count(*) FILTER (WHERE status='rejected')::int AS rejected,
             count(*) FILTER (WHERE status='cancelled')::int AS cancelled,
             count(*) FILTER (WHERE status IN ('approved','rejected') AND employee_seen_at IS NULL)::int AS unseen
           FROM allin_time_off_requests
           WHERE lower(btrim(employee_name))=lower(btrim($1))`,
          [employeeName]
        ),
      ]);
      const eventSummary = eventsResult.rows.reduce((acc, item) => {
         if (item.kind === "vacation") acc.vacationDays += 1;
         if (item.kind === "granted") {
           acc.grantedDays += 1;
           if (!item.employeeSeenAt) acc.unseenGrantedDays += 1;
         }
        if (item.kind === "short") {
          acc.shortDays += 1;
          acc.shortHours += Number(item.hoursOff || 0);
        }
        return acc;
       }, { vacationDays: 0, shortDays: 0, shortHours: 0, grantedDays: 0, unseenGrantedDays: 0 });
      res.json({
        ok: true,
        employeeName,
        year,
        items: requestsResult.rows.map(requestRow),
        events: eventsResult.rows,
        grantAccessAvailable,
        summary: { ...summaryResult.rows[0], ...eventSummary },
      });
    } catch (error) {
      console.error("my vacation requests load failed", error);
      res.status(500).json({ error: "A saját szabadságadataid nem tölthetők be." });
    }
  });

  // POST /api/admin/vacations/my/requests
  router.post("/my/requests", requireEmployeeSession, requireVacationEmployee, express.json(), async (req, res) => {
    try {
      await ensureTables();
      const employeeName = req.vacationEmployeeName;
      const parsed = validateTimeOffRequestBody(req.body || {});
      if (parsed.error) return res.status(400).json({ error: parsed.error });
       let requestedDays = [parsed.dayFrom];
       if (parsed.kind === "vacation") {
         const settings = await loadVacationSettings();
         const period = periodInfo(parsed.dayFrom, parsed.dayTo, settings.workingDays);
         if (period.workingDays <= 0) {
           return res.status(400).json({ error: "A kiválasztott időszakban nincs elszámolható munkanap." });
         }
         requestedDays = period.dates.filter(item => item.working).map(item => item.day);
       }
       const conflict = await overlappingGrant(pool, employeeName, requestedDays);
       if (conflict) return res.status(409).json({ error: grantedConflictMessage(conflict) });
       const existing = await pool.query(
        `SELECT id, employee_name AS "employeeName", shop_id AS "shopId", kind,
                day_from::text AS "dayFrom", day_to::text AS "dayTo",
                hours_off AS "hoursOff", note, status,
                requested_at AS "requestedAt", requested_by AS "requestedBy",
                decided_at AS "decidedAt", decided_by AS "decidedBy",
                decision_note AS "decisionNote", employee_seen_at AS "employeeSeenAt",
                admin_edited_at AS "adminEditedAt", admin_edited_by AS "adminEditedBy",
                original_request AS "originalRequest"
         FROM allin_time_off_requests
         WHERE lower(btrim(employee_name))=lower(btrim($1))
           AND kind=$2 AND day_from=$3::date AND day_to=$4::date
           AND COALESCE(hours_off,0)=COALESCE($5,0)
           AND status='pending'
         LIMIT 1`,
        [employeeName, parsed.kind, parsed.dayFrom, parsed.dayTo, parsed.hoursOff]
      );
      if (existing.rowCount) {
        return res.json({ ok: true, duplicate: true, item: requestRow(existing.rows[0]) });
      }
      const id = crypto.randomUUID();
      const shopId = norm(req.session?.shopId || req.session?.shop_id) || null;
      const inserted = await pool.query(
        `INSERT INTO allin_time_off_requests (
           id, employee_name, shop_id, kind, day_from, day_to, hours_off,
           note, status, requested_by
         ) VALUES ($1,$2,$3,$4,$5::date,$6::date,$7,$8,'pending',$2)
         RETURNING id, employee_name AS "employeeName", shop_id AS "shopId", kind,
                   day_from::text AS "dayFrom", day_to::text AS "dayTo",
                   hours_off AS "hoursOff", note, status,
                   requested_at AS "requestedAt", requested_by AS "requestedBy",
                   decided_at AS "decidedAt", decided_by AS "decidedBy",
                   decision_note AS "decisionNote", employee_seen_at AS "employeeSeenAt",
                   admin_edited_at AS "adminEditedAt", admin_edited_by AS "adminEditedBy",
                   original_request AS "originalRequest"`,
        [id, employeeName, shopId, parsed.kind, parsed.dayFrom, parsed.dayTo, parsed.hoursOff, parsed.note]
      );
      res.json({ ok: true, item: requestRow(inserted.rows[0]) });
    } catch (error) {
      console.error("my vacation request create failed", error);
      if (error?.code === "23505") return res.status(409).json({ error: "Ugyanerre az időszakra már van függő kérésed." });
      res.status(500).json({ error: "A szabadságkérés beküldése nem sikerült." });
    }
  });

  router.post("/my/requests/:id/cancel", requireEmployeeSession, requireVacationEmployee, async (req, res) => {
    try {
      await ensureTables();
      const result = await pool.query(
        `UPDATE allin_time_off_requests
         SET status='cancelled', updated_at=now()
         WHERE id=$1::uuid
           AND lower(btrim(employee_name))=lower(btrim($2))
           AND status='pending'
         RETURNING id`,
        [norm(req.params.id), req.vacationEmployeeName]
      );
      if (!result.rowCount) return res.status(404).json({ error: "A függő kérés nem található vagy már elbírálták." });
      res.json({ ok: true });
    } catch (error) {
      console.error("my vacation request cancel failed", error);
      res.status(500).json({ error: "A szabadságkérés visszavonása nem sikerült." });
    }
  });

  router.post("/my/requests/seen", requireEmployeeSession, requireVacationEmployee, async (req, res) => {
    try {
      await ensureTables();
      const result = await pool.query(
        `UPDATE allin_time_off_requests
         SET employee_seen_at=now(), updated_at=now()
         WHERE lower(btrim(employee_name))=lower(btrim($1))
           AND status IN ('approved','rejected')
           AND employee_seen_at IS NULL`,
        [req.vacationEmployeeName]
      );
      res.json({ ok: true, updated: result.rowCount });
    } catch (error) {
      console.error("my vacation requests seen failed", error);
      res.status(500).json({ error: "Az értesítések frissítése nem sikerült." });
    }
  });

  router.post("/my/grants/seen", requireEmployeeSession, requireVacationEmployee, express.json(), async (req, res) => {
    try {
      await ensureTables();
      const sessionName = sessionEmployeeName(req);
      const employeeKey = value => norm(value).replace(/\s+/g, " ").toLowerCase();
      if (!sessionName || employeeKey(sessionName) !== employeeKey(req.vacationEmployeeName)) {
        return res.status(403).json({ error: "A kapott szabadnapokhoz jelentkezz be a saját dolgozói fiókoddal." });
      }
      const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.map(norm))] : [];
      if (!ids.length || ids.length > 1000 || ids.some(id => !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) {
        return res.status(400).json({ error: "Érvénytelen szabadnap-azonosító." });
      }
      const result = await pool.query(
        `UPDATE allin_granted_days SET employee_seen_at=now()
         WHERE id=ANY($1::uuid[]) AND lower(btrim(employee_name))=lower(btrim($2))
           AND employee_seen_at IS NULL`, [ids, req.vacationEmployeeName]
      );
      res.json({ ok: true, updated: result.rowCount });
    } catch (error) {
      console.error("vacation grant seen failed", error);
      res.status(500).json({ error: "A szabadnap értesítésének lezárása nem sikerült." });
    }
  });

  // GET /api/admin/vacations/activity-months?employee=...
  router.get("/activity-months", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const employee = norm(req.query.employee);
      if (!employee) return res.status(400).json({ error: "employee required" });
      const result = await pool.query(
        `SELECT to_char(day, 'YYYY-MM') AS month,
                 COUNT(*) FILTER (WHERE kind='vacation')::int AS "vacationDays",
                 COUNT(*) FILTER (WHERE kind='granted')::int AS "grantedDays",
                 MIN(day)::text AS "firstDay",
                 MAX(day)::text AS "lastDay"
          FROM ${attendanceSql}
          WHERE lower(btrim(employee_name))=lower(btrim($1)) AND kind IN ('vacation','granted')
         GROUP BY to_char(day, 'YYYY-MM')
         ORDER BY month DESC
         LIMIT 120`,
        [employee]
      );
      res.json({ items: result.rows });
    } catch (e) {
      console.error("vacations activity months failed", e);
      res.status(500).json({ error: "Failed to load vacation months" });
    }
  });

  // GET /api/admin/vacations/request.pdf?employee=...&dayFrom=YYYY-MM-DD&dayTo=YYYY-MM-DD
  router.get("/request.pdf", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const employee = norm(req.query.employee);
      const dayFrom = norm(req.query.dayFrom);
      const dayTo = norm(req.query.dayTo || req.query.dayFrom);
      if (!employee) return res.status(400).json({ error: "employee required" });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dayFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(dayTo)) {
        return res.status(400).json({ error: "dayFrom/dayTo must be YYYY-MM-DD" });
      }
      const settings = await loadVacationSettings();
      const info = periodInfo(dayFrom, dayTo, settings.workingDays);
      if (!info.calendarDays || info.workingDays <= 0) {
        return res.status(400).json({ error: "The selected period contains no working days" });
      }
       const conflict = await overlappingGrant(pool, employee, info.dates.filter(item => item.working).map(item => item.day));
       if (conflict) return res.status(409).json({ error: "A vezető által adott plusz szabadnaphoz a külön szabadnap-bizonylatot használd." });
       const createdBy = String(req.session?.actor || req.session?.role || "ADMIN");
       const registration = await ensureVacationRequestRegistration({ employee, dayFrom, dayTo, createdBy });

      let PDFDocument;
      try {
        const mod = await import("pdfkit");
        PDFDocument = mod.default || mod;
      } catch {
        return res.status(500).json({ error: "PDF engine (pdfkit) is not installed on the server." });
      }

      const safeEmployee = employee.replace(/[^a-zA-Z0-9._ -]+/g, "").trim().replace(/\s+/g, "-") || "angajat";
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename=cerere-concediu-${safeEmployee}-${dayFrom}-${dayTo}.pdf`);

      const doc = new PDFDocument({ size: "A4", margin: 0 });
      doc.pipe(res);

      const regularCandidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
      ];
      const boldCandidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
      ];
      const regular = regularCandidates.find((candidate) => fs.existsSync(candidate));
      const bold = boldCandidates.find((candidate) => fs.existsSync(candidate));
      if (regular) doc.registerFont("AllInRegular", regular);
      if (bold) doc.registerFont("AllInBold", bold);
      const fontRegular = regular ? "AllInRegular" : "Helvetica";
      const fontBold = bold ? "AllInBold" : "Helvetica-Bold";

      const roDate = (value) => {
        const date = new Date(`${value}T12:00:00Z`);
        return new Intl.DateTimeFormat("ro-RO", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          timeZone: "UTC",
        }).format(date);
      };
      const generated = new Intl.DateTimeFormat("ro-RO", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date());
      const registeredDate = new Intl.DateTimeFormat("ro-RO", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Europe/Bucharest",
      }).format(new Date(registration.registeredAt));
      const registryNumber = String(registration.registryNumber || "-");
      const schedule = settings.dayNamesRo.join(" - ");

      const pageWidth = doc.page.width;
      const pageHeight = doc.page.height;
      const frameX = 48;
      const frameY = 36;
      const contentX = 60;
      const contentWidth = pageWidth - 120;
      const teal = "#2a8d8b";
      const darkTeal = "#173f3d";
      const ink = "#172033";
      const muted = "#64748b";
      const border = "#d5e2df";
      const pale = "#f2f8f7";

      const requestText = `Subsemnatul/Subsemnata ${employee}, va rog sa aprobati efectuarea concediului de odihna in perioada ${roDate(dayFrom)} - ${roDate(dayTo)}.`;
      doc.font(fontRegular).fontSize(9.5);
      const requestHeight = doc.heightOfString(requestText, { width: contentWidth, lineGap: 2 });
      // The internal note remains stored in AllIn, but is intentionally not printed on the official request.
      const declaration = "Declar ca am luat la cunostinta obligatia de a reveni la serviciu in prima zi lucratoare dupa incheierea perioadei aprobate.";
      doc.font(fontRegular).fontSize(8.8);
      const declarationHeight = Math.max(38, doc.heightOfString(declaration, { width: contentWidth - 24, lineGap: 2 }) + 18);

      const headerY = 54;
      const titleY = 128;
      const recipientY = 164;
      const requestY = 188;
      const cardY = requestY + requestHeight + 17;
      const cardHeight = 106;
      const declarationY = cardY + cardHeight + 12;
      const dateY = declarationY + declarationHeight + 14;
      const signatureTitleY = dateY + 46;
      const signatureLineY = signatureTitleY + 42;
      const footerY = signatureLineY + 30;
      const frameHeight = Math.min(pageHeight - frameY - 34, footerY - frameY + 20);

      // Compact document frame. The form intentionally occupies only the useful upper part of A4.
      doc.save();
      doc.roundedRect(frameX, frameY, pageWidth - frameX * 2, frameHeight, 10)
        .lineWidth(1)
        .strokeColor(border)
        .stroke();
      doc.restore();

      // Company header.
      const registryWidth = 154;
      const registryX = contentX + contentWidth - registryWidth;
      const companyHeaderWidth = contentWidth - registryWidth - 18;

      doc.font(fontBold).fontSize(12.5).fillColor(darkTeal)
        .text("TITAN EURO-COM SRL", contentX, headerY, { width: companyHeaderWidth });
      doc.font(fontRegular).fontSize(8.2).fillColor(muted)
        .text("CUI: RO17495362  |  Nr. Reg. Com.: J19/420/2005", contentX, headerY + 18, { width: companyHeaderWidth });
      doc.font(fontRegular).fontSize(7.8).fillColor(muted)
        .text("Str. Mihail Sadoveanu nr. 33, Miercurea-Ciuc, jud. Harghita", contentX, headerY + 31, { width: companyHeaderWidth });

      // Persisted official registration number. Reprinting the same employee/period
      // reuses the same number instead of generating another one.
      doc.save();
      doc.roundedRect(registryX, headerY + 1, registryWidth, 44, 6)
        .fillAndStroke("#ffffff", border);
      doc.restore();
      doc.font(fontBold).fontSize(6.8).fillColor(muted)
        .text("NR. DE INREGISTRARE", registryX + 10, headerY + 7, { width: registryWidth - 20, align: "left" });
      doc.font(fontBold).fontSize(10.2).fillColor(darkTeal)
        .text(registryNumber, registryX + 10, headerY + 19, { width: registryWidth - 20, align: "left" });
      doc.font(fontRegular).fontSize(7.2).fillColor(muted)
        .text(`Data inregistrarii: ${registeredDate}`, registryX + 10, headerY + 34, { width: registryWidth - 20, align: "left" });

      doc.moveTo(contentX, headerY + 50)
        .lineTo(contentX + contentWidth, headerY + 50)
        .lineWidth(1.5)
        .strokeColor(teal)
        .stroke();

      // Compact title, no billboard-sized typography.
      doc.font(fontBold).fontSize(13.2).fillColor(ink)
        .text("CERERE DE CONCEDIU DE ODIHNA", contentX, titleY, { width: contentWidth, align: "center" });

      doc.font(fontRegular).fontSize(9.4).fillColor(ink)
        .text("Catre conducerea TITAN EURO-COM SRL", contentX, recipientY, { width: contentWidth });
      doc.font(fontRegular).fontSize(9.5).fillColor(ink)
        .text(requestText, contentX, requestY, { width: contentWidth, lineGap: 2 });

      // Main summary card.
      doc.save();
      doc.roundedRect(contentX, cardY, contentWidth, cardHeight, 8)
        .fillAndStroke(pale, border);
      doc.restore();

      doc.font(fontRegular).fontSize(7.1).fillColor(muted)
        .text("PERIOADA SOLICITATA", contentX + 14, cardY + 14, { width: contentWidth * 0.52 });
      doc.font(fontBold).fontSize(11.3).fillColor(ink)
        .text(`${roDate(dayFrom)} - ${roDate(dayTo)}`, contentX + 14, cardY + 31, { width: contentWidth * 0.58 });

      const countBadgeWidth = 112;
      const countBadgeX = contentX + contentWidth - countBadgeWidth - 12;
      doc.save();
      doc.roundedRect(countBadgeX, cardY + 14, countBadgeWidth, 30, 7).fill(teal);
      doc.restore();
      doc.font(fontBold).fontSize(8.2).fillColor("#ffffff")
        .text(`${info.workingDays} ZILE LUCRATOARE`, countBadgeX + 4, cardY + 24, { width: countBadgeWidth - 8, align: "center" });

      doc.moveTo(contentX + 12, cardY + 50)
        .lineTo(contentX + contentWidth - 12, cardY + 50)
        .lineWidth(0.8)
        .strokeColor(border)
        .stroke();

      const metricGap = 14;
      const metricWidth = (contentWidth - 28 - metricGap * 2) / 3;
      const metrics = [
        ["ZILE CALENDARISTICE", String(info.calendarDays)],
        ["CONCEDIU", String(info.workingDays)],
        ["EXCLUSE", String(info.excludedDays)],
      ];
      metrics.forEach(([metricLabel, metricValue], index) => {
        const metricX = contentX + 14 + index * (metricWidth + metricGap);
        doc.font(fontRegular).fontSize(6.8).fillColor(muted)
          .text(metricLabel, metricX, cardY + 60, { width: metricWidth });
        doc.font(fontBold).fontSize(10.4).fillColor(ink)
          .text(metricValue, metricX, cardY + 76, { width: metricWidth });
      });
      doc.font(fontRegular).fontSize(7.1).fillColor(muted)
        .text(`PROGRAM: ${schedule}`, contentX + 14, cardY + 95, { width: contentWidth - 28 });

      doc.save();
      doc.roundedRect(contentX, declarationY, contentWidth, declarationHeight, 6)
        .fillAndStroke("#fbfcfc", border);
      doc.restore();
      doc.font(fontRegular).fontSize(8.8).fillColor(ink)
        .text(declaration, contentX + 12, declarationY + 10, { width: contentWidth - 24, lineGap: 2 });

      doc.font(fontRegular).fontSize(9).fillColor(ink)
        .text(`Data cererii: ${generated}`, contentX, dateY, { width: contentWidth });

      const signatureGap = 34;
      const signatureWidth = (contentWidth - signatureGap) / 2;
      const signatures = ["Solicitant", "Aprobat / Administrator"];
      signatures.forEach((signatureTitle, index) => {
        const signatureX = contentX + index * (signatureWidth + signatureGap);
        doc.font(fontBold).fontSize(9.1).fillColor(darkTeal)
          .text(signatureTitle, signatureX, signatureTitleY, { width: signatureWidth, align: "center" });
        doc.moveTo(signatureX + 18, signatureLineY)
          .lineTo(signatureX + signatureWidth - 18, signatureLineY)
          .lineWidth(1)
          .strokeColor(muted)
          .stroke();
        doc.font(fontRegular).fontSize(7.2).fillColor(muted)
          .text("Nume, prenume si semnatura", signatureX, signatureLineY + 8, { width: signatureWidth, align: "center" });
      });

      doc.font(fontRegular).fontSize(6.8).fillColor("#94a3b8")
        .text("Document generat din sistemul AllInFashion.", contentX, footerY, { width: contentWidth, align: "center" });
      doc.end();
    } catch (e) {
      console.error("vacation request pdf failed", e);
      if (!res.headersSent) res.status(500).json({ error: "Failed to generate vacation request PDF" });
    }
  });

  // GET /api/admin/vacations?month=YYYY-MM&employee=...
  router.get("/", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const month = norm(req.query.month);
      const employee = norm(req.query.employee);
      const range = month ? monthRange(month) : null;

      const where = [];
      const args = [];
      let i = 1;

      if (range) {
        where.push(`day >= $${i++}::date`);
        args.push(range.from);
        where.push(`day < $${i++}::date`);
        args.push(range.to);
      }
      if (employee) {
        where.push(`employee_name = $${i++}`);
        args.push(employee);
      }

      const w = where.length ? `WHERE ${where.join(" AND ")}` : "";

      const events = await pool.query(
        `
        SELECT id, employee_name AS "employeeName", day::text AS day, kind, hours_off AS "hoursOff", note,
                created_at AS "createdAt", created_by AS "createdBy", source_request_id AS "sourceRequestId",
                grant_id AS "grantId", employee_seen_at AS "employeeSeenAt",
                   note_updated_at AS "noteUpdatedAt", note_updated_by AS "noteUpdatedBy"
         FROM ${attendanceSql}
         ${w}
        ORDER BY day DESC, employee_name ASC, kind ASC
        LIMIT 2000
        `,
        args
      );

      const summary = await pool.query(
        `
        SELECT employee_name AS "employeeName",
               SUM(CASE WHEN kind='vacation' THEN 1 ELSE 0 END)::int AS "vacationDays",
                SUM(CASE WHEN kind='granted' THEN 1 ELSE 0 END)::int AS "grantedDays",
               SUM(CASE WHEN kind='short' THEN 1 ELSE 0 END)::int AS "shortDays",
               SUM(CASE WHEN kind='short' THEN COALESCE(hours_off,0) ELSE 0 END)::int AS "shortHours"
         FROM ${attendanceSql}
         ${w}
        GROUP BY employee_name
        ORDER BY employee_name ASC
        `,
        args
      );

      // Compensation ledger for the same filter (month + optional employee)
      const compItems = await pool.query(
        `
        SELECT id,
               employee_name AS "employeeName",
               day::text AS day,
               unit,
               amount,
               note,
               created_at AS "createdAt",
               created_by AS "createdBy"
        FROM allin_comp_events
        ${w}
        ORDER BY day DESC, employee_name ASC, created_at DESC
        LIMIT 2000
        `,
        args
      );

      const compSummary = await pool.query(
        `
        SELECT employee_name AS "employeeName",
               SUM(CASE WHEN unit='day'  AND amount>0 THEN amount ELSE 0 END)::int AS "creditDays",
               SUM(CASE WHEN unit='hour' AND amount>0 THEN amount ELSE 0 END)::int AS "creditHours",
               SUM(CASE WHEN unit='day'  AND amount<0 THEN -amount ELSE 0 END)::int AS "debitDays",
               SUM(CASE WHEN unit='hour' AND amount<0 THEN -amount ELSE 0 END)::int AS "debitHours",
               (SUM(CASE WHEN unit='day'  THEN amount ELSE 0 END))::int AS "balanceDays",
               (SUM(CASE WHEN unit='hour' THEN amount ELSE 0 END))::int AS "balanceHours"
        FROM allin_comp_events
        ${w}
        GROUP BY employee_name
        ORDER BY employee_name ASC
        `,
        args
      );

      res.json({ items: events.rows, summary: summary.rows, compItems: compItems.rows, compSummary: compSummary.rows });
    } catch (e) {
      console.error("vacations list failed", e);
      res.status(500).json({ error: "Failed to load vacations" });
    }
  });

  

  // GET /api/admin/vacations/summary?year=YYYY
  // Yearly totals per employee: vacation days + short days + short hours.
  router.get("/summary", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const yearRaw = norm(req.query.year);
      const year = yearRaw ? Number(yearRaw) : new Date().getUTCFullYear();
      if (!Number.isFinite(year) || year < 2000 || year > 2100) {
        return res.status(400).json({ error: "year must be a valid YYYY" });
      }

      const from = `${Math.trunc(year)}-01-01`;
      const to = `${Math.trunc(year) + 1}-01-01`;

      const r = await pool.query(
        `
        SELECT employee_name AS "employeeName",
               SUM(CASE WHEN kind='vacation' THEN 1 ELSE 0 END)::int AS "vacationDays",
                SUM(CASE WHEN kind='granted' THEN 1 ELSE 0 END)::int AS "grantedDays",
               SUM(CASE WHEN kind='short' THEN 1 ELSE 0 END)::int AS "shortDays",
               SUM(CASE WHEN kind='short' THEN COALESCE(hours_off,0) ELSE 0 END)::int AS "shortHours"
         FROM ${attendanceSql}
         WHERE day >= $1::date AND day < $2::date
        GROUP BY employee_name
        ORDER BY employee_name ASC
        `,
        [from, to]
      );

      const c = await pool.query(
        `
        SELECT employee_name AS "employeeName",
               SUM(CASE WHEN unit='day'  AND amount>0 THEN amount ELSE 0 END)::int AS "compCreditDays",
               SUM(CASE WHEN unit='hour' AND amount>0 THEN amount ELSE 0 END)::int AS "compCreditHours",
               SUM(CASE WHEN unit='day'  AND amount<0 THEN -amount ELSE 0 END)::int AS "compDebitDays",
               SUM(CASE WHEN unit='hour' AND amount<0 THEN -amount ELSE 0 END)::int AS "compDebitHours",
               (SUM(CASE WHEN unit='day'  THEN amount ELSE 0 END))::int AS "compBalanceDays",
               (SUM(CASE WHEN unit='hour' THEN amount ELSE 0 END))::int AS "compBalanceHours"
        FROM allin_comp_events
        WHERE day >= $1::date AND day < $2::date
        GROUP BY employee_name
        ORDER BY employee_name ASC
        `,
        [from, to]
      );

      const compMap = new Map(c.rows.map((x) => [x.employeeName, x]));

      const merged = r.rows.map((row) => {
        const cc = compMap.get(row.employeeName) || {
          compCreditDays: 0,
          compCreditHours: 0,
          compDebitDays: 0,
          compDebitHours: 0,
          compBalanceDays: 0,
          compBalanceHours: 0,
        };
        return { ...row, ...cc };
      });

      // Employees that ONLY have compensation but no time events
      for (const cc of c.rows) {
        if (merged.some((m) => m.employeeName === cc.employeeName)) continue;
        merged.push({
          employeeName: cc.employeeName,
           vacationDays: 0,
           grantedDays: 0,
           shortDays: 0,
          shortHours: 0,
          ...cc,
        });
      }

      merged.sort((a, b) => String(a.employeeName).localeCompare(String(b.employeeName)));

      res.json({ year: Math.trunc(year), items: merged });
    } catch (e) {
      console.error("vacations summary failed", e);
      res.status(500).json({ error: "Failed to load yearly summary" });
    }
  });

  // GET /api/admin/vacations/summary.pdf?year=YYYY&employee=...
  // Server-side PDF for bookkeeping. Can generate:
  // - all employees summary (default)
  // - single employee detailed statement (if employee is provided)
  router.get("/summary.pdf", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const yearRaw = norm(req.query.year);
      const year = yearRaw ? Number(yearRaw) : new Date().getUTCFullYear();
      if (!Number.isFinite(year) || year < 2000 || year > 2100) {
        return res.status(400).json({ error: "year must be a valid YYYY" });
      }

      const employee = norm(req.query.employee);
      const YEAR = Math.trunc(year);
      const from = `${YEAR}-01-01`;
      const to = `${YEAR + 1}-01-01`;

      // Lazy import so the app doesn't crash if pdfkit isn't present.
      let PDFDocument;
      try {
        const mod = await import("pdfkit");
        PDFDocument = mod.default || mod;
      } catch {
        return res.status(500).json({ error: "PDF engine (pdfkit) is not installed on the server." });
      }

      // Official RO-style header (keep ASCII to avoid font/diacritics issues on servers).
      const COMPANY = "TITAN EURO-COM SRL";
      const CIF = "RO17495362";
      const genDate = new Date().toISOString().slice(0, 10);

      res.setHeader("Content-Type", "application/pdf");
      const safeEmp = employee ? employee.replace(/[^a-zA-Z0-9._ -]+/g, "").trim().replace(/\s+/g, "-") : "";
      const fileName = employee
        ? `titan-foaie-concedii-invoiri-comp-${safeEmp || "angajat"}-${YEAR}.pdf`
        : `titan-situatie-concedii-invoiri-comp-${YEAR}.pdf`;
      res.setHeader("Content-Disposition", `attachment; filename=${fileName}`);

      const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36 });
      doc.pipe(res);

      const drawHeader = (title) => {
        doc.fontSize(11).fillColor("#000000").text(COMPANY, { align: "left" });
        doc.fontSize(10).text(`CIF: ${CIF}`, { align: "left" });
        doc.moveDown(0.6);
        doc.fontSize(14).text(title, { align: "center" });
        doc.moveDown(0.2);
        doc.fontSize(11).text(`Anul: ${YEAR}`, { align: "center" });
        doc.moveDown(0.8);
      };

      const ensureSpace = (needH) => {
        if (doc.y > doc.page.height - doc.page.margins.bottom - needH) doc.addPage();
      };

      // --- Single employee detailed statement ---
      if (employee) {
        // Totals (time events)
        const t = await pool.query(
          `
          SELECT
            SUM(CASE WHEN kind='vacation' THEN 1 ELSE 0 END)::int AS "vacationDays",
                SUM(CASE WHEN kind='granted' THEN 1 ELSE 0 END)::int AS "grantedDays",
            SUM(CASE WHEN kind='short' THEN 1 ELSE 0 END)::int AS "shortDays",
            SUM(CASE WHEN kind='short' THEN COALESCE(hours_off,0) ELSE 0 END)::int AS "shortHours"
           FROM ${attendanceSql}
           WHERE employee_name = $1 AND day >= $2::date AND day < $3::date
          `,
          [employee, from, to]
        );

        // Totals (comp)
        const c = await pool.query(
          `
          SELECT
            SUM(CASE WHEN unit='day'  AND amount>0 THEN amount ELSE 0 END)::int AS "compCreditDays",
            SUM(CASE WHEN unit='hour' AND amount>0 THEN amount ELSE 0 END)::int AS "compCreditHours",
            SUM(CASE WHEN unit='day'  AND amount<0 THEN -amount ELSE 0 END)::int AS "compDebitDays",
            SUM(CASE WHEN unit='hour' AND amount<0 THEN -amount ELSE 0 END)::int AS "compDebitHours",
            (SUM(CASE WHEN unit='day'  THEN amount ELSE 0 END))::int AS "compBalanceDays",
            (SUM(CASE WHEN unit='hour' THEN amount ELSE 0 END))::int AS "compBalanceHours"
          FROM allin_comp_events
          WHERE employee_name = $1 AND day >= $2::date AND day < $3::date
          `,
          [employee, from, to]
        );

        // Lists
        const timeItems = await pool.query(
          `
          SELECT day::text AS day, kind, COALESCE(hours_off,0)::int AS hours, COALESCE(note,'') AS note
           FROM ${attendanceSql}
           WHERE employee_name = $1 AND day >= $2::date AND day < $3::date
          ORDER BY day ASC, kind ASC
          LIMIT 4000
          `,
          [employee, from, to]
        );
        const compItems = await pool.query(
          `
          SELECT day::text AS day, unit, amount::int AS amount, COALESCE(note,'') AS note
          FROM allin_comp_events
          WHERE employee_name = $1 AND day >= $2::date AND day < $3::date
          ORDER BY day ASC
          LIMIT 4000
          `,
          [employee, from, to]
        );

        drawHeader("FOAIE CONCEDII / INVOIRI / COMPENSARI");
        doc.fontSize(11).fillColor("#000000").text(`Angajat: ${employee}`, { align: "left" });
        doc.moveDown(0.6);

        const totalsT = t.rows?.[0] || { vacationDays: 0, shortDays: 0, shortHours: 0 };
        const totalsC = c.rows?.[0] || {
          compCreditDays: 0,
          compCreditHours: 0,
          compDebitDays: 0,
          compDebitHours: 0,
          compBalanceDays: 0,
          compBalanceHours: 0,
        };

        doc.fontSize(10)
          .fillColor("#000000")
          .text(
            `Concediu: ${totalsT.vacationDays ?? 0} zile   |   Zile libere suplimentare: ${totalsT.grantedDays ?? 0}   |   Invoire: ${totalsT.shortDays ?? 0} zile / ${totalsT.shortHours ?? 0} ore`,
            { align: "left" }
          );
        doc.moveDown(0.2);
        doc.text(
          `Compensari (tartozas): +${totalsC.compCreditDays ?? 0} zile, +${totalsC.compCreditHours ?? 0} ore   |   Compensat: -${totalsC.compDebitDays ?? 0} zile, -${totalsC.compDebitHours ?? 0} ore`,
          { align: "left" }
        );
        doc.moveDown(0.2);
        doc.text(
          `Echilibru (sold): ${totalsC.compBalanceDays ?? 0} zile, ${totalsC.compBalanceHours ?? 0} ore`,
          { align: "left" }
        );
        doc.moveDown(0.8);

        // Table 1: time events
        doc.fontSize(11).text("Detalii concedii / invoiri", { align: "left" });
        doc.moveDown(0.3);
        const x0 = doc.x;
        const rowH = 18;
        const col1 = { day: 90, kind: 155, hours: 60, note: 230 };
        const w1 = col1.day + col1.kind + col1.hours + col1.note;
        const header1 = doc.y;
        doc.save();
        doc.rect(x0, header1 - 2, w1, rowH).fill("#F2F2F2");
        doc.restore();
        doc.fontSize(10).fillColor("#000000");
        doc.text("Data", x0 + 4, header1 + 3, { width: col1.day - 8 });
        doc.text("Tip", x0 + col1.day, header1 + 3, { width: col1.kind - 8 });
        doc.text("Ore", x0 + col1.day + col1.kind, header1 + 3, { width: col1.hours - 8, align: "right" });
        doc.text("Observatii", x0 + col1.day + col1.kind + col1.hours, header1 + 3, { width: col1.note - 8 });
        doc.moveTo(x0, header1 + rowH).lineTo(x0 + w1, header1 + rowH).strokeColor("#999999").stroke();
        let y = header1 + rowH + 2;
        for (const row of timeItems.rows) {
          ensureSpace(120);
          if (y > doc.page.height - doc.page.margins.bottom - rowH - 80) {
            doc.addPage();
            y = doc.y;
          }
          const kindLabel = row.kind === "granted" ? "Zi libera acordata" : row.kind === "vacation" ? "Concediu" : "Invoire";
          const hoursVal = row.kind === "short" ? String(row.hours || 0) : "-";
          doc.fontSize(10).fillColor("#000000");
          doc.text(String(row.day || ""), x0 + 4, y + 3, { width: col1.day - 8 });
          doc.text(kindLabel, x0 + col1.day, y + 3, { width: col1.kind - 8 });
          doc.text(hoursVal, x0 + col1.day + col1.kind, y + 3, { width: col1.hours - 8, align: "right" });
          doc.text(String(row.note || ""), x0 + col1.day + col1.kind + col1.hours, y + 3, { width: col1.note - 8, height: rowH - 4, ellipsis: true });
          doc.moveTo(x0, y + rowH).lineTo(x0 + w1, y + rowH).strokeColor("#E0E0E0").stroke();
          y += rowH;
        }

        doc.moveDown(0.8);
        ensureSpace(180);

        // Table 2: compensation ledger
        doc.fontSize(11).text("Detalii compensari (tartozas / echilibrare)", { align: "left" });
        doc.moveDown(0.3);
        const x2 = doc.x;
        const col2 = { day: 90, dir: 150, val: 90, note: 205 };
        const w2 = col2.day + col2.dir + col2.val + col2.note;
        const header2 = doc.y;
        doc.save();
        doc.rect(x2, header2 - 2, w2, rowH).fill("#F2F2F2");
        doc.restore();
        doc.fontSize(10).fillColor("#000000");
        doc.text("Data", x2 + 4, header2 + 3, { width: col2.day - 8 });
        doc.text("Tip", x2 + col2.day, header2 + 3, { width: col2.dir - 8 });
        doc.text("Valoare", x2 + col2.day + col2.dir, header2 + 3, { width: col2.val - 8, align: "right" });
        doc.text("Observatii", x2 + col2.day + col2.dir + col2.val, header2 + 3, { width: col2.note - 8 });
        doc.moveTo(x2, header2 + rowH).lineTo(x2 + w2, header2 + rowH).strokeColor("#999999").stroke();
        let y2 = header2 + rowH + 2;
        for (const row of compItems.rows) {
          if (y2 > doc.page.height - doc.page.margins.bottom - rowH - 80) {
            doc.addPage();
            y2 = doc.y;
          }
          const isCredit = Number(row.amount || 0) > 0;
          const unitLabel = row.unit === "day" ? "zile" : "ore";
          const typeLabel = isCredit ? "De primit (+)" : "Compensat (-)";
          const valueLabel = `${Math.abs(Number(row.amount || 0))} ${unitLabel}`;
          doc.fontSize(10).fillColor("#000000");
          doc.text(String(row.day || ""), x2 + 4, y2 + 3, { width: col2.day - 8 });
          doc.text(typeLabel, x2 + col2.day, y2 + 3, { width: col2.dir - 8 });
          doc.text(valueLabel, x2 + col2.day + col2.dir, y2 + 3, { width: col2.val - 8, align: "right" });
          doc.text(String(row.note || ""), x2 + col2.day + col2.dir + col2.val, y2 + 3, { width: col2.note - 8 });
          doc.moveTo(x2, y2 + rowH).lineTo(x2 + w2, y2 + rowH).strokeColor("#E0E0E0").stroke();
          y2 += rowH;
        }

        doc.moveDown(1.2);
        doc.fontSize(9).fillColor("#333333").text(`Data generarii: ${genDate}`, { align: "left" });
        doc.moveDown(1.2);

        // Signatures (3 columns)
        const sigBoxH = 80;
        if (doc.y > doc.page.height - doc.page.margins.bottom - sigBoxH) doc.addPage();
        doc.y = doc.page.height - doc.page.margins.bottom - sigBoxH;
        const sigY = doc.y;
        const totalW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
        const gap = 16;
        const third = (totalW - gap * 2) / 3;
        doc.fontSize(10).fillColor("#000000");
        doc.text("Administrator", doc.page.margins.left, sigY, { width: third });
        doc.text("Intocmit", doc.page.margins.left + third + gap, sigY, { width: third });
        doc.text("Angajat (luat la cunostinta)", doc.page.margins.left + (third + gap) * 2, sigY, { width: third });
        doc.moveDown(0.6);
        const lineY = doc.y + 10;
        const xL = doc.page.margins.left;
        doc.moveTo(xL, lineY).lineTo(xL + third, lineY).strokeColor("#000000").stroke();
        doc.moveTo(xL + third + gap, lineY).lineTo(xL + third + gap + third, lineY).strokeColor("#000000").stroke();
        doc.moveTo(xL + (third + gap) * 2, lineY).lineTo(xL + (third + gap) * 2 + third, lineY).strokeColor("#000000").stroke();

        doc.end();
        return;
      }

      // --- All employees summary ---
      const r = await pool.query(
        `
        SELECT employee_name AS "employeeName",
               SUM(CASE WHEN kind='vacation' THEN 1 ELSE 0 END)::int AS "vacationDays",
                SUM(CASE WHEN kind='granted' THEN 1 ELSE 0 END)::int AS "grantedDays",
               SUM(CASE WHEN kind='short' THEN 1 ELSE 0 END)::int AS "shortDays",
               SUM(CASE WHEN kind='short' THEN COALESCE(hours_off,0) ELSE 0 END)::int AS "shortHours"
         FROM ${attendanceSql}
         WHERE day >= $1::date AND day < $2::date
        GROUP BY employee_name
        ORDER BY employee_name ASC
        `,
        [from, to]
      );
      const c = await pool.query(
        `
        SELECT employee_name AS "employeeName",
               (SUM(CASE WHEN unit='day'  THEN amount ELSE 0 END))::int AS "compBalanceDays",
               (SUM(CASE WHEN unit='hour' THEN amount ELSE 0 END))::int AS "compBalanceHours"
        FROM allin_comp_events
        WHERE day >= $1::date AND day < $2::date
        GROUP BY employee_name
        ORDER BY employee_name ASC
        `,
        [from, to]
      );
      const compMap = new Map(c.rows.map((x) => [x.employeeName, x]));
      const merged = r.rows.map((row) => {
        const cc = compMap.get(row.employeeName) || { compBalanceDays: 0, compBalanceHours: 0 };
        return { ...row, ...cc };
      });

      drawHeader("SITUATIE CONCEDII / INVOIRI / COMPENSARI");

      const x0 = doc.x;
      const rowH = 18;
      const col = { name: 200, vac: 75, granted: 95, sday: 65, sh: 65, cbd: 65, cbh: 65 };
      const tableW = col.name + col.vac + col.granted + col.sday + col.sh + col.cbd + col.cbh;

      const yHeader = doc.y;
      doc.save();
      doc.rect(x0, yHeader - 2, tableW, rowH).fill("#F2F2F2");
      doc.restore();

      doc.fontSize(9).fillColor("#000000");
      doc.text("Nume", x0 + 4, yHeader + 3, { width: col.name - 8 });
      doc.text("Concediu", x0 + col.name, yHeader + 3, { width: col.vac, align: "right" });
       doc.text("Libere acordate", x0 + col.name + col.vac, yHeader + 3, { width: col.granted, align: "right" });
       doc.text("Invoire(z)", x0 + col.name + col.vac + col.granted, yHeader + 3, { width: col.sday, align: "right" });
      doc.text("Invoire(o)", x0 + col.name + col.vac + col.granted + col.sday, yHeader + 3, { width: col.sh, align: "right" });
      doc.text("Sold(z)", x0 + col.name + col.vac + col.granted + col.sday + col.sh, yHeader + 3, { width: col.cbd, align: "right" });
      doc.text("Sold(o)", x0 + col.name + col.vac + col.granted + col.sday + col.sh + col.cbd, yHeader + 3, { width: col.cbh, align: "right" });

      doc.moveTo(x0, yHeader + rowH).lineTo(x0 + tableW, yHeader + rowH).strokeColor("#999999").stroke();

      let y = yHeader + rowH + 2;
      for (const row of merged) {
        if (y > doc.page.height - doc.page.margins.bottom - rowH - 80) {
          doc.addPage();
          y = doc.y;
        }
        doc.fontSize(10).fillColor("#000000");
        doc.text(String(row.employeeName || ""), x0 + 4, y + 3, { width: col.name - 8 });
        doc.text(String(row.vacationDays ?? 0), x0 + col.name, y + 3, { width: col.vac, align: "right" });
         doc.text(String(row.grantedDays ?? 0), x0 + col.name + col.vac, y + 3, { width: col.granted, align: "right" });
         doc.text(String(row.shortDays ?? 0), x0 + col.name + col.vac + col.granted, y + 3, { width: col.sday, align: "right" });
        doc.text(String(row.shortHours ?? 0), x0 + col.name + col.vac + col.granted + col.sday, y + 3, { width: col.sh, align: "right" });
        doc.text(String(row.compBalanceDays ?? 0), x0 + col.name + col.vac + col.granted + col.sday + col.sh, y + 3, { width: col.cbd, align: "right" });
        doc.text(String(row.compBalanceHours ?? 0), x0 + col.name + col.vac + col.granted + col.sday + col.sh + col.cbd, y + 3, { width: col.cbh, align: "right" });
        doc.moveTo(x0, y + rowH).lineTo(x0 + tableW, y + rowH).strokeColor("#E0E0E0").stroke();
        y += rowH;
      }

      doc.moveDown(1.2);
      doc.fontSize(9).fillColor("#333333").text(`Data generarii: ${genDate}`, { align: "left" });
      doc.moveDown(1.6);

      // Signatures
      const sigBoxH2 = 70;
      if (doc.y > doc.page.height - doc.page.margins.bottom - sigBoxH2) doc.addPage();
      doc.y = doc.page.height - doc.page.margins.bottom - sigBoxH2;
      const sigY = doc.y;
      const half = (tableW - 20) / 2;
      doc.fontSize(10).fillColor("#000000");
      doc.text("Administrator", x0, sigY, { width: half, align: "left" });
      doc.text("Intocmit", x0 + half + 20, sigY, { width: half, align: "left" });
      doc.moveDown(0.4);
      const lineY = doc.y + 10;
      doc.moveTo(x0, lineY).lineTo(x0 + half, lineY).strokeColor("#000000").stroke();
      doc.moveTo(x0 + half + 20, lineY).lineTo(x0 + half + 20 + half, lineY).strokeColor("#000000").stroke();

      doc.end();
    } catch (e) {
      console.error("vacations summary pdf failed", e);
      if (!res.headersSent) res.status(500).json({ error: "Failed to generate PDF" });
    }
  });

  // POST /api/admin/vacations/comp
  // Body:
  // { employeeName, day:'YYYY-MM-DD', unit:'day'|'hour', amount:number (positive=owe, negative=compensated), note:string }
  router.post("/comp", requireAdminOrSecret, express.json(), async (req, res) => {
    try {
      await ensureTables();
      const body = req.body || {};
      const employeeName = norm(body.employeeName);
      const day = norm(body.day);
      const unit = norm(body.unit);
      const noteRaw = body.note != null ? String(body.note) : "";
      const note = noteRaw.trim();

      const amountRaw = body.amount;
      const amountNum = Number(amountRaw);
      const amount = Number.isFinite(amountNum) ? Math.trunc(amountNum) : NaN;

      if (!employeeName) return res.status(400).json({ error: "employeeName required" });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return res.status(400).json({ error: "day must be YYYY-MM-DD" });
      if (!['day','hour'].includes(unit)) return res.status(400).json({ error: "unit must be day|hour" });
      if (!Number.isFinite(amount) || amount === 0) return res.status(400).json({ error: "amount must be non-zero" });
      if (!note) return res.status(400).json({ error: "note required" });

      // Guardrails
      if (unit === "day" && (amount < -62 || amount > 62)) return res.status(400).json({ error: "day amount too large" });
      if (unit === "hour" && (amount < -24 || amount > 24)) return res.status(400).json({ error: "hour amount too large" });

      const id = crypto.randomUUID();
      const createdBy = String(req.session?.actor || req.session?.role || "ADMIN");

      await pool.query(
        `
        INSERT INTO allin_comp_events (id, employee_name, day, unit, amount, note, created_by)
        VALUES ($1,$2,$3::date,$4,$5,$6,$7)
        `,
        [id, employeeName, day, unit, amount, note, createdBy]
      );

      res.json({ ok: true });
    } catch (e) {
      console.error("vacations comp create failed", e);
      res.status(500).json({ error: "Failed to save compensation" });
    }
  });

  // DELETE /api/admin/vacations/comp/:id
  router.delete("/comp/:id", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const id = norm(req.params.id);
      if (!id) return res.status(400).json({ error: "id required" });

      const r = await pool.query(`DELETE FROM allin_comp_events WHERE id = $1`, [id]);
      if (!r.rowCount) return res.status(404).json({ error: "Not found" });

      res.json({ ok: true });
    } catch (e) {
      console.error("vacations comp delete failed", e);
      res.status(500).json({ error: "Failed to delete compensation" });
    }
  });

  // POST /api/admin/vacations/grants: a management-awarded day off, not a request.
  router.post("/grants", requireAdminOrSecret, express.json(), async (req, res) => {
    let client;
    try {
      await ensureTables();
      const body = req.body || {};
      const employeeName = norm(body.employeeName);
      const dayFrom = norm(body.dayFrom || body.day);
      const dayTo = norm(body.dayTo || dayFrom);
      const note = norm(body.note);
      if (!employeeName || note.length > 1000 || (body.note != null && typeof body.note !== "string")) {
        return res.status(400).json({ error: "Válassz dolgozót. A megjegyzés opcionális, legfeljebb 1000 karakter lehet." });
      }
      const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(`${day}T00:00:00Z`)) &&
        new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
      if (!validDay(dayFrom) || !validDay(dayTo) || dayTo < dayFrom ||
          (Date.parse(dayTo) - Date.parse(dayFrom)) / 86400000 >= 62) {
        return res.status(400).json({ error: "A szabadnap időszaka érvényes dátum legyen, legfeljebb 62 naptári nap." });
      }
      const employee = await pool.query("SELECT DISTINCT btrim(name) AS name FROM login_codes WHERE btrim(name)=$1", [employeeName]);
      if (employee.rowCount !== 1) return res.status(400).json({ error: "A kiválasztott dolgozó nem található." });
      client = await pool.connect();
      await client.query("BEGIN");
      await lockEmployeeAttendance(client, employeeName);
      const settingsResult = await client.query(`SELECT working_days AS "workingDays" FROM allin_vacation_settings WHERE id=1`);
      const period = periodInfo(dayFrom, dayTo, normalizeWorkingDays(settingsResult.rows[0]?.workingDays));
      const days = period.dates.filter(item => item.working).map(item => item.day);
      if (!days.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "A kiválasztott időszakban nincs munkanap." });
      }
      const existingGrant = await overlappingGrant(client, employeeName, days);
      const existingAttendance = await client.query(
        `SELECT day::text AS day FROM allin_time_events
         WHERE lower(btrim(employee_name))=lower(btrim($1)) AND day=ANY($2::date[])
         ORDER BY day LIMIT 1`, [employeeName, days]
      );
      // Do not turn an outstanding employee request into a management grant silently.
      const pending = await client.query(
        `SELECT id FROM allin_time_off_requests
         WHERE lower(btrim(employee_name))=lower(btrim($1)) AND status='pending'
           AND EXISTS (SELECT 1 FROM unnest($2::date[]) AS d(day) WHERE d.day BETWEEN day_from AND day_to)
         LIMIT 1`, [employeeName, days]
      );
      if (existingGrant || existingAttendance.rowCount || pending.rowCount) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: existingGrant ? grantedConflictMessage(existingGrant) : existingAttendance.rowCount
          ? `Erre a napra (${existingAttendance.rows[0].day}) már van távolléti bejegyzés. Előbb ellenőrizd azt.`
          : "Erre az időszakra függő dolgozói kérelem van. Előbb kezeld a kérelmet." });
      }
      const grantId = crypto.randomUUID();
      const createdBy = String(req.session?.actor || req.session?.role || "ADMIN");
      for (const day of days) {
        await client.query(
          `INSERT INTO allin_granted_days (id, grant_id, employee_name, day, note, created_by)
           VALUES ($1,$2,$3,$4::date,$5,$6)`, [crypto.randomUUID(), grantId, employeeName, day, note, createdBy]
        );
      }
      await client.query("COMMIT");
      res.json({ ok: true, grantId, savedDays: days.length, skippedDays: period.excludedDays });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("vacation grant save failed", error);
      if (error?.code === "23505") return res.status(409).json({ error: "Erre a napra már van plusz szabadnap." });
      res.status(500).json({ error: "A plusz szabadnap mentése nem sikerült." });
    } finally {
      if (client) client.release();
    }
  });

  // PATCH /grants/:id/note: only the note of an existing grant (whole saved group).
  router.patch("/grants/:id/note", requireAdminOrSecret, express.json(), async (req, res) => {
    let client;
    try {
      const id = norm(req.params.id);
      const body = req.body || {};
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
        return res.status(400).json({ error: "Érvénytelen szabadnap-azonosító." });
      }
      if (typeof body.note !== "string" || typeof body.expectedNote !== "string" || body.note.trim().length > 1000 || body.expectedNote.length > 1000) {
        return res.status(400).json({ error: "A megjegyzés legfeljebb 1000 karakter lehet. Üresen is menthető." });
      }
      await ensureTables();
      const note = body.note.trim();
      const editedBy = String(req.session?.actor || req.session?.role || "ADMIN");
      client = await pool.connect();
      await client.query("BEGIN");
      const current = await client.query(
        `SELECT id, employee_name, note FROM allin_granted_days WHERE grant_id=$1::uuid ORDER BY id FOR UPDATE`, [id]
      );
      if (!current.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "A plusz szabadnap már nem található." });
      }
      if (current.rows.some(row => String(row.note ?? "") !== body.expectedNote || row.employee_name !== current.rows[0].employee_name)) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "A bejegyzés időközben megváltozott. Frissítsd az előzményeket, majd nyisd meg újra." });
      }
      if (note === body.expectedNote) {
        await client.query("COMMIT");
        return res.json({ ok: true, grantId: id, note, updatedDays: 0, unchanged: true });
      }
      const updated = await client.query(
        `UPDATE allin_granted_days
         SET note=$2, note_updated_at=now(), note_updated_by=$3, employee_seen_at=NULL
         WHERE grant_id=$1::uuid`, [id, note, editedBy]
      );
      if (updated.rowCount !== current.rowCount) throw new Error("Grant row count changed");
      await client.query("COMMIT");
      return res.json({ ok: true, grantId: id, note, updatedDays: updated.rowCount });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      console.error("vacation grant note update failed", error);
      return res.status(500).json({ error: "A megjegyzés mentése nem sikerült." });
    } finally {
      if (client) client.release();
    }
  });

  router.delete("/grants/:id", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const id = norm(req.params.id);
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return res.status(400).json({ error: "Érvénytelen azonosító." });
      const result = await pool.query("DELETE FROM allin_granted_days WHERE id=$1::uuid", [id]);
      if (!result.rowCount) return res.status(404).json({ error: "A plusz szabadnap nem található." });
      res.json({ ok: true });
    } catch (error) {
      console.error("vacation grant delete failed", error);
      res.status(500).json({ error: "A plusz szabadnap törlése nem sikerült." });
    }
  });

  // A saved management grant has its own internal document, never a CO request number.
  router.get("/grants/:id/pdf", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const id = norm(req.params.id);
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return res.status(400).json({ error: "Érvénytelen azonosító." });
      const result = await pool.query(
        `SELECT employee_name, day::text AS day, note, created_at, created_by
         FROM allin_granted_days WHERE grant_id=$1::uuid ORDER BY day`, [id]
      );
      if (!result.rowCount) return res.status(404).json({ error: "A plusz szabadnap nem található." });
      const rows = result.rows;
      const first = rows[0];
      const mod = await import("pdfkit");
      const PDFDocument = mod.default || mod;
      const doc = new PDFDocument({ size: "A4", margin: 48 });
      const regular = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
      const bold = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
      if (fs.existsSync(regular)) doc.registerFont("GrantRegular", regular);
      if (fs.existsSync(bold)) doc.registerFont("GrantBold", bold);
      const fr = fs.existsSync(regular) ? "GrantRegular" : "Helvetica";
      const fb = fs.existsSync(bold) ? "GrantBold" : "Helvetica-Bold";
      const date = value => new Intl.DateTimeFormat("ro-RO", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(`${value}T12:00:00Z`));
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename=zi-libera-acordata-${id}.pdf`);
      doc.pipe(res);
      doc.font(fb).fontSize(14).fillColor("#173f3d").text("TITAN EURO-COM SRL");
      doc.font(fr).fontSize(9).fillColor("#64748b").text("CUI: RO17495362 | Nr. Reg. Com.: J19/420/2005");
      doc.text("Str. Mihail Sadoveanu nr. 33, Miercurea-Ciuc, jud. Harghita");
      doc.moveDown(0.8);
      doc.moveTo(48, doc.y).lineTo(doc.page.width - 48, doc.y).strokeColor("#2a8d8b").lineWidth(1.3).stroke();
      doc.moveDown(1.4);
      doc.font(fb).fontSize(14).fillColor("#172033").text("ZILE LIBERE SUPLIMENTARE ACORDATE", { align: "center" });
      doc.moveDown(0.5);
      doc.font(fr).fontSize(9).fillColor("#64748b").text(`Referinta interna: ${id}`, { align: "center" });
      doc.moveDown(1.4);
      doc.font(fr).fontSize(11).fillColor("#172033").text(`Conducerea acorda angajatului ${first.employee_name} ${rows.length} ${rows.length === 1 ? "zi libera suplimentara" : "zile libere suplimentare"}.`);
      doc.moveDown(0.7);
      doc.font(fb).fontSize(10).text("Zile acordate:");
      doc.font(fr).fontSize(10).text(rows.map(row => date(row.day)).join(", "), { lineGap: 3 });
      doc.moveDown(0.8);
      if (norm(first.note)) {
        doc.font(fb).text("Motiv / observatii:");
        doc.font(fr).text(String(first.note), { lineGap: 3 });
        doc.moveDown(0.8);
      }
      doc.text("Zilele sunt evidentiate separat de concediul de odihna in sistemul AllInFashion. Document intern, nu cerere a angajatului.");
      doc.moveDown(0.6);
      doc.text(`Acordat de: ${first.created_by} | Data: ${new Intl.DateTimeFormat("ro-RO", {timeZone:"Europe/Bucharest"}).format(new Date(first.created_at))}`);
      if (doc.y + 100 > doc.page.height - 48) doc.addPage();
      doc.moveDown(2);
      doc.font(fb).fontSize(10).text("Administrator", { align: "left" });
      doc.moveDown(2).font(fr).text("Semnatura: __________________________");
      doc.end();
    } catch (error) {
      console.error("vacation grant pdf failed", error);
      if (!res.headersSent) res.status(500).json({ error: "A plusz szabadnap PDF nem készíthető el." });
    }
  });

// POST /api/admin/vacations
  // Body:
  // Vacation can be a single day or a period:
  // { employeeName, day?: 'YYYY-MM-DD', dayFrom?: 'YYYY-MM-DD', dayTo?: 'YYYY-MM-DD', kind: 'vacation'|'short', hoursOff?: number, note?: string }
  router.post("/", requireAdminOrSecret, express.json(), async (req, res) => {
    try {
      await ensureTables();

      const body = req.body || {};
      const employeeName = norm(body.employeeName);
      const day = norm(body.day);
      const dayFrom = norm(body.dayFrom);
      const dayTo = norm(body.dayTo);
      const kind = norm(body.kind);
      const note = body.note != null ? String(body.note) : null;

      const hoursOffRaw = body.hoursOff;
      const hoursOff = hoursOffRaw === null || hoursOffRaw === undefined || String(hoursOffRaw).trim() === ""
        ? null
        : Number(hoursOffRaw);

      if (!employeeName) return res.status(400).json({ error: "employeeName required" });
      if (!['vacation','short'].includes(kind)) return res.status(400).json({ error: "kind must be vacation|short" });

      // Vacation: support single day OR period.
      // - Prefer dayFrom/dayTo if present.
      // - Fallback to day.
      const startDay = dayFrom || day;
      const endDay = dayTo || startDay;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDay)) return res.status(400).json({ error: "day/dayFrom must be YYYY-MM-DD" });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(endDay)) return res.status(400).json({ error: "dayTo must be YYYY-MM-DD" });

      const startDate = new Date(`${startDay}T00:00:00Z`);
      const endDate = new Date(`${endDay}T00:00:00Z`);
      if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
        return res.status(400).json({ error: "Invalid date" });
      }
      if (endDate.getTime() < startDate.getTime()) {
        return res.status(400).json({ error: "dayTo must be on or after dayFrom" });
      }

      // Guardrail: humans love clicking too much.
      // Keep it sane (max 62 days).
      const diffDays = Math.floor((endDate.getTime() - startDate.getTime()) / (24 * 3600 * 1000)) + 1;
      if (diffDays > 62) {
        return res.status(400).json({ error: "Vacation period too long (max 62 days)" });
      }

      let hours = null;
      if (kind === "short") {
        // Default to 4 hours if nothing provided.
        // Allow 1..12 hours (user requested that it can be 1 hour too).
        const h = Number.isFinite(hoursOff) ? Math.trunc(hoursOff) : 4;
        if (h < 1 || h > 12) return res.status(400).json({ error: "hoursOff must be between 1 and 12" });
        hours = h;
      }

      const createdBy = String(req.session?.actor || req.session?.role || "ADMIN");

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await lockEmployeeAttendance(client, employeeName);
        const settingsResult = kind === "vacation"
          ? await client.query(`SELECT working_days AS "workingDays" FROM allin_vacation_settings WHERE id=1`) : null;
        const workingDays = normalizeWorkingDays(settingsResult?.rows[0]?.workingDays);
        const period = kind === "vacation" ? periodInfo(startDay, endDay, workingDays) : null;
        const days = period ? period.dates.filter(item => item.working).map(item => item.day) : [startDay];
        if (!days.length) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: "The selected period contains no working days" });
        }
        const conflict = await overlappingGrant(client, employeeName, days);
        if (conflict) {
          await client.query("ROLLBACK");
          return res.status(409).json({ error: grantedConflictMessage(conflict) });
        }
        for (const date of days) {
          await client.query(
            `INSERT INTO allin_time_events (id, employee_name, day, kind, hours_off, note, created_by)
             VALUES ($1,$2,$3::date,$4,$5,$6,$7)
             ON CONFLICT (employee_name, day, kind)
             DO UPDATE SET hours_off=EXCLUDED.hours_off, note=EXCLUDED.note`,
            [crypto.randomUUID(), employeeName, date, kind, hours, note, createdBy]
          );
        }
        await client.query("COMMIT");
        return res.json(period ? { ok: true, savedDays: period.workingDays, skippedDays: period.excludedDays, calendarDays: period.calendarDays, workingDays } : { ok: true });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    } catch (e) {
      console.error("vacations create failed", e);
      res.status(500).json({ error: "Failed to save" });
    }
  });

  // DELETE /api/admin/vacations/:id
  router.delete("/:id", requireAdminOrSecret, async (req, res) => {
    try {
      await ensureTables();
      const id = norm(req.params.id);
      if (!id) return res.status(400).json({ error: "id required" });

      const r = await pool.query(`DELETE FROM allin_time_events WHERE id = $1`, [id]);
      if (!r.rowCount) return res.status(404).json({ error: "Not found" });

      res.json({ ok: true });
    } catch (e) {
      console.error("vacations delete failed", e);
      res.status(500).json({ error: "Failed to delete" });
    }
  });

  return router;
}
