import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRateLimiter,
  extractBearer,
  isAuthConfigured,
  safeEqual,
  signToken,
  verifyToken,
} from './adminAuth.js';

const SECRET = 'x'.repeat(48);

test('sign/verify round trip', () => {
  const { token, expiresAt } = signToken({ sub: 'admin', secret: SECRET, now: 1000, ttlMs: 5000 });
  assert.equal(expiresAt, 6000);
  const payload = verifyToken(token, { secret: SECRET, now: 2000 });
  assert.equal(payload.sub, 'admin');
});

test('rejects expired tokens', () => {
  const { token } = signToken({ sub: 'admin', secret: SECRET, now: 1000, ttlMs: 5000 });
  assert.equal(verifyToken(token, { secret: SECRET, now: 6000 }), null);
});

test('rejects tampered payload and signature', () => {
  const { token } = signToken({ sub: 'admin', secret: SECRET });
  const [payload, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: 'admin', exp: Date.now() + 1e9 })).toString('base64url');
  assert.equal(verifyToken(`${forged}.${sig}`, { secret: SECRET }), null);
  const tamperedSig = Buffer.from(sig, 'base64url');
  tamperedSig[0] ^= 0x01;
  assert.equal(
    verifyToken(`${payload}.${tamperedSig.toString('base64url')}`, { secret: SECRET }),
    null
  );
});

test('rejects wrong secret, garbage and non-strings', () => {
  const { token } = signToken({ sub: 'admin', secret: SECRET });
  assert.equal(verifyToken(token, { secret: 'y'.repeat(48) }), null);
  assert.equal(verifyToken('garbage', { secret: SECRET }), null);
  assert.equal(verifyToken('a.b.c', { secret: SECRET }), null);
  assert.equal(verifyToken(undefined, { secret: SECRET }), null);
  assert.equal(verifyToken(token, { secret: undefined }), null);
});

test('short or missing secrets are not usable', () => {
  assert.equal(signToken({ sub: 'a', secret: 'short' }), null);
  assert.equal(isAuthConfigured('short'), false);
  assert.equal(isAuthConfigured(SECRET), true);
});

test('extractBearer', () => {
  assert.equal(extractBearer({ headers: { authorization: 'Bearer abc.def' } }), 'abc.def');
  assert.equal(extractBearer({ headers: { authorization: 'bearer abc' } }), 'abc');
  assert.equal(extractBearer({ headers: { authorization: 'Basic abc' } }), null);
  assert.equal(extractBearer({ headers: {} }), null);
});

test('safeEqual handles different lengths and non-strings', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual(undefined, 'abc'), false);
});

test('rate limiter blocks after max attempts and resets after the window', () => {
  const limiter = createRateLimiter({ max: 2, windowMs: 1000 });
  assert.equal(limiter.hit('ip', 0).allowed, true);
  assert.equal(limiter.hit('ip', 10).allowed, true);
  const blocked = limiter.hit('ip', 20);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal(limiter.hit('ip', 1500).allowed, true);
  limiter.reset('ip');
  assert.equal(limiter.hit('ip', 1501).allowed, true);
});
