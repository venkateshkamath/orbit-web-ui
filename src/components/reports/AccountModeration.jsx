import { useEffect, useRef, useState } from 'react';
import { banUser, getUserBan, unbanUser } from '../../services/adminApi';
import { PermanentBanForm, TemporaryBanForm, UnbanForm } from './BanForms';
import { HISTORY_LABELS, accountStatus } from './ban';
import { formatDateTime } from './reportMeta';
import { PanelSkeleton } from './ReportUi';

export function StatusBadge({ ban }) {
  const { label, color } = accountStatus(ban);
  return (
    <span className="rp-badge" style={{ '--rp-badge': color }}>
      <span className="rp-badge-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function History({ entries }) {
  if (!entries.length) return <p className="rp-muted rp-small">No moderation history.</p>;
  return (
    <ul className="rp-history">
      {entries.map((entry) => (
        <li key={entry.id}>
          <strong>{HISTORY_LABELS[entry.action] || entry.action}</strong>
          <span className="rp-muted"> · {formatDateTime(entry.created_at)} · by {entry.admin}</span>
          {entry.action === 'temporary_ban' && entry.expires_at && (
            <span className="rp-muted"> · until {formatDateTime(entry.expires_at)}</span>
          )}
          <div>{entry.reason}</div>
        </li>
      ))}
    </ul>
  );
}

function Outcome({ outcome }) {
  if (!outcome) return null;
  if (outcome.emailed) {
    return (
      <div className="rp-notice rp-notice-success" role="status">
        {outcome.message} The user has been emailed.
      </div>
    );
  }
  return (
    <div className="rp-notice rp-notice-error" role="alert">
      {outcome.message} The email could not be sent, so contact the user another way.
    </div>
  );
}

/** Status, actions and history for one account. */
export default function AccountModeration({ userId, role, onChanged, onStatus, showHistory = true }) {
  const [status, setStatus] = useState({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState(null); // 'temporary' | 'permanent' | 'unban'
  const [outcome, setOutcome] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    const controller = new AbortController();
    getUserBan(userId, controller.signal)
      .then((data) => setStatus({ data, error: null }))
      .catch((error) => {
        if (error?.name !== 'AbortError') setStatus({ data: null, error });
      });
    return () => controller.abort();
  }, [userId, attempt]);

  // Applies a change. A 409 means the account changed underneath us, so reload it.
  // `kind` is 'ban' or 'unban', so a caller can tell a sanction from its reversal.
  const apply = async (call, message, kind) => {
    let data;
    try {
      data = await call();
    } catch (err) {
      if (err?.status === 409) setAttempt((n) => n + 1);
      throw err;
    }
    setStatus({ data, error: null });
    setOutcome({ message, emailed: data.email_sent });
    setForm(null);
    onChanged?.(data, kind);
  };

  const ban = (request) =>
    apply(
      () => banUser(userId, request),
      request.type === 'permanent' ? 'Account permanently banned.' : 'Account temporarily banned.',
      'ban',
    );
  const unban = (reason) => apply(() => unbanUser(userId, reason), 'Ban lifted.', 'unban');

  const open = (name) => {
    setOutcome(null);
    setForm(name);
  };
  const close = () => setForm(null);

  const retry = () => {
    setStatus({ data: null, error: null });
    setAttempt((n) => n + 1);
  };

  const { data, error } = status;
  const current = data?.ban;
  const permanent = current?.type === 'permanent';

  // Lets the page reuse what was loaded here (standing, history) instead of fetching it again.
  const onStatusRef = useRef(onStatus);
  useEffect(() => {
    onStatusRef.current = onStatus;
  });
  useEffect(() => {
    onStatusRef.current?.(status);
  }, [status]);

  let body;
  if (!userId) {
    body = <p className="rp-muted rp-small">This report doesn’t identify an account.</p>;
  } else if (error) {
    body = (
      <>
        <div className="rp-notice rp-notice-error" role="alert">{error.message}</div>
        <button type="button" className="rp-btn" onClick={retry}>Try again</button>
      </>
    );
  } else if (!data) {
    body = <PanelSkeleton label="Checking account status…" rows={2} />;
  } else {
    const { username } = data.user;
    body = (
      <>
        <p className="rp-ban-who">
          <span className="rp-muted">{role}:</span> <strong>@{username}</strong>
          <StatusBadge ban={current} />
        </p>

        {current && (
          <dl className="rp-fields">
            <div className="rp-field"><dt>Reason</dt><dd>{current.reason}</dd></div>
            <div className="rp-field"><dt>Banned on</dt><dd>{formatDateTime(current.starts_at)}</dd></div>
            <div className="rp-field">
              <dt>Expires</dt>
              <dd>{permanent ? 'Never, until an admin lifts it' : formatDateTime(current.expires_at)}</dd>
            </div>
          </dl>
        )}

        <Outcome outcome={outcome} />

        {form === 'temporary' && <TemporaryBanForm replacing={Boolean(current)} onSubmit={ban} onCancel={close} />}
        {form === 'permanent' && <PermanentBanForm username={username} onSubmit={ban} onCancel={close} />}
        {form === 'unban' && <UnbanForm username={username} onSubmit={unban} onCancel={close} />}

        {!form && (current || !permanent) && (
          <div className="rp-ban-buttons">
            {!permanent && (
              <button type="button" className="rp-btn" onClick={() => open('temporary')}>
                {current ? 'Replace ban' : 'Temporary ban'}
              </button>
            )}
            {current && (
              <button type="button" className="rp-btn" onClick={() => open('unban')}>Unban</button>
            )}
          </div>
        )}

        {/* The one irreversible-feeling action is kept apart from the everyday ones. */}
        {!form && !permanent && (
          <div className="rp-danger-zone">
            <p><strong>Permanent ban</strong><br /><span className="rp-muted">Locks the account until an admin lifts it.</span></p>
            <button type="button" className="rp-btn rp-btn-danger-outline" onClick={() => open('permanent')}>
              Permanent ban…
            </button>
          </div>
        )}

        {showHistory && (
          <>
            <h5>Account history</h5>
            <History entries={data.history} />
          </>
        )}
      </>
    );
  }

  return (
    <section className="rp-ban">
      <h4>Account moderation</h4>
      {body}
    </section>
  );
}
