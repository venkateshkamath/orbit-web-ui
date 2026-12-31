import test from 'node:test';
import assert from 'node:assert/strict';
import { changeReportStatus, fetchUpstreamReports } from './reportsClient.js';

const ID = 'a'.repeat(64);
const originalFetch = global.fetch;

test.beforeEach(() => {
  process.env.REPORT_API_URL = 'http://reports.test/';
  process.env.REPORT_READ_KEY = 'r'.repeat(40);
  process.env.REPORT_STATUS_KEY = 'k'.repeat(40);
});
test.afterEach(() => {
  global.fetch = originalFetch;
});

const reply = (status, body) => async () => new Response(JSON.stringify(body), { status });

test('invalid report responses fail instead of looking like an empty dashboard', async () => {
  global.fetch = reply(200, { error: 'private upstream detail' });
  await assert.rejects(fetchUpstreamReports(), { status: 502, message: 'Invalid response from the report service.' });
});

test('caps oversized responses at the latest 50 reports', async () => {
  global.fetch = reply(200, { results: Array.from({ length: 51 }, (_, id) => ({ id })) });
  const { results, capped } = await fetchUpstreamReports();
  assert.equal(capped, true);
  assert.equal(results.length, 50);
  assert.equal(results.at(-1).id, 49);
});

test('sends the service key and the change to the report', async () => {
  const calls = [];
  global.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response('{"report":{"id":"x","status":"resolved"}}', { status: 200 });
  };
  const report = await changeReportStatus(ID, { status: 'resolved', note: 'ok', admin: 'ops' });

  assert.equal(report.status, 'resolved');
  assert.equal(calls[0].url, `http://reports.test/reports/${ID}/status`);
  assert.equal(calls[0].init.method, 'PATCH');
  assert.equal(calls[0].init.headers['x-api-key'], 'k'.repeat(40));
  assert.deepEqual(JSON.parse(calls[0].init.body), { status: 'resolved', note: 'ok', admin: 'ops' });
});

test('an id that is not a report id never reaches the service', async () => {
  let called = false;
  global.fetch = async () => {
    called = true;
    return new Response('{}');
  };
  await assert.rejects(changeReportStatus('../health', { status: 'resolved' }), { status: 404 });
  assert.equal(called, false);
});

test('passes on the service message for 400, 404 and 409 and hides everything else', async () => {
  for (const status of [400, 404, 409]) {
    global.fetch = reply(status, { error: 'Readable reason.' });
    await assert.rejects(changeReportStatus(ID, {}), { status, message: 'Readable reason.' });
  }
  // A rejected service key must not look like an expired admin session.
  global.fetch = reply(401, { error: 'Unauthorized.' });
  await assert.rejects(changeReportStatus(ID, {}), { status: 502, message: 'Report service rejected the request.' });
});

test('the next report list is loaded again after a change', async () => {
  let loads = 0;
  global.fetch = async (url, init) => {
    if (init?.method === 'PATCH') return new Response('{"report":{"id":"x"}}', { status: 200 });
    loads += 1;
    return new Response('{"results":[]}', { status: 200 });
  };
  const session = { sessionId: 'fixture' };
  await fetchUpstreamReports({ status: 'x1' }, session);
  await fetchUpstreamReports({ status: 'x1' }, session);
  assert.equal(loads, 1); // cached
  await changeReportStatus(ID, { status: 'resolved', admin: 'ops' });
  await fetchUpstreamReports({ status: 'x1' }, session);
  assert.equal(loads, 2);
});

test('an older in-flight result cannot replace a forced refresh', async () => {
  let finish;
  global.fetch = () => new Promise(resolve => { finish = resolve; });
  const session = { sessionId: 'refresh' };
  const old = fetchUpstreamReports({}, session);
  global.fetch = reply(200, { results: [{ id: 'fresh' }] });
  await fetchUpstreamReports({}, { ...session, force: true });
  finish(Response.json({ results: [{ id: 'old' }] }));
  await old;
  assert.equal((await fetchUpstreamReports({}, session)).results[0].id, 'fresh');
});
