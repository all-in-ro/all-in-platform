// AIF_RECEPTION_FOREIGN_NOTE_V31 - READ ONLY deployment check.
import fs from 'node:fs';
import vm from 'node:vm';
import pg from 'pg';
import { createHash } from 'node:crypto';
const expected='1ca6b77d350a7b5ab81ccf85c62eb5c4877fef499ac27476a6a47261a89555a3';
const source=fs.readFileSync('api/routes/aif.js','utf8');
const hash=createHash('sha256').update(source).digest('hex');
if(hash!==expected)throw new Error('FORRASKOD ELTERES: '+hash);
console.log('===== AIF RECEPTIO DEVIZA V31 PREFLIGHT =====');
console.log('SHA256: OK');
const i=source.indexOf('  const aifBnrCache = new Map();');
const j=source.indexOf("  router.get('/receptions/bnr-reference'",i);
if(i<0||j<=i)throw new Error('BNR helper extraction failed');
const ctx=vm.createContext({fetch,Buffer,AbortSignal,console});
new vm.Script(source.slice(i,j)+'\nglobalThis.bnr={aifBnrQuote,aifBnrToday,aifBnrValidDate};').runInContext(ctx,{timeout:1000});
const date=process.argv[2]||ctx.bnr.aifBnrToday();
if(!ctx.bnr.aifBnrValidDate(date)||date<'2005-07-01'||date>ctx.bnr.aifBnrToday())throw new Error('Ervenytelen datum');
const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=500 -c idle_in_transaction_session_timeout=15000'});
try{
  await db.connect();
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  if((await db.query('SHOW transaction_read_only')).rows[0].transaction_read_only!=='on')throw new Error('READ ONLY missing');
  const r=await db.query(`SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='aif_receptions' AND column_name='raw_meta'`);
  if(r.rows.length!==1||r.rows[0].data_type!=='jsonb')throw new Error('raw_meta nem jsonb');
  console.log('DATABASE: READ ONLY; raw_meta JSONB OK');
  console.table((await db.query(`SELECT count(*)::int AS receptions, count(*) FILTER(WHERE raw_meta IS NOT NULL AND jsonb_typeof(raw_meta)<>'object')::int AS invalid_meta, count(*) FILTER(WHERE raw_meta ? 'aifReceptionForeignNoteV1')::int AS foreign_note_count FROM aif_receptions`)).rows);
  const tr=await db.query(`SELECT t.tgname,t.tgenabled,pg_get_triggerdef(t.oid,true) AS trigger_def,pg_get_functiondef(t.tgfoid) AS function_def FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid='aif_receptions'::regclass ORDER BY t.tgname`);
  console.log('RECEPTIO TRIGGEREK:',tr.rowCount);
  for(const t of tr.rows)console.log(JSON.stringify(t));
  const probe=await db.query(`SELECT (jsonb_set(COALESCE(raw_meta,'{}'::jsonb),ARRAY['aifReceptionForeignNoteV1'],'{"amount":"1.23","currency":"EUR"}'::jsonb,true)-'aifReceptionForeignNoteV1') IS NOT DISTINCT FROM (COALESCE(raw_meta,'{}'::jsonb)-'aifReceptionForeignNoteV1') AS isolated FROM aif_receptions WHERE raw_meta IS NULL OR jsonb_typeof(raw_meta)='object' LIMIT 1`);
  if(probe.rowCount&&!probe.rows[0].isolated)throw new Error('Metaadat izolacio elter');
  console.log('JSONB IZOLACIO: OK (SELECT, nem UPDATE)');
  await db.query('ROLLBACK');
}catch(e){try{await db.query('ROLLBACK');}catch{};console.error('DB CHECK HIBA:',e.message);process.exitCode=1;}
finally{await db.end();}
console.log('===== HIVATALOS BNR ELERES =====',date);
try{
  const result=await Promise.all(['EUR','USD','HUF'].map(currency=>ctx.bnr.aifBnrQuote(date,currency)));
  console.table(result);
  if(result.some(r=>!r))throw new Error('Nem minden deviza jegyzese erheto el');
  console.log('BNR: OK');
}catch(e){console.error('BNR CHECK HIBA:',e.message);process.exitCode=1;}
console.log('ADATMODOSITAS NEM TORTENT; NINCS SHOPIFY HIVAS');
