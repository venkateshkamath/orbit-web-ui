import crypto from 'crypto';

export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const MIN_SECRET_LENGTH = 32;

const b64url = (buf) => Buffer.from(buf).toString('base64url');

const getSecret = (secret) => {
  const value = secret ?? process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < MIN_SECRET_LENGTH) return null;
  return value;
};

const sign = (data, secret) =>
  crypto.createHmac('sha256', secret).update(data).digest();

/** Constant-time string comparison that tolerates different lengths. */
export function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a ?? '')).digest();
  const hb = crypto.createHash('sha256').update(String(b ?? '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function isAuthConfigured(secret) {
  return getSecret(secret) !== null;
}

/**
 * Create a stateless signed session token: base64url(payload).base64url(hmac).
 * Returns null when the signing secret is not configured.
 */
export function signToken({ sub, now = Date.now(), ttlMs = SESSION_TTL_MS, secret } = {}) {
  const key = getSecret(secret);
  if (!key) return null;
  const exp = now + ttlMs;
  const payload = b64url(JSON.stringify({ sub, sid: crypto.randomUUID(), iat: now, exp }));
  const sig = b64url(sign(payload, key));
  return { token: `${payload}.${sig}`, expiresAt: exp };
}

/** Returns the payload for a valid, unexpired token, otherwise null. */
export function verifyToken(token, { now = Date.now(), secret } = {}) {
  const key = getSecret(secret);
  if (!key || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;

  const expected = sign(payload, key);
  let given;
  try {
    given = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || typeof data.exp !== 'number' || data.exp <= now) return null;
    if (typeof data.sub !== 'string' || !data.sub.trim() || typeof data.sid !== 'string' || !data.sid) return null;
    return data;
  } catch {
    return null;
  }
}

export function extractBearer(req) {
  const header = req.headers?.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

/** Express middleware: requires a valid admin session token. */
export function requireAdmin(req, res, next) {
  if (!isAuthConfigured()) {
    return res.status(500).json({ error: 'Admin authentication is not configured on the server.' });
  }
  const session = verifyToken(extractBearer(req));
  if (!session || session.sub !== process.env.ADMIN_USER) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }
  req.admin = session;
  return next();
}

/**
 * Small in-memory fixed-window limiter for login attempts.
 * Best effort only: state is per server instance (e.g. per serverless instance).
 */
export function createRateLimiter({ max = 5, windowMs = 15 * 60 * 1000 } = {}) {
  const hits = new Map();

  const prune = (now) => {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  };

  return {
    /** Records an attempt; returns { allowed, retryAfterSec }. */
    hit(key, now = Date.now()) {
      prune(now);
      const entry = hits.get(key);
      if (!entry) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, retryAfterSec: 0 };
      }
      entry.count += 1;
      if (entry.count > max) {
        return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
      }
      return { allowed: true, retryAfterSec: 0 };
    },
    reset(key) {
      hits.delete(key);
    },
  };
}
