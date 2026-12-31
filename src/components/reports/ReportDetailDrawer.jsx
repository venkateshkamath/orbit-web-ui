import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Flag, X } from 'lucide-react';
import { useAdminAuth } from '../../auth/adminAuthContext';
import AccountModeration from './AccountModeration';
import ActivityTimeline from './ActivityTimeline';
import ContentModeration from './ContentModeration';
import { CONTENT_KINDS, contentFor } from './contentKinds';
import ReportStatus from './ReportStatus';
import ReporterList from './ReporterList';
import ReportSubject from './ReportSubject';
import { Badge } from './ReportsParts';
import { Field } from './ReportUi';
import { accountFor } from './ban';
import { TARGET_META, formatDateTime, timeAgo } from './reportMeta';

// Everything shown here is user-generated; it is rendered strictly as text (never as HTML).

const TABS = [
  { id: 'review', label: 'Review' },
  { id: 'actions', label: 'Actions' },
  { id: 'activity', label: 'Activity' },
];

// Elements the Tab key may land on: visible, and not taken out of the tab order.
const FOCUSABLE =
  'a[href], button:not([disabled]), summary, input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]';
const tabbable = (root) =>
  [...root.querySelectorAll(FOCUSABLE)].filter(
    (el) => el.getAttribute('tabindex') !== '-1' && el.getClientRects().length > 0,
  );

/** Every ID a moderator might need to quote, once each. */
function technicalIds(report) {
  const s = report.snapshot || {};
  const ids = [['Report ID', report.id], ['Target ID', report.targetId]];
  if (report.targetType === 'message' && s.event?.id) ids.push(['Event chat ID', s.event.id]);
  if (report.targetType === 'catchup' && s.host?.user_id) ids.push(['Host user ID', s.host.user_id]);
  if (report.targetType === 'message' && s.sender?.id) ids.push(['Sender user ID', s.sender.id]);
  const seen = new Set();
  return ids.filter(([, id]) => id && !seen.has(id) && seen.add(id));
}

/** "3 reports · first Dec 3, 4:00 PM · latest 2h ago" */
function reportSummary(report) {
  const count = report.reporterCount;
  const parts = [`${count} ${count === 1 ? 'report' : 'reports'}`, `first ${formatDateTime(report.createdAt)}`];
  const times = report.reporters.map((p) => Date.parse(p.reportedAt)).filter(Number.isFinite);
  if (count > 1 && times.length) parts.push(`latest ${timeAgo(new Date(Math.max(...times)).toISOString())}`);
  return parts.join(' · ');
}

function Tabs({ active, onChange, counts, moderation }) {
  const tabs = moderation ? TABS : TABS.filter((t) => t.id !== 'actions');
  const onKeyDown = (e) => {
    const i = tabs.findIndex((t) => t.id === active);
    let next = null;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next].id);
    document.getElementById(`rp-tab-${tabs[next].id}`)?.focus();
  };

  return (
    <div className="rp-tabs" role="tablist" aria-label="Report sections" onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t.id}
          id={`rp-tab-${t.id}`}
          type="button"
          role="tab"
          className="rp-tab"
          aria-selected={active === t.id}
          aria-controls={`rp-panel-${t.id}`}
          tabIndex={active === t.id ? 0 : -1}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {counts[t.id] > 0 && <span className="rp-count">{counts[t.id]}</span>}
        </button>
      ))}
    </div>
  );
}

/** The contents of the drawer for one report. Remounted per report, so tab and live state reset. */
function ReportDetail({ report, onStatusChanged }) {
  const { capabilities: { moderation, reportStatusUpdates } } = useAdminAuth();
  const bodyRef = useRef(null);
  const [tab, setTab] = useState('review');
  // Bumped when something is deleted or restored, so the account panel reloads its history.
  const [historyVersion, setHistoryVersion] = useState(0);
  // What the action panels have learned about the reported things. The Review tab shows their
  // standing and the Activity tab their history, so neither has to fetch it again.
  const [live, setLive] = useState({ account: null, content: {} });
  // Set after an admin acts on the content or account; offers to record it on the report.
  const [suggestion, setSuggestion] = useState(null);

  const onContentState = useCallback(
    (kind, state) => setLive((prev) => (prev.content[kind] === state ? prev : { ...prev, content: { ...prev.content, [kind]: state } })),
    [],
  );
  const onAccountStatus = useCallback(
    (status) => setLive((prev) => {
      // While it reloads, keep showing what we already know rather than blanking the chip.
      if (!status.data && !status.error && prev.account) return prev;
      return prev.account === status ? prev : { ...prev, account: status };
    }),
    [],
  );
  const suggest = (text, note) => {
    if (report.status !== 'action_taken') setSuggestion({ text, note });
  };

  const changeTab = (id) => {
    setTab(id);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };

  const target = TARGET_META[report.targetType];
  const Icon = target?.icon || Flag;
  const label = report.targetLabel || report.targetId;
  const hasAccount = moderation && Boolean(accountFor(report).userId);
  const counts = {
    activity: report.statusHistory.length + (live.account?.data?.history?.length ?? 0),
  };

  return (
    <>
      <header className="rp-drawer-head">
        <span className="rp-drawer-icon" style={{ '--rp-badge': target?.color || '#9CA3B0' }} aria-hidden="true">
          <Icon size={22} />
        </span>
        <div className="rp-drawer-titles">
          <div className="rp-drawer-badges">
            <Badge kind="target" value={report.targetType} />
            <Badge kind="reason" value={report.reportType} />
            {!reportStatusUpdates && <Badge kind="status" value={report.status} />}
          </div>
          <h2 id="rp-drawer-title" title={label}>{label}</h2>
          <p className="rp-muted rp-small">{reportSummary(report)}</p>
        </div>
      </header>

      {reportStatusUpdates && (
        <ReportStatus
          report={report}
          onChanged={onStatusChanged}
          suggestion={suggestion}
          onSuggestionDone={() => setSuggestion(null)}
        />
      )}

      <Tabs active={tab} onChange={changeTab} counts={counts} moderation={moderation} />

      <div className="rp-drawer-body" ref={bodyRef}>
        {/* Both panels stay mounted so a half-filled form survives a switch of tab. */}
        <div className="rp-panel" role="tabpanel" id="rp-panel-review" aria-labelledby="rp-tab-review" hidden={tab !== 'review'}>
          <section className="rp-sec">
            <h4>Reported {report.targetType}</h4>
            <p className="rp-muted rp-small">Snapshot captured when the report was filed.</p>
            <ReportSubject report={report} live={live} />
          </section>

          <ReporterList reportId={report.id} reporters={report.reporters} count={report.reporterCount} />

          <details className="rp-fold rp-tech">
            <summary>Technical details</summary>
            <dl className="rp-fields">
              {technicalIds(report).map(([name, id]) => (
                <Field key={name} label={name}><code>{id}</code></Field>
              ))}
            </dl>
          </details>
        </div>

        {moderation && (
          <div className="rp-panel" role="tabpanel" id="rp-panel-actions" aria-labelledby="rp-tab-actions" hidden={tab !== 'actions'}>
            {contentFor(report).map(([kind, id], i) => {
              const panel = (
                <ContentModeration
                  key={`${report.id}-${kind}`}
                  kind={kind}
                  id={id}
                  onState={onContentState}
                  onChanged={(action) => {
                    setHistoryVersion((n) => n + 1);
                    if (action === 'delete') suggest(CONTENT_KINDS[kind].deleted, CONTENT_KINDS[kind].deletedNote);
                  }}
                />
              );
              // Anything after the first item reaches further than the report itself (a message
              // report can also cancel the whole catchup), so it stays tucked away until wanted.
              if (i === 0) return panel;
              return (
                <details key={`${report.id}-${kind}`} className="rp-fold rp-more">
                  <summary>
                    More actions · {kind === 'event' ? 'Catchup moderation (affects every attendee)' : CONTENT_KINDS[kind].title}
                  </summary>
                  {panel}
                </details>
              );
            })}

            <AccountModeration
              key={`${report.id}-${historyVersion}`}
              {...accountFor(report)}
              showHistory={false}
              onStatus={onAccountStatus}
              onChanged={(data, kind) => {
                if (kind === 'ban') {
                  suggest(data.ban?.type === 'permanent' ? 'Account permanently banned.' : 'Account temporarily banned.', 'Banned the account.');
                }
              }}
            />
          </div>
        )}

        <div className="rp-panel" role="tabpanel" id="rp-panel-activity" aria-labelledby="rp-tab-activity" hidden={tab !== 'activity'}>
          <ActivityTimeline report={report} account={live.account} hasAccount={hasAccount} />
        </div>
      </div>
    </>
  );
}

export default function ReportDetailDrawer({ report, onClose, onStatusChanged, nav }) {
  const panelRef = useRef(null);

  // Keyed on whether it is open, not on the report: changing the status replaces the report
  // object and must not reset focus or scrolling.
  const isOpen = Boolean(report);
  useEffect(() => {
    if (!isOpen) return undefined;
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
      const focusable = tabbable(panel);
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
  }, [isOpen, onClose]);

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
        {/* Outside <ReportDetail> so it survives moving to another report, and keeps focus. */}
        <div className="rp-drawer-bar">
          {nav && (
            <div className="rp-drawer-nav" role="group" aria-label="Browse reports">
              <button
                type="button"
                className="rp-icon-btn"
                aria-label="Previous report"
                aria-disabled={!nav.onPrev}
                onClick={() => nav.onPrev?.()}
              >
                <ChevronUp size={20} />
              </button>
              <button
                type="button"
                className="rp-icon-btn"
                aria-label="Next report"
                aria-disabled={!nav.onNext}
                onClick={() => nav.onNext?.()}
              >
                <ChevronDown size={20} />
              </button>
              <span className="rp-muted rp-small" aria-live="polite">
                Report {nav.index + 1} of {nav.total}
              </span>
            </div>
          )}
          <button type="button" className="rp-icon-btn rp-drawer-close" onClick={onClose} aria-label="Close details">
            <X size={20} />
          </button>
        </div>
        <ReportDetail key={report.id} report={report} onStatusChanged={onStatusChanged} />
      </aside>
    </div>
  );
}
