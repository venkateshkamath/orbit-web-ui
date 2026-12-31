import { useState } from 'react';
import { updateReportStatus } from '../../services/adminApi';
import { CancelButton, FormShell } from './BanForms';
import { Badge } from './ReportsParts';
import { STATUS_META, STATUS_OPTIONS, metaOf } from './reportMeta';
import { useSubmit } from './useSubmit';

const NOTE_MAX = 500;

function ChangeForm({ status, initialNote = '', onSubmit, onCancel }) {
  const [note, setNote] = useState(initialNote);
  const { submitting, error, submit } = useSubmit(onSubmit);
  const meta = metaOf(STATUS_META, status);

  return (
    <FormShell
      onSubmit={() => submit(note.trim())}
      onCancel={onCancel}
      submitting={submitting}
      error={error}
      actions={
        <>
          <CancelButton onClick={onCancel} disabled={submitting} />
          <button type="submit" className="rp-btn" disabled={submitting}>
            {submitting ? 'Saving…' : `Mark as ${meta.label.toLowerCase()}`}
          </button>
        </>
      }
    >
      <p className="rp-ban-warning">
        <strong>{meta.label}:</strong> {meta.hint} This only changes the report. It doesn’t contact anyone.
      </p>
      <label className="rp-ban-reason">
        Note (optional, kept in the report’s history)
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} rows={3} />
        <span className="rp-muted rp-small">{note.length}/{NOTE_MAX}</span>
      </label>
    </FormShell>
  );
}

// The button text for moving a report from one status to another. Starting a review is the
// usual first step, so it is the one highlighted action.
function actionLabel(from, to) {
  if (to === 'under_review') return from === 'pending' ? 'Start review' : 'Reopen';
  if (to === 'pending') return 'Back to pending';
  return metaOf(STATUS_META, to).label;
}

/**
 * Where a report is in review, and how to move it on. Sits under the header so it is always
 * in view. Any status can follow any other; the history is on the Activity tab.
 *
 * `suggestion` ({ text, note }) is set after an admin acts on the reported content or account;
 * it offers to record that as "Action taken". `onSuggestionDone` clears it.
 */
export default function ReportStatus({ report, onChanged, suggestion, onSuggestionDone }) {
  const [target, setTarget] = useState(null); // the status being chosen, while the form is open
  const [seedNote, setSeedNote] = useState('');
  const [conflict, setConflict] = useState('');

  const offer = suggestion && report.status !== 'action_taken' && !target ? suggestion : null;

  const choose = (status, note = '') => {
    setSeedNote(note);
    setTarget(status);
  };

  const apply = async (note) => {
    try {
      const { report: updated } = await updateReportStatus(report.id, target, note, report.revision);
      setTarget(null);
      setConflict('');
      onSuggestionDone?.();
      onChanged(updated);
    } catch (err) {
      // Someone else changed it first: the form closes and the list reloads to show the new status.
      if (err?.status === 409) {
        setTarget(null);
        setConflict(err.message);
        onChanged(null);
        return;
      }
      throw err;
    }
  };

  return (
    <section className="rp-statusbar" aria-label="Report status">
      <div className="rp-statusbar-now">
        <Badge kind="status" value={report.status} />
        <span className="rp-muted rp-small">{metaOf(STATUS_META, report.status).hint}</span>
      </div>

      {!target && (
        <div className="rp-statusbar-actions">
          {STATUS_OPTIONS.filter((s) => s !== report.status).map((s) => {
            const primary = s === 'under_review';
            return (
              <button
                key={s}
                type="button"
                className={`rp-btn rp-btn-sm ${primary ? 'rp-btn-primary' : ''}`}
                onClick={() => choose(s)}
              >
                {actionLabel(report.status, s)}
              </button>
            );
          })}
        </div>
      )}

      {conflict && <div className="rp-notice rp-notice-error" role="alert">{conflict}</div>}

      {offer && (
        <div className="rp-suggest" role="status">
          <span>
            <strong>{offer.text}</strong> Record that on this report?
          </span>
          <span className="rp-suggest-actions">
            <button type="button" className="rp-btn rp-btn-sm rp-btn-primary" onClick={() => choose('action_taken', offer.note)}>
              Mark action taken
            </button>
            <button type="button" className="rp-btn rp-btn-sm rp-btn-ghost" onClick={onSuggestionDone}>
              Not now
            </button>
          </span>
        </div>
      )}

      {target && (
        <ChangeForm status={target} initialNote={seedNote} onSubmit={apply} onCancel={() => setTarget(null)} />
      )}
    </section>
  );
}
