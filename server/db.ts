import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DB_PATH = path.join(DATA_DIR, 'bellaciao.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function runMigrations() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
      active INTEGER NOT NULL DEFAULT 1,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      base_price INTEGER NOT NULL DEFAULT 0,
      promo_price INTEGER,
      sizes_json TEXT NOT NULL DEFAULT '[]',
      extras_json TEXT NOT NULL DEFAULT '[]',
      available INTEGER NOT NULL DEFAULT 1,
      featured INTEGER NOT NULL DEFAULT 0,
      is_sample INTEGER NOT NULL DEFAULT 0,
      prep_notes TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      subtitle TEXT NOT NULL DEFAULT '',
      button_text TEXT NOT NULL DEFAULT 'Order Now',
      button_link TEXT NOT NULL DEFAULT '#menu',
      media_url TEXT NOT NULL,
      media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')) DEFAULT 'image',
      desktop_crop TEXT NOT NULL DEFAULT 'center',
      mobile_crop TEXT NOT NULL DEFAULT 'center',
      show_overlay INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      start_date TEXT,
      end_date TEXT
    );

    CREATE TABLE IF NOT EXISTS discount_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
      value INTEGER NOT NULL,
      min_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      idempotency_key TEXT UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      whatsapp_phone TEXT NOT NULL DEFAULT '',
      delivery_address TEXT NOT NULL DEFAULT '',
      area TEXT NOT NULL DEFAULT '',
      location_notes TEXT NOT NULL DEFAULT '',
      order_type TEXT NOT NULL CHECK (order_type IN ('delivery', 'pickup')),
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL CHECK (payment_status IN ('Unpaid', 'Partially Paid', 'Paid', 'Refunded')) DEFAULT 'Unpaid',
      order_status TEXT NOT NULL CHECK (order_status IN ('Awaiting Confirmation', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Out for Delivery', 'Completed', 'Cancelled')) DEFAULT 'Awaiting Confirmation',
      discount_code TEXT,
      subtotal INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL DEFAULT 0,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      refunded_amount INTEGER NOT NULL DEFAULT 0,
      instructions TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      size_name TEXT,
      unit_price INTEGER NOT NULL,
      extras_json TEXT NOT NULL DEFAULT '[]',
      extras_total INTEGER NOT NULL DEFAULT 0,
      quantity INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      method TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('payment', 'refund')) DEFAULT 'payment',
      payment_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      expense_date TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      receipt_url TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id, display_order);
    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status);
    CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(customer_phone);
    CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
  `);
}

const DEFAULT_MAPS_URL =
  'https://www.google.com/maps/place/The+Bella+Ciao+Pizza+Point/@32.0386056,74.1433129,18z/data=!4m16!1m8!3m7!1s0x3918d5001d2728d3:0x2a4fd73245ad2a1b!2sThe+Bella+Ciao+Pizza+Point!8m2!3d32.0386044!4d74.1439805!10e9!16s%2Fg%2F11z_jwmnw0!3m6!1s0x3918d5001d2728d3!8m2!3d32.0386044!4d74.1439805!10e9!16s%2Fg%2F11z_jwmnw0?entry=ttu&g_ep=EgoyMDI2MTIwOC4wIKXMDSoASAFQAw%3D%3D';

export function seedInitialData() {
  const existingSettings = db
    .prepare('SELECT COUNT(*) as c FROM settings')
    .get() as { c: number };

  if (existingSettings.c === 0) {
    const defaultSettings: Record<string, string> = {
      restaurant_name: 'Bella Ciao Pizza Point',
      tagline: '',
      logo_url: '/uploads/bella-ciao-logo.png',
      logo_is_placeholder_crop: '1',
      address: 'Post Office, Sialkot-Wazirabad Rd, Winjowali Cheema Colony, Wazirabad, 52000, Pakistan',
      maps_url: DEFAULT_MAPS_URL,
      phone: '0327 0990033',
      whatsapp_number: '923270990033',
      opening_hours: '2:00 PM – 2:00 AM (Sun till 12:00 AM)',
      delivery_fee: '150',
      min_order_amount: '500',
      currency: 'PKR',
      payment_methods: JSON.stringify(['Cash on Delivery', 'JazzCash / EasyPaisa', 'Bank Transfer']),
      social_links: JSON.stringify({ facebook: '', instagram: '', tiktok: '' }),
      announcement_bar: JSON.stringify({
        enabled: true,
        message: 'Freshly baked pizzas & special crust creations in Wazirabad',
        hoursText: '2:00 PM – 2:00 AM',
        deliveryPromo: 'Fast Delivery & Self Pickup',
      }),
      why_choose_us: JSON.stringify([
        {
          title: 'Freshly Prepared Food',
          description: 'Dough hand-stretched and baked to order when your ticket reaches our kitchen.',
        },
        {
          title: 'Quality Ingredients',
          description: 'Carefully sourced meats, cheeses, and spices prepared in a clean kitchen.',
        },
        {
          title: 'Convenient Ordering',
          description: 'Select sizes and extras in seconds and confirm directly with our team via WhatsApp.',
        },
        {
          title: 'Delivery and Pickup',
          description: 'Choose doorstep delivery across Wazirabad or quick self-pickup at our counter.',
        },
      ]),
      language: 'en',
      urdu_enabled: '1',
    };

    const insertSetting = db.prepare(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
    );
    for (const [k, v] of Object.entries(defaultSettings)) {
      insertSetting.run(k, v);
    }
  } else {
    // Upgrade untouched Turn-1 placeholder defaults if present
    db.prepare(
      `UPDATE settings SET value = 'Post Office, Sialkot-Wazirabad Rd, Winjowali Cheema Colony, Wazirabad, 52000, Pakistan'
       WHERE key = 'address' AND (value LIKE '%(Update exact street address%' OR value LIKE 'Sialkot-Wazirabad Road, near Post Office%')`,
    ).run();
    db.prepare(
      `UPDATE settings SET value = '0327 0990033' WHERE key = 'phone' AND value = ''`,
    ).run();
    db.prepare(
      `UPDATE settings SET value = '923270990033' WHERE key = 'whatsapp_number' AND value = ''`,
    ).run();
    db.prepare(
      `UPDATE settings SET value = '2:00 PM – 2:00 AM (Sun till 12:00 AM)'
       WHERE key = 'opening_hours' AND value = '12:00 PM – 02:00 AM Daily'`,
    ).run();
    db.prepare(
      `UPDATE settings SET value = ? WHERE key = 'maps_url' AND value NOT LIKE '%g_ep=%'`,
    ).run(DEFAULT_MAPS_URL);
  }

  const catCount = db.prepare('SELECT COUNT(*) as c FROM categories').get() as {
    c: number;
  };
  if (catCount.c === 0) {
    const insertCat = db.prepare(
      'INSERT INTO categories (name, slug, description, display_order, active) VALUES (?, ?, ?, ?, 1)',
    );
    const cats = [
      ['Classic Pizza', 'classic-pizza', 'Signature baked pizzas in S, M, L & Family sizes', 1],
      ['Special Crust', 'special-crust', 'Kebab stuffed, Crown crust & Bella Ciao Lazania', 2],
      ['Special Deals', 'special-deals', 'Combo meals and value deals (configure in Admin)', 3],
      ['Burgers', 'burgers', 'Crispy Zinger, Double Decker & Smoky Beef burgers', 4],
      ['Other Food Items', 'other-food-items', 'Calzones, crispy wings, oven-baked pasta & fries', 5],
    ];
    for (const [name, slug, desc, order] of cats) {
      insertCat.run(name, slug, desc, order);
    }

    const catMap = new Map<string, number>();
    const rows = db.prepare('SELECT id, slug FROM categories').all() as Array<{
      id: number;
      slug: string;
    }>;
    for (const r of rows) catMap.set(r.slug, r.id);

    const pizzaExtras = JSON.stringify([
      { name: 'Extra Cheese', price: 150 },
      { name: 'Extra Chicken Topping', price: 200 },
      { name: 'Garlic Mayo Dip', price: 80 },
      { name: 'Jalapenos & Olives', price: 100 },
    ]);
    const burgerExtras = JSON.stringify([
      { name: 'Extra Cheese Slice', price: 80 },
      { name: 'Add Regular Fries', price: 200 },
      { name: 'Garlic Mayo Dip', price: 70 },
    ]);

    const classicSizes = JSON.stringify([
      { name: 'Small', short: 'S', price: 599 },
      { name: 'Medium', short: 'M', price: 999 },
      { name: 'Large', short: 'L', price: 1399 },
      { name: 'Family', short: 'F', price: 1799 },
    ]);
    const specialCrustSizes = JSON.stringify([
      { name: 'Small', short: 'S', price: 799 },
      { name: 'Medium', short: 'M', price: 1199 },
      { name: 'Large', short: 'L', price: 1599 },
      { name: 'Family', short: 'F', price: 2199 },
    ]);
    const lazaniaSizes = JSON.stringify([
      { name: 'Large', short: 'L', price: 1599 },
      { name: 'Family', short: 'F', price: 2199 },
    ]);

    const insertProd = db.prepare(`
      INSERT INTO products (
        category_id, name, description, image_url, base_price, promo_price,
        sizes_json, extras_json, available, featured, is_sample, prep_notes, display_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)
    `);

    const classicImg = '/src/assets/images/product_classic_pizza_1796930483030.jpg';
    const crustImg = '/src/assets/images/product_special_crust_pizza_1796930483884.jpg';
    const burgerImg = '/src/assets/images/product_zinger_burger_fries_1796930484391.jpg';
    const heroImg1 = '/src/assets/images/hero_bella_ciao_feast_1796930482756.jpg';

    const seedProducts: Array<[string, string, string, string, number, number | null, string, string, number, string, number]> = [
      ['classic-pizza', 'Tikka Pizza (Sample)', 'Classic Pakistani spiced chicken tikka chunks, red onions, and melted mozzarella. Edit price in Admin.', classicImg, 599, null, classicSizes, pizzaExtras, 1, 'Standard 12 min bake', 1],
      ['classic-pizza', 'Fajita Pizza (Sample)', 'Seasoned fajita chicken strips, bell peppers, onions, and signature pizza sauce. Edit price in Admin.', heroImg1, 599, null, classicSizes, pizzaExtras, 1, 'Standard 12 min bake', 2],
      ['classic-pizza', 'Malai Boti Pizza (Sample)', 'Creamy malai boti chicken topped with mozzarella and mild herbs. Edit price in Admin.', classicImg, 599, null, classicSizes, pizzaExtras, 0, '', 3],
      ['classic-pizza', 'Creamy Chicken Pizza (Sample)', 'Rich white garlic cream base with tender chicken and sweet corn. Edit price in Admin.', classicImg, 599, null, classicSizes, pizzaExtras, 0, '', 4],
      ['classic-pizza', 'Vegetable Pizza (Sample)', 'Crisp bell peppers, sweet corn, olives, mushrooms, and tomatoes. Edit price in Admin.', heroImg1, 599, null, classicSizes, pizzaExtras, 0, '', 5],

      ['special-crust', 'Kebab Crust Pizza (Sample)', 'Seekh kebab stuffed outer crust with spiced chicken and dual cheese. Edit price in Admin.', crustImg, 799, null, specialCrustSizes, pizzaExtras, 1, 'Extra 3 min bake', 1],
      ['special-crust', 'Crown Crust Pizza (Sample)', 'Signature crown rim filled with grilled kebab bites and creamy drizzle. Edit price in Admin.', crustImg, 799, null, specialCrustSizes, pizzaExtras, 1, 'Signature crown crust', 2],
      ['special-crust', 'Chicken Stuff Crust (Sample)', 'Cheese and tender chicken stuffed directly inside the golden crust edge. Edit price in Admin.', crustImg, 799, null, specialCrustSizes, pizzaExtras, 0, '', 3],
      ['special-crust', 'Bella Ciao Special Lazania Pizza (Sample)', 'Loaded multi-layer house specialty pizza in Large & Family sizes. Edit price in Admin.', crustImg, 1599, null, lazaniaSizes, pizzaExtras, 1, 'House flagship', 4],

      ['special-deals', 'Family Feast Deal (Sample)', '1 Large Classic Pizza + 1 Zinger Burger + Fries (editable sample deal).', heroImg1, 2199, 1999, '[]', pizzaExtras, 1, 'Bundle deal', 1],
      ['special-deals', 'Duo Crunch Combo (Sample)', '2 Medium Classic Pizzas + 1.5L Drink (editable sample deal).', classicImg, 2150, 1899, '[]', pizzaExtras, 0, 'Bundle deal', 2],

      ['burgers', 'Zinger Burger (Sample)', 'Crispy fried chicken fillet, lettuce, and house burger sauce in a toasted bun. Edit price in Admin.', burgerImg, 450, null, '[]', burgerExtras, 1, '', 1],
      ['burgers', 'Zinger Cheese Burger (Sample)', 'Crispy zinger fillet layered with melted cheddar cheese and signature dressing. Edit price in Admin.', burgerImg, 520, null, '[]', burgerExtras, 1, '', 2],
      ['burgers', 'Double Decker Zinger Burger (Sample)', 'Two crispy chicken fillets, double cheese, and fresh crunch. Edit price in Admin.', burgerImg, 750, null, '[]', burgerExtras, 0, '', 3],
      ['burgers', 'Smoky Beef Burger (Sample)', 'Char-grilled beef patty with smoky sauce and melted cheese. Edit price in Admin.', burgerImg, 650, null, '[]', burgerExtras, 0, '', 4],

      ['other-food-items', 'Oven Baked Pasta (Sample)', 'Creamy chicken & mozzarella baked pasta (S / M / L). Edit price in Admin.', crustImg, 550, null, JSON.stringify([{ name: 'Small', short: 'S', price: 550 }, { name: 'Medium', short: 'M', price: 850 }, { name: 'Large', short: 'L', price: 1150 }]), pizzaExtras, 0, '', 1],
      ['other-food-items', 'Crispy Wings (Sample)', 'Golden spiced chicken wings served with house dip. Edit price in Admin.', burgerImg, 450, null, JSON.stringify([{ name: '6 Pcs', short: 'S', price: 450 }, { name: '12 Pcs', short: 'L', price: 850 }]), burgerExtras, 0, '', 2],
      ['other-food-items', 'Seasoned Fries (Sample)', 'Crisp golden fries tossed in house masala seasoning. Edit price in Admin.', burgerImg, 300, null, JSON.stringify([{ name: 'Regular', short: 'S', price: 300 }, { name: 'Large', short: 'L', price: 450 }]), burgerExtras, 0, '', 3],
    ];

    for (const item of seedProducts) {
      const catId = catMap.get(item[0]);
      if (!catId) continue;
      insertProd.run(
        catId,
        item[1],
        item[2],
        item[3],
        item[4],
        item[5],
        item[6],
        item[7],
        item[8],
        item[9],
        item[10],
      );
    }
  }

  const bannerCount = db.prepare('SELECT COUNT(*) as c FROM banners').get() as {
    c: number;
  };
  if (bannerCount.c === 0) {
    const insertBanner = db.prepare(`
      INSERT INTO banners (
        title, subtitle, button_text, button_link, media_url, media_type,
        desktop_crop, mobile_crop, show_overlay, enabled, display_order
      ) VALUES (?, ?, ?, ?, ?, 'image', 'center', 'center', 1, 1, ?)
    `);
    insertBanner.run(
      'Hot From Our Oven to Your Table',
      'Hand-crafted Classic Pizzas, Kebab Stuffed Special Crusts, and Crispy Zingers — order online and confirm via WhatsApp.',
      'Explore Menu',
      '#menu',
      '/src/assets/images/hero_bella_ciao_feast_1796930482756.jpg',
      1,
    );
    insertBanner.run(
      'Signature Special Crust Collection',
      'Kebab Crust, Crown Crust, and Bella Ciao Special Lazania baked fresh to order.',
      'View Special Crusts',
      '#menu',
      '/src/assets/images/hero_special_crust_banner_1796930483237.jpg',
      2,
    );
  }

  const discountCount = db
    .prepare('SELECT COUNT(*) as c FROM discount_codes')
    .get() as { c: number };
  if (discountCount.c === 0) {
    db.prepare(
      'INSERT INTO discount_codes (code, type, value, min_order, active) VALUES (?, ?, ?, ?, 1)',
    ).run('BELLACIAO10', 'percent', 10, 1000);
  }
}

export function getAllSettings(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function setSetting(key: string, value: string) {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
  ).run(key, value);
}

export function writeAuditLog(params: {
  actorId?: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
}) {
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    params.actorId ?? null,
    params.actorName,
    params.actorRole,
    params.action,
    params.entityType,
    String(params.entityId ?? ''),
    JSON.stringify(params.details ?? {}),
  );
}

export function createDatabaseBackup(): { filename: string; buffer: Buffer } {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `bella-ciao-backup-${stamp}.db`;
  const target = path.join(BACKUP_DIR, filename);
  // Safe SQLite snapshot via VACUUM INTO
  const escaped = target.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}';`);
  const buffer = fs.readFileSync(target);
  return { filename, buffer };
}
