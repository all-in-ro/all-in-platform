// Read-only live DB check. Does not call the fulfillment endpoint, insert sales or lock stock.
import pg from 'pg';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,
  options:'-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=1500'});
const source=fs.readFileSync('api/routes/aif/shopReservations.js','utf8');
const start=source.indexOf('  const reservationMaxCents');
const end=source.indexOf('  async function allocateReservationNumber',start);
const required={
 aif_shop_sales:['subtotal','discount_total','extra_discount_amount','total','paid_total','balance_due','raw','client_request_id'],
 aif_shop_sale_lines:['quantity','list_price','unit_price','discount_amount','discount_percent','extra_discount_amount','line_total','raw'],
 aif_shop_sale_payments:['sale_id','method','amount','actor'],
 aif_shop_reservations:['id','status','location_id','raw','fulfilled_sale_id'],
 aif_shop_reservation_lines:['id','reservation_id','variant_id','quantity','unit_price_snapshot'],
 aif_stock:['location_id','variant_id','qty','reserved_qty']
};
try{
 if(start<0||end<=start||!source.includes('router.post("/:id/fulfill-priced"'))throw new Error('V1 backend not found');
 const helpers=vm.runInThisContext('(function(){'+source.slice(start,end)+';return {reservationPricePlan,reservationLinePrice};})()');
 await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 const readonly=(await db.query('SHOW transaction_read_only')).rows[0];
 if(readonly.transaction_read_only!=='on')throw new Error('Read-only mode required');
 console.log('===== AIF RESERVATION DISCOUNT V1 - READ ONLY =====');
 console.log('Backend SHA256:',createHash('sha256').update(source).digest('hex'));
 const columns=(await db.query(`SELECT table_name,column_name FROM information_schema.columns
   WHERE table_schema=current_schema() AND table_name=ANY($1::text[])`,[Object.keys(required)])).rows;
 const colset=new Set(columns.map(c=>`${c.table_name}.${c.column_name}`));
 const missing=Object.entries(required).flatMap(([table,names])=>names.filter(n=>!colset.has(`${table}.${n}`)).map(n=>`${table}.${n}`));
 if(missing.length)throw new Error('Missing DB columns: '+missing.join(', '));
 console.log('SCHEMA OK: all existing monetary and reservation columns found; no new migration needed.');
 const rows=(await db.query(`SELECT r.id AS reservation_id,r.reservation_number,l.name AS location,
   rl.id,rl.variant_id,rl.quantity,rl.unit_price_snapshot,
   s.qty AS stock_qty,s.reserved_qty
   FROM aif_shop_reservations r
   JOIN aif_locations l ON l.id=r.location_id
   LEFT JOIN aif_shop_reservation_lines rl ON rl.reservation_id=r.id
   LEFT JOIN aif_stock s ON s.location_id=r.location_id AND s.variant_id=rl.variant_id
   WHERE r.status='active' ORDER BY r.id,rl.line_no`)).rows;
 const groups=new Map();
 for(const row of rows){const g=groups.get(row.reservation_id)||{name:row.location,document:row.reservation_number,lines:[]};if(row.id)g.lines.push(row);groups.set(row.reservation_id,g)}
 const stats=new Map();const issues=[];
 for(const g of groups.values()){
   const stat=stats.get(g.name)||{location:g.name,reservations:0,lines:0,priceTests:0,stockWarnings:0};stat.reservations++;stat.lines+=g.lines.length;
   try{
     if(!g.lines.length)throw new Error('No lines');
     const legacy=helpers.reservationPricePlan(g.lines,undefined);
     if(legacy.total!==legacy.subtotal||legacy.discountTotal!==0)throw new Error('Undiscounted price changed');
     for(const mode of ['percent','amount']){
       const choices=g.lines.map(line=>({lineId:String(line.id),quantity:Number(line.quantity),expectedListPrice:Number(line.unit_price_snapshot),mode,value:mode==='percent'?5:Math.min(7.5,Number(line.unit_price_snapshot))}));
       const totalCents=g.lines.reduce((sum,line,i)=>sum+Math.round(helpers.reservationLinePrice(line,choices[i]).lineTotal*100),0);
       const plan=helpers.reservationPricePlan(g.lines,{version:1,lines:choices,expectedTotal:totalCents/100});
       if(Math.round((plan.total+plan.discountTotal)*100)!==Math.round(plan.subtotal*100)||plan.total>plan.subtotal)throw new Error('Totals not reconciled');
       stat.priceTests++;
     }
   }catch(e){issues.push({document:g.document,issue:e.message})}
   for(const line of g.lines)if(Number(line.stock_qty||0)<Number(line.quantity)||Number(line.reserved_qty||0)<Number(line.quantity))stat.stockWarnings++;
   stats.set(g.name,stat);
 }
 console.table([...stats.values()]);
 if(issues.length){console.table(issues);throw new Error('Existing reservation data requires review. No writes performed.');}
 console.log('PRICE PLANS OK - active records checked without sale or stock writes. Stock warnings, if any, are pre-existing diagnostic findings.');
 await db.query('ROLLBACK');
 console.log('PREFLIGHT OK - NO DATA MODIFICATION');
}catch(e){try{await db.query('ROLLBACK')}catch{};console.error('PREFLIGHT FAILED:',e.code||'',e.message);process.exitCode=1;}
finally{await db.end()}
