import { useMemo, useState } from 'react';
import { Badge } from './ReportsParts';
import { REASON_META, formatDateTime, metaOf, timeAgo } from './reportMeta';
import { ClampText, Initial, Thumb } from './ReportUi';

const INITIAL_COUNT = 5;

/** How many reporters gave each reason; only worth showing once there is more than one. */
function ReasonTally({ reporters }) {
  if (reporters.length < 2) return null;
  const counts = {};
  reporters.forEach((p) => { counts[p.reportType] = (counts[p.reportType] || 0) + 1; });
  return (
    <ul className="rp-tally" aria-label="Reasons given">
      {Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([reason, n]) => (
        <li key={reason} className="rp-badge" style={{ '--rp-badge': metaOf(REASON_META, reason).color }}>
          {metaOf(REASON_META, reason).label} <b>×{n}</b>
        </li>
      ))}
    </ul>
  );
}

function Reporter({ p }) {
  const name = p.name || 'Unknown';
  return (
    <li>
      <Initial name={name} />
      <div className="rp-reporter-main">
        <div className="rp-reporter-head">
          <strong>{name}</strong>
          <Badge kind="reason" value={p.reportType} />
          <time className="rp-muted rp-small" dateTime={p.reportedAt} title={formatDateTime(p.reportedAt)}>
            {timeAgo(p.reportedAt)}
          </time>
        </div>
        {p.description
          ? <ClampText className="rp-quote" lines={3}>{p.description}</ClampText>
          : <p className="rp-muted rp-small">No description</p>}
        {p.screenshot && (
          <div className="rp-thumbs">
            <Thumb url={p.screenshot} label={`Screenshot from ${name}`} />
          </div>
        )}
      </div>
    </li>
  );
}

/** Why it was reported: the reasons given, then each reporter, newest first. */
export default function ReporterList({ reporters, count }) {
  const [all, setAll] = useState(false);
  const sorted = useMemo(
    () => [...reporters].sort((a, b) => (Date.parse(b.reportedAt) || 0) - (Date.parse(a.reportedAt) || 0)),
    [reporters],
  );
  const shown = all ? sorted : sorted.slice(0, INITIAL_COUNT);

  return (
    <section className="rp-sec">
      <h4>Why it was reported <span className="rp-count">{count}</span></h4>
      <ReasonTally reporters={reporters} />
      <ul className="rp-reporter-list">
        {shown.map((p, i) => <Reporter key={`${p.id}-${i}`} p={p} />)}
      </ul>
      {sorted.length > INITIAL_COUNT && (
        <button type="button" className="rp-link-btn" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show fewer' : `Show all ${sorted.length} reporters`}
        </button>
      )}
    </section>
  );
}
