import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bannedUsers, eventDelete, eventRestore, eventStatus, messageDelete, messageRestore, messageStatus, userBan, userUnban,
} from './orbitClient.js';

const ID = 'a'.repeat(24);
const originalFetch = global.fetch;

test.beforeEach(() => {
  process.env.ORBIT_API_URL = 'http://orbit.test/';
  process.env.ADMIN_API_KEY = 'k'.repeat(40);
});
test.afterEach(() => {
  global.fetch = originalFetch;
});

const reply = (status, body) => async () => new Response(JSON.stringify(body), { status });

const capture = () => {
  const calls = [];
  global.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response('{"ban":null}', { status: 200 });
  };
  return calls;
};

test('sends the admin key and the request to the matching endpoint', async () => {
  const calls = capture();
  await userBan(ID, { type: 'permanent', reason: 'scamming' });
  await userUnban(ID, { reason: 'appeal' });
  await bannedUsers(2);
  await messageStatus(ID);
  await messageDelete(ID, { reason: 'abuse' });
  await messageRestore(ID, { reason: 'mistake' });
  await eventStatus(ID);
  await eventDelete(ID, { reason: 'unlicensed' });
  await eventRestore(ID, { reason: 'checked' });

  const base = 'http://orbit.test/api/internal/admin';
  assert.deepEqual(calls.map((c) => [c.init.method, c.url]), [
    ['POST', `${base}/users/${ID}/ban`],
    ['POST', `${base}/users/${ID}/unban`],
    ['GET', `${base}/bans?page=2`],
    ['GET', `${base}/messages/${ID}`],
    ['POST', `${base}/messages/${ID}/delete`],
    ['POST', `${base}/messages/${ID}/restore`],
    ['GET', `${base}/events/${ID}`],
    ['POST', `${base}/events/${ID}/delete`],
    ['POST', `${base}/events/${ID}/restore`],
  ]);
  assert.equal(calls[0].init.headers['x-admin-api-key'], 'k'.repeat(40));
  assert.deepEqual(JSON.parse(calls[0].init.body), { type: 'permanent', reason: 'scamming' });
});

test('refuses ids that could change the upstream path, without calling it', async () => {
  global.fetch = async () => assert.fail('should not be called');
  await assert.rejects(userBan('../../bans'), { status: 404 });
  await assert.rejects(userUnban('../../bans', {}), { status: 404 });
  await assert.rejects(messageDelete('../users', {}), { status: 404 });
  await assert.rejects(messageStatus('1/../2'), { status: 404 });
  await assert.rejects(messageRestore('../users', {}), { status: 404 });
  await assert.rejects(eventDelete('../users', {}), { status: 404 });
  await assert.rejects(eventStatus('1/../2'), { status: 404 });
});

test('requires both settings, with no default URL', async () => {
  global.fetch = async () => assert.fail('should not be called');
  delete process.env.ORBIT_API_URL;
  await assert.rejects(userBan(ID), { status: 500 });
});

test('passes messages meant for the admin through and hides everything else', async () => {
  for (const status of [400, 404, 409]) {
    global.fetch = reply(status, { detail: 'This account is not banned.' });
    await assert.rejects(userUnban(ID, {}), { status, message: 'This account is not banned.' });
  }
  for (const status of [401, 403, 500, 503]) {
    global.fetch = reply(status, { detail: 'internal' });
    await assert.rejects(userBan(ID), { status: 502, message: 'Orbit API rejected the request.' });
  }
});
