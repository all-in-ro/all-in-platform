import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Runs the actual report handlers, without starting Express, Shopify workers,
// authentication, or schema initializers. Default mode is DB-free. --live runs
// SELECTs inside a REPEATABLE READ READ ONLY transaction, always rolled back.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const src=fs.readFileSync(path.join(root,'api/routes/aif.js'),'utf8');
const admin=fs.readFileSync(path.join(root,'api/routes/aif/adminShopOverview.js'),'utf8');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
let actor='Grunesz Monika';
const location={id:'demo',code:'main_warehouse',name:'Csikszereda'};
const part=(a,b)=>{const i=src.indexOf(a), j=src.indexOf(b,i+a.length);if(i<0||j<=i)throw new Error('Missing source anchor: '+a);return src.slice(i,j);};
const code=[
 part('// AIF_DAILY_CREDIT_HISTORY_BEGIN_20261022','// AIF_DAILY_CREDIT_HISTORY_END_20261022'),
 part('// AIF_SETTLED_GROSS_DISCOUNT_BEGIN_20261022','// AIF_SETTLED_GROSS_DISCOUNT_END_20261022'),
 part('// AIF_EXCHANGE_DISCOUNT_REPORT_V1_BEGIN','// AIF_EXCHANGE_DISCOUNT_REPORT_V1_END'),
 part('  function aifBucharestIsoDate(','  const AIF_SHOP_LOCATION_ALIASES'),
 part('  function aifRoundMoney(value) {','  function aifRoundMoneyUp('),
 part('  function aifEmployeeKey(value) {','  function aifShopIdForLocationCode('),
 part('  const aifSellerTransferEmployee =','  const aifSellerTransferMoney ='),
 part('  const AIF_SELLER_TRANSFER_SELECT =','  // Historical corrections are REPORT ATTRIBUTION ONLY.'),
 part('  async function aifAcceptedSellerTransfers(','  // Transfers appear as approvals, not as new sales'),
 part('  async function aifShopDayBounds(','  // A napzárás olvasási előnézete'),
 part('  function aifEmptyShiftPayments() {','  function aifShiftHandoverResponse('),
 part('  router.get("/shop-operations/daily-summary",','  // SMS, érdeklődési profil és kupon:'),
 `({snapshot:aifShopShiftSnapshot,report:aifExchangeDiscountReport,select:AIF_EXCHANGE_DISCOUNT_REPORT_SELECT,joins:AIF_EXCHANGE_DISCOUNT_REPORT_JOINS,
 aifBuildDailyCreditHistory,aifReadSettledGrossDiscounts,aifMapShopSummary,aifPaymentMethodLabel,aifNumber,aifBucharestIsoDate,aifValidIsoDate,aifInclusiveDayCount,aifShiftIsoDate,aifShopDayBounds})`
].join('\n');
const noOp=async()=>{};
const string=v=>String(v??'').trim();
const key=v=>string(v).toLowerCase();
const round=v=>Math.round((Number(v)+Number.EPSILON)*100)/100;
const localDay=v=>v instanceof Date?new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit'}).format(v):String(v).slice(0,10);
function mockRouter(){const routes=new Map();return {routes,get(name,...handlers){routes.set(name,handlers.at(-1));}};}
function makeHarness(db,loc,{cashCardSql=()=> 'NULL::jsonb',creditJoins=()=> '/* mocked credit joins */'}={}) {
 const router=mockRouter();
 const env={pool:db,router,requireAuthed:noOp,text:string,normCode:key,actorFrom:req=>req.session.actor,
 ensureAifShopSalesSchema:noOp,ensureAifVoucherFinanceSchema:noOp,ensureAifSellerTransferSchema:noOp,
 aifResolveShopLocation:async()=>loc,aifCashCardAggregateSql:cashCardSql,console};
 const h=vm.runInNewContext(code,env,{timeout:3000});
 const adRouter=mockRouter();
 // Only the schema initialization is suppressed in the extracted admin handler.
 // No real migrations or inserts are allowed even in the live test.
 const init='await ensureRetailBookSchema();';
 assert.equal(admin.split(init).length,2,'Admin schema initialization anchor');
 const adCode=admin.replace(/^import .*;\s*$/gm,'').replace(/export default function /g,'function ').replace(/export function /g,'function ').replace(init,'/* schema init suppressed: read-only report test */')+'\ncreateAifAdminShopOverviewRouter';
 const create=vm.runInNewContext(adCode,{express:{Router:()=>adRouter},creditSettlementStatisticsJoins:creditJoins,aifCashCardAggregateSql:cashCardSql,console},{timeout:3000});
 create({...h,pool:db,requireAdminOrSecret:noOp,ensureAifShopSalesSchema:noOp,ensureAifSellerTransferSchema:noOp,
 text:string,normCode:key,aifExchangeDiscountReport:h.report,AIF_EXCHANGE_DISCOUNT_REPORT_SELECT:h.select,AIF_EXCHANGE_DISCOUNT_REPORT_JOINS:h.joins});
 async function invoke(fn,query){let status=200,body;const res={status(n){status=n;return this;},json(v){body=v;return v;}};await fn({query,session:{role:'shop',actor}},res);assert.equal(status,200,body?.error);assert.equal(body?.ok,true);return body;}
 return { ...h,daily:(date)=>invoke(router.routes.get('/shop-operations/daily-summary'),{date,employee:actor,location:loc.code}),
 overview:(date,employee=actor)=>invoke(adRouter.routes.get('/overview'),{location:loc.code,from:date,to:date,employee})};
}
const mk=(id,credit,price,qty,lines=[],extra={})=>({exchange_number:id,source_sale_type:'sale',source_sale_status:'completed',report_date:'2026-12-04',report_actor:actor,returned_qty:qty,return_credit:credit,original_snapshot:{listPrice:price},replacement_lines:lines,...extra});
const line=(price,net,qty=1)=>({quantity:qty,unit_price:net/qty,line_total:net,discount:{listPrice:price}});
const d4=mk('VC/CIUC/2026/000050',142.5,75,2,[],{refund_only:true});
const d9=mk('VC/CIUC/2026/000056',199.5,199.5,1,[line(775,736.25)],{report_date:'2026-12-09'});
const d5a=mk('VC/CIUC/2026/000051',246.52,259.5,1,[line(259.5,249.5)],{report_date:'2026-12-05',refund_only:false});
const d5b=mk('VC/CIUC/2026/000052',550.52,579.5,1,[line(649.5,649.5)],{report_date:'2026-12-05',refund_only:false});
const cases={
 '2026-12-04':{saleGross:6059.5,saleDisc:327.72,salesNet:5731.78,exNet:-142.5,settled:0,settledDisc:0,cash:1976.24,card:3755.54,rows:[mk('049',269.5,269.5,1,[line(269.5,269.5)]),d4],gross:5909.5,discount:320.22,net:5589.28,adjust:-7.5,transactions:21,items:36,credit:109.5},
 '2026-12-09':{saleGross:822.5,saleDisc:110.95,salesNet:711.55,exNet:536.75,settled:350.56,settledDisc:18.44,cash:711.55,card:0,rows:[mk('054',369.5,369.5,1,[],{report_date:'2026-12-09'}),mk('055',139.5,139.5,1,[],{report_date:'2026-12-09'}),d9],gross:1728.25,discount:129.39,net:1598.86,adjust:0,transactions:8,items:6,credit:1638.5}
};
// December 5: restore the V2 discount convention. The recorded cash+card
// total is 3721.20; the handwritten net and gross are both 2.98 lower.
// This is not a permission to rewrite the recorded payment.
cases['2026-12-05']={saleGross:3670,saleDisc:50.76,salesNet:3619.24,exNet:101.96,settled:0,settledDisc:0,cash:1439.74,card:2179.50,rows:[d5a,d5b],gross:3771.96,discount:50.76,net:3721.20,adjust:0,transactions:19,items:26,credit:0};
const blank={saleGross:0,saleDisc:0,salesNet:0,exNet:0,settled:0,settledDisc:0,cash:0,card:0,rows:[],gross:0,discount:0,net:0,adjust:0,transactions:0,items:0,credit:0};
function fixtureDb(fixtures=cases){return {query:async(sql,args=[])=>{
 const s=sql.replace(/\s+/g,' '), day=localDay(args[1]), f=fixtures[day]||blank;
 const base={revenue:f.salesNet,sales_before_discount:f.saleGross,discount_total:f.saleDisc,paid_total:f.salesNet,transactions:Math.max(0,f.transactions-f.rows.length),items_sold:f.items,unpaid_total:0};
 const ex={revenue:f.exNet,sales_before_discount:f.exNet,discount_total:0,paid_total:f.exNet,transactions:f.rows.length,items_sold:0,exchange_price_rows:f.rows};
 const result=rows=>({rows,rowCount:rows.length});
 if(s.includes('AS day_start')&&s.includes('AS day_end')){const t=Date.parse(args[0]+'T00:00:00+02:00');return result([{day_start:new Date(t),day_end:new Date(t+86400000)}]);}
 if(s.includes('FROM aif_locations')&&s.includes('WHERE id::text=$1 OR code=$1'))return result([location]);
 if(s.includes('AS exchange_price_rows'))return result([ex]);
 if(s.includes('AS sales_before_discount')&&s.includes('filtered_sales'))return result([base]);
 if(s.includes('WITH eligible_receipts AS'))return result(f.settledDisc?[{date:day,actor,discount_total:f.settledDisc}]:[]);
 if(s.includes('WITH paid AS'))return result([{method:'cash',amount:f.cash},{method:'card',amount:f.card},{method:'credit',amount:f.credit}]);
 if(s.includes('sum(customer_payment_amount)'))return result([{method:'cash',amount:round(f.cash+f.settled+f.exNet),customer_payment_amount:f.settled},{method:'card',amount:f.card}]);
 if(s.includes('SELECT cp.method, COALESCE(sum(cp.amount)'))return result(f.settled?[{method:'cash',amount:f.settled,transactions:1}]:[]);
 if(s.includes('FROM aif_shop_exchange_settlements es')&&s.includes('GROUP BY es.method'))return result(f.exNet?[{method:'cash',amount:f.exNet,transactions:1}]:[]);
 if(s.includes('exchange_days AS'))return result([{date:day,discount_total:0,revenue:f.exNet,transactions:f.rows.length,items_sold:0}]);
 if(s.includes('days AS')&&s.includes('generate_series'))return result([{date:day,discount_total:f.saleDisc,transactions:base.transactions,items_sold:f.items}]);
 if(s.includes('AS actor, COALESCE(sum(fs.total)'))return result([{...base,actor}]);
 if(s.includes('AS actor, COALESCE(sum(e.difference)'))return result([{...ex,actor}]);
 if(s.includes('FROM aif_shop_sale_payments p')&&s.includes('GROUP BY p.method')&&!s.includes('WITH'))return result([{method:'cash',amount:round(f.cash+f.settled)},{method:'card',amount:f.card}]);
 if(s.includes('GROUP BY COALESCE(NULLIF(btrim(p.actor'))return result([{actor,revenue:round(f.salesNet+f.settled)}]);
 if(s.includes('AS date, to_char(')&&s.includes('GROUP BY (p.paid_at'))return result([{date:day,revenue:round(f.salesNet+f.settled)}]);
 assert.match(s.trim(),/^(SELECT|WITH)\b/i,'No writes in report mock');return result([]);
}};}
let count=0;
function eq(a,b,msg){assert.equal(a,b,msg);count++;}
function moneyEq(a,b,msg){eq(round(a),round(b),msg);}
async function verify(h,date,f,{adminChecks=true,live=false}={}){
 const bounds=await h.aifShopDayBounds(h.db||dbMock,date);
 const shift=await h.snapshot(h.db||dbMock,{locationId:h.locId||location.id,fromAt:bounds.start,toAt:bounds.end,actor});
 const daily=(await h.daily(date)).summary;
 const overview=adminChecks?await h.overview(date):null;
 console.table([{date,brutto:shift.salesBeforeDiscount,kedvezmeny:shift.discountTotal,bevetel:shift.collectedTotal,korrekcio:shift.exchangeDiscountAdjustment,foenok:overview?.summary.salesBeforeDiscount,napi:daily.salesBeforeDiscount}]);
 if(live)console.table(shift.payments.map(p=>({method:p.method,amount:p.amount,exchange:p.exchangeAmount})));
 for(const [name,r,net] of [['shift',shift,shift.collectedTotal],['daily',daily,daily.collectedTotal],...(overview?[['admin',overview.summary,overview.summary.revenue]]:[])]){
  moneyEq(r.salesBeforeDiscount,f.gross,date+' '+name+' gross');moneyEq(r.discountTotal,f.discount,date+' '+name+' discount');moneyEq(net,f.net,date+' '+name+' receipts');moneyEq(r.exchangeDiscountAdjustment,f.adjust,date+' '+name+' adjustment');eq(r.exchangeDiscountWarningCount,0,date+' '+name+' warnings');
  moneyEq(r.salesBeforeDiscount-r.discountTotal,net,date+' '+name+' reconciliation');
 }
 for(const method of ['cash','card'])moneyEq(shift.payments.find(p=>p.method===method).amount,method==='cash'?f.cash+f.settled+f.exNet:f.card,date+' '+method+' unchanged');
 if(overview){
  const trend=overview.trend.find(p=>p.date===date);eq(Boolean(trend),true,date+' trend exists');moneyEq(trend.discountTotal,f.discount,date+' trend');
  const emp=overview.employees.find(p=>key(p.actor)===key(actor));eq(Boolean(emp),true,date+' employee exists');moneyEq(emp.discountTotal,f.discount,date+' employee');
 }

}
const dbMock=fixtureDb();
const mock=makeHarness(dbMock,location);
const report=mock.report;
const checks=[
 [[],0,0],[[d4],-7.5,-7.5],[[d9],0,38.75],[[d4,d9],-7.5,31.25],
 [[d5a,d5b],0,-31.96],
 [[mk('both',90,100,1,[line(150,120)])],0,20],
 [[mk('chain',90,100,1,[],{source_exchange_line_id:'old',chain_discount:{listPrice:100},refund_only:true})],0,-10],
 [[mk('chain legacy',90,100,1,[],{original_snapshot:{sourceKind:'exchange_line'},chain_unit_price:90,refund_only:true})],0,0],
 [[mk('credit',90,100,1,[],{source_sale_type:'credit',refund_only:true})],0,-10],
 [[mk('reservation',90,100,1,[],{source_sale_type:'reservation',refund_only:true})],-10,-10],
 [[mk('cancelled',90,100,1,[],{source_sale_status:'cancelled',refund_only:true})],0,-10],
 [[mk('part1',71.25,75,1,[],{refund_only:true}),mk('part2',71.25,75,1,[],{refund_only:true})],-7.5,-7.5],
 [[mk('zero refund',0,10,1)],0,-10],[[mk('no discount',75,75,1,[],{refund_only:true})],0,0],
 // Actual audited older exchange discounts (not pure cash refunds).
 [[mk('000028',90.25,95,1)],0,-4.75],
 [[mk('000027',94.53,99.5,1,[line(169.25,169.25)])],0,-4.97],
 [[mk('000032',95.53,99.5,1,[line(99.5,95.53)])],0,0],
 [[mk('000035',96.05,99.5,1,[line(110,110)])],0,-3.45],
 [[mk('000041',189.53,199.5,1,[line(135,270,2)])],0,-9.97],
 [[mk('000048',213.75,225,1,[line(259.5,259.5)])],0,-11.25],
 [[mk('KEZDI-000061',679.25,715,1)],0,-35.75],
 // No replacement on a secondary row does not establish a pure refund.
 [[mk('secondary',90,100,1,[],{refund_only:false})],0,-10],
];
for(const [rows,want,detail] of checks){const r=report(rows);moneyEq(r.reportAdjustment,want,'report adjustment');moneyEq(r.delta,detail,'full detail stays intact');eq(r.warnings.length,0,'valid pricing');}
const invalid=report([mk('bad',100,75,1)]);eq(invalid.reportAdjustment,0,'invalid source no estimate');eq(invalid.warnings.length,1,'invalid source flagged');
for(const [date,f] of Object.entries(cases))await verify(mock,date,f);
// Previous-period admin cards must also apply the correction (Dec 5 uses Dec 4).
const prev=(await mock.overview('2026-12-05')).previousSummary;
moneyEq(prev.salesBeforeDiscount,5909.5,'previous gross');moneyEq(prev.discountTotal,320.22,'previous discount');
for(const [date,f] of Object.entries(cases)){
 const overview=await mock.overview(date,'');
 moneyEq(overview.summary.salesBeforeDiscount,f.gross,'whole-shop fixture gross');
 moneyEq(overview.summary.discountTotal,f.discount,'whole-shop fixture discount');
 const bounds=await mock.aifShopDayBounds(dbMock,date);
 const all=await mock.snapshot(dbMock,{locationId:location.id,fromAt:bounds.start,toAt:bounds.end});
 moneyEq(all.salesBeforeDiscount,f.gross,'whole-shop shift fixture gross');
 moneyEq(all.collectedTotal,f.net,'whole-shop shift fixture receipt');
}
console.log(`SELFTEST OK: ${count} assertions. Actual extracted report handlers, mocked SELECTs; no DB writes.`);
console.log('aif.js SHA256:',sha(src));console.log('adminShopOverview.js SHA256:',sha(admin));
if(process.argv.includes('--live')){
 const {default:pg}=await import('pg');
 const {aifCashCardAggregateSql:cashCardSql}=await import('../api/routes/aif/cashCardPayment.js');
 const {creditSettlementStatisticsJoins:creditJoins}=await import('../api/routes/aif/creditSettlementStatistics.js');
 const client=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000});
 try{
  await client.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await client.query("SET LOCAL statement_timeout='20s'");
  // Queue queries on one read-only client to avoid parallel client.query warnings.
  let tail=Promise.resolve();const db={query(sql,args){assert.match(sql.trim(),/^(SELECT|WITH)\b/i,'Only SELECT queries in live test');const task=tail.then(()=>client.query(sql,args));tail=task.catch(()=>{});return task;}};
  const loc=(await db.query("SELECT id,code,name FROM aif_locations WHERE code='main_warehouse'")).rows;assert.equal(loc.length,1,'Location');
  const h=makeHarness(db,loc[0],{cashCardSql,creditJoins});h.db=db;h.locId=loc[0].id;
  const failures=[];
  // One aggregate query per shop: review every historic exchange, without
  // re-running every daily report. The live SQL classifies whole refund batches.
  const physical=(await db.query(`SELECT id,code FROM aif_locations
    WHERE code IN ('main_warehouse','magazin_targu_secuiesc') ORDER BY code`)).rows;
  for(const shop of physical){
    const result=await db.query(`SELECT count(*)::int AS events, ${h.select}
      FROM aif_shop_exchanges e JOIN aif_shop_sales source_sale ON source_sale.id=e.source_sale_id
      ${h.joins}
      WHERE e.location_id=$1 AND e.status='completed'`,[shop.id]);
    const r=h.report(result.rows[0].exchange_price_rows);
    console.log('EXCHANGE IMPACT:',shop.code,'events:',result.rows[0].events,'warnings:',r.warnings.length);
    console.table(r.details.filter(d=>d.reportAdjustment!==0).map(d=>({date:d.date,actor:d.actor,exchange:d.exchange,adjustment:d.reportAdjustment})));
    const expected=shop.code==='main_warehouse'?'VC/CIUC/2026/000050':null;
    if(expected){const known=r.details.find(d=>d.exchange===expected);
      if(!known||round(known.reportAdjustment)!==-7.5)failures.push('Known cash refund missing: '+expected);}
    for(const d of r.details.filter(d=>d.replacementDiscount>0)){
      if(d.reportAdjustment!==0)failures.push('Unexpected exchange adjustment: '+d.exchange);
    }
  }
  for(const [date,f] of Object.entries(cases)){
   try{actor=date==='2026-12-05'?'Kopacz Melinda':'Grunesz Monika';await verify(h,date,f,{live:true});}catch(error){failures.push(date+': '+error.message);console.error(failures.at(-1));}
  }
  if(failures.length){console.error('LIVE REGRESSION CHECK FAILED:',failures);process.exitCode=1;}
  else console.log('LIVE READ ONLY OK');
 }finally{await client.query('ROLLBACK').catch(()=>{});await client.end();}
}
