import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, ChevronLeft, Flag, LayoutDashboard, LogOut, RefreshCw } from 'lucide-react';
import { useAdminAuth } from '../../auth/adminAuthContext';
import { getBannedUsers } from '../../services/adminApi';
import AccountModeration, { StatusBadge } from './AccountModeration';
import { ErrorState } from './ReportsParts';
import { formatDateTime } from './reportMeta';
import '../Dashboard.css'; // shared admin shell (header, tabs, buttons)
import './Reports.css';

function BannedItem({ item, open, onToggle, onChanged }) {
  const { user, ban } = item;
  return (
    <li className="rp-banned-item">
      <div className="rp-banned-head">
        <div>
          <strong>{user.display_name || `@${user.username}`}</strong>
          <span className="rp-muted"> @{user.username}</span>
        </div>
        <StatusBadge ban={ban} />
      </div>
      {ban && (
        <div className="rp-small">
          <div>{ban.reason}</div>
          <div className="rp-muted">
            Banned {formatDateTime(ban.starts_at)} ·{' '}
            {ban.type === 'permanent' ? 'does not expire' : `expires ${formatDateTime(ban.expires_at)}`}
          </div>
        </div>
      )}
      <div>
        <button type="button" className="rp-btn" onClick={onToggle} aria-expanded={open}>
          {open ? 'Close' : 'Manage'}
        </button>
      </div>
      {open && <AccountModeration userId={user.id} role="Account" onChanged={onChanged} />}
    </li>
  );
}

export default function BannedUsers() {
  const { logout } = useAdminAuth();
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const requestId = `${tick}|${page}`;
  const [state, setState] = useState({ id: null, data: null, error: null });
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getBannedUsers(page, controller.signal)
      .then((data) => {
        // Unbans can empty the last page; step back to one that exists.
        if (page > data.total_pages) setPage(data.total_pages);
        setState({ id: requestId, data, error: null });
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') setState((s) => ({ id: requestId, data: s.data, error }));
      });
    return () => controller.abort();
  }, [page, requestId]);

  const { data, error } = state;
  const loading = state.id !== requestId;
  const refresh = () => setTick((n) => n + 1);
  const goTo = (next) => {
    setOpenId(null);
    setPage(next);
  };

  // Keep the changed account in place so the result stays visible until the next refresh.
  const onChanged = (userId, account) =>
    setState((s) => ({
      ...s,
      data: {
        ...s.data,
        results: s.data.results.map((r) => (r.user.id === userId ? { ...r, ban: account.ban } : r)),
      },
    }));

  return (
    <div className="dashboard-container rp-page">
      <header className="dashboard-header">
        <div className="header-left">
          <Link to="/orbit-admin" className="back-link">
            <ChevronLeft size={20} />
            Back to Dashboard
          </Link>
          <div className="title-group">
            <h1>Banned users</h1>
            <p>
              Accounts with a ban in force, newest first
              {data && <span className="rp-muted"> · {data.total} in total</span>}
            </p>
          </div>
        </div>
        <div className="header-actions">
          <button type="button" className={`btn-refresh ${loading ? 'spinning' : ''}`} onClick={refresh} disabled={loading}>
            <RefreshCw size={18} />
            {loading ? 'Syncing…' : 'Refresh'}
          </button>
          <button type="button" className="btn-refresh" onClick={logout} aria-label="Sign out">
            <LogOut size={18} />
            <span className="rp-hide-sm">Sign out</span>
          </button>
        </div>
      </header>

      <nav className="dashboard-tabs" aria-label="Admin sections">
        <Link to="/orbit-admin" className="dashboard-tab">
          <LayoutDashboard size={16} />
          Analytics
        </Link>
        <Link to="/orbit-admin/reports" className="dashboard-tab">
          <Flag size={16} />
          Reports
        </Link>
        <span className="dashboard-tab is-active" aria-current="page">
          <Ban size={16} />
          Banned users
        </span>
      </nav>

      {error && <ErrorState title="Couldn’t load banned users" error={error} onRetry={refresh} />}

      {!data && !error && <p className="rp-muted" role="status">Loading…</p>}

      {data && data.results.length === 0 && (
        <div className="rp-state">
          <h3>No banned users</h3>
          <p>Accounts you ban from a report will be listed here.</p>
        </div>
      )}

      {data && data.results.length > 0 && (
        <ul className="rp-banned-list">
          {data.results.map((item) => (
            <BannedItem
              key={item.user.id}
              item={item}
              open={openId === item.user.id}
              onToggle={() => setOpenId((id) => (id === item.user.id ? null : item.user.id))}
              onChanged={(account) => onChanged(item.user.id, account)}
            />
          ))}
        </ul>
      )}

      {data && data.total_pages > 1 && (
        <div className="rp-pager">
          <button type="button" className="rp-btn" onClick={() => goTo(page - 1)} disabled={loading || page <= 1}>
            Previous
          </button>
          <span className="rp-muted rp-small">Page {page} of {data.total_pages}</span>
          <button type="button" className="rp-btn" onClick={() => goTo(page + 1)} disabled={loading || page >= data.total_pages}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
