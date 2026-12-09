import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { safeHttpsUrl } from './reportMeta';

// Small presentational pieces shared by the report detail drawer.
// Everything passed in is user-generated; it is rendered strictly as text (never as HTML)
// and images only load from https URLs.

export function Field({ label, children }) {
  if (children === undefined || children === null || children === '') return null;
  return (
    <div className="rp-field">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A large image that opens full size in a new tab. */
export function ImageLink({ url, label }) {
  const safe = safeHttpsUrl(url);
  if (!safe) return null;
  return (
    <a className="rp-image" href={safe} target="_blank" rel="noopener noreferrer">
      <img src={safe} alt={label} loading="lazy" referrerPolicy="no-referrer" />
      <span><ExternalLink size={14} aria-hidden="true" /> Open full size</span>
    </a>
  );
}

/** A small square preview (a reporter's screenshot) that opens full size in a new tab. */
export function Thumb({ url, label }) {
  const safe = safeHttpsUrl(url);
  if (!safe) return null;
  return (
    <a
      className="rp-thumb"
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (opens full size in a new tab)`}
    >
      <img src={safe} alt="" loading="lazy" referrerPolicy="no-referrer" />
    </a>
  );
}

/** A round placeholder showing the first letter of a name. */
export function Initial({ name, large = false }) {
  const letter = String(name || '?').replace(/^@/, '').trim().charAt(0).toUpperCase() || '?';
  return (
    <span className={`rp-avatar ${large ? 'rp-avatar-lg' : ''}`} aria-hidden="true">
      {letter}
    </span>
  );
}

/** Long text, cut to a few lines until the moderator asks for the rest. */
export function ClampText({ children, lines = 3, className = '' }) {
  const [open, setOpen] = useState(false);
  const text = String(children ?? '');
  const long = text.length > lines * 70 || text.split('\n').length > lines;
  const clamped = long && !open;
  return (
    <div className={className}>
      <p className={`rp-clamp ${clamped ? 'is-clamped' : ''}`} style={{ '--rp-lines': lines }}>{text}</p>
      {long && (
        <button type="button" className="rp-link-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

/** Placeholder bars that hold a panel's space while it loads, so nothing jumps when it arrives. */
export function PanelSkeleton({ label, rows = 2 }) {
  return (
    <div className="rp-panel-skel" role="status">
      <span className="rp-sr">{label}</span>
      <span className="rp-skeleton" style={{ height: 22, width: '55%' }} aria-hidden="true" />
      {Array.from({ length: rows - 1 }, (_, i) => (
        <span key={i} className="rp-skeleton" style={{ height: 40, width: i === 0 ? 150 : '80%' }} aria-hidden="true" />
      ))}
    </div>
  );
}

/** A small coloured pill with a dot, used for live states. */
export function StatePill({ label, color }) {
  return (
    <span className="rp-badge" style={{ '--rp-badge': color }}>
      <span className="rp-badge-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
