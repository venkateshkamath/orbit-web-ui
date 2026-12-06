import { useMemo } from 'react';
import { buildTimeline } from './activity';
import { HISTORY_LABELS } from './ban';
import { STATUS_META, formatDateTime, metaOf, timeAgo } from './reportMeta';
import { PanelSkeleton } from './ReportUi';

const ACCOUNT_COLORS = {
  temporary_ban: '#FFB347',
  permanent_ban: '#FF6B6B',
  message_deleted: '#FF6B6B',
  event_deleted: '#FF6B6B',
  unban: '#5EEAD4',
  message_restored: '#5EEAD4',
  event_restored: '#5EEAD4',
  ban_expired: '#9CA3B0',
};

function describe(item) {
  if (item.type === 'status') {
    const from = metaOf(STATUS_META, item.from);
    const to = metaOf(STATUS_META, item.to);
    return { title: `${from.label} → ${to.label}`, color: to.color };
  }
  const base = HISTORY_LABELS[item.action] || item.action;
  const title = item.action === 'temporary_ban' && item.expiresAt ? `${base} until ${formatDateTime(item.expiresAt)}` : base;
  return { title, color: ACCOUNT_COLORS[item.action] || '#9CA3B0' };
}

/**
 * Everything that has happened, in one list: this report's status changes and the account's
 * bans and deletions. `account` is what the account panel last loaded: `{ data, error }`, or
 * null while that is still on its way (or when the report names no account).
 */
export default function ActivityTimeline({ report, account, hasAccount }) {
  const accountHistory = account?.data?.history;
  const items = useMemo(
    () => buildTimeline(report.statusHistory, accountHistory),
    [report.statusHistory, accountHistory],
  );
  const loadingAccount = hasAccount && !account?.data && !account?.error;

  return (
    <section className="rp-sec">
      <h4>Activity <span className="rp-count">{items.length}</span></h4>
      <p className="rp-muted rp-small">
        {hasAccount
          ? 'Changes to this report, and bans and deletions on the account involved. Account entries cover every report about it.'
          : 'Changes to this report.'}
      </p>

      {account?.error && (
        <div className="rp-notice rp-notice-error" role="alert">
          Couldn’t load the account’s history. Open Actions to try again.
        </div>
      )}

      {items.length === 0 && !loadingAccount && <p className="rp-muted rp-small">Nothing has happened yet.</p>}

      {items.length > 0 && (
        <ol className="rp-timeline">
          {items.map((item) => {
            const { title, color } = describe(item);
            return (
              <li key={item.id} className="rp-tl-item" style={{ '--rp-dot': color }}>
                <div className="rp-tl-head">
                  <strong>{title}</strong>
                  <span className={`rp-tl-scope ${item.scope === 'account' ? 'is-account' : ''}`}>
                    {item.scope === 'account' ? 'Account' : 'This report'}
                  </span>
                </div>
                <div className="rp-muted rp-small">
                  <time dateTime={item.at} title={formatDateTime(item.at)}>{timeAgo(item.at)}</time>
                  {item.admin ? ` · by ${item.admin}` : ''}
                </div>
                {item.note && <p className="rp-tl-note">{item.note}</p>}
              </li>
            );
          })}
        </ol>
      )}

      {loadingAccount && <PanelSkeleton label="Loading the account’s history" rows={3} />}
    </section>
  );
}
