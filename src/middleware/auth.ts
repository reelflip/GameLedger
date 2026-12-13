import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.js';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';

const GUEST_SECRET =
  process.env['GUEST_SIGNING_SECRET'] || crypto.randomBytes(32).toString('hex');
const CHALLENGE_SECRET =
  process.env['GUEST_SIGNING_SECRET'] || crypto.randomBytes(32).toString('hex');

const INITIAL_ADMIN_EMAIL = (
  process.env['INITIAL_ADMIN_EMAIL'] || 'vikas.00@gmail.com'
).toLowerCase();

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  favouritePlatforms: string[];
  favouriteGenres: string[];
  isPublicProfile: boolean;
  role: string;
  isSuspended: boolean;
  emailVerified: boolean;
}

export interface AuthRequest extends Request {
  firebaseUid?: string;
  firebaseEmail?: string;
  firebaseName?: string;
  firebasePicture?: string;
  firebaseEmailVerified?: boolean;
  dbUser?: DbUser;
  guestSessionId?: string;
  guestHash?: string;
}

export function hashGuestSessionId(sessionId: string): string {
  return crypto.createHmac('sha256', GUEST_SECRET).update(sessionId).digest('hex');
}

export function signTokenValue(value: string): string {
  const sig = crypto.createHmac('sha256', GUEST_SECRET).update(value).digest('hex');
  return `${value}.${sig}`;
}

export function verifySignedTokenValue(signed: string | undefined): string | null {
  if (!signed || !signed.includes('.')) return null;
  const idx = signed.lastIndexOf('.');
  const raw = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  if (!raw || !sig) return null;
  const expected = crypto.createHmac('sha256', GUEST_SECRET).update(raw).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return null;
    if (!crypto.timingSafeEqual(a, b)) return null;
    return raw;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = decodeURIComponent(part.slice(eqIdx + 1).trim());
    result[key] = val;
  }
  return result;
}

export function guestSessionMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies['gl_guest_sid'];
  const headerToken = req.headers['x-guest-session'] as string | undefined;

  let sessionId =
    verifySignedTokenValue(cookieToken) || verifySignedTokenValue(headerToken);

  if (!sessionId) {
    sessionId = crypto.randomBytes(24).toString('hex');
  }

  const signed = signTokenValue(sessionId);
  // Emit HttpOnly; Secure; SameSite=None; Partitioned cookie for iframe compatibility
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';

  const cookieParts = [
    `gl_guest_sid=${encodeURIComponent(signed)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=31536000',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    cookieParts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));

  req.guestSessionId = sessionId;
  req.guestHash = hashGuestSessionId(sessionId);
  next();
}

export function verifyOriginOrCustomHeader(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
  const hasBearer =
    typeof req.headers.authorization === 'string' &&
    req.headers.authorization.startsWith('Bearer ');
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;

  let originMatches = false;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      originMatches = originHost === host;
    } catch {
      originMatches = false;
    }
  }

  if (hasCustomHeader || hasBearer || originMatches) {
    next();
    return;
  }

  res.status(403).json({ error: 'Request origin verification failed.' });
}

function makeBaseUsername(email: string, name?: string): string {
  const raw = (name || email.split('@')[0] || 'player')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${raw || 'player'}_${suffix}`;
}

export async function syncFirebaseUserToDb(params: {
  uid: string;
  email: string;
  name?: string;
  picture?: string;
  emailVerified?: boolean;
}): Promise<DbUser> {
  const normalizedEmail = (params.email || '').toLowerCase();
  const isInitialAdmin = normalizedEmail !== '' && normalizedEmail === INITIAL_ADMIN_EMAIL;

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, params.uid))
    .limit(1);

  if (existing[0]) {
    const u = existing[0];
    const shouldPromote = isInitialAdmin && u.role !== 'admin';
    if (shouldPromote || u.emailVerified !== Boolean(params.emailVerified)) {
      const [updated] = await db
        .update(users)
        .set({
          role: shouldPromote ? 'admin' : u.role,
          emailVerified: Boolean(params.emailVerified) || u.emailVerified,
          updatedAt: new Date(),
        })
        .where(eq(users.id, u.id))
        .returning();
      return updated as DbUser;
    }
    return u as DbUser;
  }

  const username = makeBaseUsername(normalizedEmail, params.name);
  const displayName =
    params.name?.trim() || normalizedEmail.split('@')[0] || 'Community Reviewer';

  const [created] = await db
    .insert(users)
    .values({
      uid: params.uid,
      email: normalizedEmail || `${params.uid}@firebase.local`,
      username,
      displayName,
      avatarUrl: params.picture || null,
      role: isInitialAdmin ? 'admin' : 'user',
      emailVerified: Boolean(params.emailVerified),
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail || `${params.uid}@firebase.local`,
        updatedAt: new Date(),
      },
    })
    .returning();

  return created as DbUser;
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUid = decoded.uid;
    req.firebaseEmail = decoded.email ?? '';
    req.firebaseName = decoded.name;
    req.firebasePicture = decoded.picture;
    req.firebaseEmailVerified = decoded.email_verified;
    req.dbUser = await syncFirebaseUserToDb({
      uid: decoded.uid,
      email: decoded.email ?? '',
      name: decoded.name,
      picture: decoded.picture,
      emailVerified: decoded.email_verified,
    });
  } catch {
    // Optional auth ignores invalid tokens and falls back to guest context
  }
  next();
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Missing token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await syncFirebaseUserToDb({
      uid: decoded.uid,
      email: decoded.email ?? '',
      name: decoded.name,
      picture: decoded.picture,
      emailVerified: decoded.email_verified,
    });
    if (dbUser.isSuspended) {
      res.status(403).json({ error: 'Your account has been suspended by moderation.' });
      return;
    }
    req.firebaseUid = decoded.uid;
    req.firebaseEmail = decoded.email ?? '';
    req.firebaseName = decoded.name;
    req.firebasePicture = decoded.picture;
    req.firebaseEmailVerified = decoded.email_verified;
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges are required.' });
    return;
  }
  next();
}

// Sliding-window rate limiter + adaptive CAPTCHA challenge for suspicious bursts
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): {
  allowed: boolean;
  count: number;
} {
  const now = Date.now();
  const cutoff = now - windowMs;
  const prev = (rateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  prev.push(now);
  rateBuckets.set(key, prev);
  if (rateBuckets.size > 10000) {
    rateBuckets.clear();
  }
  return { allowed: prev.length <= maxRequests, count: prev.length };
}

export function createMathChallenge(): { prompt: string; challengeToken: string } {
  const a = Math.floor(Math.random() * 8) + 2;
  const b = Math.floor(Math.random() * 9) + 1;
  const answer = String(a + b);
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const payload = `${answer}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(payload).digest('hex');
  const challengeToken = Buffer.from(`${payload}:${sig}`).toString('base64url');
  return {
    prompt: `Security check: What is ${a} + ${b}?`,
    challengeToken,
  };
}

export function verifyMathChallenge(token: string | undefined, userAnswer: string | undefined): boolean {
  if (!token || !userAnswer) return false;
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const [answer, expiresStr, sig] = decoded.split(':');
    if (!answer || !expiresStr || !sig) return false;
    if (Date.now() > Number(expiresStr)) return false;
    const expectedSig = crypto
      .createHmac('sha256', CHALLENGE_SECRET)
      .update(`${answer}:${expiresStr}`)
      .digest('hex');
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    return answer.trim() === userAnswer.trim();
  } catch {
    return false;
  }
}

export function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isSafeHttpUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
