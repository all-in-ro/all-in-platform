import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

// Read-only, exact helper and SQL from the deployed aif.js. Does not import
// the router (which could start workers or initialize schemas).
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = fs.readFileSync(path.join(root,'api/routes/aif.js'),'utf8');
const expectedSha='d82fe6a7704a0b5944a98fcecf1b7296b26575b2ce81060d70577e16bccf1525';
const hash=createHash('sha256').update(source).digest('hex');
assert.equal(hash,expectedSha,'Unexpected aif.js version; do not overwrite newer changes.');
const block=source.match(/\/\/ AIF_EXCHANGE_DISCOUNT_REPORT_V1_BEGIN\n([\s\S]*?)\/\/ AIF_EXCHANGE_DISCOUNT_REPORT_V1_END/);
assert.ok(block,'Missing report helper');
const {report,select,joins}=vm.runInNewContext(block[1]+'\n({report:aifExchangeDiscountReport, select:AIF_EXCHANGE_DISCOUNT_REPORT_SELECT, joins:AIF_EXCHANGE_DISCOUNT_REPORT_JOINS})');
const day='2026-12-04';
const actor='Grunesz Monika';
// Freeze at the supplied audit's last receipt, not the current day's end.
const cutoff='2026-12-04T14:34:00+02:00';
const db=new pg.Client({connectionString:process.env.DATABASE_URL,
  connectionTimeoutMillis:5000,
  options:'-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=1500'});
const q=async(sql,args=[]) => (await db.query(sql,args)).rows;
const cents=n=>Math.round(Number(n||0)*100);
const money=n=>n/100;
const actorFilter=col=>`lower(regexp_replace(btrim(COALESCE(${col},'')),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim($3),'[[:space:]]+',' ','g'))`;
const period=col=>`${col} >= ($2::date::timestamp AT TIME ZONE 'Europe/Bucharest') AND ${col} < $4::timestamptz`;
try {
 await db.connect();
 await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 console.log('===== AIF EXCHANGE GROSS V1 - READ ONLY =====');
 console.log('SHA256 OK; historical capture until',cutoff);
 const locations=await q(`SELECT id FROM aif_locations WHERE code='main_warehouse'`);
 assert.equal(locations.length,1,'Location not unique');
 const args=[locations[0].id,day,actor,cutoff];
 const [sales]=await q(`SELECT COALESCE(sum(s.subtotal),0) gross,
     COALESCE(sum(s.discount_total),0) discount,COALESCE(sum(s.total),0) net
   FROM aif_shop_sales s WHERE s.location_id=$1 AND s.status='completed' AND s.sale_type<>'credit'
   AND ${period('s.sold_at')} AND ${actorFilter('s.actor')}`,args);
 const [exchanges]=await q(`SELECT COALESCE(sum(e.difference),0)::numeric AS difference,
     ${select}
   FROM aif_shop_exchanges e JOIN aif_shop_sales source_sale ON source_sale.id=e.source_sale_id
   ${joins}
   WHERE e.location_id=$1 AND e.status='completed' AND source_sale.sale_type<>'credit'
     AND ${period('e.created_at')} AND ${actorFilter('e.actor')}`,args);
 const result=report(exchanges.exchange_price_rows);
 console.log('----- SOURCE RECEIPTS AND DISCOUNT DELTA -----');
 console.table(result.details);
 if(result.warnings.length) console.table(result.warnings);
 assert.equal(result.warnings.length,0,'Unverified historical price; inspect before accepting the report');
 const previousGross=cents(sales.gross)+cents(exchanges.difference);
 const previousDiscount=cents(sales.discount);
 const correctedGross=previousGross+cents(result.delta);
 const correctedDiscount=previousDiscount+cents(result.delta);
 const net=cents(sales.net)+cents(exchanges.difference);
 // No late-credit payments or seller transfers were present in the input audit.
 // These are independently checked; do not claim a matching historical snapshot otherwise.
 const payments=await q(`SELECT method,sum(amount) amount FROM (
   SELECT p.method,p.amount FROM aif_shop_sale_payments p
   JOIN aif_shop_sales s ON s.id=p.sale_id
   WHERE s.location_id=$1 AND s.status='completed' AND p.customer_payment_id IS NULL
     AND p.method<>'credit' AND ${period('p.paid_at')} AND ${actorFilter('p.actor')}
   UNION ALL
   SELECT es.method,CASE WHEN es.direction='in' THEN es.amount ELSE -es.amount END
   FROM aif_shop_exchange_settlements es JOIN aif_shop_exchanges e ON e.id=es.exchange_id AND e.status='completed'
   WHERE es.location_id=$1 AND ${period('es.created_at')} AND ${actorFilter('es.actor')}
 ) payment_rows GROUP BY method ORDER BY method`,args);
 const pay=new Map(payments.map(p=>[p.method,cents(p.amount)]));
 const [extra]=await q(`SELECT
   (SELECT count(*)::int FROM aif_shop_customer_payments cp WHERE cp.location_id=$1
       AND ${period('cp.paid_at')} AND ${actorFilter('cp.actor')}) AS late_payments,
   (SELECT count(*)::int FROM aif_shop_seller_transfers t WHERE t.location_id=$1 AND t.status='accepted'
       AND ${period('t.sold_at')} AND (${actorFilter('t.from_actor')} OR ${actorFilter('t.to_actor')} OR ${actorFilter('t.payment_actor')})) AS transfers`,args);
 const values=[
   {field:'Gross',before:money(previousGross),after:money(correctedGross),expected:5909.50},
   {field:'Discount',before:money(previousDiscount),after:money(correctedDiscount),expected:320.22},
   {field:'Net',before:money(net),after:money(net),expected:5589.28},
   {field:'Cash',before:money(pay.get('cash')||0),after:money(pay.get('cash')||0),expected:1833.74},
   {field:'Card',before:money(pay.get('card')||0),after:money(pay.get('card')||0),expected:3755.54},
 ];
 console.table(values);
 assert.equal(correctedGross-correctedDiscount,net,'Corrected gross minus discount must equal net');
 assert.equal(previousGross-previousDiscount,net,'Original audit identity must still hold');
 assert.equal(extra.late_payments,0,'Historical snapshot has additional late payments');
 assert.equal(extra.transfers,0,'Historical snapshot has additional seller transfers');
 assert.equal(previousGross,591700,'Historical gross changed');
 assert.equal(previousDiscount,32772,'Historical discount changed');
 assert.equal(cents(result.delta),-750,'Expected -7.50 adjustment');
 for (const row of values) assert.equal(cents(row.after),cents(row.expected),row.field+' differs from supplied capture');
 await db.query('ROLLBACK');
 console.log('PREFLIGHT OK - HISTORICAL CAPTURE MATCHES; NO DATA MODIFICATION');
} catch(e){
 try{await db.query('ROLLBACK')}catch{}
 console.error('PREFLIGHT FAILED:',e.code||'',e.message);
 process.exitCode=1;
} finally {await db.end();}
