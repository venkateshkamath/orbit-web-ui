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
  return Boolean(process.env.REPORT_API_URL && process.env.REPORT_API_KEY);
}

export function clearReportsCache() {
  cache.clear();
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
      headers: { 'x-api-key': process.env.REPORT_API_KEY, accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      // Never forward upstream bodies/status details to the browser.
      throw new UpstreamError(502, 'Report service rejected the request.');
    }
    const body = await res.json();
    const results = Array.isArray(body?.results) ? body.results : [];
    return { results, capped: results.length >= UPSTREAM_LIMIT, fetchedAt: Date.now() };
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
 * { status, target_type }. Results are cached for 10s and concurrent identical
 * requests share one upstream call.
 */
export async function fetchUpstreamReports(query = {}, { force = false } = {}) {
  if (!isReportServiceConfigured()) {
    throw new UpstreamError(500, 'Report service is not configured on the server.');
  }
  const key = JSON.stringify([query.status || '', query.target_type || '']);
  const now = Date.now();

  const hit = cache.get(key);
  if (!force && hit && now - hit.at < CACHE_TTL_MS) return hit.value;

  if (inflight.has(key)) return inflight.get(key);

  const promise = request(query)
    .then((value) => {
      cache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

const REPORT_ID = /^[a-f0-9]{64}$/;
// Statuses whose message is written by the report service for the admin to read.
const PASSED_THROUGH = [400, 404, 409];

/** Move a report to another status. Returns the updated report as the service sent it. */
export async function changeReportStatus(id, body) {
  if (!isReportServiceConfigured()) {
    throw new UpstreamError(500, 'Report service is not configured on the server.');
  }
  // The id becomes part of the upstream path, so nothing else is allowed through.
  if (!REPORT_ID.test(id)) throw new UpstreamError(404, 'Report not found.');

  const base = process.env.REPORT_API_URL.replace(/\/+$/, '');
  let res;
  let data;
  try {
    res = await fetch(`${base}/reports/${id}/status`, {
      method: 'PATCH',
      headers: {
        'x-api-key': process.env.REPORT_API_KEY,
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
  clearReportsCache();
  if (res.ok && data?.report) return data.report;
  // Anything else must not reach the browser as a 401, which would sign the admin out.
  if (PASSED_THROUGH.includes(res.status) && data?.error) throw new UpstreamError(res.status, data.error);
  throw new UpstreamError(502, 'Report service rejected the request.');
}
