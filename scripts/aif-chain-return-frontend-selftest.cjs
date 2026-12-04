const fs=require('node:fs');
const ts=require('typescript');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const path=require('node:path');
const root=process.argv[2]||path.resolve(__dirname,'..');
const read=(name)=>fs.readFileSync(path.join(root,name),'utf8');
let count=0;
function ok(v,msg){assert.ok(v,msg);count++}
function eq(a,b,msg){assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),msg);count++}
async function rejects(f,pat){await assert.rejects(f,pat);count++}
function compile(s,f){const r=ts.transpileModule(s,{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});eq(r.diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n')),[]);return r.outputText}
const calls=[];let respond;
const fakeFetch=async (url,init={})=>{
 const p=new URL(url,'https://test.invalid'); const body=init.body?JSON.parse(init.body):null;
 const entry={path:p.pathname,q:Object.fromEntries(p.searchParams),method:init.method||'GET',body,credentials:init.credentials,cache:init.cache,headers:Object.fromEntries(new Headers(init.headers||{}))};calls.push(entry);
 const res=await respond(entry);
 return new Response(JSON.stringify(res.body??res),{status:res.status??200,headers:{'Content-Type':'application/json'}});
};
const apiModule={exports:{}};vm.runInNewContext(compile(read('src/lib/aif/api.ts'),'api.ts'),{module:apiModule,exports:apiModule.exports,fetch:fakeFetch,Headers,URLSearchParams,Error,console});const api=apiModule.exports;
const saleId='76a6bb42-cd29-4c69-8e33-28a57978f311';
const docId='79ff3b4d-289c-4cba-8351-4215f1c32b9a'; // fixture; actual exchange UUID not in audit
const location={id:'ciuc-id',code:'main_warehouse',name:'Csíkszereda'};
const cross={id:'kezdi-id',code:'magazin_targu_secuiesc',name:'Kézdivásárhely'};
const normal={saleId,saleLineId:'34c6b1f1-acd3-4f4e-9de9-4c98c3102af2',saleNumber:'EL/CIUC/2026/000684',soldAt:'2026-12-03T15:00:00Z',saleLocation:location,sameStore:true,priceVisible:true,eligible:true,quantity:1,returnedQty:0,remainingQty:1,product:{variantId:'old-variant',title:'Original',barcode:'old'},unitPrice:200,listPrice:200,lineTotal:200,saleTotal:200};
const chain={...normal,saleId:docId,saleLineId:'c12a4ad1-ac7e-4c9b-8dd5-3430a890255c',sourceKind:'exchange_line',sourceExchangeLineId:'c12a4ad1-ac7e-4c9b-8dd5-3430a890255c',saleNumber:'VC/CIUC/2026/000048',rootSaleNumber:normal.saleNumber,soldAt:'2026-12-03T16:12:16.630Z',product:{variantId:'2105666c-5ec5-425b-8fac-da9dc52f9edc',title:'UA ARMOUR FLEECE JOGGERS',barcode:'198635794026',size:'XL',colorName:'negru'},unitPrice:259.5,listPrice:259.5,lineTotal:259.5,saleTotal:259.5};
const chain2={...chain,saleLineId:'c12a4ad1-ac7e-4c9b-8dd5-3430a890255d',sourceExchangeLineId:'c12a4ad1-ac7e-4c9b-8dd5-3430a890255d',unitPrice:100,listPrice:100,lineTotal:100,product:{...chain.product,title:'Second item',variantId:'second'}};
const list=(items)=>({ok:true,items,count:items.length});const receipt=(items,id)=>({...list(items),saleId:id,saleNumber:items[0]?.saleNumber});
const funding={ok:true,hasVoucher:false,enabled:true,consistent:true,sameStore:true};
const authResponse={ok:true,required:true,item:{id:'auth-id',status:'pending',sourceLocation:cross,requestingLocation:location}};
const exchangeResult={ok:true,exchangeId:'new-exchange',exchangeNumber:'VC/CIUC/2026/000049',returnedQty:1,returnCredit:259.5,replacementTotal:0,difference:-259.5,settlementDirection:'out',settlementMethod:'cash',settlementAmount:259.5};
const base='/api/aif/shop-returns/';
let sales=[],chains=[chain],receiptRows=[chain],voucher=funding;
respond=(c)=>{
 if(c.path===base+'sales')return list(sales);
 if(c.path===base+'exchange-sales')return list(chains);
 if(c.path===base+'exchange-sales/'+docId+'/lines')return receipt(receiptRows,docId);
 if(c.path===base+'sales/'+saleId+'/lines')return receipt(receiptRows,saleId);
 if(c.path===base+'voucher-funding/'+saleId)return voucher;
 if(c.path===base+'authorizations')return authResponse;
 if(c.path===base+'authorizations/auth-id/unlock')return {ok:true,unlockToken:'test-token',unlockExpiresAt:'2099-12-31',item:{...chain,sameStore:false,saleLocation:cross,priceVisible:true}};
 if(c.path===base+'exchanges')return exchangeResult;
 if(c.path===base+'history')return list([]);
 throw Error('Unexpected mocked route '+c.path);
};const standardRespond=respond;
// Execute the actual component's hooks and event functions with a small deterministic
// hook runner. Effects/rendering are deliberately not emulated. No network or DB.
let states=[],refs=[],cursor=0,rcursor=0;
const react={useState(init){const i=cursor++;if(!(i in states))states[i]=typeof init==='function'?init():init;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v}]},useRef(init){const i=rcursor++;return refs[i]??(refs[i]={current:init})},useMemo(fn){return fn()},useEffect(){}};
let source=read('src/pages/AllInShopReturns.tsx');const marker='  if (!open || typeof document === "undefined") return null;';ok(source.includes(marker),'component marker');
// Preserve all actual functions and hook initializers; replace rendering with a test-only return.
source=source.replace(marker,`  return {searchSales, loadReceipt, selectSource, requestAuthorization, unlockAuthorization, completeExchange, resetWorkflow, setReturnLineQty, addReplacement, applyDiscount, openDiscount, setDiscountDraft, setDiscountMode, setSearchDate, setDateWindowDays, setAuthorization, setReceiptLines, setSelectedReturns, setSelectedSource, setReceiptReady, setSettlementMethod, matches, receiptMatches, selectedSource, receiptLines, selectedReturns, receiptReady, voucherFunding, authorization, authorizedReturns, error, success, returnCredit, replacementTotal, difference, selectedCount, searchLoading, searchTruncated};\n${marker}`);
const comp={exports:{}};const fakeWindow={setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){}};
vm.runInNewContext(compile(source,'AllInShopReturns.tsx'),{module:comp,exports:comp.exports,require:n=>n==='react'?react:n==='../lib/aif/api'?api:n==='react-dom'?{createPortal:()=>null}:n==='react/jsx-runtime'?{}:{},fetch:fakeFetch,URLSearchParams,Headers,Error,window:fakeWindow,console,crypto:require('node:crypto').webcrypto});
const render=()=>{cursor=0;rcursor=0;return comp.exports.default({open:true,actor:'test',locationCode:location.code,locationName:location.name,onClose(){}})};
function fresh(){states=[];refs=[];calls.length=0;respond=standardRespond;sales=[];chains=[chain];receiptRows=[chain];voucher=funding;return render()}
const last=(suffix)=>calls.filter(c=>c.path.endsWith(suffix)).at(-1);
const posts=()=>calls.filter(c=>c.method==='POST'&&c.path===base+'exchanges');
const flush=()=>new Promise(r=>setImmediate(r));
async function choose(item){render().selectSource(item);await flush();return render()}
(async()=>{
 let c=fresh(); await c.searchSales(chain.product.barcode);c=render();eq(c.matches,[chain]);eq(c.receiptMatches.length,1);eq(calls.map(x=>x.path),[base+'sales',base+'exchange-sales']);ok(calls.every(x=>x.credentials==='include'&&x.cache==='no-store'));eq(calls[0].q.search,'198635794026');
 c=await choose(chain);ok(c.receiptReady);eq(c.returnCredit,259.5);eq(c.selectedReturns,{[chain.saleLineId]:1});ok(!calls.some(x=>x.path.includes('voucher-funding')));eq(last('/lines').path,base+'exchange-sales/'+docId+'/lines');
 await c.completeExchange();c=render();eq(posts().length,1);let post=posts()[0];eq(post.body.sourceKind,'exchange_line');eq(post.body.exchangeLineId,chain.saleLineId);ok(!('saleLineId' in post.body));eq(post.body.returnedQty,1);eq(post.body.settlementMethod,'cash');eq(post.headers['idempotency-key'],post.body.idempotencyKey);ok(c.success.ok);
 // Repeated generations: each newly issued replacement line is independently
 // returned using its own current document and line IDs, never the root sale.
 for(let depth=2;depth<=12;depth++){
   fresh();const row={...chain,saleId:'exchange-'+depth,saleLineId:'line-'+depth,sourceExchangeLineId:'line-'+depth,saleNumber:'VC/CIUC/2026/'+String(depth+47).padStart(6,'0')};
   respond=x=>x.path===base+'exchange-sales'?list([row]):x.path===base+'exchange-sales/'+row.saleId+'/lines'?receipt([row],row.saleId):standardRespond(x);
   await render().searchSales(row.product.barcode);eq(render().matches[0].saleId,row.saleId);c=await choose(row);ok(c.receiptReady);await c.completeExchange();eq(posts()[0].body.exchangeLineId,row.saleLineId);ok(!posts()[0].body.saleLineId);eq(render().success.exchangeNumber,exchangeResult.exchangeNumber);
 }
 // Mixed search and date filtering, document grouping even if IDs collide.
 c=fresh();sales=[normal];chains=[chain];c.setSearchDate('2026-12-03');c.setDateWindowDays(7);await render().searchSales('198635794026');c=render();eq(c.matches.map(x=>x.saleLineId),[chain.saleLineId,normal.saleLineId]);eq(c.receiptMatches.length,2);ok(calls.every(x=>x.q.saleDate==='2026-12-03'&&x.q.windowDays==='7'&&x.q.limit==='300'));
 // Same-store two-line chain return, discount preview/expected price payload.
 c=fresh();receiptRows=[chain,chain2];c=await choose(chain);c.setReturnLineQty(chain2,1);c=render();eq(c.returnCredit,359.5);c.addReplacement({variantId:'replacement',title:'New',sellPrice:400,availableQty:2});c=render();c.openDiscount({variantId:'replacement',title:'New',sellPrice:400,availableQty:2,quantity:1});c=render();c.setDiscountMode('percent');c.setDiscountDraft('10');render().applyDiscount();c=render();eq(c.replacementTotal,360);eq(c.difference,.5);c.setSettlementMethod('card');await render().completeExchange();post=posts()[0];eq(post.body.returns.map(x=>x.exchangeLineId),[chain.saleLineId,chain2.saleLineId]);ok(post.body.returns.every(x=>x.sourceKind==='exchange_line'&&!x.saleLineId));eq(post.body.replacements,[{variantId:'replacement',quantity:1,discountMode:'percent',discountValue:10,expectedListPrice:400}]);eq(post.body.settlementMethod,'card');
 // Original sale paths and voucher preview unchanged; separate exact input domain.
 c=fresh();sales=[normal];chains=[];receiptRows=[normal];await c.searchSales('old');eq(render().matches,[normal]);c=await choose(normal);ok(c.receiptReady);eq(c.voucherFunding,funding);ok(calls.some(x=>x.path===base+'voucher-funding/'+saleId));await c.completeExchange();eq(posts()[0].body.saleLineId,normal.saleLineId);ok(!('exchangeLineId' in posts()[0].body));
 c=fresh();const normal2={...normal,saleLineId:'second-sale-line',unitPrice:50};receiptRows=[normal,normal2];c=await choose(normal);c.setReturnLineQty(normal2,1);c=render();eq(c.returnCredit,250);await c.completeExchange();eq(posts()[0].body.returns.map(x=>x.saleLineId),[normal.saleLineId,normal2.saleLineId]);ok(posts()[0].body.returns.every(x=>!x.exchangeLineId));
 c=fresh();receiptRows=[normal];voucher={...funding,hasVoucher:true,enabled:false,originalTotal:200,voucherPaid:50,previousReturned:0,previousRestored:0};c=await choose(normal);ok(c.voucherFunding.hasVoucher);await c.completeExchange();eq(posts().length,0);ok(c.error===''&&render().error.includes('utalvanyos'));
 // Cross-store authorization payload and unlock identity.
 c=fresh();const locked={...chain,saleLocation:cross,sameStore:false,priceVisible:false,unitPrice:null,listPrice:null,lineTotal:null,saleTotal:null};receiptRows=[locked];c=await choose(locked);eq(c.selectedReturns,{});await c.requestAuthorization(locked);c=render();eq(last('/authorizations').body,{location:location.code,sourceKind:'exchange_line',exchangeLineId:chain.saleLineId});ok(c.authorization);c.setAuthorization(x=>({...x,code:'1234'}));await render().unlockAuthorization();c=render();eq(c.selectedReturns,{[chain.saleLineId]:1});eq(c.returnCredit,259.5);eq(c.authorizedReturns[chain.saleLineId],{authorizationId:'auth-id',unlockToken:'test-token'});await c.completeExchange();eq(posts()[0].body.authorizationId,'auth-id');eq(posts()[0].body.unlockToken,'test-token');
 c=fresh();receiptRows=[locked];c=await choose(locked);await c.requestAuthorization(locked);render().setAuthorization(x=>({...x,code:'1234'}));respond=x=>x.path.endsWith('/unlock')?{ok:true,unlockToken:'wrong',item:chain2}:standardRespond(x);await render().unlockAuthorization();c=render();ok(c.error.includes('nem a kiválasztott'));eq(c.selectedReturns,{});eq(posts().length,0);
 // Failed/incorrect response, stale state, consumed product and mixed sources.
 c=fresh();respond=x=>x.path===base+'exchange-sales'?{status:503,body:{error:'Csere kereső nem elérhető'}}:standardRespond(x);await c.searchSales('198635794026');c=render();eq(c.matches,[]);ok(c.error.includes('Csere kereső'));ok(!c.searchLoading);
 c=fresh();chains=[{...chain,sourceExchangeLineId:'wrong'}];await c.searchSales('198635794026');ok(render().error.includes('Érvénytelen csere'));
 c=fresh();receiptRows=[{...chain,saleId:'wrong-doc'}];c=await choose(chain);ok(!c.receiptReady);await c.completeExchange();eq(posts().length,0);
 c=fresh();receiptRows=[{...chain,remainingQty:0,returnedQty:1}];c=await choose(chain);ok(c.receiptReady);eq(c.selectedReturns,{});await c.completeExchange();eq(posts().length,0);
 c=fresh();receiptRows=[chain];c=await choose(chain);c.setSelectedReturns({[chain.saleLineId]:2});await render().completeExchange();eq(posts().length,0);ok(render().error.includes('nem veheto vissza'));
 c=fresh();c=await choose(chain);c.setReceiptLines([normal]);c.setSelectedReturns({[normal.saleLineId]:1});await render().completeExchange();eq(posts().length,0);
 // A malformed mixed-source batch is rejected locally, no request.
 await rejects(async()=>api.apiAifCompleteShopExchangeBatch({location:location.code,idempotencyKey:'test',replacements:[],returns:[{saleLineId:normal.saleLineId,returnedQty:1},{sourceKind:'exchange_line',exchangeLineId:chain.saleLineId,returnedQty:1}]}),/nem keverhetők/);
 // HTTP 200 without an explicit success acknowledgement must never close the UI.
 c=fresh();receiptRows=[chain,chain2];c=await choose(chain);c.setReturnLineQty(chain2,1);
 respond=x=>x.path===base+'exchanges'?{ok:false,error:'not committed'}:standardRespond(x);
 await render().completeExchange();ok(!render().success);ok(render().error.includes('nem igazolt'));
 console.log('AIF CHAIN FRONTEND TEST:',count,'assertions passed. Mocked fetch; no actual writes.');
})().catch(e=>{console.error(e);process.exitCode=1});
