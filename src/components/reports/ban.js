// Pure helpers for account moderation.

export const BAN_DURATIONS = [
  { value: '24', label: '24 hours' },
  { value: '72', label: '3 days' },
  { value: '168', label: '7 days' },
  { value: '336', label: '14 days' },
  { value: '720', label: '30 days' },
];

export const MAX_BAN_HOURS = 365 * 24;
export const REASON_MIN = 5;
export const REASON_MAX = 500;

const ACCOUNT_STATUS = {
  active: { label: 'Active', color: '#5EEAD4' },
  temporary: { label: 'Temporarily banned', color: '#FFB347' },
  permanent: { label: 'Permanently banned', color: '#FF6B6B' },
};

export const accountStatus = (ban) => ACCOUNT_STATUS[ban ? ban.type : 'active'];

export const HISTORY_LABELS = {
  temporary_ban: 'Temporary ban',
  permanent_ban: 'Permanent ban',
  unban: 'Ban lifted',
  ban_expired: 'Ban expired',
  message_deleted: 'Message deleted',
  message_restored: 'Message restored',
  event_deleted: 'Catchup deleted',
  event_restored: 'Catchup restored',
};

export const reasonValid = (reason) => reason.trim().length >= REASON_MIN;

/** Hours for the chosen duration, or null while the choice is missing or invalid. */
export function durationHours(choice, amount, unit) {
  if (!choice) return null;
  if (choice !== 'custom') return Number(choice);
  const n = Number(amount);
  const hours = unit === 'days' ? n * 24 : n;
  return Number.isInteger(n) && n > 0 && hours <= MAX_BAN_HOURS ? hours : null;
}

/** The account a ban on this report would apply to. `userId` is undefined if the snapshot lacks it. */
export function accountFor(report) {
  const s = report.snapshot || {};
  if (report.targetType === 'user') return { userId: report.targetId, role: 'Reported user' };
  if (report.targetType === 'catchup') return { userId: s.host?.user_id, role: 'Event host' };
  if (report.targetType === 'message') return { userId: s.sender?.id, role: 'Message sender' };
  return { userId: undefined, role: 'Account' };
}
