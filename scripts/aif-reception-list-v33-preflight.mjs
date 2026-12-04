// AIF_RECEPTION_BRAND_SEARCH_V33: actual GET query, read-only DB, no migrations or Shopify.
import fs from 'node:fs';
import vm from 'node:vm';
import pg from 'pg';
import {createHash} from 'node:crypto';
const expected='e0bda9995b10a59e582f5a71d95319a4a9c3853ded1e235f7695571e3c3938dd';
const source=fs.readFileSync('api/routes/aif.js','utf8');
const sha=createHash('sha256').update(source).digest('hex');
if(sha!==expected)throw new Error('FORRASKOD ELTER: '+sha);
const check=(condition,message)=>{if(!condition)throw new Error(message)};
function part(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);check(i>=0&&j>i,'Missing: '+a);return source.slice(i,j);}
const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=500 -c idle_in_transaction_session_timeout=15000'});
let handler;
let queries=0;
const read=async(sql,args=[])=>{check(/^\s*(SELECT|WITH)\b/i.test(sql),'NON-SELECT BLOCKED');queries++;return db.query(sql,args);};
const ctx=vm.createContext({console,router:{get:(path,_auth,fn)=>{if(path==='/receptions')handler=fn;}},requireAuthed:()=>{},ensureAifReceptionDocumentSchema:async()=>{},ensureAifReceptionPaymentSchema:async()=>{},text:x=>String(x??'').trim(),emptyToNull:x=>String(x??'').trim()||null,currencyCode:x=>String(x??'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8),pool:{query:read}});
new vm.Script(part('  function sellPriceRonSql(','  router.get("/settings/sales-tva"')+'\n'+part('  // AIF_RECEPTION_BRAND_SEARCH_V33:', '  async function handleReceptionHeaderUpdate(')).runInContext(ctx,{timeout:1000});
async function request(query){let result=null;let status=200;const res={headersSent:false,set:()=>res,status:n=>{status=n;return res;},json:data=>{result=data;return res;}};await handler({query},res);check(status===200&&result?.listVersion===33&&Array.isArray(result.items),'GET /receptions failed: '+JSON.stringify(result));return result;}
try{
 await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 check((await db.query('SHOW transaction_read_only')).rows[0].transaction_read_only==='on','READ ONLY missing');
 console.log('===== AIF RECEPTIO V33 PREFLIGHT =====');console.log('SHA256: OK; DATABASE: READ ONLY');
 const count=Number((await read('SELECT count(*)::int AS n FROM aif_receptions')).rows[0].n);
 const tiny=await request({limit:'1'});check(tiny.totalCount===count&&tiny.items.length===Math.min(count,1),'Total count / limit mismatch');
 const full=await request({limit:'5000'});check(full.totalCount===count&&full.items.length===Math.min(count,5000),'Unfiltered count mismatch');
 check(new Set(full.items.map(r=>r.id)).size===full.items.length,'Duplicate receipts');
 const direct=(await read('SELECT id,currency_code,invoice_gross,payment_status,paid_amount FROM aif_receptions')).rows;
 const byId=new Map(direct.map(r=>[r.id,r]));
 for(const row of full.items){const orig=byId.get(row.id);check(orig&&['currency_code','invoice_gross','payment_status','paid_amount'].every(k=>orig[k]===row[k]),'Financial data mismatch '+row.id);}
 console.log('LISTA: '+full.items.length+'/'+count+'; DUPLIKACIO NINCS; EREDETI PENZUGYI ADATOK EGYEZNEK');
 // Independent exact brand-code examples from actual non-ignored receipt rows.
 const examples=(await read(`SELECT DISTINCT ON (br.id) br.id,br.name,br.code,b.reception_id
   FROM aif_import_batches b JOIN aif_import_rows rw ON rw.batch_id=b.id
   JOIN aif_brands br ON lower(btrim(br.code))=lower(btrim(rw.normalized->>'brandCode'))
   WHERE rw.status<>'ignored' AND br.is_active=true AND b.reception_id IS NOT NULL
     AND NULLIF(btrim(rw.normalized->>'brandId'),'') IS NULL
     AND NULLIF(btrim(rw.normalized->>'brand_id'),'') IS NULL
     AND (NULLIF(btrim(rw.normalized->>'brandName'),'') IS NULL OR lower(btrim(rw.normalized->>'brandName'))=lower(btrim(br.name)))
   ORDER BY br.id,b.reception_id LIMIT 12`)).rows;
 const report=[];
 for(const ex of examples){const exact=await request({brand:ex.id,limit:'5000'});const search=await request({search:ex.name,limit:'5000'});check(exact.items.some(r=>r.id===ex.reception_id),'Brand exact missed proven example: '+ex.name);check(search.items.some(r=>r.id===ex.reception_id),'Brand text missed proven example: '+ex.name);check(exact.totalCount===exact.items.length,'Brand limit reached');check(new Set(exact.items.map(r=>r.id)).size===exact.items.length,'Brand duplicates');check(exact.items.every(r=>byId.has(r.id)),'Unexpected brand result');report.push({brand:ex.name,exact:exact.items.length,search:search.items.length,example:'OK'});}
 console.table(report);if(!examples.length)console.log('FIGYELEM: Nincs fuggetlen, pontos brandCode minta; a markailleszteshez feluleti proba kell.');
 const empty=await request({brand:'00000000-0000-0000-0000-000000000000',limit:'5000'});check(empty.totalCount===0&&empty.items.length===0,'Unknown brand returns receipts');
 console.table((await read(`SELECT currency_code,payment_status,count(*)::int AS invoices,
    sum(invoice_gross)::numeric(20,2) AS gross,
    sum(CASE WHEN payment_status='paid' THEN 0 ELSE greatest(0,invoice_gross-coalesce(paid_amount,0)) END)::numeric(20,2) AS remaining
    FROM aif_receptions WHERE status NOT IN ('cancelled','ignored') GROUP BY currency_code,payment_status ORDER BY currency_code,payment_status`)).rows);
 await db.query('ROLLBACK');console.log('PREFLIGHT OK; '+queries+' OLVASASI LEKERDEZES; ADATMODOSITAS NEM TORTENT');
}catch(e){try{await db.query('ROLLBACK');}catch{}console.error('PREFLIGHT HIBA:',e.code||'',e.message);process.exitCode=1;}
finally{await db.end();}
