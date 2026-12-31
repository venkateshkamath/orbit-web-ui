import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, ChevronLeft, Flag, Info, LayoutDashboard, LogOut, RefreshCw } from 'lucide-react';
import { useAdminAuth } from '../../auth/adminAuthContext';
import { getReport } from '../../services/adminApi';
import ReportsFilters from './ReportsFilters';
import ReportsKpis from './ReportsKpis';
import ReportsCharts from './ReportsCharts';
import ReportsInsights from './ReportsInsights';
import ReportsTable from './ReportsTable';
import ReportDetailDrawer from './ReportDetailDrawer';
import { ErrorState } from './ReportsParts';
import { formatDateTime } from './reportMeta';
import { useReports } from './useReports';
import '../Dashboard.css'; // shared admin shell (header, tabs, buttons)
import './Reports.css';

export default function Reports() {
  const { logout, capabilities } = useAdminAuth();
  const readOnly = !capabilities.reportStatusUpdates && !capabilities.moderation;
  const {
    filters, activeFilterCount, updateFilters, clearFilters,
    list, overview, refresh, refreshing,
  } = useReports();
  const [selected, setSelected] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [loadingId, setLoadingId] = useState(null);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  const closeDrawer = useCallback(() => {
    pending.current?.abort();
    setSelected(null);
    setLoadingId(null);
  }, []);
  const openDetail = useCallback(async ({ id }) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setDetailError('');
    setLoadingId(id);
    try {
      const { report } = await getReport(id, controller.signal);
      if (!controller.signal.aborted) setSelected(report);
    } catch (err) {
      if (!controller.signal.aborted) {
        setSelected(null);
        setDetailError(err.message || 'Unable to load report.');
      }
    } finally {
      if (!controller.signal.aborted) setLoadingId(null);
    }
  }, []);
  const onStatusChanged = useCallback((report) => {
    // Never advance an open form's revision from a background list refresh.
    if (report) setSelected(current => current?.id === report.id ? { ...current, status: report.status, revision: report.revision, statusHistory: report.statusHistory } : current);
    else if (selected) void openDetail(selected);
    refresh();
  }, [refresh, selected, openDetail]);

  const onSort = (key) => {
    const sameKey = filters.sort === key;
    updateFilters({ sort: key, order: sameKey && filters.order === 'desc' ? 'asc' : 'desc' });
  };

  const data = list.data;
  const open = selected;
  // Previous/next walk the reports on the current page of the table, in the order shown. If the
  // open report has dropped out of the list (a filter no longer matches it), there is no place to
  // step from, so the buttons are left out.
  const items = data?.items ?? [];
  const position = open ? items.findIndex((r) => r.id === open.id) : -1;
  const nav = position < 0 ? null : {
    index: position,
    total: items.length,
    onPrev: position > 0 ? () => openDetail(items[position - 1]) : null,
    onNext: position < items.length - 1 ? () => openDetail(items[position + 1]) : null,
  };
  const limit = data?.upstreamLimit ?? overview.data?.upstreamLimit;
  const fatal = list.error && !data;

  return (
    <div className="dashboard-container rp-page">
      <header className="dashboard-header">
        <div className="header-left">
          <Link to="/orbit-admin" className="back-link">
            <ChevronLeft size={20} />
            Back to Dashboard
          </Link>
          <div className="title-group">
            <h1>Reports</h1>
            <p>
              {readOnly && 'Read-only · '}User, event and message reports from the Orbit app
              {data?.fetchedAt && <span className="rp-muted"> · updated {formatDateTime(data.fetchedAt)}</span>}
            </p>
          </div>
        </div>
        <div className="header-actions">
          <button type="button" className={`btn-refresh ${refreshing ? 'spinning' : ''}`} onClick={refresh} disabled={refreshing}>
            <RefreshCw size={18} />
            {refreshing ? 'Syncing…' : 'Refresh'}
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
        <span className="dashboard-tab is-active" aria-current="page">
          <Flag size={16} />
          Reports
          {overview.data && <span className="dashboard-tab-count">{overview.data.kpis.total}</span>}
        </span>
        {capabilities.moderation && (
          <Link to="/orbit-admin/banned-users" className="dashboard-tab">
            <Ban size={16} />
            Banned users
          </Link>
        )}
      </nav>

      {limit && (
        <div className="rp-notice" role="status">
          <Info size={18} aria-hidden="true" />
          <span>
            {filters.outstanding
              ? 'Showing the oldest ' + limit + ' matching unresolved reports. As you close them, the next cases appear.'
              : 'Statistics and charts cover up to ' + limit + ' recent reports. Open the work queue for older unresolved cases.'}
            {' '}Reporter insights sample up to 20 people per report. Open a report to see every complaint.
          </span>
        </div>
      )}
      {Number.isInteger(data?.unresolvedCount) && (
        <div className="rp-notice">
          <strong>{data.unresolvedCount} unresolved</strong>
          {data.oldestUnresolvedAt && <span>Oldest · {formatDateTime(data.oldestUnresolvedAt)}</span>}
          <button type="button" className="rp-btn" onClick={() => updateFilters({
            outstanding: !filters.outstanding, status: [], targetType: [], reportType: [],
            from: '', to: '', q: '', sort: 'created_at', order: filters.outstanding ? 'desc' : 'asc',
          })}>{filters.outstanding ? 'Latest reports' : 'Review oldest first'}</button>
        </div>
      )}
      {loadingId && <div className="rp-notice" role="status">Loading report…</div>}
      {detailError && <div className="rp-notice rp-notice-error" role="alert">{detailError}</div>}

      <ReportsFilters
        filters={filters}
        activeCount={activeFilterCount}
        onChange={updateFilters}
        onClear={clearFilters}
      />

      {fatal ? (
        <ErrorState error={list.error} onRetry={refresh} onClear={clearFilters} />
      ) : (
        <>
          {list.error && data && (
            <div className="rp-notice rp-notice-error" role="alert">
              Couldn’t refresh: {list.error.message} Showing the last loaded data.
            </div>
          )}

          <ReportsKpis kpis={overview.data?.kpis} loading={overview.loading} />
          <ReportsCharts
            overview={overview.data}
            loading={overview.loading}
            filters={filters}
            onFilter={updateFilters}
          />
          <ReportsInsights
            overview={overview.data}
            loading={overview.loading}
            onSearch={(q) => updateFilters({ q })}
          />

          <h2 className="rp-section-title">{filters.outstanding ? 'Unresolved reports' : 'Latest reports'}</h2>
          <ReportsTable
            data={data}
            loading={list.loading}
            filters={filters}
            filtered={activeFilterCount > 0}
            selectedId={selected?.id}
            onSort={onSort}
            onPage={(page) => updateFilters({ page }, { keepPage: true })}
            onPageSize={(pageSize) => updateFilters({ pageSize })}
            onOpen={openDetail}
            onClear={clearFilters}
          />
        </>
      )}

      <ReportDetailDrawer report={open} onClose={closeDrawer} onStatusChanged={onStatusChanged} nav={nav} />
    </div>
  );
}
