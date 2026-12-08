import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';

// Only business-system events. Never persist passwords, cookies, tokens, bodies,
// arbitrary URLs, response content, keystrokes or personal device activity.
export const AUDIT_PAGES = Object.freeze(['home','vouchers','magazinciuc','magazintargu','magazinciucsale','magazintargusale','shopsale','shopadmin','adminmagazinciuc','adminmagazintargu','salescenter','adminclients','incoming','orders','shopifyorders','warehouse','reserved','stockmoves','inventory','openinginventoryadmin','openinginventoryshop','suppliers','receptions','barcodes','productmoves','vacations','users','cars','carexpenses','securityaudit','magazinciuc_search','magazinciuc_stock','magazinciuc_reserved','magazinciuc_transfers','magazinciuc_returns','magazinciuc_receipts','magazinciuc_summary','magazinciuc_vacations','magazinciuc_clients','magazinciuc_clientnew','magazinciuc_shopify','magazintargu_search','magazintargu_stock','magazintargu_reserved','magazintargu_transfers','magazintargu_returns','magazintargu_receipts','magazintargu_summary','magazintargu_vacations','magazintargu_clients','magazintargu_clientnew','magazintargu_shopify']);
const PAGES = new Set(AUDIT_PAGES);
// V3: user-facing audit only; generic HTTP telemetry is deliberately not stored.
export const AUDIT_EVENT_TYPES = Object.freeze(['login_success','admin_unlock','login_failed','parallel_login','same_browser_login','session_end','session_end_confirmed','page_open','product_search','product_search_empty','product_search_error','device_classified']);
const EVENT_TYPE_SQL = AUDIT_EVENT_TYPES.map(t=>"'"+t+"'").join(',');
export const SHOP_IDLE_MS = 10*60*1000;
export const validSessionSql = (alias='') => {
  const a=alias?alias+'.':'';
  return `${a}expires_at>now() AND (${a}session_data->>'role'<>'shop' OR COALESCE(${a}last_user_activity_at,${a}created_at)>now()-interval '10 minutes')`;
};
// A name records an administrator's identification, even if the category was left at its old default.
export function effectiveDeviceCategory(label,category){const c=category||'unknown';return c==='unknown'&&typeof label==='string'&&label.trim()?'other':c;}
const categorySql=(a='d')=>`CASE WHEN COALESCE(${a}.category,'unknown')='unknown' AND NULLIF(btrim(${a}.label),'') IS NOT NULL THEN 'other' ELSE COALESCE(${a}.category,'unknown') END`;
export const EXPIRE_IDLE_SQL = `WITH expired AS (
 DELETE FROM app_sessions WHERE session_data->>'role'='shop'
 AND COALESCE(last_user_activity_at,created_at)+interval '10 minutes'<=now()
 AND COALESCE(last_user_activity_at,created_at)+interval '10 minutes'<=expires_at
 RETURNING session_key,COALESCE(last_user_activity_at,created_at)+interval '10 minutes' AS idle_at
), ended AS (
 UPDATE aif_security_sessions s SET ended_at=e.idle_at,end_reason='idle_logout'
 FROM expired e WHERE s.auth_key=e.session_key AND s.ended_at IS NULL RETURNING s.*
) INSERT INTO aif_security_events(happened_at,event_type,session_id,device_id,role,actor,shop_id,credential_id,details)
 SELECT ended_at,'session_end',id,device_id,role,actor,shop_id,credential_id,jsonb_build_object('reason','idle_logout','source','server_inactivity') FROM ended`;
export const CLEAN_EXPIRED_AUTH_SQL = `DELETE FROM app_sessions WHERE expires_at<=now() OR (session_data->>'role'='shop' AND COALESCE(last_user_activity_at,created_at)<=now()-interval '10 minutes')`;

const DEVICE_COOKIE = 'aif_audit_device_v1';
const SEARCH_ROUTES = new Set(['/api/aif/inventory','/api/aif/warehouse-products','/api/aif/inventory/lookup','/api/aif/stock','/api/aif/shop-sales/catalog','/api/aif/shop-operations/stock','/api/aif/opening-inventory/scan','/api/aif/shop-returns/sales','/api/aif/shop-returns/exchange-sales']);
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const clean = (v, max=120) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max) : '';
const utcNow = () => new Date().toISOString();
const hmac = (secret,domain,v) => createHmac('sha256',secret).update(domain+'\0'+v).digest('hex');
export function deviceCookieToken(req) {
  const match=String(req.headers?.cookie || '').match(/(?:^|;\s*)aif_audit_device_v1=([a-f0-9]{64})(?:;|$)/i);
  return match?.[1]?.toLowerCase() || null;
}
export function deviceInfo(req, trustedHeader='') {
  const ua=String(req.headers?.['user-agent'] || '').slice(0,512);
  const browser=/Edg(?:A|iOS)?\//i.test(ua)?'Edge':/OPR\//i.test(ua)?'Opera':/Firefox|FxiOS/i.test(ua)?'Firefox':/Chrome|CriOS/i.test(ua)?'Chrome':/Safari/i.test(ua)?'Safari':'Ismeretlen';
  const os=/iPhone|iPad|iPod/i.test(ua)?'iOS/iPadOS':/Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'Ismeretlen';
  const deviceType=/iPad|Tablet/i.test(ua)||(/Android/i.test(ua)&&!/Mobile/i.test(ua))?'tablet':/Mobile|iPhone|iPod|Android/i.test(ua)?'mobile':ua?'desktop':'unknown';
  // Forwarded headers are not trustworthy without explicitly verified ingress.
  const forwarded=trustedHeader ? req.headers?.[trustedHeader] : null;
  const peer=String(req.socket?.remoteAddress || '').replace(/^::ffff:/,'');
  const ip=typeof forwarded==='string' && isIP(forwarded.trim()) ? forwarded.trim() : isIP(peer)?peer:null;
  const ipSource=typeof forwarded==='string' && isIP(forwarded.trim()) ? 'trusted:'+trustedHeader : ip?'socket_peer':'unknown';
  return {browser,os,deviceType,ip,ipSource};
}
export function safeProductSearch(req,path,adminPassword='') {
  if (!SEARCH_ROUTES.has(path)) return null;
  const q=req.query || {}, body=req.body || {};
  const candidates=path.endsWith('/opening-inventory/scan')?[body.code]:path.endsWith('/inventory/lookup')?[q.code,q.barcode,q.value,q.q]:[q.search,q.q,q.snCod,q.sn_cod,q.sn,q.sncod];
  let value=candidates.find(v=>typeof v==='string'&&v.trim());
  if (!value) return null;
  value=clean(value,160);
  // Return lookups can include customer names/receipt identifiers. Only keep
  // product-like numeric scans on these mixed-purpose routes.
  if(path.includes('/shop-returns/') && !/^\d{12,14}$/.test(value)) return '[keresés, részletek nélkül]';
  if (adminPassword && value.includes(adminPassword)) return '[kitakarva]';
  const gtin8=/^\d{8}$/.test(value)&&([...value].reverse().reduce((sum,d,i)=>sum+Number(d)*(i%2?3:1),0)%10===0);
  if ((!gtin8 && /\b[a-f0-9]{8}\b/i.test(value)) || /(?:pass(?:word)?|jelsz[oó]|token|secret|pin|otp)\s*[:=]/i.test(value) || /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(value) || /(?:^|\s)\+?\d[\d ()-]{8,14}(?:$|\s)/.test(value) && !/^\d{12,14}$/.test(value)) return '[kitakarva]';
  if (/^s_[a-f0-9]+$/i.test(value) || /[a-f0-9]{32,}/i.test(value) || /https?:\/\//i.test(value)) return '[kitakarva]';
  return value;
}
export function resultCount(payload) {
  if (!payload || typeof payload!=='object') return null;
  if (payload.ok===false) return null;
  for(const key of ['items','matches','sales','results','rows']) if(Array.isArray(payload[key])) {
    const total=Number(payload.total);return payload.total!=null&&Number.isSafeInteger(total)&&total>=payload[key].length?total:payload[key].length;
  }
  return null;
}
// Express route templates are application code, not user-supplied paths. Never
// fall back to a raw URL (may contain a secret or personal information).
export function routeTemplate(req) {
  const route=typeof req.route?.path==='string'?req.route.path:Array.isArray(req.route?.path)?req.route.path.find(x=>typeof x==='string'):null;
  if (!route || route==='*') return '/api/[ismeretlen végpont]';
  const base=String(req.baseUrl||'');
  const validBase=/^(?:\/[a-z][a-z0-9_-]{0,40}){0,6}$/i.test(base) && !/\b[a-f0-9]{8}\b/i.test(base);
  if (!validBase || !/^\/[A-Za-z0-9_/:.\-]*$/.test(route)) return '/api/[egyéb végpont]';
  return (base+route).slice(0,220);
}
export const AUDIT_SCHEMA = `
CREATE TABLE IF NOT EXISTS aif_security_devices (
 id uuid PRIMARY KEY, device_key text NOT NULL UNIQUE,
 label text NULL, category text NOT NULL DEFAULT 'unknown' CHECK(category IN ('unknown','shop','warehouse','owner','other')),
 location_label text NULL, browser text NOT NULL, os text NOT NULL, device_type text NOT NULL,
 first_seen_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(),
 last_ip inet NULL, last_ip_source text NOT NULL, reviewed_at timestamptz NULL
);
-- Preserve the existing registration and name; a labelled device is known.
UPDATE aif_security_devices SET category='other' WHERE category='unknown' AND NULLIF(btrim(label),'') IS NOT NULL;
CREATE TABLE IF NOT EXISTS aif_security_sessions (
 id uuid PRIMARY KEY, auth_key text NOT NULL UNIQUE, device_id uuid REFERENCES aif_security_devices(id) ON DELETE SET NULL,
 credential_id text NOT NULL, role text NOT NULL CHECK(role IN ('admin','shop')), actor text NOT NULL, shop_id text NULL,
 started_at timestamptz NOT NULL, observed_at timestamptz NOT NULL DEFAULT now(), origin text NOT NULL CHECK(origin IN ('login','existing')),
 last_seen_at timestamptz NOT NULL DEFAULT now(), last_activity_at timestamptz NULL, ended_at timestamptz NULL, end_reason text NULL,
 ip inet NULL, ip_source text NOT NULL, browser text NOT NULL, os text NOT NULL, device_type text NOT NULL
);
ALTER TABLE aif_security_sessions ADD COLUMN IF NOT EXISTS last_pulse_bucket bigint NULL;
ALTER TABLE aif_security_sessions ADD COLUMN IF NOT EXISTS last_pulse_visible_seconds integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS aif_security_page_totals (
 session_id uuid NOT NULL REFERENCES aif_security_sessions(id) ON DELETE CASCADE,
 page text NOT NULL, activity_day date NOT NULL,
 active_seconds bigint NOT NULL DEFAULT 0 CHECK(active_seconds>=0),
 visible_seconds bigint NOT NULL DEFAULT 0 CHECK(visible_seconds>=active_seconds),
 PRIMARY KEY(session_id,page,activity_day)
);
CREATE INDEX IF NOT EXISTS aif_security_page_totals_day_idx ON aif_security_page_totals(activity_day);
CREATE INDEX IF NOT EXISTS aif_security_sessions_actor_idx ON aif_security_sessions(actor,started_at DESC);
CREATE INDEX IF NOT EXISTS aif_security_sessions_device_idx ON aif_security_sessions(device_id,started_at DESC);
CREATE INDEX IF NOT EXISTS aif_security_sessions_credential_idx ON aif_security_sessions(credential_id) WHERE ended_at IS NULL;
CREATE TABLE IF NOT EXISTS aif_security_events (
 id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
 happened_at timestamptz NOT NULL DEFAULT now(), event_type text NOT NULL,
 session_id uuid REFERENCES aif_security_sessions(id) ON DELETE SET NULL,
 device_id uuid REFERENCES aif_security_devices(id) ON DELETE SET NULL,
 role text NULL, actor text NULL, shop_id text NULL, credential_id text NULL,
 ip inet NULL, ip_source text NULL, endpoint text NULL, method text NULL, status integer NULL,
 page text NULL, search_term text NULL, result_count integer NULL, duration_ms integer NULL,
 active_seconds integer NULL CHECK(active_seconds BETWEEN 0 AND 30), visible_seconds integer NULL CHECK(visible_seconds BETWEEN 0 AND 30), details jsonb NOT NULL DEFAULT '{}'::jsonb,
 dedup_key text UNIQUE
);
ALTER TABLE aif_security_events ADD COLUMN IF NOT EXISTS visible_seconds integer NULL CHECK(visible_seconds BETWEEN 0 AND 30);
CREATE INDEX IF NOT EXISTS aif_security_events_at_idx ON aif_security_events(happened_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS aif_security_events_session_idx ON aif_security_events(session_id,happened_at DESC);
CREATE INDEX IF NOT EXISTS aif_security_events_actor_idx ON aif_security_events(actor,happened_at DESC);
CREATE INDEX IF NOT EXISTS aif_security_events_type_idx ON aif_security_events(event_type,happened_at DESC);
CREATE INDEX IF NOT EXISTS aif_security_events_device_idx ON aif_security_events(device_id,happened_at DESC);
`;
const EVENT_INSERT=`INSERT INTO aif_security_events
 (happened_at,event_type,session_id,device_id,role,actor,shop_id,credential_id,ip,ip_source,endpoint,method,status,page,search_term,result_count,duration_ms,active_seconds,visible_seconds,details,dedup_key)
 SELECT e.happened_at,e.event_type,s.id,COALESCE(e.device_id,d.id,s.device_id),COALESCE(e.role,s.role),COALESCE(e.actor,s.actor),COALESCE(e.shop_id,s.shop_id),COALESCE(e.credential_id,s.credential_id),e.ip,e.ip_source,e.endpoint,e.method,e.status,e.page,e.search_term,e.result_count,e.duration_ms,e.active_seconds,e.visible_seconds,COALESCE(e.details,'{}'::jsonb),e.dedup_key
 FROM jsonb_to_recordset($1::jsonb) AS e(happened_at timestamptz,event_type text,auth_key text,device_id uuid,device_key text,role text,actor text,shop_id text,credential_id text,ip inet,ip_source text,endpoint text,method text,status integer,page text,search_term text,result_count integer,duration_ms integer,active_seconds integer,visible_seconds integer,details jsonb,dedup_key text)
 LEFT JOIN aif_security_sessions s ON s.auth_key=e.auth_key
 LEFT JOIN aif_security_devices d ON d.device_key=e.device_key
 ON CONFLICT(dedup_key) DO NOTHING`;
const identity = s => ({role:s?.role==='admin'?'admin':'shop', actor:clean(s?.actor,160)||'Ismeretlen',shop_id:s?.role==='shop'?clean(s.shopId,64)||null:null,credential_id:s?.role==='admin'?'admin:shared':s?.codeId?'shop:'+clean(String(s.codeId),128):'shop:legacy:'+clean(s?.shopId,64)+':'+clean(s?.actor,160)});
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
function dateValue(v){if(typeof v!=='string'||!datePattern.test(v))return null;const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?v:null;}
export function buildEventFilter(q={}) {
  const params=[], where=[`e.happened_at >= now()-interval '30 days'`,`e.event_type IN (${EVENT_TYPE_SQL})`];
  const add=(sql,v)=>{params.push(v);where.push(sql.replaceAll('?',`$${params.length}`));};
  const from=dateValue(q.from),to=dateValue(q.to);
  if(from)add("e.happened_at >= (?::date::timestamp AT TIME ZONE 'Europe/Bucharest')",from);
  if(to)add("e.happened_at < ((?::date+1)::timestamp AT TIME ZONE 'Europe/Bucharest')",to);
  if(['admin','shop'].includes(q.role))add('e.role=?',q.role);
  if(clean(q.type,64))add('e.event_type=?',clean(q.type,64));
  if(clean(q.actor,160))add('e.actor=?',clean(q.actor,160));
  if(UUID.test(String(q.sessionId||'')))add('e.session_id=?::uuid',q.sessionId);
  if(UUID.test(String(q.deviceId||'')))add('COALESCE(e.device_id,s.device_id)=?::uuid',q.deviceId);
  if(q.outside==='1' && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(q.workStart||'')) && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(q.workEnd||'')) && q.workStart<q.workEnd){params.push(q.workStart,q.workEnd);where.push(`((e.happened_at AT TIME ZONE 'Europe/Bucharest')::time<$${params.length-1}::time OR (e.happened_at AT TIME ZONE 'Europe/Bucharest')::time>=$${params.length}::time)`);}
  if(q.sunday==='1')where.push("EXTRACT(ISODOW FROM e.happened_at AT TIME ZONE 'Europe/Bucharest')=7");
  if(q.unknown==='1')where.push(`(${categorySql()})='unknown'`);
  if(clean(q.q,120))add("concat_ws(' ',e.actor,e.endpoint,e.page,e.search_term,d.label,e.shop_id) ILIKE ?",'%'+clean(q.q,120)+'%');
  const limit=Math.min(100,Math.max(1,Math.trunc(Number(q.limit)||50)));
  const offset=Math.min(100000,Math.max(0,Math.trunc(Number(q.offset)||0)));
  return {where:where.join(' AND '),params,limit,offset};
}
export function createAifSecurityAudit({pool,secret,adminPassword='',enabled=false,secureCookie=()=>true,sessionKey,scopeMatches,getSid,allowedOrigin,trustProxyHeader=''}) {
  const trustedHeader=['cf-connecting-ip','x-real-ip'].includes(trustProxyHeader)?trustProxyHeader:'';
  const stats={ready:false,failedWrites:0,droppedEvents:0,lastWriteAt:null,lastErrorAt:null};
  let schemaPromise=null, queue=[], busy=false, timer=null, sweepTimer=null, sweeping=false;
  const recent=new Map(), pendingOpen=new Map(), viewLimits=new Map(), recentSearches=new Map();
  const observedDeviceKey=req=>{const token=deviceCookieToken(req);return token?hmac(secret,'aif-audit-device:v1',token):null;};
  async function waitBounded(task,ms=1000){let timeout;try{return await Promise.race([task,new Promise(resolve=>{timeout=setTimeout(resolve,ms);timeout.unref?.();})]);}finally{clearTimeout(timeout);}}
  function error(){stats.failedWrites++;stats.lastErrorAt=utcNow();console.warn('AIF security audit: write/read failed; no credentials or request contents logged.');}
  async function ensure(){if(!enabled)return false;if(!schemaPromise)schemaPromise=pool.query(AUDIT_SCHEMA).then(()=>{stats.ready=true;return true;}).catch(e=>{schemaPromise=null;stats.ready=false;throw e;});return schemaPromise;}
  function enqueue(e){if(!enabled||!AUDIT_EVENT_TYPES.includes(e.event_type))return;if(queue.length>=2000){stats.droppedEvents++;return;}queue.push({happened_at:utcNow(),dedup_key:randomUUID(),...e});if(!timer&&!busy){timer=setTimeout(()=>{timer=null;void flush();},200);timer.unref?.();}}
  async function flush(){if(busy||!queue.length||!enabled)return;busy=true;const batch=[];queue=queue.filter(e=>{if(batch.length<100&&!pendingOpen.has(e.auth_key)){batch.push(e);return false;}return true;});try{if(batch.length){await ensure();await pool.query(EVENT_INSERT,[JSON.stringify(batch)]);stats.lastWriteAt=utcNow();}}catch{error();if(queue.length+batch.length<=2000){queue.unshift(...batch);}else stats.droppedEvents+=batch.length;}finally{busy=false;if(queue.length&&!timer){timer=setTimeout(()=>{timer=null;void flush();},!batch.length?500:stats.lastErrorAt&&Date.now()-Date.parse(stats.lastErrorAt)<5000?3000:100);timer.unref?.();}}}
  async function direct(client,event){if(!AUDIT_EVENT_TYPES.includes(event.event_type))return;await client.query(EVENT_INSERT,[JSON.stringify([{happened_at:utcNow(),dedup_key:randomUUID(),...event}])]);}
  const metadata=req=>{const m=deviceInfo(req,trustedHeader);return {ip:m.ip,ip_source:m.ipSource,browser:m.browser,os:m.os,device_type:m.deviceType};};
  function prepareDevice(req,res){
    let token=deviceCookieToken(req) || req.auditDeviceToken;
    if(!token){token=randomBytes(32).toString('hex');req.auditDeviceToken=token;
      res.append('Set-Cookie',`${DEVICE_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secureCookie()?'; Secure':''}`);}
    return token;
  }
  async function registerDevice(client,token,m){
    const k=hmac(secret,'aif-audit-device:v1',token);
    const r=await client.query(`INSERT INTO aif_security_devices(id,device_key,browser,os,device_type,last_ip,last_ip_source)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(device_key) DO UPDATE SET last_seen_at=now(),browser=EXCLUDED.browser,os=EXCLUDED.os,device_type=EXCLUDED.device_type,last_ip=EXCLUDED.last_ip,last_ip_source=EXCLUDED.last_ip_source RETURNING id,category,label`,[randomUUID(),k,m.browser,m.os,m.device_type,m.ip,m.ip_source]);
    return r.rows[0];
  }
  async function persistOpen({key,who,m,token,origin,loginAt}){
    let client;try{await ensure();client=await pool.connect();await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['aif-audit:'+who.credential_id]);
      const existing=await client.query('SELECT id FROM aif_security_sessions WHERE auth_key=$1',[key]);
      if(existing.rowCount){await client.query('COMMIT');remember(key);return true;}
      // A new login was already committed by the original auth handler. Even
      // if the session has since ended, that successful login really happened.
      let startedAt=loginAt,lastActivity=loginAt;
      if(origin==='existing'){
        const auth=await client.query(`SELECT created_at,last_user_activity_at FROM app_sessions WHERE session_key=$1 AND ${validSessionSql()}`,[key]);
        if(!auth.rowCount){await client.query('ROLLBACK');return false;}
        startedAt=auth.rows[0].created_at;lastActivity=auth.rows[0].last_user_activity_at;
      }
      const device=await registerDevice(client,token,m);const id=randomUUID();
      await client.query(`INSERT INTO aif_security_sessions(id,auth_key,device_id,credential_id,role,actor,shop_id,started_at,origin,last_activity_at,ip,ip_source,browser,os,device_type)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,[id,key,device.id,who.credential_id,who.role,who.actor,who.shop_id,startedAt,origin,lastActivity,m.ip,m.ip_source,m.browser,m.os,m.device_type]);
      const event={auth_key:key,device_id:device.id,...who,ip:m.ip,ip_source:m.ip_source};
      if(origin==='login')await direct(client,{...event,happened_at:loginAt,event_type:'login_success',details:{deviceCategory:effectiveDeviceCategory(device.label,device.category),origin}});
      if(origin==='login'){
        const parallel=await client.query(`SELECT s.id,s.device_id,COALESCE(d.label,'Ismeretlen eszköz') AS label,
          (GREATEST(s.last_activity_at,a.last_user_activity_at)>now()-interval '2 minutes') AS recently_active
          FROM aif_security_sessions s JOIN app_sessions a ON a.session_key=s.auth_key
          LEFT JOIN aif_security_devices d ON d.id=s.device_id
          WHERE s.credential_id=$1 AND s.auth_key<>$2 AND s.ended_at IS NULL AND ${validSessionSql('a')}
            AND s.device_id IS DISTINCT FROM $3::uuid ORDER BY s.started_at DESC LIMIT 20`,[who.credential_id,key,device.id]);
        if(parallel.rowCount)await direct(client,{...event,event_type:'parallel_login',details:{otherSessions:parallel.rows.map(x=>({sessionId:x.id,label:x.label,recentlyActive:x.recently_active})),meaning:'other_valid_sessions_not_proof_of_person'}});
        const sameBrowser=await client.query(`SELECT s.id,s.role FROM aif_security_sessions s JOIN app_sessions a ON a.session_key=s.auth_key WHERE s.device_id=$1 AND s.auth_key<>$2 AND s.ended_at IS NULL AND ${validSessionSql('a')} ORDER BY s.started_at DESC LIMIT 20`,[device.id,key]);
        if(sameBrowser.rowCount)await direct(client,{...event,event_type:'same_browser_login',details:{otherSessions:sameBrowser.rows.map(x=>({sessionId:x.id,role:x.role})),meaning:'same_browser_new_login_not_proof_of_parallel_use'}});
      }
      await client.query('COMMIT');stats.lastWriteAt=utcNow();remember(key);return true;
    }catch{if(client)await client.query('ROLLBACK').catch(()=>{});error();return false;}finally{client?.release();}
  }
  async function open(req,res,sid,session,origin='login',waitForWrite=false){
    if(!enabled||!sid||!session?.role)return false;
    const key=sessionKey(sid);if(origin==='existing'&&recent.get(key)>Date.now()-300000)return true;
    const current=pendingOpen.get(key);if(current)return waitForWrite?current:waitBounded(current);
    if(pendingOpen.size>=64){stats.droppedEvents++;return false;}
    const token=prepareDevice(req,res),who=identity(session),m=metadata(req),loginAt=req.auditLoginAt||utcNow();
    const task=persistOpen({key,who,m,token,origin,loginAt}).finally(()=>pendingOpen.delete(key));
    pendingOpen.set(key,task);
    // Limit audit latency on the existing login/restore path. A separate pool
    // persists the work even if the caller's short wait has already elapsed.
    return waitForWrite?task:waitBounded(task);
  }
  function remember(key){recent.set(key,Date.now());if(recent.size>2000)for(const [k,v] of recent)if(v<Date.now()-300000||recent.size>2000)recent.delete(k);}
  async function persistEnd(key,reason,at){
    try{const pending=pendingOpen.get(key);if(pending)await pending;await ensure();await pool.query(`WITH target AS (SELECT id,end_reason AS previous_reason FROM aif_security_sessions WHERE auth_key=$1 AND (ended_at IS NULL OR end_reason='session_missing') FOR UPDATE), ended AS (UPDATE aif_security_sessions s SET ended_at=$3::timestamptz,end_reason=$2 FROM target t WHERE s.id=t.id RETURNING s.*,t.previous_reason)
    INSERT INTO aif_security_events(happened_at,event_type,session_id,device_id,role,actor,shop_id,credential_id,details)
    SELECT ended_at,CASE WHEN previous_reason='session_missing' THEN 'session_end_confirmed' ELSE 'session_end' END,id,device_id,role,actor,shop_id,credential_id,jsonb_build_object('reason',$2::text) FROM ended`,[key,reason,at]);recent.delete(key);stats.lastWriteAt=utcNow();}catch{error();}
  }
  async function end(key,reason,at=utcNow()){if(!enabled||!key)return;return waitBounded(persistEnd(key,reason,at));}
  async function sweep(){if(!enabled||sweeping)return;sweeping=true;try{await ensure();
    await pool.query(EXPIRE_IDLE_SQL);
    await pool.query(`WITH ended AS (UPDATE aif_security_sessions s SET ended_at=COALESCE((SELECT a.expires_at FROM app_sessions a WHERE a.session_key=s.auth_key AND a.expires_at<=now()),now()),
       end_reason=CASE WHEN EXISTS(SELECT 1 FROM app_sessions a WHERE a.session_key=s.auth_key AND a.expires_at<=now()) THEN 'ttl_expired' ELSE 'session_missing' END
       WHERE s.ended_at IS NULL AND NOT EXISTS(SELECT 1 FROM app_sessions a WHERE a.session_key=s.auth_key AND a.expires_at>now()) RETURNING s.*)
       INSERT INTO aif_security_events(happened_at,event_type,session_id,device_id,role,actor,shop_id,credential_id,details)
       SELECT ended_at,'session_end',id,device_id,role,actor,shop_id,credential_id,jsonb_build_object('reason',end_reason,'observed',true) FROM ended`);
    await pool.query(`DELETE FROM app_sessions WHERE expires_at<=now()`);
    await pool.query(`DELETE FROM aif_security_events WHERE happened_at<now()-interval '30 days'`);
    await pool.query(`DELETE FROM aif_security_page_totals WHERE activity_day <= ((now()-interval '30 days') AT TIME ZONE 'Europe/Bucharest')::date`);
    await pool.query(`DELETE FROM aif_security_sessions WHERE ended_at<now()-interval '30 days'`);
    await pool.query(`DELETE FROM aif_security_devices d WHERE (${categorySql()})='unknown' AND d.last_seen_at<now()-interval '30 days' AND NOT EXISTS(SELECT 1 FROM aif_security_sessions s WHERE s.device_id=d.id)`);
    await pool.query(`UPDATE aif_security_devices SET last_ip=NULL,last_ip_source='unknown' WHERE last_seen_at<now()-interval '30 days' AND last_ip IS NOT NULL`);
  }catch{error();}finally{sweeping=false;}}
  function start(){if(!enabled)return;void sweep();sweepTimer=setInterval(()=>void sweep(),60000);sweepTimer.unref?.();}
  function stop(){if(timer)clearTimeout(timer);if(sweepTimer)clearInterval(sweepTimer);timer=null;sweepTimer=null;}
  async function reauthenticated(req,sid,session){
    if(!enabled)return;const m=metadata(req);
    enqueue({event_type:"admin_unlock",auth_key:sessionKey(sid),...identity(session),device_key:observedDeviceKey(req),ip:m.ip,ip_source:m.ip_source,details:{source:"verified_employee_card"}});
  }
  function middleware(req,res,next){
    if(!enabled)return next();
    const path=String(req.originalUrl||req.url||'').split('?')[0];
    const login=path==='/api/auth/login'&&req.method==='POST';
    if(!login&&!SEARCH_ROUTES.has(path))return next();
    // Never log polling, application bootstrap, audit reads, generic API errors,
    // customer queries, or arbitrary request/response data as user actions.
    let count=null,applicationError=false;
    if(!login){if(safeProductSearch(req,path,adminPassword))res.setHeader("Cache-Control","no-store");const originalJson=res.json;res.json=function(payload){try{count=resultCount(payload);if(path==='/api/aif/opening-inventory/scan'&&payload?.ok===true&&payload?.line)count=1;applicationError=payload?.ok===false;}catch{}return originalJson.call(this,payload);};}
    res.once('finish',()=>{try{
      const status=res.statusCode,m=metadata(req);
      if(login){
        if(status>=400){const kind=req.body?.kind==='admin'?'admin':req.body?.kind==='shop'?'shop':null;
          enqueue({event_type:'login_failed',role:kind,shop_id:kind==='shop'?clean(req.auditAttemptShop,64)||null:null,device_key:observedDeviceKey(req),ip:m.ip,ip_source:m.ip_source,details:{browser:m.browser,os:m.os,deviceType:m.device_type,reason:status===401?'invalid_or_disabled':status===409?'ambiguous':status>=500?'server_error':'invalid_request'}});
        }return;
      }
      if(!req.session?.role||req.auditAuthType==='admin_secret'||status===304)return;
      const search=safeProductSearch(req,path,adminPassword);
      if(!search||search==='[keresés, részletek nélkül]')return;
      const failed=status>=400||applicationError;
      if(!failed&&count===null)return;
      // A repeated refresh of exactly the same lookup/result is not a new
      // meaningful event. Different search terms/results are retained.
      const signature=hmac(secret,'aif-audit-search:v3',JSON.stringify([req.auditSessionKey||'',path,search,search==='[kitakarva]'?hmac(secret,'aif-audit-masked-search:v4',JSON.stringify([req.query?.search,req.query?.q,req.query?.snCod,req.query?.sn_cod,req.query?.code,req.query?.barcode,req.query?.value,req.body?.code])):null,failed,count]));
      const now=Date.now();
      if((recentSearches.get(signature)||0)>now-120000)return;
      recentSearches.set(signature,now);
      if(recentSearches.size>2000)for(const [k,v] of recentSearches)if(v<=now-120000||recentSearches.size>2000)recentSearches.delete(k);
      // A lookup is not evidence that a different UI page was opened.
      enqueue({event_type:failed?'product_search_error':count===0?'product_search_empty':'product_search',auth_key:req.auditSessionKey||null,device_key:observedDeviceKey(req),...identity(req.session),ip:m.ip,ip_source:m.ip_source,search_term:search,result_count:failed?null:count,details:{source:'product_lookup'}});
    }catch{error();}});next();
  }
  async function view(req,res){if(!enabled)return res.status(200).json({ok:true,enabled:false});const sid=getSid(req);if(!sid||!scopeMatches(req,sid))return res.status(401).json({error:'Érvénytelen munkamenet.'});if(!allowedOrigin(req))return res.status(403).json({error:'Tiltott eredet.'});
    const rateKey=sessionKey(sid),minute=Math.floor(Date.now()/60000);const prior=viewLimits.get(rateKey);if(prior?.minute===minute&&prior.count>=90)return res.status(429).json({error:'Túl sok aktivitásjelzés.'});viewLimits.set(rateKey,{minute,count:prior?.minute===minute?prior.count+1:1});if(viewLimits.size>3000)for(const [k,v] of viewLimits)if(v.minute<minute||viewLimits.size>3000)viewLimits.delete(k);
    const page=typeof req.body?.page==='string'&&PAGES.has(req.body.page)?req.body.page:null;const kind=req.body?.kind;
    if(!page||!['open','pulse','search'].includes(kind))return res.status(400).json({error:'Érvénytelen aktivitás.'});
    try{await ensure();const key=sessionKey(sid);const r=await pool.query(`SELECT session_data FROM app_sessions WHERE session_key=$1 AND ${validSessionSql()}`,[key]);if(!r.rowCount)return res.status(401).json({error:'Lejárt munkamenet.'});const s=r.rows[0].session_data;
      if(s.role!=='admin'&&s.role!=='shop')return res.status(403).json({error:'Tiltott munkamenet.'});
      if(s.role==='shop'){const allowed=['vouchers','openinginventoryshop',...(s.shopId==='csikszereda'?['magazinciuc','magazinciucsale']:s.shopId==='kezdivasarhely'?['magazintargu','magazintargusale']:['shopsale','shopadmin'])];const ownPrefix=s.shopId==='csikszereda'?'magazinciuc_':s.shopId==='kezdivasarhely'?'magazintargu_':null;if(!allowed.includes(page)&&!(ownPrefix&&page.startsWith(ownPrefix)))return res.status(403).json({error:'Tiltott modul.'});}
      if(kind==='search'&&(s.role!=='admin'||page!=='warehouse'))return res.status(403).json({error:'Tiltott keresésjelzés.'});
      if(!await open(req,res,sid,s,'existing',true))return res.status(503).json({error:'A munkamenet naplózása nem sikerült.'});const m=metadata(req);const number=v=>typeof v==='number'&&Number.isFinite(v)?Math.floor(v):0;const visible=kind==='pulse'?Math.max(0,Math.min(30,number(req.body?.visibleSeconds))):null;const seconds=kind==='pulse'?Math.max(0,Math.min(visible,number(req.body?.seconds))):null;
      const interval=Math.floor(Date.now()/30000);
      // Only a page opening is a user-facing event. Pulse increments compact
      // daily totals; it is not an event and never refreshes authentication.
      if(kind==='search'){
        const raw=req.body?.search, count=req.body?.resultCount;
        if(typeof raw!=='string'||raw.length>160||!raw.trim()||!Number.isSafeInteger(count)||count<=0||count>100000)return res.status(400).json({error:'Érvénytelen keresésjelzés.'});
        const search=safeProductSearch({query:{search:raw}},'/api/aif/inventory',adminPassword);
        const signature=hmac(secret,'aif-audit-warehouse-visible:v4.1',JSON.stringify([key,raw.trim(),count]));
        const now=Date.now();if((recentSearches.get(signature)||0)>now-120000)return res.json({ok:true,enabled:true});
        recentSearches.set(signature,now);if(recentSearches.size>2000)for(const [k,v] of recentSearches)if(v<=now-120000||recentSearches.size>2000)recentSearches.delete(k);
        enqueue({event_type:'product_search',auth_key:key,device_key:observedDeviceKey(req),...identity(s),ip:m.ip,ip_source:m.ip_source,page,search_term:search,result_count:count,details:{source:'warehouse_browser_result'}});
      }else if(kind==='open'){
        const visit=clean(req.body?.visitId,64);
        const dedup=UUID.test(visit)?hmac(secret,'aif-audit-visit:v3',key+':'+visit):null;
        await pool.query(`WITH touched AS (UPDATE aif_security_sessions SET last_seen_at=now() WHERE auth_key=$1 AND ended_at IS NULL AND EXISTS(SELECT 1 FROM app_sessions a WHERE a.session_key=$1 AND ${validSessionSql('a')}) RETURNING *), device_touch AS (UPDATE aif_security_devices d SET last_seen_at=now(),last_ip=$2::inet,last_ip_source=$3 FROM touched t WHERE d.id=t.device_id AND d.device_key=$6 RETURNING d.id)
          INSERT INTO aif_security_events(event_type,session_id,device_id,role,actor,shop_id,credential_id,ip,ip_source,page,details,dedup_key)
          SELECT 'page_open',id,device_id,role,actor,shop_id,credential_id,$2::inet,$3,$4,jsonb_build_object('source','visible_page'),$5 FROM touched WHERE true ON CONFLICT(dedup_key) DO NOTHING`,[key,m.ip,m.ip_source,page,dedup,observedDeviceKey(req)]);
      }else if(visible>0){
        await pool.query(`WITH locked AS (SELECT id,CASE WHEN last_pulse_bucket=$6 THEN last_pulse_visible_seconds ELSE 0 END AS used FROM aif_security_sessions WHERE auth_key=$1 AND ended_at IS NULL AND (last_pulse_bucket IS NULL OR last_pulse_bucket<=$6) AND EXISTS(SELECT 1 FROM app_sessions a WHERE a.session_key=$1 AND ${validSessionSql('a')}) FOR UPDATE), budget AS (SELECT id,used,LEAST($7::int,GREATEST(0,30-used)) AS accepted FROM locked), touched AS (UPDATE aif_security_sessions s SET last_seen_at=now(),last_activity_at=CASE WHEN LEAST($3::int,b.accepted)>0 THEN now() ELSE s.last_activity_at END,last_pulse_bucket=$6,last_pulse_visible_seconds=b.used+b.accepted FROM budget b WHERE s.id=b.id AND b.accepted>0 AND s.ended_at IS NULL RETURNING s.*,b.accepted), device_touch AS (UPDATE aif_security_devices d SET last_seen_at=now(),last_ip=$4::inet,last_ip_source=$5 FROM touched t WHERE d.id=t.device_id AND d.device_key=$8 RETURNING d.id)
          INSERT INTO aif_security_page_totals(session_id,page,activity_day,active_seconds,visible_seconds)
          SELECT id,$2,(now() AT TIME ZONE 'Europe/Bucharest')::date,LEAST($3::int,accepted),accepted FROM touched WHERE true
          ON CONFLICT(session_id,page,activity_day) DO UPDATE SET active_seconds=aif_security_page_totals.active_seconds+EXCLUDED.active_seconds,visible_seconds=aif_security_page_totals.visible_seconds+EXCLUDED.visible_seconds`,[key,page,seconds,m.ip,m.ip_source,interval,visible,observedDeviceKey(req)]);
      }
      return res.json({ok:true,enabled:true});
    }catch{error();return res.status(503).json({error:'A biztonsági napló átmenetileg nem elérhető.'});}}
  async function adminGuard(req,res,next){if(!enabled)return res.status(503).json({error:'A biztonsági napló még nincs engedélyezve.',code:'audit_disabled'});if(!allowedOrigin(req))return res.status(403).json({error:'Tiltott eredet.'});const sid=getSid(req);if(!sid)return res.status(401).json({error:'Belépés szükséges.'});
    try{const key=sessionKey(sid);const r=await pool.query(`SELECT session_data FROM app_sessions WHERE session_key=$1 AND ${validSessionSql()}`,[key]);if(!r.rowCount)return res.status(401).json({error:'A munkamenet lejárt.'});req.session=r.rows[0].session_data;req.auditSessionKey=key;if(req.session.role!=='admin')return res.status(403).json({error:'Adminisztrátori munkamenet szükséges.'});if(!scopeMatches(req,sid))return res.status(409).json({error:'A munkamenet megváltozott. Frissítsd az oldalt.'});await ensure();return next();}catch{error();return res.status(503).json({error:'A napló átmenetileg nem elérhető.'});}}
  function register(app,asyncRoute){
    app.get('/api/auth/audit-config',(_req,res)=>{res.setHeader('Cache-Control','no-store');res.json({enabled});});
    app.post('/api/auth/audit-view',asyncRoute(view));
    app.get('/api/admin/security-audit/overview',adminGuard,asyncRoute(async(req,res)=>{res.setHeader('Cache-Control','no-store');
      const r=await pool.query(`SELECT
        (SELECT count(*)::int FROM aif_security_sessions s JOIN app_sessions a ON a.session_key=s.auth_key WHERE s.ended_at IS NULL AND ${validSessionSql('a')}) AS valid_sessions,
        (SELECT count(*)::int FROM app_sessions a WHERE ${validSessionSql('a')} AND NOT EXISTS(SELECT 1 FROM aif_security_sessions s WHERE s.auth_key=a.session_key AND s.ended_at IS NULL)) AS unobserved_auth_sessions,
        (SELECT count(*)::int FROM aif_security_sessions s JOIN app_sessions a ON a.session_key=s.auth_key WHERE s.ended_at IS NULL AND ${validSessionSql('a')} AND GREATEST(s.last_activity_at,a.last_user_activity_at)>now()-interval '2 minutes') AS recently_active,
        (SELECT count(*)::int FROM aif_security_devices WHERE (${categorySql('aif_security_devices')})<>'unknown') AS known_devices,
        (SELECT count(*)::int FROM aif_security_devices WHERE (${categorySql('aif_security_devices')})='unknown') AS unknown_devices,
        (SELECT count(*)::int FROM aif_security_events WHERE event_type='login_failed' AND happened_at>=now()-interval '30 days') AS failed_logins,
        (SELECT count(*)::int FROM aif_security_events WHERE event_type='parallel_login' AND happened_at>=now()-interval '30 days') AS parallel_logins,
        (SELECT count(*)::int FROM aif_security_events WHERE event_type='product_search_empty' AND happened_at>=now()-interval '30 days') AS empty_searches`);
      res.json({ok:true,counts:r.rows[0],health:{...stats,queueLength:queue.length,ipMode:trustedHeader?'trusted:'+trustedHeader:'socket_peer',retentionDays:30}});
    }));
    app.get('/api/admin/security-audit/events',adminGuard,asyncRoute(async(req,res)=>{res.setHeader('Cache-Control','no-store');const f=buildEventFilter(req.query);const a=[...f.params,f.limit+1,f.offset];const r=await pool.query(`SELECT e.id,e.happened_at,e.event_type,e.session_id,COALESCE(e.device_id,s.device_id) AS device_id,e.role,e.actor,e.shop_id,e.credential_id,host(e.ip) AS ip,e.ip_source,e.endpoint,e.method,e.status,e.page,e.search_term,e.result_count,e.duration_ms,e.active_seconds,e.visible_seconds,e.details,d.label AS device_label,(${categorySql()}) AS device_category,d.location_label
      FROM aif_security_events e LEFT JOIN aif_security_sessions s ON s.id=e.session_id LEFT JOIN aif_security_devices d ON d.id=COALESCE(e.device_id,s.device_id) WHERE ${f.where} ORDER BY e.happened_at DESC,e.id DESC LIMIT $${a.length-1} OFFSET $${a.length}`,a);let pageTotals=[];if(UUID.test(String(req.query.sessionId||''))){const totals=await pool.query(`WITH totals AS (
 SELECT page,count(*) FILTER(WHERE event_type='page_open')::int AS opens,COALESCE(sum(active_seconds),0)::bigint AS active_seconds,COALESCE(sum(visible_seconds),0)::bigint AS visible_seconds FROM aif_security_events WHERE session_id=$1::uuid AND page IS NOT NULL AND happened_at>=now()-interval '30 days' AND event_type IN ('page_open','page_activity') GROUP BY page
 UNION ALL SELECT page,0,active_seconds,visible_seconds FROM aif_security_page_totals WHERE session_id=$1::uuid AND activity_day>=((now()-interval '30 days') AT TIME ZONE 'Europe/Bucharest')::date)
 SELECT page,sum(opens)::int AS opens,sum(active_seconds)::int AS active_seconds,sum(visible_seconds)::int AS visible_seconds FROM totals GROUP BY page HAVING sum(opens)>0 ORDER BY sum(active_seconds) DESC,page`,[req.query.sessionId]);pageTotals=totals.rows;}res.json({ok:true,items:r.rows.slice(0,f.limit),hasMore:r.rows.length>f.limit,pageTotals});}));
    app.get('/api/admin/security-audit/session-groups',adminGuard,asyncRoute(async(req,res)=>{
      res.setHeader('Cache-Control','no-store');const q=req.query||{},params=[],where=["(s.ended_at IS NULL OR s.ended_at>=now()-interval '30 days')"];
      const add=(sql,v)=>{params.push(v);where.push(sql.replace('?',`$${params.length}`));};
      if(['admin','shop'].includes(q.role))add('s.role=?',q.role);
      if(UUID.test(String(q.deviceId||'')))add('s.device_id=?::uuid',q.deviceId);
      if(clean(q.q))add("concat_ws(' ',s.actor,s.shop_id,d.label) ILIKE ?",'%'+clean(q.q)+'%');
      const offset=Math.min(100000,Math.max(0,Math.trunc(Number(q.offset)||0)));params.push(51,offset);
      const r=await pool.query(`WITH selected AS (
        SELECT s.id,s.credential_id,s.role,s.actor,s.shop_id,s.device_id,d.label AS device_label,s.started_at,s.ended_at,s.end_reason,
          GREATEST(s.last_activity_at,a.last_user_activity_at) AS last_activity_at,
          (s.ended_at IS NULL AND ${validSessionSql('a')}) IS TRUE AS valid
        FROM aif_security_sessions s LEFT JOIN app_sessions a ON a.session_key=s.auth_key LEFT JOIN aif_security_devices d ON d.id=s.device_id WHERE ${where.join(' AND ')}
      ), grouped AS (
        SELECT credential_id,count(*)::int AS session_count,count(*) FILTER(WHERE valid)::int AS active_count,
          count(DISTINCT device_id) FILTER(WHERE valid)::int AS active_device_count,
          max(last_activity_at) AS last_activity_at FROM selected GROUP BY credential_id
        ${q.active==='1'?'HAVING count(*) FILTER(WHERE valid)>0':''}
      ), latest AS (SELECT DISTINCT ON(credential_id) credential_id,role,actor,shop_id,device_label,started_at,ended_at,end_reason
          FROM selected ORDER BY credential_id,valid DESC,started_at DESC,id DESC)
      SELECT g.*,l.role,l.actor,l.shop_id,l.device_label,l.started_at,l.ended_at,l.end_reason FROM grouped g JOIN latest l USING(credential_id)
      ORDER BY (g.active_count>0) DESC,l.started_at DESC,g.credential_id LIMIT $${params.length-1} OFFSET $${params.length}`,params);
      res.json({ok:true,items:r.rows.slice(0,50),hasMore:r.rows.length>50});
    }));
    app.get('/api/admin/security-audit/sessions',adminGuard,asyncRoute(async(req,res)=>{res.setHeader('Cache-Control','no-store');const q=req.query||{},params=[],where=["(s.ended_at IS NULL OR s.ended_at>=now()-interval '30 days')"];const add=(sql,v)=>{params.push(v);where.push(sql.replace('?',`$${params.length}`));};if(['admin','shop'].includes(q.role))add('s.role=?',q.role);if(UUID.test(String(q.deviceId||'')))add('s.device_id=?::uuid',q.deviceId);if(q.active==='1')where.push(`s.ended_at IS NULL AND ${validSessionSql('a')}`);if(typeof q.credentialId==='string'&&q.credentialId.length>0&&q.credentialId.length<=300)add('s.credential_id=?',q.credentialId);if(clean(q.q))add("concat_ws(' ',s.actor,s.shop_id,d.label) ILIKE ?",'%'+clean(q.q)+'%');const offset=Math.min(100000,Math.max(0,Math.trunc(Number(q.offset)||0)));params.push(51,offset);
      const r=await pool.query(`SELECT s.id,s.role,s.actor,s.shop_id,s.credential_id,s.device_id,s.started_at,s.observed_at,s.origin,GREATEST(s.last_seen_at,a.last_seen_at) AS last_seen_at,GREATEST(s.last_activity_at,a.last_user_activity_at) AS last_activity_at,s.ended_at,s.end_reason,host(s.ip) AS ip,s.ip_source,s.browser,s.os,s.device_type,d.label AS device_label,(${categorySql()}) AS device_category,d.location_label,
        (s.ended_at IS NULL AND ${validSessionSql('a')}) IS TRUE AS valid, a.expires_at,
        (COALESCE((SELECT sum(e.active_seconds)::int FROM aif_security_events e WHERE e.session_id=s.id AND e.event_type='page_activity' AND e.happened_at>=now()-interval '30 days'),0)+COALESCE((SELECT sum(p.active_seconds)::int FROM aif_security_page_totals p WHERE p.session_id=s.id AND p.activity_day>=((now()-interval '30 days') AT TIME ZONE 'Europe/Bucharest')::date),0)) AS estimated_active_seconds,(COALESCE((SELECT sum(e.visible_seconds)::int FROM aif_security_events e WHERE e.session_id=s.id AND e.event_type='page_activity' AND e.happened_at>=now()-interval '30 days'),0)+COALESCE((SELECT sum(p.visible_seconds)::int FROM aif_security_page_totals p WHERE p.session_id=s.id AND p.activity_day>=((now()-interval '30 days') AT TIME ZONE 'Europe/Bucharest')::date),0)) AS estimated_visible_seconds
        FROM aif_security_sessions s LEFT JOIN app_sessions a ON a.session_key=s.auth_key LEFT JOIN aif_security_devices d ON d.id=s.device_id WHERE ${where.join(' AND ')} ORDER BY s.started_at DESC LIMIT $${params.length-1} OFFSET $${params.length}`,params);res.json({ok:true,items:r.rows.slice(0,50),hasMore:r.rows.length>50});}));
    app.get('/api/admin/security-audit/devices',adminGuard,asyncRoute(async(req,res)=>{res.setHeader('Cache-Control','no-store');const q=req.query||{},offset=Math.min(100000,Math.max(0,Math.trunc(Number(q.offset)||0)));const r=await pool.query(`SELECT id,label,(${categorySql('aif_security_devices')}) AS category,location_label,browser,os,device_type,first_seen_at,last_seen_at,host(last_ip) AS last_ip,last_ip_source,reviewed_at FROM aif_security_devices WHERE ($1::text='' OR concat_ws(' ',label,location_label,browser,os) ILIKE '%'||$1||'%') AND ($3::uuid IS NULL OR id=$3::uuid) ORDER BY ((${categorySql('aif_security_devices')})='unknown') DESC,last_seen_at DESC LIMIT 51 OFFSET $2`,[clean(q.q),offset,UUID.test(String(q.deviceId||''))?q.deviceId:null]);res.json({ok:true,items:r.rows.slice(0,50),hasMore:r.rows.length>50});}));
    app.patch('/api/admin/security-audit/devices/:id',adminGuard,asyncRoute(async(req,res)=>{res.setHeader('Cache-Control','no-store');if(!UUID.test(req.params.id)||!['unknown','shop','warehouse','owner','other'].includes(req.body?.category))return res.status(400).json({error:'Érvénytelen eszközbeállítás.'});const label=clean(req.body?.label,80)||null,location=clean(req.body?.locationLabel,80)||null;if([label,location].some(v=>v&&(adminPassword&&v.includes(adminPassword)||/\b[a-f0-9]{8}\b|[a-f0-9]{32,}|(?:password|jelsz[oó]|token|secret)\s*[:=]/i.test(v))))return res.status(400).json({error:'Az eszköz megnevezése nem tartalmazhat belépési titkot.'});if(req.body.category!=='unknown'&&!label)return res.status(400).json({error:'Adj nevet az ismert eszköznek.'});
      // Metadata change and its audit event are atomic; no access restriction is changed.
      const r=await pool.query(`WITH changed AS (UPDATE aif_security_devices SET label=$2,category=$3,location_label=$4,reviewed_at=now() WHERE id=$1::uuid RETURNING id,label,category,location_label), logged AS (
        INSERT INTO aif_security_events(event_type,session_id,device_id,role,actor,credential_id,details)
        SELECT 'device_classified',s.id,c.id,'admin','ADMIN','admin:shared',jsonb_build_object('label',c.label,'category',c.category,'locationLabel',c.location_label) FROM changed c LEFT JOIN aif_security_sessions s ON s.auth_key=$5 RETURNING id)
        SELECT * FROM changed`,[req.params.id,label,effectiveDeviceCategory(label,req.body.category),location,req.auditSessionKey]);if(!r.rowCount)return res.status(404).json({error:'Az eszköz nem található.'});res.json({ok:true,item:r.rows[0]});}));
  }
  return {enabled,stats,ensure,start,stop,open,end,reauthenticated,middleware,register,flush,sweep};
}
