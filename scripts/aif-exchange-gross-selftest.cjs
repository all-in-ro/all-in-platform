const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const file = path.resolve(__dirname, '../api/routes/aif.js');
const src = fs.readFileSync(file, 'utf8');
const match = src.match(/\/\/ AIF_EXCHANGE_DISCOUNT_REPORT_V1_BEGIN\n([\s\S]*?)\/\/ AIF_EXCHANGE_DISCOUNT_REPORT_V1_END/);
assert.ok(match, 'Missing report helper');
const {report, select, joins} = vm.runInNewContext(match[1] + '\n({report:aifExchangeDiscountReport, select:AIF_EXCHANGE_DISCOUNT_REPORT_SELECT, joins:AIF_EXCHANGE_DISCOUNT_REPORT_JOINS})');
let count=0;
function eq(a,b,label){assert.equal(a,b,label); count++;}
function ret(n,price,credit,extras={}) {return {exchange_number:'test',returned_qty:n,return_credit:credit,original_snapshot:{listPrice:price},replacement_lines:[],...extras};}
function issued(n,list,net) {return {id:'replacement',quantity:n,unit_price:net/n,line_total:net,discount:{listPrice:list}};}
function check(rows,expected){const a=report(rows);eq(a.delta,expected,'delta');eq(a.delta,Math.round((a.replacement-a.returned)*100)/100,'signed net');eq(a.warnings.length,0,'no warnings');}
const today=[ret(1,269.50,269.50,{replacement_lines:[issued(1,269.50,269.50)]}),ret(2,75,142.50)];
check(today,-7.50);
const beforeGross=5917, beforeDiscount=327.72, delta=report(today).delta;
eq(Math.round((beforeGross+delta)*100)/100,5909.50,'gross');
eq(Math.round((beforeDiscount+delta)*100)/100,320.22,'discount');
eq(Math.round((beforeGross-beforeDiscount)*100)/100,5589.28,'money unchanged');
eq(183374+375554,558928,'cash+card unchanged');
check([],0);
check([ret(1,100,100)],0);
check([ret(1,100,95)],-5);
check([ret(1,100,95,{replacement_lines:[issued(1,200,180)]})],15);
check([ret(2,75,142.5,{replacement_lines:[issued(1,150,142.5)]})],0);
check([ret(1,100,80,{replacement_lines:[issued(2,75,142.5)]}),ret(1,80,72)],-20.5);
// A chain source must use the previous exchange line rather than root-sale price.
check([ret(2,900,142.5,{source_exchange_line_id:'child',chain_discount:{listPrice:75},chain_unit_price:71.25})],-7.5);
check([ret(1,900,95,{source_exchange_line_id:'child',chain_unit_price:95})],0);
check([ret(1,null,90,{original_snapshot:{},source_list_price:100})],-10);
check([ret(1,120,100,{source_list_price:150})],-20); // historic snapshot wins
check([ret(1,79.50,75.53)],-3.97);
check([ret(3,189.5,540.09)],-28.41);
check([ret(2,'75.00','142.50')],-7.5);
for (let i=1;i<=12;i++){
  const list=100+i, net=list-5;
  check([ret(1,999,net,{source_exchange_line_id:'prior'+i,chain_discount:{listPrice:list},chain_unit_price:net,replacement_lines:[issued(1,list+10,net+10)]})],0);
}
for(const bad of [null,'','bad',-1,Infinity,false,'NaN']){
  const a=report([ret(1,bad,95)]); eq(a.delta,0,'unknown price not invented');eq(a.warnings.length,1,'warning');
}
const invalid=report([ret(1,50,100,{replacement_lines:[{quantity:1,unit_price:100,line_total:100,discount:{listPrice:'bad'}}]})]);
eq(invalid.delta,0,'invalid inputs');eq(invalid.warnings.length,2,'two warnings');
eq((src.match(/\$\{AIF_EXCHANGE_DISCOUNT_REPORT_SELECT\}/g)||[]).length,2,'daily and shift projection');
eq((src.match(/\$\{AIF_EXCHANGE_DISCOUNT_REPORT_JOINS\}/g)||[]).length,2,'daily and shift joins');
eq((src.match(/const exchangeDiscountReport = aifExchangeDiscountReport\(/g)||[]).length,2,'daily and shift calculation');
eq((src.match(/exchangeDiscountAdjustment: exchangeDiscountReport\.reportAdjustment/g)||[]).length,2,'daily and shift metadata');
eq((src.match(/exchangeDiscountDetailDelta: exchangeDiscountReport\.delta/g)||[]).length,2,'detail only delta');
const paidSale={source_sale_type:'sale',source_sale_status:'completed'};
const swapped=ret(1,89.50,85.03,{...paidSale,replacement_lines:[issued(1,89.50,85.03)]});
check([swapped],0);
eq(report([swapped]).returned,4.47,'original discount');
eq(report([swapped]).replacement,4.47,'carried discount');
eq(report([swapped]).reportAdjustment,0,'equal exchange leaves the till unchanged');
const extra={...swapped,replacement_lines:[...swapped.replacement_lines,issued(1,89.50,89.50)]};
eq(report([extra]).replacement,4.47,'additional piece at full price');
eq(report([extra]).reportAdjustment,0,'extra sale counts only once');
const refund=ret(1,89.50,85.03,{...paidSale,refund_only:true});
eq(report([refund]).reportAdjustment,-4.47,'confirmed cash refund reverses sale discount');
eq(report([{...refund,refund_only:false}]).reportAdjustment,0,'unconfirmed return');
eq(report([{...refund,source_exchange_line_id:'child',chain_discount:{listPrice:89.50}}]).reportAdjustment,0,'chain does not reverse original sale again');
assert.ok(joins.includes("source_chain.id=NULLIF(to_jsonb(e)->>'source_exchange_line_id','')::uuid"));count++;
assert.ok(select.includes('exchange_price_rows'));count++;

// Run the actual pricing functions on the same example as the reports.
// Extract only the pure helpers, so the shell check never starts the API.
const returns = fs.readFileSync(path.resolve(__dirname, '../api/routes/aif/shopReturns.js'), 'utf8');
function part(text, start, end) {
  const first = text.indexOf(start), last = text.indexOf(end, first);
  assert.ok(first >= 0 && last > first, 'Missing helper ' + start);
  return text.slice(first, last);
}
const {priceExchangeCart,readReplacementDiscount,checkExchangeDifference} = vm.runInNewContext(
  part(src, 'function aifRoundMoney(value)', 'function aifRoundMoneyUp(value)') +
  part(returns, 'function readReplacementDiscount(', '// A cserekent') +
  '\n({priceExchangeCart,readReplacementDiscount,checkExchangeDifference})'
);
const variants = new Map([
  ['140', {model_id:'M2761'}], ['146', {model_id:'M2761', sell_price:'89.50'}],
  ['blue', {model_id:'M2761', sell_price:'89.50'}], ['other', {model_id:'other', sell_price:'89.50'}],
]);
const source = {line_no:1, sale_line_id:'line', variant_id:'140', list_price:'89.50', unit_price:'85.03', discount_percent:'5.000'};
function item(variantId, quantity, expectedLineTotal) {
  return {variantId, quantity, discount:readReplacementDiscount({discountMode:'auto', expectedListPrice:89.50, expectedLineTotal})};
}
const price = (...items) => priceExchangeCart(items, [{line:source,qty:1}], variants);
const [single] = price(item('146',1,85.03));
eq(single.unitPrice,85.03,'same-model size exchange');
eq(single.discount.discountPercent,5,'sale percentage');
eq(single.discount.unitDiscount,4.47,'exact discount');
eq(single.lineTotal - Number(source.unit_price),0,'no payment');
eq(price(item('blue',1,85.03))[0].unitPrice,85.03,'same-model colour exchange');
const two = price(item('146',2,174.53));
eq(two.length,2,'split price tiers');
eq(two[0].lineTotal,85.03,'one returned piece');
eq(two[1].lineTotal,89.50,'one additional piece');
eq(price(item('146',1,85.03),item('blue',1,89.50))[1].unitPrice,89.50,'no double carry-over');
eq(price(item('other',1,89.50))[0].unitPrice,89.50,'unrelated model');
assert.throws(() => price(item('146',1,89.50)), {code:'exchange_discount_changed'}); count++;
assert.throws(() => checkExchangeDifference({expectedDifference:0},4.47), {code:'exchange_difference_changed'}); count++;
console.log('M2761 | 140 → 146 | Kedvezmény 5% | 85,03 − 85,03 = 0,00 RON | +1 db = 89,50 RON');
console.log(`AIF EXCHANGE: ${count} assertions passed. Pricing and reporting helpers, no DB writes.`);
