import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { REASON_META, STATUS_META, TARGET_META, metaOf } from './reportMeta';

const MAPS = { status: STATUS_META, reason: REASON_META, target: TARGET_META };

/** Coloured pill for a status / reason / target type. */
export function Badge({ kind, value }) {
  const meta = metaOf(MAPS[kind], value);
  return (
    <span className="rp-badge" style={{ '--rp-badge': meta.color }}>
      {kind === 'status' && <span className="rp-badge-dot" aria-hidden="true" />}
      {meta.label}
    </span>
  );
}

export function ErrorState({ error, onRetry, onClear, title = 'Couldn’t load reports' }) {
  return (
    <div className="rp-state rp-state-error" role="alert">
      <AlertCircle size={28} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{error?.message || 'Something went wrong.'}</p>
      <div className="rp-state-actions">
        <button type="button" className="rp-btn" onClick={onRetry}>
          <RefreshCw size={16} /> Try again
        </button>
        {error?.status === 400 && onClear && (
          <button type="button" className="rp-btn rp-btn-ghost" onClick={onClear}>
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ filtered, onClear }) {
  return (
    <div className="rp-state">
      <Inbox size={28} aria-hidden="true" />
      <h3>{filtered ? 'No reports match your filters' : 'No reports yet'}</h3>
      <p>
        {filtered
          ? 'Try removing a filter or widening the date range.'
          : 'New reports from the Orbit app will show up here.'}
      </p>
      {filtered && (
        <div className="rp-state-actions">
          <button type="button" className="rp-btn" onClick={onClear}>Clear filters</button>
        </div>
      )}
    </div>
  );
}

export function Skeleton({ height = 16, width = '100%', style }) {
  return <span className="rp-skeleton" style={{ height, width, ...style }} aria-hidden="true" />;
}

export function Card({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`rp-card ${className}`}>
      {(title || action) && (
        <header className="rp-card-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
