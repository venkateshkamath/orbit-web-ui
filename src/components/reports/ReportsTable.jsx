import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Paperclip, Users } from 'lucide-react';
import { Badge, EmptyState, Skeleton } from './ReportsParts';
import { PAGE_SIZES, timeAgo, formatDateTime } from './reportMeta';

const COLUMNS = [
  { key: 'target_type', label: 'Target', sortable: true },
  { key: 'report_type', label: 'Reason', sortable: true },
  { key: 'status', label: 'Status', sortable: true },
  { key: 'reporters', label: 'Reporters', sortable: true },
  { key: 'created_at', label: 'Reported', sortable: true },
];

function SortHeader({ column, sort, order, onSort }) {
  const active = sort === column.key;
  const Icon = !active ? ArrowUpDown : order === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={`rp-sort ${active ? 'is-active' : ''}`} onClick={() => onSort(column.key)}>
        {column.label}
        <Icon size={14} aria-hidden="true" />
      </button>
    </th>
  );
}

function Pagination({ data, pageSize, onPage, onPageSize }) {
  const from = data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = Math.min(data.total, data.page * data.pageSize);
  return (
    <nav className="rp-pagination" aria-label="Pagination">
      <span className="rp-muted" aria-live="polite">
        {from}–{to} of {data.total}
      </span>
      <label className="rp-page-size">
        <span>Rows</span>
        <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <div className="rp-pager">
        <button type="button" className="rp-icon-btn" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)} aria-label="Previous page">
          <ChevronLeft size={18} />
        </button>
        <span>Page {data.page} / {data.totalPages}</span>
        <button type="button" className="rp-icon-btn" disabled={data.page >= data.totalPages} onClick={() => onPage(data.page + 1)} aria-label="Next page">
          <ChevronRight size={18} />
        </button>
      </div>
    </nav>
  );
}

function RowSkeleton({ rows }) {
  return Array.from({ length: Math.min(rows, 6) }, (_, i) => (
    <div key={i} className="rp-row-skeleton"><Skeleton height={44} /></div>
  ));
}

export default function ReportsTable({
  data, loading, filters, filtered, onSort, onPage, onPageSize, onOpen, onClear, selectedId,
}) {
  const items = data?.items ?? [];

  if (!data && loading) return <div className="rp-card"><RowSkeleton rows={6} /></div>;
  if (data && !items.length) return <div className="rp-card"><EmptyState filtered={filtered} onClear={onClear} /></div>;
  if (!data) return null;

  return (
    <div className={`rp-card rp-table-card ${loading ? 'is-loading' : ''}`} aria-busy={loading}>
      {/* Desktop / tablet */}
      <div className="rp-table-wrap">
        <table className="rp-table">
          <caption className="rp-sr">Reports</caption>
          <thead>
            <tr>
              {COLUMNS.slice(0, 5).map((c) => (
                <SortHeader key={c.key} column={c} sort={filters.sort} order={filters.order} onSort={onSort} />
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id} className={r.id === selectedId ? 'is-selected' : ''}>
                <td>
                  <button type="button" className="rp-target" onClick={() => onOpen(r)}>
                    <Badge kind="target" value={r.targetType} />
                    <span className="rp-target-label">{r.targetLabel || r.targetId}</span>
                    {r.hasEvidence && <Paperclip size={14} aria-label="Has screenshot evidence" />}
                  </button>
                </td>
                <td><Badge kind="reason" value={r.reportType} /></td>
                <td><Badge kind="status" value={r.status} /></td>
                <td>
                  <span className="rp-reporters"><Users size={14} aria-hidden="true" />{r.reporterCount}</span>
                </td>
                <td title={formatDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone: cards */}
      <ul className="rp-cards">
        {items.map((r) => (
          <li key={r.id}>
            <button type="button" className="rp-report-card" onClick={() => onOpen(r)}>
              <span className="rp-report-card-top">
                <Badge kind="target" value={r.targetType} />
                <Badge kind="status" value={r.status} />
              </span>
              <strong>{r.targetLabel || r.targetId}</strong>
              <span className="rp-report-card-meta">
                <Badge kind="reason" value={r.reportType} />
                <span className="rp-reporters"><Users size={14} aria-hidden="true" />{r.reporterCount}</span>
                {r.hasEvidence && <Paperclip size={14} aria-label="Has screenshot evidence" />}
                <span>{timeAgo(r.createdAt)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Pagination data={data} pageSize={filters.pageSize} onPage={onPage} onPageSize={onPageSize} />
    </div>
  );
}
