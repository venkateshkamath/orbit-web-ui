import { useState } from 'react';
import { BAN_DURATIONS, MAX_BAN_HOURS, REASON_MAX, REASON_MIN, durationHours, reasonValid } from './ban';
import { useSubmit } from './useSubmit';

export function FormShell({ onSubmit, onCancel, submitting, error, children, actions }) {
  // Escape closes the form rather than the whole drawer.
  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (!submitting) onCancel();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!submitting) onSubmit();
  };

  return (
    <form className="rp-ban-form" onSubmit={handleSubmit} onKeyDown={onKeyDown}>
      {children}
      {error && <div className="rp-notice rp-notice-error" role="alert">{error}</div>}
      <div className="rp-ban-actions">{actions}</div>
    </form>
  );
}

export function ReasonField({ label, value, onChange }) {
  return (
    <label className="rp-ban-reason">
      {label}
      <textarea value={value} onChange={(e) => onChange(e.target.value)} maxLength={REASON_MAX} rows={3} required />
      <span className="rp-muted rp-small">
        {reasonValid(value) ? `${value.length}/${REASON_MAX}` : `At least ${REASON_MIN} characters.`}
      </span>
    </label>
  );
}

export function CancelButton({ onClick, disabled }) {
  return (
    <button type="button" className="rp-btn rp-btn-ghost" onClick={onClick} disabled={disabled}>
      Cancel
    </button>
  );
}

export function TemporaryBanForm({ replacing, onSubmit, onCancel }) {
  const [choice, setChoice] = useState('');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState('days');
  const [reason, setReason] = useState('');
  const { submitting, error, submit } = useSubmit(onSubmit);

  const hours = durationHours(choice, amount, unit);
  const valid = hours !== null && reasonValid(reason);

  return (
    <FormShell
      onSubmit={() => valid && submit({ type: 'temporary', reason: reason.trim(), duration_hours: hours })}
      onCancel={onCancel}
      submitting={submitting}
      error={error}
      actions={
        <>
          <CancelButton onClick={onCancel} disabled={submitting} />
          <button type="submit" className="rp-btn rp-btn-danger" disabled={!valid || submitting}>
            {submitting ? 'Banning…' : 'Confirm ban'}
          </button>
        </>
      }
    >
      {replacing && <p className="rp-muted rp-small">This replaces the current ban, counting from now.</p>}

      <fieldset>
        <legend>Duration</legend>
        <div className="rp-ban-options">
          {[...BAN_DURATIONS, { value: 'custom', label: 'Custom' }].map((d) => (
            <label key={d.value} className={choice === d.value ? 'is-selected' : ''}>
              <input
                type="radio"
                name="ban-duration"
                value={d.value}
                checked={choice === d.value}
                onChange={() => setChoice(d.value)}
              />
              {d.label}
            </label>
          ))}
        </div>
        {choice === 'custom' && (
          <div className="rp-ban-custom">
            <input
              type="number"
              min="1"
              step="1"
              max={unit === 'days' ? MAX_BAN_HOURS / 24 : MAX_BAN_HOURS}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Custom duration"
            />
            <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Custom duration unit">
              <option value="hours">hours</option>
              <option value="days">days</option>
            </select>
            {amount !== '' && hours === null && (
              <span className="rp-muted rp-small">Whole number, up to 365 days.</span>
            )}
          </div>
        )}
      </fieldset>

      <ReasonField label="Reason (required, sent to the user)" value={reason} onChange={setReason} />
    </FormShell>
  );
}

/** Two steps: the reason, then an explicit confirmation of what will happen. */
export function PermanentBanForm({ username, onSubmit, onCancel }) {
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const { submitting, error, submit } = useSubmit(onSubmit);

  const valid = reasonValid(reason);
  const onFormSubmit = () => {
    if (!valid) return;
    if (!confirming) setConfirming(true);
    else if (understood) submit({ type: 'permanent', reason: reason.trim() });
  };

  const back = () => {
    setConfirming(false);
    setUnderstood(false);
  };

  return (
    <FormShell
      onSubmit={onFormSubmit}
      onCancel={onCancel}
      submitting={submitting}
      error={error}
      actions={
        confirming ? (
          <>
            <button key="back" type="button" className="rp-btn rp-btn-ghost" onClick={back} disabled={submitting}>
              Back
            </button>
            <button key="ban" type="submit" className="rp-btn rp-btn-danger" disabled={!understood || submitting}>
              {submitting ? 'Banning…' : 'Permanently ban'}
            </button>
          </>
        ) : (
          <>
            <CancelButton key="cancel" onClick={onCancel} />
            <button key="continue" type="submit" className="rp-btn rp-btn-danger" disabled={!valid}>
              Continue
            </button>
          </>
        )
      }
    >
      {confirming ? (
        <>
          <p className="rp-ban-warning">
            <strong>Permanently ban @{username}?</strong> They lose access to Orbit until an admin lifts the
            ban. They will be emailed this reason:
          </p>
          <p className="rp-quote">{reason.trim()}</p>
          <label className="rp-ban-check">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            I understand this ban does not expire.
          </label>
        </>
      ) : (
        <ReasonField label="Reason for the permanent ban (required, sent to the user)" value={reason} onChange={setReason} />
      )}
    </FormShell>
  );
}

export function UnbanForm({ username, onSubmit, onCancel }) {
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
          <button type="submit" className="rp-btn" disabled={!valid || submitting}>
            {submitting ? 'Lifting…' : 'Confirm unban'}
          </button>
        </>
      }
    >
      <p className="rp-ban-warning">
        Lift the ban on <strong>@{username}</strong>? They can sign in again straight away and will be emailed.
      </p>
      <ReasonField label="Reason (required, kept in history, not sent to the user)" value={reason} onChange={setReason} />
    </FormShell>
  );
}
