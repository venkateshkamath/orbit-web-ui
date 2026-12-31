// Pure helpers: validate query params, normalise, filter, sort, paginate and aggregate reports.
// The report service snapshot is an unvalidated Mixed field, so everything here reads defensively.

import { messageMetadata } from './messageMetadata.js';

export const STATUSES = ['pending', 'under_review', 'resolved', 'action_taken'];
export const TARGET_TYPES = ['user', 'catchup', 'message'];
export const REPORT_TYPES = ['spam', 'harassment', 'inappropriate', 'scam', 'other'];
export const SORT_FIELDS = ['created_at', 'status', 'report_type', 'target_type', 'reporters'];
export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 10;
const MAX_QUERY_LENGTH = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

// ─── Query parsing ───────────────────────────────────────────

const asList = (value) => {
  if (value === undefined || value === null || value === '') return [];
  const raw = Array.isArray(value) ? value : [value];
  return raw
    .flatMap((v) => String(v).split(','))
    .map((v) => v.trim())
    .filter(Boolean);
};

const parseEnumList = (name, value, allowed, errors) => {
  const list = [...new Set(asList(value))];
  const bad = list.filter((v) => !allowed.includes(v));
  if (bad.length) errors.push(`Invalid ${name}.`);
  return list.filter((v) => allowed.includes(v));
};

const parseDate = (name, value, endOfDay, errors) => {
  if (value === undefined || value === null || value === '') return null;
  const str = String(value);
  const ts = Date.parse(str);
  if (Number.isNaN(ts)) {
    errors.push(`Invalid ${name} date.`);
    return null;
  }
  // Date-only values (YYYY-MM-DD) cover the whole day in UTC.
  return endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(str) ? ts + DAY_MS - 1 : ts;
};

const parseInteger = (name, value, fallback, min, max, errors) => {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    errors.push(`Invalid ${name}.`);
    return fallback;
  }
  return n;
};

/** Returns { ok: true, value } or { ok: false, errors }. */
export function parseQuery(query = {}) {
  const errors = [];

  const status = parseEnumList('status', query.status, STATUSES, errors);
  const targetType = parseEnumList('target_type', query.target_type, TARGET_TYPES, errors);
  const reportType = parseEnumList('report_type', query.report_type, REPORT_TYPES, errors);

  const from = parseDate('from', query.from, false, errors);
  const to = parseDate('to', query.to, true, errors);
  if (from !== null && to !== null && from > to) errors.push('from must not be after to.');

  const qRaw = Array.isArray(query.q) ? query.q[0] : query.q;
  const q = typeof qRaw === 'string' ? qRaw.trim().slice(0, MAX_QUERY_LENGTH).toLowerCase() : '';

  const sort = query.sort === undefined || query.sort === '' ? 'created_at' : String(query.sort);
  if (!SORT_FIELDS.includes(sort)) errors.push('Invalid sort.');
  const order = query.order === undefined || query.order === '' ? 'desc' : String(query.order);
  if (!['asc', 'desc'].includes(order)) errors.push('Invalid order.');

  const page = parseInteger('page', query.page, 1, 1, 100000, errors);
  const pageSize = parseInteger('pageSize', query.pageSize, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE, errors);

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: { status, targetType, reportType, from, to, q, sort, order, page, pageSize },
  };
}

// ─── Normalisation ───────────────────────────────────────────

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const time = (v) => {
  const t = Date.parse(v);
  return Number.isNaN(t) ? 0 : t;
};
const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function labelFor(targetType, targetId, snapshot) {
  const s = obj(snapshot);
  if (targetType === 'user') return str(s.display_name) || (s.username ? `@${s.username}` : '') || targetId;
  if (targetType === 'catchup') return str(s.event_name) || targetId;
  if (targetType === 'message') return targetId;
  return targetId;
}

/** Normalises one upstream report into the shape the dashboard consumes. */
export function presentReport(raw) {
  const r = obj(raw);
  const primary = obj(r.reporter);
  const list = Array.isArray(r.reporters) && r.reporters.length
    ? r.reporters
    : [{ ...primary, report_type: r.report_type, description: r.description, screenshot: r.screenshot, reported_at: r.created_at }];

  const reporters = list.map((x) => {
    const e = obj(x);
    return {
      id: str(e.id),
      name: str(e.name),
      reportType: str(e.report_type) || str(r.report_type),
      description: str(e.description),
      screenshot: e.screenshot ? str(e.screenshot) : null,
      reportedAt: str(e.reported_at) || str(r.created_at),
    };
  });

  const targetType = str(r.target_type);
  const targetId = str(r.target_id);
  const snapshot = targetType === 'message' ? messageMetadata(r.snapshot) : obj(r.snapshot);

  return {
    id: str(r.id),
    revision: r.revision,
    status: str(r.status) || 'pending',
    statusHistory: (Array.isArray(r.status_history) ? r.status_history : []).map((x) => {
      const e = obj(x);
      return { from: str(e.from), to: str(e.to), admin: str(e.admin), note: str(e.note), at: str(e.at) };
    }),
    targetType,
    targetId,
    targetLabel: targetType === 'message' ? targetId : str(r.target_label) || labelFor(targetType, targetId, snapshot),
    reportType: str(r.report_type),
    description: str(r.description),
    screenshot: r.screenshot ? str(r.screenshot) : null,
    createdAt: str(r.created_at),
    reporters,
    reporterCount: Number.isSafeInteger(r.reporter_count) ? r.reporter_count : new Set(reporters.map((x) => x.id || x.name)).size,
    hasEvidence: r.has_evidence === true || reporters.some((x) => x.screenshot),
    snapshot,
  };
}

// ─── Filter / sort / paginate ────────────────────────────────

const collectSnapshotText = (snapshot) => {
  const s = obj(snapshot);
  const details = obj(s.event_details);
  const sender = obj(s.sender);
  const host = obj(s.host);
  return [
    s.username, s.display_name, s.bio, s.city, s.event_name,
    details.description, details.location_name, details.city,
    sender.username, sender.display_name, host.username,
  ];
};

const matchesSearch = (report, q) => {
  if (!q) return true;
  const haystack = [
    report.id, report.targetId, report.targetLabel, report.description,
    ...report.reporters.flatMap((x) => [x.id, x.name, x.description]),
    ...collectSnapshotText(report.snapshot),
  ];
  return haystack.some((v) => v && str(v).toLowerCase().includes(q));
};

export function applyFilters(reports, f) {
  return reports.filter((r) => {
    if (f.status.length && !f.status.includes(r.status)) return false;
    if (f.targetType.length && !f.targetType.includes(r.targetType)) return false;
    if (f.reportType.length && !f.reportType.includes(r.reportType)) return false;
    const ts = time(r.createdAt);
    if (f.from !== null && ts < f.from) return false;
    if (f.to !== null && ts > f.to) return false;
    return matchesSearch(r, f.q);
  });
}

const SORT_KEYS = {
  created_at: (r) => time(r.createdAt),
  status: (r) => STATUSES.indexOf(r.status),
  report_type: (r) => r.reportType,
  target_type: (r) => r.targetType,
  reporters: (r) => r.reporterCount,
};

export function sortReports(reports, sort = 'created_at', order = 'desc') {
  const key = SORT_KEYS[sort] || SORT_KEYS.created_at;
  const dir = order === 'asc' ? 1 : -1;
  return [...reports].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka < kb) return -1 * dir;
    if (ka > kb) return 1 * dir;
    return time(b.createdAt) - time(a.createdAt); // stable, newest first on ties
  });
}

export function paginate(items, page, pageSize) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page: current, pageSize, total, totalPages };
}

// ─── Aggregation ─────────────────────────────────────────────

const countBy = (reports, pick, keys) => {
  const counts = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const r of reports) {
    const k = pick(r);
    counts[k] = (counts[k] || 0) + 1;
  }
  return Object.entries(counts).map(([key, count]) => ({ key, count }));
};

const dayKey = (ts) => new Date(ts).toISOString().slice(0, 10);

function buildTimeline(reports, now, days = 30) {
  const today = Date.parse(dayKey(now));
  const buckets = new Map();
  for (let i = days - 1; i >= 0; i--) buckets.set(dayKey(today - i * DAY_MS), 0);
  for (const r of reports) {
    const k = dayKey(time(r.createdAt));
    if (buckets.has(k)) buckets.set(k, buckets.get(k) + 1);
  }
  return [...buckets].map(([date, count]) => ({ date, count }));
}

function groupTargets(reports) {
  const groups = new Map();
  for (const r of reports) {
    const key = `${r.targetType}:${r.targetId}`;
    if (!groups.has(key)) {
      groups.set(key, { key, targetType: r.targetType, targetId: r.targetId, label: r.targetLabel, reporterIds: new Set(), reports: 0 });
    }
    const g = groups.get(key);
    g.reports += 1;
    for (const p of r.reporters) g.reporterIds.add(p.id || p.name);
  }
  return [...groups.values()]
    .map(({ reporterIds, ...g }) => ({ ...g, reporters: reporterIds.size }))
    .sort((a, b) => b.reporters - a.reporters || b.reports - a.reports);
}

function groupReporters(reports) {
  const groups = new Map();
  for (const r of reports) {
    for (const p of r.reporters) {
      const id = p.id || p.name;
      if (!id) continue;
      if (!groups.has(id)) groups.set(id, { id, name: p.name || id, count: 0 });
      groups.get(id).count += 1;
    }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 };

/** Rule-based, actionable insights over the (filtered) reports. */
export function buildInsights(reports, now = Date.now()) {
  const insights = [];
  const total = reports.length;
  if (!total) return insights;

  const last24h = reports.filter((r) => now - time(r.createdAt) <= DAY_MS).length;
  const prior7 = reports.filter((r) => {
    const age = now - time(r.createdAt);
    return age > DAY_MS && age <= 8 * DAY_MS;
  }).length;
  const priorAvg = prior7 / 7;
  if (last24h >= 3 && last24h >= 2 * priorAvg) {
    insights.push({
      id: 'spike',
      severity: last24h >= 3 * Math.max(priorAvg, 1) ? 'critical' : 'warning',
      title: 'Report volume is spiking',
      detail: `${last24h} reports in the last 24h vs ~${priorAvg.toFixed(1)}/day over the previous week. Check for a coordinated campaign or a new abuse pattern.`,
    });
  }

  const byReason = countBy(reports, (r) => r.reportType, REPORT_TYPES).sort((a, b) => b.count - a.count);
  const top = byReason[0];
  if (total >= 5 && top && top.count / total >= 0.5) {
    insights.push({
      id: 'dominant-reason',
      severity: 'info',
      title: `“${top.key}” dominates reports`,
      detail: `${Math.round((top.count / total) * 100)}% of reports (${top.count}/${total}) are ${top.key}. Consider a targeted policy or filter for this category.`,
    });
  }

  const targets = groupTargets(reports);
  const repeat = targets.filter((t) => t.reporters >= 2);
  if (repeat.length) {
    const worst = repeat[0];
    insights.push({
      id: 'repeat-targets',
      severity: worst.reporters >= 5 ? 'critical' : 'warning',
      title: `${repeat.length} target${repeat.length > 1 ? 's' : ''} reported by multiple people`,
      detail: `${worst.targetType} “${truncate(worst.label, 40)}” was reported by ${worst.reporters} different users. Check for coordinated reporting and review the evidence before acting.`,
    });
  }

  const heavy = groupReporters(reports).filter((p) => p.count >= 5);
  if (heavy.length) {
    insights.push({
      id: 'heavy-reporters',
      severity: 'info',
      title: 'Unusually active reporters',
      detail: `${heavy[0].name} filed ${heavy[0].count} reports. Verify these are genuine and not reporting abuse.`,
    });
  }

  const waiting = reports.filter((r) => r.status === 'pending');
  if (waiting.length) {
    const oldest = Math.min(...waiting.map((r) => time(r.createdAt)));
    const ageDays = Math.floor((now - oldest) / DAY_MS);
    if (ageDays >= 3) {
      insights.push({
        id: 'stale-open',
        severity: ageDays >= 7 ? 'critical' : 'warning',
        title: 'Pending reports are going stale',
        detail: `The oldest pending report is ${ageDays} days old (${waiting.length} pending in total).`,
      });
    }
    const withEvidence = waiting.filter((r) => r.hasEvidence).length;
    if (withEvidence) {
      insights.push({
        id: 'evidence',
        severity: 'info',
        title: 'Pending reports with screenshot evidence',
        detail: `${withEvidence} pending report${withEvidence > 1 ? 's include' : ' includes'} screenshots, so they can be reviewed quickly.`,
      });
    }
  }

  return insights.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function buildOverview(reports, now = Date.now()) {
  const total = reports.length;
  const timeline = buildTimeline(reports, now);
  const inWindow = timeline.reduce((sum, d) => sum + d.count, 0);
  const targets = groupTargets(reports);

  return {
    kpis: {
      total,
      pending: reports.filter((r) => r.status === 'pending').length,
      last24h: reports.filter((r) => now - time(r.createdAt) <= DAY_MS).length,
      uniqueReporters: new Set(reports.flatMap((r) => r.reporters.map((p) => p.id || p.name))).size,
      repeatTargets: targets.filter((t) => t.reporters >= 2).length,
      avgPerDay: Math.round((inWindow / 30) * 10) / 10,
    },
    byStatus: countBy(reports, (r) => r.status, STATUSES),
    byReason: countBy(reports, (r) => r.reportType, REPORT_TYPES),
    byTargetType: countBy(reports, (r) => r.targetType, TARGET_TYPES),
    timeline,
    topTargets: targets.slice(0, 5),
    topReporters: groupReporters(reports).slice(0, 5),
    insights: buildInsights(reports, now),
  };
}
