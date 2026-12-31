import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import cron from 'node-cron';
import { signToken } from './adminAuth.js';

test('manual export requires a current admin and an explicit destination', async t => {
  const previous = { ...process.env };
  t.after(() => { process.env = previous; });
  Object.assign(process.env, {
    VERCEL: '1', SUPABASE_URL: 'https://example.invalid', SUPABASE_KEY: 'fixture',
    ADMIN_USER: 'tester', ADMIN_SESSION_SECRET: 's'.repeat(40), EXPORT_EMAIL: '',
  });
  t.mock.method(cron, 'schedule', () => {});
  const http = globalThis.fetch;
  const outside = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected external call'); });
  const { default: app } = await import('../server.js');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/admin/email-export';
  for (const [sub, expected] of [[null, 401], ['old-admin', 401], ['tester', 503]]) {
    const headers = sub ? { authorization: 'Bearer ' + signToken({ sub }).token } : {};
    const res = await http(url, { method: 'POST', headers });
    assert.equal(res.status, expected);
    await res.body.cancel();
  }
  assert.equal(outside.mock.callCount(), 0);
});
