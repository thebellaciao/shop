import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';
import {
  attemptUserLogin,
  clearSessionCookie,
  createSessionForUser,
  hasOwnerAccount,
  hashPassword,
  hashToken,
  isEnvPasscodeConfigured,
  requireAdmin,
  requireOwner,
  resolveSessionUser,
  setSessionCookie,
  verifyCsrfOrigin,
  type AuthedRequest,
} from '../auth';
import {
  createDatabaseBackup,
  db,
  getAllSettings,
  setSetting,
  writeAuditLog,
} from '../db';
import {
  computeFinancialSummary,
  type FinancialExpenseRecord,
  type FinancialOrderRecord,
  type FinancialPaymentRecord,
} from '../pricing';

export const authRouter = Router();
export const adminRouter = Router();

const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' },
});

const aiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Magic byte validator for uploaded files
function detectMagicMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  )
    return 'image/png';
  // WEBP (RIFF....WEBP)
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'image/webp';
  // WEBM / MKV (EBML)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3)
    return 'video/webm';
  // MP4 (ftyp at offset 4)
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return 'video/mp4';
  // PDF (%PDF)
  if (buf.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf';
  // ZIP-based Office formats (PK\x03\x04)
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04)
    return 'application/zip';
  return null;
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

const uploadMedia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const uploadDoc = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
});

// ---------------- AUTH ROUTES ----------------

authRouter.get('/status', (req, res) => {
  const user = resolveSessionUser(req);
  res.json({
    initialized: hasOwnerAccount(),
    envPasscodeConfigured: isEnvPasscodeConfigured(),
    authenticated: Boolean(user),
    user,
  });
});

const bootstrapSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(100),
});

authRouter.post('/bootstrap', verifyCsrfOrigin, (req, res) => {
  if (hasOwnerAccount()) {
    return res.status(409).json({ error: 'Owner account already initialized. Please log in.' });
  }
  const parsed = bootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup fields.' });
  }

  const hash = hashPassword(parsed.data.password);
  try {
    const info = db
      .prepare(
        "INSERT INTO users (username, email, password_hash, role, active) VALUES (?, ?, ?, 'owner', 1)",
      )
      .run(parsed.data.username, parsed.data.email.toLowerCase(), hash);

    const userId = Number(info.lastInsertRowid);
    const session = createSessionForUser(userId);
    setSessionCookie(res, session.rawToken);

    writeAuditLog({
      actorId: userId,
      actorName: parsed.data.username,
      actorRole: 'owner',
      action: 'owner_account_claimed',
      entityType: 'user',
      entityId: userId,
    });

    return res.status(201).json({
      user: {
        id: userId,
        username: parsed.data.username,
        email: parsed.data.email.toLowerCase(),
        role: 'owner',
      },
    });
  } catch {
    return res.status(409).json({ error: 'Username or email already exists.' });
  }
});

authRouter.post('/login', loginLimiter, verifyCsrfOrigin, (req, res) => {
  const identifier = String(req.body?.identifier ?? '');
  const password = String(req.body?.password ?? '');
  if (!identifier.trim() || !password) {
    return res.status(400).json({ error: 'Username/email and password are required.' });
  }

  const result = attemptUserLogin(identifier, password);
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }

  const session = createSessionForUser(result.user.id);
  setSessionCookie(res, session.rawToken);
  writeAuditLog({
    actorId: result.user.id,
    actorName: result.user.username,
    actorRole: result.user.role,
    action: 'login_success',
    entityType: 'user',
    entityId: result.user.id,
  });

  return res.json({ user: result.user });
});

authRouter.post('/logout', verifyCsrfOrigin, (req, res) => {
  const cookieToken = req.cookies?.bc_admin_session;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(cookieToken));
  }
  clearSessionCookie(res);
  return res.json({ ok: true });
});

authRouter.post('/reset-with-passcode', loginLimiter, verifyCsrfOrigin, (req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const providedPass = String(req.body?.passcode ?? '');
  const newPassword = String(req.body?.newPassword ?? '');

  if (!envPass) {
    return res.status(400).json({
      error:
        'Password reset via recovery passcode requires ADMIN_PASSCODE to be set in Settings > Secrets, or ask the Owner account to reset your password in Staff Settings.',
    });
  }
  if (providedPass !== envPass) {
    return res.status(403).json({ error: 'Invalid recovery passcode.' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }

  const owner = db
    .prepare("SELECT id, username FROM users WHERE role = 'owner' ORDER BY id ASC LIMIT 1")
    .get() as { id: number; username: string } | undefined;
  if (!owner) {
    return res.status(404).json({ error: 'No owner account exists yet.' });
  }

  db.prepare(
    'UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?',
  ).run(hashPassword(newPassword), owner.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(owner.id);

  writeAuditLog({
    actorId: owner.id,
    actorName: owner.username,
    actorRole: 'owner',
    action: 'password_reset_passcode',
    entityType: 'user',
    entityId: owner.id,
  });

  return res.json({ ok: true, message: 'Owner password reset successfully. You may now sign in.' });
});

// ---------------- PROTECTED ADMIN ROUTES ----------------

adminRouter.use(requireAdmin);
adminRouter.use(verifyCsrfOrigin);

// Overview KPIs & Charts
adminRouter.get('/overview', (req: AuthedRequest, res) => {
  const isOwner = req.adminUser?.role === 'owner';
  const today = new Date().toISOString().slice(0, 10);
  const monthPrefix = today.slice(0, 7);

  const allOrders = db
    .prepare(
      `SELECT id, order_number, customer_name, order_type, order_status, payment_status,
              subtotal, delivery_fee, discount_amount, total_amount, paid_amount, created_at
       FROM orders
       ORDER BY created_at DESC`,
    )
    .all() as Array<{
    id: number;
    order_number: string;
    customer_name: string;
    order_type: string;
    order_status: string;
    payment_status: string;
    subtotal: number;
    delivery_fee: number;
    discount_amount: number;
    total_amount: number;
    paid_amount: number;
    created_at: string;
  }>;

  const todayOrders = allOrders.filter((o) => o.created_at.startsWith(today));
  const monthOrders = allOrders.filter((o) => o.created_at.startsWith(monthPrefix));

  const counts = {
    todayOrders: todayOrders.length,
    pendingOrders: allOrders.filter((o) => o.order_status === 'Awaiting Confirmation').length,
    confirmedOrders: allOrders.filter((o) =>
      ['Confirmed', 'Preparing', 'Ready for Pickup', 'Out for Delivery'].includes(o.order_status),
    ).length,
    completedOrders: allOrders.filter((o) => o.order_status === 'Completed').length,
    cancelledOrders: allOrders.filter((o) => o.order_status === 'Cancelled').length,
  };

  let todaySales = 0;
  for (const o of todayOrders) {
    if (o.order_status !== 'Cancelled') todaySales += o.total_amount;
  }
  let monthlySales = 0;
  for (const o of monthOrders) {
    if (o.order_status !== 'Cancelled') monthlySales += o.total_amount;
  }

  const payRow = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0) as paidIn,
        COALESCE(SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END), 0) as refunded
       FROM payments`,
    )
    .get() as { paidIn: number; refunded: number };

  let outstandingPayments = 0;
  for (const o of allOrders) {
    if (o.order_status !== 'Cancelled') {
      outstandingPayments += Math.max(0, o.total_amount - o.paid_amount);
    }
  }

  const topProducts = db
    .prepare(
      `SELECT oi.product_name as name, SUM(oi.quantity) as qty, SUM(oi.line_total) as revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.order_status != 'Cancelled'
       GROUP BY oi.product_name
       ORDER BY qty DESC
       LIMIT 6`,
    )
    .all();

  const dailySales = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day,
              COUNT(*) as orders,
              COALESCE(SUM(CASE WHEN order_status != 'Cancelled' THEN total_amount ELSE 0 END), 0) as sales
       FROM orders
       GROUP BY substr(created_at, 1, 10)
       ORDER BY day DESC
       LIMIT 14`,
    )
    .all()
    .reverse();

  return res.json({
    role: req.adminUser?.role,
    counts,
    financials: isOwner
      ? {
          todaySales,
          monthlySales,
          totalCollectedRevenue: payRow.paidIn - payRow.refunded,
          outstandingPayments,
        }
      : null,
    topProducts,
    dailySales,
    recentOrders: allOrders.slice(0, 10),
  });
});

// Orders Management
adminRouter.get('/orders', (req: AuthedRequest, res) => {
  const search = String(req.query.search ?? '').trim();
  const status = String(req.query.status ?? '').trim();
  const dateFrom = String(req.query.dateFrom ?? '').trim();
  const dateTo = String(req.query.dateTo ?? '').trim();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (search) {
    where.push('(order_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (status && status !== 'All') {
    where.push('order_status = ?');
    params.push(status);
  }
  if (dateFrom) {
    where.push('substr(created_at, 1, 10) >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push('substr(created_at, 1, 10) <= ?');
    params.push(dateTo);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM orders ${whereClause}`)
    .get(...params) as { c: number };

  const orders = db
    .prepare(
      `SELECT * FROM orders ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);

  res.json({
    orders,
    total: totalRow.c,
    page,
    totalPages: Math.max(1, Math.ceil(totalRow.c / limit)),
  });
});

adminRouter.get('/orders/export/csv', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 5000')
    .all() as Array<Record<string, unknown>>;

  const headers = [
    'Order Number',
    'Date',
    'Customer Name',
    'Phone',
    'Order Type',
    'Address',
    'Order Status',
    'Payment Method',
    'Payment Status',
    'Subtotal (PKR)',
    'Delivery Fee (PKR)',
    'Discount (PKR)',
    'Total (PKR)',
    'Paid (PKR)',
  ];

  const lines = [headers.map(csvEscape).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.order_number,
        r.created_at,
        r.customer_name,
        r.customer_phone,
        r.order_type,
        r.delivery_address,
        r.order_status,
        r.payment_method,
        r.payment_status,
        r.subtotal,
        r.delivery_fee,
        r.discount_amount,
        r.total_amount,
        r.paid_amount,
      ]
        .map(csvEscape)
        .join(','),
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bella-ciao-orders.csv"');
  res.send(lines.join('\n'));
});

adminRouter.get('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const items = db
    .prepare('SELECT * FROM order_items WHERE order_id = ?')
    .all(id)
    .map((it: Record<string, unknown>) => ({
      ...it,
      extras: JSON.parse(String(it.extras_json || '[]')),
    }));

  const payments = db
    .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC')
    .all(id);

  res.json({ order, items, payments });
});

const statusSchema = z.object({
  orderStatus: z.enum([
    'Awaiting Confirmation',
    'Confirmed',
    'Preparing',
    'Ready for Pickup',
    'Out for Delivery',
    'Completed',
    'Cancelled',
  ]),
});

adminRouter.patch('/orders/:id/status', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid order status.' });
  }

  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | { id: number; order_number: string; order_status: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Order not found.' });

  db.prepare("UPDATE orders SET order_status = ?, updated_at = datetime('now') WHERE id = ?").run(
    parsed.data.orderStatus,
    id,
  );

  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'order_status_updated',
    entityType: 'order',
    entityId: existing.order_number,
    details: { from: existing.order_status, to: parsed.data.orderStatus },
  });

  res.json({ ok: true, orderStatus: parsed.data.orderStatus });
});

// Record payment or refund (Owner only)
const paymentSchema = z.object({
  amount: z.number().int().positive().max(1000000),
  method: z.string().trim().min(2).max(80),
  type: z.enum(['payment', 'refund']).default('payment'),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(200).optional().default(''),
});

adminRouter.post('/orders/:id/payments', requireOwner, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payment record.' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
    | {
        id: number;
        order_number: string;
        total_amount: number;
        paid_amount: number;
        refunded_amount: number;
      }
    | undefined;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  db.prepare(
    'INSERT INTO payments (order_id, amount, method, type, payment_date, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(
    id,
    parsed.data.amount,
    parsed.data.method,
    parsed.data.type,
    parsed.data.paymentDate,
    parsed.data.notes,
    req.adminUser!.username,
  );

  const sums = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0) as paidSum,
        COALESCE(SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END), 0) as refundSum
       FROM payments WHERE order_id = ?`,
    )
    .get(id) as { paidSum: number; refundSum: number };

  const netPaid = Math.max(0, sums.paidSum - sums.refundSum);
  let newPaymentStatus: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Refunded' = 'Unpaid';
  if (sums.refundSum > 0 && netPaid === 0) {
    newPaymentStatus = 'Refunded';
  } else if (netPaid >= order.total_amount) {
    newPaymentStatus = 'Paid';
  } else if (netPaid > 0) {
    newPaymentStatus = 'Partially Paid';
  }

  db.prepare(
    "UPDATE orders SET paid_amount = ?, refunded_amount = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?",
  ).run(sums.paidSum, sums.refundSum, newPaymentStatus, id);

  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: parsed.data.type === 'refund' ? 'refund_recorded' : 'payment_recorded',
    entityType: 'order',
    entityId: order.order_number,
    details: { amount: parsed.data.amount, method: parsed.data.method, newPaymentStatus },
  });

  res.status(201).json({ ok: true, paymentStatus: newPaymentStatus, paidAmount: sums.paidSum });
});

// ---------------- MENU & CATEGORIES ----------------

adminRouter.get('/menu', (_req, res) => {
  const categories = db
    .prepare('SELECT * FROM categories ORDER BY display_order ASC, id ASC')
    .all();
  const products = db
    .prepare('SELECT * FROM products ORDER BY display_order ASC, id ASC')
    .all()
    .map((p: Record<string, unknown>) => ({
      ...p,
      sizes: JSON.parse(String(p.sizes_json || '[]')),
      extras: JSON.parse(String(p.extras_json || '[]')),
      available: Boolean(p.available),
      featured: Boolean(p.featured),
      is_sample: Boolean(p.is_sample),
    }));
  res.json({ categories, products });
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(200).optional().default(''),
  display_order: z.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
});

adminRouter.post('/categories', (req: AuthedRequest, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid category.' });
  const slug =
    parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') +
    '-' +
    Date.now().toString(36).slice(-4);
  const info = db
    .prepare('INSERT INTO categories (name, slug, description, display_order, active) VALUES (?, ?, ?, ?, ?)')
    .run(
      parsed.data.name,
      slug,
      parsed.data.description,
      parsed.data.display_order,
      parsed.data.active ? 1 : 0,
    );
  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'category_created',
    entityType: 'category',
    entityId: Number(info.lastInsertRowid),
    details: { name: parsed.data.name },
  });
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

adminRouter.patch('/categories/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid category.' });
  db.prepare('UPDATE categories SET name = ?, description = ?, display_order = ?, active = ? WHERE id = ?').run(
    parsed.data.name,
    parsed.data.description,
    parsed.data.display_order,
    parsed.data.active ? 1 : 0,
    id,
  );
  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const prodCount = db.prepare('SELECT COUNT(*) as c FROM products WHERE category_id = ?').get(id) as { c: number };
  if (prodCount.c > 0) {
    return res.status(400).json({
      error: 'Move or delete products in this category before deleting the category.',
    });
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

const productSchema = z.object({
  category_id: z.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional().default(''),
  image_url: z.string().trim().max(300).optional().default(''),
  base_price: z.number().int().min(0).max(500000),
  promo_price: z.number().int().min(0).max(500000).nullable().optional(),
  sizes: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        short: z.string().trim().max(10).optional(),
        price: z.number().int().min(0).max(500000),
      }),
    )
    .default([]),
  extras: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        price: z.number().int().min(0).max(100000),
      }),
    )
    .default([]),
  available: z.boolean().default(true),
  featured: z.boolean().default(false),
  is_sample: z.boolean().default(false),
  prep_notes: z.string().trim().max(200).optional().default(''),
  display_order: z.number().int().min(0).max(999).default(0),
});

adminRouter.post('/products', (req: AuthedRequest, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product.' });
  }
  const d = parsed.data;
  const info = db
    .prepare(
      `INSERT INTO products (
        category_id, name, description, image_url, base_price, promo_price,
        sizes_json, extras_json, available, featured, is_sample, prep_notes, display_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      d.category_id,
      d.name,
      d.description,
      d.image_url,
      d.base_price,
      d.promo_price ?? null,
      JSON.stringify(d.sizes),
      JSON.stringify(d.extras),
      d.available ? 1 : 0,
      d.featured ? 1 : 0,
      d.is_sample ? 1 : 0,
      d.prep_notes,
      d.display_order,
    );

  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'product_created',
    entityType: 'product',
    entityId: Number(info.lastInsertRowid),
    details: { name: d.name, base_price: d.base_price },
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

adminRouter.patch('/products/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product.' });
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE products SET
      category_id = ?, name = ?, description = ?, image_url = ?, base_price = ?, promo_price = ?,
      sizes_json = ?, extras_json = ?, available = ?, featured = ?, is_sample = ?,
      prep_notes = ?, display_order = ?, updated_at = datetime('now')
     WHERE id = ?`,
  ).run(
    d.category_id,
    d.name,
    d.description,
    d.image_url,
    d.base_price,
    d.promo_price ?? null,
    JSON.stringify(d.sizes),
    JSON.stringify(d.extras),
    d.available ? 1 : 0,
    d.featured ? 1 : 0,
    d.is_sample ? 1 : 0,
    d.prep_notes,
    d.display_order,
    id,
  );

  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'product_updated',
    entityType: 'product',
    entityId: id,
    details: { name: d.name, base_price: d.base_price },
  });

  res.json({ ok: true });
});

adminRouter.post('/products/:id/duplicate', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const orig = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as
    | {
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
      }
    | undefined;
  if (!orig) return res.status(404).json({ error: 'Product not found.' });

  const info = db
    .prepare(
      `INSERT INTO products (
        category_id, name, description, image_url, base_price, promo_price,
        sizes_json, extras_json, available, featured, is_sample, prep_notes, display_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      orig.category_id,
      `${orig.name} (Copy)`,
      orig.description,
      orig.image_url,
      orig.base_price,
      orig.promo_price,
      orig.sizes_json,
      orig.extras_json,
      orig.available,
      0,
      orig.is_sample,
      orig.prep_notes,
      Number(orig.display_order) + 1,
    );

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

adminRouter.delete('/products/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'product_deleted',
    entityType: 'product',
    entityId: id,
  });
  res.json({ ok: true });
});

// ---------------- BANNERS & DISCOUNT CODES ----------------

adminRouter.get('/banners', (_req, res) => {
  const banners = db.prepare('SELECT * FROM banners ORDER BY display_order ASC, id ASC').all();
  res.json({ banners });
});

const bannerSchema = z.object({
  title: z.string().trim().max(140).default(''),
  subtitle: z.string().trim().max(300).default(''),
  button_text: z.string().trim().max(40).default('Order Now'),
  button_link: z.string().trim().max(120).default('#menu'),
  media_url: z.string().trim().min(1).max(300),
  media_type: z.enum(['image', 'video']).default('image'),
  desktop_crop: z.enum(['center', 'top', 'bottom', 'left', 'right']).default('center'),
  mobile_crop: z.enum(['center', 'top', 'bottom', 'left', 'right']).default('center'),
  show_overlay: z.boolean().default(true),
  enabled: z.boolean().default(true),
  display_order: z.number().int().min(0).max(99).default(0),
  start_date: z.string().trim().max(20).nullable().optional(),
  end_date: z.string().trim().max(20).nullable().optional(),
});

adminRouter.post('/banners', (req: AuthedRequest, res) => {
  const parsed = bannerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid banner payload.' });
  const d = parsed.data;
  const info = db
    .prepare(
      `INSERT INTO banners (
        title, subtitle, button_text, button_link, media_url, media_type,
        desktop_crop, mobile_crop, show_overlay, enabled, display_order, start_date, end_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      d.title,
      d.subtitle,
      d.button_text,
      d.button_link,
      d.media_url,
      d.media_type,
      d.desktop_crop,
      d.mobile_crop,
      d.show_overlay ? 1 : 0,
      d.enabled ? 1 : 0,
      d.display_order,
      d.start_date || null,
      d.end_date || null,
    );
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

adminRouter.patch('/banners/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = bannerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid banner payload.' });
  const d = parsed.data;
  db.prepare(
    `UPDATE banners SET
      title = ?, subtitle = ?, button_text = ?, button_link = ?, media_url = ?, media_type = ?,
      desktop_crop = ?, mobile_crop = ?, show_overlay = ?, enabled = ?, display_order = ?,
      start_date = ?, end_date = ?
     WHERE id = ?`,
  ).run(
    d.title,
    d.subtitle,
    d.button_text,
    d.button_link,
    d.media_url,
    d.media_type,
    d.desktop_crop,
    d.mobile_crop,
    d.show_overlay ? 1 : 0,
    d.enabled ? 1 : 0,
    d.display_order,
    d.start_date || null,
    d.end_date || null,
    id,
  );
  res.json({ ok: true });
});

adminRouter.delete('/banners/:id', (req, res) => {
  db.prepare('DELETE FROM banners WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

adminRouter.get('/discounts', (_req, res) => {
  res.json({ discounts: db.prepare('SELECT * FROM discount_codes ORDER BY id DESC').all() });
});

const discountSchema = z.object({
  code: z.string().trim().min(3).max(30).regex(/^[A-Z0-9_-]+$/i),
  type: z.enum(['percent', 'fixed']),
  value: z.number().int().positive().max(100000),
  min_order: z.number().int().min(0).max(100000).default(0),
  active: z.boolean().default(true),
  expires_at: z.string().trim().max(20).nullable().optional(),
});

adminRouter.post('/discounts', requireOwner, (req: AuthedRequest, res) => {
  const parsed = discountSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid discount code.' });
  const d = parsed.data;
  if (d.type === 'percent' && d.value > 90) {
    return res.status(400).json({ error: 'Percentage discount cannot exceed 90%.' });
  }
  const info = db
    .prepare('INSERT INTO discount_codes (code, type, value, min_order, active, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(d.code.toUpperCase(), d.type, d.value, d.min_order, d.active ? 1 : 0, d.expires_at || null);
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

adminRouter.delete('/discounts/:id', requireOwner, (req, res) => {
  db.prepare('DELETE FROM discount_codes WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------------- SECURE MEDIA & LOGO UPLOAD ----------------

adminRouter.post('/upload-media', uploadMedia.single('file'), (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'No file uploaded.' });

  const mime = detectMagicMime(file.buffer);
  const extMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
  };
  if (!mime || !extMap[mime]) {
    return res.status(400).json({
      error: 'Unsupported file format. Allowed: JPG, PNG, WEBP, MP4, WEBM.',
    });
  }

  if (mime.startsWith('image/') && file.size > 5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image files must be 5 MB or smaller.' });
  }

  const safeName = `media-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${extMap[mime]}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'Invalid upload destination.' });
  }
  fs.writeFileSync(targetPath, file.buffer);

  return res.status(201).json({
    url: `/uploads/${safeName}`,
    mediaType: mime.startsWith('video/') ? 'video' : 'image',
  });
});

adminRouter.post('/upload-logo', requireOwner, uploadMedia.single('file'), (req: AuthedRequest, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Please select a PNG or WEBP logo file.' });

  const mime = detectMagicMime(file.buffer);
  if (mime !== 'image/png' && mime !== 'image/webp') {
    return res.status(400).json({
      error: 'Original logo must be a PNG or WEBP file (transparent background supported).',
    });
  }
  if (file.size > 5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Logo file must be 5 MB or smaller.' });
  }

  const ext = mime === 'image/png' ? 'png' : 'webp';
  const filename = `bella-ciao-logo-official.${ext}`;
  const logoDest = path.resolve(UPLOADS_DIR, filename);
  if (!logoDest.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'Invalid logo destination.' });
  }
  fs.writeFileSync(logoDest, file.buffer);

  // Automatically generate square Google Search favicon assets preserving aspect ratio (center padded transparent if non-square)
  try {
    const genFavicon = (size: number, outName: string) => {
      const outPath = path.resolve(PUBLIC_DIR, outName);
      execFileSync('convert', [
        logoDest,
        '-background',
        'none',
        '-gravity',
        'center',
        '-resize',
        `${size}x${size}`,
        '-extent',
        `${size}x${size}`,
        outPath,
      ]);
    };
    genFavicon(48, 'favicon-48x48.png');
    genFavicon(96, 'favicon-96x96.png');
    genFavicon(180, 'apple-touch-icon.png');
    execFileSync('convert', [
      logoDest,
      '-background',
      'none',
      '-gravity',
      'center',
      '-resize',
      '48x48',
      '-extent',
      '48x48',
      '-define',
      'icon:auto-resize=48,32,16',
      path.resolve(PUBLIC_DIR, 'favicon.ico'),
    ]);
  } catch {
    // Logo saved even if favicon resize tool unavailable
  }

  const publicUrl = `/uploads/${filename}?v=${Date.now()}`;
  setSetting('logo_url', publicUrl);
  setSetting('logo_is_placeholder_crop', '0');

  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'logo_updated',
    entityType: 'settings',
    entityId: 'logo_url',
    details: { url: publicUrl },
  });

  res.json({ ok: true, logo_url: publicUrl });
});

// ---------------- FINANCIAL MANAGEMENT & MONTHLY AUDIT (OWNER ONLY) ----------------

adminRouter.get('/expenses', requireOwner, (req, res) => {
  const month = String(req.query.month ?? '').trim(); // YYYY-MM
  const rows = month
    ? db
        .prepare('SELECT * FROM expenses WHERE substr(expense_date, 1, 7) = ? ORDER BY expense_date DESC, id DESC')
        .all(month)
    : db.prepare('SELECT * FROM expenses ORDER BY expense_date DESC, id DESC LIMIT 200').all();
  res.json({ expenses: rows });
});

const expenseSchema = z.object({
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.enum([
    'Food ingredients',
    'Staff salaries',
    'Electricity',
    'Gas',
    'Rent',
    'Packaging',
    'Delivery expenses',
    'Marketing',
    'Repairs',
    'Other',
  ]),
  description: z.string().trim().min(2).max(240),
  amount: z.number().int().positive().max(10000000),
  payment_method: z.string().trim().min(2).max(60),
  receipt_url: z.string().trim().max(300).optional().default(''),
});

adminRouter.post('/expenses', requireOwner, (req: AuthedRequest, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense entry.' });
  }
  const d = parsed.data;
  const info = db
    .prepare(
      `INSERT INTO expenses (expense_date, category, description, amount, payment_method, receipt_url, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      d.expense_date,
      d.category,
      d.description,
      d.amount,
      d.payment_method,
      d.receipt_url,
      req.adminUser!.username,
    );

  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'expense_recorded',
    entityType: 'expense',
    entityId: Number(info.lastInsertRowid),
    details: { category: d.category, amount: d.amount, date: d.expense_date },
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

adminRouter.delete('/expenses/:id', requireOwner, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'expense_deleted',
    entityType: 'expense',
    entityId: id,
  });
  res.json({ ok: true });
});

function buildMonthlyAuditData(year: number, month: number) {
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const orders = db
    .prepare('SELECT * FROM orders WHERE substr(created_at, 1, 7) = ? ORDER BY created_at ASC')
    .all(ym) as unknown as Array<FinancialOrderRecord & { id: number; created_at: string; payment_method: string }>;

  const payments = db
    .prepare('SELECT amount, type, method FROM payments WHERE substr(payment_date, 1, 7) = ?')
    .all(ym) as unknown as FinancialPaymentRecord[];

  const expenses = db
    .prepare('SELECT category, amount, expense_date FROM expenses WHERE substr(expense_date, 1, 7) = ?')
    .all(ym) as unknown as Array<FinancialExpenseRecord & { expense_date: string }>;

  const summary = computeFinancialSummary(orders, payments, expenses);

  const expenseBreakdownMap = new Map<string, number>();
  for (const e of expenses) {
    expenseBreakdownMap.set(e.category, (expenseBreakdownMap.get(e.category) || 0) + e.amount);
  }
  const expenseBreakdown = Array.from(expenseBreakdownMap.entries()).map(([category, amount]) => ({
    category,
    amount,
  }));

  const paymentMethodMap = new Map<string, number>();
  for (const p of payments) {
    if (p.type === 'payment') {
      paymentMethodMap.set(p.method, (paymentMethodMap.get(p.method) || 0) + p.amount);
    }
  }
  const paymentMethodBreakdown = Array.from(paymentMethodMap.entries()).map(([method, amount]) => ({
    method,
    amount,
  }));

  const dailyMap = new Map<string, { day: string; orders: number; netSales: number; expenses: number }>();
  for (const o of orders) {
    const day = o.created_at.slice(0, 10);
    const cur = dailyMap.get(day) || { day, orders: 0, netSales: 0, expenses: 0 };
    cur.orders += 1;
    if (o.order_status === 'Completed') {
      cur.netSales += Math.max(0, o.subtotal + o.delivery_fee - o.discount_amount);
    }
    dailyMap.set(day, cur);
  }
  for (const e of expenses) {
    const cur = dailyMap.get(e.expense_date) || { day: e.expense_date, orders: 0, netSales: 0, expenses: 0 };
    cur.expenses += e.amount;
    dailyMap.set(e.expense_date, cur);
  }
  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) => a.day.localeCompare(b.day));

  const bestSellingProducts = db
    .prepare(
      `SELECT oi.product_name as name, SUM(oi.quantity) as quantity, SUM(oi.line_total) as revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE substr(o.created_at, 1, 7) = ? AND o.order_status = 'Completed'
       GROUP BY oi.product_name
       ORDER BY quantity DESC
       LIMIT 10`,
    )
    .all(ym);

  // Previous month comparison
  const prevDate = new Date(year, month - 2, 1);
  const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevOrders = db
    .prepare('SELECT * FROM orders WHERE substr(created_at, 1, 7) = ?')
    .all(prevYm) as unknown as FinancialOrderRecord[];
  const prevPayments = db
    .prepare('SELECT amount, type, method FROM payments WHERE substr(payment_date, 1, 7) = ?')
    .all(prevYm) as unknown as FinancialPaymentRecord[];
  const prevExpenses = db
    .prepare('SELECT category, amount FROM expenses WHERE substr(expense_date, 1, 7) = ?')
    .all(prevYm) as unknown as FinancialExpenseRecord[];
  const previousMonthSummary = computeFinancialSummary(prevOrders, prevPayments, prevExpenses);

  // Incomplete / missing data disclosures
  const disclosures: string[] = [];
  if (expenses.length === 0) {
    disclosures.push(
      `No expenses have been recorded for ${ym}. Operating result excludes unrecorded costs (rent, salaries, ingredients, utilities).`,
    );
  }
  const completedUnpaid = orders.filter(
    (o) => o.order_status === 'Completed' && o.payment_status !== 'Paid',
  ).length;
  if (completedUnpaid > 0) {
    disclosures.push(
      `${completedUnpaid} completed order(s) in ${ym} are still marked Unpaid or Partially Paid.`,
    );
  }
  const awaitingCount = orders.filter((o) => o.order_status === 'Awaiting Confirmation').length;
  if (awaitingCount > 0) {
    disclosures.push(
      `${awaitingCount} order(s) in ${ym} remain in Awaiting Confirmation status and are excluded from Completed Gross Sales.`,
    );
  }

  return {
    reportingMonth: ym,
    previousMonth: prevYm,
    summary,
    previousMonthSummary,
    expenseBreakdown,
    paymentMethodBreakdown,
    dailyBreakdown,
    bestSellingProducts,
    disclosures,
  };
}

adminRouter.get('/reports/monthly', requireOwner, (req, res) => {
  const now = new Date();
  const year = Number(req.query.year || now.getFullYear());
  const month = Number(req.query.month || now.getMonth() + 1);
  if (year < 2020 || year > 2100 || month < 1 || month > 12) {
    return res.status(400).json({ error: 'Invalid year or month.' });
  }
  return res.json(buildMonthlyAuditData(year, month));
});

adminRouter.get('/reports/monthly/csv', requireOwner, (req, res) => {
  const now = new Date();
  const year = Number(req.query.year || now.getFullYear());
  const month = Number(req.query.month || now.getMonth() + 1);
  const report = buildMonthlyAuditData(year, month);

  const lines = [
    ['Bella Ciao Pizza Point - Monthly Audit Report', report.reportingMonth].map(csvEscape).join(','),
    '',
    ['Metric', 'Value (PKR / Count)'].map(csvEscape).join(','),
    ['Total Orders', report.summary.totalOrders].map(csvEscape).join(','),
    ['Completed Orders', report.summary.completedOrders].map(csvEscape).join(','),
    ['Cancelled Orders', report.summary.cancelledOrders].map(csvEscape).join(','),
    ['Gross Sales (PKR)', report.summary.grossSales].map(csvEscape).join(','),
    ['Discounts (PKR)', report.summary.discounts].map(csvEscape).join(','),
    ['Refunds (PKR)', report.summary.refunds].map(csvEscape).join(','),
    ['Net Sales (PKR)', report.summary.netSales].map(csvEscape).join(','),
    ['Payments Collected (PKR)', report.summary.paymentsCollected].map(csvEscape).join(','),
    ['Outstanding Customer Payments (PKR)', report.summary.outstandingCustomerPayments].map(csvEscape).join(','),
    ['Total Expenses (PKR)', report.summary.totalExpenses].map(csvEscape).join(','),
    ['Operating Result Based on Recorded Figures (PKR)', report.summary.operatingResult].map(csvEscape).join(','),
    ['Average Order Value (PKR)', report.summary.averageOrderValue].map(csvEscape).join(','),
    '',
    ['Expense Category', 'Amount (PKR)'].map(csvEscape).join(','),
    ...report.expenseBreakdown.map((e) => [e.category, e.amount].map(csvEscape).join(',')),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="bella-ciao-audit-${report.reportingMonth}.csv"`,
  );
  res.send(lines.join('\n'));
});

// ---------------- SETTINGS, STAFF USERS, AUDIT LOGS & BACKUP (OWNER ONLY) ----------------

adminRouter.get('/settings', requireOwner, (_req, res) => {
  const s = getAllSettings();
  res.json({
    restaurant_name: s.restaurant_name || 'Bella Ciao Pizza Point',
    tagline: s.tagline || '',
    logo_url: s.logo_url || '/uploads/bella-ciao-logo.png',
    logo_is_placeholder_crop: s.logo_is_placeholder_crop === '1',
    address: s.address || '',
    maps_url: s.maps_url || '',
    phone: s.phone || '',
    whatsapp_number: s.whatsapp_number || '',
    opening_hours: s.opening_hours || '',
    delivery_fee: Number(s.delivery_fee || 0),
    min_order_amount: Number(s.min_order_amount || 0),
    currency: s.currency || 'PKR',
    payment_methods: JSON.parse(s.payment_methods || '[]'),
    social_links: JSON.parse(s.social_links || '{}'),
    announcement_bar: JSON.parse(s.announcement_bar || '{}'),
    why_choose_us: JSON.parse(s.why_choose_us || '[]'),
    language: s.language || 'en',
    urdu_enabled: s.urdu_enabled !== '0',
  });
});

adminRouter.patch('/settings', requireOwner, (req: AuthedRequest, res) => {
  const body = req.body as Record<string, unknown>;
  const stringKeys = [
    'restaurant_name',
    'tagline',
    'address',
    'maps_url',
    'phone',
    'whatsapp_number',
    'opening_hours',
    'currency',
    'language',
  ];
  for (const k of stringKeys) {
    if (typeof body[k] === 'string') setSetting(k, body[k].trim());
  }
  if (typeof body.delivery_fee === 'number' && body.delivery_fee >= 0) {
    setSetting('delivery_fee', String(Math.round(body.delivery_fee)));
  }
  if (typeof body.min_order_amount === 'number' && body.min_order_amount >= 0) {
    setSetting('min_order_amount', String(Math.round(body.min_order_amount)));
  }
  if (typeof body.urdu_enabled === 'boolean') {
    setSetting('urdu_enabled', body.urdu_enabled ? '1' : '0');
  }
  for (const jsonKey of ['payment_methods', 'social_links', 'announcement_bar', 'why_choose_us']) {
    if (body[jsonKey] !== undefined) {
      setSetting(jsonKey, JSON.stringify(body[jsonKey]));
    }
  }

  writeAuditLog({
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.username,
    actorRole: req.adminUser!.role,
    action: 'settings_updated',
    entityType: 'settings',
    entityId: 'storefront',
  });

  res.json({ ok: true });
});

adminRouter.get('/users', requireOwner, (_req, res) => {
  const users = db
    .prepare('SELECT id, username, email, role, active, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

const createUserSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(100),
  role: z.enum(['owner', 'staff']),
});

adminRouter.post('/users', requireOwner, (req: AuthedRequest, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user data.' });
  }
  try {
    const info = db
      .prepare('INSERT INTO users (username, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)')
      .run(
        parsed.data.username,
        parsed.data.email.toLowerCase(),
        hashPassword(parsed.data.password),
        parsed.data.role,
      );
    writeAuditLog({
      actorId: req.adminUser!.id,
      actorName: req.adminUser!.username,
      actorRole: req.adminUser!.role,
      action: 'staff_user_created',
      entityType: 'user',
      entityId: Number(info.lastInsertRowid),
      details: { username: parsed.data.username, role: parsed.data.role },
    });
    return res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch {
    return res.status(409).json({ error: 'Username or email already exists.' });
  }
});

adminRouter.patch('/users/:id/toggle', requireOwner, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.adminUser!.id) {
    return res.status(400).json({ error: 'You cannot deactivate your own active session.' });
  }
  const target = db.prepare('SELECT id, active FROM users WHERE id = ?').get(id) as
    | { id: number; active: number }
    | undefined;
  if (!target) return res.status(404).json({ error: 'User not found.' });
  db.prepare('UPDATE users SET active = ? WHERE id = ?').run(target.active ? 0 : 1, id);
  res.json({ ok: true });
});

adminRouter.get('/audit-logs', requireOwner, (_req, res) => {
  const logs = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 150')
    .all();
  res.json({ logs });
});

adminRouter.get('/backup', requireOwner, (req: AuthedRequest, res) => {
  try {
    const { filename, buffer } = createDatabaseBackup();
    writeAuditLog({
      actorId: req.adminUser!.id,
      actorName: req.adminUser!.username,
      actorRole: req.adminUser!.role,
      action: 'database_backup_downloaded',
      entityType: 'system',
      entityId: filename,
    });
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch {
    res.status(500).json({ error: 'Failed to generate database backup.' });
  }
});

// ---------------- GEMINI DOCUMENT ANALYZER & DEEP RESEARCH (OWNER ONLY) ----------------

adminRouter.post('/analyze-document', requireOwner, uploadDoc.single('file'), async (req, res) => {
  const file = req.file;
  const question = String(req.body?.question ?? 'Summarize key points and extract any itemized figures, prices, or expenses as structured data.').trim();
  if (!file) {
    return res.status(400).json({ error: 'Please upload a PDF, DOCX, XLSX, or PPTX file.' });
  }

  const ext = path.extname(file.originalname).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };
  const mimeType = mimeMap[ext];
  if (!mimeType) {
    return res.status(400).json({
      error: 'Unsupported document type. Allowed: .pdf, .docx, .xlsx, .pptx',
    });
  }

  try {
    const response = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: file.buffer.toString('base64'),
            },
          },
          {
            text: `You are analyzing a restaurant business document for Bella Ciao Pizza Point (currency PKR). Answer grounded strictly in the uploaded document.\n\nRequest: ${question}`,
          },
        ],
      },
      config: {
        systemInstruction:
          'Provide a clear executive summary, extracted line items or structured tables (if present), and a direct answer to the question grounded strictly in the uploaded file.',
      },
    });

    return res.json({
      filename: file.originalname,
      analysis: response.text || 'No analysis text returned.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Document analysis failed.';
    return res.status(502).json({
      error: `Gemini API error: ${msg}. Verify GEMINI_API_KEY in Settings > Secrets.`,
    });
  }
});

adminRouter.post('/research', requireOwner, async (req, res) => {
  const topic = String(req.body?.topic ?? '').trim();
  if (topic.length < 5) {
    return res.status(400).json({ error: 'Please enter a research topic (at least 5 characters).' });
  }

  try {
    const interaction = await aiClient.interactions.create({
      agent: 'deep-research-preview-04-2026',
      input: `Research this topic for a modern fast-food pizzeria in Punjab, Pakistan (Bella Ciao Pizza Point): ${topic}`,
      background: true,
      agent_config: {
        type: 'deep-research',
        thinking_summaries: 'auto',
      },
    });

    return res.status(202).json({
      interactionId: interaction.id,
      status: interaction.status,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Deep Research failed to start.';
    return res.status(502).json({
      error: `Deep Research error: ${msg}. Note that the Deep Research agent requires a paid billing-enabled Gemini API key in Settings > Secrets.`,
    });
  }
});

adminRouter.get('/research/:id', requireOwner, async (req, res) => {
  const id = String(req.params.id || '').trim();
  try {
    const result = await aiClient.interactions.get(id);
    const extractText = (items: unknown): string => {
      if (!Array.isArray(items)) return '';
      return items
        .map((c) =>
          c && typeof c === 'object' && 'text' in c && typeof (c as { text?: unknown }).text === 'string'
            ? (c as { text: string }).text
            : '',
        )
        .join('');
    };

    const steps = (result.steps ?? []).map((s) => {
      if (s.type === 'thought') {
        return { type: 'thought', text: extractText(s.summary) };
      }
      if (s.type === 'google_search_call') {
        return { type: 'search', text: JSON.stringify(s) };
      }
      if (s.type === 'model_output') {
        return { type: 'output', text: extractText(s.content) };
      }
      return { type: s.type, text: '' };
    });

    let fullReport = '';
    for (const step of result.steps ?? []) {
      if (step.type === 'model_output') {
        fullReport += extractText(step.content);
      }
    }

    return res.json({
      id: result.id,
      status: result.status,
      steps,
      report: fullReport,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to fetch research status.';
    return res.status(502).json({ error: msg });
  }
});
