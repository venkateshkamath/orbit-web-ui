import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, ChevronLeft, Download, Flag, Info, LayoutDashboard, LogOut, RefreshCw } from 'lucide-react';
import { useAdminAuth } from '../../auth/adminAuthContext';
import { getReports } from '../../services/adminApi';
import ReportsFilters from './ReportsFilters';
import ReportsKpis from './ReportsKpis';
import ReportsCharts from './ReportsCharts';
import ReportsInsights from './ReportsInsights';
import ReportsTable from './ReportsTable';
import ReportDetailDrawer from './ReportDetailDrawer';
import { ErrorState } from './ReportsParts';
import { csvCell, formatDateTime, metaOf, REASON_META, STATUS_META, TARGET_META } from './reportMeta';
import { useReports } from './useReports';
import '../Dashboard.css'; // shared admin shell (header, tabs, buttons)
import './Reports.css';

function downloadCsv(rows) {
  const header = ['Report ID', 'Target type', 'Target', 'Target ID', 'Reason', 'Status', 'Reporters', 'Reported at', 'Description'];
  const lines = rows.map((r) => [
    r.id,
    metaOf(TARGET_META, r.targetType).label,
    r.targetLabel,
    r.targetId,
    metaOf(REASON_META, r.reportType).label,
    metaOf(STATUS_META, r.status).label,
    r.reporterCount,
    r.createdAt,
    r.reporters.map((p) => p.description).filter(Boolean).join(' | '),
  ]);
  const csv = [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `orbit-reports-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const { logout } = useAdminAuth();
  const {
    filters, filterQuery, activeFilterCount, updateFilters, clearFilters,
    list, overview, refresh, refreshing,
  } = useReports();
  const [selected, setSelected] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const closeDrawer = useCallback(() => setSelected(null), []);
  // `report` is the updated report, or null when someone else changed it first.
  const onStatusChanged = useCallback((report) => {
    if (report) setSelected(report);
    refresh();
  }, [refresh]);

  const onSort = (key) => {
    const sameKey = filters.sort === key;
    updateFilters({ sort: key, order: sameKey && filters.order === 'desc' ? 'asc' : 'desc' });
  };

  const exportCsv = async () => {
    setExporting(true);
    setExportError('');
    try {
      // The report service returns at most 50 reports, so one request covers everything.
      const all = await getReports({ ...filterQuery, sort: filters.sort, order: filters.order, page: 1, pageSize: 50 });
      downloadCsv(all.items);
    } catch (err) {
      if (err?.status !== 401) setExportError(err?.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const data = list.data;
  // The open report follows the list when it reloads, so another admin's change shows up here.
  // History only ever grows, so the copy with more entries is the newer one.
  const listed = data?.items.find((r) => r.id === selected?.id);
  const open = listed && listed.statusHistory.length > selected.statusHistory.length ? listed : selected;
  // Previous/next walk the reports on the current page of the table, in the order shown. If the
  // open report has dropped out of the list (a filter no longer matches it), there is no place to
  // step from, so the buttons are left out.
  const items = data?.items ?? [];
  const position = open ? items.findIndex((r) => r.id === open.id) : -1;
  const nav = position < 0 ? null : {
    index: position,
    total: items.length,
    onPrev: position > 0 ? () => setSelected(items[position - 1]) : null,
    onNext: position < items.length - 1 ? () => setSelected(items[position + 1]) : null,
  };
  const capped = data?.capped || overview.data?.capped;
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
              User, event and message reports from the Orbit app
              {data?.fetchedAt && <span className="rp-muted"> · updated {formatDateTime(data.fetchedAt)}</span>}
            </p>
          </div>
        </div>
        <div className="header-actions">
          <button type="button" className={`btn-refresh ${refreshing ? 'spinning' : ''}`} onClick={refresh} disabled={refreshing}>
            <RefreshCw size={18} />
            {refreshing ? 'Syncing…' : 'Refresh'}
          </button>
          <button type="button" className="btn-export" onClick={exportCsv} disabled={exporting || !data?.total}>
            <Download size={18} />
            {exporting ? 'Exporting…' : 'Export CSV'}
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
        <Link to="/orbit-admin/banned-users" className="dashboard-tab">
          <Ban size={16} />
          Banned users
        </Link>
      </nav>

      {capped && (
        <div className="rp-notice" role="status">
          <Info size={18} aria-hidden="true" />
          <span>
            Showing the latest {data?.upstreamLimit ?? 50} matching reports — the report service returns at most
            that many, so older reports and all-time totals aren’t included. Narrow the filters to see specific ones.
          </span>
        </div>
      )}
      {exportError && <div className="rp-notice rp-notice-error" role="alert">{exportError}</div>}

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

          <h2 className="rp-section-title">All reports</h2>
          <ReportsTable
            data={data}
            loading={list.loading}
            filters={filters}
            filtered={activeFilterCount > 0}
            selectedId={selected?.id}
            onSort={onSort}
            onPage={(page) => updateFilters({ page }, { keepPage: true })}
            onPageSize={(pageSize) => updateFilters({ pageSize })}
            onOpen={setSelected}
            onClear={clearFilters}
          />
        </>
      )}

      <ReportDetailDrawer report={open} onClose={closeDrawer} onStatusChanged={onStatusChanged} nav={nav} />
    </div>
  );
}
