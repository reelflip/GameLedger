import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function resolveFirebaseProjectId(): string {
  if (process.env['FIREBASE_PROJECT_ID']) {
    return process.env['FIREBASE_PROJECT_ID'];
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // Fallback to configured project ID below
  }
  return 'wise-grin-shh41';
}

export interface DecodedFirebaseToken {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
  aud: string;
  iss: string;
  sub: string;
  iat: number;
  exp: number;
  auth_time?: number;
}

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  const seconds = match ? Number(match[1]) : 3600;
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 86400) : 3600;
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const maxAgeMs = parseMaxAgeSeconds(res.headers.get('cache-control')) * 1000;
  certCache = {
    certs,
    expiresAt: now + maxAgeMs,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const raw = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(raw) as T;
}

/**
 * Verifies a Firebase Auth ID token using Node's native crypto module against
 * Google's published X.509 certificates, avoiding firebase-admin's jwks-rsa/jose
 * CommonJS-to-ESM compatibility crash on Vercel Node runtimes.
 */
async function verifyIdToken(idToken: string): Promise<DecodedFirebaseToken> {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Firebase ID token must be a non-empty string.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Firebase ID token has invalid JWT structure.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error('Firebase ID token is missing required segments.');
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256') {
    throw new Error(`Unsupported Firebase ID token algorithm: ${String(header.alg)}`);
  }
  if (!header.kid || typeof header.kid !== 'string') {
    throw new Error('Firebase ID token header is missing key ID (kid).');
  }

  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Firebase ID token was signed with an unknown key ID.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = Buffer.from(signatureB64, 'base64url');
  const isValidSignature = verifier.verify(certPem, signature);
  if (!isValidSignature) {
    throw new Error('Firebase ID token signature verification failed.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const projectId = resolveFirebaseProjectId();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const clockSkewSec = 5;

  const exp = Number(payload['exp']);
  const iat = Number(payload['iat']);
  const authTime =
    payload['auth_time'] !== undefined ? Number(payload['auth_time']) : undefined;
  const sub = payload['sub'];
  const aud = payload['aud'];
  const iss = payload['iss'];

  if (!Number.isFinite(exp) || exp <= nowSec - clockSkewSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (!Number.isFinite(iat) || iat > nowSec + clockSkewSec) {
    throw new Error('Firebase ID token issued-at time is in the future.');
  }
  if (authTime !== undefined && (!Number.isFinite(authTime) || authTime > nowSec + clockSkewSec)) {
    throw new Error('Firebase ID token auth_time is in the future.');
  }
  if (aud !== projectId) {
    throw new Error('Firebase ID token audience does not match project ID.');
  }
  if (iss !== expectedIssuer) {
    throw new Error('Firebase ID token issuer does not match expected project issuer.');
  }
  if (typeof sub !== 'string' || sub.length === 0 || sub.length > 128) {
    throw new Error('Firebase ID token subject (uid) is invalid.');
  }

  return {
    uid: sub,
    sub,
    aud: projectId,
    iss: expectedIssuer,
    iat,
    exp,
    auth_time: authTime,
    email: typeof payload['email'] === 'string' ? payload['email'] : undefined,
    name: typeof payload['name'] === 'string' ? payload['name'] : undefined,
    picture: typeof payload['picture'] === 'string' ? payload['picture'] : undefined,
    email_verified:
      typeof payload['email_verified'] === 'boolean' ? payload['email_verified'] : undefined,
  };
}

export const adminAuth = {
  verifyIdToken,
};
