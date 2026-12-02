// AIF_CASH_CARD_PAYMENT_20261202
// cash_card is an API/UI choice, never a ledger payment method. Real payments
// remain two positive cash/card entries linked to ONE sale and transaction.
const splitError = (message, code = 'cash_card_payment_invalid', statusCode = 400) =>
  Object.assign(new Error(message), { code, statusCode });

export function aifPaymentBani(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const raw = String(value).trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ''] = raw.split('.');
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(n) && n >= 0 && n <= 99999999999999 ? n : null;
}

export function aifValidateCashCardPayment(method, input, total, hasVoucher = false) {
  if (method !== 'cash_card') {
    if (input != null) throw splitError('A készpénz + kártya felosztás csak a két fizetési mód együttes kijelölésével használható.');
    return null;
  }
  if (hasVoucher) throw splitError('Az ajándékutalvány mellett egyetlen ráfizetési mód választható.', 'cash_card_voucher_not_supported');
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => key !== 'cash' && key !== 'card')) {
    throw splitError('Add meg külön a készpénz és a bankkártya összegét.');
  }
  const cash = aifPaymentBani(input.cash), card = aifPaymentBani(input.card);
  if (cash === null || card === null || cash <= 0 || card <= 0) {
    throw splitError('Mindkét fizetés pozitív összeg legyen, legfeljebb két tizedessel.');
  }
  if (total !== undefined) {
    const expected = aifPaymentBani(total);
    if (expected === null || cash + card !== expected) {
      throw splitError('A készpénz és a bankkártya összege nem egyezik a szerver által számolt fizetendő összeggel. Ellenőrizd a kosarat és a felosztást.', 'cash_card_payment_total_changed', 409);
    }
  }
  return { cash: cash / 100, card: card / 100 };
}

// A real checkout split is distinct from historic per-product payment-method
// corrections. Never guess a split from the generic legacy mixed label.
export function aifReadCashCardPayment(rows) {
  if (!Array.isArray(rows) || rows.length !== 2 || rows.some(p =>
      p.raw?.cashCardPayment !== true || p.raw?.correctionLineId || p.customer_payment_id != null)) return null;
  const cash = rows.find(p => p.method === 'cash'), card = rows.find(p => p.method === 'card');
  const c = aifPaymentBani(cash?.amount), k = aifPaymentBani(card?.amount);
  return c !== null && k !== null && c > 0 && k > 0 ? { cash:c/100, card:k/100 } : null;
}

// SQL aggregate over payment rows (not a line join, so quantities never multiply).
// Only callers' hardcoded SQL aliases are accepted.
export function aifCashCardAggregateSql(alias = 'p') {
  if (!['p','pm','sp'].includes(alias)) throw new Error('Invalid internal payment alias');
  const p = alias;
  return `CASE WHEN count(*)=2 AND count(DISTINCT ${p}.method)=2
    AND bool_and(${p}.method IN ('cash','card') AND ${p}.amount>0
      AND ${p}.customer_payment_id IS NULL
      AND COALESCE(${p}.raw->>'cashCardPayment','')='true'
      AND NOT (COALESCE(${p}.raw,'{}'::jsonb) ? 'correctionLineId'))
    THEN jsonb_build_object('cash',sum(${p}.amount) FILTER (WHERE ${p}.method='cash'),
      'card',sum(${p}.amount) FILTER (WHERE ${p}.method='card')) ELSE NULL END`;
}

// Only for reports which need line-level amounts: deterministic proportional
// cash allocation in integer bani, card is each line's exact complement.
// This is an allocation for presentation, not a second payment ledger.
export function aifAllocateCashCardToLines(split, values) {
  const cash = aifPaymentBani(split?.cash), card = aifPaymentBani(split?.card);
  const cents = values.map(aifPaymentBani);
  if (cash === null || card === null || cash <= 0 || card <= 0 || cents.some(n=>n===null)) {
    throw splitError('A megosztott fizetés összege hibás.', 'cash_card_report_mismatch', 409);
  }
  const total = cents.reduce((a,b)=>a+b,0);
  if (!Number.isSafeInteger(total) || total !== cash+card) {
    throw splitError('A megosztott fizetés és a bizonylat terméksorai eltérnek.', 'cash_card_report_mismatch', 409);
  }
  const numerator=BigInt(cash), denominator=BigInt(total);
  let cumulative=0n, allocated=0n;
  return cents.map(n=>{
    cumulative+=BigInt(n);
    const target=(2n*cumulative*numerator+denominator)/(2n*denominator);
    const cashPart=Number(target-allocated); allocated=target;
    return {cash:cashPart/100,card:(n-cashPart)/100};
  });
}
