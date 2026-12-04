// AIF RECEPTIO V34: actual read-only route + independent brand matching + timings.
import fs from 'node:fs';
import vm from 'node:vm';
import pg from 'pg';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const expected='3eefc2c2e87b5d138f00f1197cd79b15abda38a1f3dd23ec63807f6cd02ac522';
const source=fs.readFileSync('api/routes/aif.js','utf8');
const check=(condition,message)=>{if(!condition)throw new Error(message);};
check(createHash('sha256').update(source).digest('hex')===expected,'FORRASKOD ELTER');
function part(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);check(i>=0&&j>i,'Missing: '+a);return source.slice(i,j);}
const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=500 -c idle_in_transaction_session_timeout=15000'});
let handler,queries=0,lastFailed=null;
const read=async(sql,args=[])=>{
  check(/^\s*(SELECT|WITH)\b/i.test(sql),'NON-SELECT BLOCKED');
  queries++;
  try {return await db.query(sql,args);} catch(e){lastFailed={sql,args,code:e.code};throw e;}
};
const ctx=vm.createContext({console,router:{get:(path,_auth,fn)=>{if(path==='/receptions')handler=fn;}},requireAuthed:()=>{},ensureAifReceptionDocumentSchema:async()=>{},ensureAifReceptionPaymentSchema:async()=>{},text:x=>String(x??'').trim(),emptyToNull:x=>String(x??'').trim()||null,currencyCode:x=>String(x??'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8),pool:{query:read}});
new vm.Script(part('  function sellPriceRonSql(','  router.get("/settings/sales-tva"')+'\n'+part('  // AIF_RECEPTION_BRAND_SEARCH_V34_FAST:', '  async function handleReceptionHeaderUpdate(')).runInContext(ctx,{timeout:1000});
async function request(label,query){
  console.log('TESZT:',label);
  let result=null,status=200;
  const res={headersSent:false,set:()=>res,status:n=>{status=n;return res;},json:data=>{result=data;return res;}};
  const start=performance.now();
  await handler({query},res);
  const ms=Math.round(performance.now()-start);
  check(status===200&&result?.listVersion===33&&Array.isArray(result.items),'GET /receptions failed ('+label+'): '+JSON.stringify(result));
  console.log('OK:',label,ms+' ms',result.totalCount+' receptio');
  return {result,ms};
}
const key=v=>`lower(regexp_replace(btrim(COALESCE(${v},'')), '[^[:alnum:]]+', '', 'g'))`;
const eq=(a,b)=>Boolean(a)&&a===b;
const idSet=rows=>[...new Set(rows.map(r=>r.id))].sort();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const nullLastActive=x=>x===true?0:x===false?1:2;
try{
  await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  check((await db.query('SHOW transaction_read_only')).rows[0].transaction_read_only==='on','READ ONLY missing');
  console.log('===== AIF RECEPTIO V34 FAST PREFLIGHT =====');
  console.log('SHA256: OK; DATABASE: READ ONLY; STATEMENT_TIMEOUT: 15000 ms');
  const count=Number((await read('SELECT count(*)::int AS n FROM aif_receptions')).rows[0].n);
  const tiny=(await request('ALAPLISTA LIMIT 1',{limit:'1'})).result;
  check(tiny.totalCount===count&&tiny.items.length===Math.min(count,1),'Total count / limit mismatch');
  const full=(await request('TELJES ALAPLISTA',{limit:'5000'})).result;
  check(full.totalCount===count&&full.items.length===Math.min(count,5000),'Unfiltered count mismatch');
  check(count<=5000,'Tobb mint 5000 receptio; a teljes ellenorzeshez idoszak kell');
  check(idSet(full.items).length===full.items.length,'Duplicate receipts');
  const direct=(await read('SELECT id,currency_code,invoice_gross,payment_status,paid_amount FROM aif_receptions')).rows;
  const byId=new Map(direct.map(r=>[r.id,r]));
  const baseById=new Map(full.items.map(r=>[r.id,r]));
  for(const row of full.items){const orig=byId.get(row.id);check(orig&&['currency_code','invoice_gross','payment_status','paid_amount'].every(k=>orig[k]===row[k]),'Financial data mismatch '+row.id);}
  console.log('LISTA: '+full.items.length+'/'+count+'; DUPLIKACIO NINCS; EREDETI PENZUGYI ADATOK EGYEZNEK');

  // Independent reference: extract actual row-level identities, then resolve in JS.
  // No correlated historical-brand lookup and no use of the new route CTE.
  const catalog=(await read(`SELECT id::text AS id,code,name,is_active,${key('code')} AS ck,${key('name')} AS nk FROM aif_brands ORDER BY id`)).rows;
  const receipts=(await read(`SELECT DISTINCT src.*,${key('src.source_code')} AS ck,${key('src.source_name')} AS nk FROM (
    SELECT b.reception_id,
      COALESCE(NULLIF(btrim(rw.normalized->>'brandId'),''),NULLIF(btrim(rw.normalized->>'brand_id'),''),NULLIF(btrim(rw.normalized#>>'{brand,id}'),'')) AS source_id,
      COALESCE(NULLIF(btrim(rw.normalized->>'brandCode'),''),NULLIF(btrim(rw.normalized->>'brand_code'),''),NULLIF(btrim(rw.normalized#>>'{brand,code}'),'')) AS source_code,
      COALESCE(NULLIF(btrim(rw.normalized->>'brandName'),''),NULLIF(btrim(rw.normalized->>'brand_name'),''),NULLIF(btrim(rw.normalized#>>'{brand,name}'),''),CASE WHEN jsonb_typeof(rw.normalized->'brand')='string' THEN NULLIF(btrim(rw.normalized->>'brand'),'') END) AS source_name,
      m.brand_id::text AS live_id
    FROM aif_import_batches b JOIN aif_import_rows rw ON rw.batch_id=b.id
    JOIN aif_receptions rec ON rec.id=b.reception_id
    LEFT JOIN aif_product_variants v ON v.id=rw.variant_id
    LEFT JOIN aif_product_models m ON m.id=v.model_id
    WHERE rw.status<>'ignored'
  ) src`)).rows;
  const resolved=receipts.map(r=>{
    const hasSource=r.source_id!=null||r.source_code!=null||r.source_name!=null;
    if(!hasSource){const live=catalog.find(b=>b.id===r.live_id);return live?{...live,reception_id:r.reception_id}:null;}
    const rank=b=>{
      if(eq(r.source_id,b.id))return 0;
      if(eq(r.source_code,b.id))return 1;
      if(eq(r.ck,b.ck))return 2;
      if(eq(r.nk,b.nk))return 3;
      if(eq(r.ck,b.nk)||eq(r.nk,b.ck))return 4;
      return 99;
    };
    const candidates=catalog.map((b,i)=>({b,i,rank:rank(b)})).filter(x=>x.rank<99)
      .sort((a,b)=>a.rank-b.rank||nullLastActive(a.b.is_active)-nullLastActive(b.b.is_active)||a.i-b.i);
    const b=candidates[0]?.b;
    return {reception_id:r.reception_id,id:b?.id??r.source_id,code:b?.code??r.source_code,name:b?.name??r.source_name,ck:b?.code!=null?b.ck:r.ck,nk:b?.name!=null?b.nk:r.nk};
  }).filter(Boolean);
  const want=b=>[...new Set(resolved.filter(r=>eq(r.id,b.id)||eq(r.ck,b.ck)||eq(r.ck,b.nk)||eq(r.nk,b.ck)||eq(r.nk,b.nk)).map(r=>r.reception_id))].sort();
  const choices=catalog.filter(b=>b.is_active===true).map(b=>({...b,expected:want(b)})).filter(b=>b.expected.length>0);
  choices.sort((a,b)=>Number(/fundango|mayo|dockyard|^4f$/i.test(b.name||b.code))-Number(/fundango|mayo|dockyard|^4f$/i.test(a.name||a.code))||b.expected.length-a.expected.length);
  console.log('MARKA REFERENCIA:',receipts.length,'egyedi receptio/marka forras;',choices.length,'talalattal rendelkezo aktiv marka');
  const report=[];
  function verify(result,expectedIds,label){
    check(result.totalCount===result.items.length&&same(idSet(result.items),expectedIds),'Talalatlista elter: '+label);
    check(result.items.length===idSet(result.items).length,'Duplicate: '+label);
    for(const row of result.items)check(same(row,baseById.get(row.id)),'Receptio ertekei elternek: '+row.id);
  }
  for(const b of choices.slice(0,12)){
    const label=b.name||b.code||b.id;
    const exact=await request('MARKA: '+label,{brand:b.id,limit:'5000'});
    verify(exact.result,b.expected,label);
    const free=await request('KERESÉS: '+label,{search:label,limit:'5000'});
    // Build an independent ILIKE reference on the already resolved strings,
    // plus the original V33 invoice-header search fields.
    const pattern='%'+label+'%';
    const matched=(await read(`SELECT DISTINCT x.reception_id FROM jsonb_to_recordset($1::jsonb) AS x(reception_id uuid,name text,code text) WHERE x.name ILIKE $2 OR x.code ILIKE $2`,[JSON.stringify(resolved),pattern])).rows;
    const header=(await read(`SELECT r.id FROM aif_receptions r LEFT JOIN aif_suppliers s ON s.id=r.supplier_id LEFT JOIN aif_locations l ON l.id=r.target_location_id WHERE r.invoice_number ILIKE $1 OR r.uit_code ILIKE $1 OR r.note ILIKE $1 OR s.name ILIKE $1 OR l.name ILIKE $1 OR r.currency_code ILIKE $1`,[pattern])).rows;
    const expectedText=[...new Set([...matched.map(r=>r.reception_id),...header.map(r=>r.id)])].sort();
    verify(free.result,expectedText,'KERESÉS '+label);
    report.push({brand:label,exact:exact.result.items.length,exact_ms:exact.ms,search:free.result.items.length,search_ms:free.ms,reference:'OK'});
  }
  const comboBrand=choices.find(b=>b.expected.some(id=>baseById.get(id)?.supplier_id&&baseById.get(id)?.currency_code));
  if(comboBrand){
    const b=comboBrand;
    const receipt=baseById.get(b.expected.find(id=>baseById.get(id)?.supplier_id&&baseById.get(id)?.currency_code));
    const combo=await request('MARKA + BESZALLITO + PENZNEM',{brand:b.id,supplier:receipt.supplier_id,currency:receipt.currency_code,limit:'5000'});
    const ids=b.expected.filter(id=>{const r=baseById.get(id);return r.supplier_id===receipt.supplier_id&&r.currency_code===receipt.currency_code;});
    verify(combo.result,ids,'COMBINED');
  }
  let missing='00000000-0000-0000-0000-000000000000';
  check(!catalog.some(b=>b.id===missing),'Unknown brand fixture exists');
  const empty=await request('ISMERETLEN MARKA',{brand:missing,limit:'5000'});verify(empty.result,[],'UNKNOWN');
  console.table(report);
  if(!choices.length)console.log('FIGYELEM: Nincs aktiv marka igazolt talalattal; markailleszteshez feluleti proba kell.');
  await db.query('ROLLBACK');
  console.log('PREFLIGHT OK; '+queries+' OLVASASI LEKERDEZES; ADATMODOSITAS NEM TORTENT');
}catch(e){
  try{await db.query('ROLLBACK');}catch{}
  console.error('PREFLIGHT HIBA:',e.code||'',e.message);
  // Planning only, no execution, if the actual route timed out again.
  if(lastFailed?.code==='57014'){
    try{
      await db.query('BEGIN READ ONLY');
      const p=await db.query('EXPLAIN (FORMAT JSON) '+lastFailed.sql,lastFailed.args);
      const plan=p.rows[0]?.['QUERY PLAN']?.[0];
      console.log('EXPLAIN (NEM ANALYZE):',JSON.stringify({root:plan?.Plan?.['Node Type'],totalCost:plan?.Plan?.['Total Cost'],jit:plan?.JIT}));
      await db.query('ROLLBACK');
    }catch(err){try{await db.query('ROLLBACK');}catch{}console.log('EXPLAIN HIBA:',err.code||'',err.message);}
  }
  process.exitCode=1;
}finally{await db.end();}
