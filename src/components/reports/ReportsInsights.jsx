import { CheckCircle2 } from 'lucide-react';
import { Card, Skeleton } from './ReportsParts';
import { SEVERITY_META, TARGET_META, metaOf } from './reportMeta';

export default function ReportsInsights({ overview, loading, onSearch }) {
  const insights = overview?.insights ?? [];
  const targets = (overview?.topTargets ?? []).filter((t) => t.reporters >= 1);
  const reporters = overview?.topReporters ?? [];

  return (
    <div className="rp-insights">
      <Card title="Insights" subtitle="Patterns that need attention" className="rp-span-2">
        {loading && !overview ? (
          <Skeleton height={120} />
        ) : insights.length ? (
          <ul className="rp-insight-list">
            {insights.map((i) => {
              const meta = SEVERITY_META[i.severity] || SEVERITY_META.info;
              const Icon = meta.icon;
              return (
                <li key={i.id} className="rp-insight" style={{ '--rp-accent': meta.color }}>
                  <Icon size={18} aria-hidden="true" />
                  <div>
                    <strong>
                      {i.title} <span className="rp-insight-sev">{meta.label}</span>
                    </strong>
                    <p>{i.detail}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rp-muted rp-inline-ok">
            <CheckCircle2 size={18} aria-hidden="true" /> Nothing unusual in the current view.
          </p>
        )}
      </Card>

      <Card title="Most reported" subtitle="By distinct reporters">
        {targets.length ? (
          <ol className="rp-rank">
            {targets.map((t) => {
              const meta = metaOf(TARGET_META, t.targetType);
              return (
                <li key={t.key}>
                  <button type="button" onClick={() => onSearch(t.targetId)} title="Search for this target">
                    <span className="rp-rank-name">
                      <i style={{ background: meta.color }} aria-hidden="true" />
                      {t.label}
                    </span>
                    <span className="rp-rank-count">{t.reporters}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="rp-muted">No data</p>
        )}
      </Card>

      <Card title="Top reporters" subtitle="Reports filed">
        {reporters.length ? (
          <ol className="rp-rank">
            {reporters.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onSearch(r.id)} title="Search for this reporter">
                  <span className="rp-rank-name">{r.name}</span>
                  <span className="rp-rank-count">{r.count}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rp-muted">No data</p>
        )}
      </Card>
    </div>
  );
}
