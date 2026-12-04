// AIF LABEL ISOLATION V1 - live, read-only SQL preflight. Does not call HTTP or print.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
const src=fs.readFileSync(path.resolve('api/routes/aif.js'),'utf8');
const sha=createHash('sha256').update(src).digest('hex');
assert.equal(sha,'eeba5c0527f012bf20e0c3882e9e29617509622ba10b0652f7aa6c846e2906dc','AIF backend source hash mismatch');
const invoiceSql=src.match(/const aifInvoiceLabelItemsSql = `([\s\S]*?)`;/)?.[1];
const start=src.indexOf('  function aifInvoiceLabelItemsResponse(rows) {');
const end=src.indexOf('  router.get("/receptions/:id/label-items"',start);
assert.ok(invoiceSql && start>=0 && end>start,'New invoice-label source not found');
const makeResponse=new Function(src.slice(start,end)+'\nreturn aifInvoiceLabelItemsResponse;')();
const stockStart=src.indexOf('router.post("/label-stock-check"');
const stockEnd=src.indexOf('router.post("/label-price-approval"',stockStart);
assert.ok(stockStart>=0 && stockEnd>stockStart);
const stockSql=[...src.slice(stockStart,stockEnd).matchAll(/await pool\.query\(\s*`([^`]+)`/g)].map(m=>m[1]);
assert.equal(stockSql.length,2,'Unexpected stock check SQL shape');
const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=1500 -c idle_in_transaction_session_timeout=30000'});
const amber=['5996428649172','5996428649189'];
const sock='5904698837953';
const cases=[{id:'572ef644-30da-4371-80fd-2ef90302b6ce',nr:'04343',qty:99,amberQty:2},{id:'7b1fa04d-93fe-4a2e-89ee-cc6a7138b4a8',nr:'04344',qty:34,amberQty:1}];
const stats=[];
let sockCount=0;
try {
 await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 console.log('===== AIF LABEL ISOLATION V1 - READ ONLY =====');
 assert.equal((await db.query('SHOW transaction_read_only')).rows[0].transaction_read_only,'on');
 for (const test of cases) {
  const t=Date.now();const raw=(await db.query(invoiceSql,[test.id])).rows;const result=makeResponse(raw);
  assert.equal(result.receptionId,test.id);assert.ok(result.invoiceNumber.endsWith(test.nr));
  const independent=(await db.query(`SELECT rw.variant_id::text AS variant_id,sum(rw.qty)::numeric AS qty FROM aif_import_batches b JOIN aif_import_rows rw ON rw.batch_id=b.id WHERE b.reception_id=$1::uuid AND rw.status='committed' GROUP BY rw.variant_id`,[test.id])).rows;
  const canonical=result.items.map(x=>[x.variant_id,x.selection_raw.labelQty]).sort();
  assert.deepEqual(canonical,independent.map(x=>[x.variant_id,Number(x.qty)]).sort());
  assert.equal(result.totalQty,test.qty,'Historical invoice quantity changed; verify before printing');
  assert.equal(new Set(result.items.map(x=>x.variant_id)).size,result.items.length);
  sockCount+=result.items.filter(x=>x.barcode===sock).length;
  const req=result.items.map(x=>({variant_id:x.variant_id,reception_id:test.id,invoice_qty:x.selection_raw.labelQty}));
  const stock=[];const price=[];
  for(let offset=0;offset<req.length;offset+=500){const batch=req.slice(offset,offset+500);stock.push(...(await db.query(stockSql[0],[JSON.stringify(batch)])).rows);price.push(...(await db.query(stockSql[1],[JSON.stringify(batch)])).rows);}
  assert.equal(stock.length,result.items.length);assert.equal(new Set(stock.map(x=>x.variantId)).size,stock.length);
  const byId=new Map(stock.map(x=>[x.variantId,x]));let max=0;
  for(const item of result.items){const x=byId.get(item.variant_id);const qty=item.selection_raw.labelQty;assert.ok(x);assert.equal(x.receptionId,test.id);assert.equal(Number(x.invoiceQty),qty);assert.equal(Number(x.verifiedReceptionQty),qty);assert.ok(Number.isInteger(Number(x.maxCopies))&&Number(x.maxCopies)>=0&&Number(x.maxCopies)<=qty);max+=Number(x.maxCopies);}
  for(const barcode of amber){const match=result.items.filter(x=>x.barcode===barcode);assert.equal(match.length,1);const item=match[0];assert.equal(item.selection_raw.labelQty,test.amberQty);stats.push({invoice:result.invoiceNumber,barcode,size:item.size,price:item.sell_price,invoiceQty:item.selection_raw.labelQty,allowedNow:Number(byId.get(item.variant_id).maxCopies)});}
  console.log('RECEIPT OK',result.invoiceNumber,'variants=',result.items.length,'received=',result.totalQty,'base printable NOW=',max,'price-change rows=',price.length,'ms=',Date.now()-t);
 }
 assert.equal(sockCount,0,'Foreign 4F sock in Fundango package');
 console.table(stats);console.log('FOREIGN SOCK IN BOTH PACKAGES:',sockCount);
 await db.query('ROLLBACK');console.log('PREFLIGHT OK - NO DATA MODIFICATION, NO PRINT');
} catch(e){try{await db.query('ROLLBACK');}catch{}console.error('PREFLIGHT FAIL:',e.message);process.exitCode=1;}
finally{await db.end();}
