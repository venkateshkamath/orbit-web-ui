import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import adminRoutes from './adminRoutes.js';
import { clearReportsCache } from './reportsClient.js';

const reportId = 'a'.repeat(64);
const targetId = 'b'.repeat(24);
const report = {
  id: reportId, revision: 1, target_label: 'Synthetic target', status: 'pending', target_type: 'message', target_id: targetId,
  report_type: 'spam', snapshot: { content: 'Synthetic message' },
  reporters: [{ id: 'r1', name: 'Test reporter', screenshot: 'https://example.test/evidence.png' }],
  created_at: '2026-11-01T10:00:00Z',
};
const credentials = { username: 'tester', password: 'test-only' };
const readOnly = { reportStatusUpdates: false, moderation: false };
const statusPath = `/reports/${reportId}/status`;
const moderationRoutes = [
  ['GET', '/bans'],
  ['GET', `/users/${targetId}/ban`],
  ['POST', `/users/${targetId}/ban`],
  ['POST', `/users/${targetId}/unban`],
  ...['messages', 'events'].flatMap((kind) => [
    ['GET', `/${kind}/${targetId}`],
    ['POST', `/${kind}/${targetId}/delete`],
    ['POST', `/${kind}/${targetId}/restore`],
  ]),
];

const http = globalThis.fetch;
let server, base, calls;
test.before(async () => {
  const app = express();
  app.use('/api/admin', express.json(), adminRoutes);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/admin`;
});
test.after(() => server.close());

test.beforeEach((t) => {
  Object.assign(process.env, {
    ADMIN_USER: credentials.username, ADMIN_PASS: credentials.password,
    ADMIN_SESSION_SECRET: 's'.repeat(40), REPORT_READ_KEY: 'k'.repeat(40),
    REPORT_API_URL: 'https://reports.test', ORBIT_API_URL: 'https://orbit.test',
    ADMIN_API_KEY: 'm'.repeat(40), REPORT_STATUS_KEY: 'e'.repeat(40),
  });
  delete process.env.REPORT_STATUS_UPDATES_ENABLED;
  delete process.env.ADMIN_MODERATION_ENABLED;
  clearReportsCache();
  calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url: String(url), ...init });
    if (String(url).includes('/evidence/')) return Response.json({ jpeg: '/9j/2Q==' });
    if (init.method === 'PATCH') return Response.json({ report: { ...report, status: 'resolved' } });
    if (String(url).startsWith('https://orbit.test/')) return Response.json({ users: [] });
    if (String(url).endsWith(reportId)) return Response.json({ report });
    return Response.json({ results: [report], unresolvedCount: 65 });
  });
});

async function request(path, expectedStatus, token, body) {
  const response = await http(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, expectedStatus, path);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const text = await response.text();
  for (const name of ['REPORT_READ_KEY', 'ADMIN_API_KEY', 'ADMIN_SESSION_SECRET']) {
    assert.ok(!text.includes(process.env[name]), name);
  }
  return JSON.parse(text);
}

const login = () => request('/login', 200, null, credentials);

test('distinct logins cannot share cached reports or retain access after an admin change', async () => {
  const a = await login();
  const b = await login();
  assert.notEqual(a.token, b.token);
  await request('/reports', 200, a.token);
  await request('/reports', 200, b.token);
  assert.equal(calls.length, 2);
  process.env.ADMIN_USER = 'another-admin';
  await request('/session', 401, a.token);
  await request('/reports', 401, b.token);
  assert.equal(calls.length, 2);
});

test('login and session default to read-only, and authenticated reads share the reports cache', async () => {
  await request('/login', 401, null, { ...credentials, password: 'wrong' });
  for (const path of ['/session', '/reports', '/reports/overview', `/reports/${reportId}`]) {
    await request(path, 401);
  }
  assert.equal(calls.length, 0);
  const { token, capabilities } = await login();
  assert.deepEqual(capabilities, readOnly);
  assert.deepEqual((await request('/session', 200, token)).capabilities, readOnly);
  const list = await request('/reports?q=reporter&report_type=spam', 200, token);
  assert.equal(list.upstreamLimit, 50);
  assert.equal(list.items[0].targetLabel, targetId);
  assert.ok(!JSON.stringify(list).includes(report.target_label));
  const hidden = await request('/reports?q=synthetic', 200, token);
  assert.equal(hidden.items.length, 0);
  assert.equal(list.items[0].reporters[0].screenshot, undefined);
  const overview = await request('/reports/overview', 200, token);
  assert.equal(overview.kpis.pending, 1);
  const detail = await request(`/reports/${reportId}`, 200, token);
  assert.equal(list.items[0].snapshot, undefined);
  assert.equal(list.unresolvedCount, 65);
  assert.equal(detail.report.revision, 1);
  assert.equal(detail.report.snapshot.content, undefined);
  assert.ok(!JSON.stringify(detail).includes('Synthetic message'));
  await request('/reports/missing', 404, token);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://reports.test/reports');
  assert.equal(calls[0].method ?? 'GET', 'GET');
  assert.equal(calls[0].headers['x-api-key'], process.env.REPORT_READ_KEY);
  await request('/reports?status=pending&target_type=message', 200, token);
  assert.equal(calls[2].url, 'https://reports.test/reports?status=pending&target_type=message');
});

test('all disabled actions and moderation lookups require auth and stop before upstream', async () => {
  const { token } = await login();
  for (const [method, path] of [['POST', statusPath], ...moderationRoutes]) {
    const body = method === 'POST' ? { status: 'resolved', moderation: true } : undefined;
    await request(path, 401, null, body);
    await request(path, 403, token, body);
  }
  assert.equal(calls.length, 0);
});

test('only explicit true enables each capability independently, even for an existing session', async () => {
  process.env.ADMIN_MODERATION_ENABLED = '1';
  process.env.REPORT_STATUS_UPDATES_ENABLED = 'false';
  assert.deepEqual((await login()).capabilities, readOnly);
  process.env.REPORT_STATUS_UPDATES_ENABLED = 'true';
  const { token, capabilities } = await login();
  assert.deepEqual(capabilities, { ...readOnly, reportStatusUpdates: true });
  await request('/bans', 403, token);
  await request(statusPath, 400, token, { status: 'resolved' });
  await request(statusPath, 200, token, { status: 'resolved', expectedRevision: 1, admin: 'spoofed' });
  assert.deepEqual(JSON.parse(calls[0].body), { status: 'resolved', expectedRevision: 1, admin: 'tester' });
  assert.equal(calls[0].headers['x-api-key'], process.env.REPORT_STATUS_KEY);
  assert.equal(calls[0].method, 'PATCH');
  process.env.REPORT_STATUS_UPDATES_ENABLED = 'false';
  process.env.ADMIN_MODERATION_ENABLED = 'true';
  const session = await request('/session', 200, token);
  assert.deepEqual(session.capabilities, { ...readOnly, moderation: true });
  await request(statusPath, 403, token, { status: 'resolved' });
  await request('/bans', 200, token);
  assert.equal(calls[1].headers['x-admin-api-key'], process.env.ADMIN_API_KEY);
  assert.equal(calls.length, 2);
});

test('evidence is fetched afresh with the read credential and a signed session', async () => {
  const path = '/reports/' + reportId + '/evidence/' + 'b'.repeat(64);
  await request(path, 401);
  const { token } = await login();
  await request(path, 200, token);
  await request(path, 200, token);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers['x-api-key'], process.env.REPORT_READ_KEY);
  assert.equal(calls[0].cache, 'no-store');
  await request('/reports?outstanding=true', 200, token);
  assert.equal(calls[2].url, 'https://reports.test/reports?outstanding=true');
});
