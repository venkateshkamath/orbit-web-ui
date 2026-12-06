import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTimeline } from './activity.js';

const status = [
  { from: 'pending', to: 'under_review', at: '2026-12-05T10:00:00Z', admin: 'ana', note: 'Looking' },
  { from: 'under_review', to: 'action_taken', at: '2026-12-05T12:00:00Z', admin: 'ana' },
];
const account = [
  { id: 7, action: 'temporary_ban', created_at: '2026-12-05T11:00:00Z', admin: 'ana', reason: 'Spam', expires_at: '2026-12-12T11:00:00Z' },
  { id: 3, action: 'ban_expired', created_at: '2026-11-01T00:00:00Z', admin: 'system', reason: 'Ban expired' },
];

test('merges both histories, newest first', () => {
  const items = buildTimeline(status, account);
  assert.deepEqual(items.map((i) => i.id), ['status-1', 'account-7', 'status-0', 'account-3']);
});

test('marks where each entry belongs', () => {
  const items = buildTimeline(status, account);
  assert.deepEqual(items.map((i) => i.scope), ['report', 'account', 'report', 'account']);
});

test('keeps the fields the UI needs', () => {
  const [, ban] = buildTimeline(status, account);
  assert.equal(ban.action, 'temporary_ban');
  assert.equal(ban.note, 'Spam');
  assert.equal(ban.admin, 'ana');
  assert.equal(ban.expiresAt, '2026-12-12T11:00:00Z');
  const [change] = buildTimeline(status, []);
  assert.equal(change.from, 'under_review');
  assert.equal(change.to, 'action_taken');
  assert.equal(change.note, '');
});

test('copes with missing histories and bad dates', () => {
  assert.deepEqual(buildTimeline(), []);
  const items = buildTimeline([{ from: 'pending', to: 'resolved', at: 'not a date', admin: 'x' }], account);
  assert.equal(items.length, 3);
  assert.equal(items.at(-1).id, 'status-0'); // an unreadable date sorts as oldest
});

test('does not mutate its inputs', () => {
  const copy = JSON.stringify([status, account]);
  buildTimeline(status, account);
  assert.equal(JSON.stringify([status, account]), copy);
});
