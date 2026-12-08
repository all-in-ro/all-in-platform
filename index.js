import { createAifSecurityAudit, deviceCookieToken, validSessionSql, CLEAN_EXPIRED_AUTH_SQL } from "./api/lib/aifSecurityAudit.js";
import { requireAifImagePermission } from "./api/lib/aifImagePermissions.js";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";
import multer from "multer";
import pg from "pg";

import createCarsRouter from "./api/routes/cars.js";
import createCarExpensesRouter from "./api/routes/car-expenses.js";
import createVacationsRouter from "./api/routes/vacations.js";
import createAifRouter from "./api/routes/aif.js";
import createAifVoucherRouter from "./api/routes/vouchers.js";

const { Pool } = pg;

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Forward rejected async handlers to Express (also works with Express 4).
function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve().then(() => handler(req, res, next)).catch(next);
}

function isTransientDatabaseError(error) {
  const code = String(error?.code || '');
  if (['57P01', '57P02', '57P03', '53300', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE', 'EAI_AGAIN'].includes(code) || code.startsWith('08')) return true;
  return /connection terminated|connection timeout|timeout exceeded when trying to connect|database system is (?:in recovery|starting up|shutting down)/i.test(String(error?.message || ''));
}

async function initializeSessionStoreWithRetry(initialize, pause = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  let attempt = 0;
  for (;;) {
    try { await initialize(); return; }
    catch (error) {
      if (!isTransientDatabaseError(error)) throw error;
      const delay = Math.min(30000, 2000 * (2 ** Math.min(attempt++, 4)));
      console.error('Session store: átmeneti adatbázishiba, újrapróbálás', {
        code: error?.code || null, attempt, retryInMs: delay,
      });
      await pause(delay);
    }
  }
}

function apiErrorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  console.error('HTTP request failed', { method: req.method, path: req.path,
    code: error?.code || null, message: String(error?.message || error) });
  if (isTransientDatabaseError(error)) {
    res.setHeader('Retry-After', '5');
    return res.status(503).json({code:'database_temporarily_unavailable',
      error:'Az adatbázis átmenetileg nem érhető el. A művelet eredményét ellenőrizd frissítés után.'});
  }
  const status = Number(error?.status || error?.statusCode);
  return res.status(status >= 400 && status < 600 ? status : 500).json({
    code:'request_failed', error:'A kérés feldolgozása nem sikerült.'});
}

// --- config ---
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "allinboss-123"; // ideiglenes default
const SESSION_SECRET = process.env.SESSION_SECRET || "dev-secret-change-me";
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL is missing");
  process.exit(1);
}

// A Pool 'error' esemenye CSAK az idle kapcsolatokat vedi.
// Egy pool.connect() altal hasznalatba vett kliens sajat 'error' esemenye
// kezelo nelkul az egesz Node.js folyamatot leallithatja.
// A kapcsolat lezarasat es a tranzakcio rollback/release kezeleset
// tovabbra is a hivo kod / pg-pool vegzi: itt csak a kezeletlen
// EventEmitter 'error' miatti process crash-t elozzuk meg.
function protectPgPoolClients(dbPool, poolName) {
  const observed = new WeakSet();
  const checkedOut = new WeakSet();

  // A 'connect' csak az uj, sikeresen letrejott fizikai kapcsolatra fut.
  dbPool.on("connect", (client) => {
    if (observed.has(client)) return;
    observed.add(client);
    client.on("error", (error) => {
      // Az idle hibakat a meglevo dbPool.on('error') kulon naplozza.
      if (!checkedOut.has(client)) return;
      console.error(`PostgreSQL: ${poolName} aktiv kliens kapcsolathiba`, {
        message: String(error?.message || error),
        code: error?.code || null,
        severity: error?.severity || null,
      });
    });
  });

  dbPool.on("acquire", (client) => { checkedOut.add(client); });
  dbPool.on("release", (_error, client) => {
    if (client) checkedOut.delete(client);
  });
  dbPool.on("remove", (client) => { checkedOut.delete(client); });
}

// --- postgres pool ---
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized: false }
});

// A pg.Pool a használaton kívüli (idle) adatbáziskapcsolatok váratlan
// megszakadását 'error' eseménnyel jelzi. Kezelő nélkül a Node.js process
// leállhat, az egész AllInFashion pedig átmenetileg 502-t ad.
// A pool a hibás idle klienst eltávolítja; a következő lekérés új kapcsolatot nyit.
pool.on("error", (error) => {
  console.error("PostgreSQL: idle pool-kapcsolat megszakadt, a szerver tovább fut", {
    message: String(error?.message || error),
    code: error?.code || null,
    severity: error?.severity || null,
  });
});
protectPgPoolClients(pool, "fo pool");

// Az auth nem állhat sorba a hosszú raktári / Shopify tranzakciók MÖGÉ.
// Külön, kicsi, határidős pool ugyanahhoz a PostgreSQL adatbázishoz.
// A session rekordok, cookie-k, szerepkörök és lejáratok változatlanok.
const sessionPool = new Pool({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized: false },
  max: 3,
  connectionTimeoutMillis: 4000,
  idleTimeoutMillis: 30000,
  statement_timeout: 5000,
  query_timeout: 6500,
});
sessionPool.on("error", (error) => {
  console.error("PostgreSQL: auth pool idle kapcsolat megszakadt", {
    message: String(error?.message || error),
    code: error?.code || null,
  });
});
protectPgPoolClients(sessionPool, "auth/session pool");

// AIF_SECURITY_AUDIT_V1: explicit activation after employee notice and preflight.
// A separate bounded pool keeps telemetry out of the POS and session pools.
const auditRequested = process.env.AIF_SECURITY_AUDIT_ENABLED === "1";
const auditSecret = String(process.env.AIF_SECURITY_AUDIT_SECRET || "");
const auditCredentialsConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.SESSION_SECRET &&
  ADMIN_PASSWORD !== "allinboss-123" && SESSION_SECRET !== "dev-secret-change-me");
const auditEnabled = auditRequested && auditCredentialsConfigured && auditSecret.length >= 32 &&
  auditSecret !== ADMIN_PASSWORD && auditSecret !== SESSION_SECRET;
if (auditRequested && !auditEnabled) console.error("AIF audit disabled: configure non-default auth credentials and a separate random AIF_SECURITY_AUDIT_SECRET (>=32 characters).");
const auditPool = auditEnabled ? new Pool({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized: false },
  max: 2, connectionTimeoutMillis: 1800, idleTimeoutMillis: 30000,
  statement_timeout: 4000, query_timeout: 5000,
}) : null;
if (auditPool) {
  auditPool.on("error", () => console.error("AIF audit pool connection failed."));
  protectPgPoolClients(auditPool, "security audit pool");
}
const auditOrigins = new Set(["https://manage.allinfashion.ro",
  ...String(process.env.AIF_SECURITY_AUDIT_ORIGINS || "").split(",").map(x=>x.trim()).filter(x=>/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(x))]);
if (!secureCookieEnabled()) { auditOrigins.add("http://localhost:3000"); auditOrigins.add("http://localhost:5173"); }
function auditOriginAllowed(req) {
  const origin = req.get("origin");
  if (origin) return auditOrigins.has(origin);
  return req.method === "GET" || req.method === "HEAD" || req.get("sec-fetch-site") === "same-origin";
}
const securityAudit = createAifSecurityAudit({
  pool: auditPool, secret: auditSecret, adminPassword: ADMIN_PASSWORD,
  enabled: auditEnabled, secureCookie: secureCookieEnabled,
  sessionKey: sessionStorageKey, scopeMatches, getSid, allowedOrigin: auditOriginAllowed,
  trustProxyHeader: String(process.env.AIF_SECURITY_AUDIT_TRUST_PROXY_HEADER || "").toLowerCase(),
});

// --- R2 (Cloudflare API / Bearer token) ---
// Uploads go through Cloudflare's REST API (api.cloudflare.com). This matches the working CUPE flow.
// Required env:
// - R2_ACCOUNT_ID: Cloudflare account id (from the R2 Overview page)
// - R2_BUCKET: bucket name
// - R2_API_TOKEN: Cloudflare Account API token (needs R2 write access)
// Optional env:
// - R2_PUBLIC_BASE_URL: public base URL (e.g. https://pub-....r2.dev) used to return a usable URL
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || "";
const R2_BUCKET = process.env.R2_BUCKET || "";
const R2_API_TOKEN = process.env.R2_API_TOKEN || "";
const R2_PUBLIC_BASE_URL = process.env.R2_PUBLIC_BASE_URL || "";

const r2HttpEnabled = Boolean(R2_ACCOUNT_ID && R2_BUCKET && R2_API_TOKEN);
const r2PublicBase = R2_PUBLIC_BASE_URL ? R2_PUBLIC_BASE_URL.replace(/\/+$/, "") : "";

// --- persistent sessions ----------------------------------------------------
// A session forrása Postgres. A rövid memória-cache csak gyorsítás, ezért egy
// Render deploy / restart után a böngésző meglévő sid cookie-ja tovább él.
const rawSessionTtlHours = Number(process.env.SESSION_TTL_HOURS || 24);
const SESSION_TTL_HOURS = Number.isFinite(rawSessionTtlHours) && rawSessionTtlHours > 0
  ? rawSessionTtlHours
  : 24;
const SESSION_TTL_MS = Math.round(SESSION_TTL_HOURS * 60 * 60 * 1000);
const SESSION_CACHE_MS = 60 * 1000;
const SHOP_IDLE_MS = 10 * 60 * 1000;
// A scope csak a belépés generációját azonosítja. NEM belépési token:
// a szerver továbbra is kizárólag a hitelesített HttpOnly sid alapján enged hozzáférést.
const SESSION_SCOPE_HEADER = "x-allin-session-scope";
function browserSessionScope(sid) {
  return crypto.createHmac("sha256", String(SESSION_SECRET))
    .update("allin-browser-session-scope:v1\0").update(String(sid || "")).digest("hex");
}
function browserSession(session, sid) {
  return session ? { ...session, sessionScope: browserSessionScope(sid) } : null;
}
function scopeMatches(req, sid) {
  return Boolean(sid && req.get(SESSION_SCOPE_HEADER) === browserSessionScope(sid));
}
function rejectChangedSession(res) {
  res.setHeader("X-AllIn-Auth", "session-changed");
  return res.status(409).json({ code: "session_changed", error: "A böngészőben időközben másik munkamenet indult." });
}
const sessionCache = new Map();
let sessionStoreReadyPromise = null;

function sessionStorageKey(sid) {
  return crypto
    .createHmac("sha256", String(SESSION_SECRET))
    .update(String(sid || ""))
    .digest("hex");
}

async function ensureSessionStore() {
  if (!sessionStoreReadyPromise) {
    sessionStoreReadyPromise = (async () => {
      await sessionPool.query(`
        CREATE TABLE IF NOT EXISTS app_sessions (
          session_key text PRIMARY KEY,
          session_data jsonb NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          last_seen_at timestamptz NOT NULL DEFAULT now(),
          expires_at timestamptz NOT NULL
        )
      `);
      // Külön időbélyeg: háttérlekérés / auth-me nem számít dolgozói aktivitásnak.
      await sessionPool.query(`ALTER TABLE app_sessions ADD COLUMN IF NOT EXISTS last_user_activity_at timestamptz NULL`);
      await sessionPool.query(`ALTER TABLE app_sessions ADD COLUMN IF NOT EXISTS browser_key text NULL`);
      await sessionPool.query(`CREATE INDEX IF NOT EXISTS app_sessions_browser_key_idx ON app_sessions(browser_key)`);
      await sessionPool.query(`
        CREATE INDEX IF NOT EXISTS app_sessions_expires_at_idx
        ON app_sessions (expires_at)
      `);
      // V3: independent auth checks remain active even with audit switched off.
      if (securityAudit.enabled) await securityAudit.sweep();
      else await sessionPool.query(CLEAN_EXPIRED_AUTH_SQL);
    })().catch((error) => {
      sessionStoreReadyPromise = null;
      throw error;
    });
  }
  return sessionStoreReadyPromise;
}

function cacheSession(key, session, expiresAt, lastActivityAt) {
  const expiresMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiresMs)) return;
  const idleUntil = session.role === "shop" ? new Date(lastActivityAt || 0).getTime() + SHOP_IDLE_MS : Infinity;
  if (Number.isNaN(idleUntil)) return;
  sessionCache.set(key, {
    session,
    expiresAt: expiresMs,
    cacheUntil: Math.min(expiresMs, idleUntil, Date.now() + SESSION_CACHE_MS),
  });
}

// A successful credential check precedes this operation. Browser identity is
// only a revocation/grouping hint, never a means of authenticating a user.
async function saveSession(sid, session, req, res) {
  await ensureSessionStore();
  const key = sessionStorageKey(sid);
  const previous = getSid(req);
  const token = deviceCookieToken(req) || crypto.randomBytes(32).toString("hex");
  if (!deviceCookieToken(req)) {
    req.auditDeviceToken = token;
    res.append("Set-Cookie", `aif_audit_device_v1=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secureCookieEnabled()?"; Secure":""}`);
  }
  const browserKey = crypto.createHmac("sha256", SESSION_SECRET).update("aif-auth-browser:v4\0"+token).digest("hex");
  const legacyAuditReady = auditEnabled && securityAudit.stats.ready;
  const deviceKey = legacyAuditReady ? crypto.createHmac("sha256",auditSecret).update("aif-audit-device:v1\0"+token).digest("hex") : null;
  const client = await sessionPool.connect();
  let result, revoked;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [browserKey]);
    // Same browser + same verified credential, plus the presented old SID
    // (account switch). Never revoke sessions on another browser by username.
    const legacy = legacyAuditReady ? ` OR (a.browser_key IS NULL AND EXISTS (SELECT 1 FROM aif_security_sessions s JOIN aif_security_devices d ON d.id=s.device_id WHERE s.auth_key=a.session_key AND d.device_key=$6))` : "";
    const args = [previous ? sessionStorageKey(previous) : null, browserKey, session.role, session.codeId || null, session.shopId || null];
    if (legacyAuditReady) args.push(deviceKey);
    revoked = await client.query(`DELETE FROM app_sessions a WHERE a.session_key=$1 OR ((a.browser_key=$2${legacy}) AND a.session_data->>'role'=$3 AND ($3='admin' OR (a.session_data->>'codeId'=$4 AND a.session_data->>'shopId'=$5))) RETURNING session_key, expires_at, session_data->>'role' AS role, COALESCE(last_user_activity_at,created_at)+interval '10 minutes' AS idle_at`,args);
    result = await client.query(`INSERT INTO app_sessions(session_key,session_data,created_at,last_seen_at,expires_at,last_user_activity_at,browser_key) VALUES($1,$2::jsonb,now(),now(),now()+($3::bigint*interval '1 millisecond'),now(),$4) RETURNING expires_at,created_at,last_user_activity_at`,[key,JSON.stringify(session),SESSION_TTL_MS,browserKey]);
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK").catch(()=>{}); throw e; }
  finally { client.release(); }
  for (const old of revoked.rows) {
    sessionCache.delete(old.session_key);
    const expiry = new Date(old.expires_at).getTime(), idle = old.role === "shop" ? new Date(old.idle_at).getTime() : Infinity;
    const end = Math.min(expiry,idle), expired=end<=Date.now();
    await securityAudit.end(old.session_key,expired?(idle<=expiry?"idle_logout":"ttl_expired"):"replaced_login",expired?new Date(end).toISOString():undefined);
  }
  cacheSession(key,session,result.rows[0].expires_at,result.rows[0].last_user_activity_at);
  return result.rows[0].created_at;
}

async function loadSession(sid, { fresh = false, verify = false } = {}) {
  if (!sid) return null;
  const key = sessionStorageKey(sid);
  const cached = sessionCache.get(key);
  const now = Date.now();
  if (!fresh && cached && cached.cacheUntil > now && cached.expiresAt > now) {
    if (!verify) return cached.session;
    // Revocation is authoritative across Render instances. Keep the existing
    // TTL write cadence instead of writing to PostgreSQL on every cached read.
    const valid = await sessionPool.query(`SELECT 1 FROM app_sessions WHERE session_key=$1 AND ${validSessionSql()}`, [key]);
    if (valid.rowCount) return cached.session;
    sessionCache.delete(key);
    return null;
  }
  if (cached) sessionCache.delete(key);

  await ensureSessionStore();
  const result = await sessionPool.query(
    `UPDATE app_sessions
     SET last_seen_at=now(),
         expires_at=now() + ($2::bigint * interval '1 millisecond')
     WHERE session_key=$1
       AND ${validSessionSql()}
     RETURNING session_data, expires_at, COALESCE(last_user_activity_at,created_at) AS last_user_activity_at`,
    [key, SESSION_TTL_MS]
  );
  if (!result.rowCount) return null;

  const session = result.rows[0].session_data;
  if (!session || typeof session !== "object" || !session.role) {
    await sessionPool.query(`DELETE FROM app_sessions WHERE session_key=$1`, [key]);
    return null;
  }
  cacheSession(key, session, result.rows[0].expires_at, result.rows[0].last_user_activity_at);
  return session;
}

async function deleteSession(sid) {
  if (!sid) return [];
  const key = sessionStorageKey(sid);
  sessionCache.delete(key);
  await ensureSessionStore();
  // Close pre-V4 duplicates belonging to the exact current credential and
  // registered browser. An old request must never delete a later login.
  const legacy = auditEnabled && securityAudit.stats.ready ? ` OR EXISTS (
    SELECT 1 FROM aif_security_sessions old_s JOIN aif_security_sessions owner_s ON owner_s.device_id=old_s.device_id
    WHERE old_s.auth_key=a.session_key AND owner_s.auth_key=o.session_key AND owner_s.device_id IS NOT NULL)` : "";
  const deleted = await sessionPool.query(`WITH owner AS (SELECT session_key,session_data,browser_key,created_at FROM app_sessions WHERE session_key=$1)
    DELETE FROM app_sessions a USING owner o WHERE a.session_key=o.session_key OR (
      a.created_at<=o.created_at AND a.session_data->>'role'=o.session_data->>'role'
      AND (o.session_data->>'role'='admin' OR (a.session_data->>'codeId'=o.session_data->>'codeId' AND a.session_data->>'shopId'=o.session_data->>'shopId'))
      AND ((a.browser_key IS NOT NULL AND a.browser_key=o.browser_key)${legacy}))
    RETURNING a.session_key, a.expires_at, a.session_data->>'role' AS role, COALESCE(a.last_user_activity_at,a.created_at)+interval '10 minutes' AS idle_at`,[key]);
  for(const row of deleted.rows) sessionCache.delete(row.session_key);
  return deleted.rows;
}

const captureShopifyWebhookRawBody = (req, _res, buffer) => {
  const url = String(req.originalUrl || req.url || "");

  if (url.startsWith("/api/aif/shopify/webhooks/")) {
    req.rawBody = Buffer.from(buffer);
  }
};

const defaultJsonParser = express.json({
  limit: "10mb",
  verify: captureShopifyWebhookRawBody,
});

const aifJsonParser = express.json({
  limit: "80mb",
  verify: captureShopifyWebhookRawBody,
});

app.use(securityAudit.middleware);
app.use((req, res, next) => {
  const url = String(req.originalUrl || req.url || "");
  const parser = url.startsWith("/api/aif/") ? aifJsonParser : defaultJsonParser;
  return parser(req, res, next);
});

// --- file uploads (multipart) ---
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

// --- helpers ---
function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}

function secureCookieEnabled() {
  return process.env.NODE_ENV === "production" || process.env.RENDER === "true" || Boolean(process.env.RENDER_SERVICE_ID);
}

function setCookie(res, sid) {
  res.append(
    "Set-Cookie",
    `sid=${sid}; Path=/; HttpOnly; SameSite=Lax${secureCookieEnabled() ? "; Secure" : ""}`
  );
}

function clearCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureCookieEnabled() ? "; Secure" : ""}`
  );
}

function getSid(req) {
  const c = req.headers.cookie || "";
  const m = c.match(/(?:^|;\s*)sid=([^;]+)/);
  return m ? m[1] : null;
}

function rejectExpiredSession(res) {
  // Késve befutó 401 nem törölheti egy újabb, közben létrejött belépés cookie-ját.
  // A lejárt sid önmagában már nem jogosít hozzáférésre.
  res.setHeader("X-AllIn-Auth", "session-required");
  return res.status(401).send("Not authorized");
}

function rejectForbidden(res) {
  res.setHeader("X-AllIn-Auth", "forbidden");
  return res.status(403).send("Forbidden");
}

async function requireAdminOrSecret(req, res, next) {
  try {
    // allow either admin session cookie OR x-admin-secret header (for server-to-server / curl)
    const secret = String(req.headers["x-admin-secret"] || "").trim();
    if (secret && secret === ADMIN_PASSWORD) {
      req.session = { role: "admin", actor: "ADMIN" };
      req.auditAuthType = "admin_secret";
      return next();
    }

    const sid = getSid(req);
    const s = sid ? await loadSession(sid, { verify: true }) : null;
    if (!s) return rejectExpiredSession(res);
    req.session = s;
    req.auditSessionKey = sessionStorageKey(sid);
    if (s.role !== "admin") return rejectForbidden(res);
    return next();
  } catch (error) {
    return next(error);
  }
}

async function requireAdmin(req, res, next) {
  try {
    const sid = getSid(req);
    const s = sid ? await loadSession(sid, { verify: true }) : null;
    if (!s) return rejectExpiredSession(res);
    req.session = s;
    req.auditSessionKey = sessionStorageKey(sid);
    if (s.role !== "admin") return rejectForbidden(res);
    return next();
  } catch (error) {
    return next(error);
  }
}

async function requireAuthed(req, res, next) {
  try {
    // Allow x-admin-secret to bypass login (useful for curl / server-to-server).
    // UI stays the same; this is mainly for admin diagnostics and automation.
    const secret = String(req.headers["x-admin-secret"] || "").trim();
    if (secret && secret === ADMIN_PASSWORD) {
      req.session = { role: "admin", actor: "ADMIN" };
      req.auditAuthType = "admin_secret";
      return next();
    }

    const sid = getSid(req);
    const s = sid ? await loadSession(sid, { verify: true }) : null;
    if (!s) return rejectExpiredSession(res);
    req.session = s;
    req.auditSessionKey = sessionStorageKey(sid);
    return next();
  } catch (error) {
    return next(error);
  }
}

securityAudit.register(app, asyncRoute);

// --- Cars (ALL IN) ---
app.use("/api/cars", createCarsRouter({ pool, requireAuthed, requireAdminOrSecret }));

// --- Car expenses (ALL IN) ---
app.use("/api/car-expenses", createCarExpensesRouter({ pool, requireAuthed, requireAdminOrSecret }));

// --- Vacations / time-off (ALL IN) ---
app.use("/api/admin/vacations", createVacationsRouter({ pool, requireAuthed, requireAdminOrSecret }));

// --- AllInFashion clean product system (AIF) ---
// Az utalvanyok fizikai keszlete kulon router. Penzugyi eladas/bevaltas itt meg tiltva.
app.use("/api/aif/vouchers", createAifVoucherRouter({ pool, requireAuthed, requireAdminOrSecret }));
app.use("/api/aif", createAifRouter({ pool, requireAuthed, requireAdminOrSecret }));

// --- encrypt/decrypt codes for admin resend (AES-256-GCM) ---
function codeKey() {
  return crypto.createHash("sha256").update(String(SESSION_SECRET)).digest(); // 32 bytes
}
function encryptCode(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", codeKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${enc.toString("base64")}.${tag.toString("base64")}`;
}
function decryptCode(packed) {
  if (!packed) return null;
  const parts = String(packed).split(".");
  if (parts.length !== 3) return null;
  const [ivB64, encB64, tagB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const enc = Buffer.from(encB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", codeKey(), iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(enc), decipher.final()]);
  return plain.toString("utf8");
}

// --- app settings (for branding, etc.) ---
let settingsReady = false;
async function ensureSettings() {
  if (settingsReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key text PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  settingsReady = true;
}
async function setSetting(key, value) {
  await ensureSettings();
  await pool.query(
    "INSERT INTO app_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
    [key, value]
  );
}
async function getSetting(key) {
  await ensureSettings();
  const r = await pool.query("SELECT value FROM app_settings WHERE key = $1 LIMIT 1", [key]);
  return r.rowCount ? r.rows[0].value : null;
}

// --- ensure shops table exists + defaults ---
let shopsReady = false;
async function ensureShops() {
  if (shopsReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS shops (
      id text PRIMARY KEY,
      name text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await pool.query(`ALTER TABLE shops ADD COLUMN IF NOT EXISTS login_enabled boolean NOT NULL DEFAULT true`);
  await pool.query(`ALTER TABLE shops ADD COLUMN IF NOT EXISTS aif_location_code text NULL`);

  await pool.query(
    `INSERT INTO shops (id, name, login_enabled, aif_location_code)
     VALUES ('csikszereda','Csíkszereda',true,'main_warehouse')
     ON CONFLICT (id) DO UPDATE SET
       name=EXCLUDED.name, login_enabled=true, aif_location_code='main_warehouse'`
  );
  await pool.query(
    `INSERT INTO shops (id, name, login_enabled, aif_location_code)
     VALUES ('kezdivasarhely','Kézdivásárhely',true,'magazin_targu_secuiesc')
     ON CONFLICT (id) DO UPDATE SET
       name=EXCLUDED.name, login_enabled=true, aif_location_code='magazin_targu_secuiesc'`
  );
  // A Raktár is teljes értékű beléphető helység és készlethely.
  // Nem kezeljük többé technikai kivételként, mert attól restart után eltűnt a Loginból
  // és a készlethely-listákból.
  await pool.query(
    `INSERT INTO shops (id, name, login_enabled, aif_location_code)
     VALUES ('raktar','Raktár',true,'raktar')
     ON CONFLICT (id) DO UPDATE SET
       name=EXCLUDED.name, login_enabled=true, aif_location_code='raktar'`
  );
  await pool.query(`UPDATE shops SET aif_location_code=id WHERE NULLIF(btrim(COALESCE(aif_location_code,'')),'') IS NULL`);

  // Ön-helyreállító szinkron: minden shops rekordhoz legyen aktív AIF készlethely.
  // Így egy új helység létrehozása után nem kell külön SQL, és egy későbbi restart
  // sem tudja szétválasztani a belépési helységet a készlethelytől.
  const shopRows = await pool.query(
    `SELECT id, name, COALESCE(NULLIF(aif_location_code,''), id) AS aif_location_code
     FROM shops
     ORDER BY created_at ASC, id ASC`
  );
  for (const row of shopRows.rows) {
    await ensureAifLocationForShop(pool, {
      shopId: row.id,
      name: row.name,
      locationCode: row.aif_location_code || row.id,
      locationTypeOverride: row.id === 'raktar' ? 'warehouse' : null,
    });
  }

  shopsReady = true;
}

function normalizeShopId(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 64);
}

async function shopRow(id, client = pool) {
  await ensureShops();
  const r = await client.query(
    `SELECT id, name, COALESCE(login_enabled,true) AS login_enabled,
            COALESCE(NULLIF(aif_location_code,''), id) AS aif_location_code
     FROM shops WHERE id=$1 LIMIT 1`,
    [id]
  );
  return r.rows[0] || null;
}

async function shopExists(id) {
  return Boolean(await shopRow(id));
}

async function preferredShopLocationType(client) {
  try {
    const known = await client.query(
      `SELECT location_type
       FROM aif_locations
       WHERE code IN ('magazin_targu_secuiesc','main_warehouse')
         AND NULLIF(btrim(COALESCE(location_type,'')),'') IS NOT NULL
       ORDER BY CASE WHEN code='magazin_targu_secuiesc' THEN 0 ELSE 1 END
       LIMIT 1`
    );
    if (known.rowCount) return String(known.rows[0].location_type);

    const active = await client.query(
      `SELECT code
       FROM aif_location_types
       WHERE COALESCE(is_active,true)=true
       ORDER BY CASE lower(code)
         WHEN 'shop' THEN 0
         WHEN 'store' THEN 1
         WHEN 'magazin' THEN 2
         WHEN 'warehouse' THEN 3
         ELSE 10 END, sort_order ASC NULLS LAST, code ASC
       LIMIT 1`
    );
    if (active.rowCount) return String(active.rows[0].code);
  } catch (error) {
    console.error('AIF shop location type lookup failed', error);
    throw error;
  }
  return 'warehouse';
}

async function ensureAifLocationForShop(client, { shopId, name, locationCode, locationTypeOverride = null }) {
  const code = String(locationCode || shopId || '').trim();
  if (!code) throw new Error('A helységhez nem állapítható meg AllIn készlethely-kód.');
  const locationType = String(locationTypeOverride || '').trim() || await preferredShopLocationType(client);
  const existing = await client.query(`SELECT id FROM aif_locations WHERE code=$1 LIMIT 1`, [code]);
  if (existing.rowCount) {
    await client.query(
      `UPDATE aif_locations
       SET name=$2,
           location_type=CASE WHEN $3::text IS NULL OR btrim($3::text)='' THEN location_type ELSE $3::text END,
           is_active=true,
           updated_at=now()
       WHERE code=$1`,
      [code, name, locationTypeOverride]
    );
    return code;
  }
  await client.query(
    `INSERT INTO aif_locations (code, name, location_type, is_active)
     VALUES ($1,$2,$3,true)`,
    [code, name, locationType]
  );
  return code;
}

// --- auth ---
app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const body = req.body || {};

  if (body.kind === "admin") {
    if (body.password !== ADMIN_PASSWORD) return res.status(401).send("Hibás admin jelszó");
    const sid = newId("s");
    const session = { role: "admin", actor: "ADMIN" };
    req.auditLoginAt = await saveSession(sid, session, req, res);
    setCookie(res, sid);
    await securityAudit.open(req, res, sid, session, "login");
    return res.json({ session: browserSession(session, sid) });
  }

  if (body.kind === "shop") {
    await ensureShops();
    const shopId = body.shopId ? String(body.shopId).trim() : '';
    const code = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code) return res.status(400).send("Belépőkód szükséges");

    let r;
    if (shopId) {
      const shop = await shopRow(shopId);
      if (!shop || shop.login_enabled === false) return res.status(401).send("Ismeretlen vagy nem beléphető helység");
      req.auditAttemptShop = String(shop.id);
      r = await pool.query(
        `SELECT lc.id, lc.shop_id, lc.name,
                s.name AS shop_name,
                COALESCE(NULLIF(s.aif_location_code,''), s.id) AS aif_location_code,
                l.name AS location_name
         FROM login_codes lc
         JOIN shops s ON s.id=lc.shop_id
         LEFT JOIN aif_locations l ON l.code=COALESCE(NULLIF(s.aif_location_code,''), s.id)
         WHERE lc.shop_id=$1
           AND COALESCE(s.login_enabled,true)=true
           AND lc.revoked_at IS NULL
           AND (lc.expires_at IS NULL OR lc.expires_at > now())
           AND crypt($2, lc.code_hash)=lc.code_hash
         LIMIT 1`,
        [shopId, code]
      );
    } else {
      // Kártyaolvasásnál nem kérjük a dolgozótól, hogy előbb üzletet válasszon.
      // A code_hint leszűkíti a bcrypt ellenőrzést, a teljes kód pedig eldönti a pontos tulajdonost.
      const hint = code.slice(-4);
      r = await pool.query(
        `SELECT lc.id, lc.shop_id, lc.name,
                s.name AS shop_name,
                COALESCE(NULLIF(s.aif_location_code,''), s.id) AS aif_location_code,
                l.name AS location_name
         FROM login_codes lc
         JOIN shops s ON s.id=lc.shop_id
         LEFT JOIN aif_locations l ON l.code=COALESCE(NULLIF(s.aif_location_code,''), s.id)
         WHERE COALESCE(s.login_enabled,true)=true
           AND lc.revoked_at IS NULL
           AND (lc.expires_at IS NULL OR lc.expires_at > now())
           AND (lc.code_hint=$2 OR lc.code_hint IS NULL)
           AND crypt($1, lc.code_hash)=lc.code_hash
         ORDER BY lc.created_at DESC
         LIMIT 2`,
        [code, hint]
      );
      if (r.rowCount > 1) return res.status(409).send("A belépőkód több helységhez is egyezik. Válaszd ki kézzel a helységet.");
    }

    if (r.rowCount === 0) return res.status(401).send("Hibás vagy inaktív belépőkód");
    const row = r.rows[0];

    if (body.reauthenticate === true) {
      if (!auditOriginAllowed(req)) return res.status(403).json({error:"Tiltott eredet."});
      const currentSid = getSid(req);
      const current = currentSid ? await loadSession(currentSid,{fresh:true}) : null;
      if (!current || current.role!=="shop" || String(current.codeId)!==String(row.id) || current.shopId!==row.shop_id)
        return res.status(403).json({error:"A feloldáshoz a jelenlegi eladó saját kártyája szükséges. Másik eladóhoz jelentkezz ki."});
      await securityAudit.reauthenticated(req,currentSid,current);
      return res.json({session:browserSession(current,currentSid),reauthenticated:true});
    }
    await pool.query("UPDATE login_codes SET used_at = now(), used_by = $1 WHERE id = $2", ["SHOP", row.id]);
    await pool.query("INSERT INTO login_events (code_id, event_type, actor) VALUES ($1,'used',$2)", [row.id, "SHOP"]);

    const sid = newId("s");
    const actor = row.name ? row.name : "SHOP USER";
    const session = {
      role: "shop",
      codeId: String(row.id),
      shopId: row.shop_id,
      shopName: row.shop_name || row.shop_id,
      locationCode: row.aif_location_code || row.shop_id,
      locationName: row.location_name || row.shop_name || row.shop_id,
      actor,
    };
    req.auditLoginAt = await saveSession(sid, session, req, res);
    setCookie(res, sid);
    await securityAudit.open(req, res, sid, session, "login");
    return res.json({ session: browserSession(session, sid) });
  }

  return res.status(400).send("Bad request");
}));

app.get("/api/auth/me", asyncRoute(async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const sid = getSid(req);
    const s = sid ? await loadSession(sid, { fresh: true }) : null;
    if (s) await securityAudit.open(req, res, sid, s, "existing");
    return res.json({ session: browserSession(s, sid) });
  } catch (error) {
    console.error("Auth session lookup failed", {
      message: String(error?.message || error),
      code: error?.code || null,
    });
    res.setHeader("Retry-After", "3");
    return res.status(503).json({ error: "A munkamenet ellenőrzése átmenetileg nem érhető el.", code: "auth_session_unavailable" });
  }
}));

// Csak a valódi felhasználói eseményből indított heartbeat írja az aktivitás idejét.
app.post("/api/auth/activity", asyncRoute(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const sid = getSid(req);
  if (!sid) return rejectExpiredSession(res);
  // A régi frontend még nem küld scope-ot. A régi heartbeat marad kompatibilis,
  // de az új, scope-os klienshez tartozó tétlenségi órát nem állítjuk át vele.
  if (!req.get(SESSION_SCOPE_HEADER)) {
    const s = await loadSession(sid, { fresh: true });
    if (!s) return rejectExpiredSession(res);
    return res.json({ ok: true, role: s.role });
  }
  if (!scopeMatches(req, sid)) return rejectChangedSession(res);
  await ensureSessionStore();
  const key = sessionStorageKey(sid);
  // Közvetlen, atomi DB frissítés, nem a percenkénti session-cache találat.
  const result = await sessionPool.query(
    `UPDATE app_sessions
     SET last_user_activity_at=now(), last_seen_at=now(),
         expires_at=now() + ($2::bigint * interval '1 millisecond')
     WHERE session_key=$1 AND ${validSessionSql()} AND session_data->>'role'='shop'
     RETURNING session_data, expires_at, last_user_activity_at`, [key, SESSION_TTL_MS]
  );
  if (!result.rowCount) {
    sessionCache.delete(key);
    const s = await loadSession(sid, { fresh: true });
    if (!s) return rejectExpiredSession(res);
    return rejectForbidden(res);
  }
  cacheSession(key, result.rows[0].session_data, result.rows[0].expires_at, result.rows[0].last_user_activity_at);
  return res.json({ ok: true, role: "shop" });
}));

// Automatikus kilépés: a frontend ÉS a szerver ugyanazt a tétlenséget ellenőrzi.
// Ha egy másik fül közben aktivitást jelzett, a DELETE feltétele nem teljesül.
app.post("/api/auth/idle-logout", asyncRoute(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const sid = getSid(req);
  if (!sid) return rejectExpiredSession(res);
  if (!scopeMatches(req, sid)) return rejectChangedSession(res);
  await ensureSessionStore();
  const key = sessionStorageKey(sid);
  const deleted = await sessionPool.query(
    `DELETE FROM app_sessions
     WHERE session_key=$1 AND expires_at>now() AND session_data->>'role'='shop'
       AND COALESCE(last_user_activity_at, created_at) <= now() - ($2::bigint * interval '1 millisecond')
     RETURNING session_key, COALESCE(last_user_activity_at,created_at)+interval '10 minutes' AS idle_at`, [key, SHOP_IDLE_MS]
  );
  if (deleted.rowCount) {
    sessionCache.delete(key);
    await securityAudit.end(key, "idle_logout", deleted.rows[0].idle_at);
    // Szándékosan nincs Set-Cookie: régi HTTP-válasz nem törölhet újabb sid-et.
    return res.json({ ok: true, status: "expired" });
  }
  const current = await sessionPool.query(
    `SELECT session_data->>'role' AS role
     FROM app_sessions WHERE session_key=$1 AND ${validSessionSql()}`, [key]
  );
  if (!current.rowCount) {
    sessionCache.delete(key);
    return res.json({ ok: true, status: "expired" });
  }
  if (current.rows[0].role !== "shop") return rejectForbidden(res);
  return res.json({ ok: true, status: "active" });
}));

app.post("/api/auth/logout", asyncRoute(async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const sid = getSid(req);
    const scope = req.get(SESSION_SCOPE_HEADER);
    if (scope && sid && !scopeMatches(req, sid)) return rejectChangedSession(res);
    if (scope && !sid) return rejectExpiredSession(res);
    if (sid) {
      const deleted = await deleteSession(sid);
      for (const row of deleted) {
        const expiry = new Date(row.expires_at).getTime();
        const idleAt = row.role === "shop" ? new Date(row.idle_at).getTime() : Infinity;
        const endedAt = Math.min(expiry, idleAt);
        const expired = endedAt <= Date.now();
        await securityAudit.end(row.session_key, expired ? (idleAt <= expiry ? "idle_logout" : "ttl_expired") : row.session_key===sessionStorageKey(sid)?"manual_logout":"duplicate_closed", expired ? new Date(endedAt).toISOString() : undefined);
      }
    }
    // Az új kliensnél a szerveres visszavonás a döntő, nem egy késői cookie-törlés.
    // A korábbi klienssel kompatibilis marad a kézi kijelentkezés.
    if (!scope) clearCookie(res);
    return res.json({ ok: true });
  } catch (error) {
    console.error("Logout session delete failed", error);
    return res.status(500).json({ error: "A kijelentkezés szerveroldali lezárása nem sikerült." });
  }
}));

// A belépőképernyőnek hitelesítés előtt is tudnia kell, milyen üzletek léteznek.
app.get("/api/auth/shops", asyncRoute(async (_req, res) => {
  try {
    await ensureShops();
    const r = await pool.query(
      `SELECT s.id, s.name,
              COALESCE(NULLIF(s.aif_location_code,''), s.id) AS aif_location_code,
              l.name AS location_name
       FROM shops s
       LEFT JOIN aif_locations l ON l.code=COALESCE(NULLIF(s.aif_location_code,''), s.id)
       WHERE COALESCE(s.login_enabled,true)=true
       ORDER BY CASE s.id WHEN 'csikszereda' THEN 0 WHEN 'kezdivasarhely' THEN 1 ELSE 10 END, s.name ASC`
    );
    return res.json({
      items: r.rows.map((row) => ({
        id: row.id,
        name: row.name,
        locationCode: row.aif_location_code || row.id,
        locationName: row.location_name || row.name,
      })),
    });
  } catch (error) {
    console.error('Login shop list failed', error);
    return res.status(500).json({ error: 'A belépési helységek nem tölthetők be.' });
  }
}));

// --- admin: shops ---

// --- shops (places): list for any logged in user (admin or shop) ---
app.get("/api/shops", requireAuthed, asyncRoute(async (_req, res) => {
  await ensureShops();
  const r = await pool.query(
    `SELECT id, name, COALESCE(login_enabled,true) AS login_enabled,
            COALESCE(NULLIF(aif_location_code,''), id) AS aif_location_code
     FROM shops ORDER BY name ASC`
  );
  res.json({ items: r.rows });
}));

app.get("/api/admin/shops", requireAdmin, asyncRoute(async (_req, res) => {
  await ensureShops();
  const r = await pool.query(
    `SELECT id, name, COALESCE(login_enabled,true) AS login_enabled,
            COALESCE(NULLIF(aif_location_code,''), id) AS aif_location_code
     FROM shops ORDER BY name ASC`
  );
  res.json({ items: r.rows });
}));

app.post("/api/admin/shops", requireAdmin, asyncRoute(async (req, res) => {
  await ensureShops();
  const body = req.body || {};
  const requestedId = String(body.id || "").trim();
  const id = normalizeShopId(requestedId);
  const name = String(body.name || "").trim();
  if (!id) return res.status(400).json({ error: "Érvényes technikai azonosító szükséges." });
  if (id !== requestedId.toLowerCase()) {
    return res.status(400).json({ error: "A technikai azonosító csak kisbetűt, számot, kötőjelet és aláhúzást tartalmazhat." });
  }
  if (!name) return res.status(400).json({ error: "Helységnév szükséges." });

  const defaultLocationCode = id === 'csikszereda'
    ? 'main_warehouse'
    : id === 'kezdivasarhely'
      ? 'magazin_targu_secuiesc'
      : id;
  const loginEnabled = true;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locationCode = await ensureAifLocationForShop(client, {
      shopId: id,
      name,
      locationCode: defaultLocationCode,
      locationTypeOverride: id === 'raktar' ? 'warehouse' : null,
    });
    await client.query(
      `INSERT INTO shops (id, name, login_enabled, aif_location_code)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (id) DO UPDATE SET
         name=EXCLUDED.name,
         login_enabled=EXCLUDED.login_enabled,
         aif_location_code=EXCLUDED.aif_location_code`,
      [id, name, loginEnabled, locationCode]
    );
    await client.query('COMMIT');
    return res.json({ ok: true, item: { id, name, loginEnabled, locationCode } });
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error('Create shop failed', error);
    return res.status(500).json({ error: error?.message || 'A helység létrehozása nem sikerült.' });
  } finally {
    client.release();
  }
}));


// --- admin: delete shop (place) ---
app.delete("/api/admin/shops/:id", requireAdmin, asyncRoute(async (req, res) => {
  const id = String(req.params.id || "");
  if (!id) return res.status(400).json({ error: "id required" });

  // prevent deleting default shops if you want (optional)
  // await pool.query("DELETE FROM shops WHERE id = $1", [id]);

  await pool.query("DELETE FROM shops WHERE id = $1", [id]);
  res.json({ ok: true });
}));



// --- Legacy product/incoming endpoints removed. New product system lives in api/routes/aif.js. ---

// --- admin: R2 presign + set login logo ---
app.get("/api/admin/r2/presign", requireAdminOrSecret, asyncRoute(async (req, res) => {
  // This deployment uses Cloudflare API-token uploads (no S3 access keys), so presign is disabled.
  return res.status(400).json({ error: "Presign disabled. Use POST /api/uploads/r2 (multipart)" });
}));

app.post("/api/admin/branding/logo", requireAdminOrSecret, asyncRoute(async (req, res) => {
  if (!R2_PUBLIC_BASE_URL) return res.status(400).json({ error: "R2_PUBLIC_BASE_URL hiányzik" });
  const body = req.body || {};
  const key = String(body.key || "").trim();
  if (!key) return res.status(400).json({ error: "key required" });
  if (!key.startsWith("branding/")) return res.status(400).json({ error: "Csak branding/ alá engedélyezett" });

  await setSetting("login_logo_key", key);
  return res.json({ ok: true, url: `${R2_PUBLIC_BASE_URL.replace(/\/+$/, "")}/${key}` });
}));

// --- admin: create shop codes (DB-backed) ---
app.post("/api/admin/codes", requireAdmin, asyncRoute(async (req, res) => {
  await ensureShops();
  const { shopId, name } = req.body || {};
  if (!shopId) return res.status(400).send("shopId required");
  const codeShop = await shopRow(String(shopId));
  if (!codeShop) return res.status(400).send("Ismeretlen helység");
  if (codeShop.login_enabled === false) return res.status(400).send("Ehhez a helységhez jelenleg nem készíthető belépőkód");

  const rawCode = crypto.randomBytes(4).toString("hex").toUpperCase();
  const hint = rawCode.slice(-4);
  const enc = encryptCode(rawCode);

  const q = `
    INSERT INTO login_codes
      (shop_id, name, created_by, code_hash, code_hint, code_enc)
    VALUES
      ($1, $2, $3, crypt($4, gen_salt('bf')), $5, $6)
    RETURNING id
  `;
  const r = await pool.query(q, [shopId, name || null, req.session.actor || "ADMIN", rawCode, hint, enc]);

  await pool.query("INSERT INTO login_events (code_id, event_type, actor) VALUES ($1,'created',$2)", [
    r.rows[0].id,
    req.session.actor || "ADMIN"
  ]);

  res.send(`Kód: ${rawCode}\nÜzlet: ${shopId}\nNév: ${name || "-"}\n`);
}));

// --- admin: list codes (for resend) ---
app.get("/api/admin/codes", requireAdmin, asyncRoute(async (req, res) => {
  await ensureShops();
  const shopId = req.query.shopId ? String(req.query.shopId) : null;
  const status = req.query.status ? String(req.query.status) : "active"; // active | inactive | all

  const where = [];
  const params = [];
  let i = 1;

  if (shopId) {
    where.push(`shop_id = $${i++}`);
    params.push(shopId);
  }

  if (status === "active") {
    where.push("revoked_at IS NULL");
    where.push("(expires_at IS NULL OR expires_at > now())");
  } else if (status === "inactive") {
    where.push("revoked_at IS NOT NULL");
  }

  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const q = `
    SELECT id, shop_id, name, created_at, revoked_at, code_hint, code_enc
    FROM login_codes
    ${w}
    ORDER BY created_at DESC
    LIMIT 200
  `;

  const r = await pool.query(q, params);

  const rows = r.rows.map((x) => ({
    id: x.id,
    shopId: x.shop_id,
    name: x.name,
    createdAt: x.created_at,
    revokedAt: x.revoked_at,
    codeHint: x.code_hint,
    code: decryptCode(x.code_enc)
  }));

  res.json({ items: rows });
}));

// --- admin: activate / inactivate code (toggle revoked_at) ---
app.patch("/api/admin/codes/:id/status", requireAdmin, asyncRoute(async (req, res) => {
  const id = String(req.params.id || "");
  const body = req.body || {};
  const active = Boolean(body.active);

  if (!id) return res.status(400).json({ error: "id required" });

  if (active) {
    const r = await pool.query("UPDATE login_codes SET revoked_at = NULL, revoked_by = NULL WHERE id = $1", [id]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
    return res.json({ ok: true, active: true });
  }

  const r = await pool.query("UPDATE login_codes SET revoked_at = now(), revoked_by = $2 WHERE id = $1", [
    id,
    req.session.actor || "ADMIN"
  ]);
  if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });

  await pool.query("INSERT INTO login_events (code_id, event_type, actor) VALUES ($1,'revoked',$2)", [
    id,
    req.session.actor || "ADMIN"
  ]);

  return res.json({ ok: true, active: false });
}));

// --- admin: delete code permanently ---
app.delete("/api/admin/codes/:id", requireAdmin, asyncRoute(async (req, res) => {
  const id = String(req.params.id || "");
  if (!id) return res.status(400).send("id required");

  const r = await pool.query("DELETE FROM login_codes WHERE id = $1", [id]);
  if (r.rowCount === 0) return res.status(404).send("Not found");

  res.json({ ok: true });
}));

// --- public: branding (login logo) ---
app.get("/api/branding/logo", asyncRoute(async (req, res) => {
  try {
    await ensureSettings();
    const key = await getSetting("login_logo_key");
    if (!key) return res.json({ url: null });
    if (!R2_PUBLIC_BASE_URL) return res.json({ url: null });
    return res.json({ url: `${R2_PUBLIC_BASE_URL.replace(/\/+$/, "")}/${key}` });
  } catch {
    return res.json({ url: null });
  }
}));



// --- uploads: R2 direct upload (admin only) ---
// Expects multipart/form-data with:
// - file: the binary
// - folder (optional): e.g. products/123
// - name (optional): e.g. main.jpg
// --- uploads: R2 direct upload (admin only) ---
// Expects multipart/form-data with:
// - file: the binary
// - folder (optional): e.g. products/123
// - name (optional): e.g. main.jpg
app.post("/api/uploads/r2", requireAdminOrSecret, upload.single("file"), asyncRoute(async (req, res) => {
  try {
    if (!r2HttpEnabled) return res.status(400).json({ error: "R2 nincs beállítva" });

    // URL-based upload: allow providing a remote image URL instead of a multipart file.
    // Expects multipart/form-data field: url=https://...
    if (!req.file && req.body?.url) {
      const url = String(req.body.url);

      const resp = await fetch(url);
      if (!resp.ok) {
        return res.status(400).json({ error: "failed to fetch url", status: resp.status });
      }

      const contentLength = resp.headers.get("content-length");
      if (contentLength && Number(contentLength) > 10 * 1024 * 1024) {
        return res.status(413).json({ error: "file too large" });
      }

      const contentType = resp.headers.get("content-type") || "application/octet-stream";
      const ab = await resp.arrayBuffer();
      const buffer = Buffer.from(ab);

      // Derive a filename from the URL path (fallback to 'file.bin')
      let originalname = "file.bin";
      try {
        const u = new URL(url);
        const last = u.pathname.split("/").filter(Boolean).pop();
        if (last) originalname = last;
      } catch {}

      req.file = {
        buffer,
        mimetype: contentType,
        originalname,
      };
    }

    if (!req.file) return res.status(400).json({ error: "file required" });

    const folder = String(req.body?.folder || "uploads").replace(/^\/+/, "").replace(/\/+$/, "");
    const nameRaw = String(req.body?.name || req.file?.originalname || "file.bin");
    const safeName = nameRaw.replace(/[^a-zA-Z0-9._-]+/g, "_");
    const key = `${folder}/${crypto.randomUUID()}_${safeName}`;
    // Upload via Cloudflare REST API
    const encodedKey = encodeURIComponent(key).replace(/%2F/g, "/");
    const putUrl = "https://api.cloudflare.com/client/v4/accounts/" + R2_ACCOUNT_ID + "/r2/buckets/" + R2_BUCKET + "/objects/" + encodedKey;
    const r = await fetch(putUrl, {
      method: "PUT",
      headers: {
        Authorization: "Bearer " + R2_API_TOKEN,
        "Content-Type": req.file.mimetype || "application/octet-stream",
      },
      body: req.file.buffer,
    });

    if (!r.ok) {
      const msg = await r.text().catch(() => "");
      console.error("R2 upload failed:", r.status, msg);
      return res.status(500).json({ error: "Upload failed" });
    }

    const basePub = R2_PUBLIC_BASE_URL ? R2_PUBLIC_BASE_URL.replace(/\/+$/, "") : "";
    const url = basePub ? `${basePub}/${key}` : key;

    return res.json({ key, url });
  } catch (e) {
    console.error("R2 upload failed:", e);
    return res.status(500).json({ error: "Upload failed" });
  }
}));

// Bolti kepfeltoltes: kulon R2 vegpont, NEM az altalanos admin feltolto
// megnyitasa. A shop cookie sajat locationCode-ja es a valos keszlet miatt
// mas uzlet termekere (vagy tetszoleges R2 mappaba) nem lehet feltolteni.
const shopGalleryUpload = upload.single("file");
app.post("/api/uploads/r2/shop-gallery", requireAuthed, requireAifImagePermission(pool), (req, res, next) => {
  shopGalleryUpload(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "A kép legfeljebb 10 MB lehet.", code: "image_too_large" });
    return res.status(400).json({ error: "A kép feltöltése nem indítható.", code: error.code || "upload_invalid" });
  });
}, async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    if (!r2HttpEnabled || !r2PublicBase) {
      return res.status(503).json({ error: "A képtár (R2) nincs teljesen beállítva.", code: "r2_not_configured" });
    }
    const variantId = String(req.body?.variantId || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(variantId)) {
      return res.status(400).json({ error: "Hiányzó vagy hibás termékazonosító.", code: "invalid_variant" });
    }
    if (!req.file?.buffer?.length) {
      return res.status(400).json({ error: "Válassz legalább egy képet.", code: "missing_file" });
    }
    const mime = String(req.file.mimetype || "").toLowerCase();
    const buffer = req.file.buffer;
    const safeImage =
      (mime === "image/jpeg" && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
      (mime === "image/png" && buffer.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) ||
      (mime === "image/webp" && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") ||
      (mime === "image/gif" && ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))) ||
      (mime === "image/avif" && buffer.toString("ascii", 4, 8) === "ftyp" &&
        /avif|avis/.test(buffer.toString("ascii", 8, Math.min(64, buffer.length))));
    if (!safeImage) {
      return res.status(415).json({ error: "Csak valódi JPG, PNG, WebP, GIF vagy AVIF képfájl tölthető fel.", code: "invalid_image_type" });
    }
    if (req.session?.role !== "admin") {
      if (req.session?.role !== "shop" || !req.session.locationCode) return rejectForbidden(res);
      const right = await pool.query(`
        SELECT 1 FROM aif_stock s
        JOIN aif_locations l ON l.id=s.location_id
        JOIN aif_product_variants v ON v.id=s.variant_id
        JOIN aif_product_models m ON m.id=v.model_id
        WHERE v.id=$1::uuid AND l.code=$2
          AND COALESCE(s.qty,0)>0
          AND COALESCE(v.status,'active')='active'
          AND COALESCE(m.status,'active')='active'
        LIMIT 1`, [variantId, String(req.session.locationCode)]);
      if (!right.rowCount) {
        return res.status(403).json({ error: "Csak a saját üzletedben készletes termékhez tölthetsz fel képet.", code: "shop_gallery_forbidden" });
      }
    }
    // A folder-t nem a kliens hatarozza meg: csak az ellenorzott valtozat
    // azonositoja szerepelhet a nyilvanos termekkepes R2 kulcsban.
    const safeName = String(req.file.originalname || "image.jpg")
      .replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120) || "image.jpg";
    const key = `products/${variantId}/${crypto.randomUUID()}_${safeName}`;
    const encodedKey = encodeURIComponent(key).replace(/%2F/g, "/");
    const putUrl = `https://api.cloudflare.com/client/v4/accounts/${R2_ACCOUNT_ID}/r2/buckets/${R2_BUCKET}/objects/${encodedKey}`;
    const r = await fetch(putUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${R2_API_TOKEN}`, "Content-Type": mime },
      body: buffer,
      signal: AbortSignal.timeout(85_000),
    });
    if (!r.ok) {
      console.error("AIF shop gallery R2 upload failed", { status: r.status, variantId });
      return res.status(502).json({ error: "A képtár nem fogadta el a feltöltést. Próbáld újra.", code: "r2_upload_failed" });
    }
    return res.json({ ok: true, key, url: `${r2PublicBase}/${key}` });
  } catch (error) {
    console.error("AIF shop gallery upload failed", { code: error?.code, message: error?.message });
    return res.status(500).json({ error: "A kép feltöltése nem sikerült.", code: "shop_gallery_upload_failed" });
  }
});

// --- health ---
app.get("/api/health", asyncRoute(async (_req, res) => {
  try {
    const result = await pool.query("SELECT 1");
    return res.json({ ok: true, db: result.rowCount === 1 });
  } catch (error) {
    // A DB pillanatnyi kiesése nem lehet kezeletlen Promise-elutasítás.
    console.error("PostgreSQL: health ellenőrzés sikertelen", {
      message: String(error?.message || error),
      code: error?.code || null,
    });
    return res.status(503).json({ ok: false, db: false });
  }
}));


// --- Legacy transfer endpoints removed. New inventory movement logic lives in api/routes/aif.js. ---

// --- static frontend ---// --- static frontend ---

// --- Legacy warehouse/product endpoints removed. New AIF inventory API lives in api/routes/aif.js. ---

app.use(express.static(path.join(__dirname, "public")));app.use(express.static(path.join(__dirname, "public")));

app.get("*", (req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).send("Not found");
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use(apiErrorHandler);

initializeSessionStoreWithRetry(ensureSessionStore)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      securityAudit.start();
      if (!securityAudit.enabled) {
        const cleanup = setInterval(() => { void sessionPool.query(CLEAN_EXPIRED_AUTH_SQL).catch(() => console.warn("Session cleanup temporarily unavailable.")); }, 60000);
        cleanup.unref?.();
      }
    });
  })
  .catch((error) => {
    console.error("Session store initialization failed", error);
    process.exit(1);
  });
