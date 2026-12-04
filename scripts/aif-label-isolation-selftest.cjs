/* No DB, API, physical printing or writes outside this process. Uses the real functions extracted from the two deploy files. */
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const assert=require('node:assert/strict');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const frontend=fs.readFileSync(path.join(root,'src/pages/AllInWarehouse.tsx'),'utf8');
const backend=fs.readFileSync(path.join(root,'api/routes/aif.js'),'utf8');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'aif-label-regression-fixtures.json'),'utf8'));
const tsf=ts.createSourceFile('warehouse.tsx',frontend,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const jsf=ts.createSourceFile('aif.js',backend,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
let count=0;
function ok(condition,message){assert.ok(condition,message);count++;}
function eq(a,b,message){assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),message);count++;}
function fn(src,name){let hits=[];function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text===name)hits.push(n.getText(src));ts.forEachChild(n,visit);}visit(src);assert.equal(hits.length,1,name);return hits[0];}
function variable(src,name){let hits=[];function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(src)===name)hits.push(n.initializer?.getText(src));ts.forEachChild(n,visit);}visit(src);assert.equal(hits.length,1,name);return hits[0];}
function transpile(s){const r=ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});assert.equal(r.diagnostics.length,0);return r.outputText;}
const R1='572ef644-30da-4371-80fd-2ef90302b6ce',R2='7b1fa04d-93fe-4a2e-89ee-cc6a7138b4a8';
const sock={variant_id:'54268d41-99b2-41d0-a4f2-c7754cc1717a',barcode:'5904698837953',title_ro:'4F-SOCKS CAS M251 (5pack)',brand_name:'4F',size:'36-38',sell_price:'33.00',total_qty:4,action:'label',selection_raw:{},selected_updated_at:'2026-12-03T08:00:00.000Z'};
const AmberS='5996428649172',AmberM='5996428649189';
const back=vm.createContext({text:v=>String(v??'').trim(),toInt:v=>Number.isFinite(Number(v))&&v!=null?Math.trunc(Number(v)):null});
vm.runInContext(['aifInvoiceLabelItemsResponse','selectedSelectionMetaFromItem','aifPendingLabelScope','aifPendingLabelSourceConflict','aifAssertPendingLabelSources'].map(name=>fn(jsf,name)).join('\n'),back);
const ids=[R1,R2];const invoices={};const stock={};
Object.entries(fixture).forEach(([invoiceNumber,rows],idx)=>{
 const receptionId=ids[idx];
 const raw=rows.map(r=>({reception_id:receptionId,invoice_number:invoiceNumber,reception_status:'committed',variant_id:r.variantId,found_variant_id:r.variantId,found_model_id:'model',line_count:1,invalid_qty:0,invoice_qty:r.qty,barcode:r.barcode,title_ro:r.title,size:r.size,variant_status:'active',model_status:'active',brand_name:'Fundango',sell_price:r.price,total_qty:r.stock}));
 invoices[receptionId]=back.aifInvoiceLabelItemsResponse(raw);stock[receptionId]=Object.fromEntries(rows.map(r=>[r.variantId,r]));
});
eq(invoices[R1].totalQty,99);eq(invoices[R2].totalQty,34);eq(invoices[R1].items.length,50);eq(invoices[R2].items.length,17);
for(const r of ids){const data=invoices[r];ok(!data.items.some(x=>x.barcode===sock.barcode));for(const code of [AmberS,AmberM])eq(data.items.find(x=>x.barcode===code).selection_raw.labelQty,r===R1?2:1);}
const amber1=invoices[R1].items.find(x=>x.barcode===AmberS),amber2=invoices[R2].items.find(x=>x.barcode===AmberS);
ok(back.aifPendingLabelSourceConflict({action:'label',raw:amber1.selection_raw},{action:null,selectionMeta:amber2.selection_raw}));
ok(back.aifPendingLabelSourceConflict({action:null,raw:amber1.selection_raw},{action:'label',selectionMeta:amber2.selection_raw}));
ok(back.aifPendingLabelSourceConflict({action:'label',raw:{}},{action:'label',selectionMeta:amber1.selection_raw}));
ok(!back.aifPendingLabelSourceConflict({action:'label',raw:amber1.selection_raw},{action:'label',selectionMeta:amber1.selection_raw}));
ok(!back.aifPendingLabelSourceConflict({action:'label',raw:amber1.selection_raw},{action:'label',selectionMeta:{}}));
ok(!back.aifPendingLabelSourceConflict({action:'order',raw:amber1.selection_raw},{action:'order',selectionMeta:amber2.selection_raw}));
const cleared=back.selectedSelectionMetaFromItem({selectionMeta:{labelSource:null,labelQty:null,receptionId:null,invoiceNumber:null,invoiceKey:null}});eq(Object.keys(cleared).length,10);ok(Object.values(cleared).every(v=>v===null));
(async()=>{
 let queries=0;
 await assert.rejects(back.aifAssertPendingLabelSources({query:async()=>{queries++;return {rows:[{variant_id:amber1.variant_id,action:'label',raw:amber1.selection_raw}]}}},'owner',[{variantId:amber1.variant_id,action:'label',selectionMeta:amber2.selection_raw}]),/másik számla/);count++;eq(queries,1);
 await back.aifAssertPendingLabelSources({query:async()=>{throw new Error('unnecessary query')}},'owner',[{variantId:amber1.variant_id,action:'order',selectionMeta:amber2.selection_raw}]);count++;
 // Simulate the original browser flow, including a common list with the stale four-copy sock.
 let ctx;let stored={};let html='';let prints=0;let sharedReads=0;let sharedDeletes=0;let stockCalls=0;let badStock=false;let badMovement=false;let oldBackend=false;let changedLimit=false;let fakeDomCount=false;let afterprint;
 const sandbox={console, setTimeout, clearTimeout, useMemo:callback=>callback(),n:v=>Number.isFinite(Number(v))?Number(v):0,firstWarehouseText:(...a)=>a.map(v=>String(v??'').trim()).find(Boolean)||'',
  selectedVariantIdFromItem:x=>String(x.variant_id||x.selected_variant_id||''),normalizeSelectedWorkAction:v=>v,priceNumber:v=>v==null||v===''?null:Number(v),
  labelComposerImageUrl:()=>'',resolvedColorRoForItem:()=>'',officialColorFromTypes:()=>'',officialColorRo:()=>'',colorTypes:[],brandColorCodes:[],brands:[],labelProductCodeForItem:()=>'',itemSnCod:()=>'',
  labelBarcodeSvg:code=>({ok:!!code,svg:`<svg viewBox="0 0 100 62"><text>${code}</text></svg>`,width:100}),
  firstWarehouseValue:(...a)=>a.find(x=>x!==null&&x!==undefined&&String(x).trim()!=='')??null,
  selectedInvoiceFilterOption:null,invoiceHistoricalTitlesByReception:{},invoiceDisplayTitleByVariantId:new Map(),labelCopies:{},labelStockLimitById:{},labelStockCheckById:{},labelRelabelExtraById:{},labelTemporaryPrices:{},labelPreprint:false,labelDetailMap:{},labelJob:null,labelJobItems:[],labelJobRef:{current:null},labelPrepareLockRef:{current:false},labelPrintLockRef:{current:null},labelCleanupBusy:false,labelDetailsBusy:false,labelPrintFlow:null,labelPrintBusy:false,labelCopiesImportedFromCsv:false,
  labelContent:{company:true,brand:false,title:true,barcode:true,description:true,category:true,sizeColor:true,color:true,code:true,snCod:true,price:true},labelCompanyName:'TEST',labelCurrency:'RON',labelUnitText:'RON',labelShowBorder:false,labelPrintMode:'zebra',labelW:40,labelH:46,labelColCount:5,labelRowCount:6,labelMarginXmm:5,labelMarginYmm:5,labelGapXmm:0,labelGapYmm:0,labelsPerPage:30,
  selectedMutationCountRef:{current:0},selectedLabelItems:[sock],invoiceFilter:'all',incomingFocus:null,activeLabelReceptionId:null,
  apiSelectedVariantSelection:async()=>{sharedReads++;return {items:ctx.selectedLabelItems};},apiInvoiceLabelItems:async id=>structuredClone(invoices[id]),apiVariantDetail:async id=>({item:{...sock,id},stock:[],supplierCodes:[],movements:[]}),
  apiLabelStockCheck:async items=>{stockCalls++;return {ok:true,items:items.map(x=>{const r=x.receptionId?stock[x.receptionId][x.variantId]:{qty:0,stock:4,max:4};return {variantId:x.variantId,receptionId:badStock?'wrong':x.receptionId,invoiceQty:x.invoiceQty||0,verifiedReceptionQty:r.qty,verifiedMovementQty:badMovement&&x.variantId===amber1.variant_id?0:r.qty,mode:x.receptionId?(oldBackend?'verified_reception_business_outgoing':badMovement&&x.variantId===amber1.variant_id?'invoice_fifo_movement_mismatch':'invoice_company_fifo'):'current_stock',maxCopies:badMovement&&x.variantId===amber1.variant_id?0:changedLimit&&x.variantId===amber1.variant_id?Math.max(0,r.max-1):r.max,currentQty:r.stock};})};},
  applyPersistedSelectedWorklist:()=>{},installLabelJob:job=>{ctx.labelJob=job;ctx.labelJobRef.current=job;ctx.labelJobItems=job?.items||[];},
  runSelectedVariantMutation:async callback=>callback(),apiRemoveSelectedVariantSelection:async()=>{sharedDeletes++;return {removed:1,items:[]};},removeCompletedSelectedItems:async()=>{sharedDeletes++;return {removed:1,synced:true};},
  window:{requestAnimationFrame:cb=>setImmediate(cb),setTimeout:(cb,t)=>{const a=setTimeout(cb,Math.min(t,20));if(t===60000)a.unref();return a;},clearTimeout,localStorage:{setItem:(k,v)=>stored[k]=v}},
  document:{body:{appendChild:()=>{}},createElement:()=>({style:{},setAttribute:()=>{},remove:()=>{},contentWindow:{focus:()=>{},print:()=>{prints++;afterprint?.();},requestAnimationFrame:cb=>setImmediate(cb),addEventListener:(event,cb)=>{afterprint=cb;},document:{open:()=>{},write:value=>{html=value;},close:()=>{},querySelectorAll:()=>({length:fakeDomCount?0:(html.match(/<div class="aifWarehousePrintLabel /g)||[]).length}),documentElement:{offsetHeight:1},body:{offsetHeight:1}}}})}
 };
 for(const field of ['labelJobError','labelCopiesImportedFromCsv','labelCopiesUploadStatus','labelTemporaryPrices','labelPrintFlow','labelClearConfirmOpen','labelRelabelPriceTargetId','labelRelabelPriceDraft','labelRelabelPriceError','labelShowBorder','labelContent','labelDetailsBusy','labelComposerOpen','labelRelabelPromptOpen','labelPreprint','labelRelabelExtraById','labelDetailMap','labelRelabelPromptRows','labelStockCheckById','labelStockLimitById','labelCopies','labelCleanupBusy','selectedWorkPanel','message','labelPrintBusy']){
  const name='set'+field[0].toUpperCase()+field.slice(1);sandbox[name]=v=>{ctx[field]=typeof v==='function'?v(ctx[field]):v;};
 }
 ctx=vm.createContext(sandbox);
 const names=['warehouseLabelSource','warehouseLabelJobGroup','warehouseLabelSelectionSignature','warehouseInvoiceLabelSignature','warehouseCheckedInvoiceLabels','warehouseSelectInvoiceLabelItems','warehouseApprovedRelabelCopies','warehouseRelabelPromptNeeded','labelInt','labelEscapeHtml','labelCleanText','labelPriceParts','warehouseLabelRomanianColorText','warehouseLabelSizeColorText','warehouseLabelContentHtml','warehouseZebraBarcodeBarsSvg','warehouseZebraProductCodeWithColor','warehouseZebraLabelContentHtml','warehouseLabelPrintStyleString','warehouseLabelPrintDocumentHtml','warehouseZebraLabelPrintDocumentHtml','normalizeSearch','invoiceLabelCopiesForItem','defaultLabelCopiesForItem','labelStockCheckItemFor','refreshLabelStockLimits','barcodeForLabelItem','openLabelComposer','verifyFrozenLabelJob','runGeneratedLabelPrint','printGeneratedLabels','clearLabelSelectionIds','parseWarehouseLabelQuantityCsv','applyWarehouseLabelQuantityCsv'];
 vm.runInContext(transpile('const WAREHOUSE_ZEBRA_LABEL_CSS='+variable(tsf,'WAREHOUSE_ZEBRA_LABEL_CSS')+';\nconst WAREHOUSE_LABEL_SHEET_CSS='+variable(tsf,'WAREHOUSE_LABEL_SHEET_CSS')+';\nconst WAREHOUSE_LABEL_PRINT_DOCUMENT_CSS='+variable(tsf,'WAREHOUSE_LABEL_PRINT_DOCUMENT_CSS')+';\n'+names.map(x=>fn(tsf,x)).join('\n')),ctx);
 const recalc=()=>vm.runInContext(transpile(['labelRowsForPrint','labelInvalidRows','labelInvalidPriceRows','labelPrintItems'].map(x=>'var '+x+'='+variable(tsf,x)+';').join('\n')),ctx);
 const manifest=()=>JSON.parse(stored['allinfashion:warehouse:lastLabelPackage:v1']);
 const reset=()=>{ctx.labelPrintLockRef.current=null;ctx.labelPrintFlow=null;ctx.labelJobError='';ctx.labelComposerOpen=false;ctx.installLabelJob(null);};
 const throws=(cb)=>{assert.throws(cb);count++;};
 eq(ctx.warehouseLabelJobGroup([sock],null),null);
 throws(()=>ctx.warehouseLabelJobGroup([sock,amber1],R1));throws(()=>ctx.warehouseLabelJobGroup([amber1,amber2],null));
 throws(()=>ctx.warehouseLabelJobGroup([sock],R1));throws(()=>ctx.warehouseLabelJobGroup([amber1],R2));
 throws(()=>ctx.warehouseLabelSource({...amber1,selection_raw:{labelSource:'invoice',labelQty:1}}));
 throws(()=>ctx.warehouseSelectInvoiceLabelItems(invoices[R1],[{...amber1,selection_raw:{...amber1.selection_raw,labelQty:1}}]));
 throws(()=>ctx.warehouseSelectInvoiceLabelItems(invoices[R1],[amber2]));
 for (const [r,expected] of [[R1,98],[R2,34]]){
  ctx.activeLabelReceptionId=r;ctx.invoiceFilter='reception:'+r;ctx.labelPreprint=true; // direct job must reset preprint
  ctx.selectedLabelItems=[sock,amber1];await ctx.openLabelComposer(r);ok(ctx.labelComposerOpen,ctx.message);eq(ctx.labelJob.receptionId,r);ok(ctx.labelJob.isolated);eq(ctx.labelPreprint,false);eq(sharedReads,0);recalc();
  eq(ctx.labelPrintItems.length,expected);eq(ctx.labelPrintItems.filter(x=>x.barcode===AmberS).length,r===R1?2:1);eq(ctx.labelPrintItems.filter(x=>x.barcode===AmberM).length,r===R1?2:1);ok(!ctx.labelPrintItems.some(x=>x.barcode===sock.barcode));
  // Changing the active filter/shared selection after preparation cannot change the frozen job.
  ctx.activeLabelReceptionId=r===R1?R2:R1;ctx.selectedLabelItems=[sock,amber2];recalc();eq(ctx.labelPrintItems.length,expected);
  for(const mode of ['zebra','a4']){
   ctx.labelPrintMode=mode;const previous=prints;await ctx.printGeneratedLabels();eq(prints,previous+1,ctx.labelJobError);eq(manifest().totalLabels,expected);eq(manifest().receptionId,r);ok(!html.includes(sock.barcode));eq((html.match(/<div class="aifWarehousePrintLabel /g)||[]).length,expected);eq(ctx.labelPrintFlow.phase,'confirm');ctx.labelPrintLockRef.current=null;ctx.labelPrintFlow=null;
  }
  ctx.labelPrintLockRef.current='confirm';await ctx.clearLabelSelectionIds(ctx.labelJob.items.map(x=>x.variant_id),'printed');eq(sharedDeletes,0);eq(ctx.labelJob,null);
 }
 // Verify actual CSV partial replacement logic (2 labels, no stock change).
 ctx.activeLabelReceptionId=R2;await ctx.openLabelComposer(R2);recalc();await ctx.applyWarehouseLabelQuantityCsv({size:48,text:async()=>`barcode;darab\n${AmberS};1\n${AmberM};1\n`});recalc();eq(ctx.labelPrintItems.length,2);eq(ctx.labelPrintItems.map(x=>x.barcode).sort(),[AmberS,AmberM]);eq(ctx.labelCopiesUploadStatus.ok,true);reset();
 // Mixed list blocked; no physical print path is ever reached.
 ctx.activeLabelReceptionId=R1;ctx.selectedLabelItems=[sock,{...amber1,action:'label'}];await ctx.openLabelComposer();eq(ctx.labelComposerOpen,false);ok(/különböző számlákat/.test(ctx.labelJobError));reset();
 // Correct manual stock/preprint path remains available.
 ctx.activeLabelReceptionId=null;ctx.invoiceFilter='all';ctx.selectedLabelItems=[sock];await ctx.openLabelComposer();ok(ctx.labelComposerOpen,ctx.labelJobError);recalc();eq(ctx.labelPrintItems.length,4);ok(ctx.labelPrintItems.every(x=>x.barcode===sock.barcode));reset();
 // Bad server response, changed stock after preview, changed invoice, and malformed print DOM all stop.
 badStock=true;await ctx.openLabelComposer(R1);eq(ctx.labelComposerOpen,false);ok(/igazolt/.test(ctx.labelJobError));badStock=false;reset();
 await ctx.openLabelComposer(R1);recalc();changedLimit=true;const before=prints;await ctx.printGeneratedLabels();eq(prints,before);ok(/példányszám/.test(ctx.labelJobError));changedLimit=false;reset();
 await ctx.openLabelComposer(R1);recalc();invoices[R1].items[0].selection_raw.labelQty++;invoices[R1].totalQty++;await ctx.printGeneratedLabels();eq(prints,before);ok(/mennyiségei/.test(ctx.labelJobError));invoices[R1].items[0].selection_raw.labelQty--;invoices[R1].totalQty--;reset();
 await ctx.openLabelComposer(R1);recalc();fakeDomCount=true;await ctx.printGeneratedLabels();eq(prints,before);ok(/darabszáma eltér/.test(ctx.labelJobError));fakeDomCount=false;reset();
 // Reject old backend and inconsistent movement history before opening/printing.
 oldBackend=true;await ctx.openLabelComposer(R1);eq(ctx.labelComposerOpen,false);ok(/régebbi címkeszámítást/.test(ctx.labelJobError));oldBackend=false;reset();
 badMovement=true;await ctx.openLabelComposer(R1);eq(ctx.labelComposerOpen,false);ok(/mozgásnapló/.test(ctx.labelJobError));badMovement=false;reset();
 await ctx.openLabelComposer(R1);recalc();badMovement=true;const beforeMismatch=prints;await ctx.printGeneratedLabels();eq(prints,beforeMismatch);ok(/mozgásnapló/.test(ctx.labelJobError));badMovement=false;reset();
 console.log(`AIF LABEL ISOLATION: ${count} assertions passed; 98/34 real audit fixture labels; A4/Zebra HTML; mock print only; no database or real printer.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
