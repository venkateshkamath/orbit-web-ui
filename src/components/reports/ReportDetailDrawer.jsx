import { useEffect, useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { Badge } from './ReportsParts';
import { formatDateTime, safeHttpsUrl } from './reportMeta';

// Everything below is user-generated; it is rendered strictly as text (never as HTML).

function Field({ label, children }) {
  if (children === undefined || children === null || children === '') return null;
  return (
    <div className="rp-field">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ImageLink({ url, label }) {
  const safe = safeHttpsUrl(url);
  if (!safe) return null;
  return (
    <a className="rp-image" href={safe} target="_blank" rel="noopener noreferrer">
      <img src={safe} alt={label} loading="lazy" referrerPolicy="no-referrer" />
      <span><ExternalLink size={14} aria-hidden="true" /> Open full size</span>
    </a>
  );
}

function Snapshot({ report }) {
  const s = report.snapshot || {};
  if (report.targetType === 'user') {
    return (
      <dl className="rp-fields">
        <Field label="Display name">{s.display_name}</Field>
        <Field label="Username">{s.username && `@${s.username}`}</Field>
        <Field label="City">{s.city}</Field>
        <Field label="Bio">{s.bio}</Field>
        <Field label="User ID">{s.id || report.targetId}</Field>
        {Array.isArray(s.events) && s.events.length > 0 && (
          <Field label="Recently hosted">
            <ul className="rp-plain-list">
              {s.events.map((e, i) => (
                <li key={e?.id || i}>{String(e?.event_name ?? 'Untitled')} · {formatDateTime(e?.start_at)}</li>
              ))}
            </ul>
          </Field>
        )}
        {s.avatar && <Field label="Avatar"><ImageLink url={s.avatar} label="User avatar" /></Field>}
      </dl>
    );
  }
  if (report.targetType === 'catchup') {
    const d = s.event_details || {};
    return (
      <dl className="rp-fields">
        <Field label="Event">{s.event_name}</Field>
        <Field label="Host">{s.host?.username && `@${s.host.username}`}</Field>
        <Field label="Starts">{d.start_at && formatDateTime(d.start_at)}</Field>
        <Field label="Location">{[d.location_name, d.address, d.city].filter(Boolean).join(', ')}</Field>
        <Field label="Description">{d.description}</Field>
        <Field label="Event ID">{s.reported_id || report.targetId}</Field>
        {s.image && <Field label="Cover image"><ImageLink url={s.image} label="Event cover" /></Field>}
      </dl>
    );
  }
  if (report.targetType === 'message') {
    return (
      <dl className="rp-fields">
        <Field label="Message">{s.content}</Field>
        <Field label="Sender">
          {[s.sender?.display_name, s.sender?.username && `@${s.sender.username}`].filter(Boolean).join(' · ')}
        </Field>
        <Field label="Sent">{s.sent_at && formatDateTime(s.sent_at)}</Field>
        <Field label="Deleted by sender">{s.is_deleted ? 'Yes' : undefined}</Field>
        <Field label="In event chat">{s.event?.event_name}</Field>
        <Field label="Message ID">{s.id || report.targetId}</Field>
        {s.image && <Field label="Attached image"><ImageLink url={s.image} label="Message attachment" /></Field>}
      </dl>
    );
  }
  return null;
}

export default function ReportDetailDrawer({ report, onClose }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!report) return undefined;
    const previouslyFocused = document.activeElement;
    const panel = panelRef.current;
    panel?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      // Keep focus inside the drawer.
      const focusable = panel.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [report, onClose]);

  if (!report) return null;

  return (
    <div className="rp-drawer-root">
      <div className="rp-drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <aside
        ref={panelRef}
        className="rp-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rp-drawer-title"
        tabIndex={-1}
      >
        <header className="rp-drawer-head">
          <div>
            <div className="rp-drawer-badges">
              <Badge kind="target" value={report.targetType} />
              <Badge kind="reason" value={report.reportType} />
              <Badge kind="status" value={report.status} />
            </div>
            <h2 id="rp-drawer-title">{report.targetLabel || report.targetId}</h2>
            <p className="rp-muted">Reported {formatDateTime(report.createdAt)}</p>
          </div>
          <button type="button" className="rp-icon-btn" onClick={onClose} aria-label="Close details">
            <X size={20} />
          </button>
        </header>

        <div className="rp-drawer-body">
          <section>
            <h3>Reported {report.targetType === 'catchup' ? 'event' : report.targetType}</h3>
            <p className="rp-muted rp-small">Snapshot captured when the report was filed.</p>
            <Snapshot report={report} />
          </section>

          <section>
            <h3>Reporters ({report.reporterCount})</h3>
            <ul className="rp-reporter-list">
              {report.reporters.map((p, i) => (
                <li key={`${p.id}-${i}`}>
                  <div className="rp-reporter-head">
                    <strong>{p.name || 'Unknown'}</strong>
                    <span className="rp-muted rp-small">{formatDateTime(p.reportedAt)}</span>
                  </div>
                  <Badge kind="reason" value={p.reportType} />
                  {p.description ? <p className="rp-quote">{p.description}</p> : <p className="rp-muted rp-small">No description</p>}
                  {p.screenshot && <ImageLink url={p.screenshot} label={`Screenshot from ${p.name || 'reporter'}`} />}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3>Reference</h3>
            <dl className="rp-fields">
              <Field label="Report ID"><code>{report.id}</code></Field>
              <Field label="Target ID"><code>{report.targetId}</code></Field>
            </dl>
          </section>
        </div>
      </aside>
    </div>
  );
}
