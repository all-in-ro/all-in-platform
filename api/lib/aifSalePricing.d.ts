type ShopCartPriceInput = {
  variantId: string;
  listPrice: number;
  quantity: number;
  discountPercent: number;
};

type ShopLinePrice = {
  discountPercent: number;
  baseUnitPrice: number;
  baseLineTotal: number;
  percentDiscountAmount: number;
};

export function priceShopCart(lines: readonly ShopCartPriceInput[], credit?: boolean): {
  receiptDiscount: boolean;
  subtotal: number;
  percentDiscountedTotal: number;
  lines: ShopLinePrice[];
};

export function splitShopSaleLine<T extends ShopCartPriceInput & ShopLinePrice & {
  unitPrice: number;
  lineTotal: number;
  extraDiscountAmount: number;
  lineDiscount: number;
}>(line: T): T[];
