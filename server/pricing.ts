export interface ProductSizeOption {
  name: string;
  short?: string;
  price: number;
}

export interface ProductExtraOption {
  name: string;
  price: number;
}

export interface CatalogProduct {
  id: number;
  name: string;
  base_price: number;
  promo_price: number | null;
  available: number | boolean;
  sizes: ProductSizeOption[];
  extras: ProductExtraOption[];
}

export interface CartQuoteItemInput {
  productId: number;
  sizeName?: string | null;
  selectedExtras?: string[];
  quantity: number;
  notes?: string;
}

export interface DiscountRule {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  min_order: number;
  active: number | boolean;
  expires_at?: string | null;
}

export interface ComputedOrderItem {
  productId: number;
  productName: string;
  sizeName: string | null;
  unitPrice: number;
  extras: ProductExtraOption[];
  extrasTotal: number;
  quantity: number;
  lineTotal: number;
  notes: string;
}

export interface QuoteResult {
  items: ComputedOrderItem[];
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  appliedCode: string | null;
  totalAmount: number;
}

export function calculateOrderQuote(params: {
  requestedItems: CartQuoteItemInput[];
  productsById: Map<number, CatalogProduct>;
  orderType: 'delivery' | 'pickup';
  configuredDeliveryFee: number;
  minOrderAmount: number;
  discountRule?: DiscountRule | null;
  now?: Date;
}): QuoteResult {
  const {
    requestedItems,
    productsById,
    orderType,
    configuredDeliveryFee,
    minOrderAmount,
    discountRule,
    now = new Date(),
  } = params;

  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const computedItems: ComputedOrderItem[] = [];
  let subtotal = 0;

  for (const rawItem of requestedItems) {
    const qty = Math.floor(Number(rawItem.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 50) {
      throw new Error('Item quantity must be between 1 and 50.');
    }

    const product = productsById.get(Number(rawItem.productId));
    if (!product) {
      throw new Error('One of the selected menu items no longer exists.');
    }
    if (!product.available) {
      throw new Error(`"${product.name}" is currently unavailable.`);
    }

    let unitPrice =
      product.promo_price !== null && product.promo_price > 0
        ? product.promo_price
        : product.base_price;
    let resolvedSizeName: string | null = null;

    if (product.sizes.length > 0) {
      const requestedSize = (rawItem.sizeName ?? '').trim().toLowerCase();
      const matchedSize =
        product.sizes.find(
          (s) =>
            s.name.toLowerCase() === requestedSize ||
            (s.short && s.short.toLowerCase() === requestedSize),
        ) ?? product.sizes[0];
      unitPrice = matchedSize.price;
      resolvedSizeName = matchedSize.name;
    }

    const selectedExtraNames = Array.isArray(rawItem.selectedExtras)
      ? rawItem.selectedExtras
      : [];
    const matchedExtras: ProductExtraOption[] = [];
    let extrasTotal = 0;

    for (const extraName of selectedExtraNames) {
      const match = product.extras.find(
        (ex) => ex.name.toLowerCase() === String(extraName).trim().toLowerCase(),
      );
      if (match && !matchedExtras.some((m) => m.name === match.name)) {
        matchedExtras.push({ name: match.name, price: match.price });
        extrasTotal += match.price;
      }
    }

    const lineTotal = Math.round((unitPrice + extrasTotal) * qty);
    subtotal += lineTotal;

    computedItems.push({
      productId: product.id,
      productName: product.name,
      sizeName: resolvedSizeName,
      unitPrice,
      extras: matchedExtras,
      extrasTotal,
      quantity: qty,
      lineTotal,
      notes: String(rawItem.notes ?? '').trim().slice(0, 200),
    });
  }

  if (orderType === 'delivery' && minOrderAmount > 0 && subtotal < minOrderAmount) {
    throw new Error(
      `Minimum delivery order is PKR ${minOrderAmount.toLocaleString('en-PK')}.`,
    );
  }

  const deliveryFee =
    orderType === 'delivery' ? Math.max(0, Math.round(configuredDeliveryFee)) : 0;

  let discountAmount = 0;
  let appliedCode: string | null = null;

  if (discountRule) {
    if (!discountRule.active) {
      throw new Error('This discount code is no longer active.');
    }
    if (discountRule.expires_at && new Date(discountRule.expires_at) < now) {
      throw new Error('This discount code has expired.');
    }
    if (subtotal < discountRule.min_order) {
      throw new Error(
        `Code ${discountRule.code} requires a minimum subtotal of PKR ${discountRule.min_order.toLocaleString('en-PK')}.`,
      );
    }
    if (discountRule.type === 'percent') {
      discountAmount = Math.round((subtotal * discountRule.value) / 100);
    } else {
      discountAmount = Math.round(discountRule.value);
    }
    discountAmount = Math.max(0, Math.min(subtotal, discountAmount));
    appliedCode = discountRule.code;
  }

  const totalAmount = Math.max(0, subtotal + deliveryFee - discountAmount);

  return {
    items: computedItems,
    subtotal,
    deliveryFee,
    discountAmount,
    appliedCode,
    totalAmount,
  };
}

export function sanitizeWhatsAppNumber(raw: string): string {
  return String(raw ?? '').replace(/\D/g, '');
}

export function formatWhatsAppOrderMessage(params: {
  restaurantName: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  area?: string;
  orderType: 'delivery' | 'pickup';
  paymentMethod: string;
  items: ComputedOrderItem[];
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  instructions?: string;
  currency?: string;
}): string {
  const cur = params.currency || 'PKR';
  const fmt = (n: number) => `${cur} ${Math.round(n).toLocaleString('en-US')}`;

  const lines: string[] = [
    params.restaurantName.toUpperCase(),
    'NEW CUSTOMER ORDER',
    '',
    `Order Number: ${params.orderNumber}`,
    '',
    'CUSTOMER DETAILS',
    `Name: ${params.customerName}`,
    `Phone: ${params.customerPhone}`,
    params.orderType === 'delivery'
      ? `Address: ${params.deliveryAddress}${params.area ? ` (${params.area})` : ''}`
      : 'Address: Self Pickup at Restaurant',
    '',
    'ORDER ITEMS',
  ];

  params.items.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.productName}`);
    if (item.sizeName) lines.push(`Size: ${item.sizeName}`);
    if (item.extras.length > 0) {
      lines.push(`Extras: ${item.extras.map((e) => e.name).join(', ')}`);
    }
    lines.push(`Quantity: ${item.quantity}`);
    lines.push(`Price: ${fmt(item.lineTotal)}`);
    if (item.notes) lines.push(`Note: ${item.notes}`);
    lines.push('');
  });

  lines.push(`Subtotal: ${fmt(params.subtotal)}`);
  lines.push(`Delivery: ${fmt(params.deliveryFee)}`);
  lines.push(`Discount: ${fmt(params.discountAmount)}`);
  lines.push('');
  lines.push(`TOTAL: ${fmt(params.totalAmount)}`);
  lines.push('');
  lines.push(`Payment Method: ${params.paymentMethod}`);
  lines.push(`Order Type: ${params.orderType === 'delivery' ? 'Delivery' : 'Pickup'}`);

  if (params.instructions?.trim()) {
    lines.push('');
    lines.push('Customer Instructions:');
    lines.push(params.instructions.trim());
  }

  lines.push('');
  lines.push('Please confirm this order.');

  return lines.join('\n');
}

export function buildWhatsAppClickToChatUrl(
  businessWhatsAppNumber: string,
  message: string,
): string | null {
  const clean = sanitizeWhatsAppNumber(businessWhatsAppNumber);
  if (clean.length < 8) return null;
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export interface FinancialOrderRecord {
  order_status: string;
  payment_status: string;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
}

export interface FinancialPaymentRecord {
  amount: number;
  type: 'payment' | 'refund';
  method: string;
}

export interface FinancialExpenseRecord {
  category: string;
  amount: number;
}

export interface FinancialSummary {
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  paidOrders: number;
  unpaidOrders: number;
  grossSales: number;
  discounts: number;
  deliveryCharges: number;
  refunds: number;
  netSales: number;
  paymentsCollected: number;
  outstandingCustomerPayments: number;
  totalExpenses: number;
  operatingResult: number;
  averageOrderValue: number;
}

export function computeFinancialSummary(
  orders: FinancialOrderRecord[],
  payments: FinancialPaymentRecord[],
  expenses: FinancialExpenseRecord[],
): FinancialSummary {
  let completedOrders = 0;
  let cancelledOrders = 0;
  let paidOrders = 0;
  let unpaidOrders = 0;
  let grossSales = 0;
  let discounts = 0;
  let deliveryCharges = 0;
  let outstandingCustomerPayments = 0;

  for (const o of orders) {
    if (o.order_status === 'Cancelled') {
      cancelledOrders += 1;
      continue;
    }
    if (o.order_status === 'Completed') {
      completedOrders += 1;
      grossSales += o.subtotal + o.delivery_fee;
      discounts += o.discount_amount;
      deliveryCharges += o.delivery_fee;
    }
    if (o.payment_status === 'Paid') {
      paidOrders += 1;
    } else if (o.payment_status === 'Unpaid' || o.payment_status === 'Partially Paid') {
      unpaidOrders += 1;
    }
    const owed = Math.max(0, o.total_amount - o.paid_amount);
    outstandingCustomerPayments += owed;
  }

  let totalPaymentIn = 0;
  let refunds = 0;
  for (const p of payments) {
    if (p.type === 'refund') refunds += p.amount;
    else totalPaymentIn += p.amount;
  }

  const netSales = Math.max(0, grossSales - discounts - refunds);
  const paymentsCollected = totalPaymentIn - refunds;
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
  const operatingResult = netSales - totalExpenses;
  const averageOrderValue =
    completedOrders > 0 ? Math.round(netSales / completedOrders) : 0;

  return {
    totalOrders: orders.length,
    completedOrders,
    cancelledOrders,
    paidOrders,
    unpaidOrders,
    grossSales,
    discounts,
    deliveryCharges,
    refunds,
    netSales,
    paymentsCollected,
    outstandingCustomerPayments,
    totalExpenses,
    operatingResult,
    averageOrderValue,
  };
}
