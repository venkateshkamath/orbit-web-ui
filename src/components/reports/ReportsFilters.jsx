import { useEffect, useState } from 'react';
import { Search, X, SlidersHorizontal } from 'lucide-react';
import { REASON_META, REASON_OPTIONS, STATUS_META, STATUS_OPTIONS, TARGET_META, TARGET_OPTIONS } from './reportMeta';

function SearchBox({ value, onCommit }) {
  const [text, setText] = useState(value);
  const [emitted, setEmitted] = useState(value);

  // The URL changed from outside (clear all, back/forward): adopt it.
  if (value !== emitted) {
    setEmitted(value);
    setText(value);
  }

  // Debounce typing → URL (and therefore the API request).
  useEffect(() => {
    if (text === emitted) return undefined;
    const id = setTimeout(() => {
      setEmitted(text);
      onCommit(text);
    }, 300);
    return () => clearTimeout(id);
  }, [text, emitted, onCommit]);

  return (
    <label className="rp-search">
      <Search size={18} aria-hidden="true" />
      <span className="rp-sr">Search reports</span>
      <input
        type="search"
        value={text}
        maxLength={100}
        placeholder="Search target, reporter, description…"
        onChange={(e) => setText(e.target.value)}
      />
      {text && (
        <button type="button" className="rp-icon-btn" aria-label="Clear search" onClick={() => setText('')}>
          <X size={16} />
        </button>
      )}
    </label>
  );
}

function ChipGroup({ label, options, meta, selected, onToggle }) {
  return (
    <fieldset className="rp-chip-group">
      <legend>{label}</legend>
      <div className="rp-chips">
        {options.map((key) => {
          const on = selected.includes(key);
          return (
            <button
              key={key}
              type="button"
              className={`rp-chip ${on ? 'is-on' : ''}`}
              style={{ '--rp-chip': meta[key].color }}
              aria-pressed={on}
              onClick={() => onToggle(key)}
            >
              {meta[key].label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function ReportsFilters({ filters, activeCount, onChange, onClear }) {
  const toggle = (field) => (key) => {
    const current = filters[field];
    onChange({ [field]: current.includes(key) ? current.filter((k) => k !== key) : [...current, key] });
  };

  return (
    <section className="rp-filters" aria-label="Filters">
      <div className="rp-filters-top">
        <SearchBox value={filters.q} onCommit={(q) => onChange({ q }, { replace: true })} />
        <div className="rp-dates">
          <label>
            <span>From</span>
            <input
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => onChange({ from: e.target.value })}
            />
          </label>
          <label>
            <span>To</span>
            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => onChange({ to: e.target.value })}
            />
          </label>
        </div>
        <button type="button" className="rp-btn rp-btn-ghost" onClick={onClear} disabled={!activeCount}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          Clear{activeCount ? ` (${activeCount})` : ''}
        </button>
      </div>
      <div className="rp-filters-chips">
        <ChipGroup label="Status" options={STATUS_OPTIONS} meta={STATUS_META} selected={filters.status} onToggle={toggle('status')} />
        <ChipGroup label="Reason" options={REASON_OPTIONS} meta={REASON_META} selected={filters.reportType} onToggle={toggle('reportType')} />
        <ChipGroup label="Target" options={TARGET_OPTIONS} meta={TARGET_META} selected={filters.targetType} onToggle={toggle('targetType')} />
      </div>
    </section>
  );
}
