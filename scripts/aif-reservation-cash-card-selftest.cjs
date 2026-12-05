/* AIF reservation discount V1: tests the actual route with an in-memory SQL recorder.
   No DB connection or production mutation. Run from repository root.
   --frontend also tests the actual TS preview and API request using TypeScript. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
let count = 0;
function eq(actual, expected, message) { assert.deepEqual(actual, expected, message); count++; }
function ok(value, message) { assert.ok(value, message); count++; }
const source = fs.readFileSync('api/routes/aif/shopReservations.js', 'utf8');
const routes = new Map();
const express = {Router:()=>Object.fromEntries(['get','post','patch','delete'].map(method=>[method,(route,...handlers)=>routes.set(method+':'+route, handlers.at(-1))]))};
// Only the import is substituted; the real router and pricing functions run.
const factory = vm.runInThisContext('(function(express){'+source.replace(/^import express from "express";\s*/, '').replace('export default function createAifShopReservationsRouter','function createAifShopReservationsRouter')+'\nreturn createAifShopReservationsRouter;})')(express);
const location={id:'loc-ciuc',code:'main_warehouse',name:'Csíkszereda'};
const baseLines=[{id:'line-a',variant_id:'va',quantity:2,unit_price_snapshot:'79.50',product_title:'4F felső',barcode:'5905700728054',brand_name:'4F',size:'XXL'}, {id:'line-b',variant_id:'vb',quantity:3,unit_price_snapshot:'100.00',product_title:'Teszt nadrág',brand_name:'UA'}];
const baseReservation={id:'r-1',reservation_number:'FL/CIUC/2026/TEST',status:'active',customer_id:'customer-1',customer_name:'Teszt kliens',created_by:'Foglaló',note:null,raw:{source:'shop_reserved_module'}};
const pricing={version:1,lines:[{lineId:'line-a',quantity:2,expectedListPrice:79.5,mode:'percent',value:5},{lineId:'line-b',quantity:3,expectedListPrice:100,mode:'amount',value:7.25}],expectedTotal:429.31};
const round=v=>Math.round((Number(v||0)+Number.EPSILON)*100)/100;
function createHarness(opts={}) {
  const calls=[],moves=[],sales=[],saleLines=[],payments=[],updates=[],events=[];
  const lines=structuredClone(opts.lines || baseLines), reservation={...baseReservation,...opts.reservation};
  const stock=lines.map(l=>({variant_id:l.variant_id,qty:l.quantity+2,reserved_qty:l.quantity,buy_price:'30.00'}));
  if(opts.badStock) stock[0].reserved_qty=0;
  const one=rows=>({rows,rowCount:rows.length});
  const client={release(){calls.push('RELEASE')}, async query(sql,args=[]){
    const q=sql.replace(/\s+/g,' ').trim(); calls.push(q);
    if(['BEGIN','COMMIT','ROLLBACK'].includes(q)||q.includes('pg_advisory_xact_lock'))return one([]);
    if(q.startsWith('SELECT id FROM aif_shop_sales WHERE client_request_id'))return one(sales.filter(s=>s.client_request_id===args[0]).map(s=>({id:s.id})));
    if(q.startsWith('SELECT * FROM aif_shop_reservations WHERE id::text'))return one(args[0]===reservation.id&&args[1]===location.id?[reservation]:[]);
    if(q.startsWith('SELECT * FROM aif_shop_reservation_lines WHERE reservation_id'))return one(lines);
    if(q.startsWith('SELECT * FROM aif_shop_customers'))return one(opts.badCustomer?[]:[{id:args[0],full_name:'Új kliens'}]);
    if(q.startsWith('UPDATE aif_shop_reservations SET customer_id')){updates.push({q,args});return one([])}
    if(q.startsWith('SELECT s.location_id,s.variant_id,s.qty,s.reserved_qty,v.buy_price'))return one(stock);
    if(q.startsWith('INSERT INTO aif_shop_sales (')){
      eq(args.length,17,'sale insert bind count');
      ok(q.includes('subtotal,discount_total,extra_discount_amount,total,paid_total,balance_due'));
      ok(q.includes("$7,$8,$9,$10,$11,$12,'RON',$13,$14,$15,$16,$17::jsonb"));
      const [sale_number,location_id,customer_id,sale_type,payment_status,actor,subtotal,discount_total,extra_discount_amount,total,paid_total,balance_due,customer_name,customer_phone,note,client_request_id,raw]=args;
      const sale={id:'sale-'+(sales.length+1),status:'completed',sale_number,location_id,customer_id,sale_type,payment_status,actor,subtotal,discount_total,extra_discount_amount,total,paid_total,balance_due,customer_name,customer_phone,note,client_request_id,raw:JSON.parse(raw)};
      sales.push(sale);return one([sale]);
    }
    if(q.startsWith('INSERT INTO aif_shop_sale_lines (')){
      eq(args.length,19,'sale line insert bind count');
      ok(q.includes('quantity,list_price,unit_price,discount_amount,discount_percent,extra_discount_amount,line_total,buy_price_snapshot'));
      ok(q.includes('$19::jsonb)'));
      const [sale_id,line_no,variant_id,quantity,list_price,unit_price,discount_amount,discount_percent,extra_discount_amount,line_total,buy_price_snapshot,product_title,product_code,barcode,brand_name,color_name,size,image_url,raw]=args;
      saleLines.push({sale_id,line_no,variant_id,quantity,list_price,unit_price,discount_amount,discount_percent,extra_discount_amount,line_total,buy_price_snapshot,product_title,product_code,barcode,brand_name,color_name,size,image_url,raw:JSON.parse(raw)});return one([]);
    }
    if(q.startsWith('UPDATE aif_stock SET qty=')){updates.push({q,args});return one([])}
    if(q.startsWith('INSERT INTO aif_shop_sale_payments')){
      if(opts.failSecondPayment && args[1]==='card' && payments.length===1)throw new Error('Second tender failed');
      payments.push(args);return one([])
    }
    if(q.startsWith('INSERT INTO aif_shop_sale_events')||q.startsWith('INSERT INTO aif_shop_reservation_events')){events.push({q,args});return one([])}
    if(q.startsWith("UPDATE aif_shop_reservations SET status='fulfilled'")){updates.push({q,args});reservation.status='fulfilled';return one([])}
    throw new Error('Unmocked SQL: '+q);
  }};
  const pool={connect:async()=>client,query:async(sql)=>{ok(/^\s*(CREATE|ALTER)\b/i.test(sql),'schema call in mock only');return one([])}};
  const router=factory({pool,requireAuthed:()=>{},ensureAifShopSalesSchema:async()=>{},aifResolveShopLocation:async(req,db,code)=>{if(code!==location.code)throw Object.assign(new Error('Forbidden'),{statusCode:403});return location},actorFrom:()=> 'Pénztáros',text:v=>String(v??'').trim(),normCode:v=>String(v??'').trim().toLowerCase(),aifNumber:v=>Number(v||0),aifRoundMoney:round,insertStockMovementSafe:async(c,m)=>{moves.push(m);return !opts.failLog},aifAssertNoPendingShopShiftHandover:async()=>{if(opts.pendingShift)throw Object.assign(new Error('Pending shift'),{statusCode:409})},aifAllocateShopSaleNumber:async()=> 'EL/CIUC/2026/TEST',aifLoadShopSaleResult:async(c,id)=>{
      const sale=sales.find(s=>s.id===id);if(!sale)return null;
      const rows=payments.filter(p=>p[0]===id&&JSON.parse(p[5]).cashCardPayment===true);
      if(sale.raw.paymentMethod==='cash_card' && !opts.badAggregate){
        sale.cash_card_payment={cash:round(rows.filter(p=>p[1]==='cash').reduce((n,p)=>n+p[2],0)),card:round(rows.filter(p=>p[1]==='card').reduce((n,p)=>n+p[2],0))};
      }
      return sale;
    },aifShopSaleResponse:(s,l,duplicate)=>({ok:true,duplicate,saleId:s.id,saleNumber:s.sale_number,subtotal:s.subtotal,discountTotal:s.discount_total,extraDiscountAmount:s.extra_discount_amount,total:s.total,paidTotal:s.paid_total,balanceDue:s.balance_due,paymentStatus:s.payment_status,saleType:s.sale_type,...(s.cash_card_payment?{cashCardPayment:s.cash_card_payment}:{})})});
  async function run(body={},route='/:id/fulfill-priced',id='r-1'){
    const handler=routes.get('post:'+route);let code=200,result;
    await handler({params:{id},body:{location:location.code,paymentMethod:'cash',idempotencyKey:'test-1',...body},get:()=>null},{status(n){code=n;return this},json(v){result=v;return this}});
    return {code,result};
  }
  return {run,calls,moves,sales,saleLines,payments,updates,events};
}
function verify(h,method,total=429.31){
  eq(h.sales.length,1);eq(h.sales[0].subtotal,459);eq(h.sales[0].total,total);
  eq(h.sales[0].discount_total,round(459-total));eq(h.sales[0].extra_discount_amount,21.75);eq(h.sales[0].actor,'Pénztáros');eq(h.sales[0].raw.reservedBy,'Foglaló');
  eq(h.saleLines.map(l=>[l.quantity,l.list_price,l.unit_price,l.discount_amount,l.discount_percent,l.extra_discount_amount,l.line_total]),[[2,79.5,75.53,7.94,5,0,151.06],[3,100,92.75,21.75,0,21.75,278.25]]);
  for(const l of h.saleLines){eq(round(l.unit_price*l.quantity),l.line_total);eq(round(l.list_price*l.quantity-l.line_total),l.discount_amount);eq(l.raw.discountCompositionVersion,1)}
  eq(h.moves.map(m=>[m.variantId,m.qtyDelta,m.qtyBefore,m.qtyAfter,m.actor]),[['va',-2,4,2,'Pénztáros'],['vb',-3,5,2,'Pénztáros']]);
  eq(h.updates.filter(x=>x.q.startsWith('UPDATE aif_stock')).map(x=>x.args.slice(1)),[['va',2,0],['vb',2,0]]);
  eq(h.payments.length,method==='credit'?0:method==='cash_card'?2:1);eq(h.sales[0].paid_total,method==='credit'?0:total);eq(h.sales[0].balance_due,method==='credit'?total:0);
  if(method!=='credit'&&method!=='cash_card')eq(h.payments[0].slice(1,4),[method,total,'Pénztáros']);
  const upd=h.updates.find(x=>x.q.includes("status='fulfilled'"));eq(JSON.parse(upd.args[3]).fulfillmentPricing,{version:1,subtotal:459,discountTotal:29.69,extraDiscountAmount:21.75,total:429.31,...(method==='cash_card'?{cashCardPayment:{cash:100,card:329.31}}:{})});
  eq(h.events.length,2);ok(h.calls.includes('COMMIT'));ok(!h.calls.includes('ROLLBACK'));
}
(async()=>{
  for(const method of ['cash','card','bank_transfer','credit']){
    const h=createHarness();const r=await h.run({paymentMethod:method,discountPricing:pricing});eq(r.code,200,JSON.stringify(r));eq(r.result.total,429.31);eq(r.result.discountPricingVersion,1);verify(h,method);
    const retry=await h.run({paymentMethod:method,discountPricing:pricing});eq(retry.code,200);eq(retry.result.duplicate,true);eq(h.sales.length,1);eq(h.moves.length,2);eq(h.payments.length,method==='credit'?0:1);
    const altered=structuredClone(pricing);altered.lines[0].value=10;eq((await h.run({paymentMethod:method,discountPricing:altered})).code,409);eq(h.sales.length,1);
    eq((await h.run({paymentMethod:method},'/:id/fulfill')).code,409);
  }
  const legacy=createHarness();eq((await legacy.run({},'/:id/fulfill')).code,200);eq(legacy.sales[0].total,459);eq(legacy.sales[0].discount_total,0);eq(legacy.payments[0][2],459);
  const oldRoute=createHarness();eq((await oldRoute.run({discountPricing:pricing},'/:id/fulfill')).code,400);eq(oldRoute.sales.length,0);
  const noPrice=createHarness();eq((await noPrice.run()).code,400);eq(noPrice.sales.length,0);
  const badCases=[
    p=>p.lines.pop(),p=>p.lines.push({...p.lines[0]}),p=>p.lines[1].lineId=p.lines[0].lineId,p=>p.lines[0].lineId='foreign',p=>p.lines[0].quantity=1,p=>p.lines[0].expectedListPrice=79.49,p=>p.expectedTotal=429.3,p=>p.lines[0].value=-1,p=>p.lines[0].value=100.01,p=>p.lines[1].value=100.01,p=>p.lines[0].value=5.555,p=>p.lines[0].value='5',p=>p.lines[0].mode='bogus',p=>p.lines[0]=null,p=>p.version=2,p=>p.expectedTotal='429.31',p=>p.lines[0].value=NaN,p=>p.lines[1].value=Infinity
  ];
  for(const mutate of badCases){const p=structuredClone(pricing);mutate(p);const h=createHarness();const r=await h.run({discountPricing:p});ok(r.code>=400&&r.code<500,JSON.stringify(r));eq(h.sales.length,0);eq(h.moves.length,0);eq(h.payments.length,0);}
  for(const opts of [{badStock:true},{pendingShift:true},{reservation:{status:'released'}},{lines:[baseLines[0],{...baseLines[1],variant_id:'va'}]}]){
    const h=createHarness(opts);const r=await h.run({discountPricing:pricing});eq(r.code,409);eq(h.sales.length,0);eq(h.moves.length,0);ok(h.calls.includes('ROLLBACK'));
  }
  const anonymous=createHarness({reservation:{customer_id:null}});eq((await anonymous.run({paymentMethod:'credit',discountPricing:pricing})).code,400);eq(anonymous.sales.length,0);
  const credit=createHarness({reservation:{customer_id:null}});eq((await credit.run({paymentMethod:'credit',customerId:'new-customer',discountPricing:pricing})).code,200);eq(credit.sales[0].customer_id,'new-customer');eq(credit.sales[0].balance_due,429.31);eq(credit.payments.length,0);
  const freePricing={...structuredClone(pricing),expectedTotal:0};freePricing.lines=freePricing.lines.map(l=>({...l,mode:'percent',value:100}));
  const free=createHarness();eq((await free.run({discountPricing:freePricing})).code,200);eq(free.sales[0].total,0);eq(free.sales[0].discount_total,459);eq(free.payments.length,0);
  const freeCredit=createHarness();eq((await freeCredit.run({discountPricing:freePricing,paymentMethod:'credit'})).code,400);eq(freeCredit.sales.length,0);
  const logFailure=createHarness({failLog:true});eq((await logFailure.run({discountPricing:pricing})).code,500);ok(logFailure.calls.includes('ROLLBACK'));ok(!logFailure.calls.includes('COMMIT'));
  const foreign=createHarness();eq((await foreign.run({discountPricing:pricing,location:'other-shop'})).code,403);eq(foreign.sales.length,0);
  // Mixed tender regression: real handler, actual SQL binds, recorded stock operations.
  const mix={paymentMethod:'cash_card',discountPricing:pricing,cashCardPayment:{cash:100,card:329.31}};
  const h=createHarness();const mixed=await h.run(mix);eq(mixed.code,200,JSON.stringify(mixed));
  eq(mixed.result.cashCardPayment,mix.cashCardPayment);verify(h,'cash_card');
  eq(h.sales[0].raw.paymentMethod,'cash_card');eq(h.sales[0].raw.cashCardPayment,mix.cashCardPayment);
  eq(h.payments.map(p=>p.slice(0,4)),[['sale-1','cash',100,'Pénztáros'],['sale-1','card',329.31,'Pénztáros']]);
  for(const p of h.payments){const raw=JSON.parse(p[5]);eq(raw.cashCardPayment,true);eq(raw.paidNow,true);eq(raw.isCredit,false);eq(raw.reservationId,'r-1');}
  for(const e of h.events)eq(JSON.parse(e.args.at(-1)).cashCardPayment,mix.cashCardPayment);
  const retried=await h.run(mix);eq(retried.code,200);eq(retried.result.duplicate,true);eq(retried.result.cashCardPayment,mix.cashCardPayment);eq(h.sales.length,1);eq(h.payments.length,2);eq(h.moves.length,2);
  eq((await h.run({...mix,cashCardPayment:{cash:101,card:328.31}})).code,409);eq(h.sales.length,1);eq(h.payments.length,2);
  eq((await h.run({...mix,paymentMethod:'card',cashCardPayment:undefined})).code,409);
  eq((await h.run({...mix,idempotencyKey:'new-key'})).code,409);eq(h.sales.length,1);
  for(const split of [undefined,null,{},[],{cash:0,card:429.31},{cash:429.31,card:0},{cash:-1,card:430.31},{cash:100,card:329.30},{cash:100,card:329.32},{cash:100,card:359},{cash:'100',card:329.31},{cash:100.001,card:329.309},{cash:NaN,card:329.31},{cash:Infinity,card:329.31},{cash:true,card:329.31}]){
    const b=createHarness();const r=await b.run({...mix,cashCardPayment:split});eq(r.code,400,JSON.stringify(r));eq(b.sales.length,0);eq(b.payments.length,0);eq(b.moves.length,0);
  }
  for(const method of ['cash','card','bank_transfer','credit']){const b=createHarness();eq((await b.run({...mix,paymentMethod:method})).code,400);eq(b.sales.length,0);}
  const legacyMix=createHarness();eq((await legacyMix.run({...mix,discountPricing:undefined},'/:id/fulfill')).code,400);eq(legacyMix.sales.length,0);
  for(const opts of [{badStock:true},{pendingShift:true},{reservation:{status:'released'}}]){const b=createHarness(opts);eq((await b.run(mix)).code,409);eq(b.sales.length,0);eq(b.payments.length,0);ok(b.calls.includes('ROLLBACK'));}
  for(const opts of [{failSecondPayment:true},{badAggregate:true}]){const b=createHarness(opts);eq((await b.run(mix)).code,500);ok(b.calls.includes('ROLLBACK'));ok(!b.calls.includes('COMMIT'));}
  const anonMix=createHarness({reservation:{customer_id:null}});eq((await anonMix.run(mix)).code,200);eq(anonMix.sales[0].customer_id,null);
  const zeroMix=createHarness();eq((await zeroMix.run({...mix,discountPricing:freePricing,cashCardPayment:{cash:.01,card:.01}})).code,400);eq(zeroMix.sales.length,0);
  const tinyLine={id:'tiny',variant_id:'va',quantity:1,unit_price_snapshot:'0.02'};
  const tinyPrice={version:1,lines:[{lineId:'tiny',quantity:1,expectedListPrice:.02,mode:'percent',value:0}],expectedTotal:.02};
  const tiny=createHarness({lines:[tinyLine]});eq((await tiny.run({...mix,discountPricing:tinyPrice,cashCardPayment:{cash:.01,card:.01}})).code,200);eq(tiny.payments.map(p=>p[2]),[.01,.01]);
  const tinyInvalid=createHarness({lines:[{...tinyLine,unit_price_snapshot:'0.01'}]});eq((await tinyInvalid.run({...mix,discountPricing:{...tinyPrice,expectedTotal:.01,lines:[{...tinyPrice.lines[0],expectedListPrice:.01}]},cashCardPayment:{cash:.01,card:.01}})).code,400);eq(tinyInvalid.sales.length,0);
  // Cross-check the ordinary POS rounding from the actual installed aif.js, if available.
  const main='api/routes/aif.js';
  const priceHelper=source.slice(source.indexOf('  const reservationMaxCents'),source.indexOf('  async function allocateReservationNumber'));
  const backend=vm.runInThisContext('(function(){'+priceHelper+';return {reservationLinePrice,reservationPricePlan};})()');
  if(fs.existsSync(main)){
    const mainSrc=fs.readFileSync(main,'utf8');
    const start=mainSrc.indexOf('  function aifRoundMoney(value)');const end=mainSrc.indexOf('  function aifAllocateExtraDiscountCents',start);
    ok(start>=0&&end>start,'ordinary POS rounding helpers');
    const normal=vm.runInThisContext('(function(){'+mainSrc.slice(start,end)+';return aifDiscountedUnitPrice;})()');
    for(const price of [0,0.01,0.03,1,39.5,79.5,109.5,249.5,999.99])for(const value of [0,0.01,2.5,5,10,12.34,20,99.99,100]){
      eq(backend.reservationLinePrice({quantity:1,unit_price_snapshot:price},{mode:'percent',value}).unitPrice,normal(price,value)+0,`POS ${price} ${value}%`);
    }
  } else console.log('Normal POS comparison skipped: aif.js not present (copy only of patched files).');
  if(process.argv.includes('--frontend')){
    let ts;try{ts=require('typescript')}catch{try{ts=require(path.join(require('node:child_process').execSync('npm root -g',{encoding:'utf8'}).trim(),'typescript'))}catch{throw new Error('Frontend testhez TypeScript szükséges.')}}
    const tsx=fs.readFileSync('src/pages/AllInShopReservations.tsx','utf8');
    const opts={compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true};
    const compiled=ts.transpileModule(tsx,opts);eq(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
    const previewText=tsx.slice(tsx.indexOf('type DiscountDraft'),tsx.indexOf('const PAYMENT_OPTIONS'));
    const preview=vm.runInThisContext('(function(){'+ts.transpileModule(previewText,opts).outputText+';return reservationDiscountPreview;})()');
    const item={lines:baseLines.map(l=>({id:l.id,quantity:l.quantity,unitPrice:Number(l.unit_price_snapshot)}))};
    const drafts={'line-a':{mode:'percent',value:'5'},'line-b':{mode:'amount',value:'7,25'}};
    const p=preview(item,drafts);eq(p.valid,true);eq(p.pricing,pricing);eq(p.subtotal,459);eq(p.total,429.31);eq(p.discount,29.69);
    for(const value of ['-1','100.01','5.555','1e2','nan','5.'])eq(preview(item,{'line-a':{mode:'percent',value}}).valid,false);
    for(const value of ['0','5','7,25','99.99','100',''])eq(preview(item,{'line-a':{mode:'percent',value}}).valid,true);
    for(const mode of ['percent','amount'])for(const value of [0,0.01,5,7.25,79.5]){
      const pp=preview(item,{'line-a':{mode,value:String(value)}});const bp=backend.reservationPricePlan(baseLines,pp.pricing);eq(bp.total,pp.total);eq(bp.discountTotal,pp.discount);
    }
    const dialogText=tsx.slice(tsx.indexOf('// AIF_CASH_CARD_PAYMENT_20261202'),tsx.indexOf('export default function AllInShopReservations'));
    // Execute the actual dialog with a small deterministic JSX/hook harness.
    let cursor=0,state=[],confirmed=null,closed=0;
    const jsx=(type,props)=>({type,props:props||{}});
    const hooks={useState(initial){const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}]},useRef:()=>({current:null}),useEffect:()=>{}};
    const compiledDialog=ts.transpileModule(dialogText,{compilerOptions:{...opts.compilerOptions,jsx:ts.JsxEmit.React}}).outputText;
    const ui=vm.runInThisContext('(function(React,useState,useRef,useEffect,createPortal,document,formatMoney,Banknote,CreditCard,CheckCircle2,X){'+compiledDialog+';return {splitInputBani,validCashCardPayment,CashCardPaymentDialog};})')({createElement:(type,props,...children)=>jsx(type,{...props,children})},hooks.useState,hooks.useRef,hooks.useEffect,node=>node,{body:{}},n=>String(n),'Banknote','CreditCard','CheckCircle2','X');
    const flatten=(node)=>node==null||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(flatten):[node,...flatten(node.props?.children)];
    const render=(total,initial=null)=>{cursor=0;return flatten(ui.CashCardPaymentDialog({total,initial,onConfirm:s=>confirmed=s,onClose:()=>closed++}));};
    const findInput=(nodes,name)=>nodes.find(n=>n.type==='input'&&n.props['aria-label']===name).props;
    const submit=nodes=>nodes.find(n=>n.type==='button'&&n.props.type==='submit').props;
    let nodes=render(189.53);eq(submit(nodes).disabled,true);
    findInput(nodes,'Készpénz összege').onChange({target:{value:'100'}});nodes=render(189.53);eq(findInput(nodes,'Bankkártya összege').value,'89,53');eq(submit(nodes).disabled,false);
    findInput(nodes,'Bankkártya összege').onChange({target:{value:'50,01'}});nodes=render(189.53);eq(findInput(nodes,'Készpénz összege').value,'139,52');eq(submit(nodes).disabled,false);
    nodes.find(n=>n.type==='form').props.onSubmit({preventDefault(){}});eq(confirmed,{cash:139.52,card:50.01});
    for(const value of ['0','189,53','190','-1','1,234','abc','']){findInput(nodes,'Bankkártya összege').onChange({target:{value}});nodes=render(189.53);eq(submit(nodes).disabled,true);}
    state=[];nodes=render(189.53,{cash:100,card:89.53});eq(findInput(nodes,'Készpénz összege').value,'100,00');eq(findInput(nodes,'Bankkártya összege').value,'89,53');
    eq(ui.validCashCardPayment({cash:100,card:89.53},189.53),true);eq(ui.validCashCardPayment({cash:100,card:89.53},189.52),false);
    for(const total of [2,3,101,18953,42931,100001])for(const cash of [1,Math.floor(total/2),total-1])eq(ui.validCashCardPayment({cash:cash/100,card:(total-cash)/100},total/100),true);
    const api=fs.readFileSync('src/lib/aif/api.ts','utf8');
    const transpiled=ts.transpileModule(api,opts);eq(transpiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
    const captured=[];let reply={ok:true,reservationId:'r-1',total:429.31,discountPricingVersion:1};
    const mockFetch=async(url,init)=>{captured.push({url,init});return {ok:true,text:async()=>JSON.stringify(reply)}};
    const context={exports:{},Headers,URLSearchParams,fetch:mockFetch,console};vm.createContext(context);vm.runInContext(transpiled.outputText,context);
    const request=context.exports.apiAifFulfillShopReservation;
    const input={location:location.code,paymentMethod:'cash',idempotencyKey:'key',discountPricing:pricing};
    await request('r-1',input);eq(captured[0].url,'/api/aif/shop-reservations/r-1/fulfill-priced');eq(JSON.parse(captured[0].init.body),input);eq(captured[0].init.headers.get('Idempotency-Key'),'key');
    const mixedInput={...input,paymentMethod:'cash_card',cashCardPayment:{cash:100,card:329.31}};
    reply={ok:true,reservationId:'r-1',total:429.31,discountPricingVersion:1,cashCardPayment:mixedInput.cashCardPayment};
    await request('r-1',mixedInput);eq(JSON.parse(captured.at(-1).init.body),mixedInput);eq(captured.at(-1).url,'/api/aif/shop-reservations/r-1/fulfill-priced');
    for(const bad of [undefined,{cash:101,card:328.31},{cash:100,card:329.30}]){reply={...reply,cashCardPayment:bad};await assert.rejects(request('r-1',mixedInput));count++;}
    const beforeCount=captured.length;await assert.rejects(request('r-1',{...mixedInput,discountPricing:undefined}));count++;eq(captured.length,beforeCount);
    reply={ok:true,reservationId:'r-1',total:459};await assert.rejects(request('r-1',input));count++;
    await request('r-1',{location:location.code,paymentMethod:'cash',idempotencyKey:'old-key'});eq(captured.at(-1).url,'/api/aif/shop-reservations/r-1/fulfill');
  }
  console.log(`AIF RESERVATION CASH CARD V2: ${count} assertions passed. Actual route + mocked database${process.argv.includes('--frontend')?' + frontend preview/API':''}; NO actual writes.`);
})().catch(e=>{console.error(e);process.exitCode=1});
