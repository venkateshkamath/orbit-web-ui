import { AlertOctagon, CalendarDays, Flag, MessageSquare, ShieldAlert, Sparkles, User, UserX, Ban } from 'lucide-react';

// Single source of truth for labels / colours used across the Reports dashboard.
// Keys mirror the enums in orbit-report-core-api (src/models/report.js).

export const STATUS_META = {
  pending: { label: 'Pending', color: '#FFB347', hint: 'Not looked at yet.' },
  under_review: { label: 'Under review', color: '#C4B5FD', hint: 'An admin is looking into it.' },
  resolved: { label: 'Resolved', color: '#9CA3B0', hint: 'Looked into. No action was needed.' },
  action_taken: { label: 'Action taken', color: '#5EEAD4', hint: 'Looked into, and something was done about it.' },
};

export const REASON_META = {
  spam: { label: 'Spam', color: '#FFB347', icon: Ban },
  harassment: { label: 'Harassment', color: '#FF6B6B', icon: UserX },
  inappropriate: { label: 'Inappropriate', color: '#C4B5FD', icon: AlertOctagon },
  scam: { label: 'Scam', color: '#818CF8', icon: ShieldAlert },
  other: { label: 'Other', color: '#9CA3B0', icon: Flag },
};

// "catchup" is Orbit's name for an event.
export const TARGET_META = {
  user: { label: 'User', color: '#5EEAD4', icon: User },
  catchup: { label: 'Catchup', color: '#FFB347', icon: CalendarDays },
  message: { label: 'Message', color: '#C4B5FD', icon: MessageSquare },
};

export const SEVERITY_META = {
  critical: { label: 'Critical', color: '#FF6B6B', icon: AlertOctagon },
  warning: { label: 'Warning', color: '#FFB347', icon: ShieldAlert },
  info: { label: 'Insight', color: '#5EEAD4', icon: Sparkles },
};

export const STATUS_OPTIONS = Object.keys(STATUS_META);
export const REASON_OPTIONS = Object.keys(REASON_META);
export const TARGET_OPTIONS = Object.keys(TARGET_META);

export const metaOf = (map, key) => map[key] || { label: key || 'Unknown', color: '#9CA3B0' };

export const PAGE_SIZES = [10, 20, 50];

// ── Formatting helpers ──────────────────────────────────────

export function formatDateTime(value) {
  const t = Date.parse(value);
  if (Number.isNaN(t)) return '—';
  return new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function timeAgo(value, now = Date.now()) {
  const t = Date.parse(value);
  if (Number.isNaN(t)) return '—';
  const sec = Math.max(0, Math.floor((now - t) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return day < 30 ? `${day}d ago` : formatDateTime(value);
}

/** Only allow https image/links from user-generated data. */
export function safeHttpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** CSV cell with quote escaping and spreadsheet-formula neutralisation. */
export function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
