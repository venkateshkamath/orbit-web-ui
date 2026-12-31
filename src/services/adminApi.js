// Thin client for the admin BFF (/api/admin/*). The browser only ever holds a signed,
// expiring session token — never the report service API key.

export const TOKEN_KEY = 'orbit_token';
export const UNAUTHORIZED_EVENT = 'orbit-admin-unauthorized';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const clearToken = () => {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
};

async function adminFetch(path, { signal, params, body: payload } = {}) {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(params || {})) {
    if (Array.isArray(value)) {
      if (value.length) url.searchParams.set(key, value.join(','));
    } else if (value !== '' && value !== null && value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  let res;
  try {
    res = await fetch(url, {
      method: payload ? 'POST' : 'GET',
      cache: 'no-store',
      signal,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${getToken() ?? ''}`,
        ...(payload && { 'Content-Type': 'application/json' }),
      },
      body: payload && JSON.stringify(payload),
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError(0, 'Network error. Check your connection and try again.');
  }

  let body = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON body */
  }

  if (res.status === 401) {
    clearToken();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new ApiError(res.status, body?.error || `Request failed (${res.status}).`);
  }
  return body;
}

export const verifySession = (signal) => adminFetch('/api/admin/session', { signal });
export const getReports = (params, signal) => adminFetch('/api/admin/reports', { params, signal });
export const getReportsOverview = (params, signal) =>
  adminFetch('/api/admin/reports/overview', { params, signal });
export const getEvidence = (id, token, signal) =>
  adminFetch('/api/admin/reports/' + encodeURIComponent(id) + '/evidence/' + encodeURIComponent(token), { signal });
export const getReport = (id, signal) => adminFetch('/api/admin/reports/' + encodeURIComponent(id), { signal });
export const updateReportStatus = (reportId, status, note, expectedRevision) =>
  adminFetch(`/api/admin/reports/${encodeURIComponent(reportId)}/status`, { body: { status, note, expectedRevision } });
export const getUserBan = (userId, signal) =>
  adminFetch(`/api/admin/users/${encodeURIComponent(userId)}/ban`, { signal });
export const banUser = (userId, ban) =>
  adminFetch(`/api/admin/users/${encodeURIComponent(userId)}/ban`, { body: ban });
export const unbanUser = (userId, reason) =>
  adminFetch(`/api/admin/users/${encodeURIComponent(userId)}/unban`, { body: { reason } });
export const getMessageStatus = (messageId, signal) =>
  adminFetch(`/api/admin/messages/${encodeURIComponent(messageId)}`, { signal });
export const deleteMessage = (messageId, reason) =>
  adminFetch(`/api/admin/messages/${encodeURIComponent(messageId)}/delete`, { body: { reason } });
export const restoreMessage = (messageId, reason) =>
  adminFetch(`/api/admin/messages/${encodeURIComponent(messageId)}/restore`, { body: { reason } });
export const getEventStatus = (eventId, signal) =>
  adminFetch(`/api/admin/events/${encodeURIComponent(eventId)}`, { signal });
export const deleteEvent = (eventId, reason) =>
  adminFetch(`/api/admin/events/${encodeURIComponent(eventId)}/delete`, { body: { reason } });
export const restoreEvent = (eventId, reason) =>
  adminFetch(`/api/admin/events/${encodeURIComponent(eventId)}/restore`, { body: { reason } });
export const getBannedUsers = (page, signal) =>
  adminFetch('/api/admin/bans', { params: { page }, signal });
