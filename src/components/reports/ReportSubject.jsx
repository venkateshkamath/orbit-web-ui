import { CalendarDays, MapPin, MessageSquare } from 'lucide-react';
import { accountStatus } from './ban';
import { CONTENT_KINDS, STATE_COLORS } from './contentKinds';
import { formatDateTime, safeHttpsUrl } from './reportMeta';
import { ClampText, ImageLink, Initial, StatePill } from './ReportUi';

// What was reported, laid out the way a moderator thinks about it: a person, a catchup or a
// message. `live` is what the moderation panels have learned about its current state.

function userChip(live) {
  const data = live.account?.data;
  if (!data) return null;
  const { label, color } = accountStatus(data.ban ?? null);
  return <StatePill label={label} color={color} />;
}

function contentChip(live, kind) {
  const state = live.content?.[kind];
  if (!state) return null;
  return <StatePill label={CONTENT_KINDS[kind].labels[state]} color={STATE_COLORS[state]} />;
}

function UserCard({ s, live }) {
  const avatar = safeHttpsUrl(s.avatar);
  const name = s.display_name || (s.username ? `@${s.username}` : 'Unknown user');
  return (
    <>
      <div className="rp-subject-head">
        {avatar ? (
          <a className="rp-avatar rp-avatar-lg" href={avatar} target="_blank" rel="noopener noreferrer" aria-label="Open avatar full size">
            <img src={avatar} alt="" loading="lazy" referrerPolicy="no-referrer" />
          </a>
        ) : (
          <Initial name={name} large />
        )}
        <div className="rp-subject-id">
          <strong className="rp-subject-name">{name}</strong>
          {s.display_name && s.username && <span className="rp-muted">@{s.username}</span>}
          {s.city && <span className="rp-meta"><MapPin size={14} aria-hidden="true" /> {s.city}</span>}
        </div>
        {userChip(live)}
      </div>
      {s.bio && <ClampText lines={4}>{s.bio}</ClampText>}
      {Array.isArray(s.events) && s.events.length > 0 && (
        <div>
          <h5>Recently hosted</h5>
          <ul className="rp-plain-list">
            {s.events.map((e, i) => (
              <li key={e?.id || i}>{String(e?.event_name ?? 'Untitled')} · {formatDateTime(e?.start_at)}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function EventCard({ s, live }) {
  const d = s.event_details || {};
  const cover = safeHttpsUrl(s.image);
  const where = [d.location_name, d.address, d.city].filter(Boolean).join(', ');
  return (
    <>
      {cover && (
        <a className="rp-cover" href={cover} target="_blank" rel="noopener noreferrer" aria-label="Open cover image full size">
          <img src={cover} alt="Catchup cover" loading="lazy" referrerPolicy="no-referrer" />
        </a>
      )}
      <div className="rp-subject-head">
        <div className="rp-subject-id">
          <strong className="rp-subject-name">{s.event_name || 'Untitled catchup'}</strong>
          {s.host?.username && <span className="rp-muted">Hosted by @{s.host.username}</span>}
        </div>
        {contentChip(live, 'event')}
      </div>
      {(d.start_at || where) && (
        <ul className="rp-meta-list">
          {d.start_at && <li><CalendarDays size={15} aria-hidden="true" /> {formatDateTime(d.start_at)}</li>}
          {where && <li><MapPin size={15} aria-hidden="true" /> {where}</li>}
        </ul>
      )}
      {d.description && <ClampText lines={4}>{d.description}</ClampText>}
    </>
  );
}

function MessageCard({ s, live }) {
  const sender = s.sender || {};
  const name = sender.display_name || (sender.username ? `@${sender.username}` : 'Unknown sender');
  return (
    <>
      <div className="rp-subject-head">
        <Initial name={name} />
        <div className="rp-subject-id">
          <strong className="rp-subject-name">{name}</strong>
          <span className="rp-muted rp-small">
            {[sender.display_name && sender.username && `@${sender.username}`, s.sent_at && formatDateTime(s.sent_at)]
              .filter(Boolean).join(' · ')}
          </span>
        </div>
        {contentChip(live, 'message')}
      </div>
      {s.content && (
        <div className="rp-evidence">
          <ClampText lines={8}>{s.content}</ClampText>
        </div>
      )}
      {s.image && <ImageLink url={s.image} label="Message attachment" />}
      {(s.event?.event_name || s.is_deleted) && (
        <div className="rp-subject-foot">
          {s.event?.event_name && (
            <span className="rp-meta"><MessageSquare size={14} aria-hidden="true" /> in {s.event.event_name}</span>
          )}
          {s.is_deleted && <StatePill label="Deleted by sender" color={STATE_COLORS.sender} />}
        </div>
      )}
    </>
  );
}

export default function ReportSubject({ report, live }) {
  const s = report.snapshot || {};
  if (report.targetType === 'user') return <UserCard s={s} live={live} />;
  if (report.targetType === 'catchup') return <EventCard s={s} live={live} />;
  if (report.targetType === 'message') return <MessageCard s={s} live={live} />;
  return null;
}
