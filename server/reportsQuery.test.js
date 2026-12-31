import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFilters,
  buildInsights,
  buildOverview,
  paginate,
  parseQuery,
  presentReport,
  sortReports,
} from './reportsQuery.js';

const NOW = Date.parse('2026-06-10T12:00:00Z');
const ago = (ms) => new Date(NOW - ms).toISOString();
const H = 3600e3;
const D = 24 * H;

const raw = (over = {}) => ({
  id: 'r' + Math.random().toString(36).slice(2, 8),
  reporter: { id: 'u1', name: 'Asha' },
  target_type: 'user',
  target_id: 't1',
  report_type: 'spam',
  description: '',
  screenshot: null,
  snapshot: { username: 'bob', display_name: 'Bob' },
  status: 'pending',
  created_at: ago(H),
  ...over,
});

const fixtures = () => [
  raw({ id: 'a', report_type: 'spam', created_at: ago(1 * H), target_id: 't1' }),
  raw({ id: 'b', report_type: 'harassment', target_type: 'message', target_id: 'm1', reporter: { id: 'u2', name: 'Ravi' }, snapshot: { content: 'hello there' }, created_at: ago(2 * D), status: 'under_review' }),
  raw({ id: 'c', report_type: 'scam', target_type: 'catchup', target_id: 'e1', snapshot: { event_name: 'Free Money Meetup' }, created_at: ago(5 * D), status: 'resolved',
    reporters: [
      { id: 'u1', name: 'Asha', report_type: 'scam', screenshot: 'https://x/y.png', reported_at: ago(5 * D) },
      { id: 'u3', name: 'Mei', report_type: 'scam', reported_at: ago(4 * D) },
    ] }),
  raw({ id: 'd', snapshot: null, created_at: 'not-a-date' }), // malformed on purpose
].map(presentReport);

test('parseQuery applies defaults and accepts comma lists', () => {
  const r = parseQuery({ status: 'pending,under_review', report_type: ['spam', 'scam'], q: '  HeLLo ' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.status, ['pending', 'under_review']);
  assert.deepEqual(r.value.reportType, ['spam', 'scam']);
  assert.equal(r.value.q, 'hello');
  assert.equal(r.value.sort, 'created_at');
  assert.equal(r.value.order, 'desc');
  assert.equal(r.value.page, 1);
  assert.equal(r.value.pageSize, 10);
});

test('parseQuery rejects invalid values', () => {
  for (const q of [
    { status: 'bogus' }, { target_type: 'x' }, { report_type: 'nope' }, { sort: 'password' },
    { order: 'sideways' }, { page: '0' }, { page: 'abc' }, { pageSize: '51' },
    { from: 'zzz' }, { from: '2026-02-01', to: '2026-01-01' },
  ]) {
    assert.equal(parseQuery(q).ok, false, JSON.stringify(q));
  }
});

test('parseQuery makes date-only "to" inclusive of the whole day', () => {
  const r = parseQuery({ to: '2026-06-10' });
  assert.equal(r.value.to, Date.parse('2026-06-10T23:59:59.999Z'));
});

test('presentReport tolerates missing/malformed fields', () => {
  const [, , c, d] = fixtures();
  assert.equal(c.reporterCount, 2);
  assert.equal(c.hasEvidence, true);
  assert.equal(c.targetLabel, 'Free Money Meetup');
  assert.deepEqual(d.snapshot, {});
  assert.equal(d.reporters.length, 1); // falls back to the primary reporter
  assert.equal(presentReport(null).status, 'pending');
});

test('filters combine (AND across fields, OR within a field)', () => {
  const reports = fixtures();
  const f = (q) => applyFilters(reports, parseQuery(q).value).map((r) => r.id).sort();
  assert.deepEqual(f({ status: 'pending' }), ['a', 'd']);
  assert.deepEqual(f({ status: 'pending,under_review' }), ['a', 'b', 'd']);
  assert.deepEqual(f({ status: 'pending,under_review', report_type: 'harassment' }), ['b']);
  assert.deepEqual(f({ target_type: 'catchup', status: 'pending' }), []);
  assert.deepEqual(f({ from: ago(3 * D).slice(0, 10) }), ['a', 'b']);
});

test('search covers ids, reporters, descriptions and snapshot text, case-insensitively', () => {
  const reports = fixtures();
  const f = (q) => applyFilters(reports, parseQuery({ q }).value).map((r) => r.id).sort();
  assert.deepEqual(f('RAVI'), ['b']);
  assert.deepEqual(f('hello there'), []);
  assert.ok(!JSON.stringify(reports).includes('hello there'));
  assert.deepEqual(f('free money'), ['c']);
  assert.deepEqual(f('mei'), ['c']); // secondary reporter
  assert.deepEqual(f('nothing-matches'), []);
});

test('sortReports sorts by field/order with newest-first tiebreak', () => {
  const reports = fixtures().filter((r) => r.id !== 'd');
  assert.deepEqual(sortReports(reports, 'created_at', 'desc').map((r) => r.id), ['a', 'b', 'c']);
  assert.deepEqual(sortReports(reports, 'created_at', 'asc').map((r) => r.id), ['c', 'b', 'a']);
  assert.equal(sortReports(reports, 'reporters', 'desc')[0].id, 'c');
  assert.deepEqual(sortReports(reports, 'status', 'asc').map((r) => r.status), ['pending', 'under_review', 'resolved']);
});

test('paginate clamps page and reports totals', () => {
  const items = Array.from({ length: 23 }, (_, i) => i);
  const p = paginate(items, 3, 10);
  assert.equal(p.items.length, 3);
  assert.equal(p.totalPages, 3);
  assert.equal(paginate(items, 99, 10).page, 3);
  assert.equal(paginate(items, 0, 10).page, 1);
  const empty = paginate([], 1, 10);
  assert.deepEqual([empty.total, empty.totalPages, empty.page], [0, 1, 1]);
});

test('buildOverview aggregates counts and timeline', () => {
  const o = buildOverview(fixtures().filter((r) => r.id !== 'd'), NOW);
  assert.equal(o.kpis.total, 3);
  assert.equal(o.kpis.pending, 1);
  assert.equal(o.kpis.last24h, 1);
  assert.equal(o.kpis.uniqueReporters, 3);
  assert.equal(o.kpis.repeatTargets, 1);
  assert.equal(o.byStatus.find((x) => x.key === 'under_review').count, 1);
  assert.equal(o.byReason.find((x) => x.key === 'scam').count, 1);
  assert.equal(o.timeline.length, 30);
  assert.equal(o.timeline.reduce((s, d) => s + d.count, 0), 3);
  assert.equal(o.topTargets[0].targetId, 'e1');
});

test('buildOverview of nothing is well-formed', () => {
  const o = buildOverview([], NOW);
  assert.equal(o.kpis.total, 0);
  assert.equal(o.timeline.length, 30);
  assert.deepEqual(o.insights, []);
});

test('insights: spike, repeat targets, stale reports', () => {
  const spike = Array.from({ length: 4 }, (_, i) => presentReport(raw({ id: 's' + i, created_at: ago(i * H + H) })));
  assert.ok(buildInsights(spike, NOW).some((i) => i.id === 'spike'));

  const repeat = presentReport(raw({
    target_type: 'catchup', target_id: 'e9',
    reporters: [1, 2, 3, 4, 5].map((n) => ({ id: 'u' + n, name: 'N' + n, report_type: 'spam', reported_at: ago(H) })),
  }));
  const repeatInsight = buildInsights([repeat], NOW).find((i) => i.id === 'repeat-targets');
  assert.equal(repeatInsight.severity, 'critical');

  const stale = presentReport(raw({ created_at: ago(8 * D) }));
  const staleInsight = buildInsights([stale], NOW).find((i) => i.id === 'stale-open');
  assert.equal(staleInsight.severity, 'critical');

  const sorted = buildInsights([repeat, stale], NOW).map((i) => i.severity);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => ['critical', 'warning', 'info'].indexOf(a) - ['critical', 'warning', 'info'].indexOf(b)));
});
