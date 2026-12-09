// Pure helpers for the Activity tab. No imports, so they can be tested with `node --test`.

const time = (value) => {
  const t = Date.parse(value);
  return Number.isNaN(t) ? 0 : t;
};

/**
 * One list, newest first, of what has happened to a report (status changes) and to the
 * account involved (bans, deletions). `scope` says which it is: account entries span every
 * report about that account, so the UI marks them as such.
 */
export function buildTimeline(statusHistory = [], accountHistory = []) {
  const items = [
    ...statusHistory.map((e, i) => ({
      id: `status-${i}`,
      scope: 'report',
      type: 'status',
      at: e.at,
      admin: e.admin,
      from: e.from,
      to: e.to,
      note: e.note || '',
    })),
    ...accountHistory.map((e) => ({
      id: `account-${e.id}`,
      scope: 'account',
      type: 'account',
      at: e.created_at,
      admin: e.admin,
      action: e.action,
      note: e.reason || '',
      expiresAt: e.expires_at || null,
    })),
  ];
  return items.sort((a, b) => time(b.at) - time(a.at));
}
