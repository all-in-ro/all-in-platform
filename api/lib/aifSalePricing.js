// Pure pricing shared by the register screen, SMS quote and server checkout.
// List prices are numeric(...,2) and discount_percent is numeric(7,3).
// With prices in bani, 100000 thousandths of a percentage point = 100%.
const SCALE = 100000n;
const bani = value => Math.round(Number(value) * 100);
const asRate = value => Math.round(Math.min(100, Math.max(0, Number(value) || 0)) * 1000);

export function priceShopCart(lines, credit = false) {
  const rows = lines.map((line, index) => {
    const unit = bani(line.listPrice);
    const rate = asRate(line.discountPercent);
    const gross = unit * line.quantity;
    if (!Number.isSafeInteger(gross) || gross < 0 || !Number.isSafeInteger(line.quantity) || line.quantity < 1) {
      throw Object.assign(new Error("Érvénytelen kosártétel."), { statusCode: 400 });
    }
    const exact = BigInt(gross) * BigInt(rate);
    return { index, id: String(line.variantId), unit, gross, rate,
      discount: Number(exact / SCALE), fraction: Number(exact % SCALE) };
  });
  const subtotal = rows.reduce((sum, row) => sum + row.gross, 0);
  if (!Number.isSafeInteger(subtotal)) {
    throw Object.assign(new Error("Túl nagy kosárérték."), { statusCode: 400 });
  }

  // The quick button writes the same percentage to every row. The fiscal
  // receipt rounds the DISCOUNT once, including a half-ban tie, then subtracts.
  const receiptDiscount = !credit && rows.length > 0 && rows[0].rate > 0 &&
    rows.every(row => row.rate === rows[0].rate);
  if (receiptDiscount) {
    const target = Number((BigInt(subtotal) * BigInt(rows[0].rate) + SCALE / 2n) / SCALE);
    const remaining = target - rows.reduce((sum, row) => sum + row.discount, 0);
    // Largest remainders first. Break ties independently of scan order.
    const ranked = [...rows].sort((a, b) => b.fraction - a.fraction || b.gross - a.gross ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : a.index - b.index));
    for (let i = 0; i < remaining; i++) ranked[i].discount++;
  } else {
    // Separate item discounts and open credit retain the existing unit rule.
    for (const row of rows) {
      row.discount = Number(BigInt(row.unit) * BigInt(row.rate) / SCALE) * lines[row.index].quantity;
    }
  }

  const priced = rows.map(row => {
    const net = row.gross - row.discount;
    return {
      discountPercent: row.rate / 1000,
      percentDiscountAmount: row.discount / 100,
      baseLineTotal: net / 100,
      baseUnitPrice: Math.round(net / lines[row.index].quantity) / 100,
    };
  });
  const discount = rows.reduce((sum, row) => sum + row.discount, 0);
  return { receiptDiscount, subtotal: subtotal / 100, percentDiscountedTotal: (subtotal - discount) / 100, lines: priced };
}

// Refunds use unit_price * returned_qty. Only split the receipt rows when
// the paid amount cannot be divided into equal units. Stock moves once.
// Preserve both the percentage-only base and any later fixed/SMS discount.
export function splitShopSaleLine(line) {
  const qty = line.quantity;
  const paid = bani(line.lineTotal);
  const highQty = paid % qty;
  if (!highQty) return [line];

  const base = bani(line.baseLineTotal);
  const highBase = Math.floor(base / qty) * highQty + Math.min(base % qty, highQty);
  const lowUnit = Math.floor(paid / qty);
  function part(quantity, unit, baseAmount) {
    const gross = bani(line.listPrice) * quantity;
    const total = unit * quantity;
    return {
      ...line, quantity,
      unitPrice: unit / 100, lineTotal: total / 100,
      baseUnitPrice: Math.round(baseAmount / quantity) / 100, baseLineTotal: baseAmount / 100,
      percentDiscountAmount: (gross - baseAmount) / 100,
      extraDiscountAmount: (baseAmount - total) / 100,
      lineDiscount: (gross - total) / 100,
    };
  }
  return [part(qty - highQty, lowUnit, base - highBase), part(highQty, lowUnit + 1, highBase)];
}
