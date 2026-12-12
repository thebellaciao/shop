import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db, getAllSettings } from '../db';
import {
  buildWhatsAppClickToChatUrl,
  calculateOrderQuote,
  formatWhatsAppOrderMessage,
  type CatalogProduct,
  type DiscountRule,
} from '../pricing';
import { BELLA_CIAO_MAPS_URL, parseGoogleMapsPlaceUrl } from '../mapsUrl';

export const publicRouter = Router();

const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many order requests from this device. Please wait a few minutes.' },
});

function loadCatalogMap(): Map<number, CatalogProduct> {
  const rows = db
    .prepare('SELECT id, name, base_price, promo_price, available, sizes_json, extras_json FROM products')
    .all() as Array<{
    id: number;
    name: string;
    base_price: number;
    promo_price: number | null;
    available: number;
    sizes_json: string;
    extras_json: string;
  }>;

  const map = new Map<number, CatalogProduct>();
  for (const r of rows) {
    map.set(r.id, {
      id: r.id,
      name: r.name,
      base_price: r.base_price,
      promo_price: r.promo_price,
      available: Boolean(r.available),
      sizes: JSON.parse(r.sizes_json || '[]'),
      extras: JSON.parse(r.extras_json || '[]'),
    });
  }
  return map;
}

function findDiscountRule(code?: string | null): DiscountRule | null {
  const clean = String(code ?? '').trim().toUpperCase();
  if (!clean) return null;
  const row = db
    .prepare('SELECT code, type, value, min_order, active, expires_at FROM discount_codes WHERE UPPER(code) = ?')
    .get(clean) as DiscountRule | undefined;
  if (!row) {
    throw new Error(`Discount code "${clean}" was not found.`);
  }
  return row;
}

publicRouter.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'bella-ciao-pizza-point' });
});

interface GooglePlaceSnapshot {
  placeId: string | null;
  displayName: string;
  formattedAddress: string;
  shortFormattedAddress: string;
  location: { lat: number; lng: number };
  googleMapsUri: string;
  directionsUri: string;
  nationalPhoneNumber: string | null;
  internationalPhoneNumber: string | null;
  rating: number | null;
  userRatingCount: number | null;
  openNow: boolean | null;
  weekdayDescriptions: string[];
  businessStatus: string | null;
  source: 'places-api-new' | 'url-extracted';
  featureId: string | null;
  kgMid: string | null;
  cachedAt: number;
}

let cachedPlaceSnapshot: GooglePlaceSnapshot | null = null;
const PLACE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour (well under 30-day Places ToS cap)

publicRouter.get('/location/google-place', async (_req, res) => {
  const settings = getAllSettings();
  const parsedUrl = parseGoogleMapsPlaceUrl(settings.maps_url || BELLA_CIAO_MAPS_URL);
  const fallbackLat = parsedUrl.latitude ?? 32.0386044;
  const fallbackLng = parsedUrl.longitude ?? 74.1439805;

  if (cachedPlaceSnapshot && Date.now() - cachedPlaceSnapshot.cachedAt < PLACE_CACHE_TTL_MS) {
    return res.json(cachedPlaceSnapshot);
  }

  const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  if (!apiKey || apiKey === 'MY_GOOGLE_MAPS_API_KEY') {
    return res.json({
      placeId: null,
      displayName: parsedUrl.placeName || 'The Bella Ciao Pizza Point',
      formattedAddress:
        settings.address ||
        'Sialkot-Wazirabad Road, near Post Office, Winjowali Cheema Colony, Wazirabad, Punjab, Pakistan',
      shortFormattedAddress: 'Sialkot-Wazirabad Road, Wazirabad',
      location: { lat: fallbackLat, lng: fallbackLng },
      googleMapsUri: parsedUrl.canonicalUrl,
      directionsUri: `https://www.google.com/maps/dir/?api=1&destination=${fallbackLat},${fallbackLng}`,
      nationalPhoneNumber: settings.phone || null,
      internationalPhoneNumber: null,
      rating: null,
      userRatingCount: null,
      openNow: null,
      weekdayDescriptions: [],
      businessStatus: null,
      source: 'url-extracted',
      featureId: parsedUrl.featureId,
      kgMid: parsedUrl.kgMid,
      cachedAt: Date.now(),
    } satisfies GooglePlaceSnapshot);
  }

  try {
    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.formattedAddress',
      'places.shortFormattedAddress',
      'places.location',
      'places.googleMapsUri',
      'places.googleMapsLinks.directionsUri',
      'places.nationalPhoneNumber',
      'places.internationalPhoneNumber',
      'places.regularOpeningHours.openNow',
      'places.regularOpeningHours.weekdayDescriptions',
      'places.rating',
      'places.userRatingCount',
      'places.businessStatus',
    ].join(',');

    const apiResp = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify({
        textQuery: parsedUrl.placeName
          ? `${parsedUrl.placeName} Wazirabad`
          : 'The Bella Ciao Pizza Point Wazirabad',
        regionCode: 'PK',
        languageCode: 'en',
        pageSize: 1,
        locationBias: {
          circle: {
            center: { latitude: fallbackLat, longitude: fallbackLng },
            radius: 300.0,
          },
        },
      }),
    });

    if (apiResp.status === 429) {
      return res.status(429).json({
        error: 'Google Maps Platform quota reached.',
        status: 'RESOURCE_EXHAUSTED',
      });
    }

    const payload = (await apiResp.json().catch(() => ({}))) as {
      error?: { status?: string; message?: string; code?: number };
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        shortFormattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        googleMapsUri?: string;
        googleMapsLinks?: { directionsUri?: string };
        nationalPhoneNumber?: string;
        internationalPhoneNumber?: string;
        regularOpeningHours?: {
          openNow?: boolean;
          weekdayDescriptions?: string[];
        };
        rating?: number;
        userRatingCount?: number;
        businessStatus?: string;
      }>;
    };

    if (payload.error?.status === 'RESOURCE_EXHAUSTED') {
      return res.status(429).json({
        error: payload.error.message || 'Google Maps Platform quota reached.',
        status: 'RESOURCE_EXHAUSTED',
      });
    }

    const place = apiResp.ok ? payload.places?.[0] : undefined;
    if (place) {
      const snapshot: GooglePlaceSnapshot = {
        placeId: place.id ?? null,
        displayName: place.displayName?.text || parsedUrl.placeName || 'The Bella Ciao Pizza Point',
        formattedAddress:
          place.formattedAddress ||
          settings.address ||
          'Sialkot-Wazirabad Road, Wazirabad, Punjab, Pakistan',
        shortFormattedAddress:
          place.shortFormattedAddress || 'Sialkot-Wazirabad Road, Wazirabad',
        location: {
          lat: place.location?.latitude ?? fallbackLat,
          lng: place.location?.longitude ?? fallbackLng,
        },
        googleMapsUri: place.googleMapsUri || parsedUrl.canonicalUrl,
        directionsUri:
          place.googleMapsLinks?.directionsUri ||
          `https://www.google.com/maps/dir/?api=1&destination=${fallbackLat},${fallbackLng}`,
        nationalPhoneNumber: place.nationalPhoneNumber || settings.phone || null,
        internationalPhoneNumber: place.internationalPhoneNumber || null,
        rating: typeof place.rating === 'number' ? place.rating : null,
        userRatingCount:
          typeof place.userRatingCount === 'number' ? place.userRatingCount : null,
        openNow:
          typeof place.regularOpeningHours?.openNow === 'boolean'
            ? place.regularOpeningHours.openNow
            : null,
        weekdayDescriptions: Array.isArray(place.regularOpeningHours?.weekdayDescriptions)
          ? place.regularOpeningHours.weekdayDescriptions
          : [],
        businessStatus: place.businessStatus || null,
        source: 'places-api-new',
        featureId: parsedUrl.featureId,
        kgMid: parsedUrl.kgMid,
        cachedAt: Date.now(),
      };
      cachedPlaceSnapshot = snapshot;
      return res.json(snapshot);
    }

    return res.json({
      placeId: null,
      displayName: parsedUrl.placeName || 'The Bella Ciao Pizza Point',
      formattedAddress:
        settings.address ||
        'Sialkot-Wazirabad Road, near Post Office, Winjowali Cheema Colony, Wazirabad, Punjab, Pakistan',
      shortFormattedAddress: 'Sialkot-Wazirabad Road, Wazirabad',
      location: { lat: fallbackLat, lng: fallbackLng },
      googleMapsUri: parsedUrl.canonicalUrl,
      directionsUri: `https://www.google.com/maps/dir/?api=1&destination=${fallbackLat},${fallbackLng}`,
      nationalPhoneNumber: settings.phone || null,
      internationalPhoneNumber: null,
      rating: null,
      userRatingCount: null,
      openNow: null,
      weekdayDescriptions: [],
      businessStatus: null,
      source: 'url-extracted',
      featureId: parsedUrl.featureId,
      kgMid: parsedUrl.kgMid,
      cachedAt: Date.now(),
    } satisfies GooglePlaceSnapshot);
  } catch {
    return res.json({
      placeId: null,
      displayName: parsedUrl.placeName || 'The Bella Ciao Pizza Point',
      formattedAddress:
        settings.address ||
        'Sialkot-Wazirabad Road, near Post Office, Winjowali Cheema Colony, Wazirabad, Punjab, Pakistan',
      shortFormattedAddress: 'Sialkot-Wazirabad Road, Wazirabad',
      location: { lat: fallbackLat, lng: fallbackLng },
      googleMapsUri: parsedUrl.canonicalUrl,
      directionsUri: `https://www.google.com/maps/dir/?api=1&destination=${fallbackLat},${fallbackLng}`,
      nationalPhoneNumber: settings.phone || null,
      internationalPhoneNumber: null,
      rating: null,
      userRatingCount: null,
      openNow: null,
      weekdayDescriptions: [],
      businessStatus: null,
      source: 'url-extracted',
      featureId: parsedUrl.featureId,
      kgMid: parsedUrl.kgMid,
      cachedAt: Date.now(),
    } satisfies GooglePlaceSnapshot);
  }
});

publicRouter.get('/storefront', (_req, res) => {
  const settings = getAllSettings();
  const categories = db
    .prepare('SELECT id, name, slug, description, display_order FROM categories WHERE active = 1 ORDER BY display_order ASC, id ASC')
    .all();

  const productsRaw = db
    .prepare(
      `SELECT p.id, p.category_id, p.name, p.description, p.image_url, p.base_price, p.promo_price,
              p.sizes_json, p.extras_json, p.available, p.featured, p.is_sample, p.prep_notes, p.display_order
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE c.active = 1
       ORDER BY p.display_order ASC, p.id ASC`,
    )
    .all() as Array<{
    id: number;
    category_id: number;
    name: string;
    description: string;
    image_url: string;
    base_price: number;
    promo_price: number | null;
    sizes_json: string;
    extras_json: string;
    available: number;
    featured: number;
    is_sample: number;
    prep_notes: string;
    display_order: number;
  }>;

  const products = productsRaw.map((p) => ({
    ...p,
    sizes: JSON.parse(p.sizes_json || '[]'),
    extras: JSON.parse(p.extras_json || '[]'),
    available: Boolean(p.available),
    featured: Boolean(p.featured),
    is_sample: Boolean(p.is_sample),
  }));

  const today = new Date().toISOString().slice(0, 10);
  const banners = db
    .prepare(
      `SELECT id, title, subtitle, button_text, button_link, media_url, media_type,
              desktop_crop, mobile_crop, show_overlay, display_order
       FROM banners
       WHERE enabled = 1
         AND (start_date IS NULL OR start_date = '' OR start_date <= ?)
         AND (end_date IS NULL OR end_date = '' OR end_date >= ?)
       ORDER BY display_order ASC, id ASC`,
    )
    .all(today, today);

  res.json({
    settings: {
      restaurant_name: settings.restaurant_name || 'Bella Ciao Pizza Point',
      tagline: settings.tagline || '',
      logo_url: settings.logo_url || '/uploads/bella-ciao-logo.png',
      logo_is_placeholder_crop: settings.logo_is_placeholder_crop === '1',
      address: settings.address || '',
      maps_url: settings.maps_url || '',
      phone: settings.phone || '',
      whatsapp_number: settings.whatsapp_number || '',
      opening_hours: settings.opening_hours || '',
      delivery_fee: Number(settings.delivery_fee || 0),
      min_order_amount: Number(settings.min_order_amount || 0),
      currency: settings.currency || 'PKR',
      payment_methods: JSON.parse(settings.payment_methods || '["Cash on Delivery"]'),
      social_links: JSON.parse(settings.social_links || '{}'),
      announcement_bar: JSON.parse(settings.announcement_bar || '{}'),
      why_choose_us: JSON.parse(settings.why_choose_us || '[]'),
      language: settings.language || 'en',
      urdu_enabled: settings.urdu_enabled !== '0',
    },
    categories,
    products,
    banners,
  });
});

const quoteSchema = z.object({
  orderType: z.enum(['delivery', 'pickup']),
  discountCode: z.string().max(40).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        sizeName: z.string().max(60).optional().nullable(),
        selectedExtras: z.array(z.string().max(80)).max(20).optional(),
        quantity: z.number().int().min(1).max(50),
        notes: z.string().max(200).optional(),
      }),
    )
    .min(1)
    .max(50),
});

publicRouter.post('/cart/quote', (req, res) => {
  const parsed = quoteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cart data.' });
  }

  try {
    const settings = getAllSettings();
    const productsById = loadCatalogMap();
    const discountRule = findDiscountRule(parsed.data.discountCode);
    const quote = calculateOrderQuote({
      requestedItems: parsed.data.items,
      productsById,
      orderType: parsed.data.orderType,
      configuredDeliveryFee: Number(settings.delivery_fee || 0),
      minOrderAmount: Number(settings.min_order_amount || 0),
      discountRule,
    });
    return res.json(quote);
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to quote cart.' });
  }
});

const createOrderSchema = z.object({
  idempotencyKey: z.string().min(8).max(100),
  customerName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[+\d\s\-()]{7,20}$/, 'Please enter a valid mobile number.'),
  whatsappPhone: z
    .string()
    .trim()
    .max(20)
    .optional()
    .default(''),
  orderType: z.enum(['delivery', 'pickup']),
  deliveryAddress: z.string().trim().max(300).optional().default(''),
  area: z.string().trim().max(120).optional().default(''),
  locationNotes: z.string().trim().max(200).optional().default(''),
  paymentMethod: z.string().trim().min(2).max(80),
  instructions: z.string().trim().max(300).optional().default(''),
  discountCode: z.string().trim().max(40).optional().nullable(),
  items: quoteSchema.shape.items,
});

publicRouter.post('/orders', orderLimiter, (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Please check all checkout fields.',
    });
  }

  const data = parsed.data;
  if (data.orderType === 'delivery' && data.deliveryAddress.trim().length < 5) {
    return res.status(400).json({
      error: 'Please enter a complete delivery address.',
    });
  }

  const settings = getAllSettings();

  // Check idempotency key to prevent duplicate submissions
  const existing = db
    .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
    .get(data.idempotencyKey) as
    | {
        id: number;
        order_number: string;
        order_status: string;
        subtotal: number;
        delivery_fee: number;
        discount_amount: number;
        total_amount: number;
        customer_name: string;
        customer_phone: string;
        delivery_address: string;
        area: string;
        order_type: 'delivery' | 'pickup';
        payment_method: string;
        instructions: string;
      }
    | undefined;

  if (existing) {
    const existingItems = db
      .prepare('SELECT * FROM order_items WHERE order_id = ?')
      .all(existing.id) as Array<{
      product_id: number;
      product_name: string;
      size_name: string | null;
      unit_price: number;
      extras_json: string;
      extras_total: number;
      quantity: number;
      line_total: number;
      notes: string;
    }>;

    const msg = formatWhatsAppOrderMessage({
      restaurantName: settings.restaurant_name || 'Bella Ciao Pizza Point',
      orderNumber: existing.order_number,
      customerName: existing.customer_name,
      customerPhone: existing.customer_phone,
      deliveryAddress: existing.delivery_address,
      area: existing.area,
      orderType: existing.order_type,
      paymentMethod: existing.payment_method,
      items: existingItems.map((it) => ({
        productId: it.product_id,
        productName: it.product_name,
        sizeName: it.size_name,
        unitPrice: it.unit_price,
        extras: JSON.parse(it.extras_json || '[]'),
        extrasTotal: it.extras_total,
        quantity: it.quantity,
        lineTotal: it.line_total,
        notes: it.notes,
      })),
      subtotal: existing.subtotal,
      deliveryFee: existing.delivery_fee,
      discountAmount: existing.discount_amount,
      totalAmount: existing.total_amount,
      instructions: existing.instructions,
      currency: settings.currency || 'PKR',
    });

    const whatsappUrl = buildWhatsAppClickToChatUrl(settings.whatsapp_number || '', msg);
    return res.status(200).json({
      orderNumber: existing.order_number,
      orderStatus: existing.order_status,
      subtotal: existing.subtotal,
      deliveryFee: existing.delivery_fee,
      discountAmount: existing.discount_amount,
      totalAmount: existing.total_amount,
      whatsappUrl,
      whatsappMessage: msg,
      whatsappConfigured: Boolean(whatsappUrl),
      deduplicated: true,
    });
  }

  let quote;
  try {
    const productsById = loadCatalogMap();
    const discountRule = findDiscountRule(data.discountCode);
    quote = calculateOrderQuote({
      requestedItems: data.items,
      productsById,
      orderType: data.orderType,
      configuredDeliveryFee: Number(settings.delivery_fee || 0),
      minOrderAmount: Number(settings.min_order_amount || 0),
      discountRule,
    });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to validate order items.',
    });
  }

  let createdOrderNumber = '';
  try {
    db.exec('BEGIN IMMEDIATE;');
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM orders')
      .get() as { maxId: number };
    const nextNum = maxRow.maxId + 1;
    createdOrderNumber = `BC-${String(nextNum).padStart(5, '0')}`;

    const fullInstructions = [data.locationNotes, data.instructions]
      .filter((s) => s.trim().length > 0)
      .join(' | ');

    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, idempotency_key, customer_name, customer_phone, whatsapp_phone,
        delivery_address, area, location_notes, order_type, payment_method,
        payment_status, order_status, discount_code, subtotal, delivery_fee,
        discount_amount, total_amount, paid_amount, refunded_amount, instructions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Unpaid', 'Awaiting Confirmation', ?, ?, ?, ?, ?, 0, 0, ?)
    `);

    const info = insertOrder.run(
      createdOrderNumber,
      data.idempotencyKey,
      data.customerName,
      data.customerPhone,
      data.whatsappPhone || data.customerPhone,
      data.deliveryAddress,
      data.area,
      data.locationNotes,
      data.orderType,
      data.paymentMethod,
      quote.appliedCode,
      quote.subtotal,
      quote.deliveryFee,
      quote.discountAmount,
      quote.totalAmount,
      fullInstructions,
    );

    const orderId = Number(info.lastInsertRowid);
    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, product_name, size_name, unit_price,
        extras_json, extras_total, quantity, line_total, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of quote.items) {
      insertItem.run(
        orderId,
        item.productId,
        item.productName,
        item.sizeName,
        item.unitPrice,
        JSON.stringify(item.extras),
        item.extrasTotal,
        item.quantity,
        item.lineTotal,
        item.notes,
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    return res.status(500).json({
      error: 'Database error while saving your order. Please try again.',
    });
  }

  const fullInstructions = [data.locationNotes, data.instructions]
    .filter((s) => s.trim().length > 0)
    .join(' | ');

  const whatsappMessage = formatWhatsAppOrderMessage({
    restaurantName: settings.restaurant_name || 'Bella Ciao Pizza Point',
    orderNumber: createdOrderNumber,
    customerName: data.customerName,
    customerPhone: data.customerPhone,
    deliveryAddress: data.deliveryAddress,
    area: data.area,
    orderType: data.orderType,
    paymentMethod: data.paymentMethod,
    items: quote.items,
    subtotal: quote.subtotal,
    deliveryFee: quote.deliveryFee,
    discountAmount: quote.discountAmount,
    totalAmount: quote.totalAmount,
    instructions: fullInstructions,
    currency: settings.currency || 'PKR',
  });

  const whatsappUrl = buildWhatsAppClickToChatUrl(
    settings.whatsapp_number || '',
    whatsappMessage,
  );

  return res.status(201).json({
    orderNumber: createdOrderNumber,
    orderStatus: 'Awaiting Confirmation',
    subtotal: quote.subtotal,
    deliveryFee: quote.deliveryFee,
    discountAmount: quote.discountAmount,
    totalAmount: quote.totalAmount,
    whatsappUrl,
    whatsappMessage,
    whatsappConfigured: Boolean(whatsappUrl),
  });
});

// Non-PII order status lookup by exact order number
publicRouter.get('/orders/status/:orderNumber', (req, res) => {
  const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
  const row = db
    .prepare(
      'SELECT order_number, order_status, order_type, total_amount, created_at FROM orders WHERE UPPER(order_number) = ?',
    )
    .get(orderNumber);

  if (!row) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  return res.json(row);
});
