// PDF és Excel: az áruérték, az engedmény és a pénzmozgás külön adat.
// A bizonylatkor érvényes árat használjuk, nem a mai katalógust.
const bani = value => Math.round(Number(value ?? 0) * 100);

function prices(list, rate, quantity, total) {
  const gross = bani(list) * Number(quantity);
  const discount = Math.max(0, gross - bani(total));
  const pct = Number(rate) > 0 ? Number(rate) : gross > 0 ? discount * 100 / gross : 0;
  return { listPrice: bani(list) / 100, discountPercent: Math.round(pct * 100) / 100, discount: discount / 100 };
}

export function returnedPrices(e) {
  const saved = e.original_snapshot || {};
  const old = e.source_line || {};
  const prior = old.raw?.discount || {};
  return prices(saved.listPrice ?? prior.listPrice ?? old.list_price ?? e.return_unit_credit,
    saved.discountPercent ?? prior.discountPercent ?? old.discount_percent, e.returned_qty, e.return_credit);
}

export function issuedPrices(line) {
  const saved = line.raw?.discount || line.discount || {};
  return prices(saved.listPrice ?? line.unit_price, saved.discountPercent, line.quantity, line.line_total);
}

// Ugyanaz a szabály, mint a műszakzárásban. Cserénél csak a különbözet
// számít a forgalomba. A korábbi engedményt csak igazolt, teljes pénzbeli
// visszatérítésnél fordítjuk vissza. Egy többsoros bizonylatot együtt nézünk.
export function exchangeAuditTotals(members) {
  const primary = members.find(e => e.original_snapshot?.returnBatchPrimary === true) || members[0];
  const expected = Number(primary.original_snapshot?.returnBatchCount || 1);
  const sum = field => members.reduce((n, e) => n + bani(e[field]), 0);
  const returned = sum('return_credit');
  const difference = sum('difference');
  const net = members.filter(e => e.source_sale_type !== 'credit').reduce((n,e) => n + bani(e.difference), 0);
  const goods = members.flatMap(e => e.replacement_lines || e.new_lines || []);
  const payments = members.flatMap(e => e.settlements || []);
  const booked = payments.reduce((n,p) => n + (p.direction === 'out' ? -1 : 1) * bani(p.amount), 0);
  const restored = members.reduce((n,e) => n + bani(e.original_snapshot?.voucherRefund?.restored), 0);
  const incomplete = expected !== members.length || (expected > 1 &&
    members.filter(e => e.original_snapshot?.returnBatchPrimary === true).length !== 1);
  const mismatch = difference !== sum('replacement_total') - returned ||
    goods.reduce((n,r) => n + bani(r.line_total), 0) !== sum('replacement_total') ||
    booked - restored !== difference;
  const refund = !incomplete && !mismatch && !goods.length && !restored && returned > 0 &&
    difference === -returned && payments.every(p => p.direction === 'out');
  const reversed = refund ? members.filter(e => e.original_snapshot?.sourceKind !== 'exchange_line' &&
    !e.source_exchange_line_id && e.source_sale_status === 'completed' && ['sale','reservation'].includes(e.source_sale_type))
    .reduce((n,e) => n + bani(returnedPrices(e).discount), 0) : 0;
  return { incomplete, mismatch, discountAdjustment: -reversed / 100, grossAdjustment: (net - reversed) / 100 };
}
