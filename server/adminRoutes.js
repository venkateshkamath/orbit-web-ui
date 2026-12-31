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
import { UPSTREAM_LIMIT, UpstreamError, changeReportStatus, fetchEvidence, fetchReportDetail, fetchUpstreamReports } from './reportsClient.js';
import {
  OrbitError, bannedUsers, eventDelete, eventRestore, eventStatus, messageDelete, messageRestore, messageStatus,
  userBan, userUnban,
} from './orbitClient.js';
import {
  applyFilters,
  buildOverview,
  paginate,
  parseQuery,
  presentReport,
  sortReports,
} from './reportsQuery.js';

const router = Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
const loginLimiter = createRateLimiter({ max: 5, windowMs: 15 * 60 * 1000 });

// Read at request time because server.js loads dotenv after importing this router.
const capabilities = () => ({
  reportStatusUpdates: process.env.REPORT_STATUS_UPDATES_ENABLED === 'true',
  moderation: process.env.ADMIN_MODERATION_ENABLED === 'true',
});

const requireCapability = (name) => (req, res, next) => {
  if (!capabilities()[name]) return res.status(403).json({ error: 'This feature is disabled.' });
  return next();
};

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
  const { token, expiresAt } = signToken({ sub: ADMIN_USER, ttlMs: SESSION_TTL_MS });
  return res.json({ success: true, token, expiresAt, capabilities: capabilities() });
});

router.get('/session', (req, res) => {
  const session = isAuthConfigured() ? verifyToken(extractBearer(req)) : null;
  if (!session) return res.status(401).json({ error: 'Unauthorized.' });
  return res.json({ ok: true, expiresAt: session.exp, capabilities: capabilities() });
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
      outstanding: req.query.outstanding === 'true' ? 'true' : '',
      status: f.status.length === 1 ? f.status[0] : '',
      target_type: f.targetType.length === 1 ? f.targetType[0] : '',
    }, { force: req.query.fresh === 'true' });
    const all = upstream.results.map((row) => {
      const summary = presentReport(row);
      delete summary.snapshot;
      delete summary.screenshot;
      delete summary.statusHistory;
      delete summary.description;
      summary.reporters = summary.reporters.map(({ id, name, reportType }) => ({ id, name, reportType }));
      return summary;
    });
    return { f, all, upstream, filtered: applyFilters(all, f) };
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 502;
    res.status(status).json({ error: err instanceof UpstreamError ? err.message : 'Failed to load reports.' });
    return null;
  }
}

const meta = (loaded) => ({
  unresolvedCount: loaded.upstream.unresolvedCount,
  oldestUnresolvedAt: loaded.upstream.oldestUnresolvedAt,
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

router.get('/reports/:id/evidence/:token', requireAdmin, async (req, res) => {
  try {
    const jpeg = await fetchEvidence(req.params.id, req.params.token);
    return res.json({ jpeg });
  } catch (err) {
    return res.status(err instanceof UpstreamError ? err.status : 502).json({ error: 'Evidence unavailable.' });
  }
});

router.get('/reports/:id', requireAdmin, async (req, res) => {
  try {
    const report = await fetchReportDetail(req.params.id);
    return res.json({ report: presentReport(report) });
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 502;
    return res.status(status).json({ error: err instanceof UpstreamError ? err.message : 'Failed to load report.' });
  }
});

// Change a report's status. The admin's name is recorded with the change.
router.post('/reports/:id/status', requireAdmin, requireCapability('reportStatusUpdates'), async (req, res) => {
  const { status, note, expectedRevision } = req.body || {};
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
    return res.status(400).json({ error: 'Report revision required. Refresh and try again.' });
  }
  try {
    const report = await changeReportStatus(req.params.id, { status, note, expectedRevision, admin: req.admin.sub });
    const { id, status: current, revision, statusHistory } = presentReport(report);
    res.json({ report: { id, status: current, revision, statusHistory } });
  } catch (err) {
    const known = err instanceof UpstreamError;
    res.status(known ? err.status : 502).json({ error: known ? err.message : 'Failed to change the status.' });
  }
});

// ─── Account bans ────────────────────────────────────────────

async function forward(res, call) {
  try {
    res.json(await call());
  } catch (err) {
    const known = err instanceof OrbitError;
    res.status(known ? err.status : 502).json({ error: known ? err.message : 'Ban request failed.' });
  }
}


// The read-only dashboard needs no Orbit-App calls, including account and content lookups.
router.use(['/bans', '/users', '/messages', '/events'], requireAdmin, requireCapability('moderation'));

router.get('/bans', (req, res) => forward(res, () => bannedUsers(req.query.page ?? 1)));

router.get('/users/:id/ban', (req, res) => forward(res, () => userBan(req.params.id)));

router.post('/users/:id/ban', (req, res) => {
  const { type, reason, duration_hours } = req.body || {};
  return forward(res, () => userBan(req.params.id, { type, reason, duration_hours, admin: req.admin.sub }));
});

router.post('/users/:id/unban', (req, res) => {
  const { reason } = req.body || {};
  return forward(res, () => userUnban(req.params.id, { reason, admin: req.admin.sub }));
});

router.get('/messages/:id', (req, res) => forward(res, () => messageStatus(req.params.id)));

router.post('/messages/:id/delete', (req, res) => {
  const { reason } = req.body || {};
  return forward(res, () => messageDelete(req.params.id, { reason, admin: req.admin.sub }));
});

router.post('/messages/:id/restore', (req, res) => {
  const { reason } = req.body || {};
  return forward(res, () => messageRestore(req.params.id, { reason, admin: req.admin.sub }));
});

router.get('/events/:id', (req, res) => forward(res, () => eventStatus(req.params.id)));

router.post('/events/:id/delete', (req, res) => {
  const { reason } = req.body || {};
  return forward(res, () => eventDelete(req.params.id, { reason, admin: req.admin.sub }));
});

router.post('/events/:id/restore', (req, res) => {
  const { reason } = req.body || {};
  return forward(res, () => eventRestore(req.params.id, { reason, admin: req.admin.sub }));
});

export default router;
