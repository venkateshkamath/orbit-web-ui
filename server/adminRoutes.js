import { Router } from 'express';
import {
  SESSION_TTL_MS,
  createRateLimiter,
  extractBearer,
  isAuthConfigured,
  requireAdmin,
  safeEqual,
  signToken,
  verifyToken,
} from './adminAuth.js';
import { UPSTREAM_LIMIT, UpstreamError, fetchUpstreamReports } from './reportsClient.js';
import {
  applyFilters,
  buildOverview,
  paginate,
  parseQuery,
  presentReport,
  sortReports,
} from './reportsQuery.js';

const router = Router();
const loginLimiter = createRateLimiter({ max: 5, windowMs: 15 * 60 * 1000 });

const clientIp = (req) =>
  String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

// ─── Auth ────────────────────────────────────────────────────

router.post('/login', (req, res) => {
  const ADMIN_USER = process.env.ADMIN_USER;
  const ADMIN_PASS = process.env.ADMIN_PASS;
  if (!ADMIN_USER || !ADMIN_PASS || !isAuthConfigured()) {
    return res.status(500).json({ success: false, error: 'Admin credentials not configured on server' });
  }

  const ip = clientIp(req);
  const limit = loginLimiter.hit(ip);
  if (!limit.allowed) {
    res.set('Retry-After', String(limit.retryAfterSec));
    return res.status(429).json({ success: false, error: 'Too many attempts. Try again later.' });
  }

  const { username, password } = req.body || {};
  // Evaluate both comparisons so timing does not reveal which field was wrong.
  const userOk = safeEqual(username, ADMIN_USER);
  const passOk = safeEqual(password, ADMIN_PASS);
  if (!(userOk && passOk)) {
    return res.status(401).json({ success: false, error: 'Invalid credentials' });
  }

  loginLimiter.reset(ip);
  const { token, expiresAt } = signToken({ sub: 'admin', ttlMs: SESSION_TTL_MS });
  return res.json({ success: true, token, expiresAt });
});

router.get('/session', (req, res) => {
  const session = isAuthConfigured() ? verifyToken(extractBearer(req)) : null;
  if (!session) return res.status(401).json({ error: 'Unauthorized.' });
  return res.json({ ok: true, expiresAt: session.exp });
});

// ─── Reports ─────────────────────────────────────────────────

/** Parse query, fetch upstream (single-valued filters are pushed upstream) and normalise. */
async function loadReports(req, res) {
  const parsed = parseQuery(req.query);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.errors.join(' ') });
    return null;
  }
  const f = parsed.value;
  try {
    const upstream = await fetchUpstreamReports({
      status: f.status.length === 1 ? f.status[0] : '',
      target_type: f.targetType.length === 1 ? f.targetType[0] : '',
    });
    const all = upstream.results.map(presentReport);
    return { f, all, upstream, filtered: applyFilters(all, f) };
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 502;
    res.status(status).json({ error: err instanceof UpstreamError ? err.message : 'Failed to load reports.' });
    return null;
  }
}

const meta = (loaded) => ({
  capped: loaded.upstream.capped,
  upstreamLimit: UPSTREAM_LIMIT,
  fetchedAt: new Date(loaded.upstream.fetchedAt).toISOString(),
});

router.get('/reports/overview', requireAdmin, async (req, res) => {
  const loaded = await loadReports(req, res);
  if (!loaded) return;
  res.json({ ...buildOverview(loaded.filtered), ...meta(loaded) });
});

router.get('/reports', requireAdmin, async (req, res) => {
  const loaded = await loadReports(req, res);
  if (!loaded) return;
  const { f, filtered } = loaded;
  const sorted = sortReports(filtered, f.sort, f.order);
  res.json({ ...paginate(sorted, f.page, f.pageSize), ...meta(loaded) });
});

router.get('/reports/:id', requireAdmin, async (req, res) => {
  try {
    const upstream = await fetchUpstreamReports({});
    const found = upstream.results.map(presentReport).find((r) => r.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Report not found in the latest reports.' });
    return res.json({ report: found });
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 502;
    return res.status(status).json({ error: err instanceof UpstreamError ? err.message : 'Failed to load report.' });
  }
});

export default router;
