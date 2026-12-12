import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { db, writeAuditLog } from './db';

export type AdminRole = 'owner' | 'staff';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: AdminRole;
}

export interface AuthedRequest extends Request {
  adminUser?: AuthUser;
}

export const SESSION_COOKIE_NAME = 'bc_admin_session';
const SESSION_TTL_HOURS = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 12);
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

export function hasOwnerAccount(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) as c FROM users WHERE role = 'owner' AND active = 1")
    .get() as { c: number };
  return row.c > 0;
}

export function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function createSessionForUser(userId: number): {
  rawToken: string;
  expiresAt: string;
} {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000,
  ).toISOString();

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
  ).run(tokenHash, userId, expiresAt);

  return { rawToken, expiresAt };
}

export function setSessionCookie(res: Response, rawToken: string) {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: SESSION_TTL_HOURS * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export function resolveSessionUser(req: Request): AuthUser | null {
  let rawToken: string | undefined;
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    rawToken = cookieToken;
  } else if (req.headers.authorization?.startsWith('Bearer ')) {
    rawToken = req.headers.authorization.slice(7).trim();
  }
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, u.id, u.username, u.email, u.role, u.active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as
    | {
        session_id: number;
        expires_at: string;
        id: number;
        username: string;
        email: string;
        role: AdminRole;
        active: number;
      }
    | undefined;

  if (!row || !row.active) return null;
  if (new Date(row.expires_at) <= new Date()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
  };
}

export function verifyCsrfOrigin(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  // If authenticated via Bearer token (not cookie), CSRF doesn't apply; otherwise verify Origin or custom header
  if (req.headers.authorization?.startsWith('Bearer ')) return next();

  const hasCustomHeader = req.headers['x-requested-with'] === 'BellaCiaoAdmin';
  const origin = req.headers.origin;
  const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();

  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      if (expectedHost && parsedOrigin.host === expectedHost) {
        return next();
      }
    } catch {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
  }

  if (hasCustomHeader) return next();
  return res.status(403).json({ error: 'CSRF validation failed.' });
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = resolveSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  req.adminUser = user;
  return next();
}

export function requireOwner(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.adminUser) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.adminUser.role !== 'owner') {
    return res.status(403).json({
      error: 'Owner permissions required. Staff accounts cannot access financial reports or sensitive settings.',
    });
  }
  return next();
}

export function attemptUserLogin(identifier: string, password: string): {
  ok: true;
  user: AuthUser;
} | {
  ok: false;
  status: number;
  error: string;
} {
  const cleanId = identifier.trim().toLowerCase();

  // Optional env ADMIN_PASSCODE override for Owner emergency access
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const ownerRow = db
    .prepare("SELECT * FROM users WHERE role = 'owner' AND active = 1 ORDER BY id ASC LIMIT 1")
    .get() as
    | {
        id: number;
        username: string;
        email: string;
        password_hash: string;
        role: AdminRole;
        active: number;
        failed_attempts: number;
        locked_until: string | null;
      }
    | undefined;

  if (envPass && envPass.length > 0 && password === envPass && (cleanId === 'owner' || cleanId === 'admin' || (ownerRow && (cleanId === ownerRow.username.toLowerCase() || cleanId === ownerRow.email.toLowerCase())))) {
    if (ownerRow) {
      db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(ownerRow.id);
      return {
        ok: true,
        user: {
          id: ownerRow.id,
          username: ownerRow.username,
          email: ownerRow.email,
          role: 'owner',
        },
      };
    }
  }

  const user = db
    .prepare('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ? LIMIT 1')
    .get(cleanId, cleanId) as
    | {
        id: number;
        username: string;
        email: string;
        password_hash: string;
        role: AdminRole;
        active: number;
        failed_attempts: number;
        locked_until: string | null;
      }
    | undefined;

  if (!user || !user.active) {
    return { ok: false, status: 401, error: 'Invalid username/email or password.' };
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    const mins = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000);
    return {
      ok: false,
      status: 429,
      error: `Account temporarily locked due to repeated failed attempts. Try again in ${mins} minute(s).`,
    };
  }

  if (!verifyPassword(password, user.password_hash)) {
    const nextAttempts = user.failed_attempts + 1;
    const lockedUntil =
      nextAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString()
        : null;
    db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
      nextAttempts,
      lockedUntil,
      user.id,
    );
    writeAuditLog({
      actorId: user.id,
      actorName: user.username,
      actorRole: user.role,
      action: 'login_failed',
      entityType: 'user',
      entityId: user.id,
      details: { attempts: nextAttempts, locked: Boolean(lockedUntil) },
    });
    return {
      ok: false,
      status: lockedUntil ? 429 : 401,
      error: lockedUntil
        ? `Too many failed login attempts. Locked for ${LOCK_MINUTES} minutes.`
        : 'Invalid username/email or password.',
    };
  }

  db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(
    user.id,
  );
  return {
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
    },
  };
}
