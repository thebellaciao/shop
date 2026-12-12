import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppClickToChatUrl,
  calculateOrderQuote,
  computeFinancialSummary,
  formatWhatsAppOrderMessage,
  type CatalogProduct,
} from './pricing';

const sampleProducts = new Map<number, CatalogProduct>([
  [
    1,
    {
      id: 1,
      name: 'Chicken Tikka Pizza',
      base_price: 599,
      promo_price: null,
      available: true,
      sizes: [
        { name: 'Small', short: 'S', price: 599 },
        { name: 'Medium', short: 'M', price: 999 },
        { name: 'Large', short: 'L', price: 1399 },
      ],
      extras: [{ name: 'Extra Cheese', price: 150 }],
    },
  ],
  [
    2,
    {
      id: 2,
      name: 'Fries',
      base_price: 350,
      promo_price: 300,
      available: true,
      sizes: [],
      extras: [],
    },
  ],
  [
    3,
    {
      id: 3,
      name: 'Sold Out Item',
      base_price: 500,
      promo_price: null,
      available: false,
      sizes: [],
      extras: [],
    },
  ],
]);

test('calculateOrderQuote computes size, extras, promo price, delivery fee, and discount accurately', () => {
  const quote = calculateOrderQuote({
    requestedItems: [
      {
        productId: 1,
        sizeName: 'Large',
        selectedExtras: ['Extra Cheese'],
        quantity: 2,
      },
      {
        productId: 2,
        quantity: 1,
      },
    ],
    productsById: sampleProducts,
    orderType: 'delivery',
    configuredDeliveryFee: 150,
    minOrderAmount: 500,
    discountRule: {
      code: 'BELLA10',
      type: 'percent',
      value: 10,
      min_order: 1000,
      active: true,
    },
  });

  // (1399 + 150) * 2 = 3098 + 300 = 3398 subtotal
  assert.equal(quote.subtotal, 3398);
  assert.equal(quote.deliveryFee, 150);
  // 10% of 3398 = 340
  assert.equal(quote.discountAmount, 340);
  assert.equal(quote.totalAmount, 3398 + 150 - 340);
});

test('calculateOrderQuote rejects unavailable items and pickup skips delivery fee', () => {
  assert.throws(
    () =>
      calculateOrderQuote({
        requestedItems: [{ productId: 3, quantity: 1 }],
        productsById: sampleProducts,
        orderType: 'delivery',
        configuredDeliveryFee: 150,
        minOrderAmount: 0,
      }),
    /unavailable/i,
  );

  const pickupQuote = calculateOrderQuote({
    requestedItems: [{ productId: 2, quantity: 1 }],
    productsById: sampleProducts,
    orderType: 'pickup',
    configuredDeliveryFee: 150,
    minOrderAmount: 500,
  });
  assert.equal(pickupQuote.deliveryFee, 0);
  assert.equal(pickupQuote.totalAmount, 300);
});

test('formatWhatsAppOrderMessage and buildWhatsAppClickToChatUrl format and encode properly', () => {
  const msg = formatWhatsAppOrderMessage({
    restaurantName: 'Bella Ciao Pizza Point',
    orderNumber: 'BC-00001',
    customerName: 'Ali Raza',
    customerPhone: '03001234567',
    deliveryAddress: 'Main Bazar, Wazirabad',
    orderType: 'delivery',
    paymentMethod: 'Cash on Delivery',
    items: [
      {
        productId: 1,
        productName: 'Chicken Tikka Pizza',
        sizeName: 'Large',
        unitPrice: 1399,
        extras: [],
        extrasTotal: 0,
        quantity: 2,
        lineTotal: 2798,
        notes: '',
      },
    ],
    subtotal: 2798,
    deliveryFee: 150,
    discountAmount: 0,
    totalAmount: 2948,
    instructions: 'Please call before delivery.',
  });

  assert.match(msg, /Order Number: BC-00001/);
  assert.match(msg, /TOTAL: PKR 2,948/);
  assert.match(msg, /Please confirm this order\./);

  const url = buildWhatsAppClickToChatUrl('+92 300 1234567', msg);
  assert.ok(url);
  assert.ok(url.startsWith('https://wa.me/923001234567?text='));
  assert.ok(url.includes('%0A'));
});

test('computeFinancialSummary distinguishes Gross Sales, Net Sales, Cash Collected, Expenses, and Operating Result', () => {
  const summary = computeFinancialSummary(
    [
      {
        order_status: 'Completed',
        payment_status: 'Paid',
        subtotal: 2000,
        delivery_fee: 150,
        discount_amount: 200,
        total_amount: 1950,
        paid_amount: 1950,
      },
      {
        order_status: 'Completed',
        payment_status: 'Unpaid',
        subtotal: 1000,
        delivery_fee: 100,
        discount_amount: 0,
        total_amount: 1100,
        paid_amount: 0,
      },
      {
        order_status: 'Cancelled',
        payment_status: 'Unpaid',
        subtotal: 500,
        delivery_fee: 0,
        discount_amount: 0,
        total_amount: 500,
        paid_amount: 0,
      },
    ],
    [
      { amount: 1950, type: 'payment', method: 'Cash on Delivery' },
      { amount: 100, type: 'refund', method: 'Cash on Delivery' },
    ],
    [{ category: 'Food ingredients', amount: 1200 }],
  );

  assert.equal(summary.totalOrders, 3);
  assert.equal(summary.completedOrders, 2);
  assert.equal(summary.cancelledOrders, 1);
  assert.equal(summary.grossSales, 3250);
  assert.equal(summary.discounts, 200);
  assert.equal(summary.refunds, 100);
  assert.equal(summary.netSales, 2950);
  assert.equal(summary.paymentsCollected, 1850);
  assert.equal(summary.outstandingCustomerPayments, 1100);
  assert.equal(summary.totalExpenses, 1200);
  assert.equal(summary.operatingResult, 1750);
});
