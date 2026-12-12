import {
  buildWhatsAppClickToChatUrl,
  calculateOrderQuote,
  formatWhatsAppOrderMessage,
  type CartQuoteItemInput,
  type CatalogProduct,
  type DiscountRule,
} from '../../server/pricing';
import type {
  OrderConfirmationResult,
  Product,
  ServerQuote,
  StorefrontData,
  StorefrontSettings,
} from '../types';

const STATIC_ORDERS_KEY = 'bc_static_orders_v1';

const DEFAULT_MAPS_URL =
  'https://www.google.com/maps/place/The+Bella+Ciao+Pizza+Point/@32.0386056,74.1433129,18z/data=!4m16!1m8!3m7!1s0x3918d5001d2728d3:0x2a4fd73245ad2a1b!2sThe+Bella+Ciao+Pizza+Point!8m2!3d32.0386044!4d74.1439805!10e9!16s%2Fg%2F11z_jwmnw0!3m6!1s0x3918d5001d2728d3!8m2!3d32.0386044!4d74.1439805!10e9!16s%2Fg%2F11z_jwmnw0?entry=ttu&g_ep=EgoyMDI2MTIwOC4wIKXMDSoASAFQAw%3D%3D';

const PIZZA_EXTRAS = [
  { name: 'Extra Cheese', price: 150 },
  { name: 'Extra Chicken Topping', price: 200 },
  { name: 'Garlic Mayo Dip', price: 80 },
  { name: 'Jalapenos & Olives', price: 100 },
];

const BURGER_EXTRAS = [
  { name: 'Extra Cheese Slice', price: 80 },
  { name: 'Add Regular Fries', price: 200 },
  { name: 'Garlic Mayo Dip', price: 70 },
];

const CLASSIC_SIZES = [
  { name: 'Small', short: 'S', price: 599 },
  { name: 'Medium', short: 'M', price: 999 },
  { name: 'Large', short: 'L', price: 1399 },
  { name: 'Family', short: 'F', price: 1799 },
];

const SPECIAL_CRUST_SIZES = [
  { name: 'Small', short: 'S', price: 799 },
  { name: 'Medium', short: 'M', price: 1199 },
  { name: 'Large', short: 'L', price: 1599 },
  { name: 'Family', short: 'F', price: 2199 },
];

const LAZANIA_SIZES = [
  { name: 'Large', short: 'L', price: 1599 },
  { name: 'Family', short: 'F', price: 2199 },
];

const CLASSIC_IMG = './src/assets/images/product_classic_pizza_1796930483030.jpg';
const CRUST_IMG = './src/assets/images/product_special_crust_pizza_1796930483884.jpg';
const BURGER_IMG = './src/assets/images/product_zinger_burger_fries_1796930484391.jpg';
const HERO_IMG_1 = './src/assets/images/hero_bella_ciao_feast_1796930482756.jpg';
const HERO_IMG_2 = './src/assets/images/hero_special_crust_banner_1796930483237.jpg';

const STATIC_DISCOUNT_CODES: DiscountRule[] = [
  {
    code: 'BELLACIAO10',
    type: 'percent',
    value: 10,
    min_order: 1000,
    active: 1,
    expires_at: null,
  },
];

export const STATIC_STOREFRONT: StorefrontData = {
  settings: {
    restaurant_name: 'Bella Ciao Pizza Point',
    tagline: '',
    logo_url: './uploads/bella-ciao-logo.png',
    logo_is_placeholder_crop: false,
    address:
      'Post Office, Sialkot-Wazirabad Rd, Winjowali Cheema Colony, Wazirabad, 52000, Pakistan',
    maps_url: DEFAULT_MAPS_URL,
    phone: '0327 0990033',
    whatsapp_number: '923270990033',
    opening_hours: '2:00 PM – 2:00 AM (Sun till 12:00 AM)',
    delivery_fee: 150,
    min_order_amount: 500,
    currency: 'PKR',
    payment_methods: ['Cash on Delivery', 'JazzCash / EasyPaisa', 'Bank Transfer'],
    social_links: { facebook: '', instagram: '', tiktok: '' },
    announcement_bar: {
      enabled: true,
      message: 'Freshly baked pizzas & special crust creations in Wazirabad',
      hoursText: '2:00 PM – 2:00 AM',
      deliveryPromo: 'Fast Delivery & Self Pickup',
    },
    why_choose_us: [
      {
        title: 'Freshly Prepared Food',
        description:
          'Dough hand-stretched and baked to order when your ticket reaches our kitchen.',
      },
      {
        title: 'Quality Ingredients',
        description:
          'Carefully sourced meats, cheeses, and spices prepared in a clean kitchen.',
      },
      {
        title: 'Convenient Ordering',
        description:
          'Select sizes and extras in seconds and confirm directly with our team via WhatsApp.',
      },
      {
        title: 'Delivery and Pickup',
        description:
          'Choose doorstep delivery across Wazirabad or quick self-pickup at our counter.',
      },
    ],
    language: 'en',
    urdu_enabled: true,
  },
  categories: [
    {
      id: 1,
      name: 'Classic Pizza',
      slug: 'classic-pizza',
      description: 'Signature baked pizzas in S, M, L & Family sizes',
      display_order: 1,
      active: 1,
    },
    {
      id: 2,
      name: 'Special Crust',
      slug: 'special-crust',
      description: 'Kebab stuffed, Crown crust & Bella Ciao Lazania',
      display_order: 2,
      active: 1,
    },
    {
      id: 3,
      name: 'Special Deals',
      slug: 'special-deals',
      description: 'Combo meals and value deals',
      display_order: 3,
      active: 1,
    },
    {
      id: 4,
      name: 'Burgers',
      slug: 'burgers',
      description: 'Crispy Zinger, Double Decker & Smoky Beef burgers',
      display_order: 4,
      active: 1,
    },
    {
      id: 5,
      name: 'Other Food Items',
      slug: 'other-food-items',
      description: 'Calzones, crispy wings, oven-baked pasta & fries',
      display_order: 5,
      active: 1,
    },
  ],
  products: [
    {
      id: 1,
      category_id: 1,
      name: 'Tikka Pizza (Sample)',
      description:
        'Classic Pakistani spiced chicken tikka chunks, red onions, and melted mozzarella. Edit price in Admin.',
      image_url: CLASSIC_IMG,
      base_price: 599,
      promo_price: null,
      sizes: CLASSIC_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: 'Standard 12 min bake',
      display_order: 1,
    },
    {
      id: 2,
      category_id: 1,
      name: 'Fajita Pizza (Sample)',
      description:
        'Seasoned fajita chicken strips, bell peppers, onions, and signature pizza sauce. Edit price in Admin.',
      image_url: HERO_IMG_1,
      base_price: 599,
      promo_price: null,
      sizes: CLASSIC_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: 'Standard 12 min bake',
      display_order: 2,
    },
    {
      id: 3,
      category_id: 1,
      name: 'Malai Boti Pizza (Sample)',
      description:
        'Creamy malai boti chicken topped with mozzarella and mild herbs. Edit price in Admin.',
      image_url: CLASSIC_IMG,
      base_price: 599,
      promo_price: null,
      sizes: CLASSIC_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 3,
    },
    {
      id: 4,
      category_id: 1,
      name: 'Creamy Chicken Pizza (Sample)',
      description:
        'Rich white garlic cream base with tender chicken and sweet corn. Edit price in Admin.',
      image_url: CLASSIC_IMG,
      base_price: 599,
      promo_price: null,
      sizes: CLASSIC_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 4,
    },
    {
      id: 5,
      category_id: 1,
      name: 'Vegetable Pizza (Sample)',
      description:
        'Crisp bell peppers, sweet corn, olives, mushrooms, and tomatoes. Edit price in Admin.',
      image_url: HERO_IMG_1,
      base_price: 599,
      promo_price: null,
      sizes: CLASSIC_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 5,
    },
    {
      id: 6,
      category_id: 2,
      name: 'Kebab Crust Pizza (Sample)',
      description:
        'Seekh kebab stuffed outer crust with spiced chicken and dual cheese. Edit price in Admin.',
      image_url: CRUST_IMG,
      base_price: 799,
      promo_price: null,
      sizes: SPECIAL_CRUST_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: 'Extra 3 min bake',
      display_order: 1,
    },
    {
      id: 7,
      category_id: 2,
      name: 'Crown Crust Pizza (Sample)',
      description:
        'Signature crown rim filled with grilled kebab bites and creamy drizzle. Edit price in Admin.',
      image_url: CRUST_IMG,
      base_price: 799,
      promo_price: null,
      sizes: SPECIAL_CRUST_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: 'Signature crown crust',
      display_order: 2,
    },
    {
      id: 8,
      category_id: 2,
      name: 'Chicken Stuff Crust (Sample)',
      description:
        'Cheese and tender chicken stuffed directly inside the golden crust edge. Edit price in Admin.',
      image_url: CRUST_IMG,
      base_price: 799,
      promo_price: null,
      sizes: SPECIAL_CRUST_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 3,
    },
    {
      id: 9,
      category_id: 2,
      name: 'Bella Ciao Special Lazania Pizza (Sample)',
      description:
        'Loaded multi-layer house specialty pizza in Large & Family sizes. Edit price in Admin.',
      image_url: CRUST_IMG,
      base_price: 1599,
      promo_price: null,
      sizes: LAZANIA_SIZES,
      extras: PIZZA_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: 'House flagship',
      display_order: 4,
    },
    {
      id: 10,
      category_id: 3,
      name: 'Family Feast Deal (Sample)',
      description: '1 Large Classic Pizza + 1 Zinger Burger + Fries (editable sample deal).',
      image_url: HERO_IMG_1,
      base_price: 2199,
      promo_price: 1999,
      sizes: [],
      extras: PIZZA_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: 'Bundle deal',
      display_order: 1,
    },
    {
      id: 11,
      category_id: 3,
      name: 'Duo Crunch Combo (Sample)',
      description: '2 Medium Classic Pizzas + 1.5L Drink (editable sample deal).',
      image_url: CLASSIC_IMG,
      base_price: 2150,
      promo_price: 1899,
      sizes: [],
      extras: PIZZA_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: 'Bundle deal',
      display_order: 2,
    },
    {
      id: 12,
      category_id: 4,
      name: 'Zinger Burger (Sample)',
      description:
        'Crispy fried chicken fillet, lettuce, and house burger sauce in a toasted bun. Edit price in Admin.',
      image_url: BURGER_IMG,
      base_price: 450,
      promo_price: null,
      sizes: [],
      extras: BURGER_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: '',
      display_order: 1,
    },
    {
      id: 13,
      category_id: 4,
      name: 'Zinger Cheese Burger (Sample)',
      description:
        'Crispy zinger fillet layered with melted cheddar cheese and signature dressing. Edit price in Admin.',
      image_url: BURGER_IMG,
      base_price: 520,
      promo_price: null,
      sizes: [],
      extras: BURGER_EXTRAS,
      available: true,
      featured: true,
      is_sample: true,
      prep_notes: '',
      display_order: 2,
    },
    {
      id: 14,
      category_id: 4,
      name: 'Double Decker Zinger Burger (Sample)',
      description: 'Two crispy chicken fillets, double cheese, and fresh crunch. Edit price in Admin.',
      image_url: BURGER_IMG,
      base_price: 750,
      promo_price: null,
      sizes: [],
      extras: BURGER_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 3,
    },
    {
      id: 15,
      category_id: 4,
      name: 'Smoky Beef Burger (Sample)',
      description: 'Char-grilled beef patty with smoky sauce and melted cheese. Edit price in Admin.',
      image_url: BURGER_IMG,
      base_price: 650,
      promo_price: null,
      sizes: [],
      extras: BURGER_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 4,
    },
    {
      id: 16,
      category_id: 5,
      name: 'Oven Baked Pasta (Sample)',
      description: 'Creamy chicken & mozzarella baked pasta (S / M / L). Edit price in Admin.',
      image_url: CRUST_IMG,
      base_price: 550,
      promo_price: null,
      sizes: [
        { name: 'Small', short: 'S', price: 550 },
        { name: 'Medium', short: 'M', price: 850 },
        { name: 'Large', short: 'L', price: 1150 },
      ],
      extras: PIZZA_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 1,
    },
    {
      id: 17,
      category_id: 5,
      name: 'Crispy Wings (Sample)',
      description: 'Golden spiced chicken wings served with house dip. Edit price in Admin.',
      image_url: BURGER_IMG,
      base_price: 450,
      promo_price: null,
      sizes: [
        { name: '6 Pcs', short: 'S', price: 450 },
        { name: '12 Pcs', short: 'L', price: 850 },
      ],
      extras: BURGER_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 2,
    },
    {
      id: 18,
      category_id: 5,
      name: 'Seasoned Fries (Sample)',
      description: 'Crisp golden fries tossed in house masala seasoning. Edit price in Admin.',
      image_url: BURGER_IMG,
      base_price: 300,
      promo_price: null,
      sizes: [
        { name: 'Regular', short: 'S', price: 300 },
        { name: 'Large', short: 'L', price: 450 },
      ],
      extras: BURGER_EXTRAS,
      available: true,
      featured: false,
      is_sample: true,
      prep_notes: '',
      display_order: 3,
    },
  ],
  banners: [
    {
      id: 1,
      title: 'Hot From Our Oven to Your Table',
      subtitle:
        'Hand-crafted Classic Pizzas, Kebab Stuffed Special Crusts, and Crispy Zingers — order online and confirm via WhatsApp.',
      button_text: 'Explore Menu',
      button_link: '#menu',
      media_url: HERO_IMG_1,
      media_type: 'image',
      desktop_crop: 'center',
      mobile_crop: 'center',
      show_overlay: true,
      enabled: 1,
      display_order: 1,
    },
    {
      id: 2,
      title: 'Signature Special Crust Collection',
      subtitle:
        'Kebab Crust, Crown Crust, and Bella Ciao Special Lazania baked fresh to order.',
      button_text: 'View Special Crusts',
      button_link: '#menu',
      media_url: HERO_IMG_2,
      media_type: 'image',
      desktop_crop: 'center',
      mobile_crop: 'center',
      show_overlay: true,
      enabled: 1,
      display_order: 2,
    },
  ],
};

export function computeStaticQuote(params: {
  products: Product[];
  settings: StorefrontSettings;
  orderType: 'delivery' | 'pickup';
  discountCode: string | null;
  items: CartQuoteItemInput[];
}): ServerQuote {
  const map = new Map<number, CatalogProduct>();
  for (const p of params.products) {
    map.set(p.id, {
      id: p.id,
      name: p.name,
      base_price: p.base_price,
      promo_price: p.promo_price,
      available: p.available,
      sizes: p.sizes,
      extras: p.extras,
    });
  }

  let rule: DiscountRule | null = null;
  if (params.discountCode) {
    const clean = params.discountCode.trim().toUpperCase();
    const match = STATIC_DISCOUNT_CODES.find((c) => c.code === clean);
    if (!match) {
      throw new Error('Discount code not recognized.');
    }
    rule = match;
  }

  return calculateOrderQuote({
    requestedItems: params.items,
    productsById: map,
    orderType: params.orderType,
    configuredDeliveryFee: params.settings.delivery_fee,
    minOrderAmount: params.settings.min_order_amount,
    discountRule: rule,
  });
}

interface StoredStaticOrder {
  order_number: string;
  order_status: string;
  order_type: string;
  total_amount: number;
  created_at: string;
}

export function submitStaticOrder(params: {
  products: Product[];
  settings: StorefrontSettings;
  customerName: string;
  customerPhone: string;
  orderType: 'delivery' | 'pickup';
  deliveryAddress: string;
  area: string;
  paymentMethod: string;
  instructions: string;
  discountCode: string | null;
  items: CartQuoteItemInput[];
}): OrderConfirmationResult {
  const quote = computeStaticQuote({
    products: params.products,
    settings: params.settings,
    orderType: params.orderType,
    discountCode: params.discountCode,
    items: params.items,
  });

  let existing: StoredStaticOrder[] = [];
  try {
    const raw = localStorage.getItem(STATIC_ORDERS_KEY);
    if (raw) existing = JSON.parse(raw) as StoredStaticOrder[];
  } catch {
    existing = [];
  }

  const nextNum = existing.length + 1;
  const orderNumber = `BC-${String(nextNum).padStart(5, '0')}`;

  existing.unshift({
    order_number: orderNumber,
    order_status: 'Sent via WhatsApp',
    order_type: params.orderType,
    total_amount: quote.totalAmount,
    created_at: new Date().toISOString(),
  });
  try {
    localStorage.setItem(STATIC_ORDERS_KEY, JSON.stringify(existing.slice(0, 50)));
  } catch {
    // ignore storage errors
  }

  const whatsappMessage = formatWhatsAppOrderMessage({
    restaurantName: params.settings.restaurant_name,
    orderNumber,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    deliveryAddress: params.deliveryAddress,
    area: params.area,
    orderType: params.orderType,
    paymentMethod: params.paymentMethod,
    items: quote.items,
    subtotal: quote.subtotal,
    deliveryFee: quote.deliveryFee,
    discountAmount: quote.discountAmount,
    totalAmount: quote.totalAmount,
    instructions: params.instructions,
    currency: params.settings.currency,
  });

  const whatsappUrl = buildWhatsAppClickToChatUrl(
    params.settings.whatsapp_number,
    whatsappMessage,
  );

  return {
    orderNumber,
    orderStatus: 'Sent via WhatsApp',
    subtotal: quote.subtotal,
    deliveryFee: quote.deliveryFee,
    discountAmount: quote.discountAmount,
    totalAmount: quote.totalAmount,
    whatsappUrl,
    whatsappMessage,
    whatsappConfigured: Boolean(whatsappUrl),
  };
}

export function lookupStaticOrderStatus(orderNumber: string): StoredStaticOrder | null {
  try {
    const raw = localStorage.getItem(STATIC_ORDERS_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as StoredStaticOrder[];
    return (
      list.find((o) => o.order_number.toUpperCase() === orderNumber.trim().toUpperCase()) ||
      null
    );
  } catch {
    return null;
  }
}
