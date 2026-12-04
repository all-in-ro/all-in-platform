// AIF LABEL COMPANY FIFO V2 — live, read-only preflight. No HTTP, printing or mutations.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
const src=fs.readFileSync('api/routes/aif.js','utf8');
assert.equal(createHash('sha256').update(src).digest('hex'),'b6b70996b2fa06a44c66b8aff6f3b09228ad8795deab08a34a9df3da6f0312a3','Backend SHA256 mismatch');
const invoiceSql=src.match(/const aifInvoiceLabelItemsSql = `([\s\S]*?)`;/)?.[1];
const start=src.indexOf('  function aifInvoiceLabelItemsResponse(rows) {');
const end=src.indexOf('  router.get("/receptions/:id/label-items"',start);
assert.ok(invoiceSql&&start>=0&&end>start,'Invoice-label source not found');
const makeResponse=new Function(src.slice(start,end)+'\nreturn aifInvoiceLabelItemsResponse;')();
const stockStart=src.indexOf('router.post("/label-stock-check"');
const stockEnd=src.indexOf('router.post("/label-price-approval"',stockStart);
const stockSql=[...src.slice(stockStart,stockEnd).matchAll(/await pool\.query\(\s*`([^`]+)`/g)].map(m=>m[1]);
assert.equal(stockSql.length,2,'Unexpected stock SQL structure');
assert.ok(stockSql[0].includes('AIF_LABEL_COMPANY_FIFO_V2_20261204'));
const cases=[{id:'572ef644-30da-4371-80fd-2ef90302b6ce',nr:'04343',qty:99,amberQty:2},{id:'7b1fa04d-93fe-4a2e-89ee-cc6a7138b4a8',nr:'04344',qty:34,amberQty:1}];
const amber=new Set(['5996428649172','5996428649189']);
const sock='5904698837953';
const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=1500 -c idle_in_transaction_session_timeout=30000'});
const num=x=>Number(x||0);
const key=(v,r)=>`${v}|${r}`;
const excluded=new Set(['stock_transfer','stock_table_audit','shopify_inventory_webhook','shopify_incident_correction','shopify_incident_restore']);
const transferReasons=new Set(['stock_transfer','internal_transfer','shopify_transfer']);
const transferDocs=new Set(['internal_transfer','shopify_transfer']);
async function q(sql,args=[]){return (await db.query(sql,args)).rows;}
try {
 await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 console.log('===== AIF LABEL COMPANY FIFO V2 =====');
 assert.equal((await q('SHOW transaction_read_only'))[0].transaction_read_only,'on');
 console.log('SHA256 OK; READ ONLY; STATEMENT_TIMEOUT 15000 ms');
 const packages=[];let foreign=0;
 for(const c of cases){
  const p=makeResponse(await q(invoiceSql,[c.id]));
  assert.equal(p.receptionId,c.id);assert.ok(p.invoiceNumber.endsWith(c.nr));assert.equal(p.totalQty,c.qty);
  const independent=await q(`SELECT rw.variant_id::text AS variant_id,sum(rw.qty)::numeric AS qty FROM aif_import_batches b JOIN aif_import_rows rw ON rw.batch_id=b.id WHERE b.reception_id=$1::uuid AND rw.status='committed' GROUP BY rw.variant_id`,[c.id]);
  assert.deepEqual(p.items.map(x=>[x.variant_id,x.selection_raw.labelQty]).sort(),independent.map(x=>[x.variant_id,num(x.qty)]).sort());
  assert.equal(new Set(p.items.map(x=>x.variant_id)).size,p.items.length);
  foreign+=p.items.filter(x=>x.barcode===sock).length;
  packages.push(p);
 }
 assert.equal(foreign,0,'Foreign 4F sock in Fundango package');
 const variantIds=[...new Set(packages.flatMap(p=>p.items.map(x=>x.variant_id)))];
 // Independent reference: walk positive physical arrivals, newest first, from the live company stock.
 // Do not reuse the tested window expression. Internal moves/technical echoes create no new stock lot.
 const current=new Map((await q(`SELECT variant_id::text AS id,COALESCE(sum(qty),0)::numeric AS qty FROM aif_stock WHERE variant_id=ANY($1::uuid[]) GROUP BY variant_id`,[variantIds])).map(x=>[x.id,Math.max(0,num(x.qty))]));
 const raw=await q(`SELECT id,variant_id::text AS variant_id,qty_delta,source_type,source_id,raw->>'reason' AS reason,raw->>'documentType' AS document_type,raw->>'importBatchId' AS batch_camel,raw->>'import_batch_id' AS batch_snake,created_at FROM aif_stock_movements WHERE variant_id=ANY($1::uuid[]) AND qty_delta>0 ORDER BY variant_id,created_at DESC NULLS LAST,id DESC`,[variantIds]);
 const batchKeys=[...new Set(raw.filter(x=>x.source_type==='import_batch'||x.reason==='import_batch_commit').map(x=>x.batch_camel||x.batch_snake||x.source_id).filter(Boolean))];
 const batches=new Map((await q(`SELECT id::text AS id,reception_id::text AS reception_id FROM aif_import_batches WHERE id::text=ANY($1::text[])`,[batchKeys])).map(x=>[x.id,x.reception_id]));
 const free=new Map(current),ref=new Map();
 for(const m of raw){
  if(excluded.has(m.source_type)||String(m.source_type||'').startsWith('shopify_transfer')||transferReasons.has(m.reason)||transferDocs.has(m.document_type))continue;
  const qty=num(m.qty_delta),available=free.get(m.variant_id)||0,assigned=Math.min(available,qty);
  free.set(m.variant_id,available-assigned);
  if(m.source_type!=='import_batch'&&m.reason!=='import_batch_commit')continue;
  const reception=batches.get(m.batch_camel||m.batch_snake||m.source_id);if(!reception)continue;
  const k=key(m.variant_id,reception);const x=ref.get(k)||{received:0,remaining:0};
  x.received+=qty;x.remaining+=assigned;ref.set(k,x);
 }
 const combined=new Map(),stats=[],mismatches=[],summary=[];
 for(const p of packages){
  const req=p.items.map(x=>({variant_id:x.variant_id,reception_id:p.receptionId,invoice_qty:x.selection_raw.labelQty}));
  const t=Date.now(),stock=[],prices=[];
  for(let offset=0;offset<req.length;offset+=500){const batch=req.slice(offset,offset+500);stock.push(...await q(stockSql[0],[JSON.stringify(batch)]));prices.push(...await q(stockSql[1],[JSON.stringify(batch)]));}
  assert.equal(stock.length,p.items.length);assert.equal(new Set(stock.map(x=>x.variantId)).size,stock.length);
  const byId=new Map(stock.map(x=>[x.variantId,x]));let max=0;
  for(const item of p.items){
   const x=byId.get(item.variant_id),qty=item.selection_raw.labelQty;assert.ok(x);assert.equal(x.receptionId,p.receptionId);assert.equal(num(x.invoiceQty),qty);assert.equal(num(x.verifiedReceptionQty),qty);
   const allocated=ref.get(key(item.variant_id,p.receptionId))||{received:0,remaining:0};
   assert.equal(num(x.verifiedMovementQty),allocated.received,`Movement reference ${item.barcode}`);
   assert.equal(num(x.currentQty),current.get(item.variant_id)||0,`Current company stock ${item.barcode}`);
   const valid=allocated.received===qty;
   const expected=valid?Math.floor(Math.max(0,Math.min(qty,allocated.remaining,current.get(item.variant_id)||0))):0;
   assert.equal(num(x.maxCopies),expected,`FIFO limit ${p.invoiceNumber} ${item.barcode}`);
   assert.equal(x.mode,valid?'invoice_company_fifo':'invoice_fifo_movement_mismatch');
   assert.equal(num(x.outgoingSinceReception),qty-expected,`Excluded copies ${item.barcode}`);
   if(!valid)mismatches.push({invoice:p.invoiceNumber,barcode:item.barcode,committed:qty,movements:allocated.received});
   max+=expected;combined.set(item.variant_id,(combined.get(item.variant_id)||0)+expected);
   if(amber.has(item.barcode)){assert.equal(qty,cases.find(c=>c.id===p.receptionId).amberQty);stats.push({invoice:p.invoiceNumber,barcode:item.barcode,size:item.size,price:item.sell_price,invoiceQty:qty,companyStock:num(x.currentQty),localStock:num(x.currentLocationQty),allowedNow:expected});}
  }
  summary.push({invoice:p.invoiceNumber,received:p.totalQty,allowedNow:max,priceChangeRows:prices.length,ms:Date.now()-t});
 }
 assert.equal(stats.length,4,'Amber S/M must be present in both invoices');
 for(const [id,qty] of combined)assert.ok(qty<=(current.get(id)||0),`Double allocation ${id}`);
 console.table(summary);console.table(stats);
 console.log('FOREIGN SOCK IN BOTH PACKAGES:',foreign);
 console.log('FIFO INDEPENDENT REFERENCE OK; NO DOUBLE ALLOCATION:',combined.size,'variants');
 console.log('COMPANY STOCK IS USED; LOCAL STOCK IS DIAGNOSTIC ONLY');
 if(mismatches.length){console.table(mismatches);throw new Error('Movement history differs from committed quantities; automatic printing must remain blocked for these lines.');}
 await db.query('ROLLBACK');console.log('PREFLIGHT OK - NO DATA MODIFICATION, NO PRINT');
} catch(e){try{await db.query('ROLLBACK');}catch{}console.error('PREFLIGHT FAIL:',e.message);process.exitCode=1;}
finally{await db.end();}
