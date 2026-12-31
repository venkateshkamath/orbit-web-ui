// Server-side client for orbit-report-core-api. The x-api-key never leaves the server.

export const UPSTREAM_LIMIT = 50; // hard cap enforced by the report service
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 10_000;

const cache = new Map(); // key -> { at, value }
const inflight = new Map(); // key -> Promise

export class UpstreamError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function isReportServiceConfigured() {
  return Boolean(process.env.REPORT_API_URL && process.env.REPORT_READ_KEY);
}

export function clearReportsCache() {
  cache.clear();
  inflight.clear();
  inflight.clear();
}

async function request(query) {
  const base = process.env.REPORT_API_URL.replace(/\/+$/, '');
  const url = new URL(`${base}/reports`);
  for (const [k, v] of Object.entries(query)) {
    if (v) url.searchParams.set(k, v);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      headers: { 'x-api-key': process.env.REPORT_READ_KEY, accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      // Never forward upstream bodies/status details to the browser.
      throw new UpstreamError(502, 'Report service rejected the request.');
    }
    const body = await res.json();
    if (!Array.isArray(body?.results)) {
      throw new UpstreamError(502, 'Invalid response from the report service.');
    }
    const results = body.results.slice(0, UPSTREAM_LIMIT);
    return { results, unresolvedCount: body.unresolvedCount, oldestUnresolvedAt: body.oldestUnresolvedAt, capped: results.length >= UPSTREAM_LIMIT, fetchedAt: Date.now() };
  } catch (err) {
    if (err instanceof UpstreamError) throw err;
    if (err?.name === 'AbortError') throw new UpstreamError(504, 'Report service timed out.');
    throw new UpstreamError(502, 'Report service is unreachable.');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch the latest reports (max 50). Optional exact-match upstream filters:
 * { status, target_type }. Reuse ordinary lists only within one signed session.
 */
export async function fetchUpstreamReports(query = {}, { force = false, sessionId } = {}) {
  if (!isReportServiceConfigured()) {
    throw new UpstreamError(500, 'Report service is not configured on the server.');
  }
  if (!sessionId || query.outstanding) return request(query);
  const key = JSON.stringify([sessionId, query.status || '', query.target_type || '']);
  const now = Date.now();
  for (const [id, entry] of cache) {
    if (now - entry.at >= CACHE_TTL_MS) cache.delete(id);
  }
  if (force) cache.delete(key);
  const hit = cache.get(key);
  if (hit) return hit.value;

  if (!force && inflight.has(key)) return inflight.get(key);

  const promise = request(query)
    .then((value) => {
      if (inflight.get(key) === promise) {
        if (cache.size >= 64) cache.delete(cache.keys().next().value);
        cache.set(key, { at: Date.now(), value });
      }
      return value;
    })
    .finally(() => { if (inflight.get(key) === promise) inflight.delete(key); });
  inflight.set(key, promise);
  return promise;
}

const REPORT_ID = /^[a-f0-9]{64}$/;
// Statuses whose message is written by the report service for the admin to read.
const PASSED_THROUGH = [400, 404, 409];

export async function fetchEvidence(id, token) {
  if (!REPORT_ID.test(id) || !REPORT_ID.test(token)) throw new UpstreamError(404, 'Evidence not found.');
  if (!isReportServiceConfigured()) throw new UpstreamError(503, 'Evidence unavailable.');
  const base = process.env.REPORT_API_URL.replace(/\/+$/, '');
  const res = await fetch(base + '/reports/' + id + '/evidence/' + token, {
    headers: { 'x-api-key': process.env.REPORT_READ_KEY },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new UpstreamError(res.status === 404 ? 404 : 502, 'Evidence unavailable.');
  const { jpeg } = await res.json();
  if (typeof jpeg !== 'string' || jpeg.length > 2796204 || !jpeg.startsWith('/9j')) {
    throw new UpstreamError(502, 'Invalid JPEG response.');
  }
  return jpeg;
}

export const fetchReportDetail = id => singleReport(id);
export const changeReportStatus = (id, body) => singleReport(id, body);

async function singleReport(id, body) {
  const credential = body ? process.env.REPORT_STATUS_KEY : process.env.REPORT_READ_KEY;
  if (!credential || (body && credential === process.env.REPORT_READ_KEY)) {
    throw new UpstreamError(500, 'Missing or duplicate report credential.');
  }
  if (!isReportServiceConfigured()) {
    throw new UpstreamError(500, 'Report service is not configured on the server.');
  }
  // The id becomes part of the upstream path, so nothing else is allowed through.
  if (!REPORT_ID.test(id)) throw new UpstreamError(404, 'Report not found.');

  const base = process.env.REPORT_API_URL.replace(/\/+$/, '');
  let res;
  let data;
  try {
    res = await fetch(base + '/reports/' + id + (body ? '/status' : ''), {
      method: body ? 'PATCH' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        'x-api-key': credential,
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await res.json().catch(() => null);
  } catch (err) {
    if (err?.name === 'TimeoutError') throw new UpstreamError(504, 'Report service timed out.');
    throw new UpstreamError(502, 'Report service is unreachable.');
  }

  // The lists are cached for a few seconds; the next load must show the change.
  if (body) clearReportsCache();
  if (res.ok && data?.report) return data.report;
  // Anything else must not reach the browser as a 401, which would sign the admin out.
  if (PASSED_THROUGH.includes(res.status) && data?.error) throw new UpstreamError(res.status, data.error);
  throw new UpstreamError(502, 'Report service rejected the request.');
}
