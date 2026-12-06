import { useEffect, useRef, useState } from 'react';
import { CancelButton, FormShell, ReasonField } from './BanForms';
import { reasonValid } from './ban';
import { CONTENT_KINDS, STATE_COLORS } from './contentKinds';
import { PanelSkeleton } from './ReportUi';
import { useSubmit } from './useSubmit';

function ActionForm({ explain, note, label, button, busy, danger, onSubmit, onCancel }) {
  const [reason, setReason] = useState('');
  const { submitting, error, submit } = useSubmit(onSubmit);
  const valid = reasonValid(reason);

  return (
    <FormShell
      onSubmit={() => valid && submit(reason.trim())}
      onCancel={onCancel}
      submitting={submitting}
      error={error}
      actions={
        <>
          <CancelButton onClick={onCancel} disabled={submitting} />
          <button type="submit" className={`rp-btn ${danger ? 'rp-btn-danger' : ''}`} disabled={!valid || submitting}>
            {submitting ? busy : button}
          </button>
        </>
      }
    >
      <p className="rp-ban-warning">{explain}</p>
      {note && <p className="rp-ban-warning rp-muted">{note}</p>}
      <ReasonField label={label} value={reason} onChange={setReason} />
    </FormShell>
  );
}

/**
 * Delete, and undo the deletion of, something an admin may remove from a report: a chat
 * message or a catchup. `kind` selects the wording and requests (see contentKinds.js).
 */
export default function ContentModeration({ kind, id, onChanged, onState }) {
  const config = CONTENT_KINDS[kind];
  const [status, setStatus] = useState({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState(null); // 'delete' | 'restore'
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!id) return undefined;
    const controller = new AbortController();
    config.getStatus(id, controller.signal)
      .then((data) => setStatus({ data, error: null }))
      .catch((error) => {
        if (error?.name !== 'AbortError') setStatus({ data: null, error });
      });
    return () => controller.abort();
  }, [config, id, attempt]);

  const apply = async (action, reason) => {
    const run = action === 'delete' ? config.remove : config.restore;
    try {
      setStatus({ data: await run(id, reason), error: null });
    } catch (err) {
      // It changed underneath us; show its current state rather than a stale form.
      if (err?.status === 409) setAttempt((n) => n + 1);
      throw err;
    }
    setNotice(action === 'delete' ? config.deleted : config.restored);
    setForm(null);
    onChanged?.(action);
  };

  const open = (action) => {
    setNotice('');
    setForm(action);
  };

  const retry = () => {
    setStatus({ data: null, error: null });
    setAttempt((n) => n + 1);
  };

  const { data, error } = status;
  const state = data && config.state(data);

  // Lets the page show the current state (e.g. on the reported item) without fetching it twice.
  const onStateRef = useRef(onState);
  useEffect(() => {
    onStateRef.current = onState;
  });
  useEffect(() => {
    if (state) onStateRef.current?.(kind, state);
  }, [kind, state]);

  let body;
  if (!id) {
    body = <p className="rp-muted rp-small">This report doesn’t identify it.</p>;
  } else if (error) {
    body = (
      <>
        <div className="rp-notice rp-notice-error" role="alert">{error.message}</div>
        <button type="button" className="rp-btn" onClick={retry}>Try again</button>
      </>
    );
  } else if (!data) {
    body = <PanelSkeleton label="Checking…" rows={2} />;
  } else {
    const deleting = form === 'delete';
    body = (
      <>
        <p className="rp-ban-who">
          {data.title && <strong>{data.title}</strong>}
          <span className="rp-badge" style={{ '--rp-badge': STATE_COLORS[state] }}>
            <span className="rp-badge-dot" aria-hidden="true" />
            {config.labels[state]}
          </span>
        </p>

        {notice && <div className="rp-notice rp-notice-success" role="status">{notice}</div>}

        {form && (
          <ActionForm
            key={form}
            explain={deleting ? config.deleteExplain : config.restoreExplain}
            note={deleting ? '' : config.restoreNote?.(data)}
            label={deleting ? config.deleteReason : config.restoreReason}
            button={deleting ? config.deleteButton : config.restoreButton}
            busy={deleting ? 'Deleting…' : 'Restoring…'}
            danger={deleting}
            onSubmit={(reason) => apply(form, reason)}
            onCancel={() => setForm(null)}
          />
        )}

        {!form && state === 'visible' && (
          <button type="button" className="rp-btn rp-btn-danger-outline" onClick={() => open('delete')}>
            {config.deleteButton}
          </button>
        )}
        {!form && state === 'admin' && (
          <button type="button" className="rp-btn" onClick={() => open('restore')}>
            Undo deletion
          </button>
        )}
      </>
    );
  }

  return (
    <section className="rp-ban">
      <h4>{config.title}</h4>
      {body}
    </section>
  );
}
