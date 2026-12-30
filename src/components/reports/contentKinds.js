import {
  deleteEvent, deleteMessage, getEventStatus, getMessageStatus, restoreEvent, restoreMessage,
} from '../../services/adminApi';

// What an admin can delete and undo from a report. One shared panel renders any of these.
//
// `state(data)` is 'visible', 'sender' (deleted by its owner) or 'admin'; only the last can
// be restored. `restoreNote(data)` is an optional warning shown on the restore form.

/** Badge colour for each state returned by `state(data)`. */
export const STATE_COLORS = { visible: '#FFB347', sender: '#9CA3B0', admin: '#5EEAD4' };

export const CONTENT_KINDS = {
  message: {
    title: 'Message moderation',
    getStatus: getMessageStatus,
    remove: deleteMessage,
    restore: restoreMessage,
    state: (d) => (!d.deleted ? 'visible' : d.deleted_by_admin ? 'admin' : 'sender'),
    labels: {
      visible: 'Visible in chat',
      sender: 'Deleted by sender',
      admin: 'Deleted by an admin',
    },
    deleteButton: 'Delete message',
    deleteExplain:
      'This removes the message for everyone in the chat straight away. The sender is not told, and the text stays in this report as evidence.',
    deleteReason: 'Reason (required, kept in the sender’s history)',
    deleted: 'Message deleted for everyone in the chat.',
    deletedNote: 'Deleted the reported message.',
    restoreButton: 'Restore message',
    restoreExplain:
      'This puts the message back in the chat for everyone, in its original place. The sender is not told.',
    restoreReason: 'Reason for undoing the deletion (required, kept in the sender’s history)',
    restored: 'Message restored for everyone in the chat.',
  },
  event: {
    title: 'Catchup moderation',
    getStatus: getEventStatus,
    remove: deleteEvent,
    restore: restoreEvent,
    state: (d) => (!d.deleted ? 'visible' : d.deleted_by_admin ? 'admin' : 'sender'),
    labels: {
      visible: 'Live',
      sender: 'Deleted by the host',
      admin: 'Deleted by an admin',
    },
    deleteButton: 'Delete catchup',
    deleteExplain:
      'This cancels the catchup straight away: it leaves the feed and its chat closes. The host and every attendee are told it has been cancelled. They are not shown your reason, and the cover photo is kept so you can undo this.',
    deleteReason: 'Reason (required, kept in the host’s history)',
    deleted: 'Catchup deleted. The host and attendees have been notified.',
    deletedNote: 'Deleted the catchup.',
    restoreButton: 'Restore catchup',
    restoreExplain:
      'This brings the catchup back: it returns to the feed and its chat reopens. The host and every attendee are told it is back on. They are not shown your reason.',
    restoreNote: (d) =>
      d.expired ? 'This catchup has already ended, so it will not reappear in the feed even if restored.' : '',
    restoreReason: 'Reason for undoing the deletion (required, kept in the host’s history)',
    restored: 'Catchup restored. The host and attendees have been notified.',
  },
};

/** Which things on a report an admin can delete, as [kind, id] pairs. */
export function contentFor(report) {
  const s = report.snapshot || {};
  const found = [];
  if (report.targetType === 'message') {
    found.push(['message', s.id || report.targetId]);
    if (s.event?.id) found.push(['event', s.event.id]);
  } else if (report.targetType === 'catchup') {
    found.push(['event', s.reported_id || report.targetId]);
  }
  return found;
}
